import {cases,bundledCases,casePath,fetchCase,CaseVolume,add,dot,norm,unit,clamp,visible} from "./model.js";
import {CaseImporter} from "./import-case.js";
import {browserCases,listBrowserCases} from "./browser-cases.js";
import {Stage} from "./stage.js";
import {Section} from "./section.js";
import {attachPins} from "./kidney-pins.js";
import {Room} from "./vr.js";
import {language,t,layerName,sideName,registerLabels,applyLanguage,otherLanguage} from "./i18n.js";
const $=id=>document.getElementById(id);
const q=(sel)=>[...document.querySelectorAll(sel)];
const pressed=(e,on)=>e.setAttribute("aria-pressed",String(on));
const groups={inside:[2,3,4,5,6,7,8,9],vessel:[4,5],tumor:[6,7,8]};
const hints={pin:"指向模型，捏合或按扳机添加标注",move:"拖动旋转 · 滚轮缩放",remove:"点选可见结构以移除整个图层",scalpel:"按住拖划切口 · 刀深按原始毫米计算",plane:"拖动放置剖面"};

export class Desk{
    constructor(){
        this.options={smooth:55,texture:65,material:true,tint:48,window:[-50,250],depth:13,width:5};
        this.saved=new Map();this.caseCards=new Map();this.caseId="";this.tool="move";this.seq=0;
        this.section=new Section($("mpr"),s=>$("huRead").textContent=s);
        this.stage=new Stage($("scene"),s=>this.say(s));
        this.room=new Room(this);this.pins=attachPins(this);
        this.importer=new CaseImporter(this);
        this.bind();void this.library();void this.open(cases[0]);this.detection=this.room.detect();
    }
    say(message){this.feedback=message;const s=typeof message==="function"?message():t(message);$("feedback").textContent=s;this.room?.message(s);}
    language(value=otherLanguage().code){
        applyLanguage(value);this.pins.ui();
        for(const card of this.caseCards.values())this.cardLabel(card);
        if(this.vol){this.buildLayers();this.sync(true);this.stage.overlay();}
        this.room.status();this.loadingLabel();this.say(this.feedback||"");
        $("huRead").textContent=this.section.lastProbe?this.section.lastProbe():t("移至剖面读取 HU");
        this.simulator?.status();
        this.importer.render();
    }
    cardLabel(card){card.label.textContent=card.meta?sideName(card.meta.side)+" · "+card.meta.tumorMl.toFixed(1)+" mL":card.failed?t("载入时重试"):"KiTS23";}
    loadingLabel(){
        if(this.loading)$("loading").textContent=t("正在载入 {id}…",{id:this.pendingId});
        else if(this.loadError)$("loading").textContent=t("载入失败　{error}",{error:t(this.loadError)});
    }
    async library(){
        this.addCards(bundledCases);
        if(browserCases){
            const records=await listBrowserCases().catch(()=>[]);
            for(const record of records)this.addCards([record.meta.id],record);
            this.room.refresh();
            return;
        }
        const response=await fetch("./imported/index.json",{cache:"no-store"}).catch(()=>null);
        if(!response?.ok)return;
        const index=await response.json().catch(()=>null);
        if(Array.isArray(index?.cases)){
            this.addCards(index.cases.filter(id=>typeof id==="string"&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(id)));
            this.room.refresh();
        }
    }
    addCards(ids,local=null){
        for(const id of ids){
            if(this.caseCards.has(id))continue;
            if(!cases.includes(id))cases.push(id);
            const b=document.createElement("button");b.className="case";b.dataset.case=id;
            const im=new Image();im.alt="";
            if(local){
                const url=URL.createObjectURL(local.thumbnail);im.onload=im.onerror=()=>URL.revokeObjectURL(url);im.src=url;
            }else im.src=casePath(id)+"coronal.png";
            const caption=document.createElement("span"),name=document.createElement("b"),small=document.createElement("small");
            name.textContent=id;small.textContent="KiTS23";caption.append(name,small);b.append(im,caption);
            b.onclick=()=>void this.open(id);$("cases").append(b);
            const card={label:small};this.caseCards.set(id,card);
            if(local){card.meta=local.meta;this.cardLabel(card);}
            else fetch(casePath(id)+"meta.json").then(r=>r.json()).then(m=>{card.meta=m;this.cardLabel(card);}).catch(()=>{card.failed=true;this.cardLabel(card);});
        }
    }
    async open(id){
        if(!cases.includes(id))return;
        this.releaseAll();const serial=++this.seq;this.aborter?.abort();this.aborter=new AbortController();
        this.pins.close();this.pins.toggle.disabled=this.pins.measure.toggle.disabled=true;if(this.tool==="pin")this.tool="move";
        this.loading=true;this.pendingId=id;this.loadError=null;$("loading").hidden=false;this.loadingLabel();this.room?.refresh();
        try{
            const data=await fetchCase(id,this.aborter.signal);if(serial!==this.seq)return;
            const vol=new CaseVolume(data,this.saved.get(id));this.saved.set(id,vol.state);this.vol=vol;this.caseId=id;
            this.stage.load(vol,this.options);this.buildLayers();this.loading=false;this.pins.switchCase(id,bundledCases.includes(id));this.sync(true);$("loading").hidden=true;
            this.section.lastProbe=null;$("huRead").textContent=t("移至剖面读取 HU");this.say("");document.documentElement.dataset.case=id;$("simulate").disabled=false;
        }catch(error){if(serial!==this.seq||error.name==="AbortError")return;this.loading=false;
            this.pins.ui();this.loadError=error.message;this.loadingLabel();this.say("可重新选择病例再试");this.room?.refresh();}
    }
    buildLayers(){
        const v=this.vol;$("layers").replaceChildren();$("target").replaceChildren(new Option(t("全部可见结构"),"0"));
        for(const l of v.meta.layers){
            const row=document.createElement("label");row.className="layer";
            const check=document.createElement("input");check.type="checkbox";check.dataset.layer=l.id;check.disabled=!l.voxels;
            check.onchange=()=>{this.vol.setMask(this.vol.state.mask^(1<<l.id));this.changedLayers();};
            const color=document.createElement("span");color.className="swatch";color.style.background=l.color;
            const name=document.createElement("span");name.textContent=layerName(l,v.meta);const ml=document.createElement("small");ml.textContent=l.ml.toFixed(1);
            row.append(check,color,name,ml);$("layers").append(row);
            if(l.voxels)$("target").add(new Option(name.textContent,String(l.id)));
        }
    }
    sync(drawCT=false){
        if(!this.vol)return;const v=this.vol,st=v.state,p=st.plane,o=this.options;
        $("caseTitle").textContent=sideName(v.meta.side)+"　"+this.caseId;
        $("caseMetrics").textContent=t("肿瘤")+" "+v.meta.tumorMl.toFixed(1)+" mL　·　"+v.sp.map(x=>x.toFixed(2)).join(" × ")+" mm";
        $("caseDetail").hidden=!v.meta.detail;
        $("caseDetail").textContent=t(v.meta.detail==="basic"?"基础重建 · 肾组织、肿瘤 HU 分区及原标注囊肿":v.meta.detail==="model"?"完整重建 · 内部结构为模型推定":"已重建病例 · 图层取自导入的体数据");
        for(const b of q("[data-case]"))if(b.matches("button"))pressed(b,b.dataset.case===this.caseId);
        for(const b of q("[data-tool]"))if(b.matches("button"))pressed(b,b.dataset.tool===this.tool);
        q("[data-group]").forEach(b=>pressed(b,b.dataset.group===st.group));
        q("[data-group=vessel]").forEach(b=>b.disabled=!(v.fullMask&((1<<4)|(1<<5))));
        q("[data-layer]").forEach(b=>b.checked=visible(st.mask,Number(b.dataset.layer)));
        q("[data-look]").forEach(b=>pressed(b,(b.dataset.look==="tissue")===o.material));
        $("cut").checked=p.on;$("bladeTools").hidden=this.tool!=="scalpel";$("undo").disabled=!st.history.length;
        $("target").value=st.target;$("scene").dataset.tool=this.tool;$("toolHint").textContent=t(hints[this.tool]);$("texture").disabled=!o.material;
        for(const key of ["smooth","texture","tint","az","el","off","width","depth"]){
            const val=key in p?p[key]:o[key];$(key).value=val;
            $(key+"Out").textContent=(Math.round(val*10)/10)+(key==="el"||key==="az"?"°":["width","depth","off"].includes(key)?" mm":"%");
        }
        $("off").min=-Math.ceil(norm(v.size)/2);$("off").max=-Number($("off").min);
        $("scaleOut").textContent=this.stage.scale.toFixed(1)+"×";$("win").value=o.window[0]===-50?"soft":"vessel";
        this.stage.options(o);
        if(drawCT)this.section.draw(v,o);this.room.refresh();
    }
    changedLayers(){this.stage.requestMask();this.sync(true);}
    preset(group){
        if(!this.vol||this.loading)return;this.releaseAll();
        const v=this.vol,ids=group==="inside"&&v.meta.detail==="basic"?[10,9]:groups[group];
        const mask=group==="all"?v.fullMask:v.fullMask&ids.reduce((a,id)=>a|(1<<id),0);
        if(!mask){this.say("本例没有该组图层");return;}
        v.setMask(mask,group);this.stage.focus();this.changedLayers();
    }
    mode(tool){if(this.pins.placing)this.pins.close();this.releaseAll();this.tool=tool;this.say("");this.sync();}
    hide(id){if(!visible(this.vol.state.mask,id))return;const meta=this.vol.meta;this.vol.setMask(this.vol.state.mask&~(1<<id));this.changedLayers();this.say(()=>t("已移除 {name}",{name:layerName(meta.layers[id-1],meta)}));}
    undo(){
        this.releaseAll();const kind=this.vol?.undo();if(!kind)return;
        if(kind==="layers")this.stage.requestMask();else this.stage.uploadEdit();
        this.sync(true);this.say(kind==="cut"?"已撤销上一次切口":"已恢复图层选择");
    }
    plane(name){
        const p=this.vol.state.plane;p.on=true;p.az=name==="hilum"?(this.vol.meta.side==="left"?-38:38):name==="sag"?90:0;
        p.el=name==="axi"?-90:0;if(name==="hilum")p.off=0;this.sync(true);
    }
    scale(value){this.stage.setScale(value);this.sync();}
    hoverHit(ray,surface){
        const r=this.stage.rayToRAS(ray);
        if(this.tool==="pin")return this.vol.displayedHit(r.origin,r.d,surface);
        return this.tool==="scalpel"?this.vol.scalpelHit(r.origin,r.d,surface):this.vol.ray(r.origin,r.d,surface);
    }
    beginTool(ray,tip=null){
        if(this.loading||!this.vol||!ray)return false;
        const r=this.stage.rayToRAS(ray),hit=this.tool==="scalpel"?this.vol.scalpelHit(r.origin,r.d):this.vol.ray(r.origin,r.d);
        if(this.tool==="plane"){const point=tip?this.stage.worldToRAS(tip):hit?.p;if(!point)return false;this.setTrackedPlane(point,r.d);return true;}
        if(this.tool==="remove"){if(hit)this.hide(hit.id);return !!hit;}
        if(this.tool!=="scalpel"||!hit)return !!hit;
        // Measure the entire stroke from the surface at press time. Holding or retracing the
        // same point cannot advance into the wound it just made. A new press can deepen it.
        this.stroke={indices:[],surface:this.vol.state.edit.slice(),previous:null};
        this.strokeTo(r,hit);return true;
    }
    continueTool(ray,tip=null){
        if(this.tool==="plane"){if(tip&&ray)this.setTrackedPlane(this.stage.worldToRAS(tip),this.stage.rayToRAS(ray).d);return;}
        if(!this.stroke)return;
        const r=ray&&this.stage.rayToRAS(ray),hit=r&&this.vol.scalpelHit(r.origin,r.d,this.stroke.surface);
        if(!hit){this.stroke.previous=null;return;}
        this.strokeTo(r,hit);
    }
    strokeTo(ray,hit){
        const stroke=this.stroke,prev=stroke.previous,vol=this.vol,{depth,width}=this.options,before=stroke.indices.length;
        if(prev&&dot(prev.d,ray.d)>0){
            const distance=norm(add(hit.p,ray.origin,-1));
            const travel=norm(add(add(ray.origin,ray.d,distance),add(prev.origin,prev.d,distance),-1));
            if(travel<.02&&dot(prev.d,ray.d)>.999999)return;
            const steps=Math.ceil(travel/Math.max(.7*Math.min(...vol.sp),.35*width));
            const move=add(ray.origin,prev.origin,-1),turn=add(ray.d,prev.d,-1);
            for(let i=1;i<steps;i++){
                const u=i/steps,origin=add(prev.origin,move,u),d=add(prev.d,turn,u);
                const h=vol.scalpelHit(origin,d,stroke.surface);
                if(h)vol.cutSurface(origin,h,stroke,depth,width);
            }
        }
        vol.cutSurface(ray.origin,hit,stroke,depth,width);stroke.previous=ray;
        if(stroke.indices.length>before)this.stage.uploadNeeded=true;
    }
    endStroke(){
        if(!this.stroke)return;
        const indices=this.stroke.indices;this.stroke=null;this.vol.finish(indices);
        if(indices.length){this.stage.uploadEdit();const ml=(indices.length*this.vol.sp.reduce((a,b)=>a*b)/1000).toFixed(2);this.say(()=>t("已切开 {ml} mL，可撤销",{ml}));}
        else this.say("这次划动未切到所选组织");
        this.sync();
    }
    releaseAll(){if(this.stroke)this.endStroke();this.pointer=null;this.room?.release();}
    setTrackedPlane(p,dir){
        const n=unit(dir).map(v=>-v),pl=this.vol.state.plane;pl.on=true;pl.flip=1;
        pl.az=Math.atan2(n[0],n[1])*180/Math.PI;pl.el=Math.asin(clamp(n[2],-1,1))*180/Math.PI;
        pl.off=dot(add(p,this.vol.pivot,-1),n);
        if(!this.lastPlaneDraw||performance.now()-this.lastPlaneDraw>=80){this.lastPlaneDraw=performance.now();this.sync(true);}
        else this.stage.options(this.options);
    }
    bind(){
        q(".tools [data-tool]").forEach(b=>b.onclick=()=>this.mode(b.dataset.tool));
        q("[data-plane]").forEach(b=>b.onclick=()=>this.plane(b.dataset.plane));q("[data-group]").forEach(b=>b.onclick=()=>this.preset(b.dataset.group));
        q("[data-look]").forEach(b=>b.onclick=()=>{this.options.material=b.dataset.look==="tissue";this.sync();});
        for(const key of ["smooth","texture","tint","az","el","off","width","depth"]){
            $(key).oninput=e=>{if(!this.vol)return;if(["az","el","off"].includes(key)){this.vol.state.plane[key]=Number(e.target.value);this.vol.state.plane.on=true;}
                else this.options[key]=Number(e.target.value);this.sync(["tint","az","el","off"].includes(key));};
        }
        $("target").onchange=e=>{this.vol.state.target=Number(e.target.value);this.sync();};
        $("cut").onchange=e=>{this.vol.state.plane.on=e.target.checked;this.sync(true);};$("flip").onclick=()=>{this.vol.state.plane.flip*=-1;this.vol.state.plane.on=true;this.sync(true);};
        $("align").onclick=()=>this.stage.facePlane();$("undo").onclick=()=>this.undo();$("win").onchange=e=>{this.options.window=e.target.value==="soft"?[-50,250]:[-100,450];this.sync(true);};
        $("resetPose").onclick=()=>{this.stage.resetPose();this.stage.focus();this.sync();};
        $("smaller").onclick=()=>this.scale(this.stage.scale/1.16);$("larger").onclick=()=>this.scale(this.stage.scale*1.16);$("lifeSize").onclick=()=>this.scale(1);
        const c=$("scene");c.onpointerdown=e=>{
            if(this.room.active||this.room.starting||this.loading||!this.vol||this.pointer)return;c.focus();c.setPointerCapture(e.pointerId);
            this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};if(this.tool!=="move")this.beginTool(this.stage.screenRay(e));
        };
        c.onpointermove=e=>{if(this.room.active||!this.pointer||this.pointer.id!==e.pointerId)return;
            if(this.tool==="move")this.stage.rotate((e.clientX-this.pointer.x)*.009,(e.clientY-this.pointer.y)*.009);
            else this.continueTool(this.stage.screenRay(e));this.pointer.x=e.clientX;this.pointer.y=e.clientY;};
        c.onpointerup=c.onpointercancel=c.onlostpointercapture=()=>{if(this.room.active)return;this.endStroke();this.pointer=null;};
        c.addEventListener("wheel",e=>{if(this.room.active||this.room.starting)return;e.preventDefault();this.scale(this.stage.scale*Math.exp(-clamp(e.deltaY,-150,150)*.002));},{passive:false});
        c.onkeydown=e=>{if(this.room.active||this.room.starting)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"||e.key==="ArrowUp"||e.key==="ArrowDown"){
            e.preventDefault();this.stage.rotate(e.key==="ArrowLeft"?-.16:e.key==="ArrowRight"?.16:0,e.key==="ArrowUp"?-.16:e.key==="ArrowDown"?.16:0);}
            else if(["+","=","-"].includes(e.key))this.scale(this.stage.scale*(e.key==="-"?.85:1.16));};
        $("handsVr").onclick=()=>void this.room.enter(null,true);
        $("enterVr").onclick=()=>void this.room.enter();
        $("importCase").onclick=()=>void this.importer.show();
        window.addEventListener("focus",()=>void this.library());
        q("button[data-language]").forEach(button=>button.onclick=()=>this.language());
        window.addEventListener("pageshow",event=>{
            if(event.persisted&&language!=="en")this.language("en");
        });
        $("simulate").onclick=async()=>{
            if(this.simStarting||this.room.active||this.room.starting||this.loading)return;
            this.simStarting=true;$("simulate").disabled=true;
            try{
                const {MouseSimulator}=await import("./simulator.js");
                this.simulator??=new MouseSimulator(this);
                await this.simulator.start();
            }catch(e){this.say(()=>t("启动模拟器时发生错误　{error}",{error:t(e.message)}));}
            finally{this.simStarting=false;$("simulate").disabled=false;}
        };
    }
}
export let desk;
registerLabels(document.body);applyLanguage(language);
try{desk=new Desk();}catch(e){$("loading").hidden=false;$("loading").textContent=t(e.message);console.error(e);}
