import type {Bounds} from './world.catalog';
// Sweep the expanded obstacle on each axis rather than only checking the endpoint.
// Preserve the existing axis-slide behavior, but prevent crossing thin walls.
export function sweepWorld(x:number,z:number,dx:number,dz:number,b:Bounds,obstacles:readonly Bounds[],radius=.28):[number,number]{
 if(!Number.isFinite(x+z))return [b.minX,b.minZ];
 if(!Number.isFinite(dx+dz))return [x,z];
 const r=Number.isFinite(radius)?Math.max(.05,Math.min(.7,radius)):.28;
 const clamp=(v:number,a:number,c:number)=>Math.max(a,Math.min(c,v));
 const sweep=(start:number,target:number,cross:number,axis:'x'|'z')=>{
  let end=target;const sign=Math.sign(target-start);if(!sign)return start;
  for(const o of obstacles){
   const lo=(axis==='x'?o.minX:o.minZ)-r,hi=(axis==='x'?o.maxX:o.maxZ)+r,cLo=(axis==='x'?o.minZ:o.minX)-r,cHi=(axis==='x'?o.maxZ:o.maxX)+r;
   if(!Number.isFinite(lo+hi+cLo+cHi)||cross<=cLo||cross>=cHi)continue;
   if(start>lo&&start<hi){
    // Allow escape from a legacy spawn inside a collider, not deeper penetration.
    const nearest=start-lo<=hi-start?-1:1;if(sign!==nearest)end=start;continue;
   }
   if(sign>0&&start<=lo&&end>lo)end=lo;
   if(sign<0&&start>=hi&&end<hi)end=hi;
  }return end;
 };
 const nx=sweep(x,clamp(x+dx,b.minX,b.maxX),z,'x');
 return [nx,sweep(z,clamp(z+dz,b.minZ,b.maxZ),nx,'z')];
}
