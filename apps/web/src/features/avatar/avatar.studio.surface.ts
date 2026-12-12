import * as THREE from 'three';
export type StudioTone='cinematic'|'expressive'|'fantasy';
const palettes:Record<StudioTone,readonly [number,number,number][]>={
 cinematic:[[3,10,19],[29,64,76],[182,134,71]],
 expressive:[[12,18,23],[49,72,75],[97,128,126]],
 fantasy:[[8,8,24],[42,29,79],[110,83,175]]
};
// A small generated studio cyclorama with soft key and rim light gradients.
// One background texture, no additional scene geometry, bloom or render pass.
export function paintStudioBackdrop(texture:THREE.DataTexture,mode:StudioTone,lighting:'studio'|'warm'|'night'){
 const data=texture.image.data as Uint8Array,w=texture.image.width,h=texture.image.height;
 const [base,mid,accent]=palettes[mode];
 const edge=lighting==='night'?[115,104,221]:lighting==='warm'?[237,161,83]:[61,193,158];
 const warmth=lighting==='warm'?[9,3,-5]:lighting==='night'?[-3,-2,8]:[0,0,0];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x+.5)/w,v=(y+.5)/h;
  const glow=Math.exp(-((u-.46)**2*5+(v-.52)**2*7)),rim=Math.exp(-((u-.76)**2*18+(v-.72)**2*12));
  // Edge panels, overhead softbox and recessed halo are baked into the existing map.
  const side=Math.abs(u-.5);
  const slat=Math.exp(-((side-.414)**2)*3800)*Math.sin(Math.PI*v)**2;
  const ellipse=Math.hypot((u-.5)*1.45,(v-.545)*1.12);
  const halo=Math.exp(-((ellipse-.456)**2)*3400)*(.48+v*.52);
  const topLight=Math.exp(-((u-.5)**2*15+(v-.91)**2*66));
  const vignette=1-.26*Math.min(1,Math.hypot(u-.5,v-.5)*1.5);
  const i=(y*w+x)*4;
  for(let k=0;k<3;k++){const warm=warmth[k]!;data[i+k]=Math.round(Math.max(0,Math.min(255,(base![k]!+(mid![k]!-base![k]!)*glow+accent![k]!*(rim*.34+halo*.33+topLight*.28)+edge[k]!*slat*.68+warm)*vignette)));}
  data[i+3]=255;
 }
 texture.needsUpdate=true;
}
export function createStudioBackdrop(){
 const t=new THREE.DataTexture(new Uint8Array(128*128*4),128,128,THREE.RGBAFormat);
 t.colorSpace=THREE.SRGBColorSpace;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;
 paintStudioBackdrop(t,'cinematic','studio');return t;
}
// Original satin floor, with fine radial brushed detail in a repeatable 64px map.
export function createStudioFloor(){
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;const n=Math.round(139+17*Math.sin(x*Math.PI/8)+9*Math.sin((x+y)*Math.PI/16));data[i]=data[i+1]=data[i+2]=n;data[i+3]=255;}
 const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t;
}
