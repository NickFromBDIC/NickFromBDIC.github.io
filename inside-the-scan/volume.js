/* Three-channel distance volumes plus CT intensity. All cameras and shaders
   use the same physical coordinate system as the offline film renderer. */
(() => {
  'use strict';
  const {models, shaders} = window.SCAN;
  const names = Object.keys(models);
  const rad = Math.PI / 180;
  const cache = new Map();
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const clamp = (x,l,h) => Math.min(h,Math.max(l,x));
  function basis({yaw,pitch,roll}) {
    const y=yaw*rad,p=pitch*rad,r=roll*rad;
    const c=Math.cos,s=Math.sin;
    const right=[c(y),0,-s(y)], up=[-s(p)*s(y),c(p),-s(p)*c(y)];
    return [
      right.map((x,i)=>c(r)*x+s(r)*up[i]),
      up.map((x,i)=>c(r)*x-s(r)*right[i]),
      [s(y)*c(p),s(p),c(y)*c(p)]
    ];
  }
  function clipper(meta,normal,percent) {
    if(!percent||!normal) return [0,0,0,2];
    let far=9,near=-9;
    for (const pt of meta.hull) {
      const t=dot(normal,pt);
      near=Math.max(t,near);far=Math.min(t,far);
    }
    const cut=(near+.009)*(1-percent/100)+far*.84*percent/100;
    return normal.concat(cut);
  }
  async function bytes(key) {
    if (window.localScanBinary) return window.localScanBinary(key);
    const res=await fetch('assets/volumes/'+key+'.bin');
    if(!res.ok)throw Error('Volume '+key+' HTTP '+res.status);
    const raw=await res.arrayBuffer();
    const head=new Uint8Array(raw,0,2);
    if(head[0]!==31||head[1]!==139)return new Uint8Array(raw);
    const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(reader).arrayBuffer());
  }
  function frame(name,n=0) {
    const key=name+'-'+n;
    if(!cache.has(key)){
      const task=bytes(key).then(pixels=>{
        if(pixels.length!==models[name].shape.reduce((a,b)=>a*b,4))throw Error('Unexpected voxel count');
        return pixels;
      }).catch(e=>{cache.delete(key);throw e});
      cache.set(key,task);
    }
    return cache.get(key);
  }
  function forget(name) {
    for(const key of cache.keys())if(key!==name+'-0'&&!key.endsWith('-0'))cache.delete(key);
  }
  const screen = '#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1); }';
  const precision = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler3D;\nprecision highp sampler2D;\n';
  class Renderer {
    constructor(el) {
      this.el=el;
      const gl=this.gl=el.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,
        premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:'default'});
      if(!gl||gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)<160)throw Error('WebGL 2 unavailable');
      this.targets=[];this.textures=[];
      this.w=0;
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.DITHER);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      const compile=(source,type)=>{
        const sh=gl.createShader(type);
        gl.shaderSource(sh,source);gl.compileShader(sh);
        return sh;
      };
      this.programs=Object.create(null);
      for(const [name,source] of Object.entries(shaders)){
        const pr=gl.createProgram();
        const vert=compile(screen,gl.VERTEX_SHADER);
        const frag=compile(precision+source,gl.FRAGMENT_SHADER);
        gl.attachShader(pr,vert);gl.attachShader(pr,frag);gl.linkProgram(pr);
        this.programs[name]={pr,vert,frag};
      }
      this.extension=gl.getExtension('KHR_parallel_shader_compile');
    }
    async prepare() {
      const gl=this.gl,ext=this.extension;
      for(const rec of Object.values(this.programs)){
        const {pr,vert,frag}=rec;
        if(ext)while(!gl.getProgramParameter(pr,ext.COMPLETION_STATUS_KHR)&&!gl.isContextLost()) {
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        if(!gl.getProgramParameter(pr,gl.LINK_STATUS)){
          throw Error([gl.getShaderInfoLog(vert),gl.getShaderInfoLog(frag),gl.getProgramInfoLog(pr)].join('\n'));
        }
        gl.deleteShader(frag);gl.deleteShader(vert);
        const loc=rec.loc={};
        for(let i=0;i<gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i++){
          const {name}=gl.getActiveUniform(pr,i);
          loc[name]=gl.getUniformLocation(pr,name);
        }
      }
      return this;
    }
    filtering(type){
      const gl=this.gl;
      gl.texParameteri(type,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(type,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(type,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(type,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      if(type===gl.TEXTURE_3D)gl.texParameteri(type,gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE);
    }
    resize(w){
      if(this.w===w)return;
      const gl=this.gl;
      this.el.width=this.el.height=this.w=w;
      for(const t of this.targets){
        gl.deleteFramebuffer(t.f);gl.deleteTexture(t.tex);
      }
      this.targets=[w,Math.round(w/5),Math.round(w/5)].map(res=>{
        const f=gl.createFramebuffer();
        const tex=gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,res,res);
        this.filtering(gl.TEXTURE_2D);
        gl.bindFramebuffer(gl.FRAMEBUFFER,f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Render targets unavailable');
        return {tex,f,res};
      });
    }
    useModel(name,voxels) {
      const gl=this.gl;
      for(const t of this.textures) if(t)gl.deleteTexture(t);
      this.name=name;this.textures=[];
      this.put(0,voxels);
    }
    put(index,voxels) {
      if(this.textures[index])return;
      const gl=this.gl;
      const t=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D,t);
      this.filtering(gl.TEXTURE_3D);
      gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,...models[this.name].shape,0,gl.RGBA,gl.UNSIGNED_BYTE,voxels);
      this.textures[index]=t;
    }
    bind(p,output) {
      const gl=this.gl,rec=this.programs[p];
      const size=output?.res||this.w;
      gl.bindFramebuffer(gl.FRAMEBUFFER,output?.f||null);
      gl.viewport(0,0,size,size);
      gl.useProgram(rec.pr);
      gl.uniform2f(rec.loc.size,size,size);
      return rec.loc;
    }
    send(location,type,tex,unit){
      const gl=this.gl;
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(type,tex);
      gl.uniform1i(location,unit);
    }
    draw(state,res,fast){
      const gl=this.gl;
      if(gl.isContextLost())throw Error('Context unavailable');
      this.resize(res);
      const [base,a,b]=this.targets;
      const m=models[this.name];
      const cam=basis(state);
      const plane=state.plane||clipper(m,state.normal,state.cut);
      let i=Math.floor(state.phase)%m.frames,j=(i+1)%m.frames;
      if(!this.textures[i])i=0;
      if(!this.textures[j])j=i;
      const u=this.bind('volume',base);
      this.send(u.volume0,gl.TEXTURE_3D,this.textures[i],0);
      this.send(u.volume1,gl.TEXTURE_3D,this.textures[j],1);
      gl.uniform3fv(u.boxSize,m.box);
      gl.uniform3fv(u.pivot,m.center);
      gl.uniform3fv(u.cell,m.shape.map(x=>1/x));
      gl.uniformMatrix3fv(u.camera,false,cam.flat());
      gl.uniform2f(u.drift,0,0);
      gl.uniform4fv(u.clipper,plane);
      gl.uniform1f(u.span,state.span);
      gl.uniform1f(u.density,m.density);
      gl.uniform1f(u.stepSize,fast?1.14:.63);
      gl.uniform1f(u.tween,j===i?0:state.phase%1);
      gl.uniform1i(u.organ,names.indexOf(this.name));
      gl.uniform1f(u.emphasis,state.mask===false?0:1);
      gl.uniform1f(u.clarity,1);
      gl.drawArrays(gl.TRIANGLES,0,3);
      for(const [src,t,x,y] of [[base,a,1.34/a.res,0],[a,b,0,1.34/b.res]]){
        const l=this.bind('blur',t);
        this.send(l.img,gl.TEXTURE_2D,src.tex,0);
        gl.uniform2f(l.direction,x,y);
        gl.drawArrays(gl.TRIANGLES,0,3);
      }
      const l=this.bind('finish',null);
      this.send(l.img,gl.TEXTURE_2D,base.tex,0);
      this.send(l.bloom,gl.TEXTURE_2D,b.tex,1);
      gl.uniform1f(l.exposure,.90);
      gl.uniform1f(l.grain,.025);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
  }
  window.ScanRender={Renderer,bytes,frame,forget,basis,dot,clamp,clipper};
})();
