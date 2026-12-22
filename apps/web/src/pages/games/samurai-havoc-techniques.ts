import type {Discipline,SpellPulse} from './samurai-disciplines';

type Technique={
 name:string; tip:string; cost:number; cooldown:number;
 step?:number; lift?:number; heal?:number; brace?:number; parry?:number; phase?:number;
 pulses:SpellPulse[];
};
const wave=(delay:number,damage:number,reach:number,target:SpellPulse['target'],push=0,stun=130):SpellPulse=>
 ({delay,damage,reach,target,push,stun,hitHeal:0});

// Havoc-only moves share the player's Aura but cool down independently of the signature.
export const havocTechniques:Record<Discipline,Technique>={
 earth:{name:'Stone Bastion',tip:'Brace in place and shove back rivals at close range.',cost:25,cooldown:2500,brace:560,pulses:[wave(180,8,30,'near',20)]},
 water:{name:'Slipstream',tip:'Slide backward and recover health without needing to hit.',cost:25,cooldown:3100,step:-29,heal:12,pulses:[]},
 air:{name:'Gale Step',tip:'Lift backward out of ground range with a short gust.',cost:25,cooldown:2200,step:-34,lift:430,pulses:[wave(90,6,32,'near',8)]},
 fire:{name:'Flashpoint',tip:'Burst around your fighter for close-range pressure on either side.',cost:30,cooldown:2000,pulses:[wave(100,11,40,'near',10)]},
 light:{name:'Halo Counter',tip:'Absorb the next hit and return a flash if the rival is close.',cost:25,cooldown:2800,parry:380,pulses:[]},
 dark:{name:'Phantom Step',tip:'Phase forward through a committed attack; no damage on cast.',cost:25,cooldown:2500,phase:230,step:40,pulses:[]},
 necromancer:{name:'Grave Snare',tip:'Mark the floor under the rival. Grounded rivals caught there are staggered.',cost:25,cooldown:2400,pulses:[wave(325,8,19,'spot',0,430)]},
 summoner:{name:'Wisp Screen',tip:'Send two close-range wisps to interrupt pressure while you move.',cost:30,cooldown:2700,pulses:[wave(105,5,32,'near',5),wave(370,5,44,'near',12)]},
};
