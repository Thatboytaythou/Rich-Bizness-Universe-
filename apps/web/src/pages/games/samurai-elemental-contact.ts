import {paintCachedGlow} from './samurai-fx-cache.ts';
import {disciplines,type Discipline} from './samurai-disciplines.ts';
import {arsenalArt} from './samurai-strikes.ts';
import {skillProfile} from './samurai-skill-motion.ts';
// Impact geometry is deliberately tied to the actual move, not the color
// of the caster's aura. These shapes do not affect the simulation.
type Shape='flame-burst'|'flame-wheel'|'flame-spiral'|'ice-fracture'|'ice-spikes'|'ice-crescent'|'wind-crescent'|'needles'|'vine'|'lightning-drop'|'lightning-beam'|'lightning-storm'|'stone'|'wave'|'vortex'|'void'|'spirit'|'bone'|'claw'|'beam'|'crescent'|'burst';
const authored={
 Fireball:'flame-burst','Fire Wheel':'flame-wheel','Fire Spin':'flame-spiral','Ice Wall':'ice-fracture','Ice Spikes':'ice-spikes','Ice Kick':'ice-crescent','Air Blade':'wind-crescent','Needle Spray':'needles','Vine Whip':'vine','Thunder Strike':'lightning-drop',Thunderbolt:'lightning-beam',Thunderstorm:'lightning-storm'
} as const;
export function elementalContactShape(school:Discipline,slot:number):Shape{
 const name=arsenalArt(school,slot);if(name)return authored[name];
 const kind=skillProfile(school,slot)?.kind;
 switch(kind){
 case 'bone':case 'grave':return 'bone';case 'revenant':case 'spirit':case 'familiar':return 'spirit';case 'pack':case 'fang':return 'claw';
 case 'chain':return school==='necromancer'?'bone':'vine';case 'boulder':case 'fault':case 'rampart':case 'quake':case 'seismic':case 'crush':return 'stone';
 case 'singularity':case 'void':return 'void';case 'cyclone':case 'vortex':case 'halo':return 'vortex';case 'tide':return 'wave';
 case 'beam':case 'prism':return 'beam';case 'ray':case 'crescent':case 'jet':return school==='air'?'wind-crescent':'crescent';case 'spray':return 'needles';
 case 'meteor':case 'flame':case 'ember':return school==='fire'?'flame-burst':'burst';default:return 'burst';
 }
}
type Target={school:Discipline;slot:number;pulse:number;x:number;y:number;age:number;face:number;impact:boolean;reduced:boolean;compact?:boolean};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const tau=Math.PI*2;
export function paintElementalContact(c:CanvasRenderingContext2D,v:Target){
 if(v.age<0||v.age>=360)return;
 const {color,edge}=disciplines[v.school],shape=elementalContactShape(v.school,v.slot),p=v.age/360,fade=1-p,core='#fffbe8';
 const gain=(v.slot===9?1.22:1)*(v.reduced?.65:1),r=(13+Math.sqrt(p)*28)*gain;
 c.save();c.translate(v.x,v.y);c.scale(v.face,1);c.lineCap='round';c.lineJoin='round';
 const line=(ink:string,w:number,pts:number[])=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.stroke();};
 const poly=(ink:string,pts:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill();};
 const crescent=(x:number,y:number,rx:number,ry:number,rotation:number)=>{
  c.save();c.translate(x,y);c.rotate(rotation);c.beginPath();c.moveTo(-rx*.58,-ry);c.quadraticCurveTo(rx*1.28,0,-rx*.58,ry);c.quadraticCurveTo(rx*.26,0,-rx*.58,-ry);c.fillStyle=edge;c.fill();c.strokeStyle=color;c.lineWidth=2.2;c.stroke();c.strokeStyle=core;c.lineWidth=.85;c.stroke();c.restore();
 };
 const bolt=(dx:number,dy:number,seed:number)=>{
  const pts=[0,0];for(let i=1;i<=6;i++){const t=i/6,j=Math.sin(i*13.17+seed+v.pulse)*r*.19;pts.push(dx*t-(Math.abs(dy)>Math.abs(dx)?j:0),dy*t+(Math.abs(dx)>=Math.abs(dy)?j:0));}
  line(edge,7,pts);line(color,3.2,pts);line(core,1.15,pts);
 };
 const shard=(x:number,y:number,h:number,w:number,angle:number)=>{
  c.save();c.translate(x,y);c.rotate(angle);
  poly(edge,[-w,0,-w*.65,-h*.62,0,-h,w*.8,-h*.42,w,0]);poly(color,[-w,0,0,-h,w*.22,-h*.20]);line(core,1,[0,-h,w*.22,-h*.20,w,0]);c.restore();
 };
 c.globalAlpha=fade*(v.reduced?.62:.92);
 if(!v.impact){ // Dissipating guard or dodge, never a full damage burst.
  c.beginPath();c.ellipse(0,0,r*.40,r*.65,-.2,0,tau);c.strokeStyle=color;c.lineWidth=1.6;c.stroke();c.restore();return;
 }
 if(!v.reduced){paintCachedGlow(c,0,0,r*1.35,color+(v.compact?'55':'88'),edge+'48',edge+'00',.4);}
 switch(shape){
 case 'flame-burst':case 'flame-wheel':case 'flame-spiral':{
  const n=v.compact?4:shape==='flame-spiral'?7:shape==='flame-wheel'?6:9;
  for(let i=0;i<n;i++){const a=i*tau/n+p*(shape==='flame-spiral'?3.2:.8)+v.pulse*.38;c.save();c.rotate(a);
   const reach=r*(shape==='flame-wheel'?1.1:1.35),w=r*.21;
   c.beginPath();c.moveTo(-w,0);c.quadraticCurveTo(w,-reach*.35,w*.45,-reach);c.quadraticCurveTo(-w*.7,-reach*.52,-w,0);c.fillStyle=i%2?edge:color;c.fill();line(core,1.1,[0,-reach*.1,w*.18,-reach*.68]);c.restore();
  }
  if(shape==='flame-wheel')for(let i=0;i<3;i++)crescent(0,0,r*.7,r*.73,i*tau/3+p*3);
  if(shape==='flame-spiral')for(let i=0;i<3;i++)crescent(i*5-4,i*6-9,r*.7,r*.3,p*4+i*.4);
  break;
 }
 case 'ice-fracture':case 'ice-spikes':case 'stone':case 'bone':{
  const n=v.reduced||v.compact?3:7;
  for(let i=0;i<n;i++){const u=(i/(n-1)-.5),x=u*r*1.7,y=shape==='ice-fracture'?u*r*.7:shape==='stone'?r*.36:shape==='bone'?r*.24:8;
   shard(x,y, r*(.55+((i+v.pulse)%3)*.24),shape==='stone'?5:3.6, u*.75*(shape==='ice-fracture'?1.8:1));
   if(shape==='bone'){line(core,2,[x-4,y-8,x,y-12,x+3,y-8]);}
  }
  line(edge,3,[-r*.9,r*.42,-r*.48,r*.24,0,r*.45,r*.42,r*.23,r*.94,r*.45]);line(color,.9,[-r*.9,r*.42,-r*.48,r*.24,0,r*.45,r*.42,r*.23,r*.94,r*.45]);
  break;
 }
 case 'ice-crescent':case 'wind-crescent':case 'crescent':{
  for(let i=0;i<3;i++)crescent((i-1)*r*.23,-i*2,r*(1-i*.16),r*(shape==='ice-crescent'?.38:.77),shape==='ice-crescent'?-.77:-.33);
  if(shape==='ice-crescent')for(let i=0;i<5;i++)shard(i*6-12,8,13+i%3*5,2.2,-.5-i*.16);
  break;
 }
 case 'needles':{
  for(let i=0;i<9;i++){const u=(i-4)*.13,dx=r*(.45+i%3*.22),dy=u*r*1.8;line(edge,4,[-r*.40,dy*.2,dx,dy]);line(color,1.8,[-r*.26,dy*.3,dx,dy]);poly(core,[dx,dy,dx-5,dy-2,dx-3,dy+2]);}
  break;
 }
 case 'vine':{
  for(let i=0;i<4;i++){const u=(i-1.5)*r*.34;const points=[-r*.7,0,-r*.27,u*.3,0,u,r*.68,u*.3+r*.15];
   line(edge,5,points);line(color,2,points);for(let j=0;j<2;j++)poly(color,[-r*.25+j*r*.55,u, -r*.2+j*r*.55,u-6, -r*.05+j*r*.55,u]);
  }break;
 }
 case 'lightning-drop':bolt(-r*.2,-r*1.9,1);bolt(r*.6,-r*1.25,4);bolt(-r*.62,r*.48,7);break;
 case 'lightning-beam':case 'beam':bolt(-r*1.4,-r*.15,1);bolt(r*1.55,r*.10,3);bolt(r*.9,-r*.52,5);break;
 case 'lightning-storm':for(let i=0;i<3;i++)bolt((i-1)*r*.62,-r*(1.3+i*.24),i*5);bolt(r*.88,r*.45,11);break;
 case 'wave':case 'vortex':{
  for(let i=0;i<4;i++)crescent((i-1.5)*r*.2,i*5-8,r*(1-i*.1),r*.42,shape==='wave'?-1.1:p*2+i*.6);break;
 }
 case 'void':{
  poly('#131326',[-r*.52,0,-r*.33,-r*.56,0,-r*.82,r*.42,-r*.38,r*.59,0,r*.32,r*.52,0,r*.78,-r*.42,r*.38]);
  for(let i=0;i<4;i++)crescent(0,0,r*(.89-i*.12),r*.45,p*4+i*tau/4);break;
 }
 case 'spirit':case 'claw':{
  for(let i=0;i<3;i++){const X=(i-1)*r*.34,Y=(i-1)*r*.24;
   c.beginPath();c.moveTo(X-r*.6,Y+r*.48);c.quadraticCurveTo(X+r*.4,Y+r*.05,X+r*.72,Y-r*.73);c.quadraticCurveTo(X+r*.61,Y+r*.48,X-r*.6,Y+r*.48);c.fillStyle=i%2?color:edge;c.fill();c.strokeStyle=core;c.lineWidth=1.4;c.stroke();}
  if(shape==='spirit'){poly(color,[-10,-5,0,-18,10,-5,5,5,0,13,-5,5]);line(core,1.5,[-6,-5,-2,-3,2,-3,6,-5]);}
  break;
 }
 default:for(let i=0;i<8;i++){const a=i*tau/8;poly(i%2?edge:color,[0,0,Math.cos(a-.11)*r*.6,Math.sin(a-.11)*r*.6,Math.cos(a)*r,Math.sin(a)*r,Math.cos(a+.11)*r*.6,Math.sin(a+.11)*r*.6]);}
 }
 // A single compact flash, followed by forward-moving debris. The flash
 // is not a screen-wide whiteout, and reduced motion has no rotating trails.
 if(p<.24){c.globalAlpha=1-p/.24;poly(core,[-r*.32,0,0,-r*.42,r*.37,0,0,r*.42]);}
 c.globalAlpha=fade*.68;
 for(let i=0;i<(v.reduced||v.compact?3:9);i++){const a=(i-4)*.29,d=r*(.45+p*.65+i%3*.13);line(i%3?color:core,1.2,[Math.cos(a)*d*.58,Math.sin(a)*d*.52,Math.cos(a)*d,Math.sin(a)*d]);}
 c.restore();
}
