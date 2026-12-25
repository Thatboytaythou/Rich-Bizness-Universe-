import {paintDragon} from './samurai-summon-art';
import type {Discipline} from './samurai-disciplines';
import {disciplines} from './samurai-disciplines';
import {skillZone,skillProfile,motionDuration,motionFamilies,type SkillMotion,type Zone} from './samurai-skill-motion';
import {activeSkill} from './samurai-active-skills';
import {paintCachedGlow} from './samurai-fx-cache';
import {paintElementalContact} from './samurai-elemental-contact';
const TAU=Math.PI*2,clamp=(x:number)=>Math.min(1,Math.max(0,x));
const FLOOR=147;
export function drawSkillMotion(c:CanvasRenderingContext2D,motion:SkillMotion,age:number,caster:{x:number;y:number},reduced:boolean,spent=0,compact=false){
 const {school,slot}=motion,plan=activeSkill(school,1023,slot);
 if(age<0||age>motionDuration(school,slot,plan))return;
 const {color,edge}=disciplines[school],prof=skillProfile(school,slot);
 if(!prof)return;
 const light='#fff9e5',t=reduced?0:age*.012;
 const glow=(x:number,y:number,r:number)=>{
  if(reduced)return;paintCachedGlow(c,x,y,r,color+'a0',edge+'57',edge+'00',.38);
 };
 const line=(ink:string,w:number,pts:number[])=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.stroke()};
 const poly=(ink:string,pts:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill()};
 const oval=(x:number,y:number,rx:number,ry:number,ink:string,w:number,start=0,end=TAU)=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.ellipse(x,y,Math.max(1,rx),Math.max(1,ry),0,start,end);c.stroke()};
 const shards=(z:Zone)=>{
  const n=reduced||compact?4:6;
  for(let i=0;i<n;i++){const x=z.x-z.rx+2*z.rx*i/(n-1),h=z.ry*(.8+.75*((i+slot)%3)/2);
   poly(edge,[x-5,0,x-3,-h*.5,x+2,-h-9,x+8,-h*.55,x+6,0]);
   poly(color,[x-3,0,x+2,-h-9,x+4,-h*.40]);line(light,1,[x+2,-h-9,x+4,-h*.40,x+6,0]);
  }
 };
 c.save();c.translate(0,FLOOR);c.lineJoin='round';c.lineCap='round';
 // Support channels are still real, independent from attack waves. Their
 // durations are exactly the brace/parry/phase/lift selected by this node.
 const defense=Math.max(plan.brace??0,plan.parry??0,plan.phase??0);
 if(defense>age||plan.heal&&age<420||plan.lift&&age<Math.min(950,plan.lift)){
  c.save();c.translate(caster.x,-caster.y);c.globalAlpha=.8*(defense>age?1:1-clamp(age/420));
  if(plan.parry||plan.brace){const shield=plan.parry?25:22;glow(0,-24,33);
   for(let i=0;i<3;i++)oval(0,-24,shield+i*3,30+i*3,i===2?light:i===0?edge:color,i===0?5:1.7,t+i*.5,TAU+t+i*.5-.35);
   for(let i=0;i<(compact?3:6);i++){const a=t+i*TAU/(compact?3:6);poly(color,[shield*Math.cos(a),-24+28*Math.sin(a),shield*Math.cos(a+.18),-24+28*Math.sin(a+.18),shield*.83*Math.cos(a+.09),-24+23*Math.sin(a+.09)]);}
  }
  if(plan.phase){for(let i=1;i<=3;i++){const x=-motion.face*i*8;oval(x,-24,12+i*4,24,edge,2,t+i,TAU+t+i-1);line(color,1.5,[x-10,-4,x+5,-43]);}}
  if(plan.heal){for(let i=0;i<(compact?3:6);i++){const x=22*Math.sin(i*2.4),y=-4-(age*.1+i*13)%46;line(i%2?light:color,2,[x-4,y,x+4,y]);line(light,1.3,[x,y-4,x,y+4]);}}
  if(plan.lift){for(let i=0;i<3;i++)oval(0,-i*10,19+i*7,4+i*3,color,2,t+i,TAU+t+i-.7);}
  c.restore();
 }
 for(const [index,pulse] of plan.pulses.entries()){
  if(spent&(1<<index))continue;
  const z=skillZone(motion,pulse,index,age,caster);if(!z)continue;
  const {x,rx,y,ry,kind,progress,face,active}=z;
  c.globalAlpha=z.fade*(active?1:.60);
  if(!active){
   // Telegraph at the real first active region, not a target-tracking halo.
   if(z.lane==='low'){oval(x,-2,Math.max(8,rx),3,color,1.3);line(edge,1.5,[z.from,0,z.end,0]);}
   else {glow(z.from,-y,12+7*(1-z.fade));oval(z.from,-y,6+6*z.fade,9,color,1.1,t,TAU+t-1);}
   continue;
  }
  if(school==='fire'&&slot===9){paintDragon(c,x,-y,face,progress,t,reduced,compact);continue;}
  if(z.lane==='low'||motionFamilies.ground.has(kind)&&pulse.target==='spot'){
   glow(x,-8,Math.min(42,rx+10));
   if(kind==='vortex'){
    for(let j=0;j<4;j++){oval(x,-8-j*4,Math.max(5,rx*(1-j*.17)),5+j*3,j%2?light:color,2,t+j*.65,TAU+t+j*.65-1);}
    for(let j=0;j<4;j++){const q=(j-1.5)*rx*.48;line(color,2,[x+q,-2,x+q*.6,-15,x,-24]);}
   }else if(kind==='tide'||school==='water'){
    const width=Math.max(10,rx);for(let j=0;j<3;j++){c.strokeStyle=j===1?light:j===2?color:edge;c.lineWidth=j===1?1.4:4;c.beginPath();c.moveTo(x-width,-2-j*2);c.bezierCurveTo(x-width*.6,-24-j*4,x+width*.3,-31+j*3,x+width,-4-j*2);c.stroke();}
   }else if(school==='necromancer'){
    oval(x,-2,rx,6,edge,3);oval(x,-2,rx*.75,4,color,1.4);
    for(let i=0;i<(reduced||compact?3:4);i++){const X=x-rx*.72+rx*1.44*i/3,h=25+(i%2)*10+progress*9;poly(edge,[X-8,0,X-9,-h*.65,X,-h,X+9,-h*.65,X+8,0]);poly(color,[X-6,-h*.53,X,-h*.82,X+6,-h*.53,X+3,-h*.34,X-3,-h*.34]);line(light,1.4,[X-4,-h*.62,X-1,-h*.59]);line(light,1.4,[X+1,-h*.59,X+4,-h*.62]);}
    if(kind==='chain')line(color,3,[x-rx,-9,x-rx*.5,-20,x,-10,x+rx*.5,-20,x+rx,-9]);
    if(kind==='bone')for(let i=-2;i<=2;i++){const X=x+i*rx*.32,h=18+(i%2)*6;c.strokeStyle=light;c.lineWidth=3;c.beginPath();c.moveTo(X-3,0);c.lineTo(X+3,-h);c.stroke();oval(X+3,-h,3,3,color,2);}
    if(kind==='revenant'){const h=38+progress*17;poly(edge,[x-rx*.67,-4,x-rx*.48,-h*.65,x,-h,x+rx*.52,-h*.65,x+rx*.65,0,x+rx*.3,-9,x,-2,x-rx*.3,-9]);poly(color,[x-9,-h*.57,x,-h*.81,x+9,-h*.57,x+5,-h*.38,x-5,-h*.38]);line(light,1.4,[x-7,-h*.55,x-2,-h*.52]);line(light,1.4,[x+2,-h*.52,x+7,-h*.55]);}
   }else if(kind==='fault'){line(edge,6,[x-rx,1,x-rx*.4,-8,x+rx*.15,3,x+rx*.5,-10,x+rx,0]);line(color,2,[x-rx,1,x-rx*.4,-8,x+rx*.15,3,x+rx*.5,-10,x+rx,0]);for(let i=-2;i<=2;i++)poly(light,[x+i*rx*.34,-2,x+i*rx*.34+4,-12,x+i*rx*.34+7,-3]);}
   else if(kind==='quake'||kind==='seismic'){shards(z);for(let j=0;j<3;j++)oval(x,-2-j,Math.max(4,rx*(.6+j*.2)),3+j*2,j===1?light:color,1.3,t+j,TAU+t+j-.8);}
   else{shards(z);line(color,2,[x-rx,0,x-rx*.45,-3,x+rx*.18,2,x+rx,0]);}
   continue;
  }
  if(motionFamilies.beams.has(kind)){
   const a=z.x-rx,b=z.x+rx;glow(z.from,-y,19);
   line(edge,Math.max(8,ry),[a,-y,b,-y]);line(color,4,[a,-y,b,-y]);line(light,1.7,[a,-y,b,-y]);
   for(let i=1;i<=3;i++){const q=a+(b-a)*i/4;line(color,1.5,[q-6,-y+ry*.65,q,-y-ry*.48,q+7,-y]);}
   if(kind==='prism')for(let i=1;i<=3;i++){const q=a+(b-a)*i/4;poly(edge,[q,-y-8,q+7,-y,q,-y+8,q-7,-y]);line(light,1.3,[q,-y-8,q+7,-y,q,-y+8,q-7,-y,q,-y-8]);}
  }else if(motionFamilies.orbit.has(kind)||z.kind==='chain'){
   if(kind==='chain'){
    const pts:number[]=[];for(let i=0;i<=12;i++)pts.push(x-rx+2*rx*i/12,-y+6*Math.sin(i*.85-t));line(edge,6,pts);line(color,3,pts);line(light,1,pts);
    for(let i=0;i<6;i++)oval(x-rx+2*rx*i/5,-y,5,3,color,1.5);
   }else{
    glow(x,-y,Math.min(42,rx*.8));
    for(let i=0;i<3;i++){oval(x,-y+i*8,rx*(1-i*.12),Math.max(6,ry*(.6-i*.1)),edge,5,t+i,TAU+t+i-1.3);oval(x,-y+i*8,rx*(1-i*.12),Math.max(6,ry*(.6-i*.1)),i===1?light:color,1.7,t+i,TAU+t+i-1.3);}
    if(kind==='singularity'||kind==='vortex'){c.fillStyle=edge;c.beginPath();c.arc(x,-y,Math.min(11,rx*.23),0,TAU);c.fill();oval(x,-y,Math.min(16,rx*.32),12,color,2,t,TAU+t-.7);}
   }
  }else if(motionFamilies.companions.has(kind)){
   const n=kind==='pack'?3:kind==='fang'?2:1;
   oval(x,-y,rx,Math.max(8,ry*.45),edge,2,t,TAU+t-.8);
   for(let i=0;i<n;i++){const side=n===1?face:i%2===0?face:-face,X=x+side*rx*(.45+.38*progress)+(i===2?-face*rx*.55:0),Y=-y+Math.sin(i*4+t)*8;glow(X,Y,22);line(color,1.2,[x,-y,X,Y]);
    c.save();c.translate(X,Y);c.scale(face,1);
    if(kind==='familiar'){poly(edge,[-27,3,-18,-13,-4,-2,0,-19,6,-1,21,-13,29,3,12,10,0,18,-11,10]);poly(color,[-25,3,-16,-9,-5,1,0,-12,5,1,18,-9,25,3,8,8,0,14,-8,8]);}
    else if(kind==='fang'||kind==='pack'){poly(edge,[-21,9,-18,-8,-9,-19,-4,-8,5,-10,10,-18,13,-6,25,0,18,12,8,15,-5,8]);poly(color,[-17,7,-13,-9,-8,-14,-4,-4,7,-6,10,-13,11,-2,21,2,15,10,7,12,-4,6]);}
    else {poly(edge,[-14,13,-19,-3,-12,-17,0,-24,13,-13,18,4,9,12,0,22,-4,9]);poly(color,[-11,8,-11,-8,0,-18,11,-8,13,4,4,9,0,15]);}
    poly(light,[-6,-7,-1,-4,-6,-3]);poly(light,[4,-7,9,-5,5,-3]);if(kind==='fang'||kind==='pack'){poly('#4a255c',[-2,-5,4,-5,2,-1,-1,-2]);poly(light,[-1,-4,3,-4,2,-2]);poly('#4a255c',[18,1,22,2,20,4,17,3]);line(edge,1.2,[7,6,13,7,20,5]);line(light,.9,[12,6,14,9,15,6,17,8,18,5]);line(color,1.3,[-8,-15,-6,-6,-12,-9]);}
    else line(light,1.2,[9,2,16,5,25,1]);c.restore();
   }
  }else{
   // Projected blades, flame fists, rocks and meteor heads move within the
   // exact collision region rather than toward a scripted target position.
   glow(x,-y,Math.min(36,rx*2.2));
   if(pulse.target==='near'){oval(x,-y,rx,Math.max(8,ry*.59),edge,5,t,TAU+t-.7);oval(x,-y,rx,Math.max(8,ry*.59),color,1.7,t,TAU+t-.7);}
   if(kind==='meteor')for(let j=0;j<3;j++)line(j===1?light:color,3-j*.5,[x-face*(11+j*7),-y-35-j*9,x-face*3,-y-12,x,-y]);
   c.save();c.translate(x,-y);c.scale(face,1);
   const r=Math.max(6,Math.min(19,rx));
   if(kind==='boulder'){
    c.save();c.rotate(t*.28);
    poly('#493b47',[-r*1.18,-r*.23,-r*.78,-r*.85,-r*.09,-r*1.14,r*.53,-r*.91,r*1.04,-r*.39,r*.94,r*.4,r*.43,r*1.04,-r*.38,r*.91,-r*.98,r*.51]);
    poly(edge,[-r*.98,-r*.21,-r*.68,-r*.74,-r*.09,-r*1.04,r*.51,-r*.83,r*.9,-r*.36,r*.17,r*.08,-r*.55,r*.16]);
    poly(color,[-r*.68,-r*.74,-r*.09,-r*1.04,r*.51,-r*.83,r*.13,-r*.29,-r*.55,r*.16]);
    poly('#8a695b',[r*.17,r*.08,r*.9,-r*.36,r*.84,r*.39,r*.4,r*.91,-r*.34,r*.8,-r*.55,r*.16]);
    poly('#b48a66',[-r*.55,r*.16,-r*.15,r*.25,r*.4,r*.91,-r*.34,r*.8,-r*.89,r*.42]);
    line('#423343',2,[-r*.47,-r*.84,-r*.22,-r*.39,r*.19,-r*.18,r*.05,r*.17,r*.41,r*.45]);
    line('#ffe5aa',1,[-r*.47,-r*.84,-r*.22,-r*.39,r*.19,-r*.18,r*.05,r*.17,r*.41,r*.45]);
    line('#c7a37b',1.1,[-r*.7,-r*.52,-r*.93,-r*.22,-r*.65,r*.02]);
    c.restore();
    for(let j=0;j<4;j++){const X=-r*(1.4+j*.35),Y=(j%2?-1:1)*(4+j*3);poly(j%2?edge:color,[X-3,Y,X,Y-4,X+4,Y+1,X,Y+3]);}
   }
   else if(kind==='crescent'||kind==='void'||kind==='jet'||kind==='ray'||kind==='phase'){for(let j=0;j<3;j++){c.beginPath();c.moveTo(-r-j*5,-ry*.9);c.quadraticCurveTo(r*1.8-j*5,0,-r-j*5,ry*.9);c.quadraticCurveTo(r*.75-j*5,0,-r-j*5,-ry*.9);c.fillStyle=j?edge:color;c.fill();}line(light,1.8,[-r,-ry*.8,r*.8,0,-r,ry*.8]);}
   else if(kind==='spray'){for(let i=-2;i<=2;i++){const Y=i*4,tail=-14-(i+2)*2;poly(color,[tail,Y-1,r,Y,r-6,Y+2]);line(light,1,[tail,Y,r,Y]);}}
   else {for(let j=0;j<7;j++){c.rotate(TAU/7);c.beginPath();c.moveTo(-r*.35,-r*.3);c.quadraticCurveTo(r*.7,-r*.3,r*(1.25+.17*Math.sin(j+t)),-r*.85);c.quadraticCurveTo(r*1.05,r*.3,r*.28,r*.5);c.fillStyle=j%2?edge:color;c.fill();}c.fillStyle=light;c.beginPath();c.arc(0,0,r*.49,0,TAU);c.fill();}
   for(let i=0;i<3;i++)line(i===1?light:color,1.5,[-r*.5,-7+i*7,-r*(1.4+i*.32),-11+i*8]);
   c.restore();
  }
 }
 c.restore();
}

/** Actual confirmed contact is rendered at the rival's position. A consumed
 * traveling zone cannot continue through the rival or create a second hit. */
export function drawSkillContact(c:CanvasRenderingContext2D,school:Discipline,slot:number,pulse:number,x:number,y:number,age:number,face:number,impact:boolean,reduced:boolean,compact=false){
 paintElementalContact(c,{school,slot,pulse,x,y:y-20,age,face,impact,reduced,compact});
}
