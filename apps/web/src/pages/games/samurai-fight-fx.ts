import type {DirectionalImpact} from './samurai-directional-arts';
export type ImpactKind='strike'|'heavy'|'guard'|'perfect'|'counter'|'aura'|'wave';
export type StageImpact={x:number;y:number;start:number;power:number;kind:ImpactKind;face?:number;art?:DirectionalImpact};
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
export function paintStageImpact(c:CanvasRenderingContext2D,fx:StageImpact,t:number,reduced:boolean){
 const look=output[fx.kind],age=t-fx.start;
 if(age<0||age>=look.life)return;
 const p=age/look.life,face=fx.face??1,fade=1-p;
 const scale=(reduced?10:7+Math.sqrt(p)*29)*fx.power;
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
  for(let i=0;i<look.rays;i++){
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
