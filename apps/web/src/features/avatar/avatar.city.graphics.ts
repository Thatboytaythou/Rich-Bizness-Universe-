import * as THREE from 'three';

export type CityGraphicsMode='adaptive'|'sharper'|'smooth';
export function cityGraphicsMode(value:unknown):CityGraphicsMode{
  return value==='sharper'||value==='smooth'?value:'adaptive';
}

// The optional sharper mode raises only the *ceiling*. Start at the same
// safe phone edge and let the existing frame pacer grant extra pixels.
export function cityGraphicsBudget(mode:CityGraphicsMode,mobile:boolean,constrained:boolean){
  if(!mobile){
    return mode==='smooth'?{initial:640,edge:1080,pixels:900000,dpr:1.2}:
      mode==='sharper'?{initial:640,edge:1600,pixels:1700000,dpr:1.8}:
      {initial:640,edge:1440,pixels:1500000,dpr:1.5};
  }
  if(constrained){
    return {initial:480,edge:mode==='smooth'?480:640,pixels:300000,dpr:1.35};
  }
  return mode==='smooth'?{initial:480,edge:560,pixels:300000,dpr:1.35}:
    mode==='sharper'?{initial:640,edge:960,pixels:640000,dpr:1.8}:
    {initial:640,edge:800,pixels:560000,dpr:1.6};
}

// One 64px mask with a soft body penumbra and two denser near-foot lobes.
// Height stretching/fading uses the existing contact plane and draw call.
export function cityContactTexture(){
  const size=64,pixels=new Uint8Array(size*size*4);
  for(let i=0;i<pixels.length;i+=4){
    const cell=i/4,x=(cell%size+.5)/size*2-1,y=(Math.floor(cell/size)+.5)/size*2-1;
    const edge=Math.max(0,1-Math.hypot(x,y));
    const nearFoot=Math.exp(-((Math.abs(x)-.24)**2*22+(y+.06)**2*15));
    pixels[i+3]=Math.round(255*Math.min(.69,edge**1.8*(.46+.33*nearFoot)));
  }
  const texture=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.needsUpdate=true;return texture;
}

export const cityGraphicsMarkup='<div class="al-city-quality"><label for="alCityGraphics">Graphics</label><select id="alCityGraphics" aria-describedby="alCityGraphicsHint"><option value="adaptive">Adaptive</option><option value="sharper">Sharper</option><option value="smooth">Lower power</option></select><small id="alCityGraphicsHint">Adaptive balances detail and smooth motion on this device.</small></div>';
