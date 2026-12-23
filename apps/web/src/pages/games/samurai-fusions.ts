import {disciplines,type Discipline,type SpellPulse} from './samurai-disciplines.ts';
export const FUSION_SCHOOLS=Object.keys(disciplines) as Discipline[];
export type FusionPulse=SpellPulse&{kind:Discipline};
export type FusionPlan={name:string;tip:string;schools:[Discipline,Discipline];cost:number;cooldown:number;recovery:number;pulses:FusionPulse[];step?:number;lift?:number;heal?:number;brace?:number;parry?:number;phase?:number};
const hit=(kind:Discipline,delay:number,damage:number,reach:number,target:SpellPulse['target'],push=0,stun=150,hitHeal=0):FusionPulse=>({kind,delay,damage,reach,target,push,stun,hitHeal});
const g=(k:Discipline,d:number,v:number,r:number,p=0,s=150)=>hit(k,d,v,r,'ground',p,s);
const f=(k:Discipline,d:number,v:number,r:number,p=0,s=150)=>hit(k,d,v,r,'forward',p,s);
const n=(k:Discipline,d:number,v:number,r:number,p=0,s=150)=>hit(k,d,v,r,'near',p,s);
const m=(k:Discipline,d:number,v:number,r:number,p=0,s=150)=>hit(k,d,v,r,'spot',p,s);
const recipe=(a:Discipline,b:Discipline,name:string,tip:string,cost:number,pulses:FusionPulse[],effects:Partial<Omit<FusionPlan,'name'|'tip'|'schools'|'cost'|'pulses'>>={}):FusionPlan=>({name,tip,schools:[a,b],cost,cooldown:5800,recovery:500,pulses,...effects});
// A recipe is shared by either primary school. Every combination has its own
// contact pattern and renders both schools, including actual delayed pulses.
export const FUSIONS:readonly FusionPlan[]=[
 recipe('earth','water','Obsidian Delta','Low fault and tidal wave; brace and recover health.',54,[g('earth',160,16,88,6),g('water',420,20,122,17)],{brace:520,heal:8}),
 recipe('earth','air','Skyquake','Launch above the floor, then split it with a low rupture.',56,[n('air',120,13,73,5),g('earth',430,24,118,21)],{lift:620,step:18}),
 recipe('earth','fire','Magma Cataclysm','Low lava fracture erupts into two flame bursts.',58,[g('earth',160,15,88,5),f('fire',345,12,95,8),n('fire',580,16,94,22)],{brace:360}),
 recipe('earth','light','Solar Bastion','Stone shield and a high radiant counterbeam.',55,[n('earth',150,12,55,8),f('light',430,23,115,20)],{brace:700,parry:280}),
 recipe('earth','dark','Abyssal Fault','Phase backward as two floor ruptures consume the path.',56,[g('earth',190,16,94,5),g('dark',450,21,120,20)],{phase:350,step:-20}),
 recipe('earth','necromancer','Grave Leviathan','Crack the ground then summon a revenant at the marked point.',59,[g('earth',130,13,85,2),m('necromancer',410,15,48,6,260),m('necromancer',690,15,61,20,340)],{brace:420}),
 recipe('earth','summoner','Titan Familiar','An earth pulse and two orbiting guardian attacks.',57,[g('earth',150,13,82,4),n('summoner',340,12,70,5),n('summoner',550,16,95,18)],{brace:540}),
 recipe('water','air','Frost Cyclone','High gust into a freezing low wave; jump or move out.',56,[f('air',125,14,91,5),g('water',390,22,112,13,310)],{lift:330,heal:6}),
 recipe('water','fire','Steam Nova','Tidal wave followed by a close steam eruption and flame ring.',57,[g('water',160,12,83,4),n('fire',345,14,72,8),n('water',570,16,101,18)],{heal:8}),
 recipe('water','light','Prismatic Tide','Radiant wave, then low tide; clean hits restore health.',55,[hit('light',160,15,95,'forward',5,170,5),hit('water',390,21,125,'ground',16,210,7)],{parry:300,heal:6}),
 recipe('water','dark','Blackwater Eclipse','Slip backward through danger, then flood and shadow strike.',56,[g('water',155,16,105,6),f('dark',430,21,118,19)],{phase:500,step:-20}),
 recipe('water','necromancer','Drowned Revenant','Catch the rival with a wave and summon draining grave strikes.',58,[g('water',130,13,87,2),hit('necromancer',360,14,43,'spot',3,220,5),hit('necromancer',640,16,59,'spot',10,310,6)],{heal:7}),
 recipe('water','summoner','Leviathan Pact','Tidal pulse and two pursuing spirit waves.',57,[g('water',125,12,80,4),n('summoner',340,13,77,5),n('summoner',580,16,102,19)],{heal:9}),
 recipe('air','fire','Phoenix Vortex','Leap forward with wind, then two searing shock rings.',58,[f('air',100,13,81,4),n('fire',330,13,71,7),n('fire',580,17,98,22)],{step:23,lift:540}),
 recipe('air','light','Heavenly Tempest','Aerial wind blade and long radiant beam.',56,[f('air',120,15,92,7),f('light',390,22,125,20)],{lift:440,parry:260}),
 recipe('air','dark','Void Hurricane','Dash through with phase, then concentric shadow and wind rings.',58,[n('dark',150,12,60,3),n('air',360,13,82,8),n('dark',585,17,110,22)],{phase:330,step:28,lift:340}),
 recipe('air','necromancer','Spectral Cyclone','A gust scatters the rival; staggered ground revenants follow.',58,[f('air',115,12,80,2),m('necromancer',360,14,45,4,235),m('necromancer',620,16,60,18,300)],{lift:300}),
 recipe('air','summoner','Astral Hurricane','Air rush and two chasing familiar bursts.',57,[f('air',100,12,82,4),n('summoner',315,13,78,7),n('summoner',540,16,102,20)],{step:22,lift:500}),
 recipe('fire','light','Solar Phoenix','Blazing dash and two radiant beams; brief parry on cast.',59,[f('fire',105,14,74,5),f('light',325,13,104,8),f('light',560,17,132,23)],{step:19,parry:260}),
 recipe('fire','dark','Hellfire Eclipse','Phase forward then detonate infernal and void rings.',60,[n('dark',125,13,63,5),n('fire',350,14,82,6),n('dark',620,18,111,23)],{phase:370,step:22,cooldown:6400}),
 recipe('fire','necromancer','Infernal Revenant','Flame strike then burning revenants erupt from a fixed mark.',58,[f('fire',125,13,77,3),m('necromancer',380,14,44,4,240),m('necromancer',650,17,58,16,330)]),
 recipe('fire','summoner','Phoenix Legion','Dash into flame and call two ember spirits.',59,[f('fire',100,13,75,4),n('summoner',315,14,76,6),n('fire',570,17,105,24)],{step:21}),
 recipe('light','dark','Twilight Verdict','Parry within the light, then a shadow ring and radiant beam.',60,[n('dark',185,12,65,6),f('light',425,17,120,9),n('dark',670,15,98,20)],{parry:430,phase:180,cooldown:6500}),
 recipe('light','necromancer','Hallowed Revenant','A flash protects a delayed pair of grave marks.',58,[f('light',145,14,91,4),m('necromancer',390,14,44,4,240),m('necromancer',660,15,60,16,330)],{parry:360}),
 recipe('light','summoner','Celestial Familiars','Radiant beam and two spirit arcs; clean hits heal.',57,[hit('light',140,13,89,'forward',4,170,4),n('summoner',335,13,77,6),hit('summoner',560,16,106,'near',19,220,4)],{parry:220}),
 recipe('dark','necromancer','Abyssal Reanimation','Phase backward as the ground opens in staggered marks.',59,[f('dark',145,13,98,4),m('necromancer',370,14,44,4,280),m('necromancer',650,17,62,19,360)],{phase:550,step:-16}),
 recipe('dark','summoner','Void Familiar','Slip through attacks, summon two shadow familiar rings.',58,[n('dark',135,12,63,5),n('summoner',340,14,82,6),n('dark',605,17,108,23)],{phase:400,step:18}),
 recipe('necromancer','summoner','Phantom Legion','A marked revenant and two near spirits strike in sequence.',60,[m('necromancer',190,14,44,3,210),n('summoner',390,14,84,9),n('summoner',650,17,107,23)],{cooldown:6500}),
];
const key=(a:Discipline,b:Discipline)=>[a,b].sort().join(':');
const map=new Map(FUSIONS.map(p=>[key(...p.schools),p]));
export function fusionPlan(a:Discipline,b:Discipline):FusionPlan|undefined{return a===b?undefined:map.get(key(a,b));}
export const fusionUnlocked=(mask:number)=>mask===1023;
export const FUSION_ACTIONS=['fusion-earth','fusion-water','fusion-air','fusion-fire','fusion-light','fusion-dark','fusion-necromancer','fusion-summoner'] as const;
export function fusionAction(action:string):Discipline|null{const i=(FUSION_ACTIONS as readonly string[]).indexOf(action);return i<0?null:FUSION_SCHOOLS[i]!;}
