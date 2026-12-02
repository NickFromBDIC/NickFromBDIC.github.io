// Native RAS coordinates in millimetres. Voxel centers have integer IJK indices.
import {t} from "./i18n.js";
import {browserCases,readBrowserCase} from "./browser-cases.js";
export const bundledCases=["case_00002","case_00003","case_00063","case_00066","case_00068"];
export const cases=[...bundledCases];
export const casePath=id=>(bundledCases.includes(id)?"./cases/":"./imported/")+encodeURIComponent(id)+"/";
export const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const norm=a=>Math.hypot(...a);
export const unit=a=>a.map(v=>v/(norm(a)||1));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export const visible=(mask,id)=>id>0&&(mask&(1<<id))!==0;
const KIDNEY_TISSUE_MASK=1<<10;
export const BRICK_SIZE=6, SURFACE_STEP=.62, REFINE_STEPS=4;
export const planeNormal=(az,el)=>{const a=az*Math.PI/180,e=el*Math.PI/180;return [Math.sin(a)*Math.cos(e),Math.cos(a)*Math.cos(e),Math.sin(e)];};
export const orient=a=>[0,1,2].sort((i,j)=>Math.abs(a[j])-Math.abs(a[i])).filter(i=>Math.abs(a[i])>=.45).map(i=>t(a[i]>0?["右","前","上"][i]:["左","后","下"][i])).join("");
export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
export function planeBasis(n){
    const r=Math.abs(n[2])>.9999?[-1,0,0]:unit(cross([0,0,1],n));
    return [r,cross(n,r)];
}
export async function fetchCase(id,signal){
    const get=async name=>{const r=await fetch(casePath(id)+name,{signal});if(!r.ok)throw Error(id+" / "+name+" "+r.status);return r;};
    let meta,source;
    if(browserCases&&!bundledCases.includes(id)){
        ({meta,source}=await readBrowserCase(id));
    }else{
        [meta,source]=await Promise.all([get("meta.json").then(r=>r.json()),get("volume.bin.gz").then(r=>r.blob())]);
    }
    // Some static hosts apply HTTP Content-Encoding to .gz files, which fetch decodes itself.
    const magic=new Uint8Array(await source.slice(0,2).arrayBuffer());
    const bytes=magic[0]===31&&magic[1]===139?
        await new Response(source.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer():await source.arrayBuffer();
    const count=meta.shape.reduce((a,b)=>a*b);
    if(meta.id!==id||bytes.byteLength!==count*3)throw Error("病例体数据长度不匹配");
    if(globalThis.crypto?.subtle){
        const digest=await crypto.subtle.digest("SHA-256",bytes);
        const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
        if(hex!==meta.sha256)throw Error("病例体数据校验失败");
    }
    return {meta,hu:new Int16Array(bytes,0,count),labels:new Uint8Array(bytes,count*2,count)};
}
export class CaseVolume {
    constructor(data,saved){
        Object.assign(this,data);
        this.dims=this.meta.shape;this.sp=this.meta.spacing;
        this.size=this.dims.map((n,k)=>n*this.sp[k]);
        this.pivot=this.meta.tumorCenter.map((v,k)=>v*this.sp[k]);
        this.fullMask=this.meta.layers.reduce((a,l)=>l.voxels?a|(1<<l.id):a,0);
        // Layer 10 is the KiTS23 kidney in a basic reconstruction and unassigned tissue in a detailed one.
        const initialMask=this.meta.detail==="basic"?this.fullMask:this.fullMask&~KIDNEY_TISSUE_MASK;
        this.state=saved||{mask:initialMask,edit:new Uint8Array(this.hu.length),history:[],
            plane:{on:false,az:this.meta.side==="left"?-38:38,el:0,off:0,flip:1},target:0,group:initialMask===this.fullMask?"all":"custom"};
        this.swatches=[[0,0,0],...this.meta.layers.map(l=>rgb(l.color))];
    }
    index(p){
        const [i,j,k]=p.map((x,a)=>Math.round(x/this.sp[a])),[nx,ny,nz]=this.dims;
        return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:i+nx*(j+ny*k);
    }
    xyz(i){
        const [nx,ny]=this.dims;
        return [i%nx,Math.floor(i/nx)%ny,Math.floor(i/(nx*ny))].map((v,a)=>v*this.sp[a]);
    }
    equation(){
        const p=this.state.plane,n=planeNormal(p.az,p.el),d=dot(this.pivot,n)+p.off;
        return [...n.map(v=>v*p.flip),d*p.flip];
    }
    raySpan(origin,d){
        let near=0,far=Infinity,cap=false;
        for(let a=0;a<3;a++){
            const lo=-this.sp[a]/2,hi=this.size[a]+lo;
            if(Math.abs(d[a])<1e-8){if(origin[a]<lo||origin[a]>hi)return null;continue;}
            const a0=(lo-origin[a])/d[a],a1=(hi-origin[a])/d[a];
            near=Math.max(near,Math.min(a0,a1));far=Math.min(far,Math.max(a0,a1));
        }
        if(this.state.plane.on){
            const eq=this.equation();
            const diff=dot(origin,eq)-eq[3],den=dot(d,eq);
            if(Math.abs(den)<1e-8){if(diff>0)return null;}
            else if(den<0){const t=-diff/den;if(t>=near){near=t;cap=true;}}else far=Math.min(far,-diff/den);
        }
        return near<far&&Number.isFinite(far)?{near,far,cap}:null;
    }
    // Both picking and cutting traverse the native voxels from the observer into the volume.
    // A visitor can inspect the first continuous run of visible tissue, stopping at any layer or depth.
    ray(origin,dir,surface=this.state.edit,visit=null){
        const d=unit(dir),span=this.raySpan(origin,d);
        if(!span)return null;const {near,far}=span;
        const pt=add(origin,d,near+Math.min(.00001,(far-near)/2));
        const cell=pt.map((v,a)=>clamp(Math.floor(v/this.sp[a]+.5),0,this.dims[a]-1));
        const step=d.map(Math.sign),delta=d.map((v,a)=>Math.abs(v)<1e-10?Infinity:this.sp[a]/Math.abs(v));
        const next=d.map((v,a)=>Math.abs(v)<1e-10?Infinity:((cell[a]+(step[a]>0?.5:-.5))*this.sp[a]-origin[a])/v);
        const [nx,ny,nz]=this.dims;
        let t=near,entry=0,first=null;
        for(let count=0;t<far&&count<nx+ny+nz+4;count++){
            const [x,y,z]=cell;
            if(x<0||y<0||z<0||x>=nx||y>=ny||z>=nz)break;
            const i=x+nx*(y+ny*z),id=this.labels[i];
            if(visible(this.state.mask,id)&&surface[i]!==255){
                if(!first){
                    entry=t;
                    const inside=Math.min(.00001,.5*(Math.min(far,...next)-t));
                    first={i,id,hu:this.hu[i],p:add(origin,d,t+Math.max(0,inside)),d};
                    if(!visit)return first;
                }
                if(!visit(i,id,t-entry,first))break;
            }else if(first)break;
            t=Math.min(next[0],next[1],next[2]);
            // Crossing an edge or corner does not visit the cells touched only at that point.
            for(let a=0;a<3;a++)if(next[a]<=t+1e-8){next[a]+=delta[a];cell[a]+=step[a];}
        }
        return first;
    }
    smoothOccupancy(p){
        const {sp,dims,surfaceField}=this,at=[0,0,0],f=[0,0,0];
        for(let a=0;a<3;a++){
            const g=p[a]/sp[a],lo=Math.floor(g);
            const grid=clamp(lo+clamp(.5+(g-lo-.5)/this.smoothRoot,0,1),0,dims[a]-1);
            at[a]=Math.floor(grid);f[a]=grid-at[a];
        }
        let value=0;
        for(let z=0;z<=1;z++)for(let y=0;y<=1;y++){
            const row=dims[0]*(Math.min(at[1]+y,dims[1]-1)+dims[1]*Math.min(at[2]+z,dims[2]-1));
            const a=surfaceField[2*(row+at[0])],b=surfaceField[2*(row+Math.min(at[0]+1,dims[0]-1))];
            value+=(a+(b-a)*f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2]);
        }
        return value>=127.5;
    }
    nearestShown(p,surface){
        const lo=p.map((n,a)=>Math.floor(n/this.sp[a]));let closest=-1,best=Infinity;
        for(let k=0;k<8;k++){
            const c=lo.map((n,a)=>clamp(n+((k>>a)&1),0,this.dims[a]-1)),i=c[0]+this.dims[0]*(c[1]+this.dims[1]*c[2]);
            if(!visible(this.state.mask,this.labels[i])||surface[i]===255)continue;
            const dist=c.reduce((sum,n,a)=>sum+(n*this.sp[a]-p[a])**2,0);
            if(dist<best){best=dist;closest=i;}
        }
        return closest;
    }
    // Locate the displayed entry, including sub-voxel contours and clipping caps, before editing
    // the native labels. Keep the march and refinement in sync with the volume shader.
    displayedHit(origin,dir,surface=this.state.edit){
        if(!this.bricks)return this.ray(origin,dir,surface);
        const d=unit(dir),span=this.raySpan(origin,d);if(!span)return null;
        const {near,far}=span,{mask,shape}=this.bricks;
        const step=SURFACE_STEP*Math.min(...this.sp),soft=this.surfaceField&&this.smoothRoot>.01;
        let t=near+.0001,face=span.cap;
        while(t<=far+.0001){
            let p=add(origin,d,t);
            const g=p.map((n,a)=>n/this.sp[a]+.5),block=g.map((n,a)=>clamp(Math.floor(n/BRICK_SIZE),0,shape[a]-1));
            if(!(mask[block[0]+shape[0]*(block[1]+shape[1]*block[2])]&this.state.mask)){
                const skip=g.map((n,a)=>Math.abs(d[a])<1e-7?Infinity:((block[a]+(d[a]>=0?1:0))*BRICK_SIZE-n)*this.sp[a]/d[a]);
                t+=Math.max(.014,Math.min(...skip)+.012);face=false;continue;
            }
            let i=this.index(p);
            if(i>=0&&surface[i]!==255){
                const cap=face||surface[i]===128,native=visible(this.state.mask,this.labels[i]);
                if(cap||!soft){
                    if(native)return {i,id:this.labels[i],hu:this.hu[i],p,d};
                }else if(this.smoothOccupancy(p)){
                    let a=0,b=Math.min(step,t-near);
                    for(let n=0;n<REFINE_STEPS;n++){
                        const mid=(a+b)/2;if(this.smoothOccupancy(add(p,d,-mid)))a=mid;else b=mid;
                    }
                    const refined=add(p,d,-a),j=this.index(refined);
                    if(j>=0&&surface[j]===0){p=refined;i=j;}
                    if(!visible(this.state.mask,this.labels[i]))i=this.nearestShown(p,surface);
                    if(i>=0)return {i,id:this.labels[i],hu:this.hu[i],p,d};
                }
            }
            t+=step;face=false;
        }
        return null;
    }
    scalpelHit(origin,dir,surface=this.state.edit){
        const front=this.displayedHit(origin,dir,surface);
        // A grazing ray can flip from a vessel edge to a distant wall with a fraction of a
        // voxel of pointer motion. Resolve that ambiguity on the exposed side of the blade.
        const d=front?front.d:unit(dir),span=!front&&this.raySpan(origin,d);
        if(!front&&!span)return null;
        const [right,up]=planeBasis(d),radius=.25*Math.min(...this.sp),separation=2*norm(this.sp);
        const aim=front?add(front.p,origin,-1):d.map(n=>n*(span.near+span.far)/2);
        let closest=front;
        for(const offset of [right,up]){
            for(const sign of [-1,1]){
                const probe=add(aim,offset,sign*radius),raw=this.ray(origin,probe,surface);
                if(!raw||front&&dot(add(front.p,raw.p,-1),d)<separation)continue;
                const edge=this.displayedHit(origin,probe,surface);
                if(!edge||front&&dot(add(front.p,edge.p,-1),d)<=separation)continue;
                if(!closest||dot(add(closest.p,edge.p,-1),d)>0)closest=edge;
            }
        }
        return closest;
    }
    setMask(mask,group="custom",record=true){
        mask&=this.fullMask;
        if(mask!==this.state.mask&&record)this.state.history.push({kind:"layers",mask:this.state.mask,group:this.state.group});
        this.state.mask=mask;this.state.group=group;
    }
    neighbors(i,visit){
        const [nx,ny,nz]=this.dims,nxy=nx*ny,x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/nxy);
        if(x>0)visit(i-1);if(x+1<nx)visit(i+1);if(y>0)visit(i-nx);if(y+1<ny)visit(i+nx);
        if(z>0)visit(i-nxy);if(z+1<nz)visit(i+nxy);
    }
    cutSurface(origin,hit,stroke,depth,width){
        const {target,edit}=this.state,radius=width/2;
        const n=Math.max(1,Math.ceil(radius/(.7*Math.min(...this.sp)))),pitch=radius/n;
        const [right,up]=planeBasis(hit.d),toward=add(hit.p,origin,-1);
        const reach=radius+.5*norm(this.sp),markBoundary=i=>{if(edit[i]===0)edit[i]=128;};
        const remove=(i,id,offset,first)=>{
            // A brush straddling a silhouette must not jump to a distant surface beside the blade.
            if(offset===0&&norm(add(first.p,hit.p,-1))>reach)return false;
            if(offset>=depth||target&&id!==target)return false;
            const center=this.xyz(i);
            if(dot(add(center,first.p,-1),first.d)>depth||dot(add(center,hit.p,-1),hit.d)>depth)return false;
            if(edit[i]!==255){edit[i]=255;stroke.indices.push(i);this.neighbors(i,markBoundary);}
            return true;
        };
        // Each ray in the blade footprint starts at its own exposed surface. Air, hidden tissue,
        // a previous cut or an untargeted layer ends that column. The depth is in native millimetres.
        for(let y=-n;y<=n;y++){
            const span=Math.floor(Math.sqrt(n*n-y*y)),row=add(toward,up,y*pitch);
            for(let x=-span;x<=span;x++)this.ray(origin,add(row,right,x*pitch),stroke.surface,remove);
        }
    }
    finish(stroke){if(stroke?.length)this.state.history.push({kind:"cut",indices:Uint32Array.from(stroke)});}
    undo(){
        const op=this.state.history.pop();if(!op)return null;
        if(op.kind==="layers")this.setMask(op.mask,op.group,false);
        else{
            const edit=this.state.edit;
            for(const i of op.indices)edit[i]=0;
            const rebuild=i=>{if(edit[i]===255)return;edit[i]=0;this.neighbors(i,j=>{if(edit[j]===255)edit[i]=128;});};
            for(const i of op.indices){rebuild(i);this.neighbors(i,rebuild);}
        }
        return op.kind;
    }
}
