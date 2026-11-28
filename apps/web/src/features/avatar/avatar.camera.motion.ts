import * as THREE from 'three';
export type StudioFrame={angle:number;distance:number;targetY:number;elevation:number;fov:number;zoom:number};
export const angleDelta=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
// Frame-rate independent camera motion. Move through a polar arc instead of
// lerping across the character. Keep the lens and target synchronized.
export function createStudioCameraMotion(camera:THREE.PerspectiveCamera){
 let current:StudioFrame|undefined,goal:StudioFrame|undefined,moving=false;
 const valid=(f:StudioFrame)=>Object.values(f).every(Number.isFinite)&&f.distance>.08&&f.fov>=10&&f.fov<=90&&f.zoom>.1;
 const apply=()=>{if(!current)return;const f=current;camera.position.set(Math.sin(f.angle)*f.distance,f.targetY+f.elevation,Math.cos(f.angle)*f.distance);camera.fov=f.fov;camera.zoom=f.zoom;camera.updateProjectionMatrix();camera.lookAt(0,f.targetY,0);camera.updateMatrixWorld(true);};
 const set=(frame:StudioFrame,snap=false)=>{if(!valid(frame))return false;goal={...frame};if(!current||snap){current={...goal};moving=false;apply();}else moving=true;return true;};
 const tick=(dt:number,snap=false)=>{
  if(!current||!goal||!moving)return false;
  if(snap){current={...goal};moving=false;apply();return false;}
  const step=Number.isFinite(dt)?Math.max(0,Math.min(.075,dt)):0,k=-Math.expm1(-13*step);
  current.angle+=angleDelta(current.angle,goal.angle)*k;
  for(const key of ['distance','targetY','elevation','fov','zoom'] as const)current[key]+=(goal[key]-current[key])*k;
  if(Math.abs(angleDelta(current.angle,goal.angle))<.001&&Math.abs(current.distance-goal.distance)<.002&&Math.abs(current.targetY-goal.targetY)<.001&&Math.abs(current.elevation-goal.elevation)<.001&&Math.abs(current.fov-goal.fov)<.025&&Math.abs(current.zoom-goal.zoom)<.001){current={...goal};moving=false;}
  apply();return moving;
 };
 return {set,tick,get active(){return moving;}};
}
