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

// Third active move per school. All are unranked-only, spend Aura up front,
// and still resolve each wave against the actual guard, height and position.
export const HAVOC_ULTIMATE_COST=80;
export const HAVOC_ULTIMATE_COOLDOWN=6500;
type Ultimate=Omit<Technique,'cost'|'cooldown'> & {recovery:number};
export const havocUltimates:Record<Discipline,Ultimate>={
 earth:{name:'Titan Rupture',tip:'Two ground fault lines, with a short defensive brace.',recovery:470,brace:580,pulses:[wave(185,15,82,'ground',6,230),wave(410,20,108,'ground',24,360)]},
 water:{name:'Leviathan Tide',tip:'Recover health, then wash the arena with two ground waves.',recovery:420,heal:10,pulses:[{...wave(150,11,92,'ground',5,230),hitHeal:6},{...wave(370,16,112,'ground',18,290),hitHeal:5}]},
 air:{name:'Tempest Crown',tip:'Rise into the air and launch two wind rings around you.',recovery:410,lift:600,pulses:[wave(145,14,65,'near',6,220),wave(360,17,83,'near',19,330)]},
 fire:{name:'Solar Cataclysm',tip:'Step into a close shockwave, then unleash a second blast.',recovery:450,step:18,pulses:[wave(140,17,52,'near',9,230),wave(370,20,72,'near',23,360)]},
 light:{name:'Celestial Verdict',tip:'A brief parry protects a delayed pair of directed beams.',recovery:440,parry:320,pulses:[wave(160,14,84,'forward',5,240),wave(380,18,110,'forward',21,320)]},
 dark:{name:'Event Horizon',tip:'Phase backward and release an expanding singularity centered on you.',recovery:450,phase:280,step:-15,pulses:[wave(175,15,65,'near',9,240),wave(405,18,90,'near',20,320)]},
 necromancer:{name:'Grave Sovereign',tip:'Mark the rival’s ground position; two eruptions punish anyone who stays.',recovery:490,pulses:[wave(275,17,26,'spot',0,300),wave(525,22,38,'spot',22,380)]},
 summoner:{name:'Astral Legion',tip:'Three spirits strike at increasing radius as long as you stay nearby.',recovery:520,pulses:[wave(120,9,48,'near',4,160),wave(300,10,60,'near',7,200),wave(510,17,80,'near',23,340)]},
};

export const HAVOC_AWAKEN_COST=60;
export const HAVOC_AWAKEN_DURATION=6000;
export const HAVOC_AWAKEN_COOLDOWN=12000;
type Awakening={name:string;tip:string;speed:number;jump:number;dash:number;wind:number;
 armor:number;damage:number;heal:number;stagger:number;zeroChip:boolean;spirit:boolean};
const awake=(name:string,tip:string,mods:Partial<Awakening>):Awakening=>({
 name,tip,speed:1,jump:1,dash:0,wind:1,armor:1,damage:0,heal:0,stagger:0,zeroChip:false,spirit:false,...mods
});
export const havocAwakenings:Record<Discipline,Awakening>={
 earth:awake('Titan Armor','Take 30% less strike damage, with heavier footing.',{armor:.7,speed:.86}),
 water:awake('Leviathan Flow','Recover 3 HP per clean melee hit; move faster.',{heal:3,speed:1.14}),
 air:awake('Tempest Form','Run 28% faster, jump higher and dash farther.',{speed:1.28,jump:1.25,dash:12}),
 fire:awake('Inferno Form','Clean melee hits ignite for 3 extra damage.',{damage:3,speed:1.08}),
 light:awake('Radiant Aegis','Correct blocks take no chip damage.',{zeroChip:true,speed:1.06}),
 dark:awake('Void Shade','20% faster attack startup and longer dashes.',{wind:.8,dash:12}),
 necromancer:awake('Revenant Crown','Clean melee hits stagger rivals 120 ms longer.',{stagger:120}),
 summoner:awake('Astral Host','Clean melee hits call a short-range spirit follow-up; 650 ms recharge.',{spirit:true,speed:1.08}),
};
