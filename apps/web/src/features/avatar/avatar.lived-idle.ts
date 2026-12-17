import * as THREE from 'three';

// A directed idle performance, baked at fit time into the existing animation
// action. No additive mixer, frame loop, foot edits or extra render budget.
export function livedIdle(source:THREE.AnimationClip,bones:Iterable<THREE.Bone>,presence:string){
 const clip=source.clone(),duration=source.duration;
 if(!Number.isFinite(duration)||duration<=0)return clip;
 const keys=new Map<string,string>();
 for(const bone of bones){keys.set(bone.name,bone.name);keys.set(bone.uuid,bone.name);}
 const pose=new THREE.Quaternion(),offset=new THREE.Quaternion(),angles=new THREE.Euler(0,0,0,'YXZ');
 const strength=presence==='editorial'?1.14:presence==='relaxed'?1.05:.86;
 const count=Math.min(120,Math.max(16,Math.ceil(24*duration)))+1;
 clip.tracks=clip.tracks.map(track=>{
  if(!(track instanceof THREE.QuaternionKeyframeTrack)||track.times.length<2)return track;
  let path;try{path=THREE.PropertyBinding.parseTrackName(track.name);}catch{return track;}
  const id=path.objectName==='bones'?path.objectIndex:path.nodeName;
  const name=(keys.get(id??'')??id??'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const head=/^head(?:01)?$/.test(name);
  const torso=/^(?:spine(?:1|2|02)|chest|upperchest|thorax)$/.test(name);
  const shoulder=/clavicl|collar|shoulder/.test(name)&&!/twist/.test(name);
  // Leave arm stretch, fingers, facial rig, root and foot contact untouched.
  if(!head&&!torso&&!shoulder)return track;
  const side=/right|r$/.test(name)?-1:1;
  const interpolant=(track as THREE.QuaternionKeyframeTrack&{createInterpolant:(buffer:Float32Array)=>THREE.Interpolant}).createInterpolant(new Float32Array(4));
  const times=new Float32Array(count),values=new Float32Array(count*4);
  for(let i=0;i<count;i++){
   const progress=i/(count-1),cycle=2*Math.PI*(i===count-1?0:progress);
   const time=progress*duration;
   const lift=Math.sin(cycle),settle=Math.sin(cycle-.72),glance=Math.sin(cycle-1.18),
     weight=.70*Math.sin(cycle-.53)+.30*Math.sin(2*cycle+.48);
   if(head)angles.set(.034*lift-.012*weight,.096*glance,.028*settle-.017*weight);
   else if(torso)angles.set(.035*lift,.041*weight,.022+.037*weight);
   else angles.set(side*.026+.024*settle,side*.034*lift,side*.049+.024*weight);
   angles.set(angles.x*strength,angles.y*strength,angles.z*strength);
   offset.setFromEuler(angles);
   pose.fromArray(interpolant.evaluate(time)).multiply(offset).normalize();
   times[i]=time;pose.toArray(values,i*4);
  }
  return new THREE.QuaternionKeyframeTrack(track.name,times,values);
 });
 return clip;
}
