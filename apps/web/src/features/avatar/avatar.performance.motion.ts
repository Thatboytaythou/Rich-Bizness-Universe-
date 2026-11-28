import * as THREE from 'three';
// Bake an original upper-body performance from the admitted captured poses.
// Feet, root translations, face tracks and lower-body animation remain from idle.
// No additional skeleton, motion download, per-frame retargeting or physics.
export function authoredPerformance(base:THREE.AnimationClip,cueA:THREE.AnimationClip,cueB:THREE.AnimationClip,name:'transformation'|'combat'){
 const duration=base.duration;if(!Number.isFinite(duration)||duration<=0)throw Error('Invalid performance base');
 const a=new Map(cueA.tracks.map(t=>[t.name,t])),b=new Map(cueB.tracks.map(t=>[t.name,t]));
 let modified=0;
 const tracks=base.tracks.map(track=>{
  if(!(track instanceof THREE.QuaternionKeyframeTrack)||!/(spine|chest|neck|head|clavicle|shoulder|upperarm|lowerarm|forearm|leftarm|rightarm|arm[_-]?[lr])/i.test(track.name)||/finger|thumb|twist|eye|jaw|foot|toe|leg/i.test(track.name))return track.clone();
  const first=a.get(track.name),second=b.get(track.name);if(!(first instanceof THREE.QuaternionKeyframeTrack)||!(second instanceof THREE.QuaternionKeyframeTrack))return track.clone();
  // Interpolate original quaternion curves, then blend into a new, smooth
  // anticipation -> crest -> return performance without Euler-angle wrapping.
  const read=(t:THREE.QuaternionKeyframeTrack,time:number,out:THREE.Quaternion)=>{
   const times=t.times,values=t.values;let lo=0,hi=times.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(times[mid]!<=time)lo=mid;else hi=mid;}
   out.fromArray(values,lo*4).normalize();if(hi!==lo){const amount=THREE.MathUtils.clamp((time-times[lo]!)/Math.max(.00001,times[hi]!-times[lo]!),0,1);out.slerp(new THREE.Quaternion().fromArray(values,hi*4).normalize(),amount);}return out;
  };
  const count=33,times:number[]=[],values:number[]=[],q=new THREE.Quaternion(),qA=new THREE.Quaternion(),qB=new THREE.Quaternion();
  for(let i=0;i<count;i++){const t=i/(count-1);times.push(t*duration);read(track,t*duration,q);
   const envelope=Math.sin(Math.PI*t)**2,stage=THREE.MathUtils.smoothstep(t,.32,.68);
   read(first,cueA.duration*(.18+.55*t),qA);read(second,cueB.duration*(.2+.52*t),qB);qA.slerp(qB,stage);
   q.slerp(qA,envelope*(name==='transformation'?.92:.64)).normalize();values.push(q.x,q.y,q.z,q.w);}
  modified++;return new THREE.QuaternionKeyframeTrack(track.name,times,values);
 });
 if(!modified)throw Error('No compatible upper-body tracks for '+name);
 return new THREE.AnimationClip(name,duration,tracks);
}
