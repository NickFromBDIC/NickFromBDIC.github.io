import "./volume-measure.js";
import "./volume-labels.js";
import {language} from "./i18n.js";
import {dot,visible} from "./model.js";
const B=globalThis.BABYLON,V=B.Vector3;

// Native RAS coordinates remain fixed as the volume is grabbed, scaled or rotated.
export function kidneyPin(hit){return hit&&{p:hit.p,layer:hit.id,i:hit.i};}
export function attachPins(d){
    const s=d.stage,scene=s.scene;
    const pins=new window.VolumeLabels({
        stage:s.canvas.parentElement,reset:document.getElementById("resetPose"),canvas:s.canvas,organ:"renal",
        chinese:()=>language==="zh",immersive:()=>d.room.active,
        valid:a=>Number.isSafeInteger(a.i)&&a.i>=0&&a.i<d.vol.labels.length&&a.layer>0&&a.layer===d.vol.labels[a.i],
        refresh:()=>d.room.refresh(),beforeAdd:()=>d.mode("move"),
        pick:e=>{
            if(d.loading||!s.fieldReady)return null;
            const r=s.rayToRAS(s.screenRay(e));
            return kidneyPin(d.vol.displayedHit(r.origin,r.d));
        },
        note:()=>language==="zh"?"标注固定于体素，可透过模型查看。":"Voxel anchors · Labels show through"
    });
    function createFlag(a){
        const tex=new B.DynamicTexture("Pin text",{width:512,height:64},scene,false);
        const ctx=tex.getContext(),color=pins.color(a);
        ctx.font="600 36px system-ui, sans-serif";ctx.textBaseline="middle";
        const length=Math.min(512,Math.ceil(ctx.measureText(a.name).width)+34);
        ctx.fillStyle=a===pins.current?"#194456":"#102636";ctx.fillRect(0,0,length,64);
        ctx.fillStyle=color;ctx.fillRect(0,0,6,64);ctx.fillText(a.name,17,32,478);
        tex.hasAlpha=true;tex.update();
        const flag=B.MeshBuilder.CreatePlane("Pin name",{width:8,height:1},scene);
        const mat=flag.material=new B.StandardMaterial("Pin name",scene);
        mat.disableLighting=true;mat.emissiveColor=B.Color3.White();mat.diffuseTexture=tex;
        mat.useAlphaFromDiffuseTexture=true;mat.backFaceCulling=false;
        flag.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
        const dot=B.MeshBuilder.CreateSphere("Pin point",{diameter:.32,segments:6},scene);
        const bead=dot.material=new B.StandardMaterial("Pin color",scene);
        bead.disableLighting=true;bead.emissiveColor=B.Color3.FromHexString(color);
        for(const m of [flag,dot]){m.isPickable=false;m.renderingGroupId=1}
        return {flag,dot,dispose(){flag.dispose(false,true);dot.dispose(false,true)}};
    }
    // The line follows the two transformed RAS anchors. Its label always reports model mm.
    let ruler=null;
    function drawDistance(points,cam){
        const segment=d.room.active&&pins.measure.segment(points);
        if(!segment){
            if(ruler){ruler.line.dispose();ruler.tag.dispose(false,true);ruler=null}
            return;
        }
        const [[,a],[,b],value]=segment;
        if(!ruler){
            const line=B.MeshBuilder.CreateLines("Measurement",{points:[a,b],updatable:true},scene);
            line.color=new B.Color3(.9,1,1);
            const tag=B.MeshBuilder.CreatePlane("Distance mm",{width:3.35,height:1},scene);
            const mat=tag.material=new B.StandardMaterial("Distance mm",scene);
            const tex=mat.diffuseTexture=new B.DynamicTexture("Distance text",{width:256,height:80},scene,false);
            mat.disableLighting=true;mat.emissiveColor=B.Color3.White();mat.backFaceCulling=false;
            tag.billboardMode=B.Mesh.BILLBOARDMODE_ALL;
            for(const mesh of [line,tag]){mesh.isPickable=false;mesh.renderingGroupId=1}
            ruler={line,tag,tex};
        }
        const {line,tag,tex}=ruler;
        if(ruler.value!==value){
            const ctx=tex.getContext();ctx.fillStyle="#103543";ctx.fillRect(0,0,256,80);
            ctx.font="600 44px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
            ctx.fillStyle="#b8fff0";ctx.fillText(value,128,40,232);tex.update();ruler.value=value;
        }
        B.MeshBuilder.CreateLines("Measurement",{points:[a,b],instance:line},scene);
        const mid=V.Center(a,b),h=Math.max(.006,V.Distance(mid,cam.globalPosition)*.044);
        const up=cam.getDirection(B.Axis.Y),right=cam.getDirection(B.Axis.X),heights=[];
        for(const [,pos] of points){
            const v=pos.subtract(mid);
            if(Math.abs(V.Dot(right,v))<h*8)heights.push(V.Dot(up,v)/h+.71);
        }
        tag.position.copyFrom(mid.add(up.scale(h*pins.measure.vrOffset(heights))));
        tag.scaling.setAll(h);
    }
    const flags=new Map();
    let version=-1;
    scene.onBeforeRenderObservable.add(()=>{
        if(version!==pins.version||!d.room.active&&flags.size){
            for(const f of flags.values())f.dispose();
            flags.clear();version=pins.version;
        }
        if(!pins.rows.length||!d.vol||d.loading){drawDistance([]);pins.project([]);return}
        const {mask,edit,plane}=d.vol.state,eq=plane.on?d.vol.equation():null;
        const mapped=[],c=s.canvas,cam=scene.activeCamera;
        const vp=new B.Viewport(0,0,c.clientWidth,c.clientHeight);
        for(const a of pins.rows){
            const shown=!a.hidden&&visible(mask,a.layer)&&edit[a.i]!==255&&(!eq||dot(a.p,eq)<=eq[3]+.15);
            let f=flags.get(a);
            if(f){f.flag.setEnabled(shown);f.dot.setEnabled(shown)}
            if(!shown)continue;
            const world=s.rasToWorld(a.p);
            if(!d.room.active){
                const p=V.Project(world,B.Matrix.IdentityReadOnly,s.camera.getTransformationMatrix(),vp);
                if(p.z>0&&p.z<1)mapped.push([a,p.x,p.y]);
                continue;
            }
            mapped.push([a,world]);
            if(!f){f=createFlag(a);flags.set(a,f)}
            const h=Math.max(.006,V.Distance(world,cam.globalPosition)*.044);
            f.dot.position.copyFrom(world);
            f.flag.position.copyFrom(world.add(cam.getDirection(B.Axis.X).scale(h*4.22)).add(cam.getDirection(B.Axis.Y).scale(h*.71)));
            f.dot.scaling.setAll(h);f.flag.scaling.setAll(h);
        }
        drawDistance(mapped,cam);pins.project(d.room.active?[]:mapped);
    });
    return pins;
}
