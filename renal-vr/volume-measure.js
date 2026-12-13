// Independent of the renderer. Distances use native millimetres, never screen coordinates.
window.VolumeMeasure=class VolumeMeasure{
 constructor(labels){
  this.labels=labels;this.opt=labels.opt;
  this.dynamic=!!this.opt.timeline;
  this.active=false;this.pair=null;this.cache=null;this.pick=null;this.saved=new Map();
  this.build();
 }
 t(en,zh){return this.labels.s(en,zh)}
 get items(){return this.labels.rows}
 get title(){return this.t('Measure','测距')}
 get key(){return this.labels.key+'/measure'}
 get endpoints(){
  if(!this.pair)return null;
  const [a,b]=this.pair.map(id=>this.items.find(x=>x.id===id));
  return a&&b&&a!==b?[a,b]:null;
 }
 switchCase(){
  this.active=false;this.pick=null;this.cache=null;this.slot=this.offset=null;this.pair=this.saved.get(this.key)||null;
  if(!this.pair&&this.labels.persist)try{
   const ids=JSON.parse(localStorage.getItem(this.key));
   if(Array.isArray(ids)&&ids.length===2)this.pair=ids;
  }catch{}
  if(!this.endpoints)this.pair=null;
  this.mark.hidden=true;
 }
 remember(){
  this.cache=null;this.slot=this.offset=null;this.saved.set(this.key,this.pair);
  if(this.labels.persist)try{
   if(this.pair)localStorage.setItem(this.key,JSON.stringify(this.pair));
   else localStorage.removeItem(this.key);
  }catch{}
 }
 start(){
  this.active=true;this.pick=null;
  if(!this.endpoints&&this.items.length>=2){
   this.pair=this.items.slice(0,2).map(p=>p.id);this.remember();
  }
  this.sync();this.opt.refresh();
 }
 stop(){
  this.active=false;this.pick=null;this.mark.hidden=true;this.sync();this.opt.refresh();
 }
 choose(side,id){
  if(!this.endpoints||!this.items.some(a=>a.id===id))return;
  const ids=this.pair.slice();
  if(ids[1-side]===id)ids[1-side]=ids[side];
  ids[side]=id;this.pair=ids;this.pick=null;this.remember();this.sync();this.opt.refresh();
 }
 static at(row,i,j,f){
  const a=row.track[i],b=row.track[j];
  if(!a||f&&!b)return null;
  return f?a.map((x,k)=>x+f*(b[k]-x)):a;
 }
 static distance(a,b){
  return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]):null;
 }
 // Recompute only on a change of endpoint, track or playback mode. Gaps stay empty.
 series(){
  if(!this.active)return null;
  const pair=this.endpoints;if(!pair)return null;
  const time=this.dynamic?this.opt.timeline():{count:1,index:0,smooth:false,locked:false};
  const [a,b]=pair,{count,index,smooth,locked}=time;
  const key=[this.labels.version,a.id,b.id,count,smooth].join('/');
  let s=this.cache;
  if(!s||s.key!==key){
   s=this.cache={key,values:[],count,smooth,min:-1,max:-1,valid:0};
   for(let k=0;k<count;k++){
    const u=smooth?k*a.track.length/count:k,i=Math.floor(u),j=(i+1)%(a.track?.length||1),f=u-i;
    const d=this.dynamic?VolumeMeasure.distance(VolumeMeasure.at(a,i,j,f),VolumeMeasure.at(b,i,j,f)):VolumeMeasure.distance(a.p,b.p);
    s.values.push(d);
    if(d==null)continue;
    s.valid++;
    if(s.min<0||d<s.values[s.min])s.min=k;
    if(s.max<0||d>s.values[s.max])s.max=k;
   }
  }
  s.index=index;s.now=s.values[index];s.locked=locked;
  return s;
 }
 position(k){
  const s=this.series();if(!this.dynamic||!s||s.locked||k<0)return;
  this.opt.seekStep(Math.max(0,Math.min(s.count-1,Math.round(k))));
  this.opt.refresh();
 }
 format(v){return v==null?'—':v.toFixed(1)+' mm'}
 stat(s,k){
  return (k==='min'?this.t('Min','最小'):this.t('Max','最大'))+'  '+this.format(s.values[s[k]]);
 }
 source(s){
  if(!this.dynamic)return this.t('Straight line · model mm','三维直线距离 · 毫米');
  const label=s.smooth?this.t('Interpolated','插帧估算'):this.t('Original','原始时相');
  return label+' '+(s.index+1)+' / '+s.count+(s.valid<s.count?' · '+this.t('Gaps','有缺失'):'');
 }
 // The graph uses the actual sequence of displayed samples including smooth-motion steps.
 chart(c,x,y,w,h,s,vr=false){
  c.save();
  const pad=vr?13:7,edge=vr?35:18,top=y+pad,base=y+h-edge;
  const lo=s.values[s.min],hi=s.values[s.max],span=hi-lo;
  const X=i=>x+pad+(w-2*pad)*(s.count>1?i/(s.count-1):.5);
  const Y=d=>span>1e-8?base-(base-top)*(d-lo)/span:(top+base)/2;
  const line=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()};
  c.strokeStyle='#395063';c.lineWidth=1;
  for(let i=0;i<3;i++){const yy=top+i*(base-top)/2;line(x+pad,yy,x+w-pad,yy)}
  c.lineWidth=vr?4:2;c.strokeStyle='#7ce3d3';c.lineJoin='round';c.beginPath();
  let connected=false;
  s.values.forEach((v,i)=>{
   if(v==null){connected=false;return}
   if(connected)c.lineTo(X(i),Y(v));else c.moveTo(X(i),Y(v));connected=true;
  });c.stroke();
  const dot=(i,r,color)=>{
   const v=s.values[i];if(v==null)return;
   c.beginPath();c.fillStyle=color;c.arc(X(i),Y(v),r,0,Math.PI*2);c.fill();
  };
  for(let i=0;i<s.count;i++)if(!s.smooth||s.values[i-1]==null&&s.values[i+1]==null)dot(i,vr?4:2.4,'#a2eee2');
  dot(s.min,vr?7:4,'#a3caff');dot(s.max,vr?7:4,'#ffca88');
  c.strokeStyle='#ecf8ff';c.lineWidth=vr?2:1.2;line(X(s.index),y+1,X(s.index),base+4);
  dot(s.index,vr?10:6,'#11212f');dot(s.index,vr?7:4,'#fff');
  c.fillStyle='#b9ccdc';c.font=(vr?'21px':'11px')+' system-ui,sans-serif';c.textBaseline='bottom';
  for(const [i,align] of [[0,'left'],[Math.floor((s.count-1)/2),'center'],[s.count-1,'right']]){
   if(align==='center'&&s.count<4)continue;
   c.textAlign=align;c.fillText(String(i+1),X(i),y+h);
  }
  c.restore();
 }
 build(){
  const p=this.labels;
  const make=(tag,id,parent)=>{
   const e=document.createElement(tag);if(id)e.id=id;if(parent)parent.append(e);return e;
  };
  const css=make('style',null,document.head);
  css.textContent=`
  #measureToggle{display:flex;gap:6px;align-items:center;padding:5px 9px;min-height:32px;border:1px solid #547783;background:#1a3444;border-radius:6px;color:#dbf8f3;font-size:13px;white-space:nowrap;pointer-events:auto}
  #measureToggle svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round}
  #measureToggle:hover,#measureToggle[aria-pressed=true]{background:#24655f;border-color:#84e3d3;color:white}
  .topline .pinControls{flex-shrink:0}.topline #frame{min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
  #distanceBox,#measureStats{font:14px/1.35 system-ui,"Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums;color:#e4eff7;min-width:0;flex-shrink:0}
  #distanceBox [hidden],#distanceBox[hidden],#measureMark[hidden],#measureStats[hidden]{display:none!important}
  #distanceBox .dmRow{display:flex;gap:10px;align-items:center;min-width:0}
  #distanceBox .dmEnds{display:flex;gap:9px;flex:1;min-width:0}
  #distanceBox label{display:flex;align-items:center;gap:6px;flex:1;min-width:0;font:600 14px system-ui}
  #distanceBox select{background:#10222f;color:#f1f8fb;min-height:35px;font:14px system-ui;width:100%;min-width:0;max-width:100%;border:1px solid #496375;border-radius:6px;padding:4px 6px;overflow:hidden;text-overflow:ellipsis}
  #distanceBox output{font-size:21px;line-height:1;font-weight:650;color:#85e6d4;white-space:nowrap}
  #distanceBox small{color:#b4cad9;font-size:12px}
  #distanceBox button,#measureStats button{min-height:34px;background:#1b3345;color:#d9ecf7;border:1px solid #496375;border-radius:6px;padding:5px 10px;font:600 13px system-ui;white-space:nowrap;font-variant-numeric:tabular-nums}
  #distanceBox button:hover,#measureStats button:enabled:hover{background:#2c5166;border-color:#78bcba}
  #distanceBox #measureEnd{font-size:20px;line-height:1;width:34px;padding:3px}
  #distanceBox .dmHint{flex:1;color:#cadddf}
  #distanceBox #measureCurve{display:block;width:100%;height:72px;margin:6px 0 7px;touch-action:none;cursor:ew-resize}
  #measureCurve[aria-disabled=true]{cursor:default!important;opacity:.65}
  #measureStats{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  #measureStats #measureMin{color:#aaceff}
  #measureStats #measureMax{color:#ffc989}
  #cine.measuring>.readouts,#cine.measuring>#trace,#cine.measuring .transport :is(#largest,#smallest){display:none!important}
  #cine.measuring>.transport{flex-wrap:wrap;row-gap:6px}
  #cine.measuring:has(#distanceBox){justify-content:flex-start}
  @media(min-width:981px) and (max-height:900px){
   #cine.measuring{padding-block:8px}
   #cine.measuring .motionBar{margin-top:5px}
   #distanceBox #measureCurve{height:60px;margin-block:3px}
  }
  .work>#distanceBox{background:#132b35;border:1px solid #315260;border-radius:7px;margin:0 0 8px;padding:10px}
  .work>#distanceBox small{display:none}
  #measureMark{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1}
  #measureMark i{height:2px;box-shadow:0 0 0 1px #0e2330b0;background:#f4feff;transform-origin:0 50%;position:absolute;left:0;top:-1px}
  #measureMark b{position:absolute;transform:translate(-50%,-50%);white-space:nowrap;background:#092235ed;border:1px solid #bbe7e0;border-radius:6px;color:white;font:650 13px/1.35 system-ui;padding:3px 7px}
  .simulating #measureMark{display:none}
  @media(max-width:980px){
   #distanceBox .dmRow{flex-wrap:wrap;gap:6px}
   #distanceBox .dmEnds{flex-basis:100%}
   #distanceBox output{font-size:19px}
   #distanceBox small{font-size:12px}
   #measureEnd{margin-left:auto}
   #distanceBox #measureCurve{height:63px;margin:3px 0}
   #measureStats{gap:4px}#measureStats button{font-size:12px;padding:5px 7px;min-height:37px}
   #distanceBox select{font-size:16px;min-height:36px}
  }
  @media(max-width:600px){
   .pinControls{gap:4px}#measureToggle{padding:4px 7px;font-size:12px;min-height:36px}#measureToggle svg{display:none}
   #cine.measuring{max-height:46dvh}#measureStats{margin-left:auto}
   #measureStats button{font-size:11.5px;padding:4px 5px}
  }
  @media(max-width:410px){
   #measureStats{flex-basis:100%}#measureStats button{flex:1}
   #cine.measuring .transport{justify-content:flex-start;gap:5px}
   #cine.measuring .transport .spacer{display:none}
   #measureStats button{min-height:32px;font-size:13px}
  }
  @media(max-height:540px) and (orientation:landscape){#cine.measuring{max-height:none}#distanceBox .dmEnds{flex-basis:100%}#distanceBox .dmRow{flex-wrap:wrap;gap:4px}#distanceBox #measureCurve{height:55px}#measureEnd{margin-left:auto}}
  `;
  const toggle=this.toggle=make('button','measureToggle');toggle.type='button';
  toggle.setAttribute('aria-controls','distanceBox');
  toggle.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h16v10H2zM6 5v5M10 5v3M14 5v5"/></svg><span></span>';
  p.toggle.after(toggle);
  const mark=this.mark=make('div','measureMark');mark.hidden=true;mark.setAttribute('aria-hidden','true');
  make('i',null,mark);make('b',null,mark);p.overlay.before(mark);
  this.cine=this.dynamic?document.getElementById('cine'):null;
  const box=this.box=make('div','distanceBox');box.hidden=true;
  if(this.cine)this.cine.prepend(box);else p.toggle.closest('.workhead').after(box);
  toggle.onclick=()=>{
   p.close();
   const revealed=this.opt.reveal?.();
   if(this.active&&!revealed)this.stop();else this.start();
  };
  box.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==='Escape'){this.stop();toggle.focus()}
  };
  const row=make('div',null,box);row.className='dmRow';
  this.hint=make('span',null,row);this.hint.className='dmHint';
  this.jump=make('button',null,row);this.jump.onclick=()=>{this.stop();p.close();p.toggle.click()};
  this.ends=make('div',null,row);this.ends.className='dmEnds';
  this.selects=['A','B'].map((name,k)=>{
   const label=make('label',null,this.ends);label.textContent=name;
   const field=make('select','measure'+name,label);
   field.onchange=()=>this.choose(k,Number(field.value));return field;
  });
  this.value=make('output','measureValue',row);
  this.info=make('small',null,row);
  this.end=make('button','measureEnd',row);this.end.textContent='×';this.end.onclick=()=>this.stop();
  if(!this.dynamic)return;
  const graph=this.graph=make('canvas','measureCurve',box);
  graph.tabIndex=0;graph.setAttribute('role','slider');graph.setAttribute('aria-valuemin','1');
  const move=e=>{
   const s=this.series();if(!s||s.locked)return;
   const r=graph.getBoundingClientRect();this.position((s.count-1)*(e.clientX-r.left-7)/Math.max(1,r.width-14));
  };
  graph.onpointerdown=e=>{
   if(e.button||!e.isPrimary||this.series()?.locked)return;
   e.preventDefault();graph.setPointerCapture(e.pointerId);move(e);
  };
  graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId))move(e)};
  graph.onkeydown=e=>{
   const s=this.series();if(!s)return;
   const k=({ArrowLeft:s.index-1,ArrowRight:s.index+1,Home:0,End:s.count-1})[e.key];
   if(k!==undefined){e.preventDefault();this.position(k)}
  };
  const stats=this.stats=make('div','measureStats',this.cine.querySelector('.transport'));stats.hidden=true;
  stats.onkeydown=e=>e.stopPropagation();
  for(const name of ['min','max']){
   const b=this[name]=make('button',name==='min'?'measureMin':'measureMax',stats);
   b.onclick=()=>{const s=this.series();if(s)this.position(s[name])};
  }
  new ResizeObserver(()=>{this.lastPaint=null;this.update()}).observe(graph);
 }
 sync(){
  const p=this.labels;
  if(this.pair&&!this.endpoints){this.pair=null;this.remember();this.active=false;this.pick=null}
  if(this.active&&!this.pair&&this.items.length>=2){this.pair=this.items.slice(0,2).map(p=>p.id);this.remember()}
  this.toggle.disabled=p.toggle.disabled;
  this.toggle.lastChild.textContent=this.title;
  this.toggle.setAttribute('aria-pressed',String(this.active));
  const usable=this.active&&!!this.endpoints;
  this.box.hidden=!this.active;this.cine?.classList.toggle('measuring',usable);
  if(this.stats)this.stats.hidden=!usable;
  if(!usable)this.mark.hidden=true;
  if(!this.active)return;
  this.box.setAttribute('aria-label',this.title);
  this.hint.hidden=this.jump.hidden=usable;
  this.ends.hidden=this.value.hidden=this.info.hidden=!usable;
  this.end.title=this.t('End measurement','结束测量');this.end.setAttribute('aria-label',this.end.title);
  if(this.graph)this.graph.hidden=!usable;
  if(!usable){
   this.hint.textContent=this.t('Add two labels to measure their distance.','请先添加两个标注，再测量它们的距离。');
   this.jump.textContent=this.labels.title;return;
  }
  this.selects.forEach((select,k)=>{
   const label=this.endpoints[k];
   select.setAttribute('aria-label',this.t('Label ','标注 ')+(k?'B':'A'));
   select.parentElement.style.color=p.color(label);
   const id=String(label.id),entries=this.items.map(a=>[String(a.id),a.name]);
   const stamp=JSON.stringify(entries);
   if(select.dataset.items!==stamp){
    select.replaceChildren(...entries.map(([key,name])=>new Option(name,key)));select.dataset.items=stamp;
   }
   select.value=id;select.title=label.name;
  });
  this.lastPaint=null;this.update();
 }
 update(){
  if(!this.active||this.opt.immersive())return;
  const s=this.series();if(!s)return;
  const key=s.key+'/'+s.index+'/'+s.locked;
  if(key===this.lastPaint)return;
  this.lastPaint=key;
  this.value.textContent=this.format(s.now);this.info.textContent=this.source(s);
  this.value.title=this.t('3D straight-line distance','三维直线距离');
  if(!this.dynamic)return;
  const g=this.graph;
  g.setAttribute('aria-label',this.t('Distance by phase. Drag to seek.','距离曲线，拖动跳转时相'));
  g.setAttribute('aria-valuenow',s.index+1);g.setAttribute('aria-valuemax',s.count);
  g.setAttribute('aria-valuetext',this.source(s)+' · '+this.format(s.now));
  g.setAttribute('aria-disabled',String(s.locked));
  g.title=s.locked?this.t('Exit scalpel to seek','退出手术刀模式后可以跳转'):this.t('Drag to seek · 3D distance in mm','拖动跳转 · 三维直线距离，单位毫米');
  for(const name of ['min','max']){
   const b=this[name];b.textContent=this.stat(s,name);b.disabled=s.locked||s[name]<0;
   b.title=b.disabled?g.title:this.t('Jump to #','跳转至第 ')+(s[name]+1);
  }
  const w=g.clientWidth,h=g.clientHeight;if(!w||!h)return;
  const scale=Math.min(2,window.devicePixelRatio||1);
  if(g.width!==Math.round(w*scale)||g.height!==Math.round(h*scale)){
   g.width=Math.round(w*scale);g.height=Math.round(h*scale);
  }
  const ctx=g.getContext('2d');ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);this.chart(ctx,0,0,w,h,s);
 }
 segment(mapped){
  if(!this.active||!this.pair||mapped.length<2)return null;
  const [a,b]=this.pair.map(id=>mapped.find(v=>v[0].id===id));
  if(!a||!b)return null;
  const s=this.series();
  return s?.now==null?null:[a,b,this.format(s.now)];
 }
 // Keep a common vertical offset for both eyes. Prefer the previous slot while moving.
 vrOffset(heights){
  const slots=[-.96,-1.7,-2.5,-3.3,1.7,2.5,3.3,-4.1,4.1];
  if(this.slot)slots.unshift(this.slot);
  this.slot=slots.find(y=>heights.every(h=>Math.abs(h-y)>1.15&&Math.abs(h-y-.68)>.82))||-.96;
  return this.slot;
 }
 project(mapped,flags){
  if(!this.active&&this.mark.hidden)return;
  this.update();
  const seg=this.segment(mapped),m=this.mark;
  m.hidden=!seg;if(!seg)return;
  const [[,x,y],[,u,v],readout]=seg;
  const line=m.firstElementChild,caption=m.lastElementChild,w=m.clientWidth,h=m.clientHeight;
  // Keep the numeric tag off the label text even for nearby endpoints.
  const cx=(x+u)/2,cy=(y+v)/2;
  const positions=[[0,23],[0,-23],[0,42],[0,-42],[0,62],[0,-62],[-70,24],[70,24],[0,85],[0,-85]];
  if(this.offset)positions.unshift(this.offset);
  this.offset=positions.find(([dx,dy])=>{
   const xx=cx+dx,yy=cy+dy;
   if(xx<42||xx>w-42||yy<18||yy>h-18)return false;
   return !flags.some(([px,py,flip,name])=>{
    const gap=(xx-px)*(flip?-1:1);
    return Math.abs(yy-py)<29&&gap>=-47&&gap<Math.min(165,24+name.length*10)+60;
   });
  })||positions[0];
  const [dx,dy]=this.offset;
  line.style.width=Math.hypot(u-x,v-y)+'px';
  line.style.transform='translate('+x+'px,'+y+'px) rotate('+Math.atan2(v-y,u-x)+'rad)';
  caption.style.left=Math.max(42,Math.min(w-42,cx+dx))+'px';
  caption.style.top=Math.max(18,Math.min(h-18,cy+dy))+'px';
  if(caption.textContent!==readout)caption.textContent=readout;
 }
 // Both engines supply the same panel coordinates. Buttons are hit by the normal XR ray.
 panel({button,text,openLabels,plot}){
  const t=(en,zh)=>this.t(en,zh);
  if(this.items.length<2){
   text(t('Add two labels on the model first','请先在模型上添加两个标注'),320,493,29);
   button(this.labels.title,100,552,440,82,openLabels,true);return;
  }
  if(!this.active||!this.endpoints){
   button(t('Start measurement','开始测量'),76,504,488,85,()=>this.start(),true);return;
  }
  const side=this.pick;
  if(side!=null){
   const count=Math.ceil(this.items.length/5);
   this.page=Math.max(0,Math.min(this.page,count-1));
   text(t('Choose label ','选择标注 ')+(side?'B':'A')+'   ·   '+(this.page+1)+' / '+count,320,374,27);
   this.items.slice(5*this.page,5*this.page+5).forEach((a,i)=>{
    const prefix=a.id===this.pair[0]?'A  ·  ':a.id===this.pair[1]?'B  ·  ':'';
    button(prefix+a.name,22,412+79*i,596,70,()=>this.choose(side,a.id),a.id===this.pair[side]);
   });
   const nav=d=>{this.page=(this.page+count+d)%count;this.opt.refresh()};
   if(count>1){
    button('‹',22,820,148,72,()=>nav(-1));button('›',470,820,148,72,()=>nav(1));
   }
   button(t('Back','返回'),180,820,280,72,()=>{this.pick=null;this.opt.refresh()});return;
  }
  const s=this.series();
  this.endpoints.forEach((a,k)=>{
   button((k?'B':'A')+' · '+a.name+'  ▾',22+k*302,350,294,74,()=>{
    this.pick=k;this.page=Math.floor(this.items.indexOf(a)/5);this.opt.refresh();
   });
  });
  text(this.format(s.now),320,this.dynamic?469:534,this.dynamic?43:53,'#86ebd8');
  text(this.source(s),320,this.dynamic?517:609,24,'#c3d6e5');
  if(this.dynamic){
   plot(s);
   for(const [i,name] of ['min','max'].entries()){
    button(this.stat(s,name),22+i*302,711,294,70,()=>this.position(s[name]),false,s.locked||s[name]<0);
   }
  }else text(t('Choose A or B to change endpoints','点选 A 或 B 更换端点'),320,690,25);
  button(this.labels.title,22,811,211,72,openLabels);
  button(t('End measurement','结束测量'),243,811,375,72,()=>this.stop());
 }
};
