import {kidneyPin} from "./kidney-pins.js";
import {cases,add,dot,norm,clamp,visible} from "./model.js";
import {t,sideName,otherLanguage,layerName} from "./i18n.js";
const B=globalThis.BABYLON,V=B.Vector3,Q=B.Quaternion;
const pos=p=>new V(p.x,p.y,p.z),quat=q=>new Q(q.x,q.y,q.z,q.w);
const rot=(v,q)=>v.rotateByQuaternionToRef(q,new V());
const forward=q=>rot(new V(0,0,-1),q).normalize();
const distance=(a,b)=>V.Distance(a,b);
const digits=[
    ["wrist","thumb-metacarpal","thumb-phalanx-proximal","thumb-phalanx-distal","thumb-tip"],
    ...["index","middle","ring","pinky"].map(name=>["wrist",name+"-finger-metacarpal",name+"-finger-phalanx-proximal",name+"-finger-phalanx-intermediate",name+"-finger-phalanx-distal",name+"-finger-tip"])
];
const jointNames=[...new Set(digits.flat())];
function solid(scene,name,color){
    const m=new B.StandardMaterial(name,scene);m.disableLighting=true;m.diffuseColor=B.Color3.Black();m.emissiveColor=B.Color3.FromHexString(color);return m;
}
export class Room{
    constructor(desk){this.desk=desk;this.stage=desk.stage;this.tab="操作";this.toolSide="right";this.states=new Map();this.selected=new Set();this.buttons=[];this.note="";}
    async createHelper(){
        const helper=await B.WebXRExperienceHelper.CreateAsync(this.stage.scene);
        helper.camera.compensateOnFirstFrame=false;helper.camera.minZ=.018;helper.camera.maxZ=12;
        return helper;
    }
    status(){document.getElementById("xrHint").textContent=t(this.hint||"正在检测头显");}
    async detect(){
        try{
            const supported=!!navigator.xr&&await navigator.xr.isSessionSupported("immersive-vr");
            if(supported){
                this.hardwareHelper=this.helper=await this.createHelper();
                document.getElementById("handsVr").disabled=false;
                document.getElementById("enterVr").disabled=false;this.hint="头显已就绪";
            }else this.hint="桌面模式 · 连接 WebXR 头显可进入 VR";
        }catch{this.hint="桌面模式 · 检查头显连接";}
        if(!isSecureContext)this.hint="桌面模式 · 头显需通过 HTTPS 访问";this.status();
    }
    async enter(sim=null,handsOnly=false){
        if(this.active||this.starting||!this.desk.vol||(!sim&&(!this.hardwareHelper||this.desk.simStarting)))return false;
        this.handsOnly=handsOnly;this.openHands=new Set();this.pulses=new Set();this.tracked=0;
        this.desk.pins.close();this.desk.releaseAll();this.starting=true;this.sim=sim;this.helper=sim?.helper||this.hardwareHelper;
        let target;
        try{
            this.setupScene();
            const manager=this.helper.sessionManager;
            target=manager.getWebXRRenderTarget({canvasElement:this.stage.canvas,canvasOptions:{antialias:false,depth:true,stencil:false,alpha:false,framebufferScaleFactor:.8}});
            await this.helper.enterXRAsync("immersive-vr","local-floor",target,handsOnly?{requiredFeatures:["hand-tracking"],optionalFeatures:["tracked-sources"]}:{optionalFeatures:["hand-tracking"]});
            this.active=true;this.stage.immersive=true;this.needsAnchor=true;this.board.setEnabled(true);
            const session=manager.session,down=e=>{this.selected.add(e.inputSource);this.pulses.add(e.inputSource)},up=e=>this.selected.delete(e.inputSource);
            session.addEventListener("selectstart",down);session.addEventListener("selectend",up);
            const obs=manager.onXRFrameObservable.add(frame=>this.nativeFrame(frame,manager.referenceSpace));
            manager.onXRSessionEnded.addOnce(()=>{
                session.removeEventListener("selectstart",down);session.removeEventListener("selectend",up);manager.onXRFrameObservable.remove(obs);
                this.exitScene();target.dispose();this.sim=null;this.helper=this.hardwareHelper;
                sim?.finish();this.desk.say("已返回桌面视图");
            });
            sim?.attach();this.refresh();return true;
        }catch(e){this.exitScene();target?.dispose();this.sim=null;this.helper=this.hardwareHelper;
            this.desk.say(()=>handsOnly?t("手部追踪不可用，请检查头显权限或使用普通 VR"):t("无法进入 VR　{error}",{error:t(e.message||String(e))}));return false;}
        finally{this.starting=false;}
    }
    async leave(){if(!this.active||this.ending)return;this.ending=true;try{await this.helper.exitXRAsync();}finally{this.ending=false;}}
    setupScene(){
        if(this.board)return;const s=this.stage.scene;
        this.board=B.MeshBuilder.CreatePlane("头显操作台",{size:1,sideOrientation:B.Mesh.DOUBLESIDE},s);
        this.board.scaling.set(.33,.47,1);this.board.rotationQuaternion=Q.Identity();this.board.setEnabled(false);
        this.paper=new B.DynamicTexture("VR 工具与原始 CT",{width:768,height:1088},s,false,B.Texture.BILINEAR_SAMPLINGMODE);
        this.paper.hasAlpha=false;this.paper.wrapU=this.paper.wrapV=B.Texture.CLAMP_ADDRESSMODE;
        const ui=new B.ShaderMaterial("原色操作面板",s,{
            vertexSource:"precision highp float; attribute vec3 position; uniform mat4 worldViewProjection; varying vec2 pageUV; void main(){pageUV=vec2(.5+position.x,.5-position.y);gl_Position=worldViewProjection*vec4(position,1.);}",
            fragmentSource:"precision highp float; varying vec2 pageUV; uniform sampler2D page; void main(){gl_FragColor=texture2D(page,pageUV);}"
        },{attributes:["position"],uniforms:["worldViewProjection"],samplers:["page"]});
        ui.setTexture("page",this.paper);ui.backFaceCulling=false;this.board.material=ui;
        this.steel=solid(s,"刀刃","#c7dddd");this.grip=solid(s,"持柄","#327c7d");this.point=solid(s,"手势位置","#f4bf80");this.left=solid(s,"左手","#7cd6cb");
    }
    anchor(head){
        const dir=forward(head.q);dir.y=0;if(dir.lengthSquared()<.01)dir.set(0,0,-1);dir.normalize();
        const right=V.Cross(dir,V.Up()).normalize();
        const center=head.p.add(dir.scale(.54));center.y-=.17;
        this.stage.root.position.copyFrom(center);
        const toward=head.p.subtract(center);toward.y=0;toward.normalize();
        this.stage.root.rotationQuaternion=Q.RotationYawPitchRoll(Math.atan2(toward.x,toward.z)+Math.PI-.25,.12,0);
        this.board.position.copyFrom(head.p.add(dir.scale(.62)).subtract(right.scale(.285)));this.board.position.y-=.12;
        const look=head.p.subtract(this.board.position).normalize();
        this.board.rotationQuaternion=Q.RotationYawPitchRoll(Math.atan2(look.x,look.z),-Math.asin(look.y),0);
        this.board.computeWorldMatrix(true);this.stage.root.computeWorldMatrix(true);this.needsAnchor=false;
    }
    exitScene(){
        this.desk.endStroke();this.release();this.selected.clear();
        for(const state of this.states.values())this.disposeInput(state.visual);
        this.states.clear();this.desk.pins.close();if(this.desk.tool==="pin")this.desk.tool="move";this.head=null;this.board?.setEnabled(false);this.active=false;this.stage.immersive=false;
        if(this.desk.vol){this.stage.resetPose();this.stage.focus();this.desk.sync(true);}
    }
    release(){this.double=null;this.owner=null;for(const state of this.states.values())state.action=null;}
    message(text){this.note=text;if(this.active)this.refresh();}
    handVisual(key){
        const s=this.stage.scene,root=new B.TransformNode("输入姿态",s);
        const bead=B.MeshBuilder.CreateSphere("捏合点",{diameter:.012,segments:7},s);bead.parent=root;bead.material=key==="left"?this.left:this.point;
        const handle=B.MeshBuilder.CreateCylinder("虚拟刀柄",{height:.074,diameter:.011,tessellation:9},s);
        handle.rotation.x=Math.PI/2;handle.position.z=-.036;handle.parent=root;handle.material=this.grip;
        const blade=new B.Mesh("虚拟刀刃",s),shape=[[.002,-.069],[.006,-.077],[.004,-.085],[-.002,-.095],[-.004,-.084],[-.003,-.069]];
        const positions=[],indices=[],normals=[],n=shape.length;
        for(const x of [-.0014,.0014])for(const [y,z] of shape)positions.push(x,y,z);
        for(let i=1;i<n-1;i++)indices.push(0,i+1,i,n,n+i,n+i+1);
        for(let i=0;i<n;i++){const j=(i+1)%n;indices.push(i,j,n+j,i,n+j,n+i);}
        B.VertexData.ComputeNormals(positions,indices,normals);
        const data=new B.VertexData();data.positions=positions;data.indices=indices;data.normals=normals;data.applyToMesh(blade);
        blade.parent=root;blade.material=this.steel;
        const cursor=B.MeshBuilder.CreateSphere("指向位置",{diameter:.006,segments:6},s);cursor.material=this.point;
        const beam=B.MeshBuilder.CreateLines("指向射线",{points:[new V(),new V()],updatable:true},s);
        beam.color=new B.Color3(.47,.67,.67);beam.alpha=.65;beam.isPickable=false;
        const skeleton=B.MeshBuilder.CreateLineSystem("追踪手形",{lines:digits.map(chain=>chain.map(()=>new V())),updatable:true},s);
        skeleton.color=key==="left"?new B.Color3(.47,.78,.76):new B.Color3(.89,.71,.55);skeleton.isPickable=false;
        return {root,bead,handle,blade,cursor,beam,skeleton};
    }
    disposeInput(v){if(v){v.root.dispose();v.cursor.dispose();v.beam.dispose();v.skeleton.dispose();}}
    nativeFrame(frame,reference){
        const view=frame.getViewerPose(reference);
        if(!view){this.process([]);this.openHands.clear();this.pulses.clear();return;}
        const head={p:pos(view.transform.position),q:quat(view.transform.orientation)};
        if(this.needsAnchor)this.anchor(head);this.head=head;
        const list=[],byHand=new Map(),session=frame.session;
        const pose=(space,joint=false)=>{
            if(!space)return;
            if(joint)try{const p=frame.getJointPose?.(space,reference);if(p)return p.transform;}catch{}
            try{return frame.getPose(space,reference)?.transform;}catch{}
        };
        // Some runtimes expose hands only via trackedSources while using controllers.
        const sources=new Set([...(session.inputSources||[]),...(session.trackedSources||[]),...this.pulses]);
        for(const src of sources){
            const hand=!!src.hand||src.profiles?.some(p=>p.includes("hand-select")||p.includes("hand-tracking"));
            if(!hand&&this.handsOnly)continue;
            const side=src.handedness,ptr=pose(src.targetRaySpace),grip=pose(src.gripSpace);
            let p=grip?pos(grip.position):ptr?pos(ptr.position):null,joints=null;
            let pressed=this.selected.has(src)||this.pulses.has(src)||!!src.gamepad?.buttons[0]?.pressed;
            const key=hand?"hand-"+side:src;
            if(hand){
                joints={};
                for(const name of jointNames){
                    const j=pose(src.hand?.get?.(name),true);
                    if(j)joints[name]=pos(j.position);
                }
                const a=joints["index-finger-tip"],b=joints["thumb-tip"];
                p=a&&b?V.Center(a,b):a||b||joints.wrist||p;
                if(!p)continue;
                if(a&&b)pressed=pressed||distance(a,b)<(this.states.get(key)?.pressed ? .031 : .021);
                if(!Object.keys(joints).length)joints=null;
            }
            if(!p||(!ptr&&!hand))continue;
            const q=ptr?quat(ptr.orientation):head.q;
            const origin=ptr?pos(ptr.position):p;
            const dir=ptr?forward(q):p.subtract(head.p).normalize();
            if(dir.lengthSquared()<.1)continue;
            const input={key,side,p,q:grip?quat(grip.orientation):q,aim:q,ray:new B.Ray(origin,dir,4),pressed,joints};
            if(!hand)list.push(input);
            else{
                const last=byHand.get(side);
                if(last){input.pressed ||=last.pressed;input.joints ||=last.joints;}
                byHand.set(side,input);
            }
        }
        this.pulses.clear();
        for(const side of this.openHands)if(!byHand.has(side))this.openHands.delete(side);
        for(const input of byHand.values()){
            if(!input.pressed)this.openHands.add(input.side);
            if(!this.openHands.has(input.side))input.pressed=false;
            list.push(input);
        }
        if(this.tracked!==byHand.size){this.tracked=byHand.size;if(this.handsOnly)this.refresh();}
        this.process(list);
        this.sim?.frame(frame,view,list);
    }
    boardHit(ray){
        if(!this.board?.isEnabled())return null;
        const inv=B.Matrix.Invert(this.board.computeWorldMatrix(true));
        const o=V.TransformCoordinates(ray.origin,inv),d=V.TransformNormal(ray.direction,inv);
        if(Math.abs(d.z)<.00001)return null;const t=-o.z/d.z;if(t<0||t>3)return null;
        const uv=o.add(d.scale(t)),x=(uv.x+.5)*768,y=(.5-uv.y)*1088;
        if(x<0||x>768||y<0||y>1088)return null;
        const probe=this.tab==="剖面"&&x>=220&&x<545&&y>=190&&y<515?[(x-220)/325,(y-190)/325]:null;
        return {button:this.buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h),probe,world:ray.origin.add(ray.direction.scale(t))};
    }
    pick(ray,input){
        // A stroke keeps the blade's input until release. Before a stroke, the
        // blade can select a panel in front of tissue or cut tissue in front of it.
        const stroke=input.holdsBlade&&this.owner===input.key?this.desk.stroke:null;
        const ui=stroke?null:this.boardHit(ray);
        const hit=!this.desk.loading&&(!ui||input.holdsBlade)?this.desk.hoverHit(ray,stroke?.surface):null;
        const world=hit&&this.stage.rasToWorld(hit.p);
        if(ui&&(!world||V.DistanceSquared(ray.origin,ui.world)<=V.DistanceSquared(ray.origin,world))){
            return {ui,hit:null,world:ui.world};
        }
        return {ui:null,hit,world};
    }
    bladeSight(tip,point,surface){
        const vol=this.desk.vol,i=vol.index(this.stage.worldToRAS(tip));
        if(i>=0&&visible(vol.state.mask,vol.labels[i])&&surface[i]!==255)point=tip;
        if(!point||!this.head)return null;
        const dir=point.subtract(this.head.p);
        return dir.lengthSquared()>1e-10?new B.Ray(this.head.p,dir.normalize()):null;
    }
    beginGrab(st,input){st.action="grab";st.grab={p:input.p.clone(),q:input.q.clone(),root:this.stage.root.position.clone(),rotation:this.stage.root.rotationQuaternion.clone()};}
    process(list){
        if(!this.desk.vol)return;
        const seen=new Set(),grabs=[];
        const instrument=list.find(x=>x.side===this.toolSide)||list[0];
        for(const input of list){
            const {key,p,q,ray,pressed}=input;seen.add(key);
            if(!this.states.has(key))this.states.set(key,{pressed:false,visual:this.handVisual(input.side)});
            const st=this.states.get(key),v=st.visual,aim=input.aim||q;
            st.input=input;v.root.setEnabled(true);v.root.position.copyFrom(p);v.root.rotationQuaternion=aim;
            const tool=this.desk.tool,holdsBlade=tool==="scalpel"&&key===instrument.key;
            input.holdsBlade=holdsBlade;
            v.blade.setEnabled(holdsBlade);v.handle.setEnabled(holdsBlade);
            const tip=p.add(forward(aim).scale(.095));
            const surface=this.desk.stroke?.surface||this.desk.vol.state.edit;
            const eyeRay=(holdsBlade||tool==="pin")&&this.sim?.side===input.side?this.sim.hands[input.side].eyeRay:null;
            let toolRay=eyeRay||ray;
            let {ui,hit,world}=this.pick(toolRay,input);
            // On a headset the hand aims the tool, but the observer determines which surface
            // is exposed. A tracked tip or grip embedded in the volume must not start a deep cut.
            if(holdsBlade&&!ui&&!eyeRay&&!this.desk.loading){
                toolRay=this.bladeSight(tip,world,surface);
                hit=toolRay&&this.desk.hoverHit(toolRay,surface);world=hit&&this.stage.rasToWorld(hit.p);
            }
            st.hoverButton=ui?.button?.title;st.hoverLayer=hit?.id;
            const marker=world;v.cursor.setEnabled(!!marker);if(marker)v.cursor.position.copyFrom(marker);
            v.beam.setEnabled(!!marker);if(marker)B.MeshBuilder.CreateLines("指向射线",{points:[ray.origin,marker],instance:v.beam},this.stage.scene);
            v.skeleton.setEnabled(!!input.joints);
            if(input.joints)B.MeshBuilder.CreateLineSystem("追踪手形",{lines:digits.map(chain=>{let last=input.joints.wrist||p;return chain.map(j=>last=input.joints[j]||last)}),instance:v.skeleton},this.stage.scene);
            if(pressed&&!st.pressed){
                if(ui){st.action="ui";if(ui.probe){this.desk.say(this.desk.section.probe(...ui.probe));}else ui.button?.run();}
                else if(!this.desk.loading){
                    const otherGrab=[...this.states.values()].some(s=>s!==st&&s.action==="grab");
                    const canGrab=tool==="move"||(tool==="scalpel"&&!holdsBlade);
                    if(tool==="pin"){if(hit){st.action="ui";this.desk.pins.add(kidneyPin(hit));this.desk.mode("move");}}
                    else if(canGrab&&(hit||otherGrab))this.beginGrab(st,input);
                    else if(!canGrab&&!this.owner){
                        if(this.desk.beginTool(toolRay,tool==="plane"?tip:null)){st.action=tool;if(tool!=="remove")this.owner=key;}
                    }
                }
            }else if(pressed&&st.action!=="ui"&&this.owner===key){
                this.desk.continueTool(toolRay,tool==="plane"?tip:null);
            }
            if(!pressed&&st.pressed){if(this.owner===key){this.desk.endStroke();if(st.action==="plane")this.desk.sync(true);this.owner=null;}st.action=null;}
            st.pressed=pressed;if(pressed&&st.action==="grab")grabs.push(st);
        }
        for(const [key,st] of this.states)if(!seen.has(key)){
            if(this.owner===key){this.desk.endStroke();this.owner=null;}
            this.disposeInput(st.visual);this.states.delete(key);this.selected.delete(key);
        }
        this.transform(grabs);
    }
    transform(grabs){
        const root=this.stage.root;
        if(grabs.length>=2){
            const [a,b]=grabs.slice(0,2).map(s=>s.input.p),v=b.subtract(a),len=v.length();if(len<.035)return;
            const mid=V.Center(a,b);
            if(!this.double){this.double={mid,v:v.scale(1/len),len,scale:this.stage.scale,root:root.position.clone(),q:root.rotationQuaternion.clone()};return;}
            const start=this.double,turn=Q.FromUnitVectorsToRef(start.v,v.scale(1/len),new Q());
            this.stage.setScale(start.scale*len/start.len);const scale=this.stage.scale/start.scale;
            root.position.copyFrom(mid.add(rot(start.root.subtract(start.mid),turn).scale(scale)));
            root.rotationQuaternion=turn.multiply(start.q).normalize();this.updateScale();
        }else{
            if(this.double){this.double=null;if(grabs[0])this.beginGrab(grabs[0],grabs[0].input);}
            if(grabs.length){const st=grabs[0],g=st.grab,input=st.input,turn=input.q.multiply(Q.Inverse(g.q));
                root.position.copyFrom(input.p.add(rot(g.root.subtract(g.p),turn)));root.rotationQuaternion=turn.multiply(g.rotation).normalize();}
        }
    }
    updateScale(){document.getElementById("scaleOut").textContent=this.stage.scale.toFixed(1)+"×";}
    refresh(){
        if(!this.active||!this.paper||!this.desk.vol)return;
        const d=this.desk,v=d.vol,st=v.state,o=d.options,ctx=this.paper.getContext(),w=768;
        ctx.fillStyle="#13292f";ctx.fillRect(0,0,w,1088);this.buttons=[];
        const text=(s,x,y,sz=28,color="#eaf3f0",limit=720)=>{ctx.font=sz+"px Microsoft YaHei, sans-serif";ctx.fillStyle=color;ctx.textBaseline="middle";ctx.fillText(s,x,y,limit);};
        const button=(title,x,y,width,run,on=false,h=62)=>{
            ctx.fillStyle=on?"#287773":"#264147";ctx.fillRect(x,y,width,h);ctx.strokeStyle="#66817f";ctx.strokeRect(x+.5,y+.5,width-1,h-1);
            title=t(title);text(title,x+12,y+h/2,25,"#eaf3f0",width-24);this.buttons.push({title,x,y,w:width,h,run});
        };
        const row=(y,arr)=>{
            const cw=(720-(arr.length-1)*8)/arr.length;
            arr.forEach(([str,fn,on],i)=>button(str,24+i*(cw+8),y,cw,fn,on));
        };
        text(t("肾脏 VR 阅片台"),24,36,35,"#eaf3f0",450);text((d.loading?t("载入中")+"　":"")+d.caseId+"　"+sideName(v.meta.side)+"　"+v.meta.tumorMl.toFixed(1)+" mL",24,89,24,"#b6d2cc");
        button(otherLanguage().action,490,12,254,()=>d.language(),false,50);
        row(118,["操作","病例","图层","剖面","标注","测距"].map(name=>[name,()=>{
            if(name!=="标注"){if(d.tool==="pin")d.mode("move");d.pins.panelEdit=d.pins.confirm=null;}
            d.pins.measure.pick=null;this.tab=name;
            if(name==="测距"&&!d.loading)d.pins.measure.start();
            if(name==="病例"){this.casePage=Math.floor(Math.max(0,cases.indexOf(d.caseId))/7);void d.library();}
            this.refresh();
        },this.tab===name]));
        if(this.tab==="测距"){
            if(d.loading)text(t("载入中"),24,270);
            else d.pins.measure.panel({
                button:(s,x,y,width,h,run,on)=>button(s,24+(x-22)*1.2,200+(y-350)*1.25,width*1.2,run,on,h*1.24),
                text:(s,x,y,sz,color)=>{ctx.textAlign="center";text(s,384,200+(y-350)*1.25,sz,color,680);ctx.textAlign="left";},
                openLabels:()=>{this.tab="标注";this.refresh();}
            });
        }else if(this.tab==="标注"){
            if(d.loading)text(t("载入中"),24,270);
            else d.pins.panel(
                (label,x,y,width,h,run,on)=>button(label,24+(x-22)*1.2,200+(y-350)*1.25,width*1.2,run,on,h*1.24),
                (s,x,y,sz,color)=>{ctx.textAlign="center";text(s,384,200+(y-350)*1.25,sz,color,680);ctx.textAlign="left";},
                d.tool==="pin",on=>d.mode(on?"pin":"move"));
        }else if(this.tab==="病例"){
            const pages=Math.ceil(cases.length/7),page=clamp(this.casePage||0,0,pages-1);
            cases.slice(page*7,page*7+7).forEach((id,i)=>button(id,24,201+i*76,720,()=>void d.open(id),d.caseId===id));
            if(pages>1){
                if(page>0)button("上一页",24,742,210,()=>{this.casePage=page-1;this.refresh();});
                text((page+1)+" / "+pages,345,773,24);
                if(page+1<pages)button("下一页",534,742,210,()=>{this.casePage=page+1;this.refresh();});
            }
            button("返回阅片台导入",24,827,720,async()=>{await this.leave();await d.importer.show();});
            text(t("切换后可回到本次会话中的切口。"),24,933,23);
        }else if(this.tab==="图层"){
            row(202,["all","inside","vessel","tumor"].map((g,i)=>[["全部","肾内部","血管","肿瘤"][i],()=>d.preset(g),st.group===g]));
            v.meta.layers.forEach((l,i)=>button((visible(st.mask,l.id)?"✓ ":"　")+layerName(l,v.meta)+"  "+l.ml.toFixed(1)+" mL",24,279+66*i,720,()=>{
                if(l.voxels){v.setMask(st.mask^(1<<l.id));d.changedLayers();}},visible(st.mask,l.id),57));
        }else if(this.tab==="剖面"){
            ctx.drawImage(document.getElementById("mpr"),220,190,325,325);
            row(526,[["切开",()=>{st.plane.on=!st.plane.on;d.sync(true);},st.plane.on],["翻面",()=>{st.plane.flip*=-1;d.sync(true);}],["手持切面",()=>d.mode("plane"),d.tool==="plane"]]);
            row(597,[["冠状",()=>d.plane("cor")],["矢状",()=>d.plane("sag")],["轴位",()=>d.plane("axi")],["瘤心",()=>d.plane("hilum")]]);
            row(668,[[t("位置")+" −2 mm",()=>{st.plane.off-=2;d.sync(true);}],[t("位置")+" +2 mm",()=>{st.plane.off+=2;d.sync(true);}]]);
            row(739,[[t("方位")+" −5°",()=>{st.plane.az=clamp(st.plane.az-5,-180,180);d.sync(true);}],[t("方位")+" +5°",()=>{st.plane.az=clamp(st.plane.az+5,-180,180);d.sync(true);}]]);
            row(810,[[t("倾角")+" −5°",()=>{st.plane.el=clamp(st.plane.el-5,-90,90);d.sync(true);}],[t("倾角")+" +5°",()=>{st.plane.el=clamp(st.plane.el+5,-90,90);d.sync(true);}]]);
            row(881,[["灰度 / 着色",()=>{o.tint=o.tint?0:48;d.sync(true);}],["切换 CT 窗",()=>{o.window=o.window[0]===-50?[-100,450]:[-50,250];d.sync(true);}]]);
        }else{
            row(201,[["抓取",()=>d.mode("move"),d.tool==="move"],["移除结构",()=>d.mode("remove"),d.tool==="remove"],["手术刀",()=>d.mode("scalpel"),d.tool==="scalpel"]]);
            row(273,[["撤销",()=>d.undo()],["实际尺寸 1:1",()=>d.scale(1)],["重新居中",()=>{if(this.head)this.anchor(this.head);}]]);
            row(345,[["缩小",()=>d.scale(this.stage.scale/1.2)],["放大",()=>d.scale(this.stage.scale*1.2)]]);
            text(t("表面平滑度")+"  "+o.smooth+"%",24,451,27);
            row(480,[[t("平滑")+" −10%",()=>{o.smooth=clamp(o.smooth-10,0,100);d.sync();}],[t("平滑")+" +10%",()=>{o.smooth=clamp(o.smooth+10,0,100);d.sync();}]]);
            row(552,[[o.material?"组织材质":"分区色",()=>{o.material=!o.material;d.sync();},o.material],[t("纹理")+" "+o.texture+"%",()=>{o.texture=o.texture>=100?0:Math.min(100,o.texture+20);d.sync();}]]);
            if(d.tool==="scalpel"){
                row(634,[[t("刀深")+" "+o.depth+" mm",()=>{o.depth=o.depth>=28?4:Math.min(30,o.depth+4);d.sync();}],[t("切口宽")+" "+o.width+" mm",()=>{o.width=o.width>=12?2:o.width+1;d.sync();}]]);
                row(706,[[t("作用范围")+"　"+(st.target?layerName(v.meta.layers[st.target-1],v.meta):t("全部可见")),()=>{const ids=[0,...v.meta.layers.filter(l=>l.voxels).map(l=>l.id)];st.target=ids[(ids.indexOf(st.target)+1)%ids.length];d.sync();}],
                    [t("持刀")+"　"+t(this.toolSide==="right"?"右手":"左手"),()=>{d.releaseAll();this.toolSide=this.toolSide==="right"?"left":"right";this.refresh();}]]);
                text(t("持刀手捏住划动，另一只手可扶住模型。"),24,810,24);
            }else{text(t("指向结构后捏合，或按手柄扳机。"),24,680,24);text(t("单手移动或转腕旋转，双手拉开缩放。"),24,737,23);}
        }
        if(this.note)text(this.note,24,976,21,"#efcb9e");
        button("退出 VR",24,1009,170,()=>void this.leave(),false,54);
        if(this.handsOnly)text(this.tracked?t("追踪手数 {n} · 捏合选择",{n:this.tracked}):t("请在头显中开启手部追踪并抬起双手"),211,1036,22,"#8ff5d7",530);
        this.paper.update(false);
    }
}
