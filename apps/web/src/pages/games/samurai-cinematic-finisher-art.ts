import {familyForm,forms} from './samurai-stage-three.ts';
import {paintThird} from './samurai-stage-three-art.ts';
import {fighterUltimate} from './samurai-fighter-ultimate.ts';
import type {FighterView} from './samurai-pixel-fighter.ts';
import {FINISHER_WINDOW,FINISHER_SCHOOLS,type FinisherWire} from './samurai-cinematic-finisher.ts';
import {havocUltimates} from './samurai-havoc-techniques.ts';

// Each contact gets an authored elemental silhouette, with the final pulse
// naturally escalating the presentation. Fades only; never obscures input UI.
const PALETTES={
 earth:['#fff0b0','#e9ae48','#87532d','#39271c'],
 water:['#e2ffff','#3de8ef','#2472e9','#0c3658'],
 air:['#eaffff','#70f0c5','#209cbe','#184764'],
 fire:['#fff8bc','#ff9937','#ff432c','#791f3d'],
 light:['#ffffff','#fff09a','#ffba35','#a65f24'],
 dark:['#f5caff','#c584ff','#6f3fd2','#1c1535'],
 necromancer:['#f0ffc8','#b7f375','#4cb08a','#153f34'],
 summoner:['#fff1ff','#ffb6ed','#bd74f4','#473584']
} as const;
type C=CanvasRenderingContext2D;
const TAU=Math.PI*2;
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
const ease=(p:number)=>1-(1-clamp(p))**3;
export function paintCinematicFinishers(c:C,wires:readonly FinisherWire[],floor:number,reduced:boolean,compact:boolean,elapsed=0,viewport?:{left:number;w:number;top:number;h:number},fighters:readonly FighterView[]=[]){
 for(const wire of wires.slice(0,2)){
  const [side,index,x,y,face,hits,damage,age]=wire,kind=FINISHER_SCHOOLS[index];if(!kind)continue;
  const t=age*10+Math.max(0,elapsed);if(t>=FINISHER_WINDOW)continue;
  const p=clamp(t/FINISHER_WINDOW),u=reduced?.54:ease(t/420),fade=clamp((FINISHER_WINDOW-t)/340),power=hits>1?1:0.8;
  const [core,bright,mid,dark]=PALETTES[kind];
  const r=(16+u*32)*power;
  c.save();c.translate(x,floor-y);c.globalAlpha=fade;c.lineCap='round';c.lineJoin='round';
  const line=(col:string,w:number)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke()};
  const ring=(rx:number,ry:number,dy:number,col:string,w=1,rot=0)=>{c.beginPath();c.ellipse(0,dy,Math.max(1,rx),Math.max(1,ry),rot,0,TAU);line(col,w)};
  const rays=(count:number,distance:number,dy:number,rotation:number)=>{
   for(let i=0;i<count;i++){
    const a=(i/count)*TAU+rotation,dx=Math.cos(a),dyv=Math.sin(a);
    c.beginPath();c.moveTo(dx*distance*.65,dy+dyv*distance*.27);c.lineTo(dx*distance,dy+dyv*distance*.47);line(i%2?bright:core,i%2?1:1.8)
   }
  };
  c.save();c.globalAlpha*=.55;ring(r*1.15,6+u*5,0,mid,3);ring(r,4+u*3,0,core,.8);c.restore();
  // Layered, hand-shaped paths. All world anchors come from confirmed hits.
  const form=fighters[side]?.stage3&&hits===havocUltimates[kind].pulses.length?familyForm(fighters[side]?.profile?.id,kind):null;
  if(form)paintThird(c,form,0,0,face,t,reduced,compact,true);
  else if(kind==='earth'){
   const n=compact?3:5;
   for(let i=0;i<n;i++){const k=i-(n-1)/2,px=k*12*power,h=(24+Math.cos(k)*20)*u+12;
    c.beginPath();c.moveTo(px-9,0);c.lineTo(px-6,-h*.75);c.lineTo(px+1,-h);c.lineTo(px+7,-h*.6);c.lineTo(px+9,0);c.closePath();c.fillStyle=dark;c.fill();line(bright,1.2);
    c.beginPath();c.moveTo(px+1,-h);c.lineTo(px,-h*.43);c.lineTo(px+7,-h*.6);line(core,1.2);
    c.beginPath();c.moveTo(px,0);c.lineTo(px*1.5,-4);c.lineTo(px*1.9+3,-1);line(mid,1.2);
   }
   c.beginPath();c.moveTo(-r,1);c.lineTo(-r*.5,-1);c.lineTo(-r*.25,4);c.lineTo(0,-2);c.lineTo(r*.35,3);c.lineTo(r,0);line(core,1.1);
  }else if(kind==='water'){
   // Arc of a translucent breaking wave, foamy spiral crest and spray.
   c.save();c.scale(face,1);
   for(let i=0;i<(compact?2:3);i++){const lift=36+u*25-i*7;
    c.beginPath();c.moveTo(-r,0-i);c.bezierCurveTo(-r*.8,-lift*.65,-r*.2,-lift,r*.24,-lift*.7);c.bezierCurveTo(r*.78,-lift*.48,r*.55,-lift*.1,r*.22,-lift*.23);c.quadraticCurveTo(r*.5,-lift*.7,r*.12,-lift*.56);c.quadraticCurveTo(-r*.18,-lift*.43,-r*.25,0);c.closePath();
    c.fillStyle=i===0?mid+'c8':bright+'60';c.fill();line(i%2?core:bright,i===0?2:1.2);
   }
   for(let i=0;i<(compact?5:11);i++){const a=i*2.39,px=r*.45*Math.cos(a),py=-12-u*34-8*Math.sin(a);c.fillStyle=i%2===0?core:bright;c.beginPath();c.ellipse(px,py,1.8+u,1.2+u*.6,a,0,TAU);c.fill();}
   c.restore();
  }else if(kind==='air'){
   for(let j=0;j<(compact?4:7);j++){const angle=(reduced?.2:p*8)+j*.75,rx=r*(.38+j*.095),h=j*(6+u*3);
    c.beginPath();c.ellipse(0,-3-h,rx,2.6+j*.3,angle*.17,angle,angle+4.5);line(mid,3);line(bright,1.6);line(core,.7);
   }
   for(const d of [-1,1]){c.beginPath();c.moveTo(0,-8);c.quadraticCurveTo(d*r*.75,-40-u*8,d*r,-53);c.quadraticCurveTo(d*r*.4,-22,0,-8);line(core,2)}
  }else if(kind==='fire'){
   // Solar Cataclysm's corona, incandescent wings and tapering ribbons.
   const sr=13+u*9;ring(sr,sr,-34,mid,6);ring(sr,sr,-34,bright,3);ring(sr*.7,sr*.7,-34,core,1.2);
   for(const d of [-1,1]){for(let j=0;j<(compact?2:4);j++){const h=39+u*15-j*4;
    c.beginPath();c.moveTo(d*2,-25);c.quadraticCurveTo(d*r*.65,-h-17,d*r*(.55+j*.14),-h*.65);c.quadraticCurveTo(d*r*.7,-h*.1,d*r*(.3+j*.09),-j*3);line(j%2?mid:bright,4-j*.6);line(core,.8);
   }}
   for(let i=0;i<(compact?6:12);i++){const a=i*TAU/(compact?6:12),rr=sr+5+u*8;c.beginPath();c.moveTo(Math.cos(a)*sr,-34+Math.sin(a)*sr);c.lineTo(Math.cos(a)*rr,-34+Math.sin(a)*rr);line(i%2?bright:core,1.25)}
  }else if(kind==='light'){
   // Celestial verdict: a tall faceted gate, radiant shaft and descending sigils.
   const h=58+u*27;
   c.beginPath();c.moveTo(-r*.35,2);c.lineTo(-r*.26,-h+14);c.lineTo(0,-h);c.lineTo(r*.26,-h+14);c.lineTo(r*.35,2);c.closePath();c.fillStyle=mid+'28';c.fill();line(bright,2.5);
   c.beginPath();c.moveTo(-4,-h+5);c.lineTo(4,-h+5);c.lineTo(8,-5);c.lineTo(0,1);c.lineTo(-8,-5);c.closePath();c.fillStyle=core+'d7';c.fill();
   ring(13+u*8,4,-h+7,core,1.5);ring(11+u*6,3,-h+7,bright,2);rays(compact?6:12,r*.85,-30,p*.7);
   c.beginPath();c.moveTo(-r*.75,-12);c.lineTo(r*.75,-12);line(core,1.5)
  }else if(kind==='dark'){
   // Event Horizon: a dark central eclipse and two lensing crescents.
   const rr=12+u*13;
   c.beginPath();c.arc(0,-32,rr,0,TAU);c.fillStyle=dark+'de';c.fill();line(mid,4);line(bright,.8);
   for(let i=0;i<(compact?2:4);i++){const a=(reduced?.3:p*4)+i*.61;
    c.beginPath();c.ellipse(0,-32,rr*1.63,7+i*1.5,a,a,a+Math.PI*1.45);line(mid,4-i*.35);line(bright,1.1);line(core,.6)
   }
   rays(compact?6:10,r,-32,-p*.8);
  }else if(kind==='necromancer'){
   // Grave Sovereign: stylized spectral king emerging from a shattered seal.
   const h=28+u*35;
   c.beginPath();c.moveTo(-21,-8);c.quadraticCurveTo(-24,-h*.8,-12,-h);c.lineTo(-4,-h-7);c.lineTo(0,-h-2);c.lineTo(6,-h-7);c.lineTo(13,-h);c.quadraticCurveTo(25,-h*.6,21,-8);c.closePath();c.fillStyle=dark+'d6';c.fill();line(bright,1.7);
   c.beginPath();c.moveTo(-12,-h+6);c.quadraticCurveTo(0,-h-1,12,-h+6);c.lineTo(10,-h+19);c.lineTo(4,-h+24);c.lineTo(-4,-h+24);c.lineTo(-10,-h+19);c.closePath();c.fillStyle=bright+'b8';c.fill();line(core,.9);
   for(const d of [-1,1]){c.beginPath();c.ellipse(d*5.5,-h+11,2.6,3.7,d*.3,0,TAU);c.fillStyle=dark;c.fill();}
   for(let k=-1;k<=1;k++){c.beginPath();c.moveTo(k*3,-h+17);c.lineTo(k*3,-h+21);line(dark,.8)}
   c.beginPath();c.moveTo(18,-13);c.quadraticCurveTo(19,-h*.65,37,-h*.74);c.quadraticCurveTo(10,-h*.9,10,-h*.4);line(mid,4);line(core,1.1);
   ring(25+u*8,5,0,bright,1.5);
  }else{
   // Astral Legion: a constellation of spirits orbiting the confirmed contact.
   const n=compact?3:6;
   for(let i=0;i<n;i++){const a=i*TAU/n+(reduced?.4:p*2.1),px=Math.cos(a)*r*.82,py=-30+Math.sin(a)*17;
    c.beginPath();c.moveTo(px-7,py+9);c.quadraticCurveTo(px-12,py-13,px,py-18);c.quadraticCurveTo(px+12,py-13,px+7,py+9);c.quadraticCurveTo(px,py+15,px-7,py+9);c.fillStyle=mid+'b8';c.fill();line(bright,1.3);
    c.beginPath();c.moveTo(px-4,py-4);c.lineTo(px-2,py-2);c.moveTo(px+2,py-2);c.lineTo(px+4,py-4);line(core,1.4);
    c.beginPath();c.moveTo(px,py+9);c.quadraticCurveTo(px+Math.cos(a)*9,py+17,px-Math.cos(a)*9,py+24);line(bright,1.7);
   }
   ring(r*.74,16,-29,bright,1.25,.1);ring(r*.56,12,-29,core,.7,-.1);
  }
  paintReceipt(c,wire,floor,fade,u,viewport,fighters,wires.length);
  c.restore();
 }
}

// Stable, bounded text textures. Keep receipts sharp even when the FX layer
// uses a lower render resolution. Recreate only when text or width changes.
type Camera={left:number;w:number;top:number;h:number};
const labelCache=new Map<string,HTMLCanvasElement>(),MAX_RECEIPTS=32;
function inkReceipt(c:C,title:string,schoolTitle:string,receipt:string,width:number,x:number,y:number,core:string,bright:string){
 c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 c.font='bold 9px monospace';c.lineWidth=3.2;c.strokeStyle='#0b1224';c.strokeText(title,x,y,width);c.fillStyle=core;c.fillText(title,x,y,width);
 c.font='bold 7px monospace';c.lineWidth=2.2;c.strokeText(schoolTitle,x,y+11,width);c.fillStyle=bright;c.fillText(schoolTitle,x,y+11,width);
 c.strokeText(receipt,x,y+21,width);c.fillStyle=core;c.fillText(receipt,x,y+21,width);
}
function paintReceipt(c:C,wire:FinisherWire,floor:number,fade:number,u:number,viewport:Camera|undefined,fighters:readonly FighterView[],count:number){
 const [side,index,x,y,,hits,damage]=wire,kind=FINISHER_SCHOOLS[index];if(!kind)return;
 const form=fighters[side]?.stage3&&hits===havocUltimates[kind].pulses.length?familyForm(fighters[side]?.profile?.id,kind):null;
 const [core,bright]=PALETTES[kind],title=form?'III · '+forms[form].name:fighterUltimate(fighters[side]?.profile).name,schoolTitle=havocUltimates[kind].name;
 const receipt='P'+(side+1)+' • '+hits+' HIT'+(hits===1?'':'S')+' • '+damage+' DMG';
 const half=Math.min((viewport?.w??384)/2-4,Math.max(title.length*2.9,schoolTitle.length*2.3,receipt.length*2.2)+4);
 const offsetX=viewport?clamp(x,viewport.left+half,viewport.left+viewport.w-half)-x:0;
 const offsetY=viewport?clamp(-viewport.top-(floor-y)+23+(count>1?side*31:0),-viewport.top-(floor-y)+9,viewport.h-viewport.top-(floor-y)-35):-75-u*8;
 const width=Math.max(1,Math.floor(half*2-2)),tx=offsetX,ty=offsetY;
 c.save();c.globalAlpha=fade;
 if(typeof document!=='undefined'){
  const key=[title,schoolTitle,receipt,width,core,bright].join('|');let surface=labelCache.get(key);
  const w=width+8,h=38,res=3;
  if(!surface){
   const next=document.createElement('canvas');next.width=w*res;next.height=h*res;const ctx=next.getContext('2d');
   if(ctx){ctx.scale(res,res);inkReceipt(ctx,title,schoolTitle,receipt,width,w/2,8,core,bright);
    if(labelCache.size>=MAX_RECEIPTS)labelCache.delete(labelCache.keys().next().value!);labelCache.set(key,next);surface=next;}
  }
  if(surface)c.drawImage(surface,tx-w/2,ty-8,w,h);
  else inkReceipt(c,title,schoolTitle,receipt,width,tx,ty,core,bright);
 }else inkReceipt(c,title,schoolTitle,receipt,width,tx,ty,core,bright);
 c.restore();
}
