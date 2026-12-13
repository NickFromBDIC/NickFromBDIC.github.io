// Case-local pin management shared by the WebGL and Babylon viewers.
// User text is written only through textContent, input.value and canvas text.
window.VolumeLabels=class VolumeLabels{
 constructor(options){
  this.opt=options;this.rows=[];this.memory=new Map();this.selected=0;this.version=0;this.open=false;
  this.placing=false;this.editing=null;this.panelEdit=null;this.serial=0;
  const style=document.createElement('style');style.textContent=`
  .pinControls{display:flex;align-items:center;gap:6px;pointer-events:auto}
  #pinToggle{display:flex;gap:6px;align-items:center;white-space:nowrap;min-height:32px;padding:5px 9px;color:#dbf8f3;border:1px solid #5b807d;background:#173c42;border-radius:6px;font-size:13px}
  #pinToggle[aria-expanded=true],#pinToggle[aria-pressed=true],#pinToggle:hover{background:#23605e;color:#fff}
  #pinToggle svg{height:16px;width:16px;fill:none;stroke:currentColor;stroke-width:1.75}
  #pinLayer{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1}
  .pinFlag{position:absolute;left:0;top:0;display:block;width:0;height:0;pointer-events:none}
  .pinFlag:before{content:'';position:absolute;left:-4px;top:-4px;width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 1.5px #102e37,0 0 0 3px #ffffffcc;background:var(--pin)}
  .pinFlag:after{content:'';position:absolute;left:4px;top:-1px;width:13px;height:2px;background:var(--pin);box-shadow:0 1px 2px #122231}
  .pinFlag span{position:absolute;left:16px;top:0;transform:translateY(-50%);padding:3px 7px;border-radius:4px;border:1px solid var(--pin);background:#10232dec;color:#fff;font:600 13px/1.35 system-ui,sans-serif;white-space:nowrap;max-width:min(165px,36vw);overflow:hidden;text-overflow:ellipsis}
  .pinFlag.flip span{left:auto;right:16px}.pinFlag.flip:after{left:auto;right:4px}
  .pinFlag.current span{background:var(--pin);color:#0b2831}
  #pinBox{position:absolute;right:10px;top:52px;z-index:5;max-height:calc(100% - 60px);width:min(316px,calc(100% - 20px));overflow:auto;overscroll-behavior:contain;color:#e5f1f7;background:#132837fa;border:1px solid #4d697b;border-radius:9px;padding:12px;box-shadow:0 8px 26px #0005;font:14px/1.4 system-ui,sans-serif;text-align:left}
  #pinBox[hidden],#pinNudge[hidden],#pinLayer[hidden]{display:none!important}
  #pinBox button{border:1px solid #4e6a79;border-radius:5px;padding:5px 8px;color:#e5f1f7;background:#213e4e;font-size:13px;min-height:32px}
  #pinBox button:hover{background:#33566a}
  #pinBox .pinPrimary{color:#102f35;background:#83e1d3;border-color:#83e1d3;font-weight:600}
  #pinBox .pinRow{display:flex;align-items:center;gap:6px}
  #pinBox .pinLine{padding:9px 0;border-bottom:1px solid #355060}
  #pinBox .pinName{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;text-align:left;white-space:nowrap;padding:4px 6px;border:0;border-left:3px solid var(--pin);background:none}
  #pinBox .pinName[aria-pressed=true]{background:#284957}
  #pinBox .pinName.muted{color:#98aebd}
  #pinBox .pinSmall{font-size:12px;color:#bed0da;margin:8px 0 0}
  #pinBox input{background:#102330;border:1px solid #608393;color:white;font-size:16px;flex:1;min-width:30px;width:100%;padding:6px;border-radius:5px;cursor:text}
  #pinBox .pinDel{color:#ffc7b6}
  #pinBox .pinActions{margin:10px 0 4px;justify-content:space-between;flex-wrap:wrap}
  #pinNudge{position:absolute;z-index:3;top:53px;left:50%;transform:translateX(-50%);padding:6px 11px;background:#102633e8;color:#adf2de;font-size:13px;border-radius:6px;pointer-events:none;white-space:nowrap}
  .canvasbox #pinBox{top:8px;max-height:calc(100% - 16px)}
  .canvasbox #pinNudge{top:10px}
  .pinTarget canvas{cursor:crosshair!important}
  .simulating #pinBox,.simulating #pinLayer,.simulating #pinNudge{display:none!important}
  @media(max-width:600px){#pinToggle{padding:4px 7px;min-height:36px;font-size:12px}#pinToggle svg{display:none}#pinBox{top:46px;max-height:calc(100% - 50px)}#pinBox button{min-height:35px}.topline #frame{min-width:0;font-size:11px}}
  `;document.head.append(style);
  const el=(tag,cls)=>{const a=document.createElement(tag);if(cls)a.className=cls;return a};
  const {stage,reset,canvas}=options;
  const actions=el('div','pinControls');reset.before(actions);
  const toggle=this.toggle=el('button');toggle.id='pinToggle';toggle.setAttribute('aria-controls','pinBox');
  toggle.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 18s6-6 6-10A6 6 0 1 0 4 8c0 4 6 10 6 10Z"/><circle cx="10" cy="8" r="2"/></svg><span></span>';
  actions.append(toggle,reset);
  const overlay=this.overlay=el('div');overlay.id='pinLayer';overlay.setAttribute('aria-hidden','true');
  const box=this.box=el('section');box.id='pinBox';box.hidden=true;
  const nudge=this.nudge=el('div');nudge.id='pinNudge';nudge.hidden=true;nudge.setAttribute('role','status');
  stage.append(overlay,box,nudge);
  this.measure=new window.VolumeMeasure(this);
  toggle.onclick=()=>{this.open=this.placing||!this.open;this.placing=false;this.editing=null;this.confirm=null;this.ui()};
  box.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){this.open=false;this.editing=null;this.ui();toggle.focus()}});
  window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!options.immersive()&&(this.placing||this.open)){this.close();e.preventDefault()}
  });
  const consume=e=>{if(!this.placing||options.immersive())return false;e.preventDefault();e.stopImmediatePropagation();return true};
  // A mobile browser can retarget its compatibility click to a just-opened editor.
  let placedTouch=null;
  window.addEventListener('pointerdown',()=>{placedTouch=null},true);
  box.addEventListener('click',e=>{
   if(placedTouch&&e.detail&&performance.now()-placedTouch.time<800&&
      Math.hypot(e.clientX-placedTouch.x,e.clientY-placedTouch.y)<12){
    e.stopImmediatePropagation();e.preventDefault();placedTouch=null;
   }
  },true);
  canvas.addEventListener('pointerdown',e=>{
   if(!consume(e)||e.button!==0||!e.isPrimary)return;
   const hit=options.pick(e);
   if(!hit){nudge.textContent=this.s('No surface here. Try again.','没有命中表面，请重新点选');return}
   if(e.pointerType==='touch')placedTouch={time:performance.now(),x:e.clientX,y:e.clientY};
   const item=this.add(hit);
   this.placing=false;this.open=true;this.editing=item?.id;this.ui();
   if(item){this.box.querySelector('input')?.focus({preventScroll:true});this.box.querySelector('input')?.select()}
  },true);
  this.ui();
 }
 s(en,zh){return this.opt.chinese()?zh:en}
 get current(){return this.rows.find(a=>a.id===this.selected)||this.rows[0]}
 get title(){return this.s('Labels','标注')}
 color(a){return ['#83ecdc','#ffc878','#a4caff','#f6a8cc','#cbb8ff'][a.id%5]}
 close(){this.open=this.placing=false;this.editing=this.confirm=this.panelEdit=null;this.ui()}
 switchCase(id,persist){
  this.key='volume-pins-v1/'+this.opt.organ+'/'+id;this.persist=persist;
  let rows=this.memory.get(this.key);
  if(!rows&&persist)try{rows=JSON.parse(localStorage.getItem(this.key)||'[]')}catch{this.persist=false}
  this.rows=Array.isArray(rows)?rows.filter(a=>a&&Number.isSafeInteger(a.id)&&typeof a.name==='string'&&a.name.length<=64&&Array.isArray(a.p)&&a.p.length===3&&a.p.every(Number.isFinite)&&Number.isInteger(a.layer)&&this.opt.valid(a)):[];
  this.rows=this.rows.slice(0,32);this.memory.set(this.key,this.rows);this.selected=this.rows[0]?.id||0;
  this.serial=Math.max(0,...this.rows.map(a=>a.id));this.version++;this.measure.switchCase();this.close();this.overlay.replaceChildren();
  this.opt.refresh();
 }
 changed(redraw=true){
  if(this.persist)try{localStorage.setItem(this.key,JSON.stringify(this.rows))}catch{this.persist=false}
  this.version++;if(redraw)this.ui();this.opt.refresh();
 }
 add(hit){
  if(!this.key||this.rows.length>=32)return;
  const id=++this.serial;
  const a={id,name:'P'+id,hidden:false,...hit};this.rows.push(a);this.selected=id;this.confirm=null;
  this.changed();this.opt.added?.(a);return a;
 }
 select(a){this.selected=a.id;this.confirm=this.editing=null;this.version++;this.ui();this.opt.refresh()}
 remove(a){
  if(this.confirm!==a.id){this.confirm=a.id;this.ui();this.opt.refresh();return}
  this.rows.splice(this.rows.indexOf(a),1);this.confirm=null;
  this.selected=this.current?.id||0;this.changed()
 }
 rename(a,value){
  const n=Array.from(value.trim()).slice(0,32).join('');
  if(n)a.name=n;this.editing=this.panelEdit=null;this.changed()
 }
 ui(){
  const {box,toggle,nudge,placing,open,rows}=this;
  toggle.disabled=!this.key;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-pressed',String(placing));
  toggle.lastElementChild.textContent=placing?this.s('Cancel','取消'):this.title+(rows.length?' '+rows.length:'');
  this.opt.stage.classList.toggle('pinTarget',placing);nudge.hidden=!placing;
  nudge.textContent=this.s('Tap a point on the model','点击模型上的标注位置');
  this.measure.sync();box.hidden=!open;if(!open)return;
  const x=(tag,cls,txt)=>{const e=document.createElement(tag);e.className=cls;e.textContent=txt||'';return e};
  const btn=(txt,fn,cls='')=>{const b=x('button',cls,txt);b.type='button';b.onclick=fn;return b};
  const heading=x('div','pinRow');const title=x('strong','',this.title+' · '+rows.length);title.style.flex='1';
  const close=btn('×',()=>this.close());close.setAttribute('aria-label',this.s('Close','关闭'));heading.append(title,close);
  const bar=x('div','pinRow pinActions');
  const add=btn(this.s('+ Add label','＋ 添加标注'),()=>{this.opt.beforeAdd();this.editing=this.confirm=null;this.placing=true;this.open=false;this.ui()},'pinPrimary');
  add.id='pinAdd';add.disabled=rows.length>=32;bar.append(add);
  if(rows.length){const hide=rows.some(a=>!a.hidden);bar.append(btn(hide?this.s('Hide all','全部隐藏'):this.s('Show all','全部显示'),()=>{rows.forEach(a=>a.hidden=hide);this.changed()}))}
  box.replaceChildren(heading,bar);
  if(rows.length>=2){
   const measure=btn(this.measure.title,()=>{this.close();this.opt.reveal?.();this.measure.start()});
   bar.insertBefore(measure,bar.lastChild);
  }
  if(!rows.length)box.append(x('p','pinSmall',this.s('Choose Add label, then tap the visible surface.','选择添加标注，再点选模型的可见表面。')));
  for(const a of rows){
   const line=x('div','pinLine pinRow');line.style.setProperty('--pin',this.color(a));
   if(this.editing===a.id){
    const input=x('input','');input.maxLength=32;input.value=a.name;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label',this.s('Label name','标注名称'));
    const save=()=>this.rename(a,input.value);input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)save()};
    line.append(input,btn(this.s('Save','保存'),save,'pinPrimary'),btn(this.s('Cancel','取消'),()=>{this.editing=null;this.ui()}));
   }else if(this.confirm===a.id){
    const text=x('span','pinName',a.name);line.append(text,btn(this.s('Delete?','确认删除？'),()=>this.remove(a),'pinDel'),btn(this.s('Cancel','取消'),()=>{this.confirm=null;this.ui()}));
   }else{
    const name=btn(a.name,()=>this.select(a),'pinName'+(a.hidden?' muted':''));
    name.title=a.name;name.setAttribute('aria-pressed',String(this.selected===a.id));
    line.append(name,btn(a.hidden?this.s('Show','显示'):this.s('Hide','隐藏'),()=>{a.hidden=!a.hidden;this.changed()}),
     btn(this.s('Edit','改名'),()=>{this.confirm=null;this.editing=a.id;this.ui();const i=box.querySelector('input');i.focus();i.select()}),
     btn(this.s('Delete','删除'),()=>this.remove(a),'pinDel'));
   }
   box.append(line);
  }
  box.append(x('p','pinSmall',this.persist?this.s('Saved in this browser for this case.','按病例保存在当前浏览器。'):this.s('This session only.','仅在本次会话中保留。')));
  box.append(x('p','pinSmall',this.opt.note()));
  if(this.editing)box.querySelector('input')?.scrollIntoView({block:'nearest'});
 }
 // Draw only text nodes in the desk overlay. Projection comes from the current camera.
 project(mapped){
  if(!mapped.length&&!this.overlay.childElementCount){this.measure.project(mapped,[]);return}
  const root=this.overlay,w=root.clientWidth,h=root.clientHeight;
  const used=[];
  for(const [a,x,y] of mapped){
   if(x<0||y<0||x>w||y>h||!Number.isFinite(x+y))continue;
   let flag=root.children[used.length];
   if(!flag){flag=document.createElement('div');flag.append(document.createElement('span'));root.append(flag)}
   let flip=x>w*.53;
   if(used.some(v=>Math.abs(v[1]-y)<24&&Math.abs(v[0]-x)<90&&v[2]===flip))flip=!flip;
   used.push([x,y,flip,a.name]);flag.className='pinFlag'+(flip?' flip':'')+(this.selected===a.id?' current':'');
   flag.style.setProperty('--pin',this.color(a));flag.style.transform='translate('+x+'px,'+y+'px)';
   if(flag.firstChild.textContent!==a.name)flag.firstChild.textContent=a.name;
  }
  while(root.children.length>used.length)root.lastChild.remove();
  this.measure.project(mapped,used);
 }
 // Layout in panel-local pixels. The same buttons accept a controller, a pinch or a simulated mouse.
 panel(button,text,armed,arm){
  const s=(a,b)=>this.s(a,b),a=this.current,list=this.rows,i=list.indexOf(a);
  const row=(y,arr,h=64)=>{const w=(596-8*(arr.length-1))/arr.length;arr.forEach(([label,fn,on],k)=>button(label,22+(w+8)*k,y,w,h,()=>{fn();this.opt.refresh()},!!on))};
  if(this.panelEdit&&a){
   const edit=this.panelEdit;
   text(edit.value||s('Label name','标注名称'),320,377,30);
   ['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM.-'].forEach((chars,j)=>row(411+j*66,[...chars].map(k=>[k,()=>{if(edit.value.length<32)edit.value+=k}]),59));
   row(681,[[s('Space','空格'),()=>{if(edit.value.length<32)edit.value+=' '}],['⌫',()=>{edit.value=Array.from(edit.value).slice(0,-1).join('')}],[s('Clear','清空'),()=>{edit.value=''}]],60);
   row(749,[[s('Target','目标'),()=>{edit.value=s('Target','目标')}],[s('Review','待复核'),()=>{edit.value=s('Review','待复核')}],[s('Margin','边缘'),()=>{edit.value=s('Margin','边缘')}]],59);
   row(821,[[s('Save','保存'),()=>this.rename(a,edit.value),true],[s('Cancel','取消'),()=>{this.panelEdit=null}]]);return;
  }
  row(356,[[armed?s('Cancel','取消'):s('+ Add label','＋ 添加标注'),()=>{this.confirm=null;if(armed||list.length<32)arm(!armed)},armed],
   [s('Rotate','旋转'),()=>arm(false)]]);
  text(armed?s('Point at the model and select','指向模型，捏合或按扳机'):list.length>=32?s('32 label limit','已达 32 个标注上限'):s('Select a point on the visible surface','在可见表面选点'),320,457,24);
  if(!a){text(s('No labels in this case','本例尚无标注'),320,562,28);return}
  const move=d=>{this.select(list[(i+d+list.length)%list.length])};
  row(502,[['‹',()=>move(-1)],[(i+1)+' / '+list.length,()=>{}],['›',()=>move(1)]]);
  text(a.name,320,616,32,this.color(a));
  row(665,[[a.hidden?s('Show','显示'):s('Hide','隐藏'),()=>{a.hidden=!a.hidden;this.changed()}],[s('Rename','改名'),()=>{arm(false);this.confirm=null;this.panelEdit={value:a.name}}]]);
  row(745,this.confirm===a.id?[[s('Delete?','确认删除？'),()=>this.remove(a)],[s('Cancel','取消'),()=>{this.confirm=null}]]:
   [[s('Delete','删除'),()=>this.remove(a)],[list.some(b=>!b.hidden)?s('Hide all','全部隐藏'):s('Show all','全部显示'),()=>{const hide=list.some(b=>!b.hidden);list.forEach(b=>b.hidden=hide);this.changed()}]]);
  text(this.opt.note(),320,860,21);
 }
};
