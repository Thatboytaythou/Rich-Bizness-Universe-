import * as THREE from 'three';

type CuffJointPair={ankle:THREE.Vector3;knee:THREE.Vector3};
const ease=(n:number)=>{const t=THREE.MathUtils.clamp(n,0,1);return t*t*(3-2*t);};

// The pinned classic formal trousers and Shoes 01 cross near the calf during
// walk. Open the trouser shell by a few millimetres near that seam, in mesh
// space, leaving the actual hem, knee, pose and footwear geometry intact.
export function clearFormalCuff(geometry:THREE.BufferGeometry,vertices:readonly number[],legs:readonly CuffJointPair[]){
 const positions=geometry.getAttribute('position');
 if(!(positions instanceof THREE.BufferAttribute)||positions.itemSize!==3||positions.normalized||!vertices.length||
    legs.length!==2||(geometry.morphAttributes.position?.length&&!geometry.morphTargetsRelative))return 0;
 if(vertices.some(i=>!Number.isInteger(i)||i<0||i>=positions.count))return 0;
 const spans=legs.map(({ankle,knee})=>{
  const length=knee.y-ankle.y;
  return {ankle,knee,length};
 });
 if(spans.some(({ankle,knee,length})=>!Number.isFinite(ankle.x+ankle.y+ankle.z+knee.x+knee.y+knee.z)||length<.24||length>.68))return 0;
 let moved=0;
 for(const i of vertices){
  const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
  if(!Number.isFinite(x+y+z))continue;
  let best:{x:number;z:number;amount:number;distance:number}|undefined;
  for(const {ankle,knee,length} of spans){
   const t=(y-ankle.y)/length;
   if(t<=.055||t>=.54)continue;
   const dx=x-THREE.MathUtils.lerp(ankle.x,knee.x,t),dz=z-THREE.MathUtils.lerp(ankle.z,knee.z,t);
   const r=Math.hypot(dx,dz);
   if(r<.008||r>.14||best&&r>=best.distance)continue;
   const taper=ease((t-.055)/.11)*ease((.54-t)/.19);
   best={x:dx/r,z:dz/r,amount:taper*Math.min(.006,length*.012),distance:r};
  }
  if(best&&best.amount>1e-6){positions.setXYZ(i,x+best.x*best.amount,y,z+best.z*best.amount);moved++;}
 }
 if(moved){positions.needsUpdate=true;geometry.computeBoundingBox();geometry.computeBoundingSphere();}
 return moved;
}

export function formalCuffJoints(mesh:THREE.Mesh,bones:ReadonlySet<THREE.Bone>){
 const names=new Map(Array.from(bones,bone=>[bone.name,bone]));
 const legs:CuffJointPair[]=[];
 for(const side of ['Left','Right']){
  const ankle=names.get(side+'Foot'),knee=names.get(side+'Leg');
  if(!ankle||!knee||ankle.parent!==knee)return [];
  legs.push({ankle:mesh.worldToLocal(ankle.getWorldPosition(new THREE.Vector3())),knee:mesh.worldToLocal(knee.getWorldPosition(new THREE.Vector3()))});
 }
 return legs;
}
