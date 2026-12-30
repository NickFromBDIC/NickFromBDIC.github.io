/* One shared reader. Keep the exact slice, mask toggle and measurements on
   entry and exit. A second canvas is initialised only on the first comparison. */
(() => {
  const site=window.Exhibition;
  const {$,ax,clamp}=site;
  const {Renderer,frame}=window.ScanRender;
  const dialog=$('#comparison'), slot=$('#comparison-slot'), figure=$('#reader'), trigger=$('#compare');
  const normal=figure.parentNode, plane=$('#cut-view'), image=$('#cut-poster'), align=$('#align');
  const status=$('#align-status'), box=$('#matching');
  const initial={yaw:164,pitch:-54,roll:-7,span:1.19};
  const face={yaw:180,pitch:-90,roll:0,span:1.08};
  const text=(en,zh)=>document.documentElement.lang==='en'?en:zh;
  let pose={...initial},aligned=false,frameId=0,timer,pointer,ready,renderer,still=false;
  let position=ax.index,show=true,seq=0;
  function setPose(front){
    aligned=front;pose={...(front?face:initial)};
    align.setAttribute('aria-pressed',String(front));
    align.textContent=front?text('Oblique view','斜视图'):text('Align with CT','轴位正视');
  }
  function backup(){
    still=true;plane.hidden=true;image.hidden=false;align.hidden=true;
    box.querySelector('.cut-hint').hidden=true;
    renderStill();
  }
  function renderStill(){
    const which=show?'1':'0',id=++seq;
    const source='assets/correspondence-'+which+'.webp';
    const refresh=()=>{
      if(seq!==id)return;
      image.style.backgroundImage='url("'+source+'")';
      image.style.backgroundPosition=((position%8)*100/7)+'% '+(Math.floor(position/8)*100/6)+'%';
      image.dataset.mask=which;
      status.hidden=true;
    };
    if(image.dataset.mask===which){refresh();return}
    const im=new Image();
    im.onload=refresh;
    im.onerror=()=>{status.hidden=false;status.textContent=text('Section unavailable','切面加载失败')};
    im.src=source;
  }
  function paint(fast=false){
    if(!dialog.open)return;
    if(still){renderStill();return}
    if(!renderer)return;
    const res=Math.ceil(Math.min(plane.clientWidth*clamp(devicePixelRatio,1,2),fast?350:940));
    if(res<1)return;
    try{
      renderer.draw({...pose,mask:show,phase:0,plane:[0,-1,0,ax.planes[position]]},res,fast);
      status.hidden=true;
    }catch{backup()}
  }
  function request(fast=false){
    cancelAnimationFrame(frameId);clearTimeout(timer);
    frameId=requestAnimationFrame(()=>paint(fast));
    if(fast)timer=setTimeout(()=>paint(false),130);
  }
  site.syncCut=(slice,mask)=>{position=slice;show=mask;if(dialog.open)request(true)};
  align.onclick=()=>{setPose(!aligned);request()};
  trigger.onclick=async()=>{
    setPose(false);pointer=undefined;
    // Keep the underlying page at the same scroll position while the reader
    // moves into the top layer. The dialog owns no duplicate IDs or controls.
    normal.style.minHeight=normal.offsetHeight+'px';
    slot.append(figure);site.open(dialog);site.ensureSlices();
    if(still){renderStill();return}
    if(!renderer){
      status.textContent=text('Preparing the matched section…','正在对齐切面…');status.hidden=false;
      try{
        if(!ready)ready=Promise.all([new Renderer(plane).prepare(),frame('kidney')]);
        const [gpu,data]=await ready;
        renderer=gpu;renderer.useModel('kidney',data);
      }catch{backup();return}
    }
    request();
  };
  dialog.addEventListener('close',()=>{
    normal.append(figure);normal.style.minHeight='';
    trigger.focus({preventScroll:true});
  });
  const turn=(dx,dy)=>{
    if(aligned){aligned=false;align.textContent=text('Align with CT','轴位正视');align.setAttribute('aria-pressed','false')}
    pose.yaw-=dx;pose.pitch=clamp(pose.pitch+dy,-90,-9);
    request(true);
  };
  plane.addEventListener('pointerdown',e=>{
    if(pointer||e.button!==0)return;
    pointer={x:e.clientX,y:e.clientY,id:e.pointerId};
    plane.setPointerCapture(e.pointerId);
  });
  plane.addEventListener('pointermove',e=>{
    if(e.pointerId!==pointer?.id)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    pointer.x=e.clientX;pointer.y=e.clientY;
    turn(dx*253/plane.clientWidth,dy*142/plane.clientHeight);
  });
  plane.addEventListener('lostpointercapture',()=>{pointer=undefined;request()});
  plane.addEventListener('webglcontextlost',event=>{event.preventDefault();backup()});
  plane.addEventListener('keydown',e=>{
    const amount={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowLeft:[-12,0],ArrowRight:[12,0]}[e.key];
    if(e.key==='Home'){setPose(false);request();e.preventDefault()}
    if(amount){turn(...amount);e.preventDefault()}
  });
  new ResizeObserver(()=>request()).observe(box);
})();
