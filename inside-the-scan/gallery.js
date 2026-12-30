(() => {
  'use strict';
  const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
  const {models,axial}=window.SCAN;
  const {Renderer,frame,bytes,forget,basis,dot,clamp,clipper}=window.ScanRender;
  const hero=$('#gallery'), stage=$('#gl-stage'), model=$('#model'), glEl=$('#gl');
  const pin=$('#annotation'), detail=$('#detail'), poster=$('#still'), atlas=$('#atlas');
  const depth=$('#cut'), play=$('#cycle'), expand=$('#expand'), note=$('#render-state');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const t=(en,zh)=>isZh?zh:en;
  let isZh=false, large=false, visible=true;
  const labels={
    kidney:{
      title:['kidney','肾脏'], label:['Renal tumour','肾肿瘤'], source:'KiTS23 · case_00002',
      info:['The amber region follows the original tumour mask. Its volume is 37.01 mL. Scroll down to inspect the same region on CT.','琥珀色区域来自原始肿瘤标注，体积约 37.01 mL。可以在下方查看同一病灶的 CT 切片。'],
      link:'#reader', more:['See CT slices','查看 CT 切片']
    },
    heart:{
      title:['heart','心脏'], label:['Left heart','左心'], source:'3D Slicer · CTCardioSeq',
      info:['Amber marks the estimated left atrium and ventricle. Play the cycle to follow them through 10 cardiac CT phases.','琥珀色表示自动分割出的左心房和左心室。点击播放，查看 10 个心动时相的变化。'],
      link:'https://nickfrombdic.github.io/cardiac-4d/', more:['Open cardiac workstation','打开心脏工作台']
    },
    lungs:{
      title:['lungs','肺部'], label:['Airways','气道'], source:'TCIA · 4D-Lung · 103',
      info:['The airway segmentation is shown in amber. The motion sequence uses 10 phases from one respiratory CT series.','琥珀色显示自动分割出的气道。呼吸运动来自同一套呼吸门控 CT 的 10 个时相。'],
      link:'https://nickfrombdic.github.io/lung-4d/', more:['Open lung workstation','打开肺部工作台']
    }
  };
  let name='kidney', meta=models.kidney;
  const home=()=>({...meta.pose,normal:null,cut:0,phase:0});
  let cam=home(), renderer, engine, fallback=false, revision=0, changing=false, moving=false;
  let inertia=0, frameReq=0, qualityTimer, bufferTimer, noteTimer, cycleReq=0, lastSample=0;
  let anim=false, buffering=false, loadedFrames=0, activeLoad=0, atlasTask=0, lowRes=460;
  const gestures=new Map();
  let motionStrip=null;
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
    const area=model.getBoundingClientRect(), at=pin.getBoundingClientRect();
    const y=at.top-area.top;
    const w=detail.offsetWidth,h=detail.offsetHeight;
    let x=at.left-area.left-w/2;
    x=clamp(x,12-area.left,document.documentElement.clientWidth-w-area.left-12);
    const top=y>h+28?y-h-25:y+25;
    detail.style.left=x+'px';detail.style.top=clamp(top,12-area.top,hero.getBoundingClientRect().bottom-area.top-h-35)+'px';
  }
  function positionPin(){
    const axis=basis(cam);
    let anchor=meta.anchor;
    if(meta.anchors){
      const i=Math.floor(cam.phase)%meta.frames,j=(i+1)%meta.frames;
      anchor=meta.anchors[i].map((x,k)=>x+(meta.anchors[j][k]-x)*(cam.phase%1));
    }
    const x=.5+dot(anchor,axis[0])/cam.span, y=.5-dot(anchor,axis[1])/cam.span;
    const off=x<.09||x>.9||y<.075||y>.90;
    pin.hidden=off||cam.cut>0||moving||changing||anim;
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
    pin.classList.toggle('high',y>.81||(name==='lungs'&&y<.68));
    if(!detail.hidden)positionDetail();
  }
  function refreshWords(){
    const a=labels[name];
    const hint=fallback?t('Drag horizontally to rotate.','水平拖动旋转。'):t('Drag to rotate.','拖动旋转。');
    stage.setAttribute('aria-label',t('3D '+a.title[0]+'. ','三维'+a.title[1]+'。')+hint);
    $('#pin-label').textContent=t(...a.label);
    $('#detail-source').textContent=a.source;
    $('#detail-text').textContent=t(...a.info);
    const link=$('#detail-more');
    link.href=a.link;link.querySelector('span').textContent=t(...a.more);
    if(name!=='kidney'){link.target='_blank';link.rel='noopener'}else{link.removeAttribute('target')}
    label(expand,large?t('Exit expanded view','退出放大视图'):t('Expand viewer','放大查看'));
    $('#gesture span').textContent=large&&!fallback
      ?(matchMedia('(pointer:coarse)').matches?t('Drag to rotate · Pinch to zoom','拖动旋转 · 双指缩放'):t('Drag to rotate · Scroll to zoom','拖动旋转 · 滚轮缩放'))
      :t('Drag to rotate','拖动旋转');
    label($('#reset'),t('Reset view','复位'));
    refreshPlay();
    positionPin();
  }
  function refreshPlay(){
    play.hidden=name==='kidney';
    const text=buffering?t('Cancel loading','取消加载'):anim?t('Pause motion','暂停运动'):t('Play motion','播放运动');
    label(play,text);play.setAttribute('aria-pressed',String(anim||buffering));
    play.querySelector('use').setAttribute('href',anim||buffering?'#pause':'#play');
    $('#cycle-tip').textContent=text;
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
    if(motionStrip&&meta.projections&&(anim||cam.phase>0)){
      const index=Math.round(cam.phase*meta.projections/meta.frames)%meta.projections;
      const rows=meta.projections/6;
      if(atlas.dataset.src!==motionStrip.src){
        ++atlasTask;
        atlas.dataset.src=motionStrip.src;
        atlas.style.backgroundImage='url("'+motionStrip.src+'")';
        atlas.style.backgroundSize='600% '+rows*100+'%';
      }
      atlas.style.backgroundPosition=((index%6)*20)+'% '+(Math.floor(index/6)*100/(rows-1))+'%';
      atlas.hidden=false;stage.classList.add('show-grid');return;
    }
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
    fallback=true;changing=false;stopCycle();renderer=null;meta=models[name];cam=home();
    stage.classList.remove('loaded');stage.dataset.mode='views';setDepth(0);refreshWords();
    announce(t('Rendered views · drag horizontally or slice','预渲染视图 · 可水平拖动或剖切'),4300);
    drawAtlas();
  }
  function paint(fast=false){
    if(changing)return;
    positionPin();
    if(fallback){drawAtlas();return}
    if(!renderer||!visible||document.hidden)return;
    const css=stage.getBoundingClientRect().width;
    const dpr=clamp(window.devicePixelRatio||1,1,2);
    // Grow the optical field with zoom. The clipping edge then follows the
    // browser viewport instead of cutting the organ off at the canvas border.
    const mag=large?Math.max(1,meta.pose.span/cam.span):1;
    glEl.style.transform=mag===1?'none':'scale('+mag+')';
    const size=Math.round(Math.min(css*dpr*mag,fast?lowRes:1280));
    if(size<1)return;
    try{
      renderer.draw(mag===1?cam:{...cam,span:cam.span*mag},size,fast);
      stage.classList.add('loaded');stage.dataset.mode='volume';
    }catch(error){useBackup(error)}
  }
  function requestDraw(fast=false){
    cancelAnimationFrame(frameReq);clearTimeout(qualityTimer);
    frameReq=requestAnimationFrame(()=>paint(fast||anim));
    if(fast&&!anim)qualityTimer=setTimeout(()=>{moving=false;paint(false)},160);
  }
  function stopInertia(){cancelAnimationFrame(inertia);inertia=0;moving=false}
  function stopCycle(){
    ++activeLoad;cancelAnimationFrame(cycleReq);anim=buffering=false;
    lastSample=0;refreshPlay();announce('');requestDraw();
  }
  function reset(){
    stopInertia();stopCycle();gestures.clear();disclosure(false);
    cam=home();setDepth(0);refreshWords();requestDraw();
  }
  async function switchTo(next,initial=false){
    if(!initial&&next===name){reset();return}
    const token=++revision;
    stopCycle();stopInertia();gestures.clear();clearTimeout(bufferTimer);
    name=next;meta=models[name];cam=home();loadedFrames=0;forget(name);motionStrip=null;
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
      renderer=gpu;renderer.useModel(name,voxels);loadedFrames=1;
      changing=false;clearTimeout(bufferTimer);announce('');paint(false);
    }catch(e){
      if(token!==revision)return;
      clearTimeout(bufferTimer);useBackup(e);
    }
  }
  async function playCycle(){
    if(anim||buffering){stopCycle();return}
    if(name==='kidney')return;
    if(changing){announce(t('Preparing the first phase…','正在准备第一时相…'));return}
    const token=++activeLoad;
    stopInertia();disclosure(false);buffering=true;refreshPlay();
    if(fallback){
      try{
        if(!motionStrip){
          announce(t('Loading motion…','加载运动…'),0);
          const strip=new Image();
          strip.src='assets/'+name+'-cycle.webp';
          await strip.decode();
          if(token!==activeLoad)return;
          motionStrip=strip;
        }
        const phase=cam.phase;
        cam={...home(),phase};setDepth(0);
        announce('');lastSample=0;buffering=false;anim=true;refreshPlay();
        cycleReq=requestAnimationFrame(tick);
      }catch{
        if(token!==activeLoad)return;
        stopCycle();announce(t('Motion unavailable. Press play to retry.','运动数据加载失败，点播放可重试。'),4800);
      }
      return;
    }
    let next=1;
    const fill=async()=>{
      while(next<meta.frames&&token===activeLoad){
        const i=next++;
        if(renderer.textures[i])continue;
        announce(t('Loading motion · ','加载运动 · ')+loadedFrames+' / '+meta.frames,0);
        const voxels=await frame(name,i);
        if(token!==activeLoad)return;
        renderer.put(i,voxels);loadedFrames++;
      }
    };
    try{
      await Promise.all([fill(),fill()]);
      if(token!==activeLoad)return;
      forget(name);announce('');lastSample=0;buffering=false;anim=true;refreshPlay();
      cycleReq=requestAnimationFrame(tick);
    }catch(e){
      if(token!==activeLoad)return;
      stopCycle();announce(t('Motion unavailable. Press play to retry.','运动数据加载失败，点播放可重试。'),4800);
    }
  }
  function tick(time){
    if(!anim)return;
    if(!visible||document.hidden){stopCycle();return}
    const elapsed=lastSample?time-lastSample:0;
    if(elapsed>68)lowRes=Math.max(266,lowRes-24);
    else if(elapsed>0&&elapsed<25)lowRes=Math.min(560,lowRes+3);
    lastSample=time;
    const length=name==='heart'?1200:4200;
    cam.phase=(cam.phase+Math.min(elapsed,130)*meta.frames/length)%meta.frames;
    paint(true);if(anim)cycleReq=requestAnimationFrame(tick);
  }
  function exitProjectionPlayback(){
    if(!fallback)return;
    if(anim||buffering)stopCycle();
    cam.phase=0;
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
  play.onclick=playCycle;
  $$('.selector button').forEach(el=>el.onclick=()=>switchTo(el.dataset.organ));
  depth.oninput=()=>{
    stopInertia();
    exitProjectionPlayback();
    if(fallback&&+depth.value){cam.yaw=meta.pose.yaw;cam.pitch=meta.pose.pitch}
    setDepth(+depth.value);requestDraw(true);
  };
  pin.onclick=()=>disclosure(detail.hidden);
  $('#detail-more').addEventListener('click',()=>{disclosure(false);if(name==='kidney'){focusMode(false);ensureSlices()}});
  document.addEventListener('pointerdown',e=>{if(!detail.contains(e.target)&&!pin.contains(e.target))disclosure(false)});
  glEl.addEventListener('webglcontextlost',event=>{event.preventDefault();useBackup(Error('WebGL context lost'))});
  const zoom=factor=>{
    if(fallback)return;
    if(!large)focusMode(true);
    cam.span=clamp(cam.span*factor,.5,2.1);
  };
  function turn(dx,dy){
    exitProjectionPlayback();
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
    else {stopInertia();if(anim||buffering)stopCycle()}
  }).observe(hero);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stopInertia();stopCycle()}
    else {requestDraw();startDust()}
  });
  // Interface, scan reader and film are initialised below.
  window.Exhibition={
    $, $$, hero, stage, ax:axial, motion, bytes, clamp,
    translate:lang=>{isZh=lang;setDepth(cam.cut);refreshWords()},
    initialise:()=>switchTo('kidney',true),pause:stopCycle,
    closeOverlay:()=>{if(!detail.hidden)disclosure(false);else focusMode(false)},
    visible:()=>visible
  };
  const startDust=()=>window.Exhibition.startDust?.();
  const ensureSlices=()=>window.Exhibition.ensureSlices?.();
})();
