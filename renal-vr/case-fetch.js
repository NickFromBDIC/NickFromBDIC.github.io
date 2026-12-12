// Static case assets only. Retry idempotent reads, respect server cooldowns and switch-case aborts.
globalThis.readCaseAsset=async function(url,signal){
 for(let attempt=0;;attempt++){
  let wait=0;
  try{
   const r=await fetch(url,{signal});
   if(r.ok)return await r.blob();
   if(![408,429,500,502,503,504].includes(r.status)||attempt>=2)throw Error('HTTP '+r.status);
   const after=r.headers.get('Retry-After');
   if(after)wait=/^\d+$/.test(after)?Number(after)*1000:Date.parse(after)-Date.now();
   if(wait>15000)throw Error('HTTP '+r.status);
   await r.body?.cancel().catch(()=>{});
  }catch(e){
   if(signal?.aborted||attempt>=2||!(e instanceof TypeError||e.name==='NetworkError'))throw e;
  }
  const ms=Math.max(wait||0,600*2**attempt)+Math.random()*800;
  await new Promise((ok,fail)=>{
   const cancel=()=>{clearTimeout(timer);fail(signal.reason||new DOMException('Aborted','AbortError'))};
   const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);ok()},ms);
   if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
  });
 }
};
