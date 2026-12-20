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
  case 'water': plan.heal=10;add(145,12,82,'forward',9);if(cap)add(365,11,98,'forward',12);break;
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
export type DisciplineFx={kind:Discipline;x:number;y:number;at:number;face:number;impact:boolean};
export function drawDisciplineFx(c:CanvasRenderingContext2D,fx:DisciplineFx,now:number,reduced:boolean){
 const age=now-fx.at;if(age<0||age>=620)return;
 const p=age/620,{color,edge}=disciplines[fx.kind];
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
