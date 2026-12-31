/* Each entry is one study. Preserve its populations, metric precision and
   uncertainty conventions. No patient-level probabilities are computed. */
(() => {
  'use strict';
  const site=window.Exhibition;
  const {$,$$,clamp}=site;
  const f=window.SCAN.features;
  const txt=(en,zh)=>document.documentElement.lang==='en'?en:zh;
  const svc=['Radiomics SVC','影像组学 SVC'];
  const lr=['Radiomics LR','影像组学 LR'];
  const studies={
    renal:{
      id:'2609.26492',venue:'MICAD 2026',table:['Tables 1–2','表 1–2'],
      scope:['The external cohort combined RCC-AID and TCGA cases with AIMI masks. After deduplication and image review, it included 85 clear cell cases and 26 other tumours.','外部队列来自 RCC-AID 和使用 AIMI 标注的 TCGA 病例。去重和影像质控后，纳入 85 例透明细胞肾癌与 26 例其他肾肿瘤。'],
      rows:[
        [['RenalCLIP alone','仅 RenalCLIP'],'0.7063','± 0.0026','0.7549','0.6422–0.8537'],
        [['Concatenation','特征拼接'],'0.7866','± 0.0068','0.8484','0.7721–0.9158'],
        [['RenalCLIP + FiLM','RenalCLIP + FiLM'],'0.8038','± 0.0081','0.8535','0.7781–0.9244',true],
        [svc,'0.7659','0.6296–0.8836','0.8593','0.7611–0.9362']
      ],
      reading:['FiLM scored higher than RenalCLIP alone in both cohorts. Radiomics alone had a slightly higher external AUC than FiLM. The confidence intervals overlap.','在两个队列中，FiLM 的 AUC 均高于单独的 RenalCLIP。外部队列中，单独使用影像组学的 SVC 略高于 FiLM，两者的置信区间重叠。'],
      note:['RenalCLIP values average three runs. ± indicates run-to-run standard deviation (SD). Ranges show 95% confidence intervals (CI). External intervals use patient bootstrapping. SVC is a single support vector classifier.','RenalCLIP 取 3 次训练的均值，± 表示训练间标准差。范围表示 95% 置信区间。外部区间按患者自助重采样计算。SVC 为单次拟合的支持向量分类器。']
    },
    gate:{
      id:'2612.05576',venue:'BVM 2027',table:['Table 1','表 1'],
      scope:['A frozen DINOv3 encoder produced the image features. I compared a learned gate with simply joining these features to radiomics.','冻结 DINOv3 编码器提取图像特征。我比较了学习门控权重和直接拼接影像组学特征两种方法。'],
      rows:[
        [['DINOv3 alone','仅 DINOv3'],'0.685','0.550–0.809','0.761','0.650–0.858'],
        [['DINOv3 + gate','DINOv3 门控融合'],'0.779','0.641–0.897','0.862','0.786–0.927',true],
        [['DINOv3 + concatenation','DINOv3 特征拼接'],'0.775','0.633–0.897','0.865','0.790–0.929'],
        [lr,'0.751','0.590–0.893','0.860','0.781–0.928']
      ],
      reading:['Adding radiomics raised AUC over DINOv3 alone. The gate had a small edge internally, while concatenation scored slightly higher externally.','加入影像组学后，AUC 高于单独的 DINOv3。门控融合在内部测试中略高，直接拼接在外部验证中略高。'],
      note:['Neural estimates average eight training seeds. Ranges give 95% patient-bootstrap CIs. LR is logistic regression.','神经网络取 8 个随机种子的均值。范围为按患者自助重采样的 95% 置信区间，LR 为逻辑回归。']
    },
    ling:{
      id:'2612.05585',venue:'BVM 2027',table:['Table 1','表 1'],
      scope:['These comparisons use the same 36 CT slices across three anatomical planes and the full LingBot-Vision representation (MP36/raw).','以下比较均使用三个解剖平面的 36 张 CT 切片和完整维度的 LingBot-Vision 特征（MP36/raw）。'],
      rows:[
        [['LingBot alone','仅 LingBot'],'0.735','0.584–0.868','0.804','0.704–0.889'],
        [['+ radiomics, concatenated','加入影像组学，拼接'],'0.801','0.667–0.914','0.855','0.783–0.915',true],
        [['+ radiomics, gated','加入影像组学，门控'],'0.756','0.625–0.871','0.861','0.793–0.918'],
        [lr,'0.751','0.590–0.893','0.860','0.781–0.928']
      ],
      reading:['Both fusion methods scored higher than the image-only model. Their ordering changed between internal testing and external validation.','两种融合方法的 AUC 都高于单独的图像模型，在内外部队列中的排序有所不同。'],
      note:['Neural estimates average eight training seeds. Ranges give 95% patient-bootstrap CIs. LR is logistic regression.','神经网络取 8 个随机种子的均值。范围为按患者自助重采样的 95% 置信区间，LR 为逻辑回归。']
    },
    dino:{
      id:'2611.09599',venue:'arXiv 2026',table:['Preprint, Table 1','预印本，表 1'],
      scope:['Does the 10 mm rim matter? Here the same DINOv3 features are pooled from the tumour alone or from the tumour and its surroundings. Both use position-aware slice aggregation, PCA and gated radiomics fusion.','瘤周 10 mm 有用吗？使用同一份 DINOv3 特征，分别从肿瘤内部或肿瘤与瘤周两个区域取样。两种方法都使用位置感知切片聚合、主成分分析和影像组学门控融合。'],
      rows:[
        [['Tumour only + radiomics','肿瘤 + 影像组学'],'0.7928','± 0.0205','0.8860','± 0.0122'],
        [['Tumour and rim + radiomics','双区域 + 影像组学'],'0.8078','± 0.0154','0.9094','± 0.0015',true],
        [['Whole field + radiomics','全视野 + 影像组学'],'0.7363','± 0.0163','0.8603','± 0.0248'],
        [lr,'0.7513','± 0.0000','0.8597','± 0.0000']
      ],
      reading:['Adding a separate readout of the surrounding tissue raised mean AUC by 0.0150 internally and 0.0234 externally compared with the matched tumour-only model.','与仅从肿瘤内部取样的匹配模型相比，单独提取瘤周信息后，平均 AUC 在内部提高 0.0150，在外部提高 0.0234。'],
      note:['Mean ± sample SD across three seeds. This spread describes training variability. The study does not report patient confidence intervals in this table. The deterministic LR baseline has zero run-to-run SD.','数值为 3 个随机种子的均值 ± 样本标准差，反映训练波动。该表未报告患者层面的置信区间。逻辑回归基线为确定性拟合，训练间标准差为零。']
    },
    msr:{
      id:'2611.09583',venue:'arXiv 2026',table:['Preprint, Table 2','预印本，表 2'],
      scope:['MSR-ABC combines global and local features from MedVAE, MedSigLIP and radiomics. Here I remove each source in turn.','MSR-ABC 融合 MedVAE、MedSigLIP 和影像组学的全局与局部信息。以下分别去掉其中一种特征来源。'],
      rows:[
        [['Full MSR-ABC','完整 MSR-ABC'],'0.8064','0.658–0.927','0.8790','0.809–0.938',true],
        [['Without MedVAE','去掉 MedVAE'],'0.7897','0.645–0.911','0.8374','0.756–0.909'],
        [['Without MedSigLIP','去掉 MedSigLIP'],'0.7937','0.646–0.915','0.8564','0.781–0.921'],
        [['Without radiomics','去掉影像组学'],'0.7288','0.568–0.872','0.8142','0.729–0.890']
      ],
      reading:['Removing radiomics led to the largest drop in mean AUC. This change also removes an auxiliary training signal, so the difference reflects both changes.','去掉影像组学时，平均 AUC 下降最多。这个改动也移除了辅助监督信号，差异反映了两项变化的共同作用。'],
      note:['Mean over three training seeds. Ranges give 95% patient-bootstrap CIs for each model’s AUC.','结果取 3 个随机种子的均值。范围为各模型 AUC 按患者自助重采样的 95% 置信区间。']
    }
  };
  const study=$('#study');
  function showStudy(key){
    const sheet=studies[key]||studies.renal;
    study.value=studies[key]?key:'renal';
    const link=$('#evidence-link');
    link.href='https://arxiv.org/abs/'+sheet.id;
    link.querySelector('span').textContent=sheet.venue+' · '+txt(...sheet.table);
    $('#study-scope').textContent=txt(...sheet.scope);
    $('#study-readout').textContent=txt(...sheet.reading);
    $('#study-note').textContent=txt(...sheet.note);
    const anchor=(x)=>100*clamp((x-.4)/.6,0,1)+'%';
    const score=(n,uncertainty)=>{
      let low,high;
      const isSD=uncertainty.startsWith('±');
      if(isSD){
        const err=Number(uncertainty.slice(1));
        low=Number(n)-err;high=Number(n)+err;
      }else [low,high]=uncertainty.split('–').map(Number);
      const item=document.createElement('td');
      item.innerHTML='<strong>'+n+'</strong><span class="interval"><span class="sr">'+(isSD?txt('Standard deviation ','标准差 '):txt('95% confidence interval ','95% 置信区间 '))+'</span>'+uncertainty+'</span><div aria-hidden="true" class="plot"><i></i><b></b></div>';
      const track=item.lastElementChild.style;
      track.setProperty('--pos',anchor(Number(n)));track.setProperty('--lo',anchor(low));track.setProperty('--hi',anchor(high));
      return item;
    };
    $('#evidence-rows').replaceChildren(...sheet.rows.map(([name,a,b,c,d,main])=>{
      const r=document.createElement('tr');
      const th=document.createElement('th');th.scope='row';th.textContent=txt(...name);
      if(main)r.className='highlight';
      r.append(th,score(a,b),score(c,d));return r;
    }));
  }
  study.onchange=()=>showStudy(study.value);site.showStudy=showStudy;
  const stepButtons=$$('.steps button');
  function feature(key){
    const group=stepButtons.find(b=>b.dataset.feature===key).closest('.steps');
    stepButtons.filter(b=>group.contains(b)).forEach(b=>{
      const active=key===b.dataset.feature;
      b.setAttribute('aria-pressed',String(active));$('#method-'+b.dataset.feature).hidden=!active;
    });
  }
  stepButtons.forEach(b=>b.onclick=()=>feature(b.dataset.feature));
  const matrix=$('#matrix');
  const grid=f.glcm.flat(),mx=Math.max(...grid);
  let picked=grid.indexOf(mx);
  const bin=i=>i*25-150;
  const freq=i=>{const p=grid[i]*100;return !p?'0%':p<.001?'<0.001%':p.toFixed(p>=1?2:3)+'%'};
  const cells=grid.map((v,i)=>{
    const cell=document.createElement('button');
    cell.type='button';cell.tabIndex=-1;
    const gain=v>0?Math.pow(v/mx,.32):0;
    cell.style.setProperty('--heat',gain.toFixed(5));
    cell.onclick=()=>inspectCell(i);
    cell.onpointerenter=e=>{if(e.pointerType==='mouse'&&!matrix.contains(document.activeElement))inspectCell(i)};
    cell.onkeydown=e=>{
      let j=i;
      switch(e.key){
        case 'ArrowLeft':j=i%15?i-1:i;break;
        case 'ArrowRight':j=i%15<14?i+1:i;break;
        case 'ArrowUp':j=i>14?i-15:i;break;
        case 'ArrowDown':j=i<210?i+15:i;break;
        case 'Home':j=0;break;case 'End':j=224;break;default:return;
      }
      e.preventDefault();inspectCell(j);cells[j].focus({preventScroll:true});
    };
    return cell;
  });
  matrix.replaceChildren(...cells);
  function inspectCell(i){
    const prev=cells[picked],c=cells[i];
    prev.tabIndex=-1;prev.classList.remove('picked');prev.removeAttribute('aria-pressed');
    picked=i;c.classList.add('picked');c.tabIndex=0;c.setAttribute('aria-pressed','true');
    const x=bin(i%15),y=bin(Math.floor(i/15));
    const format=v=>v===200?'200':v+'–'+(v+24);
    $('#pair-summary').textContent=format(x)+' × '+format(y)+' HU  ·  '+freq(i);
  }
  const input=$('#channel'),v=f.encoding,vmax=Math.max(...v);
  const lines=v.map((val,i)=>'<path d="M'+(2*i+1)+' 218v-'+(1+val/vmax*207).toFixed(2)+'"/>').join('');
  $('#vector').innerHTML='<g stroke="#78c5ff" stroke-width="1.25">'+lines+'</g><g stroke="#ffe0bf" stroke-width="1.4" id="pointer"><path d="M0 0v218"/><circle fill="#ffc795" r="4"/></g>';
  input.value=v.indexOf(vmax)+1;
  function channel(){
    const i=+input.value-1;
    const pos=$('#pointer');
    pos.setAttribute('transform','translate('+(i*2+1)+' 0)');
    pos.lastElementChild.setAttribute('cy',217-v[i]/vmax*207);
    const display=txt('Channel '+(i+1),'第 '+(i+1)+' 通道')+'  ·  '+v[i].toFixed(5);
    input.setAttribute('aria-valuetext',display);$('#feature-value').textContent=display;
  }
  input.oninput=channel;
  const chart=$('#vector');
  function chooseFeature(e){
    const r=chart.getBoundingClientRect();
    input.value=1+clamp(Math.floor((e.clientX-r.left)*256/r.width),0,255);channel();
  }
  chart.onpointerdown=e=>{chart.setPointerCapture(e.pointerId);chooseFeature(e)};
  chart.onpointermove=e=>{if(chart.hasPointerCapture(e.pointerId)||e.pointerType==='mouse')chooseFeature(e)};
  const routeButtons=$$('.path-select button');
  function path(mode){
    $('.paths').dataset.path=mode;
    routeButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.path===mode)));
    const auc={all:'0.8038 ± 0.0081',direct:'0.8016 ± 0.0210',modulate:'0.7959 ± 0.0038'}[mode];
    $('#ablation').textContent=txt('Test AUC','测试 AUC')+'  '+auc;
    $('#ablation').title=txt('Mean ± SD across three runs, n = 60','3 次训练的均值 ± 标准差，60 人');
  }
  routeButtons.forEach(b=>b.onclick=()=>path(b.dataset.path));
  site.researchLanguage=()=>{
    cells.forEach((cell,i)=>{
      const x=bin(i%15),y=bin(Math.floor(i/15));
      cell.setAttribute('aria-label',txt('Voxel and neighbour bin starts ','体素和相邻体素分箱起点 ')+x+', '+y+' HU, '+freq(i));
    });
    inspectCell(picked);channel();path($('.paths').dataset.path);showStudy(study.value);
  };
  feature('gate');feature('clip');study.value='renal';site.researchLanguage();
})();
