import {clamp} from "./model.js";
import {t,layerName} from "./i18n.js";

const B=globalThis.BABYLON, V=B.Vector3, Q=B.Quaternion;
const $=id=>document.getElementById(id);
const sides=["left","right"];
const movement=new Set(["KeyW","KeyA","KeyS","KeyD","KeyQ","KeyE","KeyZ","KeyX"]);
const vector=p=>new V(p.x,p.y,p.z);
let runtime;
function loadRuntime(){
    if(globalThis.IWER)return Promise.resolve();
    if(!runtime)runtime=new Promise((resolve,reject)=>{
        const script=document.createElement("script");script.src="./vendor/iwer.min.js";
        script.onload=resolve;script.onerror=()=>{script.remove();runtime=null;reject(Error("本地模拟器组件载入失败"));};
        document.head.append(script);
    });
    return runtime;
}
function newHand(side){
    return {uv:[side==="left"?.34:.53,.60],depth:.23,latched:false,mouse:false,desired:false,sent:false,queue:[]};
}

// Map a CSS cursor to the native XR view that rendered that pixel, including each eye's projection and offset.
function eyeRay(frame,pose,uv){
    const layer=frame.session.renderState.baseLayer;
    if(!layer)return null;
    const x=uv[0]*layer.framebufferWidth,y=(1-uv[1])*layer.framebufferHeight;
    for(const view of pose.views){
        const vp=layer.getViewport(view);
        if(!vp||vp.width<=0||x<vp.x||x>vp.x+vp.width||y<vp.y||y>vp.y+vp.height)continue;
        const clip=new V(2*(x-vp.x)/vp.width-1,2*(y-vp.y)/vp.height-1,0);
        const camera=V.TransformCoordinates(clip,B.Matrix.Invert(B.Matrix.FromArray(view.projectionMatrix)));
        const direction=V.TransformNormal(camera,B.Matrix.FromArray(view.transform.matrix)).normalize();
        return new B.Ray(vector(view.transform.position),direction,4);
    }
    return null;
}

export class MouseSimulator {
    constructor(desk){this.desk=desk;this.room=desk.room;this.canvas=desk.stage.canvas;}
    async start(){
        await Promise.all([loadRuntime(),this.desk.detection]);
        if(this.room.active||this.room.starting)return;
        const device=new IWER.XRDevice(IWER.metaQuest3);
        this.device=device;this.keys=new Set();this.hands={left:newHand("left"),right:newHand("right")};
        this.side="right";this.yaw=0;this.pitch=-.17;this.lastFrame=0;this.pointer=null;this.lastUV=null;
        this.mode=$("simInput").value;device.primaryInputMode=this.mode;
        device.visibilityMaskEnabled=false;this.setView();this.orientHead();
        try{
            device.installRuntime({forceInstall:true});this.installed=true;
            this.helper=await this.room.createHelper();
            if(!await this.room.enter(this))this.finish();
        }catch(error){this.finish();throw error;}
    }
    attach(){
        this.live=true;this.events=new AbortController();
        const on=(element,name,fn,opts={})=>element.addEventListener(name,fn,{...opts,signal:this.events.signal});
        this.canvas.classList.add("sim-canvas");$("simHud").hidden=false;$("simKeys").hidden=true;$("simHelp").setAttribute("aria-expanded","false");
        this.overflow=document.body.style.overflow;document.body.style.overflow="hidden";
        for(const el of document.querySelectorAll("body>header,body>main"))el.inert=true;
        on(this.canvas,"pointermove",e=>{
            if(this.pointer?.look){
                this.yaw-=(e.clientX-this.pointer.x)*.004;
                this.pitch=clamp(this.pitch-(e.clientY-this.pointer.y)*.004,-1.35,1.35);
                this.pointer.x=e.clientX;this.pointer.y=e.clientY;this.orientHead();
            }else this.point(e);
        });
        on(this.canvas,"pointerdown",e=>{
            if(this.pointer||![0,2].includes(e.button))return;
            e.preventDefault();this.canvas.focus({preventScroll:true});this.point(e);
            this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,look:e.button===2};
            this.canvas.setPointerCapture(e.pointerId);
            if(!this.pointer.look){this.hands[this.side].mouse=true;this.edge();}
        });
        on(this.canvas,"pointerup",e=>{
            if(this.pointer?.id!==e.pointerId||e.button!==(this.pointer.look?2:0))return;
            if(!this.pointer.look){this.point(e);this.hands[this.side].mouse=false;this.edge();}
            this.pointer=null;
            if(this.canvas.hasPointerCapture(e.pointerId))this.canvas.releasePointerCapture(e.pointerId);
        });
        for(const event of ["pointercancel","lostpointercapture"])on(this.canvas,event,()=>{if(this.pointer)this.cancelInput();});
        on(this.canvas,"contextmenu",e=>e.preventDefault());
        on(this.canvas,"wheel",e=>{
            e.preventDefault();this.point(e);const hand=this.hands[this.side];
            hand.depth=clamp(hand.depth-e.deltaY*.00045,.09,.9);
        },{passive:false});
        on(window,"keydown",e=>this.key(e,true));on(window,"keyup",e=>this.key(e,false));
        on(window,"blur",()=>this.cancelInput());
        on(document,"visibilitychange",()=>{if(document.hidden)this.cancelInput();});
        on($("simLeft"),"click",()=>this.chooseHand("left"));on($("simRight"),"click",()=>this.chooseHand("right"));
        on($("simLatch"),"click",()=>this.latch());
        on($("simInput"),"change",e=>{this.cancelInput();this.mode=e.target.value;this.device.primaryInputMode=this.mode;this.focus();});
        on($("simView"),"change",()=>{this.setView();this.focus();});
        on($("simLang"),"change",()=>this.focus());
        on($("simHelp"),"click",()=>{const p=$("simKeys");p.hidden=!p.hidden;$("simHelp").setAttribute("aria-expanded",String(!p.hidden));this.focus();});
        on($("simExit"),"click",()=>void this.room.leave());
        on(window,"resize",()=>{this.canvas.width=innerWidth;this.canvas.height=innerHeight;this.setView();});
        this.status();this.focus();
    }
    focus(){this.canvas.focus({preventScroll:true});}
    setView(){
        const stereo=$("simView").value==="stereo",aspect=innerWidth/innerHeight/(stereo?2:1);
        this.device.stereoEnabled=stereo;
        // Fit the left-hand panel in each eye when the desktop window is narrow.
        this.device.fovy=clamp(2*Math.atan(.84/aspect),1.18,2.4);
    }
    finish(){
        const device=this.device;if(!device)return;
        if(this.live){
            this.cancelInput();this.events.abort();this.live=false;
            this.canvas.classList.remove("sim-canvas");$("simHud").hidden=true;
            document.body.style.overflow=this.overflow;
            for(const el of document.querySelectorAll("body>header,body>main"))el.inert=false;
        }
        this.helper?.dispose();this.helper=null;
        if(this.installed)device.uninstallRuntime();this.installed=false;this.device=null;
        requestAnimationFrame(()=>{this.desk.stage.engine.resize(true);this.desk.stage.overlay();$("simulate").focus({preventScroll:true});});
    }
    orientHead(){
        const q=Q.RotationYawPitchRoll(this.yaw,this.pitch,0);this.device.quaternion.set(q.x,q.y,q.z,q.w);
    }
    point(e){
        const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
        this.lastUV=[clamp((e.clientX-rect.left)/rect.width,.0001,.9999),clamp((e.clientY-rect.top)/rect.height,.0001,.9999)];
        this.hands[this.side].uv=this.lastUV;
    }
    chooseHand(side){
        if(this.side!==side){
            const old=this.hands[this.side];old.mouse=false;this.edge();this.side=side;
            if(this.lastUV&&!this.hands[side].latched)this.hands[side].uv=this.lastUV;
        }
        this.status();this.focus();
    }
    latch(){const h=this.hands[this.side];h.latched=!h.latched;this.edge();this.status();this.focus();}
    edge(){
        const h=this.hands[this.side],down=h.mouse||h.latched;
        if(down!==h.desired){h.desired=down;h.queue.push({down,uv:h.uv.slice()});}
    }
    source(side){return this.mode==="hand"?this.device.hands[side]:this.device.controllers[side];}
    send(side,down){
        const source=this.source(side);
        if(this.mode==="hand")source.updatePinchValue(Number(down));
        else source.updateButtonValue("trigger",Number(down));
        this.hands[side].sent=down;
    }
    cancelInput(){
        const pointer=this.pointer;this.pointer=null;
        if(pointer&&this.canvas.hasPointerCapture(pointer.id))this.canvas.releasePointerCapture(pointer.id);
        this.keys.clear();
        for(const side of sides){
            const h=this.hands[side];h.latched=h.mouse=h.desired=false;h.queue.length=0;this.send(side,false);
        }
        if(this.room.active)this.desk.releaseAll();
        this.status();
    }
    key(e,down){
        if(e.code==="Escape"&&down){e.preventDefault();void this.room.leave();return;}
        if(e.ctrlKey||e.altKey||e.metaKey||down&&e.target.matches?.("input,select,textarea"))return;
        if(movement.has(e.code)){e.preventDefault();if(down)this.keys.add(e.code);else this.keys.delete(e.code);return;}
        if(!down||e.repeat)return;
        switch(e.code){
        case "Digit1":this.chooseHand("left");break;
        case "Digit2":this.chooseHand("right");break;
        case "KeyF":this.latch();break;
        case "KeyR":if(this.room.head)this.room.anchor(this.room.head);break;
        default:return;
        }
        e.preventDefault();
    }
    moveHead(dt){
        const n=key=>Number(this.keys.has(key));
        const v=new V(n("KeyD")-n("KeyA"),n("KeyE")-n("KeyQ"),n("KeyS")-n("KeyW"));
        if(v.lengthSquared()){
            const dir=v.normalize().rotateByQuaternionToRef(Q.RotationYawPitchRoll(this.yaw,0,0),new V());
            const p=vector(this.device.position).add(dir.scale(.46*dt));this.device.position.set(p.x,p.y,p.z);
        }
    }
    frame(frame,view,list){
        if(!this.live||this.room.ending)return;
        const now=performance.now(),dt=this.lastFrame?clamp((now-this.lastFrame)/1000,0,.1):0;this.lastFrame=now;
        this.moveHead(dt);
        for(const input of list){
            if(!sides.includes(input.side))continue;
            const hand=this.hands[input.side],event=hand.queue[0];
            if(input.side!==this.side&&!event)continue;
            const ray=eyeRay(frame,view,event?.uv||hand.uv);if(!ray)continue;
            const ready=this.pose(input,ray,hand,dt);
            // A fast click must still produce a tracked down frame and a tracked up frame.
            if(event){
                if(hand.sent===event.down&&input.pressed===event.down)hand.queue.shift();
                else if(hand.sent!==event.down&&ready)this.send(input.side,event.down);
            }
        }
        this.status();
    }
    pose(input,ray,hand,dt){
        const side=input.side,source=this.source(side);
        hand.eyeRay=ray;
        const surface=this.desk.tool==="scalpel"&&side===this.room.toolSide?this.desk.stroke?.surface:undefined;
        const target=this.room.pick(ray,surface).world||ray.origin.add(ray.direction.scale(1.5));
        // Keep the hand below the line of sight so the actual panel button or cut stays visible.
        const offset=new V(side==="left"?-.075:.075,-.07,0);
        offset.rotateByQuaternionToRef(this.room.head.q,offset);
        const next=ray.origin.add(ray.direction.scale(hand.depth)).add(offset),delta=next.subtract(input.p);
        const position=vector(source.position).add(delta);
        source.position.set(position.x,position.y,position.z);
        const direction=target.subtract(input.ray.origin.add(delta)).normalize();
        const alignment=V.Dot(direction,input.ray.direction);
        const turn=Q.FromUnitVectorsToRef(input.ray.direction,direction,new Q());
        const roll=side===this.side?(Number(this.keys.has("KeyX"))-Number(this.keys.has("KeyZ")))*dt*1.9:0;
        const wrist=source.quaternion,current=new Q(wrist.x,wrist.y,wrist.z,wrist.w);
        const q=Q.RotationAxis(direction,roll).multiply(turn).multiply(current).normalize();wrist.set(q.x,q.y,q.z,q.w);
        return delta.lengthSquared()<.000025&&alignment>.99995;
    }
    status(){
        if(!this.live)return;
        const side=this.side,hand=this.hands[side];
        if(this.controlsSide!==side||this.controlsLatch!==hand.latched){
            $("simLeft").setAttribute("aria-pressed",String(side==="left"));$("simRight").setAttribute("aria-pressed",String(side==="right"));
            $("simLatch").setAttribute("aria-pressed",String(hand.latched));this.controlsSide=side;this.controlsLatch=hand.latched;
        }
        const state=[...this.room.states.values()].find(s=>s.input.side===side);
        const label=state?.hoverButton|| (state?.hoverLayer?layerName(this.desk.vol.meta.layers[state.hoverLayer-1],this.desk.vol.meta):t("空处"));
        const press=t(state?.pressed?"按住":"松开")+(hand.latched?" · "+t("已锁定"):"");
        const title=t(side==="left"?"左手":"右手")+" · "+press+"　|　"+t("指向")+" · "+label+"　|　"+this.desk.stage.scale.toFixed(2)+"×";
        if($("simReadout").textContent!==title)$("simReadout").textContent=title;
    }
}
