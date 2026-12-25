import {paintCachedGlow} from './samurai-fx-cache.ts';
// Horizontal positions use arena coordinates. Heights are measured above the floor.
import type {Discipline} from './samurai-disciplines';
type Body={x:number,y:number}
type Zone=Body & {rx:number,ry:number,start:number,end:number,index:number}
export const arts={
 fire:['Fireball','Fire Wheel','Fire Spin'],water:['Ice Wall','Ice Spikes','Ice Kick'],
 air:['Air Blade','Needle Spray'],earth:['Vine Whip','Ice Spikes'],
 light:['Thunder Strike','Thunderbolt','Thunderstorm'],dark:['Thunderbolt','Air Blade'],
 necromancer:['Vine Whip','Thunderstorm'],summoner:['Needle Spray','Fire Wheel']
} as const
// These are upgrades of existing learned nodes, not a separate menu or save tree.
// Their original passive modifiers, unlocks, cost and cooldown are retained.
const nodes:Partial<Record<Discipline,Record<number,Art>>>={
 fire:{2:'Fire Wheel',6:'Fireball',7:'Fire Spin'},
 water:{0:'Ice Wall',2:'Ice Spikes',4:'Ice Kick'},
 air:{1:'Air Blade',8:'Needle Spray'},earth:{2:'Vine Whip'},
 light:{3:'Thunder Strike',5:'Thunderbolt',8:'Thunderstorm'},
};
export const arsenalArt=(school:Discipline,slot:number):Art|undefined=>nodes[school]?.[slot];
export const arsenalNodes=nodes;
// Number of independent damage contacts per authored move. Ice Spikes
// has seven erupting regions but one shared damage contact, preserving balance. The
// consumed mask is replicated with FX, never used to award a second hit.
export const arsenalPulseCount=(name:Art)=>name==='Needle Spray'?5:name==='Fire Spin'||name==='Thunderstorm'?3:1;
export const arsenalTips:Record<Art,string>={
 Fireball:'Launch a fireball. Duck, jump or intercept it with Ice Wall.',
 'Fire Wheel':'Roll a low flame wheel across the ground; jump over it.',
 'Fire Spin':'Three close spinning flame strikes. Guard low first, then high; the last hit launches.',
 'Air Blade':'Launch a wind crescent that lifts the rival on contact.',
 'Vine Whip':'Extend a vine and pull the rival toward you.',
 'Thunder Strike':'Mark a position, then strike it from above.',
 Thunderbolt:'Fire a narrow lightning beam; duck or jump clear.',
 Thunderstorm:'Three delayed lightning strikes at different fixed positions.',
 'Needle Spray':'Fire five staggered needles across high and low lanes.',
 'Ice Wall':'Raise a low temporary barrier that blocks ground movement; low guard or jump over it.',
 'Ice Spikes':'Erupt seven sequential ground spikes; launch a grounded rival.',
 'Ice Kick':'Sweep a freezing kick in front of your fighter, with long stagger.'
};
export type Art=typeof arts[keyof typeof arts][number]
type Spec=[cost:number,color:string,duration:number,damage:number,push:number,lift:number,stun:number]
export const specs:Record<Art,Spec>={
 Fireball:[16,'#ff6927',680,8,22,42,235],
 'Fire Wheel':[21,'#ffad21',860,10,27,82,240],
 'Fire Spin':[24,'#ff4728',640,4,5,0,150],
 'Air Blade':[16,'#59ffcf',560,7,11,155,190],
 'Vine Whip':[18,'#8de93f',510,7,-39,0,295],
 'Thunder Strike':[20,'#ffce33',535,10,5,0,360],
 Thunderbolt:[17,'#53caff',385,7,29,0,205],
 Thunderstorm:[34,'#be86ff',1160,5,6,0,165],
 'Needle Spray':[19,'#ff75ab',695,2,3,0,90],
 'Ice Wall':[23,'#78eaff',1480,6,13,58,155],
 'Ice Spikes':[22,'#56afff',820,9,9,175,195],
 'Ice Kick':[15,'#9facff',465,8,13,0,410]
}
export type Strike={name:Art,at:number,x:number,y:number,d:number,mark:number,zones:Zone[],hits:(Body&{time:number;face:1|-1})[],blockedSide:number;casterSide:number}
export function castArt(name:Art,at:number,a:Body,b:Body):Strike{
 return {name,at,x:a.x,y:a.y,d:b.x>=a.x?1:-1,mark:a.x+Math.min(130,Math.abs(b.x-a.x))*(b.x>=a.x?1:-1),zones:[],hits:[],blockedSide:0,casterSide:-1}
}
const cap=(v:number)=>Math.min(1,Math.max(0,v))
const storm=[0,-26,19]
// Astra's directional guard correction, using our single learned-art engine.
// The broad painted outline is not the guard lane.
export function authoredLane(name:Art,index:number,height:number):'low'|'high'|'any'{
 if(name==='Fire Wheel'||name==='Ice Wall'||name==='Ice Spikes')return 'low';
 if(name==='Fire Spin')return index===0&&height<=14?'low':'high';
 if(name==='Needle Spray')return height<=17?'low':'high';
 return name==='Thunder Strike'||name==='Thunderstorm'?'any':'high';
}
export function authoredContactFace(name:Art,castFace:number,casterX:number,rivalX:number):1|-1{
 const direction=name==='Fire Spin'||name==='Thunder Strike'||name==='Thunderstorm'?Math.sign(rivalX-casterX)||castFace:castFace;
 return direction<0?-1:1;
}
const wallOffset=24,wallRise=94,wallEnd=1290
const fireStart=80,fireEnd=610,fireLead=12,fireSpeed=.35,fireRadius=8
// Intersect the travel interval with the active wall interval so a long
// render frame cannot skip a clash or let a late wall catch a passed shot.
export function steamContact(ball:Strike,wall:Strike,now:number,rival:Body,previous=ball.at){
 if(ball.name!=='Fireball'||wall.name!=='Ice Wall'||ball.hits[0])return null
 const y=ball.y+28
 if(y-fireRadius>41)return null
 const wx=wall.x+wall.d*wallOffset,along=(wx-ball.x)*ball.d
 const radius=10+fireRadius
 const enter=Math.max(ball.at+fireStart,wall.at+wallRise,ball.at+fireStart+(along-radius-fireLead)/fireSpeed)
 const exit=Math.min(ball.at+fireEnd,ball.at+fireStart+(along+radius-fireLead)/fireSpeed)
 if(enter>now||enter>exit||enter>=wall.at+wallEnd||enter<=previous)return null
 const front=fireLead+(enter-ball.at-fireStart)*fireSpeed
 if((rival.x-ball.x)*ball.d<front+15&&rival.y<=y+fireRadius&&rival.y+37>=y-fireRadius)return null
 return {x:wx-10*ball.d,y:Math.min(41,y),at:enter}
}
export function advance(s:Strike,now:number,a:Body,b:Body,low:boolean,hit:(damage:number,push:number,lift:number,stun:number,low:boolean,pulse:number)=>void,visualOnly=false,spent=0){
 const t=now-s.at,{x,y,d,name}=s,[,,duration,damage,push,lift,stun]=specs[name]
 s.zones.length=0
 if(t>=duration)return false
 function zone(start:number,end:number,X:number,Y:number,rx:number,ry:number,index=0,slot=0){
  if(t>end||s.hits[slot]||visualOnly&&(spent&(1<<slot)))return
  s.zones.push({x:X,y:Y,rx,ry,start,end,index})
  if(visualOnly||t<start||Math.abs(b.x-X)>rx+7||b.y>Y+ry||b.y+(low?18:37)<Y-ry)return
  const face=authoredContactFace(name,d,a.x,b.x);
  s.hits[slot]={x:b.x,y:Math.min(b.y+31,Math.max(b.y+6,Y)),time:t,face}
  hit(damage,face*(name==='Fire Spin'&&index===2?16:push),name==='Fire Spin'&&index===2?137:lift,stun,authoredLane(name,index,Y)==='low',slot)
 }
 switch(name){
  case 'Fireball':zone(fireStart,fireEnd,x+d*(fireLead+Math.max(0,t-fireStart)*fireSpeed),y+28,fireRadius,fireRadius);break
  case 'Fire Wheel':zone(85,770,x+d*(13+Math.max(0,t-85)*.245),11,11,11);break
  case 'Fire Spin':for(let i=0;i<3;i++)zone(88+i*163,175+i*163,a.x,a.y+11+i*6,34,10,i,i);break
  case 'Air Blade':zone(65,495,x+d*(12+Math.max(0,t-65)*.46),y+30,6,17);break
  case 'Vine Whip':zone(95,309,x+d*(10+97*cap((t-95)/170)),y+19,10,10);break
  case 'Thunder Strike':zone(259,368,s.mark,48,12,48);break
  case 'Thunderbolt':zone(99,219,x+d*73,y+26,68,5);break
  case 'Thunderstorm':storm.forEach((offset,i)=>zone(230+i*299,340+i*299,s.mark+d*offset,39,13,39,i,i));break
  case 'Needle Spray':for(let i=0;i<5;i++){
   const v=Math.max(0,t-60-i*48)
   if(t>=i*48)zone(60+i*48,467+i*48,x+d*(11+v*.44),y+21+(i-2)*(4+v*.024),6,2,i,i)
  }break
  case 'Ice Wall':{
   const wx=x+d*wallOffset
   zone(wallRise,228,wx,19,10,19)
   if(!visualOnly&&t>=wallRise&&t<wallEnd){
    if(!s.blockedSide)s.blockedSide=(b.x-wx)*d < -12?-1:1
    for(const [body,side] of [[a,s.casterSide],[b,s.blockedSide]] as const){
     const dx=(body.x-wx)*d
     if(body.y>=41){if(body===b)s.blockedSide=Math.sign(dx)||side;else s.casterSide=Math.sign(dx)||side;continue}
     if(dx*side<13&&Math.abs(dx)<38)body.x=wx+d*13*side
    }
   }break
  }
  case 'Ice Spikes':for(let i=0;i<7;i++)zone(97+i*70,232+i*70,x+d*(16+i*17),12,9,12,i);break
  case 'Ice Kick':zone(107,226,a.x+d*21,a.y+23,14,9);break
 }
 return true
}

const tau=Math.PI*2
export function drawStrike(c:CanvasRenderingContext2D,s:Strike,now:number,floor:number,reduced:boolean,compact=false){
 const {x,y,d,name,mark}=s,t=now-s.at,[,color,duration]=specs[name],spin=reduced?0:t*.012
 c.save()
 c.translate(0,floor);c.scale(1,-1)
 c.globalAlpha=cap((duration-t)/95)
 c.lineJoin='round';c.lineCap='round'
 function stroke(ink:string,w:number){c.strokeStyle=ink;c.lineWidth=w;c.stroke()}
 function fill(ink:string){c.fillStyle=ink;c.fill()}
 function glow(X:number,Y:number,r:number){
  paintCachedGlow(c,X,Y,r,color+'cc',color+'60',color+'00',.44)
 }
 function shard(X:number,Y:number,angle:number,r:number,w:number,ice=false){
  c.save();c.translate(X,Y);c.rotate(angle)
  c.beginPath();c.moveTo(-w,0);c.lineTo(0,r);c.lineTo(w,0);c.lineTo(0,-r*.17);c.closePath()
  fill(ice?'#226be4':color);stroke(color,.6)
  c.beginPath();c.moveTo(-w,0);c.lineTo(0,r);c.lineTo(0,r*.19);fill(ice?'#bdffff':'#fff7cd')
  c.restore()
 }
 function bolt(X:number,Y:number,X2:number,Y2:number,seed:number){
  const angle=Math.atan2(Y2-Y,X2-X),length=Math.hypot(X2-X,Y2-Y)
  c.save();c.translate(X,Y);c.rotate(angle)
  c.beginPath();c.moveTo(0,0)
  for(let i=1;i<14;i+=compact?2:1){
   const u=length*i/14,v=6*Math.sin(i*19.95+seed+Math.floor(spin*2))
   c.lineTo(u,v)
   if(i%4===1){c.lineTo(u+3,v*2);c.lineTo(u+15,v*3);c.moveTo(u,v)}
  }
  c.lineTo(length,0);stroke(color+'4a',7);stroke(color,3);stroke('#fff',1.15);c.restore()
 }
 function flames(r:number,wheel:boolean){
  glow(0,0,r*2)
  for(let i=0;i<10;i++){
   c.rotate(tau/10)
   const h=r*(1.36+.22*Math.sin(i*15+spin))
   c.beginPath();c.moveTo(r*.56,0);c.quadraticCurveTo(r,-r*.5,h,-r*.91);c.quadraticCurveTo(r*.95,r*.2,r*.66,r*.43)
   fill(i%2?'#ff3a0e':'#ff9c12')
   c.beginPath();c.arc(0,0,r*.81,0,.64);stroke('#fff496',2.5)
   if(wheel&&i%2){c.lineTo(0,0);stroke('#ffe046',1)}
  }
  c.beginPath();c.arc(0,0,r*.63,0,tau);fill(wheel?'#9513009a':'#fffbc3')
 }
 const first=s.hits[0]
 if(name==='Thunderstorm'||name==='Thunder Strike'){
  const many=name==='Thunderstorm',h=many?74:114
  if(many){
   for(let i=0;i<9;i++){
    c.beginPath();c.arc(mark-36+i*9,h+4*Math.sin(i+spin*.4),10+i%3*2,0,tau);fill('#291751');stroke('#bb86ff',.75)
   }
   bolt(mark-30,h,mark+27,h,3)
  }
  for(let i=0;i<(many?3:1);i++){
   const u=t-(many?230+i*299:259),X=mark+d*(many?storm[i]!:0)
   if(u< -255||u>187)continue
   c.beginPath();c.ellipse(X,2,13,3,0,0,tau);stroke(color,1.6)
   if(u<0){shard(X,13-u*.09,Math.PI,7,3);continue}
   glow(X,11,25);bolt(X,h,X,0,i);bolt(X+10,h,X,2,i+5)
   for(let j=-3;j<=3;j++)shard(X,0,j*.44,9+u*.09,1)
  }
 }else if(name==='Ice Wall'||name==='Ice Spikes'){
  const wall=name==='Ice Wall'
  for(let i=0;i<(wall?5:7);i++){
   const u=t-(wall?i*9:i*70),X=x+d*(wall?16+i*4:16+i*17)
   const r=cap((u-21)/92)*cap(((wall?1400:335)-u)/120)*(wall?48-Math.abs(i-2)*5:31+i%2*7)
   if(!r)continue
   glow(X,r*.5,16);shard(X,1,wall?(2-i)*.074:-d*.25,r,wall?4:9,true)
   shard(X+4,1,-d*.55,r*.52,3,true)
  }
 }else if(name==='Thunderbolt'){
  if(t<99)glow(x+d*11,y+26,t*.18)
  else if(t<291){const end=first?.x??x+d*141;bolt(x+d*10,y+26,end,y+26,1);bolt(x+d*9,y+26,end,y+23,4);glow(end,y+26,19)}
 }else if(name==='Vine Whip'){
  const reach=first?Math.abs(first.x-x):10+97*cap((t-95)/170)
  const len=reach*cap((470-t)/163)
  c.save();c.translate(x,y+19);c.scale(d,1)
  c.beginPath();c.moveTo(7,0)
  for(let i=compact?2:1;i<=24;i+=compact?2:1){
   const u=i/24,X=7+(len-7)*u,Y=14*Math.sin(u*Math.PI)*Math.sin(6*u-spin)
   c.lineTo(X,Y)
   if(i%4===2){c.lineTo(X+6,Y+(i%8===2?7:-7));c.lineTo(X,Y)}
  }
  stroke('#12341b',5);stroke('#479227',3);stroke('#deff86',1)
  for(let i=-1;i<=1;i++)shard(len,0,-1.57+i*.73,10,2)
  c.restore()
 }else if(name==='Fire Spin'||name==='Ice Kick'){
  const kick=name==='Ice Kick'
  c.save();c.translate(s.x,s.y+(kick?8:18));c.scale(d,1)
  for(let i=0;i<(kick?1:3);i++){
   const beat=88+i*163,elapsed=t-beat;
   if(!kick&&(elapsed< -48||elapsed>115))continue;
   c.save()
   if(!kick)c.globalAlpha*=cap((elapsed+48)/48)*cap((115-elapsed)/83);
   if(!kick){c.translate(0,(i-1)*11);c.scale(1,.35);c.rotate(spin+i*2)}
   else c.rotate(-.37+1.12*cap(t/163))
   c.beginPath();c.arc(0,0,32,kick?-1.05:-2.56,0);stroke(color+'55',10);stroke(color,5);stroke(kick?'#ebffff':'#fff7ab',1.8)
   for(let j=0;j<7;j++){const q=-j*(kick?.15:.23);shard(32*Math.cos(q),32*Math.sin(q),q-1.15,12-j,2,kick)}
   c.restore()
  }
  c.restore()
 }else for(const z of s.zones){
  c.save();c.translate(z.x,z.y);c.scale(d,1)
  if(name==='Needle Spray'){
   c.rotate((z.index-2)*.056);c.beginPath();c.moveTo(-21,0);c.lineTo(5,0);stroke(color+'aa',1.6);shard(0,0,-1.57,8,1.35)
  }else if(name==='Air Blade'){
   glow(0,0,21)
   for(let j=0;j<3;j++){
    c.beginPath();c.moveTo(-16-j*6,24);c.quadraticCurveTo(24-j*6,4,-13-j*6,-23);c.quadraticCurveTo(12-j*6,0,-16-j*6,24);fill(j?color+'99':'#eaffff')
   }
  }else{
   const wheel=name==='Fire Wheel'
   for(let i=0;i<8;i++)shard(-4,i*2-7,1.57,17+9*Math.sin(spin+i*7),1.8)
   c.rotate(-spin);flames(wheel?12:9,wheel)
  }
  c.restore()
 }
 s.hits.forEach(h=>{
  const u=(t-h.time)/208
  if(u>1)return
  c.save();c.globalAlpha*=1-u;glow(h.x,h.y,23)
  if(name==='Fire Wheel'||name==='Fireball'){
   c.translate(h.x,h.y);c.scale(d,1)
   const wheel=name==='Fire Wheel'
   for(let j=0;j<9;j++){
    const X=(j-4)*4,Y=(reduced?3:u*14)+Math.sin(j)*4
    shard(X,Y,Math.sin(j)*.44,10+8*Math.cos(j*5+spin),3)
   }
   c.rotate(-spin);flames((wheel?14:10)+u*9,wheel)
   c.restore();return
  }
  if(name==='Air Blade'){
   c.translate(h.x,h.y);c.scale(d,1)
   for(let j=0;j<4;j++){
    c.beginPath();c.ellipse(0,j*9-11+u*17,22-j*2,6,-.32,spin+j,spin+j+4.9)
    stroke(color,2.4);stroke('#ffffff',.8)
   }
   c.restore();return
  }
  if(name==='Ice Kick'){
   for(let j=-2;j<=2;j++)shard(h.x+5*j,h.y-18,j*-.18,34-5*Math.abs(j),4,true)
  }
  const ice=name.startsWith('Ice'),n=name==='Needle Spray'?5:10
  for(let i=0;i<n;i++){
   const q=tau*i/n,r=(reduced?5:u*22)+2
   shard(h.x-r*Math.sin(q),h.y+r*Math.cos(q),q,(i%3+1)*(n===5?2:5),ice?3:1.65,ice)
  }
  c.restore()
 })
 c.restore()
}
