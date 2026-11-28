import * as THREE from 'three';
// Original restrained rest-surface detail on head-owned skin only. Relative
// expression targets and skin weights remain the authored buffers. The face
// center, eyes, lips, hairline, jaw boundary and material seams are not moved.
export function sculptPortraitRelief(g:THREE.BufferGeometry,selection:readonly number[],headJoint:number,strength=1){
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),si=g.getAttribute('skinIndex'),sw=g.getAttribute('skinWeight');
 if(!p||!n||!si||!sw||headJoint<0||p.itemSize!==3||n.itemSize!==3||si.itemSize!==4||sw.itemSize!==4||[n,si,sw].some(a=>a.count!==p.count)||p.count>250000||selection.length>85000||!Number.isFinite(strength)||strength<=0||(g.morphAttributes.position?.length&&!g.morphTargetsRelative))return {changed:0,maxDisplacement:0};
 const selected=new Set(selection),eligible:number[]=[],box=new THREE.Box3(),v=new THREE.Vector3();
 for(const i of selected){if(!Number.isInteger(i)||i<0||i>=p.count)continue;let w=0;for(let k=0;k<4;k++)if(si.getComponent(i,k)===headJoint)w+=sw.getComponent(i,k);if(w<.92)continue;v.fromBufferAttribute(p,i);if(!Number.isFinite(v.lengthSq()))continue;eligible.push(i);box.expandByPoint(v);}
 const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 if(eligible.length<60||!Number.isFinite(size.lengthSq())||Math.min(size.x,size.y,size.z)<.025||size.y>.65||size.x>.55)return {changed:0,maxDisplacement:0};
 const normal=new THREE.Vector3(),smooth=(a:number,b:number,x:number)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
 const cap=Math.min(.0014,size.x*.006)*Math.min(1,strength);let changed=0,maxDisplacement=0;
 for(const i of eligible){
  v.fromBufferAttribute(p,i);normal.fromBufferAttribute(n,i);if(!Number.isFinite(normal.lengthSq())||normal.lengthSq()<.5)continue;normal.normalize();
  const x=Math.abs((v.x-center.x)/(size.x*.5)),y=(v.y-box.min.y)/size.y,z=(v.z-box.min.z)/size.z;
  // Fitted rig is Y-up, front +Z. Outer cheek/temple bands, not central nose,
  // mouth or orbital rim. Smooth normal-facing weights avoid sharp edges.
  const lateral=smooth(.28,.48,x)*(1-smooth(.83,.96,x)),front=smooth(.52,.72,z)*smooth(.08,.42,normal.z);
  const cheek=smooth(.34,.43,y)*(1-smooth(.54,.61,y));
  const temple=smooth(.67,.73,y)*(1-smooth(.83,.9,y));
  const d=cap*lateral*front*(.85*cheek+.65*temple);
  if(d<.000025)continue;p.setXYZ(i,v.x+normal.x*d,v.y+normal.y*d,v.z+normal.z*d);changed++;maxDisplacement=Math.max(maxDisplacement,d);
 }
 if(changed){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();}
 return {changed,maxDisplacement};
}
