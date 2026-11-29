import * as THREE from 'three';
// Pinned Ara catalog naming, including material IDs which have no "skin" or "hair" prefix.
// Prioritize facial mesh names for the vendor's shared bodyMaterial eyelash material.
export type SurfaceRole='skin'|'hair'|'facial-hair'|'eye'|'cornea'|'face-detail'|'oral'|'tailoring'|'denim'|'knit'|'techwear'|'fabric'|'unknown';
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
export function surfaceRole(material:string,mesh=''):SurfaceRole{
 const m=norm(material),n=norm(mesh),both=m+' '+n;
 // Eye_brown normalizes to eyebrown, not eyebrow: require a distinct brow match.
 if(/eyelash|eylash|eyebrow(?!n)|nail/.test(both))return 'face-detail';
 if(/^(mouth|teeth|tongue|gum|tooth|oral)/.test(m))return 'oral';
 if(/teeth|tongue|gum|tooth/.test(n))return 'oral';
 if(/beard|mustache|moustache|stubble|facialhair/.test(both))return 'facial-hair';
 if(/cornea/.test(both))return 'cornea';
 if(/^eye(?:s|blue|brown|black|deep|green|grey|ice|light|mesh|material|ball|iris|[0-9]|$)/.test(m)||/eyeball|eyemesh|iris/.test(n))return 'eye';
 if(/hair/.test(m)||/^(afro|bob|braid|long|ponytail|short)[0-9]+$/.test(m)||/hair/.test(n)||/^(afro|bob|braid|long|ponytail|short)[0-9]+$/.test(n))return 'hair';
 if(/shoe|boot|sneaker|oxford|leather|metal|visor|fedora|watch|ring|chain/.test(m))return 'unknown';
 if(/denim|jeans/.test(both))return 'denim';
 if(/techwear|sportsuit|sportswear|nylon/.test(both))return 'techwear';
 if(/elegantsuit|suitjacket|suittrousers|tailor|suiting/.test(both))return 'tailoring';
 if(/oversizedtee|knit|jersey|hoodie|sweater/.test(both))return 'knit';
 if(/cloth|shirt|jacket|coat|pants|trouser|dress|suit|fabric|textile|vest/.test(both))return 'fabric';
 if(/skin|bodymaterial|^(young|middleage|old)(african|asian|cauasian|caucasian)(male|female)/.test(m)||/^(body|humanbody|basebody|skin|malegeneric|femalegeneric)[0-9]*$/.test(n))return 'skin';
 return 'unknown';
}
export function fabricFinish(role:SurfaceRole){return role==='denim'?{roughness:.88,normal:.72}:role==='tailoring'?{roughness:.72,normal:.45}:role==='techwear'?{roughness:.57,normal:.35}:role==='knit'?{roughness:.87,normal:.65}:{roughness:.79,normal:.5};}
// Compact original directional strand relief, used only when a hair asset lacks an authored normal.
// Periodic along both UV axes; does not replace transparency or base color.
export function hairStrandNormal(){
 // Higher sampling density reduces aliasing in the existing fine strand pattern.
 const n=128,data=new Uint8Array(n*n*4),h=new Float32Array(n*n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n*2*Math.PI,v=y/n*2*Math.PI;h[y*n+x]=.7*Math.cos(12*u+.45*Math.sin(2*v))+.21*Math.cos(23*u-.3*Math.sin(3*v))+.07*Math.sin(3*v+2*u);}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=(h[y*n+(x+1)%n]!-h[y*n+(x+n-1)%n]!)*.26,dy=(h[((y+1)%n)*n+x]!-h[((y+n-1)%n)*n+x]!)*.26,inv=1/Math.hypot(dx,dy,1),i=(y*n+x)*4;data[i]=Math.round((1-dx*inv)*127.5);data[i+1]=Math.round((1-dy*inv)*127.5);data[i+2]=Math.round((1+inv)*127.5);data[i+3]=255;}
 const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(4,4);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}

// Original material-specific tangent normal patterns. One small shared map per
// fabric role, no extra shader or draw call. Preserve authored maps when present.
export function designerTextileNormal(role:SurfaceRole){
 const n=128,heights=new Float32Array(n*n),data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=2*Math.PI*x/n,v=2*Math.PI*y/n;
  const fine=.08*Math.cos(16*u)*Math.cos(16*v);
  heights[y*n+x]=role==='denim'?.64*Math.sin(8*u+4*v)+.26*Math.sin(8*v)+fine:
   role==='knit'?.62*Math.cos(8*u+.4*Math.sin(8*v))+.28*Math.cos(8*v)+fine:
   role==='tailoring'?.31*Math.cos(12*u)+.26*Math.cos(12*v)+.12*Math.cos(8*u+8*v):
   role==='techwear'?.22*Math.cos(8*u)+.22*Math.cos(8*v)+.24*Math.cos(2*u)*Math.cos(2*v):
   .4*Math.cos(8*u)*Math.cos(8*v)+.25*Math.cos(12*u)+fine;
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const dx=(heights[y*n+(x+1)%n]!-heights[y*n+(x+n-1)%n]!)*.56,dy=(heights[((y+1)%n)*n+x]!-heights[((y+n-1)%n)*n+x]!)*.56,inv=1/Math.hypot(dx,dy,1),i=(y*n+x)*4;
  data[i]=Math.round((1-dx*inv)*127.5);data[i+1]=Math.round((1-dy*inv)*127.5);data[i+2]=Math.round((1+inv)*127.5);data[i+3]=255;
 }
 const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;const repeat=role==='tailoring'?6:role==='knit'?3:role==='techwear'?4:5;t.repeat.set(repeat,repeat);t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
