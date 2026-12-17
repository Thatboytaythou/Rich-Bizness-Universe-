import * as THREE from 'three';

type QuatTrack=THREE.QuaternionKeyframeTrack&{createInterpolant:(out:Float32Array)=>THREE.Interpolant};
const trackJoint=(track:THREE.KeyframeTrack)=>{
 try{const p=THREE.PropertyBinding.parseTrackName(track.name);return p.objectName==='bones'?p.objectIndex:p.nodeName;}catch{return undefined;}
};
const forward=new THREE.Vector3(0,0,1), lateral=new THREE.Vector3(1,0,0), vertical=new THREE.Vector3(0,1,0);
const indexOf=(i:number,count:number)=>(i%count+count)%count;
const angleCap=.29;

// Studio-only direction for the existing Ara game rig. Bake rotations onto the
// captured tracks once per fit; keep all position, lower-body and face keys intact.
export function directStudioGait(source:THREE.AnimationClip,bones:Iterable<THREE.Bone>,motion:string){
 const idle=motion==='idle',run=motion==='run';
 if((!idle&&!['walk','run','catwalk','relaxed walk'].includes(motion))||!Number.isFinite(source.duration)||source.duration<=0)return source;
 const byName=new Map<string,THREE.Bone>(),trackByBone=new Map<string,QuatTrack>();
 for(const bone of bones){byName.set(bone.name,bone);byName.set(bone.uuid,bone);}
 for(const track of source.tracks){
  if(!(track instanceof THREE.QuaternionKeyframeTrack)||!track.times.length)continue;
  const id=trackJoint(track),bone=id?byName.get(id):undefined;if(bone)trackByBone.set(bone.name,track as QuatTrack);
 }
 const count=Math.max(24,Math.min(108,Math.ceil(source.duration*30)));
 const qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),offset=new THREE.Quaternion();
 const wpos=(n:THREE.Object3D)=>n.getWorldPosition(new THREE.Vector3());
 const worldAxis=(b:THREE.Bone,v:THREE.Vector3)=>v.clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
 const stride=new Float32Array(count);
 if(!idle){
  const estimate=(side:string)=>{
   const leg=byName.get(side+'UpLeg'),knee=byName.get(side+'Leg'),track=trackByBone.get(side+'UpLeg');
   if(!leg?.parent||!knee||knee.parent!==leg||!track)return null;
   const sampler=track.createInterpolant(new Float32Array(4)),direction=knee.position.clone().normalize();
   const parent=leg.parent.getWorldQuaternion(new THREE.Quaternion());
   return (t:number)=>direction.clone().applyQuaternion(qa.fromArray(sampler.evaluate(t)).normalize()).applyQuaternion(parent).z;
  };
  const left=estimate('Left'),right=estimate('Right');if(!left||!right)return source;
  let mean=0;
  for(let i=0;i<count;i++){const t=i/count*source.duration;stride[i]=left(t)-right(t);mean+=stride[i]!/count;}
  let peak=0;for(let i=0;i<count;i++){stride[i]=stride[i]!-mean;peak=Math.max(peak,Math.abs(stride[i]!));}
  if(!Number.isFinite(peak)||peak<.035)return source;
  const raw=stride.slice();
  for(let i=0;i<count;i++)stride[i]=THREE.MathUtils.clamp((raw[i]!+raw[indexOf(i-1,count)]!)*.5/peak,-1,1);
 }
 const weights=(i:number)=>({cycle:stride[indexOf(i,count)]!,lag:stride[indexOf(i-2,count)]!,sway:stride[indexOf(i-4,count)]!,rest:Math.sin(i/count*2*Math.PI)});
 // Idle follows an asymmetric breath and a delayed upper-body shift. Root,
 // hips, lower limbs and source timings are untouched so planted feet stay put.
 const idlePhase=(i:number)=>i/count*2*Math.PI;
 const idleBreath=(i:number)=>(Math.cos(idlePhase(i)-.8)-.25*Math.cos(idlePhase(i)*2-1.6))/1.25;
 const idleShift=(i:number)=>.76*Math.sin(idlePhase(i)-.35)+.24*Math.sin(idlePhase(i)*2+.2);
 type AngularLayer={axis:THREE.Vector3;amount:(i:number)=>number};
 const layers=new Map<string,AngularLayer[]>();
 const add=(name:string,axis:THREE.Vector3,amount:(i:number)=>number)=>{
  if(axis.lengthSq()<.8||!trackByBone.has(name))return;
  const group=layers.get(name)??[];group.push({axis,amount});layers.set(name,group);
 };
 if(idle){
  const spine=byName.get('Spine2'),head=byName.get('Head');
  if(spine){
   add(spine.name,worldAxis(spine,lateral),i=>idleBreath(i)*.035);
   add(spine.name,worldAxis(spine,forward),i=>idleShift(i)*.062);
   add(spine.name,worldAxis(spine,vertical),i=>idleShift(i)*.033);
  }
  if(head){
   add(head.name,worldAxis(head,forward),i=>-idleShift(i)*.041);
   add(head.name,worldAxis(head,lateral),i=>-idleBreath(i)*.022);
  }
 }else{
  const spine=byName.get('Spine2');
  if(spine){
   add(spine.name,worldAxis(spine,vertical),i=>weights(i).cycle*(run?.082:.119));
   add(spine.name,worldAxis(spine,forward),i=>weights(i).sway*.046);
   add(spine.name,worldAxis(spine,lateral),i=>-.028+(weights(i).cycle**2-.5)*.048);
  }
  const head=byName.get('Head');if(head){
   add(head.name,worldAxis(head,vertical),i=>-weights(i).cycle*.049);
   add(head.name,worldAxis(head,forward),i=>-weights(i).sway*.036);
  }
 }
 for(const [side,sign] of [['Left',1],['Right',-1]] as const){
  const hand=byName.get(side+'Hand'),index=byName.get(side+'HandIndex1'),pinky=byName.get(side+'HandPinky1'),middle=byName.get(side+'HandMiddle1');
  const arm=byName.get(side+'Arm'),fore=byName.get(side+'ForeArm'),clavicle=byName.get(side+'Shoulder');
  if(!hand||!index||!pinky||!middle||![index,pinky,middle].every(b=>b.parent===hand))continue;
  const length=wpos(middle).sub(wpos(hand)).normalize(),across=wpos(index).sub(wpos(pinky)).normalize();
  const palm=length.clone().cross(across).normalize();
  if(Math.abs(palm.x)<.15)continue;
  if(palm.x*sign>0)palm.negate(); // Mirrored, inward-facing palms in the published bind rig.
  if(!idle){
   if(clavicle)add(clavicle.name,worldAxis(clavicle,vertical),i=>sign*weights(i).cycle*.046);
   if(arm)add(arm.name,worldAxis(arm,lateral),i=>sign*weights(i).cycle*(run?.075:.11));
   if(fore){
    const forwardHinge=wpos(hand).sub(wpos(fore)).normalize().cross(forward).normalize();
    add(fore.name,worldAxis(fore,forwardHinge),i=>.040+Math.max(0,-sign*weights(i).lag)*(run?.082:.12));
   }
  }
  if(idle){
   if(clavicle)add(clavicle.name,worldAxis(clavicle,forward),i=>sign*.028*idleBreath(i));
   if(fore){
    const hinge=wpos(hand).sub(wpos(fore)).normalize().cross(forward).normalize();
    add(fore.name,worldAxis(fore,hinge),i=>.026+sign*.022*idleShift(i));
   }
   add(hand.name,worldAxis(hand,length),i=>sign*.038*idleShift(i));
  }
  const wristBend=length.clone().cross(palm).normalize();
  add(hand.name,worldAxis(hand,wristBend),i=>idle?.024+weights(i).rest*.012:.016-sign*weights(i).lag*.085);
  if(!idle)add(hand.name,worldAxis(hand,length),i=>sign*weights(i).sway*.12);
  for(const [finger,spread] of [['Thumb',.33],['Index',.78],['Middle',.95],['Ring',1.10],['Pinky',1.12]] as const){
   for(const [joint,frequency] of [[1,.80],[2,1],[3,.66]] as const){
    const bone=byName.get(side+'Hand'+finger+joint),tip=byName.get(side+'Hand'+finger+(joint+1));
    if(!bone||!tip||tip.parent!==bone)continue;
    const axis=wpos(tip).sub(wpos(bone)).normalize().cross(palm).normalize();
    add(bone.name,worldAxis(bone,axis),i=>{
     const flex=idle?.036*weights(i).rest:sign*weights(i).lag*.066;
     return THREE.MathUtils.clamp((.135+flex)*spread*frequency,0,.25);
    });
   }
  }
 }
 if(!layers.size)return source;
 const clip=source.clone();
 clip.tracks=clip.tracks.map(track=>{
  if(!(track instanceof THREE.QuaternionKeyframeTrack))return track;
  const id=trackJoint(track),bone=id?byName.get(id):undefined,steps=bone?layers.get(bone.name):undefined;
  if(!steps)return track;
  const sampler=(track as QuatTrack).createInterpolant(new Float32Array(4));
  const times=new Float32Array(count+1),values=new Float32Array((count+1)*4);
  for(let i=0;i<=count;i++){
   const t=source.duration*i/count,phase=i%count;
   qa.fromArray(sampler.evaluate(t)).normalize();qb.copy(qa);
   for(const layer of steps)qb.multiply(offset.setFromAxisAngle(layer.axis,layer.amount(phase)));
   qb.normalize();
   const total=qa.angleTo(qb);if(total>angleCap)qb.copy(offset.copy(qa).slerp(qb,angleCap/total));
   times[i]=t;qb.toArray(values,i*4);
  }
  return new THREE.QuaternionKeyframeTrack(track.name,times,values);
 });
 return clip;
}
