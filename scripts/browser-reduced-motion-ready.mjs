import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';

// WebKit may suspend the in-page timers used by waitForFunction when several
// tabs are loaded together. Read the identical DOM condition from the Node
// runner instead. Bound it to the same original deadline; no retry on error,
// no extra grace period and no acceptance of a different state.
export async function waitForReducedMotionReady(page,timeout=5000,poll=100){
 const deadline=performance.now()+timeout;
 const timedOut=()=>new Error('Reduced-motion readiness: Timeout '+timeout+'ms exceeded');
 while(performance.now()<deadline){
  const remaining=deadline-performance.now();let timer;
  try{
   const ready=await Promise.race([
    page.evaluate(()=>document.body.dataset.rbTransitionState==='skipped'),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(timedOut()),Math.max(0,remaining));})
   ]);
   if(ready===true)return;
  }finally{clearTimeout(timer);}
  const rest=deadline-performance.now();if(rest<=0)break;
  await delay(Math.min(poll,rest));
 }
 throw timedOut();
}
