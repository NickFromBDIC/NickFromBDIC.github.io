// The atlas contains display pixels, not diagnoses or patient-level predictions.
// All positions are millimetres from the leftmost tumour-containing plane.
(() => {
  'use strict';
  const site=window.Exhibition, {$,$$,clamp}=site, d=window.ACSS;
  const t=(en,zh)=>document.documentElement.lang==='en'?en:zh;
  const percent=f=>(100*f).toFixed(1)+'%';
  const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const tag=(name,s)=>{const el=document.createElement(name);if(s!==undefined)el.textContent=s;return el};
  const txt=(sel,s)=>$(sel).textContent=s;
  const strip=$('#filmstrip'), stack=$('#input-stack'), slot=$('#plane-cursor');
  const map=$('#plane-map'), marks=$('#markers'), crop=$('#crop');
  const atlas=new Image(), paths=new Map();
  let rule='ACSS', k=7, current=4, outline=true, reference=false, available=false, failed=false;
  const method=()=>rule+k;
  const frames=()=>d.arms[method()];
  const fraction=([z,f])=>{
    const p=d.planes[z], [,,w,h]=p.boxes[f];
    return p.area/(w*h);
  };
  const where=z=>d.firstX+d.pitch*z;
  const fov=([,,w,h])=>w+' × '+h+' mm';
  const methodName=code=>({
    ACSS:'ACSS',A:t('Largest areas','最大面积'),Q:t('Even spacing','均匀间隔')
  })[code];
  function draw(canvas,[z,f],mask,showFrame){
    const c=canvas.getContext('2d'), n=canvas.width;
    c.clearRect(0,0,n,n);
    if(!available)return;
    const plane=d.planes[z], [x,y,w,h]=plane.boxes[showFrame?0:f];
    const scale=n/Math.max(w,h);
    // The encoder stretches every crop to a square. Preserve the physical
    // aspect ratio in the reference preview and draw the selected rectangle.
    const sx=showFrame?scale:n/w, sy=showFrame?scale:n/h;
    const dx=(n-w*sx)/2, dy=(n-h*sy)/2;
    c.save();c.translate(dx,dy);c.scale(sx,sy);c.translate(-x,-y);
    c.imageSmoothingEnabled=true;c.imageSmoothingQuality='low';
    c.drawImage(atlas,z%d.columns*d.width+x,Math.floor(z/d.columns)*d.height+y,
                w,h,x,y,w,h);
    if(mask){
      if(!paths.has(z))paths.set(z,new Path2D(plane.edge));
      c.lineJoin='round';c.lineWidth=(n>=448?Math.round(n/176):2.5)/sx;
      c.strokeStyle='#ffae73';c.stroke(paths.get(z));
    }
    if(showFrame){
      const [a,b,width,height]=plane.boxes[f], line=n/176/sx;
      const shade=new Path2D();
      shade.rect(x,y,w,h);shade.rect(a,b,width,height);
      c.fillStyle='rgba(6,16,30,.52)';c.fill(shade,'evenodd');
      c.lineWidth=line;c.strokeStyle='#8de4ff';
      c.strokeRect(a+line/2,b+line/2,width-line,height-line);
    }
    c.restore();
  }
  function drawStrip(){
    frames().forEach((view,i)=>{
      draw(strip.children[i].firstChild,view,outline,false);
      draw(stack.children[i],view,false,false);
    });
  }
  function status(){
    $('#crop-state').hidden=available;
    txt('#crop-state',failed?t('CT unavailable. Tap to retry.','图像加载失败，点击重试。'):t('Loading CT…','正在加载 CT…'));
  }
  function requestImage(){
    failed=false;status();atlas.src='assets/sagittal.webp';
  }
  atlas.onload=()=>{available=true;launch.disabled=false;status();drawStrip();draw(crop,frames()[current],outline,reference)};
  atlas.onerror=()=>{failed=true;status()};
  $('#crop-state').onclick=()=>{if(failed)requestImage()};
  function buildStrip(){
    const seq=frames();
    strip.replaceChildren();stack.replaceChildren();
    strip.style.setProperty('--count',k);
    stack.style.setProperty('--cols',k===7?4:k===9?3:5);
    slot.max=k-1;
    seq.forEach(([z,f],i)=>{
      const b=tag('button'), thumb=tag('canvas'), input=tag('canvas');
      b.type='button';b.dataset.mm=z;
      thumb.width=thumb.height=240;input.width=input.height=200;
      thumb.setAttribute('aria-hidden','true');input.setAttribute('aria-hidden','true');
      b.append(thumb,tag('span',z+' mm'));
      b.onclick=()=>select(i);
      b.addEventListener('keydown',e=>{
        const to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:k-1}[e.key];
        if(to!==undefined){e.preventDefault();select(to);strip.children[current].focus()}
      });
      strip.append(b);stack.append(input);
    });
    drawStrip();
  }
  function markers(){
    // Orthographic projection and marker positions share one physical transform.
    const ns='http://www.w3.org/2000/svg';
    const make=(key,attrs)=>{
      const el=document.createElementNS(ns,key);
      for(const [a,val] of Object.entries(attrs))el.setAttribute(a,val);
      return el;
    };
    marks.replaceChildren();
    for(const [i,[z]] of frames().entries()){
      const x=where(z)*360, chosen=i===current;
      const g=make('g',{class:chosen?'active':'',transform:'translate('+x+' 0)'});
      g.append(make('line',{x1:0,y1:30,x2:0,y2:330}),
               make('circle',{cx:0,cy:331,r:chosen?5:3}));
      marks.append(g);
    }
  }
  function select(index){
    current=clamp(index,0,k-1);
    const [z,f]=frames()[current], plane=d.planes[z], box=plane.boxes[reference?0:f];
    const position=t('View '+(current+1)+' of '+k,'第 '+(current+1)+' 张，共 '+k+' 张');
    const desc=position+' · '+z+' mm · '+fov(box);
    slot.value=current;slot.setAttribute('aria-valuetext',desc);
    crop.setAttribute('aria-label',t('Sagittal CT · ','矢状位 CT · ')+desc);
    txt('#view-n',position);
    $('#previous-plane').disabled=current===0;$('#next-plane').disabled=current===k-1;
    txt('#mm-flag',z+' mm');$('#mm-flag').style.left=(100*where(z))+'%';
    txt('#from-left',z+' mm');txt('#fov',fov(box));
    txt('#fraction',percent(fraction([z,reference?0:f])));
    const modelField=fov(plane.boxes[f]);
    const same=modelField===fov(plane.boxes[0]);
    txt('#crop-explain',same?
      t('This view keeps the entire reference field. The model input is square.','这一张保留完整参考视野，入模时缩放为正方形。'):
      reference?t('The blue frame marks the '+modelField+' crop sent to the model.','蓝框表示模型实际使用的 '+modelField+' 视野。'):
      t('ACSS crops this view from '+fov(plane.boxes[0])+' before resizing it to a square.','ACSS 将这张切面从 '+fov(plane.boxes[0])+' 裁小，再缩放成正方形。'));
    for(const [i,b] of Array.from(strip.children).entries()){
      pressed(b,i===current);b.tabIndex=i===current?0:-1;
    }
    markers();draw(crop,[z,f],outline,reference);
    if(dialog.open)compareFrames();
  }
  const picked=ev=>{
    const rect=map.getBoundingClientRect();
    const x=(ev.clientX-rect.left)/rect.width;
    let dist=Infinity,index=0;
    frames().forEach(([z],i)=>{
      const delta=Math.abs(where(z)-x);
      if(delta<dist){dist=delta;index=i}
    });
    if(index!==current)select(index);
  };
  map.addEventListener('pointerdown',ev=>{
    if(!ev.isPrimary||ev.button!==0)return;
    ev.preventDefault();slot.focus({preventScroll:true});map.setPointerCapture(ev.pointerId);picked(ev);
  });
  map.addEventListener('pointermove',ev=>{if(map.hasPointerCapture(ev.pointerId))picked(ev)});
  slot.oninput=()=>select(Number(slot.value));
  $('#previous-plane').onclick=()=>select(current-1);
  $('#next-plane').onclick=()=>select(current+1);
  $('#acss-mask').onclick=()=>{
    outline=!outline;pressed($('#acss-mask'),outline);
    drawStrip();draw(crop,frames()[current],outline,reference);
    if(dialog.open)compareFrames();
  };
  const displays=$$('#framing button');
  displays.forEach(b=>b.onclick=()=>{
    reference=b.dataset.display==='reference';
    displays.forEach(btn=>pressed(btn,b===btn));select(current);
  });
  const dialog=$('#frame-pair'), launch=$('#open-frames');
  function compareFrames(){
    const seq=frames(), [z,f]=seq[current];
    txt('#pair-name',method()+' · '+(current+1)+' / '+k+' · '+z+' mm');
    $('#pair-prev').disabled=current===0;$('#pair-next').disabled=current===k-1;
    for(const key of ['whole','model']){
      const ref=key==='whole', mode=ref?0:f;
      const canvas=$('#'+key+'-field');
      const metric=fov(d.planes[z].boxes[mode]), area=percent(fraction([z,mode]));
      txt('#'+key+'-fov',metric);
      txt('#'+key+'-percent',t('Tumour '+area,'肿瘤占比 '+area));
      canvas.setAttribute('aria-label',(ref?t('Reference','参考框'):t('Model input','入模图'))+' · '+metric+' · '+area);
      draw(canvas,[z,f],outline,ref);
    }
    const before=percent(seq.reduce((sum,[pos])=>sum+fraction([pos,0]),0)/k);
    const after=percent(seq.reduce((sum,view)=>sum+fraction(view),0)/k);
    txt('#pair-info',rule==='ACSS'?
      t('Case 00002 · The blue box shows what ACSS keeps. Across the same '+k+' planes, mean tumour occupancy goes from '+before+' to '+after+'.',
        '病例 00002 · 蓝框表示 ACSS 保留的视野。保持这 '+k+' 个位置不变，肿瘤面积占比均值从 '+before+' 变为 '+after+'。'):
      t('Case 00002 · All '+k+' views keep the full reference field. Resizing changes the aspect ratio but leaves the mean tumour fraction at '+before+'.',
        '病例 00002 · 这 '+k+' 张均保留完整参考视野。缩放改变了宽高比，肿瘤平均面积占比仍为 '+before+'。'));
    $('#pair-study').hidden=method()!=='ACSS7';
    pressed($('#pair-mask'),outline);
  }
  launch.onclick=()=>{compareFrames();site.open(dialog);dialog.scrollTop=0};
  $('#pair-prev').onclick=()=>select(current-1);
  $('#pair-next').onclick=()=>select(current+1);
  $('#pair-mask').onclick=()=>$('#acss-mask').click();
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();select(current+(e.key==='ArrowLeft'?-1:1));
    }
  });
  dialog.addEventListener('close',()=>launch.focus({preventScroll:true}));
  function explain(){
    const seq=frames(), first=seq[0][0], span=seq[k-1][0]-first;
    const occupancy=seq.reduce((a,b)=>a+fraction(b),0)/k;
    txt('#selection-tag',method());
    txt('#input-heading',methodName(rule)+' · '+k+t(' views',' 张图'));
    for(const [i,b] of Array.from(strip.children).entries()){
      const [z,f]=seq[i];
      b.setAttribute('aria-label',t('View '+(i+1),'第 '+(i+1)+' 张')+' · '+z+' mm · '+fov(d.planes[z].boxes[f]));
    }
    txt('#span-result',span+' / '+d.extent+' mm');
    txt('#mean-fraction',percent(occupancy));
    $('.extent-bar i').style.left=percent(first/d.extent);
    $('.extent-bar i').style.width=percent(span/d.extent);
    $('.occupancy-bar i').style.width=percent(occupancy);
    txt('#method-note',{
      ACSS:t('ACSS spans '+percent(span/d.extent)+' of this tumour. It narrows the field in '+seq.filter(s=>s[1]!==0).length+' of the '+k+' views.',
             'ACSS 覆盖了肿瘤横向跨度的 '+percent(span/d.extent)+'，在 '+k+' 张图中有 '+seq.filter(s=>s[1]!==0).length+' 张缩小了视野。'),
      A:t('Ranking by area concentrates the views in the middle, covering '+percent(span/d.extent)+' of the span. All keep the reference field.',
          '按面积排序使切面集中在中间，仅覆盖横向跨度的 '+percent(span/d.extent)+'。所有图像保留参考视野。'),
      Q:t('Even spacing covers '+percent(span/d.extent)+' of the span. The full reference field leaves more room around small sections.',
          '均匀选片覆盖了横向跨度的 '+percent(span/d.extent)+'。小截面周围保留更多组织，仍采用参考视野。')
    }[rule]);
  }

  // Table 1, in the order (KiTS test span %, occupancy %, KiTS and TCGA
  // ensemble AUROC). None of these aggregate values are derived from the demo.
  const table={
    ACSS7:[87.0,27.3,.8463,.8802], A7:[32.7,28.1,.8204,.8787], Q7:[85.7,20.0,.8278,.8787],
    ACSS9:[88.9,28.2,.8370,.8787], A9:[43.5,27.3,.8241,.8772], Q9:[89.2,19.9,.8278,.8595],
    ACSS15:[92.8,27.6,.8389,.8743], A15:[67.2,24.9,.8370,.8817], Q15:[92.8,19.9,.8333,.8669],
    MedVAE:[null,null,.8167,.8136]
  };
  // Paired estimates as printed in the results and Table 3. Use the reported
  // differences, not subtraction of separately rounded AUROCs.
  const pairs={
    A7:   [.0259,-.022,.080, .0015,-.040,.043],
    Q7:   [.0185,-.022,.063, .0015,-.038,.040],
    ACSS9:[.0093,-.013,.037, .0015,-.015,.022],
    A9:   [.0222,-.026,.076, .0030,-.043,.047],
    Q9:   [.0185,-.015,.061, .0207,-.010,.056],
    ACSS15:[.0074,-.009,.030, .0059,-.019,.033],
    A15:  [.0093,-.031,.052,-.0015,-.046,.037],
    Q15:  [.0130,-.028,.061, .0133,-.015,.044],
    MedVAE:[.0296,-.007,.076, .0666,-.003,.149]
  };
  const dropdown=$('#contrast');
  const label=key=>key==='MedVAE'?t('3D MedVAE + radiomics','3D MedVAE + 影像组学'):
    key.startsWith('ACSS')?key:key+' · '+methodName(key[0]);
  const signed=(n,dec=3)=>(n>=0?'+':'−')+Math.abs(n).toFixed(dec);
  function plot(){
    const key=dropdown.value, pair=pairs[key];
    const target=$('#pair-plot');target.replaceChildren();
    ['KiTS23','TCGA'].forEach((name,i)=>{
      const [est,lo,hi]=pair.slice(3*i);
      const row=tag('div'), info=tag('div'), line=tag('div'), interval=tag('i'), dot=tag('b');
      const mean=tag('strong',signed(est,4));
      info.append(mean,tag('span','['+signed(lo)+', '+signed(hi)+']'));
      row.className='pair';line.className='ci-path';info.className='ci-values';
      line.setAttribute('aria-hidden','true');
      // Identical scale (−0.16 to 0.16), including for the 3D reference.
      interval.style.left=percent(.5+lo/.32);interval.style.width=percent((hi-lo)/.32);
      dot.style.left=percent(.5+est/.32);
      line.append(interval,dot);row.append(tag('span',name),line,info);target.append(row);
    });
    const text=key==='MedVAE'?t('3D MedVAE with radiomics scored 0.8167 on KiTS23 and 0.8136 on TCGA.',
                              '三维 MedVAE 加影像组学的 AUROC 在 KiTS23 和 TCGA 上分别为 0.8167 和 0.8136。'):
      t('Reference ACSS7 · 0.8463 on KiTS23 and 0.8802 on TCGA.','基准 ACSS7 · KiTS23 为 0.8463，TCGA 为 0.8802。');
    txt('#contrast-note',text);
  }
  function evidence(){
    const rows=$('#acss-rows');rows.replaceChildren();
    for(const code of ['ACSS','A','Q']){
      const key=code+k, values=table[key], row=tag('tr'), header=tag('th',key);
      header.scope='row';row.dataset.code=key;
      if(code!=='ACSS')header.append(tag('small',methodName(code)));
      row.append(header);
      values.forEach((v,i)=>{
        const cell=tag('td',i<2?v.toFixed(1)+'%':v.toFixed(4));
        if(i<2){
          const bar=tag('span');bar.className='gauge';bar.setAttribute('aria-hidden','true');
          bar.style.setProperty('--value',v+'%');cell.append(bar);
        }
        row.append(cell);
      });
      rows.append(row);
    }
    txt('#trial-text',{
      7:t('On TCGA, ACSS7 correctly ranked one more high–low stage pair on balance than either control, out of 676 pairs.',
          'TCGA 中共有 676 对高、低分期患者。与两种七张对照方法相比，ACSS7 净多排对了 1 对。'),
      9:t('Nine ACSS views matched the external AUROC of both seven-view controls. The seven-view ACSS result was 0.8802.',
          'ACSS9 与两种七张对照方法的外部 AUROC 相同。ACSS7 为 0.8802。'),
      15:t('With fifteen views on TCGA, area ranking scored 0.8817, close to the 0.8802 achieved with seven ACSS views.',
           'TCGA 中按面积选十五张的 AUROC 为 0.8817，接近 ACSS 只选七张的 0.8802。')
    }[k]);
    plot();
  }
  function setBudget(num,comparison){
    const changed=k!==num;
    if(changed){
      const frac=current/(k-1);
      k=num;current=Math.round(frac*(num-1));
      buildStrip();explain();select(current);
    }
    for(const b of $$('[data-budget]'))pressed(b,+b.dataset.budget===k);
    dropdown.value=comparison||(k===7?'A7':'ACSS'+k);
    evidence();
  }
  for(const key of Object.keys(pairs))dropdown.add(new Option(label(key),key));
  dropdown.onchange=()=>{
    const chosen=dropdown.value;
    setBudget(chosen==='MedVAE'?k:Number(chosen.match(/\d+$/)[0]),chosen);
  };
  for(const group of [$('#budgets'),$('#evidence-budget')]){
    for(const n of [7,9,15]){
      const b=tag('button',String(n));
      b.type='button';b.dataset.budget=n;
      b.onclick=()=>{if(k!==n)setBudget(n)};
      group.append(b);
    }
  }
  for(const b of $$('#rules [data-rule]'))b.onclick=()=>{
    if(rule===b.dataset.rule)return;
    rule=b.dataset.rule;
    for(const item of $$('#rules [data-rule]'))pressed(item,item===b);
    buildStrip();explain();select(current);
  };
  for(const b of $$('[data-gate]'))b.onclick=()=>{
    const imageOnly=b.dataset.gate==='image';
    $('#method-gate').dataset.input=b.dataset.gate;
    for(const other of $$('[data-gate]'))pressed(other,b===other);
    txt('#gate-delta',imageOnly?'−0.0167':'+0.0185');
  };
  site.samplingLanguage=()=>{
    status();explain();select(current);
    for(const option of dropdown.options)option.textContent=label(option.value);
    evidence();
  };
  buildStrip();setBudget(7);site.samplingLanguage();requestImage();
  $('[data-gate="both"]').click();
})();
