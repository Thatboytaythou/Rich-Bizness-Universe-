// Resolution limits are in actual canvas pixels, not CSS pixels. Start safe.
export type PhoneQuality='auto'|'detail';
export function phoneRenderLimit(quality:PhoneQuality,frameMs:number,samples:number,current:number){
 const maximum=quality==='detail'?1080:800;
 if(!Number.isFinite(frameMs)||samples<90)return Math.min(640,maximum,current);
 if(frameMs>51)return Math.max(480,Math.min(maximum,current-80));
 if(frameMs<35)return Math.min(maximum,current+48);
 return Math.min(maximum,current);
}
export const PHONE_TRIANGLE_BUDGET={auto:60000,detail:75000} as const;
export function phoneTriangleBudget(quality:PhoneQuality){return PHONE_TRIANGLE_BUDGET[quality];}
// Prefer the existing medium mesh for both modes. A budget-rejected fit retries
// the lower-density mesh; never request the unbounded desktop high mesh on phones.
export function mobileDetail(_quality:PhoneQuality,fallback=false):'low'|'medium'{return fallback?'low':'medium';}
export function admitsPhoneMesh(quality:PhoneQuality,triangles:number){return Number.isFinite(triangles)&&triangles>=0&&triangles<=phoneTriangleBudget(quality);}
export function smoothPlayback(previous:number,target:number,dt:number){
 return previous+(target-previous)*(1-Math.exp(-Math.max(0,Math.min(.075,dt))*10));
}

export type AvatarGeometryFocus='balanced'|'portrait'|'motion';

// Lower pixel work before lowering cadence. Use a wider recovery threshold
// so a device near the limit does not bounce between 30 and 20 fps.
export function createMobileWorldPacer(initialEdge:number,maxEdge:number){
 let edge=initialEdge,interval=32,pressure=0,headroom=0,lastChange=-Infinity;
 return {
  update(now:number,workMs:number,frameMs:number){
   if(!Number.isFinite(workMs)||!Number.isFinite(frameMs)||frameMs<=0)return {edge,interval};
   const overloaded=workMs>23||(interval===32&&frameMs>43);
   const comfortable=workMs<15&&frameMs<(interval===32?38:55);
   pressure=overloaded?pressure+1:0;headroom=comfortable?headroom+1:0;
   if(pressure>=8&&now-lastChange>=450){
    if(edge>480)edge=Math.max(480,edge-80);
    else interval=48;
    pressure=0;headroom=0;lastChange=now;
   }else if(headroom>=90&&now-lastChange>=2500){
    if(interval===48)interval=32;
    else edge=Math.min(maxEdge,edge+48);
    pressure=0;headroom=0;lastChange=now;
   }
   return {edge,interval};
  },
  resetSamples(){pressure=0;headroom=0;}
 };
}
