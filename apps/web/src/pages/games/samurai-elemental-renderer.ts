// Visual-only elemental motion. Each glyph follows the existing cast/contact
// timestamp. It never changes the power's hitbox, timing, aura, or damage.
import {paintCachedGlow} from './samurai-fx-cache';
import {disciplines,drawDisciplineFx,type DisciplineFx} from './samurai-disciplines';
import {drawAttackFx} from './samurai-attack-fx';
const PI=Math.PI,TAU=PI*2;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(p:number)=>1-(1-clamp(p))**3;

export function drawElementalMotion(c:CanvasRenderingContext2D,fx:DisciplineFx,now:number,reduced:boolean,actors?:readonly {x:number;y:number}[],compact=false){
 if(drawAttackFx(c,fx,now,reduced,actors,compact))return;
 const age=now-fx.at;if(age<0||age>=620)return;
 const p=age/620,release=fx.impact?ease(age/145):ease(age/260);
 const crest=fx.impact?Math.sin(Math.PI*release*.8):Math.sin(Math.PI*clamp(p*1.65));
 const a=(1-p)*(reduced?.50:.88),shape=reduced?.58:.42+release*.78;
 const {color,edge}=disciplines[fx.kind],core='#fff8e2';
 // Ultimates retain their established unique silhouettes. Their second,
 // smaller hand-drawn focal stroke makes the core read at portrait zoom.
 if(fx.ultimate&&!compact)drawDisciplineFx(c,fx,now,reduced);
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(fx.face,1);
 const s=shape*(fx.ultimate?.9:1)*(fx.impact?1.07:1);
 const q=reduced?.5:release;
 const alpha=fx.ultimate?a*.58:a;
 c.scale(s,s);
 c.lineCap='round';c.lineJoin='round';
 const ink=(color:string,opacity=1,width=1)=>{c.fillStyle=color;c.strokeStyle=color;c.globalAlpha=alpha*opacity;c.lineWidth=width;};
 const ellipse=(x:number,y:number,rx:number,ry:number,rotation=0,start=0,end=TAU)=>{
  c.beginPath();c.ellipse(x,y,Math.max(.5,rx),Math.max(.5,ry),rotation,start,end);c.stroke();
 };
 const line=(x:number,y:number,x2:number,y2:number)=>{c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();};
 const glow=()=>{
  // Single low-alpha radial wash at the contact, no expensive shadow blur.
  c.globalAlpha=alpha*.36;paintCachedGlow(c,5,-15,fx.impact?45:36,color+'70',edge+'40',edge+'00',.4);
 };
 if(!reduced)glow();
 // Motion travels in the same direction as the resolved hit. The impact
 // core is located at (0,0), while the cast gathers from the caster.
 switch(fx.kind){
 case 'earth': {
  // Tectonic wave: jagged fracture and sloped, faceted rock spikes.
  ink(edge,.84,5);c.beginPath();c.moveTo(-21,0);c.lineTo(-10,-3);c.lineTo(3,1);c.lineTo(17,-4);c.lineTo(33,-1);c.lineTo(49,-6);c.stroke();
  ink(color,.92,1.3);c.stroke();
  for(let i=0;i<5;i++){
   const x=-14+i*12,h=(16+(i*13%19))*(reduced?1:.45+q*.55);
   ink(edge,.87);c.beginPath();c.moveTo(x-6,1);c.lineTo(x-5,-h*.57);c.lineTo(x+1,-h);c.lineTo(x+8,-h*.37);c.lineTo(x+7,1);c.closePath();c.fill();
   ink(color,.85);c.beginPath();c.moveTo(x-5,-1);c.lineTo(x+1,-h);c.lineTo(x+4,-h*.43);c.closePath();c.fill();
   ink(core,.73,1.2);line(x+1,-h,x+6,-h*.45);
  }
  break;
 }
 case 'water':{
  // A breaking translucent wave, curved crest, foam and trailing droplets.
  for(let i=0;i<3;i++){
   ink(i===0?edge:color,i===0?.72:.85-i*.12,7-i*2.25);
   c.beginPath();c.moveTo(-20,i*5);c.bezierCurveTo(-5,-36-i*2,25,-51+i*4,46,-12+i*6);
   c.bezierCurveTo(36,-28,19,-25,14,-8);c.stroke();
  }
  ink(core,.88,1.4);c.beginPath();c.moveTo(-10,-17);c.bezierCurveTo(5,-42,31,-40,44,-11);c.stroke();
  if(!reduced)for(let i=0;i<6;i++){ink(i%2?color:core,.60,1.1);ellipse(5+i*7,-23+(i%3)*8-q*6,1.2+i%3*.4,2.3,.3);}
  break;
 }
 case 'air':{
  // Staggered spiral wind ribbons. Every ring has an open end.
  for(let i=0;i<4;i++){
   const y=-5-i*9,r=18+i*7,rotation=-.35+i*.12,d=reduced?0:q*2.2;
   ink(edge,.66,4);ellipse(i*5,y,r,5+i*1.4,rotation,d+i*.6,d+TAU-.9+i*.6);
   ink(i%2?color:core,.82,1.3);ellipse(i*5,y,r,5+i*1.4,rotation,d+i*.6,d+TAU-1.6+i*.6);
  }
  ink(color,.72,1.5);c.beginPath();c.moveTo(-27,-8);c.quadraticCurveTo(19,-31,45,-30);c.stroke();
  break;
 }
 case 'fire':{
  // Tapered, layered flame tongues use curved silhouettes, not square pixels.
  for(let i=0;i<6;i++){
   const x=-16+i*10,h=(22+(i*11%20))*(.6+q*.5);
   ink(edge,.82);c.beginPath();c.moveTo(x-7,2);c.bezierCurveTo(x-15,-h*.44,x-4,-h*.55,x-7,-h);c.bezierCurveTo(x+9,-h*.57,x+1,-h*.32,x+13,-h*.72);c.quadraticCurveTo(x+19,-h*.21,x+8,2);c.closePath();c.fill();
   ink(color,.82);c.beginPath();c.moveTo(x-4,1);c.quadraticCurveTo(x-8,-h*.43,x+4,-h*.67);c.quadraticCurveTo(x+3,-h*.28,x+10,-h*.1);c.lineTo(x+6,1);c.closePath();c.fill();
   ink(core,.74);c.beginPath();c.moveTo(x,0);c.quadraticCurveTo(x-2,-h*.25,x+4,-h*.43);c.quadraticCurveTo(x+3,-h*.15,x+6,0);c.closePath();c.fill();
  }
  break;
 }
 case 'light':{
  // Gold-edged lance with a curved, tapering wake and crossed glints.
  ink(edge,.67,8);c.beginPath();c.moveTo(-21,-14);c.quadraticCurveTo(2,-24,41,-14);c.stroke();
  ink(color,.86);c.beginPath();c.moveTo(-29,-13);c.lineTo(8,-24);c.lineTo(50,-13);c.lineTo(8,-4);c.closePath();c.fill();
  ink(core,.9);c.beginPath();c.moveTo(-17,-13);c.lineTo(12,-19);c.lineTo(48,-13);c.lineTo(12,-9);c.closePath();c.fill();
  ink(color,.85,1.25);ellipse(6,-14,25,14,-.4,.1,TAU-.5);ellipse(6,-14,20,9,.58,.1,TAU-.5);
  if(!reduced){ink(core,.88,1);line(22,-31,22,-4);line(12,-18,32,-18);}
  break;
 }
 case 'dark':{
  // A shadow orb with tapered crescent blades rotating around its centre.
  ink('#100d28',.95);c.beginPath();c.arc(6,-18,16,0,TAU);c.fill();
  for(let i=0;i<3;i++){
   const z=(reduced?.1:q*2.5)+i*2.1;
   ink(i===0?edge:color,.82,3.3-i*.7);ellipse(6,-18,23+i*3,9+i*3,z,.3,PI*1.44);
   ink(core,.55,1);ellipse(6,-18,20+i*3,8+i*3,z,.8,PI*1.33);
  }
  break;
 }
 case 'necromancer':{
  // Ritual circle, rising spectral silhouette and carved face.
  ink(edge,.85,3);ellipse(3,0,31,7);ink(color,.86,1);ellipse(3,0,28,6);
  ink(edge,.87);c.beginPath();c.moveTo(-19,0);c.quadraticCurveTo(-25,-13,-13,-24);c.quadraticCurveTo(-8,-30,-6,-34);
  c.bezierCurveTo(-5,-51,17,-51,18,-34);c.lineTo(23,-24);c.quadraticCurveTo(33,-13,25,0);c.lineTo(18,-8);c.lineTo(10,-3);c.lineTo(2,-11);c.lineTo(-8,-1);c.closePath();c.fill();
  ink(color,.92);c.beginPath();c.ellipse(6,-34,11,13,0,0,TAU);c.fill();
  ink('#192b26',.98);c.beginPath();c.ellipse(2,-37,2.2,3,-.18,0,TAU);c.ellipse(11,-37,2.2,3,.18,0,TAU);c.fill();
  ink(core,.67,1.3);c.beginPath();c.moveTo(-8,-12);c.quadraticCurveTo(3,-22,17,-11);c.stroke();
  break;
 }
 case 'summoner':{
  // Three distinct living wisps with curving tails and pointed wings.
  for(let i=0;i<3;i++){
   const z=i*TAU/3+(reduced?.15:q*2.8),x=Math.cos(z)*26+4,y=Math.sin(z)*13-17;
   ink(edge,.78,5);c.beginPath();c.moveTo(x-25,y+9);c.quadraticCurveTo(x-16,y-11,x,y);c.stroke();
   ink(color,.87);c.beginPath();c.moveTo(x-11,y+2);c.quadraticCurveTo(x-9,y-15,x+2,y-6);c.quadraticCurveTo(x+12,y-13,x+13,y+1);c.quadraticCurveTo(x+6,y+10,x-11,y+2);c.fill();
   ink(core,.88);c.beginPath();c.ellipse(x+5,y-1,4,2.7,-.1,0,TAU);c.fill();
  }
  break;
 }
 }
 // Sharp contact streaks and slower drift use the same timestamp and colour
 // family; there is no simulated entity or changing damage range.
 if(fx.impact){
  ink(color,.72,2);ellipse(0,-15,18+q*20,8+q*8,-.22,.18,TAU-.22);
  if(!reduced&&crest>.08){
   for(let i=0;i<7;i++){
    const angle=i*2.39996,dist=12+q*(26+(i%3)*9),x=Math.cos(angle)*dist,y=-15+Math.sin(angle)*dist*.68;
    ink(i%3===0?core:color,.64*crest,1.15);line(x*.78,y*.78-3,x,y);
   }
  }
 }
 c.restore();
}
