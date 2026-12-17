// Shared render budget policy: bounded quality, hysteresis and sustained measurement.
export function nextRenderScale(current:number,averageMs:number,samples:number,mobile:boolean){
 const safe=Number.isFinite(current)?Math.min(1,Math.max(.65,current)):1;
 if(!Number.isFinite(averageMs)||averageMs<=0||!Number.isFinite(samples)||samples<30)return safe;
 const next=averageMs>(mobile?46:32)?safe-.10:averageMs<(mobile?35:21)?safe+.06:safe;
 return Math.round(Math.min(1,Math.max(.65,next))*100)/100;
}
// Bound actual drawing-buffer area as well as the longest edge. This avoids
// accidentally allocating a square desktop buffer at the full landscape limit.
export function studioRenderExtent(cssWidth:number,cssHeight:number,deviceScale:number,limit:number,qualityScale:number,pixelBudget:number){
 if(![cssWidth,cssHeight,deviceScale,limit,qualityScale,pixelBudget].every(Number.isFinite)||Math.min(cssWidth,cssHeight,deviceScale,limit,qualityScale,pixelBudget)<=0)return null;
 const scale=Math.min(deviceScale,limit/Math.max(cssWidth,cssHeight),Math.sqrt(pixelBudget/(cssWidth*cssHeight)))*Math.min(1,qualityScale);
 return {width:Math.max(1,Math.floor(cssWidth*scale)),height:Math.max(1,Math.floor(cssHeight*scale)),scale};
}

// Prefer a steady walk and turn before spending pixels. Ignore background gaps
// and brief stalls; lower buffer work before asking the animation to step slower.
export function createStudioPhonePacer(initial:number,deviceMax:number,constrained:boolean){
 const floor=Math.min(480,deviceMax);
 let interval=32,edge=Math.max(floor,Math.min(initial,deviceMax)),maximum=deviceMax;
 let pressure=0,headroom=0,last=-Infinity;
 const state=()=>({edge,interval});
 const reset=()=>{pressure=0;headroom=0;};
 return {
  state,
  reset,
  configure(detail:boolean,portrait:boolean){
   maximum=Math.min(deviceMax,constrained?640:detail?1080:portrait?896:800);
   edge=Math.min(edge,maximum);
   return state();
  },
  record(now:number,cpu:number,frame:number){
   if(!Number.isFinite(now+cpu+frame)||cpu<0||frame<=0||frame>120){reset();return state();}
   const overloaded=cpu>(interval===32?23:36)||frame>(interval===32?43:59);
   const comfortable=cpu<(interval===32?13:20)&&frame<(interval===32?39:57);
   pressure=overloaded?pressure+1:0;headroom=comfortable?headroom+1:0;
   if(pressure>=8&&now-last>=460){
    if(edge>floor)edge=Math.max(floor,edge-64);
    else interval=48;
    reset();last=now;
   }else if(headroom>=75&&now-last>=2600){
    if(interval===48)interval=32;
    else edge=Math.min(maximum,edge+40);
    reset();last=now;
   }
   return state();
  }
 };
}
