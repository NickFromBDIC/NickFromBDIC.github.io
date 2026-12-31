(() => {
  'use strict';
  const site=window.Exhibition;
  const {$,$$,ax,hero,motion,clamp,bytes}=site;
  const root=document.documentElement;
  let zh=false;
  const lang=$('#language'), menu=$('.menu'), nav=$('#nav');
  const film=$('#film'), notes=$('#notes'), screen=$('#screen');
  const text=(en,cn)=>zh?cn:en;
  const translations=$$('[data-zh]').map(el=>[el,el.textContent,el.dataset.zh]);
  const aria=$$('[data-label-zh]').map(el=>[el,el.getAttribute('aria-label'),el.dataset.labelZh]);
  function translate(on){
    zh=on;
    root.lang=zh?'zh-Hans':'en';
    document.title=text('Seven slices · Inside the Scan — Yuan Liang','七张切片 · 走进 CT 影像 — Yuan Liang');
    for(const [el,en,cn] of translations)el.textContent=text(en,cn);
    for(const [el,en,cn] of aria)el.setAttribute('aria-label',text(en,cn));
    lang.lang=text('zh-Hans','en');lang.setAttribute('aria-label',text('切换到中文','Switch to English'));
    lang.querySelector('span').textContent=text('中文','English');
    site.translate(on);scrub();captionLanguage();site.researchLanguage?.(on);site.samplingLanguage?.();site.refreshMovie?.();
    if(ctStatus)loadState(ctStatus);
  }
  lang.onclick=()=>translate(!zh);
  function openMenu(flag){
    nav.classList.toggle('open',flag);menu.setAttribute('aria-expanded',String(flag));
    menu.querySelector('use').setAttribute('href',flag?'#x':'#menu');
  }
  menu.onclick=()=>openMenu(!nav.classList.contains('open'));
  nav.addEventListener('click',()=>openMenu(false));
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!nav.contains(e.target))openMenu(false)});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(nav.classList.contains('open')){openMenu(false);menu.focus();return}
    site.closeOverlay();
  });
  const reader=$('#reader'),mask=$('#mask'),slice=$('#slice'),canvas=$('#ct');
  const ctx=canvas.getContext('2d',{alpha:false});
  const [count,h,w]=ax.shape,pixels=h*w,rawLength=count*pixels;
  const image=ctx.createImageData(w,h),colors=image.data;
  const orange=[252,138,69];
  const hist=$('#hist');
  let stack,loading,ctStatus='',maskOn=true;
  const bars=Array.from(ax.stats[0].hist,(v,i)=>{
    const bar=document.createElementNS('http://www.w3.org/2000/svg','rect');
    bar.setAttribute('x',i*4);bar.setAttribute('width',3);bar.setAttribute('rx',.5);
    hist.append(bar);return bar;
  });
  slice.min=0;slice.max=count-1;slice.value=ax.index;
  function loadState(kind){
    ctStatus=kind;
    const label=$('#ct-load');
    label.hidden=!kind;
    label.textContent=kind==='wait'?text('Loading CT slices…','加载 CT 切片…'):kind==='error'?text('CT stack unavailable · retry','加载失败 · 点击重试'):'';
    label.style.cursor=kind==='error'?'pointer':'default';
    if(kind==='error'){label.tabIndex=0;label.setAttribute('role','button')}
    else{label.removeAttribute('tabindex');label.setAttribute('role','status')}
  }
  function drawSlice(index){
    const offset=index*pixels;
    const lit=i=>stack[rawLength+((i+offset)>>3)]&(1<<((i+offset)&7));
    for(let i=0;i<pixels;i++){
      const g=stack[i+offset],p=i*4;
      if(maskOn&&lit(i)){
        const boundary=!lit(i-1)||!lit(i+1)||!lit(i-w)||!lit(i+w);
        const a=boundary?1:.40;
        for(let ch=0;ch<3;ch++)colors[p+ch]=g*(1-a)+orange[ch]*a;
      }else colors[p]=colors[p+1]=colors[p+2]=g;
      colors[p+3]=255;
    }
    ctx.putImageData(image,0,0);
  }
  function scrub(){
    const n=+slice.value;
    const info=ax.stats[n],no=n+ax.start+1;
    $('#slice-number').textContent=no+' / '+ax.series;
    slice.setAttribute('aria-valuetext',text('Slice '+no+' of '+ax.series,'第 '+no+' 张，共 '+ax.series+' 张'));
    slice.style.setProperty('--progress',100*n/(count-1)+'%');
    const has=info.hu!==null;
    $('#area').textContent=has?info.area.toFixed(1):'0';
    $('#mean').textContent=has?info.hu.toFixed(1):'—';
    const max=Math.max(...info.hist,1);
    bars.forEach((rect,i)=>{
      const value=info.hist[i]*28/max;
      rect.setAttribute('y',28-value);rect.setAttribute('height',value);
    });
    $('#prev').disabled=n===0;$('#next').disabled=n===count-1;
    if(stack)drawSlice(n);
    site.syncCut?.(n,maskOn);
  }
  function ensureSlices(){
    if(stack||loading)return loading;
    let timer=setTimeout(()=>loadState('wait'),230);
    loading=bytes('axial').then(raw=>{
      if(raw.length!==rawLength+Math.ceil(rawLength/8))throw Error('Incorrect CT stack size');
      stack=raw;loadState('');scrub();
    }).catch(()=>{
      loadState('error');slice.value=ax.index;scrub();
    }).finally(()=>{clearTimeout(timer);loading=null});
    return loading;
  }
  site.ensureSlices=ensureSlices;
  const loadCt=$('#ct-load');
  loadCt.onclick=()=>{if(ctStatus==='error')ensureSlices()};
  loadCt.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();loadCt.click()}};
  const lazy=new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting)){ensureSlices();lazy.disconnect()}
  },{rootMargin:'70px'});
  lazy.observe(reader);
  slice.oninput=()=>{ensureSlices();scrub()};
  function advance(by){slice.value=clamp(+slice.value+by,0,count-1);ensureSlices();scrub()}
  $('#prev').onclick=()=>advance(-1);
  $('#next').onclick=()=>advance(1);
  mask.onclick=()=>{maskOn=!maskOn;mask.setAttribute('aria-pressed',String(maskOn));ensureSlices();scrub()};
  const open=el=>{
    site.pause();el.showModal();document.body.classList.add('modal-open');
    cancelAnimationFrame(dustReq);
  };
  // Keep the 16:9 picture clear when pausing on the data. The HTML video
  // retains native controls until these accessible controls are attached.
  function movieControls(){
    const stage=$('#movie-stage'), controls=$('#movie-controls'), jumps=$('.film-jumps');
    const play=$('#movie-toggle'), mute=$('#movie-mute'), cc=$('#movie-cc'), expand=$('#movie-expand');
    const position=$('#movie-progress'), time=$('#movie-time'), speed=$('#movie-rate'), volume=$('#movie-volume');
    if(!screen.textTracks||!screen.canPlayType('video/mp4'))return;
    const mark=(b,label,icon)=>{
      b.title=label;b.setAttribute('aria-label',label);
      if(icon)b.querySelector('use').setAttribute('href','#'+icon);
    };
    const seconds=v=>'0:'+String(Math.floor(v)).padStart(2,'0');
    const fill=(el,f)=>el.style.setProperty('--played',(100*f).toFixed(2)+'%');
    const now=()=>{
      const t=screen.currentTime||0;
      position.value=t;time.textContent=seconds(t);fill(position,t/24);
      position.setAttribute('aria-valuetext',text(seconds(t)+' of 0:24',seconds(t)+'，总长 0:24'));
    };
    const audio=()=>{
      const off=screen.muted||screen.volume===0;
      mark(mute,off?text('Unmute','取消静音'):text('Mute','静音'),off?'audio-off':'audio-on');
      volume.value=off?0:screen.volume;fill(volume,+volume.value);
    };
    const captions=()=>{
      const tr=screen.textTracks[0];
      cc.setAttribute('aria-pressed',String(tr?.mode==='showing'));
      mark(cc,text('English subtitles','中文字幕'));
    };
    const size=()=>{
      const big=document.fullscreenElement===stage;
      mark(expand,big?text('Exit full screen','退出全屏'):text('Full screen','全屏'),big?'collapse':'view-expand');
    };
    const state=()=>{
      const stopped=screen.paused||screen.ended;
      mark(play,stopped?text('Play','播放'):text('Pause','暂停'),stopped?'play':'pause');
      now();
    };
    function sync(){
      state();audio();captions();size();
      speed.title=text('Playback speed','播放速度');
      speed.value=String(screen.playbackRate);
    }
    const start=()=>screen.play().catch(()=>{state()});
    const toggle=()=>screen.paused||screen.ended?start():screen.pause();
    const jump=t=>{screen.currentTime=clamp(t,0,24);now()};
    play.onclick=toggle;
    screen.onclick=toggle;
    mute.onclick=()=>{
      if(screen.volume===0){screen.volume=1;screen.muted=false}
      else screen.muted=!screen.muted;
    };
    volume.oninput=()=>{screen.volume=Number(volume.value);screen.muted=!screen.volume;audio()};
    speed.onchange=()=>{screen.playbackRate=Number(speed.value)};
    position.oninput=()=>jump(+position.value);
    position.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();jump(screen.currentTime+(e.key==='ArrowRight' ? .25 : -.25));
    };
    cc.onclick=()=>{
      const tr=screen.textTracks[0];
      if(tr)tr.mode=tr.mode==='showing'?'disabled':'showing';
      captions();
    };
    expand.hidden=!(document.fullscreenEnabled&&stage.requestFullscreen)&&!screen.webkitEnterFullscreen;
    expand.onclick=async()=>{
      try{
        if(document.fullscreenElement===stage)await document.exitFullscreen();
        else if(document.fullscreenEnabled&&stage.requestFullscreen)await stage.requestFullscreen();
        else screen.webkitEnterFullscreen?.();
      }catch{
        try{if(screen.webkitEnterFullscreen)screen.webkitEnterFullscreen();else expand.hidden=true}
        catch{expand.hidden=true}
      }
    };
    for(const button of jumps.querySelectorAll('button')){
      button.onclick=()=>{jump(+button.dataset.jump);start()};
    }
    stage.onkeydown=e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches('select,input'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();jump(screen.currentTime+(e.key==='ArrowRight'?1:-1));
      }else if(e.key==='k'){e.preventDefault();toggle()}
      else if(e.key==='m')mute.click();
      else if(e.key==='c')cc.click();
      else if(e.key==='f'&&!expand.hidden)expand.click();
    };
    screen.addEventListener('timeupdate',now);
    screen.addEventListener('seeking',now);
    for(const event of ['play','pause','ended'])screen.addEventListener(event,state);
    screen.addEventListener('loadedmetadata',sync);
    screen.addEventListener('volumechange',audio);
    screen.addEventListener('ratechange',()=>{speed.value=String(screen.playbackRate)});
    screen.textTracks.addEventListener?.('change',captions);
    document.addEventListener('fullscreenchange',size);
    film.addEventListener('close',()=>{
      if(document.fullscreenElement===stage)document.exitFullscreen().catch(()=>{});
    });
    screen.addEventListener('error',()=>{
      screen.onclick=null;screen.controls=true;controls.hidden=jumps.hidden=true;
      film.classList.remove('enhanced');
    });
    sync();
    site.refreshMovie=sync;
    screen.controls=false;controls.hidden=jumps.hidden=false;film.classList.add('enhanced');
  }
  movieControls();
  function captionLanguage(){
    if(!screen.getAttribute('src'))return;
    const choice=zh?'zh':'en';
    // Keep a single subtitle source matching the interface. Some browsers
    // otherwise enable the OS language alongside the requested one.
    const current=screen.querySelector('track');
    if(current?.srclang===choice)return;
    current?.remove();
    const track=document.createElement('track');
    track.kind='subtitles';track.srclang=choice;
    track.label=zh?'中文':'English';
    track.src='assets/film-'+choice+'.vtt?v=acss2';track.default=zh;
    screen.append(track);track.track.mode=zh?'showing':'disabled';
  }
  $('#play-film').onclick=()=>{
    if(!screen.getAttribute('src'))screen.src='assets/inside-the-scan.mp4?v=acss2';
    open(film);captionLanguage();site.refreshMovie?.();
    if(film.classList.contains('enhanced'))$('#movie-toggle').focus({preventScroll:true});
    screen.play().catch(()=>{ /* Leave playback available on a second tap. */ });
  };
  $('#open-notes').onclick=()=>open(notes);
  site.open=open;
  for(const el of [film,notes,$('#comparison'),$('#frame-pair')]){
    el.querySelector('.dismiss').onclick=()=>el.close();
    el.addEventListener('click',e=>{
      const r=el.getBoundingClientRect();
      if(e.target===el&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))el.close();
    });
    el.addEventListener('close',()=>{
      if(el===film){screen.pause();screen.currentTime=0}
      if(document.querySelector('dialog[open]'))return;
      document.body.classList.remove('modal-open');
      site.resume?.();startDust();
    });
  }
  // An extremely sparse, deterministic particle field in three depths. It never
  // causes the expensive anatomical shader to re-render when the user is idle.
  const particles=$('#dust'), dc=particles.getContext('2d');
  let dustReq,prior=-1e4,width=0,height=0,cloud=[],lastMouse=[0,0];
  const ambient=window.matchMedia('(pointer: fine)');
  if(ambient.matches)hero.addEventListener('pointermove',ev=>{
    lastMouse=[ev.clientX/innerWidth-.5,ev.clientY/innerHeight-.5];
  },{passive:true});
  function resetDust(){
    width=hero.offsetWidth;height=hero.offsetHeight;
    const dpr=clamp(devicePixelRatio,1,1.65);
    particles.width=Math.round(width*dpr);particles.height=Math.round(height*dpr);
    dc.setTransform(dpr,0,0,dpr,0,0);
    let s=85903;
    const rnd=()=>{s=(s*48271)%2147483647;return s/2147483647};
    cloud=Array.from({length:Math.round(width*height/1620)},()=>{
      const x=rnd(),y=rnd(),z=rnd(),near=rnd()>.94,amber=rnd()>.88;
      return {x,y,z,near,amber,speed:.28+rnd()*.45,phase:rnd()*6.28,rad:near?2+5*rnd():.23+1.16*rnd()**2,alpha:.18+.82*rnd()};
    });
    prior=-1e4;startDust();
  }
  function dust(time){
    if(!site.visible()||document.hidden||document.body.classList.contains('modal-open'))return;
    if(time-prior>48){
      prior=time;const t=motion.matches?0:time/1000;
      dc.clearRect(0,0,width,height);
      const mobile=width<780;
      for(const a of cloud){
        let x=(a.x+(motion.matches?0:Math.sin(t*.12+a.phase)*.009))*width;
        let y=(((a.y-t*a.speed*.005)%1+1)%1)*height;
        if(!motion.matches){x+=lastMouse[0]*a.z*11;y+=lastMouse[1]*a.z*12}
        const section=mobile?Math.exp(-((y/height-.6)**2)/.088):Math.exp(-((x/width-.704)**2)/.107);
        const fine=(.21+.79*section)*(.78+.22*Math.sin(t*.46+a.phase))*(.45+.55*a.z)*a.alpha;
        const tint=a.amber?'254,181,125':'173,218,255';
        const radius=a.rad;
        if(a.near||a.rad>1.19){
          const r=a.near?radius*1.6:radius*3.1;
          const g=dc.createRadialGradient(x,y,0,x,y,r);
          g.addColorStop(0,'rgba('+tint+','+fine*(a.near?.28:.65)+')');
          g.addColorStop(1,'rgba('+tint+',0)');
          dc.fillStyle=g;dc.fillRect(x-r,y-r,2*r,2*r);
        }
        if(!a.near){
          dc.fillStyle='rgba('+tint+','+fine*.85+')';dc.beginPath();dc.arc(x,y,radius,0,Math.PI*2);dc.fill();
        }
      }
    }
    if(!motion.matches)dustReq=requestAnimationFrame(dust);
  }
  function startDust(){
    cancelAnimationFrame(dustReq);prior=-1e4;dustReq=requestAnimationFrame(dust);
  }
  site.startDust=startDust;
  new ResizeObserver(resetDust).observe(hero);
  motion.addEventListener('change',startDust);
  translate(false);site.initialise();
})();
