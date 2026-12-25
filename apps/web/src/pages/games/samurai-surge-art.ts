import {disciplines,type DisciplineFx} from './samurai-disciplines';
import type {StageImpact} from './samurai-fight-fx';
const PI=Math.PI,TAU=PI*2;
// Recovered from Astra's Surge direction, but shares the existing stage
// camera and raster. No extra compositing canvas, timers, allocations,
// physics, hitboxes or network messages. Only recent canonical FX records.
function arc(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,angle:number,from=0,to=TAU){c.beginPath();c.ellipse(x,y,rx,ry,angle,from,to);c.stroke();}
function shard(c:CanvasRenderingContext2D,ink:string,x:number,y:number,tx:number,ty:number,w:number){
 const dx=tx-x,dy=ty-y,len=Math.max(1,Math.hypot(dx,dy)),nx=-dy/len*w,ny=dx/len*w;
 c.fillStyle=ink;c.beginPath();c.moveTo(x+nx,y+ny);c.lineTo(tx,ty);c.lineTo(x-nx,y-ny);c.closePath();c.fill();
}
function crest(c:CanvasRenderingContext2D,f:DisciplineFx,age:number,detail:boolean){
 const p=age/620,u=1-(1-p)**3,life=Math.sin(PI*p)**.8,{color,edge}=disciplines[f.kind];
 const dark=f.kind==='dark'||f.kind==='necromancer',wings=f.kind==='air'||f.kind==='light',beast=f.kind==='fire'||f.kind==='summoner';
 const scale=(f.ultimate?1.05:.78)*(.65+.35*u),height=24+24*u;
 c.save();c.translate(f.x+f.face*(u*8-4),f.y-42-height*.36);c.scale(f.face*scale,scale);c.globalAlpha=life*.63;c.lineJoin='round';c.lineCap='round';
 c.strokeStyle=edge;c.lineWidth=.9;arc(c,0,-5,20+u*9,22+u*9,p*.8,p,TAU-0.3);
 for(const sign of [-1,1]){
  c.save();c.scale(sign,1);
  const count=detail?5:3;
  for(let i=0;i<count;i++){
   const f0=i/Math.max(1,count-1),reach=(wings?48:dark?25:beast?38:30)*(1-.27*f0),rise=(wings?-35:dark?-40:beast?-28:-19)+f0*34;
   // Negative space protects the fighter silhouette; the crest is behind it.
   shard(c,'#10152b',7,-8+f0*17,reach,rise,3.3);shard(c,i%2?edge:color,9,-7+f0*17,reach-1,rise,1.45);
  }
  c.strokeStyle=color;c.lineWidth=1.1;
  switch(f.kind){
   case 'earth':shard(c,'#513a2d',15,17,26,-26,6);shard(c,edge,16,16,26,-26,1.5);break;
   case 'water':arc(c,20,5,19,14,-.65,-2+p*2,1.5+p*2);break;
   case 'air':arc(c,24,-4,28,7,-.28,-2+p*4,1.4+p*4);break;
   case 'fire':c.beginPath();c.moveTo(5,7);c.quadraticCurveTo(36,12,33,-25);c.quadraticCurveTo(21,-13,17,-26);c.stroke();break;
   case 'light':shard(c,edge,12,4,33,-30,2);arc(c,13,-17,8,8,0);break;
   case 'dark':arc(c,19,0,11,24,-.52,p*4,p*4+4);break;
   case 'necromancer':shard(c,edge,6,3,13,21,2);break;
   case 'summoner':arc(c,20,-9,7,7,p,0,TAU);shard(c,edge,18,-9,27,-27,1.5);break;
  }
  c.restore();
 }
 // Distinct apparition mask, never overwrites the existing character head.
 c.fillStyle='#0b1424';c.beginPath();c.moveTo(0,-24);c.lineTo(13,-14);c.lineTo(14,1);c.lineTo(0,13);c.lineTo(-14,1);c.lineTo(-13,-14);c.closePath();c.fill();
 c.strokeStyle=edge;c.lineWidth=1;c.stroke();
 for(const sign of [-1,1]){c.save();c.scale(sign,1);shard(c,color,2,-6,12,-11,2.2);shard(c,'#fff8e7',2,-5,10,-9,.9);c.restore();}
 shard(c,edge,0,-16,0,-26,2);shard(c,color,0,9,0,15,2);c.restore();
}
export function paintSurgeCrests(c:CanvasRenderingContext2D,fx:readonly DisciplineFx[],t:number,detail:boolean){
 let painted=0;for(let i=fx.length-1;i>=0&&painted<(detail?2:1);i--){const f=fx[i]!,age=t-f.at;
  if(f.impact||f.art?.resolved||f.art?.clash||f.art?.steam||age<0||age>=620||!(f.ultimate||f.art?.slot===9||f.kind==='necromancer'||f.kind==='summoner'))continue;
  crest(c,f,age,detail);painted++;
 }return painted;
}
export function paintSurgeContacts(c:CanvasRenderingContext2D,effects:readonly StageImpact[],t:number,detail:boolean){
 let painted=0;for(let i=effects.length-1;i>=0&&painted<(detail?2:1);i--){const f=effects[i]!,age=t-f.start;
  // Only confirmed physical contact. A blocked/missed/anticipation frame
  // cannot produce the additional strike streaks.
  if(!f.physical||f.kind==='guard'||f.kind==='perfect'||age<0||age>=250)continue;
  const p=age/250,u=1-(1-p)**3,low=f.physical.startsWith('low'),kick=f.physical.endsWith('kick'),face=f.face??1;
  const color=low?'#8fe9ee':'#ff9d43',edge=low?'#e5fffa':'#fff3c4';
  c.save();c.translate(f.x,f.y);c.scale(face,1);c.globalAlpha=(1-p)*.5;c.strokeStyle=color;c.lineWidth=kick?1.6:.9;
  const r=(kick?36:23)*u+3;arc(c,0,0,r,low?5:8,low?.12:-.32,-1.8,1.7);
  c.strokeStyle=edge;c.lineWidth=.7;arc(c,0,0,r*.79,low?3.5:5,low?.12:-.32,-1.5,1.3);
  for(let j=0;j<(detail?6:3);j++){
   const a=(j%2?-1:1)*(.18+j*.17),d=r*(.58+(j%3)*.14),x=Math.cos(a)*d,y=Math.sin(a)*d;
   shard(c,j%3?edge:color,x,y,x+Math.cos(a)*7*(1-p),y+Math.sin(a)*7*(1-p),.85);
  }
  c.restore();painted++;
 }return painted;
}
