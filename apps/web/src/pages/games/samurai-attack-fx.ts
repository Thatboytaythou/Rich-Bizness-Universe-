import type {Clash} from './samurai-clashes';
// Separate attack silhouettes from persistent awakening auras. All movement
// here is a visual projection of the canonical cast and contact clocks.
import {paintCachedGlow} from './samurai-fx-cache';
import {disciplines,type Discipline,type DisciplineFx} from './samurai-disciplines';
import {arsenalArt,castArt,advance as advanceArt,drawStrike,specs} from './samurai-strikes';
import {drawSkillMotion,drawSkillContact} from './samurai-skill-motion-render';
type Shape='shield'|'blade'|'wave'|'orb'|'wheel'|'spin'|'beam'|'bolt'|'storm'|'spikes'|'wall'|'whip'|'needles'|'phase'|'spirit'|'skull'|'kick'|'heal'|'quake'|'burst';
const shapes:Record<Discipline,readonly Shape[]>={
 earth:['shield','spikes','quake','orb','quake','burst','wall','spikes','quake','spikes'],
 water:['heal','blade','wave','spikes','blade','phase','heal','wave','wave','storm'],
 air:['blade','blade','spin','spin','phase','beam','blade','wheel','needles','storm'],
 fire:['burst','blade','wheel','storm','beam','burst','orb','spin','wheel','storm'],
 light:['shield','blade','spin','bolt','blade','beam','shield','beam','needles','storm'],
 dark:['phase','blade','beam','bolt','blade','phase','burst','blade','spin','storm'],
 necromancer:['skull','spirit','spikes','whip','skull','phase','spikes','spirit','storm','skull'],
 summoner:['spirit','spirit','needles','whip','spirit','phase','needles','heal','storm','spirit']
};
const TAU=2*Math.PI,clamp=(n:number)=>Math.max(0,Math.min(1,n));
export const attackShape=(kind:Discipline,slot:number):Shape=>shapes[kind][slot]??({earth:'quake',water:'wave',air:'blade',fire:'orb',light:'bolt',dark:'beam',necromancer:'skull',summoner:'spirit'} as const)[kind];
export type ArtVisual={clash?:Clash;steam?:true;slot:number;span:number;delay:number;resolved:boolean;owner?:0|1|undefined;linked?:boolean|undefined;pulse?:number|undefined;spent?:number|undefined};
export function drawAttackFx(c:CanvasRenderingContext2D,fx:DisciplineFx,now:number,reduced:boolean,actors?:readonly {x:number;y:number}[],compact=false){
 const a=fx.art;if(!a)return false;
 const age=now-fx.at;
 const name=a.owner===undefined?undefined:arsenalArt(fx.kind,a.slot);
 if(a.clash){paintClash(c,a.clash,fx.x,fx.y,fx.face,age,reduced,compact);return true;}
 if(a.steam){paintSteam(c,fx.x,fx.y,fx.face,age,reduced,compact);return true;}
 if(name&&!a.resolved){
  if(age<0||age>=specs[name][2])return true;
  const floor=147,origin={x:fx.x,y:Math.max(0,floor-fx.y)},mark={x:fx.x+fx.face*a.span,y:0};
  const strike=castArt(name,fx.at,origin,mark);strike.d=fx.face;
  const caster=actors?.[a.owner!]??origin;
  advanceArt(strike,now,{...caster},{...mark},false,()=>{},true,a.spent??0);
  if(name==='Fire Spin'||name==='Ice Kick'){strike.x=caster.x;strike.y=caster.y;}
  drawStrike(c,strike,now,floor,reduced,compact);return true;
 }
 if(a.owner!==undefined&&a.slot>=0&&a.resolved&&a.pulse!==undefined){drawSkillContact(c,fx.kind,a.slot,a.pulse,fx.x,fx.y,age,fx.face,fx.impact,reduced,compact);return true;}
 if(a.owner!==undefined&&a.slot>=0&&!name&&!a.resolved){
  const origin={x:fx.x,y:Math.max(0,147-fx.y)};
  drawSkillMotion(c,{school:fx.kind,slot:a.slot,origin,mark:fx.x+fx.face*a.span,face:fx.face,firstDelay:a.delay,linked:a.linked??false},age,actors?.[a.owner]??origin,reduced,a.spent??0,compact);return true;
 }
 if(age<0||age>=620)return true;
 const arsenalShapes:Record<string,Shape>={'Fireball':'orb','Fire Wheel':'wheel','Fire Spin':'spin','Air Blade':'blade','Vine Whip':'whip','Thunder Strike':'bolt','Thunderbolt':'beam','Thunderstorm':'storm','Needle Spray':'needles','Ice Wall':'wall','Ice Spikes':'spikes','Ice Kick':'kick'};
 const shape=name?arsenalShapes[name]!:attackShape(fx.kind,a.slot),{color,edge}=disciplines[fx.kind];
 const core='#fffbe7',p=clamp(age/Math.max(1,a.delay)),fade=1-clamp(age/620);
 const speed=reduced?0:age*.013;
 // A miss or blocked pulse dissipates instead of inventing another projectile.
 const end=a.resolved,hit=end&&fx.impact;
 const alpha=(end?fade:Math.max(.15,1-clamp((age-a.delay)/180)))*(reduced?.72:.94);
 const span=a.span,travel=span*p;
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(fx.face,1);c.lineCap='round';c.lineJoin='round';c.globalAlpha=alpha;
 const line=(ink:string,w:number,points:number[])=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.stroke()};
 const poly=(ink:string,points:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.closePath();c.fill()};
 const ring=(x:number,y:number,rx:number,ry:number,ink:string,w:number,start=0,end=TAU)=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.ellipse(x,y,rx,ry,-.15,start,end);c.stroke()};
 const glow=(x:number,y:number,r:number)=>{if(reduced)return;paintCachedGlow(c,x,y,r,color+'a0',edge+'50',edge+'00',.34)};
 const shard=(x:number,y:number,h:number,w:number)=>{poly(edge,[x-w,y,x+w,y,x+w*.45,y-h*.64,x,y-h]);poly(color,[x-w,y,x,y-h,x+w*.22,y-h*.43]);line(core,.9,[x,y-h,x+w*.45,y-h*.64]);};
 const bolt=(x:number,y:number,X:number,Y:number,seed:number)=>{const points=[x,y];for(let i=1;i<9;i++){const t=i/9,d=Math.sin(i*12.73+seed+Math.floor(speed))*6;points.push(x+(X-x)*t+(Math.abs(X-x)<12?d:0),y+(Y-y)*t+(Math.abs(X-x)>=12?d:0));}points.push(X,Y);line(edge,6,points);line(color,3,points);line(core,1,points)};
 const crescent=(x:number,y:number,r:number)=>{c.save();c.translate(x,y);c.beginPath();c.moveTo(-r*.5,-r);c.quadraticCurveTo(r*1.5,0,-r*.5,r);c.quadraticCurveTo(r*.45,0,-r*.5,-r);c.fillStyle=color;c.fill();c.strokeStyle=core;c.lineWidth=1.3;c.stroke();c.restore()};
 const ball=(x:number,y:number,r:number,wheel:boolean)=>{glow(x,y,r*2.4);c.save();c.translate(x,y);c.rotate(speed);for(let i=0;i<8;i++){c.rotate(TAU/8);c.fillStyle=i%2?edge:color;c.beginPath();c.moveTo(r*.35,-r*.43);c.quadraticCurveTo(r*.94,-r*.68,r*(1.4+.16*Math.sin(i+speed)),-r*.96);c.bezierCurveTo(r*1.5,-r*.08,r*.97,r*.44,r*.38,r*.58);c.closePath();c.fill();}c.fillStyle=wheel?edge:core;c.beginPath();c.arc(0,0,r*.65,0,TAU);c.fill();ring(0,0,r*.8,r*.8,color,2);if(wheel)for(let i=0;i<4;i++){const q=i*TAU/4;line(core,1.1,[0,0,Math.cos(q)*r*.7,Math.sin(q)*r*.7]);}c.restore()};
 if(end){
  const size=hit?14+20*(1-fade):9;
  glow(0,-17,size*1.5);
  if(hit){ring(0,-17,size,size*.64,color,2);for(let i=0;i<(reduced?5:11);i++){const q=i*TAU/11,r=size*(.65+i%3*.18);line(i%3?color:core,i%3?1.4:2.2,[Math.cos(q)*r*.48,-17+Math.sin(q)*r*.44,Math.cos(q)*r,-17+Math.sin(q)*r*.72]);}
   if(shape==='spikes'||shape==='wall'||shape==='quake')for(let i=-2;i<=2;i++)shard(i*6,0,14+Math.abs(i)*4,4);
   else if(shape==='bolt'||shape==='storm')bolt(0,-58,0,-15,2);
   else if(shape==='blade'||shape==='kick')crescent(0,-17,20);
   else if(shape==='orb'||shape==='wheel')ball(0,-17,13,false);
   else if(shape==='spirit'||shape==='skull')ring(0,-17,size*.72,size,color,3);
  }else ring(0,-17,size,size*.55,color,1);
  c.restore();return true;
 }
 // Every silhouette is spatially aligned with the attack's actual target
 // lane; travel length is supplied by the host/solo move, never damage logic.
 switch(shape){
 case 'orb':case 'wheel':ball(travel,shape==='wheel'?-12:-25,shape==='wheel'?13:10,shape==='wheel');for(let i=0;i<4;i++)line(i%2?edge:color,2,[travel-12-i*5,-22+i*3,travel-24-i*7,-26+i*5]);break;
 case 'blade':crescent(travel,-25,23);crescent(travel-10,-25,16);line(core,1.3,[travel-36,-27,travel-10,-25]);break;
 case 'wave':for(let i=0;i<3;i++){c.strokeStyle=i===1?core:color;c.lineWidth=i===1?1.5:5;c.beginPath();c.moveTo(travel-36,i*3);c.bezierCurveTo(travel-19,-33,travel+13,-44,travel+19,-8+i*3);c.stroke();}break;
 case 'spikes':case 'quake':case 'wall':{const n=shape==='wall'?6:7;for(let i=0;i<n;i++){const q=clamp(p*1.6-i*.085);if(q>0)shard(shape==='wall'?12+i*4:8+span*i/(n-1),0,q*(shape==='wall'?47:19+i%3*7),shape==='wall'?4:7);}line(color,1.6,[0,0,travel*.3,-3,travel*.6,2,travel,0]);break;}
 case 'beam':glow(9,-24,18);line(edge,10,[8,-24,travel,-24]);line(color,5,[8,-24,travel,-24]);line(core,1.8,[8,-24,travel,-24]);break;
 case 'bolt':case 'storm':{const count=shape==='storm'?3:1;for(let i=0;i<count;i++){const x=span+(i-1)*(shape==='storm'?13:0);ring(x,0,12,4,color,1);if(p>.52+i*.07)bolt(x-6,-76,x,-10,i*7);else ring(x,-44,8,5,edge,2);}break;}
 case 'whip':{const points=[0,-22];for(let i=1;i<=16;i++)points.push(travel*i/16,-22+Math.sin(i*.44-speed)*8*Math.sin(i*Math.PI/16));line(edge,5,points);line(color,2.4,points);line(core,.7,points);break;}
 case 'needles':for(let i=-2;i<=2;i++){const y=-24+i*(3+travel*.11);poly(color,[travel-19,y,travel+7,y,travel,y-2]);line(core,.9,[travel-12,y,travel+4,y]);}break;
 case 'spin':case 'kick':for(let i=0;i<3;i++){ring(7,-12-i*10,30-i*3,10+i*2,edge,6,speed+i,speed+i+4.9);ring(7,-12-i*10,30-i*3,10+i*2,core,1.6,speed+i,speed+i+4.9);}break;
 case 'shield':case 'heal':case 'phase':{glow(0,-23,29);for(let i=0;i<2;i++)ring(0,-23,17+i*8,29+i*4,i?core:color,i?1:3,speed,TAU+speed-.45);if(shape==='heal')for(let i=0;i<4;i++){const x=-15+i*10,y=-10-(age*.04+i*7)%29;line(core,1.2,[x-3,y,x+3,y]);line(core,1.2,[x,y-3,x,y+3]);}break;}
 case 'spirit':case 'skull':{const x=shape==='skull'?0:travel;glow(x,-28,36);poly(edge,[x-23,0,x-26,-28,x-14,-49,x,-57,x+17,-49,x+27,-26,x+19,0,x+8,-13,x,-1,x-9,-13]);poly(color,[x-13,-23,x-15,-40,x,-47,x+15,-40,x+13,-23,x,-14]);poly(core,[x-11,-34,x-3,-31,x-6,-27]);poly(core,[x+11,-34,x+3,-31,x+6,-27]);break;}
 case 'burst':ball(travel,-17,13,false);ring(travel,-17,18+14*p,12+10*p,core,2);break;
 }
 c.restore();return true;
}

// Facing-local, time-based particles give replays the same arc as live hits.
export function paintSteam(c:CanvasRenderingContext2D,x:number,y:number,face:number,age:number,reduced:boolean,compact:boolean){
 if(age<0||age>=580)return;
 const u=age/580,p=reduced?.27:u,spread=1-(1-p)**3;
 c.save();c.translate(x,y);c.scale(face,1);
 c.globalAlpha=Math.min(1,(1-u)*1.6);
 if(!compact&&!reduced)paintCachedGlow(c,0,0,26+spread*12,'#fffddbba','#82e9ff66','#5b8abb00');
 c.lineWidth=1.6;c.strokeStyle='#dcfcff';c.beginPath();c.ellipse(0,0,4+spread*10,7+spread*23,0,0,Math.PI*2);c.stroke();
 for(let i=0;i<(compact?5:10);i++){
  const a=i*2.4,r=(6+i%4*4)*spread,px=Math.cos(a)*r-9*p,py=Math.sin(a)*r*.65-p*(24+i%5*6);
  const size=3+spread*(4+i%3);
  c.fillStyle=i%2?'#ecffffbf':'#8acde2a6';
  c.fillRect(Math.round(px-size),Math.round(py-size*.6),2*size,size*1.2);
  c.fillRect(Math.round(px-size*.6),Math.round(py-size),size*1.2,size*2);
 }
 if(!reduced)for(let i=0;i<(compact?8:18);i++){
  const hot=i%2===0,a=(i*2.39996),dx=(hot?-1:1)*(7+Math.abs(Math.cos(a))*32),dy=Math.sin(a)*37-18;
  const px=spread*dx,py=p*dy+46*p*p;
  c.fillStyle=hot?'#ffac46':'#77dfff';c.beginPath();c.moveTo(px,py);
  c.lineTo(px-dx*.22,py-dy*.14);c.lineTo(px-dx*.16,py-dy*.14+3);c.closePath();c.fill();
  c.fillStyle='#fffadd';c.fillRect(px-1,py-1,2,2);
 }
 c.restore();
}

const clashInk={surge:['#60deff','#fffc99'],ground:['#8bff85','#fff2a0'],gale:['#ff8235','#8effed'],eclipse:['#cb7cff','#ffed9b']} as const;
export function paintClash(c:CanvasRenderingContext2D,key:Clash,x:number,y:number,face:number,age:number,still:boolean,compact:boolean){
 if(age<0||age>=600)return;
 const u=age/600,p=still?.32:u,q=1-(1-p)**3,[ink,core]=clashInk[key];
 c.save();c.translate(x,y);c.scale(face,1);c.lineJoin='round';c.lineCap='round';
 c.globalAlpha=Math.min(1,(1-u)*1.9);
 const stroke=(color:string,width:number)=>{c.strokeStyle=color;c.lineWidth=width;c.stroke()};
 const ring=(a:number,b:number,r:number,h:number,color:string,w:number,tilt=0)=>{
  c.beginPath();c.ellipse(a,b,r,h,tilt,0,TAU);stroke(color,w);
 };
 if(!compact&&!still)paintCachedGlow(c,0,0,22+q*23,core+'c0',ink+'86',ink+'00',.48);
 if(key==='surge'||key==='ground'){
  const ground=key==='ground',floor=147-y;
  for(let i=0;i<(compact?4:8);i++){
   const angle=i*.7854+p*.5;
   const dx=ground?(i%2?1:-1)*q*(14+i*4):Math.cos(angle)*q*39;
   const dy=ground?floor:Math.sin(angle)*q*33;
   c.beginPath();c.moveTo(0,0);
   for(let k=1;k<6;k++){
    const j=Math.sin(i*17+k*5+p*23)*5;
    c.lineTo(dx*k/6+j,dy*k/6-j*.55);
   }
   c.lineTo(dx,dy);stroke(ink,3);stroke(core,1);
   if(ground){
    c.fillStyle=i%2?'#387451':'#73c860';c.fillRect(dx-3,dy-5,6,6);
    c.beginPath();c.moveTo(dx-3,dy);c.quadraticCurveTo(dx-12,dy-25*q,dx+3,dy-33*q);stroke(ink,1.6);
   }else{
    c.save();c.translate(dx,dy);c.rotate(angle);c.fillStyle='#bbfaff';
    c.beginPath();c.moveTo(6,0);c.lineTo(-4,3);c.lineTo(-2,-4);c.fill();c.restore();
   }
  }
  ring(0,ground?floor:0,10+q*27,ground?4:9+q*15,core,1.3);
 }else if(key==='gale'){
  for(let i=0;i<(compact?4:7);i++){
   const a=p*11+i*1.35,b=19-i*6-p*15,r=(11+i*2)*q;
   c.beginPath();c.ellipse(0,b,r,7,-.25,a,a+4.6);
   stroke(i%2?core:ink,4);stroke('#fff6ce',1);
   c.fillStyle=ink;c.fillRect(Math.cos(a)*r-1,b+Math.sin(a)*7,3,5);
  }
 }else{
  const r=4+q*17;
  ring(0,0,r*1.7,6,ink,2,p*3);ring(0,0,r*1.7,6,core,2,-p*3);
  c.beginPath();c.arc(0,0,r,0,TAU);c.fillStyle='#170c32';c.fill();stroke(ink,2);
  c.beginPath();c.arc(0,0,r,-1.6+p,1.55+p);stroke(core,3);
  c.fillStyle='#fffadd';c.fillRect(-r-8,-1,r*2+16,2);
 }
 if(!still&&!compact)for(let i=0;i<15;i++){
  const a=i*2.4+p,r=(14+i%5*6)*(key==='eclipse'?1-p:q);
  c.fillStyle=i%2?core:ink;c.fillRect(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r),2,2);
 }
 c.restore();
}
