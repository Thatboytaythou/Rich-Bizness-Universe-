import type {Discipline,SpellPulse} from './samurai-disciplines.ts';
import {skillTrees,treeComplete} from './samurai-skill-trees.ts';
import {skillProfile} from './samurai-skill-motion.ts';
import {arsenalArt,arsenalTips,type Art} from './samurai-strikes.ts';
import {havocTechniques} from './samurai-havoc-techniques.ts';

type ActiveSkill=typeof havocTechniques[Discipline];
type Spec=Omit<ActiveSkill,'name'>;
const hit=(delay:number,damage:number,reach:number,target:SpellPulse['target'],push=0,stun=130,hitHeal=0):SpellPulse=>({delay,damage,reach,target,push,stun,hitHeal});
const move=(tip:string,cost:number,cooldown:number,pulses:SpellPulse[],effects:Partial<Omit<Spec,'tip'|'cost'|'cooldown'|'pulses'>>={}):Spec=>({tip,cost,cooldown,pulses,...effects});
const g=(d:number,n:number,r:number,p=0,s=130)=>hit(d,n,r,'ground',p,s);
const f=(d:number,n:number,r:number,p=0,s=130)=>hit(d,n,r,'forward',p,s);
const n=(d:number,v:number,r:number,p=0,s=130)=>hit(d,v,r,'near',p,s);
const mark=(d:number,v:number,r:number,p=0,s=130)=>hit(d,v,r,'spot',p,s);
// Each node retains its original passive modifier and unlocks an optional
// independently castable move. One is equipped in the Technique slot.
const moves:Record<Discipline,readonly Spec[]>={
 earth:[
 move('Armor up, then shoulder-check both sides.',22,2400,[n(180,7,33,15)],{brace:850}),
 move('Cut a narrow ground fault with a heavy stagger.',24,2100,[g(125,14,65,6,195)]),
 move('Two expanding low fractures punish grounded rivals.',27,2700,[g(135,7,54),g(340,9,91,12)]),
 move('Launch a traveling boulder that knocks rivals away.',28,2800,[f(235,16,106,28,180)]),
 move('Crush the ground; long stagger opens a combo.',29,2900,[g(250,12,74,12,420)]),
 move('Compact armor burst: low cost and short reach.',15,1600,[n(95,8,28,6)],{brace:380}),
 move('Anchor in bedrock and counter pressure.',30,3300,[n(380,13,48,20)],{brace:1350}),
 move('Fast tremor, then a delayed fault.',23,2200,[g(65,8,58),g(280,10,70,9)]),
 move('Three rhythmic quakes control space.',32,3200,[g(100,7,50),g(275,7,68),g(455,8,91,13)]),
 move('Shatter the floor with a three-stage continental quake.',48,4400,[g(140,12,76,8),g(390,14,102,12),g(650,16,130,24)],{brace:1200}),
 ],
 water:[
 move('Heal and wash back nearby pressure.',22,2600,[n(170,6,36,10)],{heal:10}),
 move('Quick cutting wave travels forward.',23,2000,[f(100,13,82,10)]),
 move('Long low current reaches across the floor.',24,2300,[g(175,12,124,8)]),
 move('Undertow traps grounded rivals in two hits.',27,2800,[g(120,7,70,2,220),g(350,9,84,8,300)]),
 move('Salt blade: close fast, cut twice.',28,2500,[f(100,9,52),f(260,11,60,10)],{step:20}),
 move('Retreat swiftly and restore a little health.',18,1900,[],{step:-38,heal:7}),
 move('Restore health and siphon more on contact.',29,3100,[hit(190,12,75,'ground',8,130,6)],{heal:15}),
 move('Low-cost reserve wave and recovery.',15,1700,[g(115,8,58,9)],{heal:5}),
 move('Flood cycle: three progressively wider waves.',35,3400,[g(90,7,58),g(270,8,80),g(440,9,104,13)]),
 move('Twin tidal eclipse waves restore health on clean hits.',48,4500,[hit(175,17,95,'ground',10,180,5),hit(460,20,130,'ground',22,220,7)],{heal:10}),
 ],
 air:[
 move('Dash forward with a quick wind cut.',20,1800,[f(85,9,52,7)],{step:36}),
 move('Two sharp directional gale blades.',25,2300,[f(105,8,82),f(265,10,93,9)]),
 move('Lift into the air; a gust interrupts nearby foes.',23,2200,[n(110,8,43,6)],{lift:970}),
 move('Wide spinning cyclone strikes all around you.',28,2500,[n(150,12,69,12),n(340,8,82,13)]),
 move('Jet strafe reverses out of melee with a gust.',22,2100,[n(125,10,46,12)],{step:-45,lift:370}),
 move('Fast pressure blast interrupts on startup.',22,1750,[f(65,11,66,7,220)]),
 move('Long, economical flight with a cutting pass.',17,2300,[f(125,9,66,8)],{lift:1280,step:20}),
 move('Spiral burst hits twice and drives foes back.',30,2800,[n(100,9,48,8),n(310,12,70,20)]),
 move('Open sky launches three wind crescents.',35,3200,[f(100,7,70),f(300,8,95),f(520,10,118,15)],{lift:1050}),
 move('Tempest breaker dashes into two aerial shock rings.',48,4400,[f(105,15,88,12),n(330,13,82,9),f(540,15,120,23)],{lift:1550,step:37}),
 ],
 fire:[
 move('A close coal burst interrupts a rival.',20,1900,[n(95,10,38,7)]),
 move('Flash in with a fierce two-hit flame fist.',25,2200,[f(90,9,52),f(255,11,64,9)],{step:21}),
 move('Heat haze dashes through an opening and burns nearby.',23,2100,[n(140,12,48,10)],{step:44}),
 move('Wildfire spreads through three delayed bursts.',30,2900,[f(110,9,60),f(335,8,78),f(570,8,92,11)]),
 move('Furnace beam covers long range with a committed windup.',29,2700,[f(260,19,129,18,190)]),
 move('Short fuse unleashes the quickest fire burst.',20,1800,[n(65,11,42,8)]),
 move('Economical cinder projectile for repeated pressure.',15,1550,[f(100,9,73,7)]),
 move('Backdraft blasts both sides and staggers.',27,2600,[n(165,15,62,24,285)]),
 move('Three furnace pulses sweep the arena.',35,3400,[n(110,9,48),n(305,9,68),n(515,11,88,15)]),
 move('Inferno Chain: three advancing flame dragons; each jaw has its own collision window.',48,4400,[f(100,15,72,6),f(340,15,96,10),f(600,15,126,23)],{step:25}),
 ],
 light:[
 move('Protect yourself with a timed return flash.',22,2400,[],{parry:620}),
 move('Two sunblade cuts reach forward.',25,2200,[f(95,9,73),f(275,11,90,8)]),
 move('A wide halo expands around your body.',26,2300,[n(150,14,80,14)]),
 move('Prismatic edge staggers in a fast double strike.',28,2700,[f(95,8,61,2,230),f(280,12,84,9,240)]),
 move('Sunward step advances under a brief shield.',24,2400,[f(145,11,63,8)],{step:35,parry:200}),
 move('Flashpoint interrupts with instant light pressure.',20,1700,[f(65,11,73,8)]),
 move('Long dawn extends the defensive return window.',24,2900,[],{parry:1000}),
 move('Lumen return steals health on clean beam contact.',27,2600,[hit(140,14,92,'forward',8,150,8)]),
 move('Daybreak releases three fast radiant strikes.',35,3300,[f(85,7,65),f(245,9,87),f(420,11,106,13)]),
 move('Solar reversal protects and unleashes a double judgment.',48,4500,[f(190,17,96,10),f(450,20,126,23)],{parry:740}),
 ],
 dark:[
 move('Phase backward and punish from safety.',22,2200,[f(160,9,69,8)],{phase:420,step:-25}),
 move('Void edge slices twice from a distance.',25,2300,[f(120,9,82),f(310,11,98,10)]),
 move('Long shadow strikes a distant rival.',24,2100,[f(170,13,128,10)]),
 move('Blackglass staggers across two dark strikes.',28,2700,[f(140,8,72,4,250),f(330,12,90,12,310)]),
 move('Retreat and send a long counter-edge.',24,2400,[f(155,12,110,12)],{step:-42}),
 move('Fade rapidly through pressure and jab back.',20,1900,[n(65,10,42,7)],{phase:230}),
 move('Deep phase passes through the rival with a pulse.',26,2900,[n(270,12,63,12)],{phase:750,step:30}),
 move('Eclipse press closes into two shadow cuts.',30,2700,[f(95,10,64),f(275,12,84,10)],{step:21}),
 move('Three midnight rings keep pressure off.',35,3400,[n(90,8,48),n(280,9,73),n(490,10,99,15)],{phase:280}),
 move('Eclipse veil phases into a three-stage shadow storm.',48,4500,[f(130,14,81),n(360,14,84,11),f(620,16,125,22)],{phase:800,step:-20}),
 ],
 necromancer:[
 move('A grave mark erupts under the rival.',22,2300,[mark(250,13,34,8)]),
 move('Bone Choir: two puppets pursue and strike for 5 seconds after the initial mark.',26,2800,[mark(230,10,30),mark(510,12,39,12)]),
 move('Restless mark erupts quickly to interrupt.',20,1800,[mark(100,11,30,5,240)]),
 move('Grave weight pins its target with a long stagger.',29,2900,[mark(315,15,37,15,450)]),
 move('Grave hunger drains health when the mark connects.',27,2700,[hit(230,15,38,'spot',8,150,9)]),
 move('Echo retrieval pulls back while the mark detonates.',22,2200,[mark(195,11,34,8)],{step:-30}),
 move('Bone bargain is a cheap, fast ground eruption.',15,1600,[mark(115,10,29,6)]),
 move('Two powerful resonances punish stationary rivals.',32,3100,[mark(240,12,40),mark(480,15,49,15)]),
 move('Midnight rite: three staggered revenants.',35,3400,[mark(185,9,29),mark(390,10,39),mark(610,12,49,13)]),
 move('Twin Revenants: four puppets fight for 30 seconds after three grave eruptions.',48,4500,[mark(230,15,42,6),mark(480,15,53,12),mark(730,16,64,23)]),
 ],
 summoner:[
 move('Summon a long-leash spirit that follows your position.',22,2300,[n(160,12,77,8)]),
 move('Twin familiars take turns attacking nearby rivals.',25,2500,[n(130,9,57),n(370,11,69,9)]),
 move('Call a spirit instantly to interrupt pressure.',20,1700,[n(65,11,44,8,180)]),
 move('Familiar grip staggers then follows up.',28,2800,[n(140,8,54,2,260),n(360,11,68,8,240)]),
 move('Guide a familiar forward with a wide leash.',26,2400,[n(130,10,75),n(350,10,94,12)],{step:22}),
 move('Soft landing pulls away; spirit covers the retreat.',22,2200,[n(145,10,49,12)],{step:-30,lift:270}),
 move('A low-cost spirit interrupts close pressure.',15,1600,[n(100,9,48,7)]),
 move('Pact mend drains health on two spirit passes.',29,2900,[hit(150,8,62,'near',4,135,5),hit(385,11,76,'near',10,150,6)]),
 move('Rapid call cycles three familiars.',35,3400,[n(100,8,53),n(295,9,71),n(495,11,92,12)]),
 move('Astral pack calls four escalating spirit attacks.',48,4600,[n(120,10,60),n(315,11,80),n(510,12,100),n(720,13,122,22)]),
 ],
};
function motionTip(school:Discipline,slot:number,plan:Spec){
 const profile=skillProfile(school,slot);if(!profile)return '';
 if(!plan.pulses.length)return plan.parry?' Timed guard returns a real counter.':plan.heal?' Recovery restores health and moves the fighter.':' Defensive window applies immediately.';
 const extra=profile.pull?' Pulls the rival inward on contact.':profile.lift?' Final clean impact launches the rival.':'';
 return ' '+(plan.pulses.length===1?'One active strike.':plan.pulses.length+' individually timed strikes.')+extra;
}
const activeMoves=Object.fromEntries(Object.entries(moves).map(([school,plans])=>[school,plans.map((plan,i)=>({...plan,name:arsenalArt(school as Discipline,i)??(skillTrees[school as Discipline][i]!.name+(i===9?' Art':'')),tip:arsenalArt(school as Discipline,i)?arsenalTips[arsenalArt(school as Discipline,i) as Art]:plan.tip+motionTip(school as Discipline,i,plan)}))])) as Record<Discipline,ActiveSkill[]>;
export function unlockedActiveSkill(school:Discipline,mask:number,index:number){
 return Number.isInteger(index)&&index>=0&&index<10&&treeComplete(mask,index);
}
export function activeSkill(school:Discipline,mask:number,index:number):ActiveSkill{
 if(!unlockedActiveSkill(school,mask,index))return havocTechniques[school];
 return activeMoves[school][index]!;
}

// Each active move has its own cooldown; a shared cadence prevents firing all
// eleven skills on the same frame. Use the same clock for solo and host seats.
export const SKILL_GLOBAL_COOLDOWN=650;
export type SkillClock={global:number;slots:number[]};
export const freshSkillClock=():SkillClock=>({global:0,slots:Array(11).fill(0)});
export const skillReadyAt=(clock:SkillClock,slot:number)=>Math.max(clock.global,clock.slots[slot+1]??Infinity);
export function chargeSkillClock(clock:SkillClock,slot:number,now:number,cooldown:number){
 clock.global=now+SKILL_GLOBAL_COOLDOWN;clock.slots[slot+1]=now+cooldown;
}
export const skillCooldowns=(clock:SkillClock,now:number)=>clock.slots.map((_,i)=>Math.ceil(Math.max(0,skillReadyAt(clock,i-1)-now)/100));
export const SKILL_CAST_ACTIONS=['skill-standard','skill-0','skill-1','skill-2','skill-3','skill-4','skill-5','skill-6','skill-7','skill-8','skill-9'] as const;
export function skillActionSlot(action:string){const i=(SKILL_CAST_ACTIONS as readonly string[]).indexOf(action);return i===-1?null:i-1;}
export function nextLearnedSkill(mask:number,slot:number,direction:1|-1){
 for(let i=1;i<=11;i++){
  const next=((slot+1+direction*i+22)%11)-1;
  if(next===-1||Boolean(mask&(1<<next)))return next;
 }
 return -1;
}
