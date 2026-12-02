import {sideName,t} from "./i18n.js";
import {cases} from "./model.js";
import {browserCases,importInBrowser} from "./browser-cases.js";
import {phases,problems} from "./import-text.js";

const $=id=>document.getElementById(id);
const validId=id=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(id)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id);
const storageKey="kits23-pending-import";

function chosenPair(list){
    const files=[...list];
    const groups=[
        [/^imaging\.nii(?:\.gz)?$/i,/^segmentation\.nii(?:\.gz)?$/i],
        [/^meta\.json$/i,/^volume\.bin\.gz$/i],
    ].map(pair=>pair.map(pattern=>files.filter(f=>pattern.test(f.name))));
    if(groups.some(g=>g.some(list=>list.length>1)))throw Error("multiple");
    const matches=groups.filter(g=>g.every(list=>list.length===1));
    if(matches.length!==1)throw Error(matches.length?"multiple":"pair");
    const selected=matches[0].map(list=>list[0]);
    const dirs=selected.map(f=>f.webkitRelativePath?.split("/").slice(0,-1).join("/")||"");
    if(dirs[0]!==dirs[1])throw Error("pair");
    return {files:selected,folder:dirs[0].split("/").at(-1),prepared:matches[0]===groups[1]};
}

export class CaseImporter{
    constructor(desk){
        this.desk=desk;
        this.step=0;
        this.phase="";
        this.capability=null;
        $("importClose").onclick=()=>$("importDialog").close();
        $("pickFiles").onclick=()=>$("caseFiles").click();
        $("pickFolder").onclick=()=>$("caseFolder").click();
        $("tryExample").onclick=()=>void this.example();
        $("againImport").onclick=()=>this.reset();
        $("pickFolder").hidden=!("webkitdirectory" in $("caseFolder"));
        for(const id of ["caseFiles","caseFolder"]){
            $(id).onchange=e=>{const files=[...e.target.files];e.target.value="";if(files.length)void this.select(files);};
        }
        $("importMode").onchange=()=>this.render();
        $("importId").oninput=()=>{this.error="";this.render();};
        $("importBack").onclick=()=>this.reset();
        $("startImport").onclick=()=>void this.submit();
        $("retryImport").onclick=()=>{this.phase="";this.error="";this.step=this.selection?1:0;this.render();};
        $("openImported").onclick=async()=>{
            const id=this.id;
            $("importDialog").close();
            this.reset();
            await this.desk.open(id);
        };
        try{
            const job=JSON.parse(sessionStorage.getItem(storageKey));
            if(!browserCases&&job?.token&&validId(job.id)){
                this.id=job.id;this.step=2;this.phase="queued";void this.poll(job.token);
            }
        }catch{}
    }
    reset(){
        this.selection=null;this.error="";this.phase="";this.step=0;
        $("importId").value="";$("importSide").value="auto";this.render();
    }
    async show(){
        if(!$("importDialog").open)$("importDialog").showModal();
        if(browserCases){
            this.capability={enabled:!!globalThis.indexedDB,model:false};
            this.render();return;
        }
        this.render();
        try{
            const response=await fetch("./api/import",{cache:"no-store"});
            this.capability=response.ok?await response.json():{enabled:false};
        }catch{this.capability={enabled:false};}
        this.render();
    }
    async select(files){
        this.error="";
        try{
            const selection=chosenPair(files);
            let id=selection.folder;
            if(selection.prepared){
                if(selection.files[0].size>256*1024)throw Error("invalid");
                try{selection.meta=JSON.parse(await selection.files[0].text());id=selection.meta.id||id;}catch{throw Error("invalid");}
            }
            this.selection=selection;
            $("importId").value=validId(id||"")?id:"";
            $("importMode").value=this.capability?.model?"model":"basic";
            $("importSide").value="auto";
            $("importSelection").replaceChildren(...selection.files.map(f=>{
                const row=document.createElement("div"),name=document.createElement("code"),size=document.createElement("span");
                name.textContent=f.name;size.textContent=(f.size/(1024**2)).toFixed(2)+" MB";
                row.append(name,size);return row;
            }));
            this.step=1;
        }catch(e){this.error=problems[e.message]?e.message:"invalid";}
        this.render();
        if(this.step===1)$("importId").focus();
    }
    async example(){
        const id="case_00014";
        if(cases.includes(id)){
            $("importDialog").close();await this.desk.open(id);return;
        }
        this.exampleLoading=true;this.render();
        try{
            const files=await Promise.all(["meta.json","volume.bin.gz"].map(async name=>{
                const r=await fetch("./example/"+id+"/"+name);
                if(!r.ok)throw Error();
                return new File([await r.blob()],name);
            }));
            await this.select(files);
        }catch{this.error="incomplete";}finally{this.exampleLoading=false;this.render();}
    }
    async submit(){
        if(this.step!==1||!this.selection||!this.capability?.enabled)return;
        const id=$("importId").value.trim();
        this.error=!validId(id)?"id":cases.some(item=>item.toLowerCase()===id.toLowerCase())?"duplicate":"";
        if(this.error){this.render();$("importId").focus();return;}
        this.id=id;this.step=2;this.phase=browserCases?"browserLoading":"uploading";this.render();
        const files=this.selection.files;
        const head={id,mode:this.selection.prepared?"prepared":$("importMode").value,side:$("importSide").value,
            files:files.map(f=>({name:f.name.toLowerCase(),size:f.size}))};
        try{
            if(browserCases){
                const card=await importInBrowser(files,id,head.mode,head.side,phase=>{this.phase=phase;this.render();});
                this.desk.addCards([id],card);this.desk.room.refresh();this.phase="done";this.render();return;
            }
            const body=new Blob([JSON.stringify(head)+"\n",...files],{type:"application/vnd.kits23.case"});
            const response=await fetch("./api/import",{method:"POST",body});
            const result=await response.json();
            if(!response.ok||!result.job)throw Error(result.error||"network");
            try{sessionStorage.setItem(storageKey,JSON.stringify({token:result.job,id}));}catch{}
            await this.poll(result.job);
        }catch(e){this.fail(problems[e.message]?e.message:"network");}
    }
    async poll(token){
        let misses=0;
        for(;;){
            let job;
            try{
                const response=await fetch("./api/import/"+encodeURIComponent(token),{cache:"no-store"});
                if(response.status===404){this.fail("jobLost");break;}
                if(!response.ok)throw Error();
                job=await response.json();misses=0;this.error="";
            }catch{
                misses++;
                if(misses>=3){this.error="network";this.render();}
                await new Promise(resolve=>setTimeout(resolve,Math.min(5000,misses*1000)));
                continue;
            }
            this.phase=job.state;
            if(job.state==="error"){this.fail(job.error);break;}
            if(job.state==="done"){
                this.desk.addCards([job.id]);this.desk.room.refresh();
                this.id=job.id;this.render();break;
            }
            this.render();
            await new Promise(resolve=>setTimeout(resolve,750));
        }
        try{sessionStorage.removeItem(storageKey);}catch{}
    }
    fail(code){
        this.error=problems[code]?code:"invalid";this.phase="error";this.render();
    }
    render(){
        const stage=this.step,raw=this.selection&&!this.selection.prepared;
        $("importPick").hidden=stage!==0;$("importReview").hidden=stage!==1;$("importResult").hidden=stage!==2;
        document.querySelectorAll(".import-steps li").forEach((el,i)=>{
            if(i===stage)el.setAttribute("aria-current","step");else el.removeAttribute("aria-current");
        });
        const enabled=this.capability?.enabled;
        $("browserPickHint").hidden=!browserCases;
        $("importDestination").textContent=t(browserCases?"病例保存在当前浏览器。刷新后可继续查看，其他设备需单独导入。":"病例保存在这台阅片台。下次启动后仍可使用，同一服务的模拟器和头显也能切换到它。");
        $("importBackground").textContent=t(browserCases?"可以关闭这个窗口继续阅片。处理完成前请保持此标签页打开。":"可以关闭这个窗口继续阅片。请保持启动器运行。");
        $("pickFiles").disabled=$("pickFolder").disabled=!enabled||!!this.exampleLoading;
        $("tryExample").disabled=!!this.exampleLoading||(!enabled&&!cases.includes("case_00014"));
        $("tryExample").textContent=t(this.exampleLoading?"正在读取示例…":cases.includes("case_00014")?"打开已导入的 case_00014":"用 case_00014 练习");
        $("startImport").disabled=!enabled;
        $("rawOptions").hidden=!raw;$("preparedHint").hidden=!!raw;
        const meta=this.selection?.meta;
        $("preparedSummary").hidden=!meta||!["left","right"].includes(meta.side)||!Number.isFinite(meta.tumorMl);
        if(!$("preparedSummary").hidden)$("preparedSummary").textContent=sideName(meta.side)+" · "+t("肿瘤")+" "+meta.tumorMl.toFixed(2)+" mL";
        $("importMode").querySelector('[value=model]').disabled=!this.capability?.model;
        const basic=$("importMode").value==="basic";
        $("modeHint").textContent=t(basic?"根据原标注生成肾组织、瘤内 HU 三分区和已标注的囊肿。":"另用本机模型估计皮质、髓质、集合系统和可见血管。这一步可能需要数分钟。")+
            (basic&&!this.capability?.model?" "+t("需要细分内部图层时，可导入已有的重建包，或使用配置了模型的工作站。"):"");
        const done=this.phase==="done",failed=this.phase==="error";
        $("importCase").textContent=t(stage!==2?"导入新病例":done||failed?"查看导入结果":"查看导入进度");
        $("importResultTitle").textContent=t(done?"已导入 {id}":failed?"导入未完成":"正在导入 {id}",{id:this.id||""});
        $("importProgress").textContent=phases[this.phase]?t(phases[this.phase]):"";
        $("importActivity").hidden=$("importBackground").hidden=done||failed;
        $("openImported").hidden=$("againImport").hidden=!done;$("retryImport").hidden=!failed;
        const msg=this.error?problems[this.error]:stage!==2&&!enabled?(this.capability?(browserCases?problems.browserStorage:problems.localOnly):"正在连接阅片台…"):"";
        $("importMessage").hidden=!msg;$("importMessage").textContent=msg?t(msg):"";
    }
}
