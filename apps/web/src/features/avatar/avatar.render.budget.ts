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
