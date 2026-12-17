import * as THREE from 'three';
import type {Bounds,WorldAction} from './world.catalog';

const GATE_STYLES={
 home:{number:'01',title:'RESIDENCE',subtitle:'PRIVATE RESIDENCES',color:'#9be8ca',trim:0x87bbac},
 market:{number:'02',title:'COMMERCE',subtitle:'RICH BIZNESS MARKET',color:'#f7ca7a',trim:0xc9a15d},
 social:{number:'03',title:'SOCIAL SQUARE',subtitle:'WORLD EXCHANGE',color:'#a8cfff',trim:0x779bd1},
 creative:{number:'04',title:'CREATIVE DISTRICT',subtitle:'RECORDING / LIVE / GALLERY',color:'#e4b4ff',trim:0xb58bd4}
} as const;
const POST_CENTER=1.63, POST_WIDTH=.48, POST_DEPTH=.76, GATE_SETBACK=1.55;
export function cityGateFootprint(action:Pick<WorldAction,'x'|'z'>){
 const z=action.z-GATE_SETBACK;
 return {z,posts:[action.x-POST_CENTER,action.x+POST_CENTER].map(x=>({minX:x-POST_WIDTH/2,maxX:x+POST_WIDTH/2,minZ:z-POST_DEPTH/2,maxZ:z+POST_DEPTH/2}))};
}
type Part={x:number;y:number;z:number;w:number;h:number;d:number;color?:number|undefined;gate?:string|undefined};
const W=512,H=128;
function signAtlas(styles:readonly (typeof GATE_STYLES)[keyof typeof GATE_STYLES][]){
 const c=document.createElement('canvas');c.width=W;c.height=H*4;
 const ctx=c.getContext('2d');if(!ctx)throw Error('Gate signage unavailable');
 ctx.textBaseline='middle';
 styles.forEach((style,i)=>{
  const y=i*H;
  const shade=ctx.createLinearGradient(0,y,0,y+H);shade.addColorStop(0,'#18302e');shade.addColorStop(1,'#071419');
  ctx.fillStyle=shade;ctx.fillRect(0,y,W,H);
  ctx.strokeStyle='#b5a270';ctx.lineWidth=3;ctx.strokeRect(7,y+7,W-14,H-14);
  ctx.fillStyle=style.color;ctx.fillRect(15,y+14,7,100);ctx.fillRect(66,y+25,2,74);
  ctx.font='700 23px system-ui';ctx.textAlign='center';ctx.fillText(style.number,44,y+62);
  ctx.textAlign='left';ctx.font='700 40px system-ui';ctx.fillText(style.title,82,y+49,365);
  ctx.font='600 19px system-ui';ctx.fillText(style.subtitle,84,y+88,350);
  ctx.beginPath();ctx.moveTo(469,y+48);ctx.lineTo(486,y+62);ctx.lineTo(469,y+76);ctx.strokeStyle=style.color;ctx.lineWidth=5;ctx.stroke();
 });
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
 // No mip levels between atlas rows; maintain the baked border at receding angles.
 map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;
 return map;
}
/** Original in-world entry structures. A gate's trigger and destination still come from the city catalog. */
export function createCityGates(actions:readonly WorldAction[]){
 const group=new THREE.Group();group.name='rb-living-city-gates';
 const obstacles:Bounds[]=[],stone:Part[]=[],metal:Part[]=[],accent:Part[]=[],lamps:Part[]=[];
 const rows=actions.flatMap(a=>Object.hasOwn(GATE_STYLES,a.id)?[{a,style:GATE_STYLES[a.id as keyof typeof GATE_STYLES]}]:[]);
 const signPos:number[]=[],signUv:number[]=[],signIndices:number[]=[];
 const put=(batch:Part[],x:number,y:number,z:number,w:number,h:number,d:number,color?:number,gate?:string)=>batch.push({x,y,z,w,h,d,color,gate});
 rows.forEach(({a,style},i)=>{
  const {z,posts}=cityGateFootprint(a);const x=a.x;
  obstacles.push(...posts);
  for(const side of [-1,1]){
   const post=x+side*POST_CENTER,inside=post-side*.205;
   put(stone,post,1.57,z,POST_WIDTH,3.14,POST_DEPTH);
   put(metal,post,.15,z,.53,.28,.81);
   put(metal,post,2.83,z,.53,.10,.82);
   put(accent,post,2.97,z,.54,.047,.82,style.trim);
   for(const f of [-1,1]){
    put(metal,post,1.45,z+f*.393,.28,2.32,.05);
    put(accent,inside,1.45,z+f*.421,.038,2.08,.04,style.trim);
    put(lamps,post,1.67,z+f*.427,.115,.64,.032,style.trim,a.id);
    put(lamps,inside,.049,z+f*1.08,.065,.026,1.18,style.trim,a.id);
   }
  }
  put(stone,x,3.18,z,3.77,.56,.76);
  put(metal,x,3.5,z,3.82,.11,.85);
  put(accent,x,3.54,z,3.89,.043,.88,style.trim);
  put(metal,x,2.88,z,3.28,.065,.64);
  put(lamps,x,2.84,z,2.72,.028,.07,style.trim,a.id);
  put(stone,x,.025,z+.82,2.77,.036,1.18);
  for(let strip=0;strip<5;strip++)put(accent,x,.05,z+.47+strip*.17,2.64,.009,.017,style.trim);
  for(const dir of [1,-1]){
   const offset=signPos.length/3;
   for(const [dx,dy] of [[-1.74,-.28],[1.74,-.28],[1.74,.28],[-1.74,.28]] as const)signPos.push(x+dx*dir,3.18+dy,z+dir*.386);
   const v0=1-((i+1)*H-2)/(H*4),v1=1-(i*H+2)/(H*4);
   signUv.push(.005,v0,.995,v0,.995,v1,.005,v1);
   signIndices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }
 });
 const geo=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
 const batch=(pieces:Part[],material:THREE.Material)=>{
  const m=new THREE.InstancedMesh(geo,material,pieces.length);
  pieces.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.w,p.h,p.d);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);if(p.color!==undefined)m.setColorAt(i,new THREE.Color(p.color));});
  m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.computeBoundingSphere();group.add(m);return m;
 };
 batch(stone,new THREE.MeshStandardMaterial({color:0x8d9692,roughness:.91}));
 batch(metal,new THREE.MeshStandardMaterial({color:0x263435,roughness:.62,metalness:.24}));
 batch(accent,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.5,metalness:.4}));
 const lighting=batch(lamps,new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false}));
 const signed=new THREE.BufferGeometry();signed.setAttribute('position',new THREE.Float32BufferAttribute(signPos,3));signed.setAttribute('uv',new THREE.Float32BufferAttribute(signUv,2));signed.setIndex(signIndices);
 const atlas=signAtlas(rows.map(r=>r.style));
 group.add(new THREE.Mesh(signed,new THREE.MeshBasicMaterial({map:atlas,toneMapped:false})));
 let current:string|undefined,initialized=false;
 const light=new THREE.Color();
 const setActive=(id?:string)=>{
  if(initialized&&current===id)return;
  initialized=true;current=id;
  lamps.forEach((item,i)=>{light.setHex(item.color??0xffffff);light.multiplyScalar(item.gate===id?1.45:.74);lighting.setColorAt(i,light);});
  if(lighting.instanceColor)lighting.instanceColor.needsUpdate=true;
 };
 setActive();
 return {group,obstacles,setActive,count:rows.length,parts:stone.length+metal.length+accent.length+lamps.length,draws:5};
}
