import * as THREE from 'three';
type Leg={foot:THREE.Bone;lower:THREE.Bone;upper:THREE.Bone;rest:number;original:THREE.Quaternion[];changed:boolean};
const normalize=(name:string)=>name.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^mixamorig/,'');
// A conservative two-joint CCD correction for near-ground ankle penetration.
// Calibrated against the admitted rest rig; no mesh edits or new bones.
// Only applies on grounded locomotion. Restore authored pose before the mixer.
export function createFootContact(root:THREE.Object3D){
 const bones=new Set<THREE.Bone>();root.traverse(o=>{if((o as THREE.Bone).isBone)bones.add(o as THREE.Bone);});
 const legs:Leg[]=[],rootPosition=new THREE.Vector3(),ankle=new THREE.Vector3();root.getWorldPosition(rootPosition);
 for(const side of ['left','right']){
  const short=side==='left'?'l':'r',foot=[...bones].find(b=>[side+'foot','foot'+short,'rbfoot'+short].includes(normalize(b.name)));
  if(!foot)continue;
  const ancestors:THREE.Bone[]=[];let p=foot.parent;for(let i=0;i<6&&p;i++,p=p.parent)if((p as THREE.Bone).isBone)ancestors.push(p as THREE.Bone);
  const lower=ancestors.find(b=>[side+'leg',side+'lowerleg',side+'calf','lowerleg'+short,'calf'+short,'shin'+short,'rbshin'+short].includes(normalize(b.name)));
  const upper=ancestors.find(b=>[side+'upleg',side+'thigh',side+'upperleg','upperleg'+short,'thigh'+short,'upleg'+short,'rbleg'+short].includes(normalize(b.name)));
  if(!lower||!upper||ancestors.indexOf(lower)>=ancestors.indexOf(upper))continue;
  const rest=foot.getWorldPosition(ankle).y-rootPosition.y;if(!Number.isFinite(rest)||rest<-.1||rest>.55)continue;
  legs.push({foot,lower,upper,rest,original:[new THREE.Quaternion(),new THREE.Quaternion(),new THREE.Quaternion()],changed:false});
 }
 const target=new THREE.Vector3(),jointPosition=new THREE.Vector3(),from=new THREE.Vector3(),to=new THREE.Vector3();
 const rotation=new THREE.Quaternion(),parentWorld=new THREE.Quaternion(),world=new THREE.Quaternion(),identity=new THREE.Quaternion(),footWorld=new THREE.Quaternion();
 const restore=()=>{for(const leg of legs){if(!leg.changed)continue;leg.lower.quaternion.copy(leg.original[0]!);leg.upper.quaternion.copy(leg.original[1]!);leg.foot.quaternion.copy(leg.original[2]!);leg.changed=false;}};
 const apply=(grounded:boolean)=>{
  if(!grounded||!legs.length)return {corrected:0,improvement:0};
  root.getWorldPosition(rootPosition);let corrected=0,improvement=0;
  for(const leg of legs){
   if(leg.changed)continue;
   leg.foot.getWorldPosition(ankle);const floor=rootPosition.y+leg.rest-.008,penetration=floor-ankle.y;
   if(!Number.isFinite(penetration)||penetration<=.002||penetration>.10)continue;
   target.copy(ankle);target.y+=Math.min(.055,penetration);
   leg.original[0]!.copy(leg.lower.quaternion);leg.original[1]!.copy(leg.upper.quaternion);leg.original[2]!.copy(leg.foot.quaternion);leg.changed=true;leg.foot.getWorldQuaternion(footWorld);
   for(let pass=0;pass<2;pass++)for(const joint of [leg.lower,leg.upper]){
    joint.getWorldPosition(jointPosition);leg.foot.getWorldPosition(ankle);
    from.copy(ankle).sub(jointPosition);to.copy(target).sub(jointPosition);if(from.lengthSq()<1e-6||to.lengthSq()<1e-6)continue;
    from.normalize();to.normalize();rotation.setFromUnitVectors(from,to);const angle=identity.angleTo(rotation);if(!Number.isFinite(angle)||angle<1e-5)continue;rotation.copy(identity).slerp(new THREE.Quaternion().setFromUnitVectors(from,to),Math.min(1,.075/angle));
    joint.getWorldQuaternion(world);world.premultiply(rotation);joint.parent?.getWorldQuaternion(parentWorld);joint.quaternion.copy(parentWorld).invert().multiply(world).normalize();joint.updateWorldMatrix(true,false);
   }
   leg.foot.parent?.getWorldQuaternion(parentWorld);leg.foot.quaternion.copy(parentWorld).invert().multiply(footWorld).normalize();leg.foot.getWorldPosition(ankle);
   const gained=ankle.y-(floor-penetration),sideways=Math.hypot(ankle.x-target.x,ankle.z-target.z);
   if(!Number.isFinite(gained+sideways)||gained<=.0005||gained>penetration+.012||sideways>.035){leg.lower.quaternion.copy(leg.original[0]!);leg.upper.quaternion.copy(leg.original[1]!);leg.foot.quaternion.copy(leg.original[2]!);leg.changed=false;continue;}
   corrected++;improvement+=gained;
  }return {corrected,improvement};
 };
 return {chains:legs.length,restore,apply};
}
