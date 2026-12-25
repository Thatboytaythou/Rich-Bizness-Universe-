import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {waveAt,isEndless,isDaily,isSwitchback,runDistance,runTimeAtDistance,LANE_WIDTH} from './rules.mjs';
import {createQuality} from './quality.mjs';
import {REALMS,realmAt} from './realms.mjs';
import {courseTime,nextCrossing} from './endless.mjs';
import {routeFrame} from './switchback.mjs';
import {relicPose} from './relic.mjs';
const P=[
 {bg:0x2a2541,fog:0x3e3659,deck:0x162a3a,edge:0x89eace,key:0xa9f7db,metal:0x354362,shade:0x344160,warm:0xffbc7b},
 {bg:0x080c2a,fog:0x161c4b,deck:0x18294d,edge:0x7fd6ff,key:0xb5ebff,metal:0x374988,shade:0x242f6d,warm:0xc7a5fc},
 {bg:0x241627,fog:0x3d2334,deck:0x372941,edge:0xffce85,key:0xffe5a6,metal:0x63536b,shade:0x573c52,warm:0xffa37f},
 {bg:0x8bc9d5,fog:0x9ecbd6,deck:0x585f62,edge:0xcbfff0,key:0xe6fff9,metal:0xccd1c3,shade:0x638c84,warm:0xffdf9c},
 {bg:0x081f35,fog:0x205073,deck:0x162e48,edge:0x76fff0,key:0xa6e9ff,metal:0x385b82,shade:0x33517c,warm:0xe886ff},
];
const rand=i=>((Math.sin(i*61.19+5.32)*43758.5453)%1+1)%1;
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);
const material=new T.MeshBasicMaterial({vertexColors:true});
const light=new T.Vector3(-.35,.77,.48).normalize();
const tmp=new T.Vector3();
class Kit{
 constructor(){this.parts=[];}
 add(geometry,color,x,y,z,ry=0,rz=0,luminous=false){
  const g=geometry.index?geometry.toNonIndexed():geometry;if(g!==geometry)geometry.dispose();
  g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
  const normal=g.attributes.normal,colors=new Float32Array(normal.count*3),c=new T.Color(color);
  for(let i=0;i<normal.count;i++){
   const shade=luminous?1:.49+.51*Math.max(0,tmp.fromBufferAttribute(normal,i).dot(light));
   colors.set([c.r*shade,c.g*shade,c.b*shade],i*3);
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  g.deleteAttribute('normal');g.deleteAttribute('uv');this.parts.push(g);return this;
 }
 box(color,x,y,z,w,h,d,luminous=false,rz=0){return this.add(box(w,h,d),color,x,y,z,0,rz,luminous);}
 done(){
  const g=mergeGeometries(this.parts);this.parts.forEach(p=>p.dispose());
  return new T.Mesh(g,material);
 }
}
const TILE=33, COUNT=9;
function stageTile(zone,variant){
 const k=new Kit(),p=P[zone],half=TILE/2;
 k.box(p.deck,0,-.42,0,12.2,.7,TILE+.02).box(p.metal,0,-.78,0,11.85,.26,TILE);
 const stripe=[0x24475b,0x253a68,0x4b344e,0x77868a,0x244161][zone];
 for(const lane of [-1,0,1]){
  const x=lane*LANE_WIDTH;
  k.box(stripe,x,-.064,0,3.21,.012,TILE-.10);
  for(let j=0;j<5;j++){
   const z=-13+6.5*j;
   k.box(p.metal,x,-.048,z,3.18,.01,.10);
   for(const dx of [-1.41,1.41]){
    k.box(p.shade,x+dx,-.042,z+.40,.22,.008,3.6);
    k.box(j%3?p.edge:p.warm,x+dx,-.033,z-1.07,.09,.009,.21,true);
   }
  }
 }
 for(const side of [-1,1])for(const z of [-13,-2,9]){
  const x=side*6.42;
  k.box(p.metal,x,.15,z,.50,.55,.80);
  k.box(p.edge,x,.41,z,.20,.09,.37,true);
 }
 for(const x of [-6.12,6.12]){
  k.box(p.metal,x,.03,0,.38,.25,TILE).box(p.edge,x,.18,0,.17,.065,TILE,true);
  k.box(p.shade,x,-.14,0,.32,.36,TILE);
 }
 for(const x of [-1.825,1.825])for(let z=-14;z<=14;z+=4.6){
  k.box(p.edge,x,-.017,z,.04,.028,1.75,true);
 }
 for(let j=0;j<6;j++){
  const z=j*5.5-half+2.4;
  for(const side of [-1,1])k.box(j===3?p.warm:p.metal,side*5.4,.025,z,.88,.055,.17,j===3);
 }
 if(zone===0){
  for(const side of [-1,1])for(let j=0;j<5;j++){
   const salt=j+variant*9+(side===1?21:0),x=side*(11+rand(salt+7)*15),z=-half+3+j*7,depth=4+rand(salt+9)*6;
   const y=-3+rand(salt+4)*8,h=12+rand(salt)*16,w=4+rand(salt+2)*5;
   k.box(j%2?0x475071:0x3e4a68,x,y-h/2,z,w,h,depth);
   k.box(0x527087,x,y+.05,z,w+.16,.2,depth+.1);
   if(j%2===0){
    k.box(p.warm,x,y+.5,z,.15,1.25,.15,true);
    k.box(0x9db0c1,x,y+.143,z,Math.min(2.1,w*.42),.11,Math.min(2.1,depth*.38));
   }
   k.box(0x677b97,x-side*(w/2+.02),y-1.55,z,.07,.06,depth*.92);
   for(let col=0;col<3;col++)for(let row=0;row<3;row++){
    if((j+row+col)%4===0)continue;
    k.box((col+row)%3?0x81ceca:0xffc894,x-side*(w/2+.025),y-2.3-row*2.0,z+(col-1)*depth*.28,.051,.38,depth*.12,true);
   }
   for(let row=0;row<5;row++){
    const yy=y-1.25-row*1.25;
    k.box(row%3===0?p.warm:0x6ecec8,x-side*(w/2+.014),yy,z,.028,.25,1+depth*.38,true);
    k.box(0x557389,x,yy,z+depth/2+.016,w*.74,.16,.028);
   }
  }
 }else if(zone===1){
  for(const side of [-1,1]){
   k.box(p.metal,side*9.2,2.5,0,.72,.7,TILE);
   k.box(p.edge,side*8.84,2.54,0,.08,.14,TILE,true);
   for(const z of [-11,6,14]){
    k.box(p.shade,side*8.5,3.4,z,.66,8.2,.43,false,side*.19);
    k.box(p.edge,side*8.2,4.85,z,.16,4.6,.22,true,side*.19);
    k.box(p.warm,side*7.9,7.4,z,.55,.16,.3,true);
   }
  }
  for(const z of [-11,6,14]){
   k.box(p.metal,0,8,z,14.7,.35,.54);
   k.box(p.warm,0,7.80,z+.19,7.6,.05,.15,true);
   for(const x of [-5.5,5.5])k.box(p.key,x,7.59,z,.34,.06,.61,true);
  }
 }else if(zone===2){
  for(const side of [-1,1])for(let j=0;j<4;j++){
   const z=-12+j*9,skew=side*(j%2===0?.21:-.13),h=7+rand(j+variant*4+3)*6;
   k.box(p.metal,side*(7.8+(j%2)*1.15),h*.37,z,1.35,h,1.25,false,skew);
   k.box(p.edge,side*7.35,h*.52,z+.69,.17,2.8,.09,true,skew);
   k.add(box(3,1.1,.9),p.shade,side*8.9,h*.73,z,.4*j,skew);
   k.add(new T.OctahedronGeometry(.75).scale(.8,2,1),p.warm,side*(9.65+rand(j)*2.1),2.05+rand(j+8)*5,z+.9,j*.65,skew);
   k.box(0x9b7056,side*7.7,.094,z,.15,.058,2.4,true);
  }
 }else if(zone===3){
  for(const side of [-1,1])for(let j=0;j<3;j++){
   const n=j+variant*8,z=-12+j*11,x=side*(9+rand(n)*8),h=3.9+rand(n+4)*5.5;
   k.add(new T.ConeGeometry(4.5,10,5).rotateX(Math.PI),0x5c8e90,x,-7,z,.35*n,.18*side);
   k.add(new T.CylinderGeometry(3.4,4.2,1.65,6),0x7cc0a2,x,-1.3,z,.19*n);
   for(const offset of [-1.65,1.65]){
    const px=x+offset;
    k.box(0xdadcce,px,h*.41,z,.70,h,.83,false,offset*.043*side);
    k.box(0xcde3d5,px,h*.87,z,1.12,.32,1.14);
    k.box(0xc0dfcc,px,-.4,z,1.28,.42,1.28);
   }
   k.add(new T.TorusGeometry(1.65,.29,5,12,Math.PI),0xe6e3cc,x,h*.87,z);
   for(let m=0;m<3;m++){
    k.add(new T.IcosahedronGeometry(.63+rand(n+m)*.65,0).scale(1.45,.7,1.1),m%2?0x82bc83:0xafd598,x+(m-1)*1.29,-.03,z+1.1,.49*m);
   }
  }
 }else{
  k.box(0x145071,0,-2.05,0,90,.09,TILE+.10);
  for(const side of [-1,1])for(let j=0;j<5;j++){
   const n=j+variant*6+(side>0?15:0),x=side*(8+rand(n+2)*24),z=-14+j*6.6;
   const tone=j%3===0?0x9b8bfa:j%3===1?0x43cdd7:0x62b9fb;
   k.add(new T.CylinderGeometry(.05,2.2,4+rand(n)*9,5),tone,x,1.2+rand(n+7)*2.5,z,n*.7,side*(.18+rand(n+1)*.24));
   k.add(new T.OctahedronGeometry(.9).scale(1,2.3,1),0xa7ddf8,x+side*1.5,.45,z+2,n*.3,side*.31,true);
   for(let q=0;q<3;q++)k.add(box(2.7+rand(n+q)*8,.016,.045),q%2?0x4ab0c4:0x4676a3,side*(9+rand(q+n*3)*32),-1.99,z+q*.57,side*.05,0,true);
  }
 }
 return k.done();
}
function craft(){
 const k=new Kit();
 // Real 3D hull with sloped panels, paired engines, blue glass and twin fins.
 k.add(new T.CylinderGeometry(.19,.55,2.5,5,1,false).rotateX(-Math.PI/2),0xd4f1f0,0,.03,-.3,0,.10);
 const wing=new T.Shape();wing.moveTo(0,-1.4);wing.lineTo(1.24,-.65);wing.lineTo(2.1,.9);wing.lineTo(.79,.59);wing.lineTo(0,.54);wing.lineTo(-.79,.59);wing.lineTo(-2.1,.9);wing.lineTo(-1.24,-.65);wing.closePath();
 k.add(new T.ExtrudeGeometry(wing,{depth:.12,bevelEnabled:false}).rotateX(Math.PI/2),0x6b91ad,0,.03,0);
 k.add(new T.IcosahedronGeometry(.5,0).scale(.75,.46,1.25),0x6be5ff,0,.38,-.56,0,0,true);
 for(const x of [-.91,.91]){
  k.add(new T.CylinderGeometry(.26,.34,1.1,6).rotateX(-Math.PI/2),0x35597a,x,0,.35);
  k.add(new T.CylinderGeometry(.23,.23,.04,8).rotateX(Math.PI/2),0x93ffff,x,0,.93,0,0,true);
  k.box(0xdbeaef,x,.2,.45,.105,.43,.78,false,x>0?-.36:.36);
  k.box(0x94ffdf,x*1.46,.025,.14,.11,.06,.67,true);
  k.box(0xc8e9ff,x*.82,.18,.43,.39,.11,.45);
  k.box(0x294364,x*.82,.245,.42,.228,.018,.32);
  k.box(0xa1f9ff,x,.30,.71,.15,.035,.36,true);
  k.box(0xf7c67b,x*1.19,.08,.76,.14,.08,.16,true);
 }
 k.box(0x142744,0,.16,.61,.55,.22,.59);
 k.box(0x98d2f0,0,.30,.71,.22,.035,.19,true);
 return k.done();
}
function blockade(zone){
 const k=new Kit();
 if(zone===1){
  for(const x of [-1.19,1.19]){
   k.box(0x344a7b,x,.78,0,.53,1.58,.88);
   k.box(0xb59bff,x,.89,.49,.149,.87,.12,true);
  }
  for(const y of [.45,.91,1.36])k.box(0xceadff,0,y,.03,2.13,.094,.14,true);
  return k.done();
 }
 if(zone===2){
  for(const [x,z,r,y] of [[-.80,-.11,.78,.74],[.73,.14,.72,.65],[-.04,.04,.91,.83]]){
   k.add(new T.DodecahedronGeometry(r,0).scale(1,1.14,.87),0x9a6b48,x,y,z,x,.14);
   k.box(0xffbd79,x,y+.20,z+r*.71,.26,.063,.09,true,x*.45);
  }
  return k.done();
 }
 k.box(0x31445a,0,.72,0,2.7,1.47,.58).box(0xa76261,0,1.5,0,2.8,.18,.66);
 k.box(0x261f34,0,.8,.34,2.52,.95,.055);
 for(const x of [-1.22,1.22])k.box(0xff886d,x,.81,.39,.105,1.04,.09,true);
 for(const x of [-.75,0,.75])k.box(0xffb07a,x,.83,.38,.34,.075,.1,true,x>0?-.57:.57);
 k.box(0xf9ae9a,0,1.5,.36,2.58,.077,.08,true);
 return k.done();
}
function riftCore(risk=false){
 const k=new Kit();
 k.add(new T.OctahedronGeometry(.38).scale(.72,1.19,.72),risk?0xffb250:0x97ffda,0,0,0,0,0,true);
 k.add(new T.TorusGeometry(.53,.038,4,10),risk?0xffe2a6:0xd2ffe7,0,0,0,0,0,true);
 return k.done();
}
function vaultShutter(){
 const k=new Kit();
 k.box(0x3f2636,0,.97,0,3.17,1.97,.65).box(0x825747,0,.93,.357,3.03,1.70,.085);
 k.box(0x2d223b,0,.96,.42,2.48,1.13,.085);
 for(const x of [-1.31,1.31]){
  k.box(0xffb469,x,.96,.45,.13,1.67,.05,true);
  k.box(0xffe4a8,x,1.82,.45,.24,.096,.07,true);
 }
 for(const x of [-.82,0,.82])k.box(0xdb8e55,x,.95,.47,.51,.11,.068,true,x===0?-.55:.55);
 k.box(0xffc485,0,.24,.46,2.55,.075,.07,true);
 return k.done();
}
function openShutter(){
 const k=new Kit();
 for(const x of [-1.57,1.57]){
  k.box(0x48616b,x,1.1,0,.14,2.2,.22);
  k.box(0xb7ffdc,x,1.12,.14,.055,1.92,.10,true);
 }
 k.box(0x9efac7,0,2.21,0,3.11,.075,.18,true);
 k.box(0x9dfad0,0,-.015,0,2.9,.038,.52,true);
 return k.done();
}
function relicHazard(kind){
 const k=new Kit();
 if(kind==='jump'){
  // An illuminated break across the track. Raised lips make its silhouette readable in motion.
  k.box(0x080e23,0,.027,0,11.9,.05,2.9);
  for(const z of [-1.4,1.4]){
   k.box(0x75534c,0,.14,z,11.9,.31,.34);
   k.box(0xffb869,0,.33,z,11.82,.08,.14,true);
   for(const x of [-4.9,-2.45,0,2.45,4.9])k.box(0xf5d68b,x,.38,z,.80,.035,.12,true);
  }
 }else{
  // Clearance under the bar is visibly low; wide enough to cover every lane.
  for(const x of [-5.92,5.92]){
   k.box(0x585472,x,1.38,0,.41,2.8,.68);
   k.box(0xafb7ff,x,1.40,.39,.15,2.1,.092,true);
  }
  k.box(0x704b63,0,1.42,0,11.7,.71,.72);
  k.box(0xb5bbff,0,1.16,.41,11.52,.13,.08,true);
  k.box(0xd891b7,0,1.53,.42,11.52,.12,.08,true);
 }
 return k.done();
}
function gate(p,i){
 const k=new Kit(),sides=i===1?32:i===3?12:i===4?3:8;
 const form=(r,t)=>new T.TorusGeometry(r,t,5,sides).scale(i===4?1.37:1.28,i===4?1.23:.88,1).rotateZ(i===4?Math.PI/2:Math.PI/8);
 const y=i===4?4.1:4.05;
 const primary=i===4?6.1:5.25;
 k.add(form(primary,.49),p.metal,0,y,0);
 k.add(form(primary-.085,.15),p.key,0,y,.43,0,0,true);
 k.add(form(primary-.43,.061),p.warm,0,y,.35,0,0,true);
 if(i===3){
  for(const x of [-5.95,5.95]){
   k.box(0xe3e8d5,x,2.9,0,.86,5.4,1.3);
   k.box(0x87c6b0,x,.44,.6,1.35,.52,1.3);
  }
 }
 if(i===1)k.add(new T.TorusGeometry(6.45,.15,5,28).scale(1.12,.92,1),p.edge,0,y,.14,0,0,true);
 if(i===2){
  for(const x of [-4.3,4.3])k.box(0xffd585,x,.46,.65,1.18,.38,1.46,true);
 }
 return k.done();
}
function vistas(){
 const city=new Kit();
 for(let i=0;i<32;i++){
  const x=-85+i*5.4,z=-115-rand(i)*100,h=5+rand(i+5)*28,w=2.8+rand(i+6)*3.4;
  city.box(i%3?0x47526e:0x625770,x,h*.27-7,z,w,h,4);
  city.box(i%4?0x9ba5a3:0xffbf91,x,h*.77-7,z+.2,w*.94,.22,4.2,true);
 }
 city.add(new T.CircleGeometry(13,56),0xffaf8a,-33,36,-192,0,0,true);
 const orbit=new Kit();
 orbit.add(new T.IcosahedronGeometry(24,2),0x6b8cd8,34,23,-181);
 orbit.add(new T.RingGeometry(29,37,56).rotateX(-.72),0xb498e1,34,23,-185,0,-.27,true);
 for(let i=0;i<112;i++){
  const x=(rand(i*2+1)-.5)*290,y=2+rand(i*2+2)*105,z=-170-rand(i+180)*26,r=i%11===0?.19:.085;
  orbit.add(new T.IcosahedronGeometry(r,0),i%4===0?0xd8b4ff:0xc7edff,x,y,z,0,0,true);
 }
 const vault=new Kit();
 for(let i=0;i<24;i++){
  const side=i%2===0?-1:1,x=side*(12+rand(i+24)*69),y=10+rand(i)*34,z=-140-rand(i+64)*60;
  vault.add(box(4+rand(i+54)*8,7+rand(i+38)*8,4),i%3?0x67506b:0x9e6952,x,y,z,rand(i)*4,rand(i+18)*2);
 }
 vault.add(new T.IcosahedronGeometry(13,2),0xd39454,0,21,-159,0,0,true);
 vault.add(new T.TorusGeometry(18,.38,4,8).rotateZ(Math.PI/8),0xffcd83,0,21,-155,0,0,true);
 const clouds=new Kit(),prism=new Kit();
 for(let i=0;i<22;i++){
  const side=i%2===0?-1:1,x=side*(10+rand(i+64)*95),z=-105-rand(i*3)*94,y=-6+rand(i+91)*17;
  clouds.add(new T.IcosahedronGeometry(3.2+rand(i+6)*5,1).scale(2.15,.42,1.34),i%3?0xe7f5f3:0xb2d7db,x,y,z,i*.245,0,true);
  if(i%3!==0){
   const cx=side*(20+rand(i+15)*78),cy=3+rand(i+33)*19;
   prism.add(new T.CylinderGeometry(.025,2.8,13+rand(i+10)*26,6),i%4>1?0x58afcb:0xa08cdc,cx,cy,z,i,side*.22,true);
  }
 }
 clouds.add(new T.CircleGeometry(10,44),0xffedc0,-48,34,-171,0,0,true);
 prism.add(new T.TorusGeometry(13,1.05,5,36,4.8).rotateZ(.7),0xbda6f0,43,30,-165,0,0,true);
 return [city.done(),orbit.done(),vault.done(),clouds.done(),prism.done()];
}
function atmosphere(){
 const shader = new T.ShaderMaterial({
  uniforms:{horizon:{value:new T.Color(0x8d6081)},zenith:{value:new T.Color(0x142138)},glow:{value:new T.Color(0xf0a478)},lightDir:{value:new T.Vector3(-.25,.22,-1).normalize()}},
  vertexShader:'varying vec3 ray; void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:`varying vec3 ray;
    uniform vec3 horizon,zenith,glow,lightDir;
    void main(){vec3 d=normalize(ray); float h=smoothstep(-0.14,0.64,d.y);
    float n=clamp(dot(d,lightDir),0.,1.);
    float lit=pow(n,18.)*.17+pow(n,110.)*.38;
    gl_FragColor=vec4(mix(horizon,zenith,h)+lit*glow,1.);
    #include <colorspace_fragment>
    }`,
  side:T.BackSide,depthTest:false,depthWrite:false,toneMapped:false,
 });
 const mesh=new T.Mesh(new T.SphereGeometry(211,20,12),shader);
 mesh.renderOrder=-100;
 const palette=[[0x936378,0x13213d,0xffb089,-.21],[0x2f3f8d,0x0a0e26,0x738dff,.23],[0x916071,0x241631,0xf4b767,0],[0xc5dee0,0x409cca,0xd9ffd8,-.27],[0x215b88,0x111637,0x9acfff,.23]];
 return {mesh,set(z){const [a,b,g,x]=palette[z];shader.uniforms.horizon.value.setHex(a);shader.uniforms.zenith.value.setHex(b);shader.uniforms.glow.value.setHex(g);shader.uniforms.lightDir.value.set(x,.22,-1).normalize();}};
}
// Reusable road ribbons. Only vertex positions change; no per-frame geometry allocation.
const ROAD_POINTS=74, ROAD_STEP=1.65, ROAD_BACK=14;
const roadBands=[[-6.26,6.26,0x263644,-.07],[-6.23,-6.01,0x78e7bd,.02],[6.01,6.23,0x78e7bd,.02],
 [-1.91,-1.77,0x547580,-.04],[1.77,1.91,0x547580,-.04]];
function makeRoad(bands){
 const count=ROAD_POINTS*2,xs=new Float32Array(count*3*bands.length),col=new Float32Array(xs.length),idx=[];
 bands.forEach((b,i)=>{
  const c=new T.Color(b[2]),start=i*count;
  for(let j=0;j<count;j++)c.toArray(col,3*(start+j));
  for(let j=0;j<ROAD_POINTS-1;j++){const a=start+j*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
 });
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(xs,3).setUsage(T.DynamicDrawUsage));
 g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(idx);
 const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.visible=false;
 return mesh;
}
function paintRoad(mesh,bands,route,step,from,side){
 const p=mesh.geometry.attributes.position,out={};
 for(let j=0;j<ROAD_POINTS;j++){
  route.project(from+j*step,0,out,side);
  const c=Math.cos(out.a),n=Math.sin(out.a);
  for(let i=0;i<bands.length;i++){
   const [l,r,,height]=bands[i],k=(i*ROAD_POINTS+j)*2;
   p.setXYZ(k,out.x+l*c,height,out.z+l*n);
   p.setXYZ(k+1,out.x+r*c,height,out.z+r*n);
  }
 }
 p.needsUpdate=true;
}
const forkBands=roadBands.map((b,i)=>[b[0],b[1],i===0?0x34304e:0xcbad85,b[3]+.002]);
// Original authored scenery, batched once per set. Decorative pieces sit outside
// the running lanes; the actual hazards keep the same silhouettes and timing.
function switchSet(theme,variant){
 const k=new Kit(), cloud=theme===3, gold=theme===2;
 const body=cloud?0x647782:gold?0x2e2339:0x263449;
 const trim=cloud?0xd2e4da:gold?0xb78648:0x456279;
 const glow=cloud?0xaaf5e0:gold?0xffce83:0x71dfd5;
 for(const sign of [-1,1]){
  const x=sign*7.2;
  k.box(body,x,-.65,0,2.1,1.06,8.8)
   .box(trim,sign*6.53,-.22,0,.30,.26,8.8)
   .box(glow,sign*6.58,-.074,0,.11,.035,8.75,true);
  for(const z of [-3.7,.2,3.7]){
   k.box(body,sign*6.70,.36,z,.34,1.04,.55)
    .box(glow,sign*6.66,.92,z,.24,.13,.36,true);
  }
  if(cloud){
   const a=sign*9.1;
   k.add(new T.DodecahedronGeometry(3.2,0).scale(1.25,.7,1.03),0x465269,a,-2.02,-1);
   k.box(0x4d9586,a,-.49,-1,5.1,.29,4.1);
   for(let i=0;i<4;i++){
    const z=-2.7+i*1.67,h=3.5+(i===variant?1.7:0);
    k.add(new T.CylinderGeometry(.43,.58,h,7),i%2?0xa9b4af:0xc3cac0,a,h*.5-.28,z);
    k.box(trim,a,h-.32,z,1.36,.27,1.42)
     .box(0x71ad91,a,.36,z,1.28,.24,1.35);
   }
   if(sign===1||variant)k.box(0x67b4c2,sign*10.9,-3.85,-.8,.22,6.8,1.6);
  }else if(gold){
   const a=sign*8.2;
   k.box(body,a,1.45,-1.25,2.25,3.15,4.6)
    .box(trim,a,3.13,-1.25,2.52,.24,4.79);
   for(let i=0;i<5;i++){
    const z=-3.05+i*.89,h=i===variant+1?2.8:2.32;
    k.box(i%2?0x855d43:0x95734b,sign*7.13,h*.50,z,.25,h,.42)
     .box(glow,sign*6.969,h*.63,z,.052,.39,.09,true);
   }
   k.add(new T.CylinderGeometry(.66,.75,.22,8),0xffbf68,a,3.38,-1.25,0,0,true);
  }else{
   const a=sign*(variant?10.7:8.7),h=variant?6.8:4.7;
   k.box(body,a,h/2-1,0,2.4,h,5.3)
    .box(trim,a,h-1,0,2.57,.34,5.4)
    .box(0xa2ece8,a,h-.76,0,2.41,.055,5.3,true)
    .box(body,sign*9.7,1.03,3.7,4.8,2.19,1.3);
   for(let j=0;j<4;j++)for(let i=0;i<3;i++){
    const y=.35+j*.62,z=-1.67+i*1.35;
    k.box((j+i+variant)%3===0?0xf9bd80:0x428f9b, a-sign*1.215,y,z,.041,.23,.71,true);
   }
  }
 }
 for(const l of [-3.65,0,3.65]){
  k.box(body,l,-.045,0,3.27,.04,.12);
  for(const side of [-1,1])k.box(glow,l+side*1.47,-.025,.15,.09,.018,.42,true);
 }
 return k.done();
}
function branchEntry(gold){
 const k=new Kit(),trim=gold?0xd1aa64:0xbbe2d1,body=gold?0x433347:0x718e95,accent=gold?0xffcb76:0xa9f7e5;
 for(const side of [-1,1]){
  const x=side*6.76;
  k.box(body,x,2.55,0,1.28,5.35,2.65)
   .box(trim,x,4.93,0,1.51,.47,2.9)
   .box(accent,side*6.1,2.84,.96,.1,2.64,.16,true)
   .box(trim,x,.15,0,1.91,.35,3.22);
 }
 if(gold){
  k.box(body,0,5.38,0,14.9,.91,2.45).box(accent,0,5.53,1.28,13.9,.082,.11,true);
  k.add(new T.TorusGeometry(1.17,.17,6,12),0xffcb76,0,6.62,1.39,0,0,true);
  k.add(new T.OctahedronGeometry(.84),0xf9bd61,0,6.62,1.39);
 }else{
  k.add(new T.TorusGeometry(6.73,.42,6,22,Math.PI),body,0,3.95,0);
  k.add(new T.TorusGeometry(6.73,.095,5,22,Math.PI),accent,0,3.95,.47,0,0,true);
  for(const x of [-3.2,-1.6,0,1.6,3.2])
   k.add(new T.OctahedronGeometry(x===0?.74:.38),trim,x,10.68-x*x*.081,.2);
 }
 return k.done();
}
function switchPalette(s,otherwise){
 if(!isSwitchback(s))return otherwise;
 return s.branch==='Gold Vault'?2:s.branch==='Cloud Ruins'?3:otherwise;
}
function softFallback(host){
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d');host.replaceChildren(canvas);
 return {engine:'2D compatibility',quality:'30 FPS mode',resize(){
  const w=host.clientWidth,h=host.clientHeight,d=Math.min(1.4,devicePixelRatio||1,Math.sqrt(570000/(w*h)));
  canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d);
 },draw(s,_frame,_active,_now,ghost){
  if(!c||!canvas.width)return;
  const w=canvas.width,h=canvas.height,p=P[switchPalette(s,realmAt(courseTime(s.t,isEndless(s))).palette)],x=w*.5,y=h*.37,route=isSwitchback(s)?routeFrame(s):null;
  const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#'+p.bg.toString(16).padStart(6,'0'));bg.addColorStop(1,'#101d31');c.fillStyle=bg;c.fillRect(0,0,w,h);
  const realm=realmAt(courseTime(s.t,isEndless(s)));
  if(realm.id==='cloud'||realm.id==='sea'){
   for(let i=0;i<16;i++){
    const side=i%2?-1:1,xx=x+side*w*(.13+rand(i+70)*.40),yy=y+h*(.08+rand(i+4)*.40);
    if(realm.id==='cloud'){
     c.fillStyle=i%2?'#d5f2f080':'#aed4df70';c.beginPath();c.ellipse(xx,yy,w*(.027+rand(i+91)*.073),h*.020,0,0,Math.PI*2);c.fill();
    } else {
     c.fillStyle=i%3?'#65e6f285':'#ae87ed95';c.beginPath();c.moveTo(xx,yy-h*.10);c.lineTo(xx-w*.026,yy);c.lineTo(xx+w*.029,yy);c.closePath();c.fill();
    }
   }
  }
  const beam=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
  c.strokeStyle='#'+p.edge.toString(16).padStart(6,'0');c.globalAlpha=.63;c.lineWidth=1.2;
  if(route){
   const path=(lane,dir,start,end)=>{
    c.beginPath();const out={};
    for(let d=start;d<=end;d+=1.5){
     route.project(d,lane,out,dir);
     const scale=1/(1+Math.max(-5,-out.z)/13),xx=x+out.x*w*.046*scale,yy=y+h*.46*scale;
     if(d===start)c.moveTo(xx,yy);else c.lineTo(xx,yy);
    }
    c.stroke();
   };
   for(const l of [-6.2,-1.82,1.82,6.2])path(l,route.dir,-4,100);
   if(route.bend.fork&&route.offset<0){
    c.strokeStyle='#eab779';for(const l of [-6.2,6.2])path(l,-route.dir,Math.max(0,-route.offset),100);
   }
   if(route.offset<0&&route.offset>-59){
    const scale=1/(1-route.offset/13),edge=w*.29*scale,yy=y+h*.46*scale;
    c.strokeStyle='#ffce85';c.lineWidth=3;beam(x-edge,yy,x+edge,yy);
   }
  }else{
   for(const f of [-1,-.34,.34,1])beam(x+f*w*.04,y,x+f*w*.54,h);
   for(let i=0;i<16;i++){const t=((i+1)/16+s.t*.36)%1,f=t*t;beam(x-w*.53*f,y+h*.77*f,x+w*.53*f,y+h*.77*f);}
  }
  c.globalAlpha=1;
  for(let i=s.next;i<s.next+10;i++){
   const r=waveAt(s,i);if(!r)break;const dt=r.at-s.t;if(dt>4.5)break;
   if(route&&(r.trick==='turn'||r.at>route.bend.at&&s.t<route.bend.at))break;
   const road=route?.project(runDistance(s,r.at)-runDistance(s,s.t),0,{});
   const d=road?1/(1+Math.max(0,-road.z)/13):1/(1+dt*3.1),yy=y+(h*.46)*d,sz=Math.max(3,w*.17*d),x=w*.5+(road?.x??0)*w*.046*d;
   for(const l of r.walls){
    c.fillStyle=r.shutter?'#ffb278':'#ff927a';
    const lift=r.shutter?Math.min(1,dt/1.25)*sz:0;
    c.fillRect(x+l*w*.22*d-sz*.5,yy-sz*.68-lift,sz,sz*.68);
   }
   if(r.shutter){c.strokeStyle='#b0ffd2';c.strokeRect(x+r.open*w*.22*d-sz*.5,yy-sz*.84,sz,sz*.84);}
   if(r.trick==='jump'||r.trick==='slide'){
    c.fillStyle=r.trick==='jump'?'#ffb869':'#b5bbff';c.fillRect(x-w*.31*d,yy-(r.trick==='slide'?sz*.84:2),w*.62*d,Math.max(1,sz*.16));
   }

   for(const l of r.cores){c.fillStyle=l===r.risk?'#ffcd76':'#b2ffdc';c.beginPath();c.arc(x+l*w*.22*d,yy-sz*.26,sz*.17,0,2*Math.PI);c.fill();}
  }
  const pose=relicPose(s),sx=x+s.x/LANE_WIDTH*w*.22,sy=h*.81-(pose.lift-pose.duck*.46)*h*.04;
  if(ghost){
   const gx=x+ghost.x/LANE_WIDTH*w*.20,gy=sy-h*.07;c.lineWidth=Math.max(1,w*.003);c.strokeStyle='#a9d9ff';
   c.globalAlpha=.64;c.beginPath();c.moveTo(gx,gy-11);c.lineTo(gx-17,gy+8);c.lineTo(gx+17,gy+8);c.closePath();c.stroke();c.globalAlpha=1;
  }
  c.fillStyle=s.phase?'#f9e2ac':'#a3ebff';c.beginPath();c.moveTo(sx,sy-12);c.lineTo(sx-20,sy+9);c.lineTo(sx+20,sy+9);c.closePath();c.fill();
 }};
}
export function buildView(host){
 let renderer;
 try{renderer=new T.WebGLRenderer({antialias:false,alpha:false,powerPreference:'default'});}
 catch{return softFallback(host);}
 host.replaceChildren(renderer.domElement);
 renderer.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(63,1,.15,253);
 const sky=atmosphere();scene.add(sky.mesh);
 scene.background=new T.Color(P[0].bg);scene.fog=new T.FogExp2(P[0].fog,.014);
 const templates=P.map((_,i)=>[stageTile(i,0),stageTile(i,1)]);
 const chunks=Array.from({length:COUNT},()=>{const m=templates[0][0].clone();scene.add(m);return m;});
 const road=makeRoad(roadBands),fork=makeRoad(forkBands);
 const junctionMark=new Kit().box(0x332940,0,.045,0,12.45,.14,1.15)
  .box(0xffce85,0,.13,0,11.7,.025,.18,true)
  .box(0xeec180,-6.12,1.12,0,.24,2.25,.31,true).box(0xeec180,6.12,1.12,0,.24,2.25,.31,true).done();
 scene.add(road,fork,junctionMark);
 const setThemes=[0,2,3],setTemplates=Object.fromEntries(setThemes.map(theme=>[theme,[switchSet(theme,0),switchSet(theme,1)]]));
 const sets=Array.from({length:5},()=>{const m=setTemplates[0][0].clone();m.visible=false;scene.add(m);return m;});
 const entries=[branchEntry(false),branchEntry(true)];
 entries.forEach(m=>{m.visible=false;scene.add(m);});
 const skies=vistas(),portals=P.map(gate);const skyMat=material.clone();skyMat.fog=false;skies.forEach(m=>{m.material=skyMat;scene.add(m);});portals.forEach(m=>scene.add(m));
 const dailyFinish=portals[2].clone();dailyFinish.visible=false;scene.add(dailyFinish);
 const ship=craft();scene.add(ship);
 const ghostShip=new T.Mesh(ship.geometry,new T.MeshBasicMaterial({color:0xa3d2ff,transparent:true,opacity:.32,wireframe:true,depthWrite:false}));
 ghostShip.visible=false;ghostShip.renderOrder=3;scene.add(ghostShip);
 const blockers=[0,1,2].map(i=>blockade(i)),obstacles=[blockers[0],blockers[1],blockers[2],blockers[0],blockers[1]],shutter=vaultShutter(),core=riftCore(),goldCore=riftCore(true);
 const openDoor=openShutter();
 const doors=Array.from({length:4},()=>{const m=openDoor.clone();m.visible=false;scene.add(m);return m;});
 const relicModels={jump:relicHazard('jump'),slide:relicHazard('slide')};
 const relicPool=Array.from({length:8},()=>{const m=relicModels.jump.clone();m.visible=false;scene.add(m);return m;});
 const obstaclePool=Array.from({length:12},()=>{const m=obstacles[0].clone();scene.add(m);return m;});
 const corePool=Array.from({length:10},()=>{const m=core.clone();scene.add(m);return m;});
 const trail=new T.Mesh(new T.ConeGeometry(.29,2.5,5).rotateX(Math.PI/2),new T.MeshBasicMaterial({color:0x78e4ff,transparent:true,opacity:.65,depthWrite:false}));
 const trails=[trail,trail.clone()];trails.forEach(m=>scene.add(m));
 const phaseShell=new T.Mesh(new T.IcosahedronGeometry(1.54,1).scale(1.58,.74,1.2),new T.MeshBasicMaterial({color:0x8cf3ff,wireframe:true,transparent:true,opacity:.42,depthWrite:false}));scene.add(phaseShell);
 const where=new T.Vector3(),graphics=createQuality(),crossingAt=P.map((_,i)=>REALMS.find(r=>r.palette===i)?.at??0);
 let activeZone=-1,lastPaint=0,width=0,height=0,ratio=0,bufW=0,bufH=0,cameraX=0,lastState=null,lastCamera=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let view;
 function buffer(){
  if(!width||!height)return;
  const next=graphics.buffer(width,height,devicePixelRatio||1);
  if(next===ratio&&width===bufW&&height===bufH)return;
  ratio=next;bufW=width;bufH=height;renderer.setDrawingBufferSize(width,height,ratio);
 }
 function resize(){
  width=host.clientWidth;height=host.clientHeight;
  if(width<1||height<1)return;
  buffer();
  const aspect=width/height;
  if(aspect!==cam.aspect){cam.aspect=aspect;cam.fov=aspect<.83?69:57;cam.updateProjectionMatrix();}
 }
 function zone(z){
  if(z===activeZone)return;
  activeZone=z;sky.set(z);scene.background.setHex(P[z].bg);scene.fog.color.setHex(P[z].fog);
  scene.fog.density=z===1?.009:.013;
  skies.forEach((m,i)=>m.visible=z===i);
 }
 const draw=(s,frame,active,now,ghost)=>{
  // Positive callback intervals include the launch countdown. Adapt there so
  // the first precision turn does not start at an overloaded rendering tier.
  // Idle, resize, and manual draws pass zero and may not alter the tier.
  if(graphics.sample(frame))buffer();
  if(frame>0&&graphics.tier.fps===30&&now-lastPaint<31)return;
  lastPaint=now;const endless=isEndless(s),realm=realmAt(courseTime(s.t,endless)),route=isSwitchback(s)?routeFrame(s):null;zone(switchPalette(s,realm.palette));
  const moved=runDistance(s,s.t);
  const tmp={};
  const place=(m,l,y,depth)=>{
   if(route){route.project(depth,l,tmp);m.position.set(tmp.x,y,tmp.z);m.rotation.y=-tmp.a;}
   else{m.position.set(l,y,-depth);m.rotation.y=0;}
  };
  road.visible=!!route;fork.visible=!!route&&route.bend.fork&&route.offset<0&&route.offset>-115;
  junctionMark.visible=!!route&&route.offset<0&&route.offset>-115;
  if(route){
   paintRoad(road,roadBands,route,ROAD_STEP,-ROAD_BACK,route.dir);
   if(fork.visible)paintRoad(fork,forkBands,route,.74,-route.offset+1.2,-route.dir);
   if(junctionMark.visible)place(junctionMark,0,0,-route.offset);
  }
  const theme=route?switchPalette(s,0):0,step=22,first=Math.floor(moved/step);
  let sceneCount=0;
  sets.forEach((m,i)=>{
   const n=first+i,depth=n*step+4-moved;
   m.visible=!!route&&depth>=-13&&depth<=104&&!(route.offset<0&&Math.abs(depth+route.offset)<12);
   if(!m.visible)return;
   const geometry=setTemplates[theme][n%2].geometry;
   if(m.geometry!==geometry)m.geometry=geometry;
   place(m,0,0,depth);sceneCount++;
  });
  let entryCount=0;
  entries.forEach((m,i)=>{
   const side=i===0?-1:1,depth=route?26-route.offset:Infinity;
   m.visible=!!route&&route.bend.fork&&depth<110&&depth>-8&&(route.offset<0||route.dir===side);
   if(m.visible){
    route.project(depth,0,tmp,side);m.position.set(tmp.x,0,tmp.z);m.rotation.y=-tmp.a;entryCount++;
   }
  });
  for(let i=0;i<chunks.length;i++){
   const m=chunks[i];m.visible=!route;if(route)continue;
   const n=i+Math.floor(moved/TILE),sec=realmAt(courseTime(runTimeAtDistance(s,n*TILE+5),endless)).palette;
   const geo=templates[sec][n%2].geometry;if(m.geometry!==geo)m.geometry=geo;m.position.z=-(n*TILE)+moved-5;
  }
  // Only the chase camera eases; steering and collision stay in fixed simulation time.
  if(lastState!==s||!active||reduced){cameraX=s.x;lastState=s;}
  else cameraX+=(s.x-cameraX)*(1-Math.exp(-Math.min(.085,Math.max(0,(now-lastCamera)/1000))*14));
  lastCamera=now;
  cam.position.set(cameraX*(cam.aspect<.85?.53:.36),3.55,7.45);
  where.set(cameraX*.35,.48,-19);
  cam.lookAt(where);
  if(route&&!reduced&&route.offset>0&&route.offset<19)cam.rotateZ(route.dir*.085*Math.sin(Math.PI*route.offset/19));
  sky.mesh.position.copy(cam.position);
  const lean=reduced?0:Math.max(-.32,Math.min(.32,(s.x-s.lane*LANE_WIDTH)*.20));
  const bob=active&&!reduced?Math.sin(s.t*4)*.042:0,pose=relicPose(s),shipY=.91+bob+pose.lift-pose.duck*.53;
  ship.position.set(s.x,shipY,0);ship.rotation.z=lean;
 ghostShip.visible=!!ghost;
 if(ghost){ghostShip.position.set(ghost.x,1.25,-1.9);ghostShip.material.opacity=ghost.phase?.64:.43;}
  trails.forEach((m,i)=>{m.position.set(s.x+(i?1:-1)*.91,shipY-.01,1.76);m.scale.y=1+(s.phase?.65:0);m.scale.z=(s.phase?1.36:1)+(!reduced?Math.sin(s.t*22)*.09:0);m.visible=!reduced;});
  phaseShell.position.copy(ship.position);phaseShell.rotation.y=s.t*.9;phaseShell.visible=s.phase>0;
  portals.forEach((m,i)=>{
   const dt=nextCrossing(crossingAt[i],s.t,endless);m.visible=!route&&dt>-.12&&dt<8;if(m.visible)m.position.z=moved-runDistance(s,s.t+dt);
  });
  dailyFinish.visible=isDaily(s)&&s.t>54;
  if(dailyFinish.visible)dailyFinish.position.z=moved-runDistance(s,60);
  let wi=0,ci=0,di=0,ri=0;
  for(let i=s.next;i<s.next+12;i++){
   const row=waveAt(s,i);if(!row||(route&&row.trick==='turn'))break;const ahead=row.at-s.t,depth=runDistance(s,row.at)-moved;if(ahead>7.4||depth>185)break;
   if((row.trick==='jump'||row.trick==='slide')&&ri<relicPool.length){
    const m=relicPool[ri++],geo=relicModels[row.trick].geometry;
    if(m.geometry!==geo)m.geometry=geo;
    m.visible=true;place(m,0,0,depth);
   }
   if(row.shutter&&di<doors.length){
    const door=doors[di++];door.visible=true;door.position.set(row.open*LANE_WIDTH,0,-depth);
   }
   const obstacleGeometry=row.shutter?shutter.geometry:obstacles[realmAt(courseTime(row.at,endless)).palette].geometry;
   for(const l of row.walls){
    if(wi>=obstaclePool.length)break;
    const m=obstaclePool[wi++];m.visible=true;if(m.geometry!==obstacleGeometry)m.geometry=obstacleGeometry;
    const lift=row.shutter?Math.min(1,Math.max(0,(ahead-.12)/1.25))*2.6:0;
    place(m,l*LANE_WIDTH,lift,depth);
   }
   for(const l of row.cores){const m=corePool[ci++];if(!m)break;m.visible=true;const geo=l===row.risk?goldCore.geometry:core.geometry;if(m.geometry!==geo)m.geometry=geo;place(m,l*LANE_WIDTH,.87+(reduced?0:Math.sin((i+s.t)*4)*.1),depth);m.rotation.y+=reduced?0:(s.t+i)*1.8;}
  }
  for(let i=ri;i<relicPool.length;i++)relicPool[i].visible=false;
  for(let i=di;i<doors.length;i++)doors[i].visible=false;
  for(let i=wi;i<obstaclePool.length;i++)obstaclePool[i].visible=false;
  for(let i=ci;i<corePool.length;i++)corePool[i].visible=false;
  renderer.render(scene,cam);
  if(view&&(!active||Math.floor(s.t*2)!==view.lastSample)){
   view.lastSample=Math.floor(s.t*2);
   host.dataset.pixels=String(renderer.domElement.width*renderer.domElement.height);
   host.dataset.drawCalls=String(renderer.info.render.calls);
   host.dataset.setPieces=String(sceneCount);
   host.dataset.branchGates=String(entryCount);
   host.dataset.trackTheme=theme===2?'vault':theme===3?'cloud':'rooftop';
   host.dataset.quality=view.quality;
   host.dataset.ghost=String(ghostShip.visible);
   host.dataset.shutters=String(di);
   host.dataset.realm=realm.id;
   host.dataset.portal=String(portals.some(m=>m.visible));
   host.dataset.relicHazards=String(ri);
  }
 };
 view={engine:'WebGL 3D',lastSample:-1,get quality(){return graphics.tier.label;},setQuality(p){graphics.change(p);buffer();},resize,draw};
 return view;
}
