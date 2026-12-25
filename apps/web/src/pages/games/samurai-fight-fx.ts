import {drawBurst,type Burst} from './samurai-breakout.ts';
import {paintCachedGlow} from './samurai-fx-cache.ts';
import type {DirectionalImpact} from './samurai-directional-arts';
export type ImpactKind='strike'|'heavy'|'guard'|'perfect'|'counter'|'aura'|'wave';
export type PhysicalHit='high-hand'|'low-hand'|'high-kick'|'low-kick';
// Compact, validated, host-authored contact. Integer arena coordinates represent
// the contact BEFORE knockback, not the post-hit character location.
export type PhysicalContact=[x:number,y:number,face:1|-1,shape:PhysicalHit];
export const physicalHit=(height:string,kick:boolean):PhysicalHit=>height==='low'?(kick?'low-kick':'low-hand'):(kick?'high-kick':'high-hand');
export function basicImpact(move:string):PhysicalHit|undefined{
 switch(move){
  case 'quick':return 'high-hand';
  case 'heavy':return 'high-kick';
  case 'low-strike':return 'low-hand';
  case 'low-kick':return 'low-kick';
 }
}
const contactHeights={'high-hand':27,'high-kick':25,'low-hand':13,'low-kick':6};
export const impactHeight=(shape:PhysicalHit)=>contactHeights[shape];
export type StageImpact={burst?:Burst;x:number;y:number;start:number;power:number;kind:ImpactKind;face?:number;art?:DirectionalImpact;physical?:PhysicalHit};
const bounded=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const output:Record<ImpactKind,{ink:string;core:string;life:number;rays:number;kick:number}>={
 strike:{ink:'#f5a655',core:'#ffe8b9',life:235,rays:6,kick:0},
 heavy:{ink:'#ff9e5a',core:'#fff1c6',life:340,rays:10,kick:2.4},
 guard:{ink:'#8bdfdd',core:'#d8fff0',life:245,rays:5,kick:0},
 perfect:{ink:'#55efd4',core:'#dcfff5',life:380,rays:10,kick:1.65},
 counter:{ink:'#ff9d63',core:'#fff8c8',life:360,rays:11,kick:2.8},
 aura:{ink:'#b78eff',core:'#fff0c9',life:420,rays:12,kick:2.4},
 wave:{ink:'#c69af4',core:'#f8dfff',life:400,rays:10,kick:1.3}
};

export function dashStep(distance:number,from:number,to:number){
 const progress=(p:number)=>1-Math.pow(1-bounded(p,0,1),1.65);
 return distance*(progress(to)-progress(from));
}
export function impactCamera(effects:readonly StageImpact[],now:number,reduced:boolean):readonly[number,number]{
 if(reduced)return [0,0];
 for(let i=effects.length-1;i>=0;i--){
  const fx=effects[i]!,age=now-fx.start,amount=output[fx.kind].kick;
  if(age<0||age>=140||!amount)continue;
  // A single recoil and small return. Do not rotate, zoom or shake repeatedly.
  const p=age/140,force=amount*(1-p)*(p<.58?1-p*1.7:-(p-.58)*.65);
  return [Math.round(bounded(force*(fx.face??1),-3,3)),Math.round(bounded(force*.44,-2,2))];
 }
 return [0,0];
}
export function paintStageImpact(c:CanvasRenderingContext2D,fx:StageImpact,t:number,reduced:boolean,compact=false){
 const look=output[fx.kind],age=t-fx.start;
 if(fx.burst&&!reduced)drawBurst(c,fx.burst,fx.x,fx.y,fx.face??1,age,compact);
 if(age<0||age>=look.life)return;
 const p=age/look.life,face=fx.face??1,fade=1-p;
 const scale=(reduced?10:7+Math.sqrt(p)*29)*fx.power;
 if(fx.physical&&fx.kind!=='guard'&&fx.kind!=='perfect'&&!reduced){
  paintPhysicalImpact(c,fx,fx.physical,p,face,compact);
  return;
 }
 const shield=fx.kind==='guard'||fx.kind==='perfect',big=fx.kind==='heavy'||fx.kind==='counter'||fx.kind==='aura'||fx.kind==='wave';
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));
 c.globalAlpha=fade*(reduced?.53:.82);
 c.lineWidth=big?2:1;c.strokeStyle=look.ink;
 c.beginPath();
 c.ellipse(0,0,scale*(shield?.75:1.28),scale*(shield?1.28:.48),shield?-.12*face:0,0,Math.PI*2);c.stroke();
 if(!reduced){
  if(shield||big){
   c.globalAlpha=fade*.48;c.lineWidth=1;c.strokeStyle=look.core;
   c.beginPath();c.ellipse(0,0,scale*(shield?.6:.98),scale*(shield?1.04:.34),shield?-.12*face:0,0,Math.PI*2);c.stroke();
  }
  // Use stable ray angles instead of allocating particles or randomizing per frame.
  for(let i=0;i<look.rays;i+=compact?2:1){
   const a=(i+.35*(i%2))*Math.PI*2/look.rays,dx=Math.cos(a),dy=Math.sin(a);
   const end=scale*(.64+(i%4)*.20),beg=end*(.46+p*.28);
   c.globalAlpha=fade*(i%2?.68:.90);c.strokeStyle=i%3?look.ink:look.core;c.lineWidth=i%3?1:2;
   c.beginPath();c.moveTo(Math.round(dx*beg),Math.round(dy*beg*.68));c.lineTo(Math.round(dx*end),Math.round(dy*end*.68));c.stroke();
  }
  // Contact-centred slash/air trails. A new art has a unique shape rather than a
  // generic ring, with bounded geometry and no per-frame particle allocation.
  if(fx.art){
   const sweep=fx.art==='heel',upper=fx.art==='uppercut',s=Math.max(9,scale);
   c.globalAlpha=fade*.86;c.lineWidth=2.5;c.strokeStyle=upper?'#d6edff':sweep?'#ffd485':'#a1fff0';
   c.beginPath();
   if(upper){c.moveTo(-s*.58*face,s*.75);c.quadraticCurveTo(s*.55*face,-s*.12,s*.35*face,-s*1.55);}
   else if(sweep){c.moveTo(-s*1.28*face,s*.4);c.quadraticCurveTo(s*.85*face,-s*.95,s*1.35*face,-s*.15);}
   else{c.moveTo(-s*1.35*face,s*.13);c.lineTo(s*1.2*face,-s*.28);}
   c.stroke();c.strokeStyle='#fff6d6';c.lineWidth=1;c.globalAlpha=fade*.75;c.stroke();
   for(let i=0;i<8;i++){const x=(i%4-1.5)*s*.7,y=(i<4?-1:1)*(s*.15+p*15)+(upper?-s*.45:0);c.globalAlpha=fade*.8;c.fillStyle=i%2?look.core:look.ink;c.fillRect(Math.round(x*face),Math.round(y),2+i%2,2);}
  }
  if(!shield&&p<.37){
   c.globalAlpha=(1-p/.37)*.66;c.strokeStyle=look.core;c.lineWidth=big?2:1;
   c.beginPath();c.moveTo(-scale*.77*face,scale*.48);c.quadraticCurveTo(scale*.64*face,scale*.16,scale*.84*face,-scale*.61);c.stroke();
  }
 }
 c.restore();
}

// A fast, directional contact flash followed by a distinct silhouette and
// slower debris. The art is bounded, deterministic and anchored to the real hit.
function paintPhysicalImpact(c:CanvasRenderingContext2D,fx:StageImpact,shape:PhysicalHit,p:number,face:number,compact:boolean){
 const kick=shape.endsWith('kick'),low=shape.startsWith('low'),fade=1-p;
 const power=Math.max(.65,Math.min(1.65,fx.power)),r=(11+Math.sqrt(p)*28)*power*(kick?1.15:.88);
 const core=low?'#efffff':'#fffdf0',ink=low?(kick?'#53d3ff':'#8fffdf'):(kick?'#ffad47':'#fff2a2'),edge=low?'#2878e0':'#ee4d22';
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(face,1);c.lineCap='round';c.lineJoin='round';
 // Secondary motion runs off the same contact clock, including in replays.
 if(!compact){
  c.globalAlpha=fade*fade*.88;
  c.lineWidth=1.2;c.strokeStyle=ink;c.beginPath();
  if(shape==='high-hand'){
   const x=r*(.34+p);
   c.ellipse(x,0,r*.26,r*.79,-.14,0,Math.PI*2);
   c.moveTo(x-r,0);c.lineTo(x+r*.65,0);
  }else if(shape==='high-kick'){
   for(const k of [1,1.21]){
    c.moveTo(-r*k,r*.57);c.quadraticCurveTo(r*k*.92,r*.07,r*k*.42,-r*1.23);
   }
  }else if(shape==='low-hand'){
   for(const k of [-1,0,1]){
    c.moveTo(-r*1.4,k*6);c.quadraticCurveTo(-r*.17,k*2,r*1.24,k*8-3);
   }
  }else{
   for(const k of [-1,1]){
    c.moveTo(0,5);c.lineTo(r*.45*k,4);c.lineTo(r*.54*k,6);c.lineTo(r*k,5);
   }
   c.fillStyle=ink;
   for(let i=0;i<7;i++){
    const x=(i%3===0?-1:1)*r*(.33+i*.16),y=4-(6+i*2)*4*p*fade;
    c.fillRect(Math.round(x),Math.round(y),2,1+i%2);
   }
  }
  c.stroke();
 }
 // Forward silhouettes: chest burst / compact body thrust / high heel
 // crescent / long low sweeping fan. Never paint the same circle four times.
 function path(){
  c.beginPath();
  if(fx.art==='uppercut'){c.moveTo(-r*.58,r*.7);c.quadraticCurveTo(r*.67,r*.03,r*.35,-r*1.4);c.quadraticCurveTo(r*.06,-r*.03,-r*.58,r*.7);c.closePath();}
  else if(fx.art==='fade'){c.moveTo(-r*.92,-r*.22);c.lineTo(r*.05,-r*.38);c.lineTo(r*1.12,0);c.lineTo(r*.05,r*.33);c.closePath();}
  else if(shape==='high-hand'){c.moveTo(-r*.47,0);c.lineTo(r*.68,-r*.55);c.lineTo(r*.4,-r*.12);c.lineTo(r*1.12,-r*.02);c.lineTo(r*.4,r*.18);c.lineTo(r*.66,r*.5);c.closePath();}
  else if(shape==='low-hand'){c.moveTo(-r*.64,-r*.18);c.quadraticCurveTo(r*.12,-r*.43,r*1.12,-r*.09);c.quadraticCurveTo(r*.46,r*.34,-r*.64,r*.14);c.closePath();}
  else if(shape==='high-kick'){c.moveTo(-r*.78,r*.69);c.quadraticCurveTo(r*.97,r*.14,r*.61,-r*1.0);c.quadraticCurveTo(r*.25,-r*.04,-r*.78,r*.69);c.closePath();}
  else{c.moveTo(-r*.91,r*.21);c.quadraticCurveTo(r*.5,-r*.62,r*1.15,r*.12);c.quadraticCurveTo(r*.18,-r*.18,-r*.91,r*.21);c.closePath();}
 }
 // One cached bloom at the real contact. Keep the readable core and exact
 // attack-specific outline at every quality; no full-screen white flashes.
 c.globalAlpha=fade*.72;
 paintCachedGlow(c,r*.12,0,r*1.40,core+'b0',edge+'62',edge+'00',.32);
 path();
 c.globalAlpha=fade*.52;c.fillStyle=edge;c.fill();
 c.globalAlpha=fade*.34;c.strokeStyle=edge;c.lineWidth=kick?6:4;c.stroke();
 c.globalAlpha=fade*.88;c.strokeStyle=ink;c.lineWidth=kick?3:2;c.stroke();
 c.globalAlpha=fade*.95;c.strokeStyle=core;c.lineWidth=1;c.stroke();
 // Flash is brief, not an extra hit. All rays point from the impact.
 if(p<.30){
  const q=1-p/.30;c.globalAlpha=q*.93;c.fillStyle=core;
  c.beginPath();c.moveTo(-r*.32,0);c.lineTo(0,-r*(low?.20:.42));c.lineTo(r*.46,0);c.lineTo(0,r*(low?.20:.42));c.closePath();c.fill();
 }
 // Extended pressure streak follows the real hit orientation. Heavy kicks
 // create a broad crescent wake; compact punches emit a narrow thrust.
 if(p<.65){
  c.globalAlpha=fade*.68;c.strokeStyle=ink;c.lineWidth=kick?1.8:1.3;c.beginPath();
  c.moveTo(-r*.7,low?r*.4:r*.25);
  if(kick)c.quadraticCurveTo(r*.25,low?-r*.25:-r*.72,r*1.46,low?r*.13:-r*.30);
  else c.lineTo(r*1.40,low?r*.02:-r*.12);
  c.stroke();
 }
 const count=kick?12:8;
 for(let i=0;i<count;i+=compact?2:1){
  const u=(i/(count-1)-.5),len=r*(.45+(i%4)*.17),dx=r*(.20+p*.66)+len,dy=u*r*(low?.63:1.45)+(shape==='high-kick'?-p*r*.30:0);
  c.globalAlpha=fade*(i%2?.81:.52);c.strokeStyle=i%3===0?core:ink;c.lineWidth=i%4===0?1.7:.8;
  c.beginPath();c.moveTo(dx*.44,dy*.54);c.lineTo(dx,dy);c.stroke();
  if(kick&&i%2===0){c.fillStyle=edge;c.fillRect(dx+2,dy,1.8,1.8);}
 }
 c.restore();
}
