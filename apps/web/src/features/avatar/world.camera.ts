// Clip the orbit ray against expanded solid obstacles to keep the follow camera on the avatar's side.
export function cameraClearance(x:number,z:number,tx:number,tz:number,obstacles:{minX:number;maxX:number;minZ:number;maxZ:number}[]):number{
 const dx=tx-x,dz=tz-z;let fraction=1;
 for(const b of obstacles){let lo=0,hi=1;
  if(x>=b.minX-.12&&x<=b.maxX+.12&&z>=b.minZ-.12&&z<=b.maxZ+.12)continue;
  for(const [start,delta,min,max] of ([[x,dx,b.minX-.12,b.maxX+.12],[z,dz,b.minZ-.12,b.maxZ+.12]] as const)){
   if(Math.abs(delta)<1e-6){if(start<min||start>max){lo=2;break;}continue;}
   const a=(min-start)/delta,c=(max-start)/delta;lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));
  }
  if(lo<=hi&&lo>=0&&lo<=1)fraction=Math.min(fraction,Math.max(.08,lo-.06));
 }
 return fraction;
}

export function smoothWorldHeading(current:number,target:number,dt:number,reduced=false){
 if(!Number.isFinite(current)||!Number.isFinite(target))return 0;
 const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 if(reduced||Math.abs(delta)<.001)return target;
 return current+delta*(-Math.expm1(-9*Math.max(0,Math.min(.075,Number.isFinite(dt)?dt:0))));
}
// Recheck actual interpolated viewpoint, not just the requested endpoint.
export function clearWorldView(x:number,z:number,cx:number,cz:number,obstacles:{minX:number;maxX:number;minZ:number;maxZ:number}[]):[number,number]{
 if(!Number.isFinite(x+z+cx+cz))return [x,z];
 const f=cameraClearance(x,z,cx,cz,obstacles);return [x+(cx-x)*f,z+(cz-z)*f];
}
