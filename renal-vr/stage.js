import {vertex,fragment} from "./shaders.js";
import {add,unit,clamp,orient,BRICK_SIZE} from "./model.js";
import {t} from "./i18n.js";
const B=globalThis.BABYLON,V=B.Vector3,bytes=B.Constants;
function storageShape(shape,limit){
    if(shape.every(n=>n<=limit))return [...shape];
    const n=shape.reduce((a,b)=>a*b),depth=Math.ceil(n/(limit*limit));
    if(depth>limit)throw Error("此 GPU 的三维纹理容量不足以载入本例");
    return [limit,limit,depth];
}
function texture(scene,data,shape,format,linear=false){
    const t=new B.RawTexture3D(data,...shape,format,scene,false,false,linear?B.Texture.BILINEAR_SAMPLINGMODE:B.Texture.NEAREST_SAMPLINGMODE);
    t.wrapU=t.wrapV=t.wrapR=B.Texture.CLAMP_ADDRESSMODE;return t;
}
function bricks(volume){
    const [nx,ny,nz]=volume.dims,bs=BRICK_SIZE,shape=volume.dims.map(n=>Math.ceil(n/bs)),[bx,by]=shape;
    const mask=new Uint16Array(bx*by*shape[2]);
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        const id=volume.labels[x+nx*(y+ny*z)];if(!id)continue;
        const loX=Math.floor(Math.max(0,x-1)/bs),hiX=Math.floor(Math.min(nx-1,x+1)/bs);
        const loY=Math.floor(Math.max(0,y-1)/bs),hiY=Math.floor(Math.min(ny-1,y+1)/bs);
        const loZ=Math.floor(Math.max(0,z-1)/bs),hiZ=Math.floor(Math.min(nz-1,z+1)/bs);
        for(let k=loZ;k<=hiZ;k++)for(let j=loY;j<=hiY;j++)for(let i=loX;i<=hiX;i++)mask[i+bx*(j+by*k)]|=1<<id;
    }
    const data=new Uint8Array(mask.length*2);
    mask.forEach((v,i)=>{data[i*2]=v&255;data[i*2+1]=v>>8;});
    return {data,shape,mask};
}
export class Stage{
    constructor(canvas,report){
        this.canvas=canvas;this.report=report;
        this.engine=new B.Engine(canvas,true,{stencil:true,alpha:false,preserveDrawingBuffer:false,xrCompatible:true},false);
        if(this.engine.webGLVersion<2)throw Error("此设备需要启用 WebGL 2");
        const gl=canvas.getContext("webgl2");this.max3D=gl.getParameter(gl.MAX_3D_TEXTURE_SIZE);
        this.scene=new B.Scene(this.engine);this.scene.useRightHandedSystem=true;
        this.scene.clearColor=new B.Color4(.075,.125,.146,1);
        this.camera=new B.FreeCamera("桌面相机",new V(0,1.30,0),this.scene);
        this.camera.fov=.65;this.camera.minZ=.015;this.camera.maxZ=12;
        this.root=new B.TransformNode("患侧肾脏",this.scene);
        this.home=new V(0,1.30,-.60);this.root.position.copyFrom(this.home);
        this.mesh=B.MeshBuilder.CreateBox("可剖切体积",{size:1},this.scene);this.mesh.parent=this.root;this.mesh.setEnabled(false);
        this.mat=new B.ShaderMaterial("原始 CT 与组织表面",this.scene,{vertexSource:vertex,fragmentSource:fragment},{
            attributes:["position"],uniforms:["worldViewProjection","worldView","dims","storeDims","spacing","brickDims","cutPlane","windowHU","cutOn","smoothing","fieldReady","textureMix","tint","useEdits","activeMask"],
            samplers:["rawTex","fieldTex","brickTex","editTex"]});
        this.mat.backFaceCulling=true;this.mat.cullBackFaces=false;this.mesh.material=this.mat;
        this.mat.onError=(_,error)=>this.report(()=>t("体渲染着色器加载失败。")+" "+error);
        this.textures=[];this.revision=0;this.scale=2;this.uploadTime=0;
        this.scene.onBeforeRenderObservable.add(()=>{
            if(this.uploadNeeded && performance.now()-this.uploadTime>70)this.uploadEdit();
        });
        this.engine.runRenderLoop(()=>this.scene.render());
        new ResizeObserver(()=>{this.engine.resize();this.overlay();}).observe(canvas.parentElement);
    }
    load(volume,options){
        this.worker?.terminate();this.textures.forEach(t=>t.dispose());this.vol=volume;
        const shape=volume.dims,store=storageShape(shape,this.max3D);
        this.storeCount=store.reduce((a,b)=>a*b);
        const packed=new Uint8Array(this.storeCount*4);
        for(let i=0;i<volume.hu.length;i++){const hu=volume.hu[i]+32768;packed[4*i]=hu&255;packed[4*i+1]=hu>>8;packed[4*i+2]=volume.labels[i];}
        const br=bricks(volume);
        volume.bricks={shape:br.shape,mask:br.mask};
        this.raw=texture(this.scene,packed,store,bytes.TEXTUREFORMAT_RGBA);
        this.field=texture(this.scene,null,store,bytes.TEXTUREFORMAT_RG,true);
        this.brick=texture(this.scene,br.data,br.shape,bytes.TEXTUREFORMAT_RG);
        this.edits=texture(this.scene,this.pad(volume.state.edit,1),store,bytes.TEXTUREFORMAT_RED);
        this.textures=[this.raw,this.field,this.brick,this.edits];
        ["rawTex","fieldTex","brickTex","editTex"].forEach((name,i)=>this.mat.setTexture(name,this.textures[i]));
        this.mat.setVector3("dims",V.FromArray(shape));this.mat.setVector3("spacing",V.FromArray(volume.sp));
        this.mat.setVector3("storeDims",V.FromArray(store));this.mat.setDefine("VOLUME_FOLDED",shape.some((n,k)=>n!==store[k]));
        this.mat.setVector3("brickDims",V.FromArray(br.shape));this.mat.setFloat("useEdits",volume.state.edit.includes(255)?1:0);
        this.uploadNeeded=false;
        const [x,y,z]=volume.size;this.mesh.scaling.set(x/1000,z/1000,y/1000);
        this.mesh.setEnabled(true);
        this.worker=new Worker("./field-worker.js");
        this.worker.onmessage=({data})=>{
            if(data.revision!==this.revision)return;
            volume.surfaceField=new Uint8Array(data.buffer);
            this.field.update(this.pad(volume.surfaceField,2));this.mat.setFloat("fieldReady",1);
            this.fieldReady=true;
        };
        this.worker.onerror=()=>this.report("表面平滑暂不可用，当前显示原始体素边界");
        if(!this.immersive)this.resetPose();
        this.focus();this.requestMask(true);this.options(options);
    }
    requestMask(initial=false){
        this.fieldReady=false;this.vol.surfaceField=null;this.mat.setFloat("fieldReady",0);this.mat.setInt("activeMask",this.vol.state.mask);
        const message={revision:++this.revision,mask:this.vol.state.mask};
        if(initial){
            message.labels=this.vol.labels.slice().buffer;message.shape=this.vol.dims;message.spacing=this.vol.sp;
            this.worker.postMessage(message,[message.labels]);
        }else this.worker.postMessage(message);
    }
    options(o){
        const eq=this.vol.equation();this.mat.setVector4("cutPlane",B.Vector4.FromArray(eq));
        this.mat.setFloat("cutOn",+this.vol.state.plane.on);this.mat.setFloat("smoothing",o.smooth/100);
        this.vol.smoothRoot=Math.sqrt(o.smooth/100);
        this.mat.setFloat("textureMix",o.material?o.texture/100:0);this.mat.setFloat("tint",o.tint/100);
        this.mat.setVector2("windowHU",new B.Vector2(...o.window));
    }
    pad(data,channels){if(data.length===channels*this.storeCount)return data;const padded=new Uint8Array(channels*this.storeCount);padded.set(data);return padded;}
    uploadEdit(){this.edits.update(this.pad(this.vol.state.edit,1));this.mat.setFloat("useEdits",this.vol.state.edit.includes(255)?1:0);this.uploadNeeded=false;this.uploadTime=performance.now();}
    setScale(value){this.scale=clamp(value,.45,6);this.root.scaling.setAll(this.scale);this.root.computeWorldMatrix(true);this.overlay();}
    overlay(){
        if(!this.vol||this.immersive)return;
        const dist=V.Distance(this.camera.position,this.root.position);
        const pixels=.020*this.scale*this.canvas.clientHeight/(2*dist*Math.tan(this.camera.fov/2));
        document.getElementById("ruler").style.width=pixels+"px";
        const toward=add(this.worldToRAS(this.camera.position),this.worldToRAS(this.root.position),-1);
        document.getElementById("orientation").textContent=t("观察侧")+"　"+orient(unit(toward));
    }
    resetPose(){this.setScale(2);this.root.rotationQuaternion=B.Quaternion.RotationYawPitchRoll(Math.PI-.25,.12,0);if(!this.immersive)this.root.position.copyFrom(this.home);}
    focus(){
        const vol=this.vol,layers=vol.meta.layers.filter(l=>l.box&&(vol.state.mask&(1<<l.id)));
        const focus=vol.state.group==="vessel"?vol.meta.vesselFocus:vol.state.group==="tumor"?vol.meta.tumorCenter:vol.meta.focus;
        const s=vol.sp,center=focus.map((v,i)=>(v-(vol.dims[i]-1)*.5)*s[i]*.001);
        this.mesh.position.set(-center[0],-center[2],center[1]);this.mesh.computeWorldMatrix(true);
        if(this.immersive)return;
        const span=layers.length?Math.max(...s.map((v,i)=>v*(Math.max(...layers.map(l=>l.box[i][1]))-Math.min(...layers.map(l=>l.box[i][0]))+1))):130;
        const distance=Math.max(.22,span*.002*1.35/(2*Math.tan(this.camera.fov*.5)));
        this.camera.position.copyFrom(this.root.position).z+=distance;this.camera.setTarget(this.root.position);this.overlay();
    }
    rotate(dx,dy){
        const q=B.Quaternion.RotationYawPitchRoll(dx,dy,0);
        this.root.rotationQuaternion=q.multiply(this.root.rotationQuaternion).normalize();this.overlay();
    }
    worldToRAS(p){
        const v=V.TransformCoordinates(p,B.Matrix.Invert(this.mesh.computeWorldMatrix(true))),m=this.vol;
        return [v.x+.5,.5-v.z,v.y+.5].map((n,i)=>(n*m.dims[i]-.5)*m.sp[i]);
    }
    rasToWorld(p){
        const uv=p.map((v,i)=>(v/this.vol.sp[i]+.5)/this.vol.dims[i]);
        return V.TransformCoordinates(new V(uv[0]-.5,uv[2]-.5,.5-uv[1]),this.mesh.computeWorldMatrix(true));
    }
    rayToRAS(ray){const a=this.worldToRAS(ray.origin),b=this.worldToRAS(ray.origin.add(ray.direction));return {origin:a,d:unit(add(b,a,-1))};}
    screenRay(e){
        const rect=this.canvas.getBoundingClientRect();
        const clip=new V(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height,0);
        const eye=V.TransformCoordinates(clip,B.Matrix.Invert(this.camera.getProjectionMatrix()));
        const world=this.camera.getWorldMatrix();
        return new B.Ray(world.getTranslation(),V.TransformNormal(eye,world).normalize());
    }
    facePlane(){
        const n=this.vol.equation().slice(0,3),p=this.vol.pivot;
        const world=this.rasToWorld(add(p,n)).subtract(this.rasToWorld(p)).normalize();
        // Rotate the model instead of moving a tracked camera.
        const toward=this.scene.activeCamera.globalPosition.subtract(this.root.position).normalize();
        this.root.rotationQuaternion=B.Quaternion.FromUnitVectorsToRef(world,toward,new B.Quaternion()).multiply(this.root.rotationQuaternion).normalize();this.overlay();
    }
}
