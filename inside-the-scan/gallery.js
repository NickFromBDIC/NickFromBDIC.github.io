(() => {
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
  const {models,axial}=window.SCAN;
  const {Renderer,frame,bytes,basis,dot,clamp}=window.ScanRender;
  const hero=$('#gallery'), stage=$('#gl-stage'), model=$('#model'), glEl=$('#gl');
  const pin=$('#annotation'), detail=$('#detail'), poster=$('#still'), atlas=$('#atlas');
  const depth=$('#cut'), expand=$('#expand'), note=$('#render-state');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const t=(en,zh)=>isZh?zh:en;
  let isZh=false, large=false, visible=true;
  const labels={
    kidney:{
      title:['kidney','肾脏'], label:['Renal tumour','肾肿瘤'], source:'KiTS23 · case_00002',
      info:['The amber region follows the original tumour mask. Its volume is 37.01 mL. Scroll down to inspect the same region on CT.','琥珀色区域来自原始肿瘤标注，体积约 37.01 mL。可以在下方查看同一病灶的 CT 切片。'],
      link:'#reader', more:['See CT slices','查看 CT 切片']
    },
    tumour:{
      title:['isolated kidney tumour','独立的肾肿瘤'], label:['Tumour mask','肿瘤标注'], source:'KiTS23 · case_00002',
      info:['This view isolates 41,936 annotated voxels. Their mean attenuation is 48.03 HU. You can cut through the tumour to see the CT values inside.','这里单独显示标注内的 41,936 个体素，平均 CT 值为 48.03 HU。拖动剖切滑杆可查看肿瘤内部。'],
      link:'#sampling', more:['See the seven views','查看七张切片']
    },
    context:{
      title:['tumour and 10 mm of surrounding CT','肿瘤和瘤周 10 毫米区域'], label:['Tumour + context','肿瘤与瘤周'], source:'KiTS23 · case_00002',
      info:['Blue marks non-tumour voxels within 10 mm of the amber mask, including tissue outside the kidney. This research region has no surgical meaning.','蓝色显示距琥珀色标注 10 毫米以内的非肿瘤体素，可包含肾脏以外的组织。这个研究区域不代表手术切缘。'],
      link:'#older-validation', more:['See the dual-region study','查看双区域研究']
    }
  };
  let name='kidney', meta=models.kidney;
  const home=()=>({...meta.pose,normal:null,cut:0,phase:0});
  let cam=home(), renderer, engine, fallback=false, revision=0, changing=false, moving=false;
  let inertia=0, frameReq=0, qualityTimer, bufferTimer, noteTimer, atlasTask=0;
  const gestures=new Map();
  const announce=(txt,hold=2700)=>{
    clearTimeout(noteTimer); note.textContent=txt; note.hidden=!txt;
    if(txt&&hold)noteTimer=setTimeout(()=>{note.hidden=true;note.textContent=''},hold);
  };
  function label(button,text){
    button.setAttribute('aria-label',text);button.setAttribute('title',text);
  }
  function disclosure(open){
    pin.setAttribute('aria-expanded',String(open));detail.hidden=!open;
    if(open)positionDetail();
  }
  function positionDetail(){
    const area=detail.offsetParent.getBoundingClientRect(),at=pin.getBoundingClientRect();
    const actions=$('.stage-actions').getBoundingClientRect();
    const bottom=Math.min(innerHeight-12,actions.top-12);
    const top=Math.max(12,hero.getBoundingClientRect().top+12,large?0:$('.site-head').getBoundingClientRect().bottom+4);
    // Keep the link clear of the selector even when the pin sits near the
    // bottom of the model. In tight landscape views the note can scroll.
    detail.style.maxHeight=Math.max(126,bottom-top)+'px';
    const w=detail.offsetWidth,h=detail.offsetHeight;
    const rightEdge=Math.min(document.documentElement.clientWidth-12,$('.ruler').getBoundingClientRect().left-6);
    const x=clamp(at.left-w/2,12,Math.max(12,rightEdge-w));
    const y=at.top-h-25>=top?at.top-h-25:at.top+25;
    detail.style.left=(x-area.left)+'px';
    detail.style.top=(clamp(y,top,Math.max(top,bottom-h))-area.top)+'px';
  }
  function positionPin(){
    const axis=basis(cam);
    const anchor=meta.anchor;
    const x=.5+dot(anchor,axis[0])/cam.span, y=.5-dot(anchor,axis[1])/cam.span;
    const off=x<.09||x>.9||y<.075||y>.90;
    pin.hidden=off||cam.cut>0||moving||changing;
    if(pin.hidden){disclosure(false);return}
    pin.style.left=(x*100)+'%';pin.style.top=(y*100)+'%';
    const box=model.getBoundingClientRect();
    const xx=box.left+box.width*x;
    const flip=xx<150;
    const length=clamp(innerWidth*.0575,57,115);
    const wide=innerWidth>1000&&innerWidth/innerHeight>.8;
    const stem=clamp(box.width*(x-.112)-length*.866-9,24,box.width*.64);
    pin.style.setProperty('--leader-span',wide?stem+'px':'');
    pin.classList.toggle('flip',flip);
    pin.classList.toggle('high',y>.81);
    // Keep annotations out of the researcher's introduction when the model
    // is reoriented or a longer translated name is selected.
    const short=innerWidth<=780||innerWidth/innerHeight<=.8;
    const compact=!large&&!short;
    pin.classList.remove('inline-pin');
    if(compact){
      const label=pin.querySelector('.caption').getBoundingClientRect();
      const intro=$('.intro').getBoundingClientRect();
      const guard=Math.min(intro.right,innerWidth*.425);
      if(label.left<guard+12&&label.bottom>=intro.top&&label.top<intro.bottom)
        pin.classList.add('inline-pin');
    }
    if(!detail.hidden)positionDetail();
  }
  function refreshWords(){
    const a=labels[name];
    const hint=fallback?t('Drag horizontally to rotate.','水平拖动旋转。'):t('Drag to rotate.','拖动旋转。');
    stage.setAttribute('aria-label',t('3D '+a.title[0]+'. ','三维'+a.title[1]+'。')+hint);
    if(fallback)stage.title=t('Pre-rendered views. Drag to turn or use the slice control.','预渲染视图。可拖动旋转或剖切。');
    $('#pin-label').textContent=t(...a.label);
    $('#detail-source').textContent=a.source;
    $('#detail-text').textContent=t(...a.info);
    const link=$('#detail-more');
    link.href=a.link;link.querySelector('span').textContent=t(...a.more);
    label(expand,large?t('Exit expanded view','退出放大视图'):t('Expand viewer','放大查看'));
    $('#gesture span').textContent=large&&!fallback
      ?(matchMedia('(pointer:coarse)').matches?t('Drag to rotate · Pinch to zoom','拖动旋转 · 双指缩放'):t('Drag to rotate · Scroll to zoom','拖动旋转 · 滚轮缩放'))
      :fallback?t('Drag to turn','水平拖动'):t('Drag to rotate','拖动旋转');
    label($('#reset'),t('Reset view','复位'));
    positionPin();
  }
  function setDepth(value){
    const percent=clamp(Math.round(value),0,100);
    if(!percent)cam.normal=null;
    else if(!cam.cut)cam.normal=basis(cam)[2];
    cam.cut=percent;depth.value=percent;
    $('#depth').textContent=percent+'%';
    $('.ruler').style.setProperty('--progress',percent+'%');
    depth.setAttribute('aria-valuetext',percent?percent+'%':t('Whole organ','完整器官'));
  }
  function drawAtlas(){
    // The accessible backup never presents a projection as a new acquisition.
    let index=cam.cut?Math.round(cam.cut*.11):((Math.round((cam.yaw-meta.pose.yaw)/15)%24)+24)%24;
    if(!index){
      atlas.hidden=true;stage.classList.remove('show-grid');++atlasTask;return;
    }
    const rows=cam.cut?2:4;
    const url='assets/'+name+(cam.cut?'-slice':'-turn')+'.webp';
    const serial=++atlasTask;
    const show=()=>{
      if(serial!==atlasTask)return;
      atlas.style.backgroundImage='url("'+url+'")';
      atlas.style.backgroundSize='600% '+rows*100+'%';
      atlas.style.backgroundPosition=((index%6)*20)+'% '+(Math.floor(index/6)*100/(rows-1))+'%';
      atlas.hidden=false;stage.classList.add('show-grid');atlas.dataset.src=url;
    };
    if(atlas.dataset.src===url){show();return}
    const im=new Image();
    im.onload=show;im.onerror=()=>announce(t('Projection unavailable','暂时无法加载投影'));
    im.src=url;
  }
  function useBackup(error){
    if(fallback)return;
    console.warn('Using pre-rendered CT views.',error?.message||'');
    fallback=true;changing=false;stopInertia();renderer=null;meta=models[name];cam=home();
    stage.classList.remove('loaded');stage.dataset.mode='views';setDepth(0);refreshWords();
    clearTimeout(bufferTimer);announce('');
    drawAtlas();
  }
  let resumeNeeded=false;
  function paint(fast=false){
    if(changing)return;
    if(document.body.classList.contains('modal-open')){resumeNeeded=true;return}
    positionPin();
    if(fallback){drawAtlas();return}
    if(!renderer||!visible||document.hidden)return;
    const css=stage.getBoundingClientRect().width;
    const dpr=clamp(window.devicePixelRatio||1,1,2);
    // Grow the optical field with zoom. The clipping edge then follows the
    // browser viewport instead of cutting the organ off at the canvas border.
    const mag=large?Math.max(1,meta.pose.span/cam.span):1;
    glEl.style.transform=mag===1?'none':'scale('+mag+')';
    const size=Math.round(Math.min(css*dpr*mag,fast?460:1280));
    if(size<1)return;
    try{
      renderer.draw(mag===1?cam:{...cam,span:cam.span*mag},size,fast);
      stage.classList.add('loaded');stage.dataset.mode='volume';
    }catch(error){useBackup(error)}
  }
  function requestDraw(fast=false){
    cancelAnimationFrame(frameReq);clearTimeout(qualityTimer);
    frameReq=requestAnimationFrame(()=>paint(fast));
    if(fast)qualityTimer=setTimeout(()=>{moving=false;paint(false)},160);
  }
  function stopInertia(){cancelAnimationFrame(inertia);inertia=0;moving=false}
  function reset(){
    stopInertia();gestures.clear();disclosure(false);
    cam=home();setDepth(0);refreshWords();requestDraw();
  }
  async function switchTo(next,initial=false){
    if(!initial&&next===name){reset();return}
    const token=++revision;
    stopInertia();gestures.clear();clearTimeout(bufferTimer);clearTimeout(qualityTimer);announce('');
    name=next;meta=models[name];cam=home();
    atlas.hidden=true;++atlasTask;stage.classList.remove('loaded','show-grid');model.dataset.organ=name;
    poster.src='assets/'+name+'.webp';changing=!fallback;
    for(const el of $$('.selector button'))el.setAttribute('aria-pressed',String(el.dataset.organ===name));
    disclosure(false);setDepth(0);refreshWords();
    if(fallback){paint();return}
    bufferTimer=setTimeout(()=>announce(t('Loading CT volume…','正在加载 CT 体数据…'),0),1150);
    try{
      if(!engine)engine=new Renderer(glEl).prepare();
      const [gpu,voxels]=await Promise.all([engine,frame(name)]);
      if(token!==revision||fallback)return;
      renderer=gpu;renderer.useModel(name,voxels);
      changing=false;clearTimeout(bufferTimer);announce('');paint(false);
    }catch(e){
      if(token!==revision)return;
      clearTimeout(bufferTimer);useBackup(e);
    }
  }
  function focusMode(active){
    if(large===active)return;
    large=active;document.body.classList.toggle('focus-mode',active);
    if(!active)cam.span=meta.pose.span;
    expand.setAttribute('aria-pressed',String(active));expand.querySelector('use').setAttribute('href',active?'#collapse':'#view-expand');
    for(const el of $$('header, .skip, main > section:not(.hero), footer'))el.inert=active;
    disclosure(false);refreshWords();
    (active?stage:expand).focus({preventScroll:true});requestDraw();
  }
  expand.onclick=()=>focusMode(!large);
  $('#reset').onclick=reset;
  $$('.selector button').forEach(el=>el.onclick=()=>switchTo(el.dataset.organ));
  depth.oninput=()=>{
    stopInertia();
    if(fallback&&+depth.value){cam.yaw=meta.pose.yaw;cam.pitch=meta.pose.pitch}
    setDepth(+depth.value);requestDraw(true);
  };
  pin.onclick=()=>{detail.scrollTop=0;disclosure(detail.hidden)};
  $('.dismiss-detail').onclick=()=>{disclosure(false);pin.focus({preventScroll:true})};
  $('#detail-more').addEventListener('click',()=>{
    disclosure(false);focusMode(false);
    if(name==='kidney')ensureSlices();
    if(name==='context'){$('#earlier').open=true;window.Exhibition.showStudy?.('dino')}
  });
  document.addEventListener('pointerdown',e=>{if(!detail.contains(e.target)&&!pin.contains(e.target))disclosure(false)});
  glEl.addEventListener('webglcontextlost',event=>{event.preventDefault();useBackup(Error('WebGL context lost'))});
  const zoom=factor=>{
    if(fallback)return;
    if(!large)focusMode(true);
    cam.span=clamp(cam.span*factor,.5,2.1);
  };
  function turn(dx,dy){
    if(fallback&&cam.cut)setDepth(0);
    cam.yaw=(cam.yaw-dx)%360;
    if(!fallback)cam.pitch=clamp(cam.pitch+dy,-88,88);
  }
  function dragLength(){
    const [a,b]=Array.from(gestures.values());
    return b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0;
  }
  let vx=0,vy=0,distance=0,last=0;
  stage.addEventListener('pointerdown',e=>{
    if((e.pointerType==='mouse'&&e.button!==0)||gestures.size>=2)return;
    stopInertia();vx=vy=0;last=performance.now();disclosure(false);
    stage.setPointerCapture(e.pointerId);gestures.set(e.pointerId,{x:e.clientX,y:e.clientY});
    distance=dragLength();stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove',e=>{
    const a=gestures.get(e.pointerId);if(!a)return;
    const deltax=e.clientX-a.x,deltay=e.clientY-a.y;
    if(Math.abs(deltax)+Math.abs(deltay)<.25)return;
    a.x=e.clientX;a.y=e.clientY;moving=true;
    const now=performance.now(),dt=Math.max(8,now-last);last=now;
    if(gestures.size>1){
      const updated=dragLength();zoom(distance/updated);distance=updated;vx=vy=0;
    }else{
      const k=251/stage.clientWidth;
      const dx=deltax*k,dy=deltay*k;
      turn(dx,dy);vx=clamp(dx/dt,-.45,.45);vy=clamp(dy/dt,-.35,.35);
    }
    requestDraw(true);
  });
  function pointerUp(e){
    if(!gestures.delete(e.pointerId)||gestures.size)return;
    stage.classList.remove('is-dragging');moving=false;
    if(!motion.matches&&!fallback&&e.type==='pointerup'&&performance.now()-last<65&&Math.hypot(vx,vy)>.10){
      let prev=performance.now();
      const coast=now=>{
        let dt=clamp(now-prev,2,38);prev=now;moving=true;
        const loss=Math.exp(-dt/105);vx*=loss;vy*=loss;
        turn(vx*dt,vy*dt);
        if(Math.hypot(vx,vy)>.015){paint(true);inertia=requestAnimationFrame(coast)}
        else{moving=false;requestDraw()}
      };
      clearTimeout(qualityTimer);inertia=requestAnimationFrame(coast);
    }else requestDraw();
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(ev,pointerUp);
  stage.addEventListener('wheel',e=>{
    if(fallback||e.ctrlKey||(!large&&!e.shiftKey))return;
    e.preventDefault();zoom(Math.exp(clamp((e.deltaY||e.deltaX)*.0011,-.38,.38)));requestDraw(true);
  },{passive:false});
  stage.addEventListener('keydown',e=>{
    switch(e.key){
      case 'ArrowRight':turn(15,0);break; case 'ArrowLeft':turn(-15,0);break;
      case 'ArrowUp':turn(0,-10);break; case 'ArrowDown':turn(0,10);break;
      case 'Home':reset();break;
      case '+':case '=':zoom(.88);break;case '-':zoom(1/.88);break;
      default:return;
    }
    e.preventDefault();requestDraw(true);
  });
  stage.addEventListener('dblclick',e=>{e.preventDefault();focusMode(!large)});
  new ResizeObserver(()=>requestDraw()).observe(stage);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible){requestDraw();startDust()}
    else stopInertia()
  }).observe(hero);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopInertia();
    else {requestDraw();startDust()}
  });
  // Interface, scan reader and film are initialised below.
  window.Exhibition={
    $, $$, hero, stage, ax:axial, motion, bytes, clamp,
    translate:lang=>{isZh=lang;setDepth(cam.cut);refreshWords()},
    initialise:()=>switchTo('kidney',true),
    pause:()=>{if(moving)resumeNeeded=true;stopInertia()},
    resume:()=>{if(resumeNeeded){resumeNeeded=false;requestDraw()}},
    closeOverlay:()=>{if(!detail.hidden){disclosure(false);pin.focus({preventScroll:true})}else focusMode(false)},
    visible:()=>visible
  };
  const startDust=()=>window.Exhibition.startDust?.();
  const ensureSlices=()=>window.Exhibition.ensureSlices?.();
})();
