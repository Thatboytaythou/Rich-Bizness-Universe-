import type {Bounds} from './world.catalog';
// The original city shells and admitted showcase model use the same parked envelope.
export function parkedVehicleBounds(x:number,z:number,yaw:number,width=1.92,length=3.8):Bounds{
 const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw)),hx=(c*width+s*length)/2,hz=(s*width+c*length)/2;
 return {minX:x-hx,maxX:x+hx,minZ:z-hz,maxZ:z+hz};
}
// Change existing lens materials only, avoiding additional dynamic point lights.
export function vehicleLampLevels(daylight:number){
 const d=Number.isFinite(daylight)?Math.max(0,Math.min(1,daylight)):1;
 const night=Math.max(0,Math.min(1,(.55-d)/.37));
 return {head:.34+.66*night,tail:.44+.56*night};
}
