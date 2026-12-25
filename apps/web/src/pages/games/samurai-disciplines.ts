import {skillEffects,skillTrees,treeCanBuy,treeComplete,treeNeeds} from './samurai-skill-trees.ts';
// Fantasy combat used only in Training and Chaos. Run upgrades are ephemeral.
export const disciplines={
 earth:{label:'Earth',spell:'Faultline',force:'Aftershock',flow:'Bedrock',color:'#f0bd72',edge:'#8d6049',summary:'Brace against hits and send a quake along the floor.'},
 water:{label:'Water',spell:'Undertow',force:'High Tide',flow:'Wellspring',color:'#86efff',edge:'#287dba',summary:'Recover health and catch the rival in a low wave.'},
 air:{label:'Air',spell:'Skybreak',force:'Gale Edge',flow:'Jetstream',color:'#d1fff1',edge:'#53a894',summary:'Take flight and surge forward with an aerial strike.'},
 fire:{label:'Fire',spell:'Cinder Rush',force:'Wildfire',flow:'Quick Fuse',color:'#ffae63',edge:'#d84537',summary:'Step in. A clean hit leaves two delayed embers.'},
 light:{label:'Light',spell:'Dawn Guard',force:'Sunblade',flow:'Long Dawn',color:'#fff2a2',edge:'#cba158',summary:'Send a flash forward and cancel the next hit inside a short window.'},
 dark:{label:'Dark',spell:'Night Slip',force:'Void Edge',flow:'Deep Phase',color:'#d5adff',edge:'#604292',summary:'Backstep through an attack and strike from the edge.'},
 necromancer:{label:'Necromancer',spell:'Grave Echo',force:'Bone Choir',flow:'Grave Step',color:'#d4f3ad',edge:'#668361',summary:'Mark the ground. A revenant strikes that spot after a delay.'},
 summoner:{label:'Summoner',spell:'Spirit Pact',force:'Twin Fangs',flow:'Long Leash',color:'#ffbaf5',edge:'#9360aa',summary:'Call a wisp for three passes. Stay near enough for it to hit.'},
} as const;
export type Discipline=keyof typeof disciplines;
export type Affinity={skills:number;points:number;milestones:number};
export const freshAffinity=():Affinity=>({skills:0,points:0,milestones:0});
export const stagesToEarn=[3,5,8,12,15,18,21,24,28,32] as const;
export function earnAffinity(s:Affinity,wave:number):boolean{
 const i=stagesToEarn.findIndex(w=>w===wave);
 if(i<0||(s.milestones&(1<<i)))return false;
 s.milestones|=1<<i;s.points++;return true;
}
export function spendAffinity(s:Affinity,index:number,sandbox:boolean):boolean{
 if(!treeCanBuy(s.skills,index)||!sandbox&&s.points<1)return false;
 s.skills|=1<<index;if(!sandbox)s.points--;return true;
}
export const abilityName=(key:Discipline,s:Affinity)=>treeComplete(s.skills,9)?skillTrees[key][9].name:disciplines[key].spell;
type Target='forward'|'ground'|'spot'|'near'|'burn';
export type SpellPulse={delay:number;damage:number;reach:number;target:Target;push:number;stun:number;hitHeal:number};
type CastPlan={cost:number;recovery:number;cooldown:number;step:number;lift:number;heal:number;brace:number;parry:number;phase:number;parryPower:number;dodgeAura:number;burnCount:number;burnDamage:number;pulses:SpellPulse[]};
export function spellPlan(key:Discipline,s:Affinity):CastPlan{
 const mod=skillEffects(key,s.skills),cap=treeComplete(s.skills,9);
 const plan:CastPlan={cost:60,recovery:240,cooldown:2400,step:0,lift:0,heal:0,brace:0,parry:0,phase:0,
  parryPower:0,dodgeAura:0,burnCount:0,burnDamage:0,pulses:[]};
 const add=(delay:number,damage:number,reach:number,target:Target,push=0)=>plan.pulses.push({delay,damage,reach,target,push,stun:145,hitHeal:0});
 switch(key){
  case 'earth': plan.brace=cap?1100:610;add(175,17,71,'ground',19);if(cap)add(410,14,112,'ground',24);break;
  case 'water': plan.heal=10;add(145,12,82,'ground',9);if(cap)add(365,11,98,'ground',12);break;
  case 'air': plan.lift=cap?1280:850;plan.step=31;add(155,13,64,'forward',8);if(cap)add(345,12,105,'forward',12);break;
  case 'fire': plan.step=21;plan.burnCount=cap?3:2;plan.burnDamage=cap?6:3;add(120,16,61,'forward',13);break;
  case 'light': plan.parry=430;plan.parryPower=cap?22:0;add(145,12,78,'forward',5);break;
  case 'dark': plan.phase=320;plan.step=-24;plan.dodgeAura=cap?25:0;add(170,16,92,'forward',5);if(cap)add(380,12,96,'forward',8);break;
  case 'necromancer': add(520,24,28,'spot',15);if(cap)add(780,18,33,'spot',8);break;
  case 'summoner': for(const at of [220,540,860])add(at,6,64,'near',3);if(cap)add(1120,13,94,'near',11);break;
 }
 plan.cost=Math.max(38,plan.cost-(mod.cost??0));plan.cooldown=Math.max(1300,plan.cooldown-(mod.cooldown??0));
 plan.recovery=Math.max(125,plan.recovery-(mod.recovery??0));
 plan.step+=(plan.step<0?-1:1)*(mod.step??0);plan.lift+=mod.lift??0;plan.heal+=mod.heal??0;
 plan.brace+=mod.brace??0;plan.parry+=mod.parry??0;plan.phase+=mod.phase??0;plan.burnDamage+=mod.burn??0;
 for(const pulse of plan.pulses){
  pulse.delay=Math.max(65,pulse.delay-(mod.wind??0));pulse.damage+=mod.damage??0;
  pulse.reach+=mod.reach??0;pulse.push+=mod.push??0;pulse.stun+=mod.stun??0;
  pulse.hitHeal=(mod.hitHeal??0)+(cap&&key==='water'?6:0);
 }
 return plan;
}
const tacticalNotes:Record<Discipline,string>={
 earth:'Wait for the rival to land. Faultline follows the floor, and your brace lets you trade a hit.',
 water:'Cast with missing health. Undertow heals immediately, even if the wave misses.',
 air:'Cast just outside kick range. Skybreak carries you forward and strikes across the launch path.',
 fire:'Use Cinder Rush to close distance. The embers only stick if the first hit gets through guard.',
 light:'Cast just before the rival commits. Dawn Guard cancels one incoming hit, not the whole combo.',
 dark:'Slip backward as the rival attacks. The dodge window is short, but the edge reaches from farther out.',
 necromancer:'Mark where the rival is going to stand. The revenant strikes the fixed mark, not a moving target.',
 summoner:'Stay within leash range after summoning. Each pass checks distance again, so follow a retreating rival.',
};
export const disciplineTip=(key:Discipline)=>tacticalNotes[key];
type ForecastMetric={label:string;from:number;to:number;unit:string};
export function skillForecast(key:Discipline,s:Affinity,index:number){
 if(!Number.isInteger(index)||index<0||index>=treeNeeds.length)return null;
 const learned=treeComplete(s.skills,index);let prerequisites=s.skills&~(1<<index);
 const fill=(k:number)=>{for(const need of treeNeeds[k]!){fill(need);prerequisites|=1<<need;}};
 fill(index);
 const before=spellPlan(key,{...s,skills:prerequisites}),after=spellPlan(key,{...s,skills:prerequisites|(1<<index)});
 const missing=skillTrees[key].filter((_,i)=>treeComplete(prerequisites,i)&&!treeComplete(s.skills,i)).map(x=>x.name);
 const stats:ForecastMetric[]=[];
 const metric=(label:string,from:number,to:number,unit='')=>{if(from!==to)stats.push({label,from,to,unit});};
 const peak=(plan:CastPlan,field:'reach'|'push'|'stun'|'hitHeal')=>Math.max(0,...plan.pulses.map(p=>p[field]));
 const raw=(plan:CastPlan)=>plan.pulses.reduce((sum,p)=>sum+p.damage,0)+plan.burnCount*plan.burnDamage;
 metric('Damage if all hits land',raw(before),raw(after));
 metric('Hit waves or passes',before.pulses.length,after.pulses.length);
 metric('Ember hits',before.burnCount,after.burnCount);
 metric('Aura cost',before.cost,after.cost);
 metric('First hit delay',before.pulses[0]?.delay??0,after.pulses[0]?.delay??0,'ms');
 metric('Cooldown',before.cooldown,after.cooldown,'ms');
 metric('Recovery',before.recovery,after.recovery,'ms');
 metric('Reach',peak(before,'reach'),peak(after,'reach'),'px');
 metric('Knockback',peak(before,'push'),peak(after,'push'),'px');
 metric('Stagger',peak(before,'stun'),peak(after,'stun'),'ms');
 metric('Health on cast',before.heal,after.heal);
 metric('Health on clean hit',peak(before,'hitHeal'),peak(after,'hitHeal'));
 metric('Cast movement',Math.abs(before.step),Math.abs(after.step),'px');
 metric('Flight time',before.lift,after.lift,'ms');
 metric('Brace time',before.brace,after.brace,'ms');
 metric('Parry window',before.parry,after.parry,'ms');
 metric('Phase window',before.phase,after.phase,'ms');
 metric('Parry counter damage',before.parryPower,after.parryPower);
 metric('Aura refunded on dodge',before.dodgeAura,after.dodgeAura);
 return {learned,missing,stats};
}
export type DisciplineFx={kind:Discipline;x:number;y:number;at:number;face:number;impact:boolean;ultimate?:boolean;art?:import("./samurai-attack-fx").ArtVisual|undefined};
// Directional silhouette for every ultimate, with bounded layers and no
// per-frame particle allocation. Reduced motion keeps a steady translucent mark.
function paintUltimate(c:CanvasRenderingContext2D,fx:DisciplineFx,p:number,reduced:boolean){
 const {color,edge}=disciplines[fx.kind],r=reduced?(fx.impact?39:30):(fx.impact?48+52*Math.sqrt(p):32+68*Math.sqrt(p));
 const fade=(1-p)*(reduced?.46:.9),core='#fff5d3';
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(fx.face,1);
 const ink=(color:string,a=1,w=1)=>{c.globalAlpha=fade*a;c.strokeStyle=color;c.fillStyle=color;c.lineWidth=w;};
 const ellipse=(x:number,y:number,rx:number,ry:number)=>{c.beginPath();c.ellipse(x,y,Math.max(1,rx),Math.max(1,ry),0,0,Math.PI*2);c.stroke();};
 const line=(x:number,y:number,x2:number,y2:number)=>{c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();};
 const polygon=(points:readonly (readonly [number,number])[])=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();};
 const rings=reduced?2:4;
 // A large, translucent impact halo behind the school silhouette without
 // washing out the whole screen or forcing a camera shake.
 if(fx.impact){
  ink(edge,.22,5);ellipse(0,-r*.18,r*1.12,r*.48);
  ink(color,.49,2);ellipse(0,-r*.18,r*1.02,r*.41);
  ink(core,.63,1);ellipse(0,0,r*.82,r*.22);
 }
 ink(edge,.44,3);ellipse(0,0,r*.9,r*.26);
 ink(color,.65,1);ellipse(0,0,r*.95,r*.29);
 switch(fx.kind){
 case 'earth':
  for(let i=-2;i<=4;i++){
   const x=i*r*.24,h=r*(.56+((i+5)%3)*.20);
   ink(edge,.82);polygon([[x-7,1],[x-5,-h*.62],[x+2,-h],[x+8,-h*.51],[x+8,1]]);
   ink(color,.85);polygon([[x-4,0],[x+2,-h],[x+4,-h*.42],[x+1,0]]);
   ink(core,.55);line(x+2,-h,x+8,-h*.51);
  }
  break;
 case 'water':
  for(let i=0;i<rings;i++){
   const w=r*(.98+i*.13),h=r*(.68-i*.09);
   ink(i%2?edge:color,.8-i*.1,4-i*.7);
   c.beginPath();c.moveTo(-r*.6,i*5);c.bezierCurveTo(-r*.15,-h,w*.6,-h*1.6,w,-4-i*2);c.stroke();
  }
  ink(core,.78,2);c.beginPath();c.moveTo(-r*.25,-7);c.quadraticCurveTo(r*.3,-r*1.1,r*.88,-r*.3);c.stroke();
  break;
 case 'air':
  for(let i=0;i<rings;i++){
   const h=-i*r*.26;
   ink(i%2?color:edge,.9,2);ellipse(0,h,r*(1-i*.17),7+i*2);
   ink(core,.55);line(-r*.45,h-6,r*.55,h-11);
  }break;
 case 'fire':
  for(let i=-3;i<=3;i++){
   const x=i*r*.19,h=r*(.72+(3-Math.abs(i))*.16);
   ink(edge,.9);polygon([[x-9,0],[x-14,-h*.48],[x-5,-h*.39],[x+2,-h],[x+9,-h*.36],[x+13,-h*.59],[x+12,0]]);
   ink(color,.85);polygon([[x-5,-2],[x-4,-h*.41],[x+2,-h*.76],[x+7,-h*.22],[x+5,-2]]);
   ink(core,.68);polygon([[x-2,0],[x+1,-h*.42],[x+4,0]]);
  }break;
 case 'light':
  ink(edge,.65);polygon([[-r*.45,-12],[r*.3,-r*.45],[r*1.1,-12],[r*.3,r*.12]]);
  ink(color,.8);polygon([[-r*.25,-12],[r*.32,-r*.3],[r,-12],[r*.32,-2]]);
  ink(core,.85,2);line(-r*.35,-12,r*1.15,-12);
  for(let i=0;i<rings;i++){ink(i%2?edge:color,.75,2);ellipse(i*r*.16,-r*.22,r*(.45+i*.1),r*.5);}
  break;
 case 'dark':
  ink('#100b2b',.92);c.beginPath();c.arc(0,-r*.46,r*.41,0,Math.PI*2);c.fill();
  for(let i=0;i<rings;i++){ink(i%2?edge:color,.8,2);c.beginPath();c.ellipse(0,-r*.46,r*(.4+i*.11),r*(.29+i*.09),i*.65,0,Math.PI*2);c.stroke();}
  break;
 case 'necromancer':
  ink(edge,.85,2);ellipse(0,-2,r*.8,r*.22);
  for(let i=-2;i<=2;i++){
   const x=i*r*.26,h=r*(.44+(2-Math.abs(i))*.20);
   ink(edge,.9);polygon([[x-8,0],[x-8,-h*.5],[x-5,-h],[x+6,-h],[x+8,-h*.5],[x+8,0]]);
   ink(color,.9);c.fillRect(x-5,-h-6,10,9);c.fillRect(x-3,-h+4,6,9);
   ink('#14241d',.9);c.fillRect(x-3,-h-3,2,2);c.fillRect(x+1,-h-3,2,2);
  }break;
 case 'summoner':
  for(let i=0;i<3;i++){
   const a=i*2.094+(reduced?0:p*2),x=Math.cos(a)*r*.68,y=-r*.38+Math.sin(a)*r*.30;
   ink(edge,.75,4);c.beginPath();c.moveTo(x-r*.41,y+r*.15);c.quadraticCurveTo(x-r*.22,y-r*.23,x,y);c.stroke();
   ink(color,.85);polygon([[x-12,y+3],[x-4,y-8],[x+4,y-10],[x+13,y],[x+4,y+7],[x-4,y+6]]);
   ink(core,.9);c.fillRect(x-3,y-3,7,4);
  }break;
 }
 if(!reduced){
  for(let i=0;i<(fx.impact?20:12);i++){
   const a=i*2.39996,dist=r*(.45+(i%5)*.14),x=Math.cos(a)*dist,y=Math.sin(a)*dist*.6-r*.25;
   ink(i%3===0?core:color,.65,1);line(x*.82,y*.82,x,y);
  }
 }
 c.restore();
}
// Persistent transformation aura tracks the actual fighter; it is drawn behind
// the character so inputs, limbs and the rival remain readable.
export function drawAwakenedAura(c:CanvasRenderingContext2D,school:Discipline,x:number,y:number,face:number,t:number,reduced:boolean){
 const {color,edge}=disciplines[school],phase=reduced?.20:.15+.10*(1+Math.sin(t/210));
 c.save();c.translate(Math.round(x),Math.round(y));c.scale(.56,.72);
 paintUltimate(c,{kind:school,x:0,y:0,face,at:t,impact:false,ultimate:true},phase,reduced);
 c.restore();c.save();c.translate(Math.round(x),Math.round(y));
 c.strokeStyle=color;c.globalAlpha=reduced?.55:.75;c.lineWidth=1.5;
 c.beginPath();c.ellipse(0,-17,18,22,0,0,Math.PI*2);c.stroke();
 c.strokeStyle=edge;c.globalAlpha=.7;c.beginPath();c.ellipse(0,-17,21,25,0,Math.PI*.15,Math.PI*1.65);c.stroke();
 c.strokeStyle=color;c.beginPath();c.moveTo(-13,-28);c.lineTo(-17,-42);c.lineTo(-6,-35);c.lineTo(0,-45);c.lineTo(6,-35);c.lineTo(17,-42);c.lineTo(13,-28);c.stroke();
 c.restore();
}
export function drawDisciplineFx(c:CanvasRenderingContext2D,fx:DisciplineFx,now:number,reduced:boolean){
 const age=now-fx.at;if(age<0||age>=620)return;
 const p=age/620,{color,edge}=disciplines[fx.kind];
 if(fx.ultimate){paintUltimate(c,fx,p,reduced);return;}
 const extent=reduced?.45:.75+p;
 const rect=(x:number,y:number,w:number,h:number,ink:string)=>{c.fillStyle=ink;c.fillRect(Math.round(x*extent),Math.round(y*extent),w,h);};
 c.save();c.translate(Math.round(fx.x),Math.round(fx.y));c.scale(fx.face,1);
 c.globalAlpha=(1-p)*.78;c.strokeStyle=color;c.lineWidth=fx.impact?2:1;
 switch(fx.kind){
  case 'earth': for(let i=0;i<6;i++)rect(i*9-9,-(i%3)*4,6,9+i%3*2,i%2?edge:color);break;
  case 'water':
   c.beginPath();c.moveTo(-11,-1);c.quadraticCurveTo(10,-27*extent,38*extent,-7);c.stroke();
   for(let i=0;i<5;i++)rect(i*9,-3+i%2*4,5,2,i%2?edge:color);break;
  case 'air':
   for(let i=0;i<3;i++){c.beginPath();c.ellipse(5,-i*10,11+i*4,4+i,0,0,Math.PI*2);c.stroke();}break;
  case 'fire': for(let i=0;i<7;i++){rect(i*6-12,-3-i%3*6,5,9,i%2?edge:color);if(!reduced)rect(i*6-11,-14-i%3*7,2,4,color);}break;
  case 'light': c.beginPath();c.moveTo(-16,0);c.lineTo(0,-21);c.lineTo(16,0);c.lineTo(0,16);c.closePath();c.stroke();rect(-2,-7,4,13,color);break;
  case 'dark': for(let i=0;i<5;i++)rect(i*11-19,-14+i%2*10,9,5,i%2?color:edge);c.strokeRect(-13,-13,16,18);break;
  case 'necromancer': rect(-12,2,24,3,edge);rect(-8,-16,16,14,edge);rect(-5,-17,10,8,color);rect(-3,-14,2,2,'#202834');rect(2,-14,2,2,'#202834');rect(-5,-5,10,4,color);break;
  case 'summoner':
   for(let i=0;i<3;i++){const angle=i*2.1+(reduced?0:p*4);const x=Math.cos(angle)*20,y=Math.sin(angle)*10-6;rect(x-5,y-3,10,6,edge);rect(x-3,y-2,6,4,color);}break;
 }
 c.restore();
}
