import type {Discipline} from './samurai-disciplines';

export type SkillMod='damage'|'reach'|'push'|'cost'|'wind'|'cooldown'|'recovery'|'brace'|'heal'|'lift'|'step'|'parry'|'phase'|'stun'|'burn'|'hitHeal';
type Node={name:string;mods:Partial<Record<SkillMod,number>>;capstoneText?:string};
const node=(name:string,mods:Node['mods']):Node=>({name,mods});
const cap=(name:string,capstoneText:string):Node=>({name,mods:{},capstoneText});

// 0 foundation; 1–4 offense; 5–7 technique; 8 mastery; 9 signature.
export const treeNeeds=[[],[0],[0],[1],[1],[2],[2],[4,5],[3,6],[3,6]] as const;
export const skillTrees={
 earth:[
  node('Stone Bones',{brace:150}),node('Fault Edge',{damage:3}),node('Wide Fracture',{reach:12}),node('Boulder Throw',{push:7}),
  node('Ramified Quake',{stun:65}),node('Packed Clay',{cost:6}),node('Deep Bedrock',{brace:260}),
  node('Early Tremor',{wind:42}),node('Mountain Rhythm',{cooldown:320,recovery:28}),
  cap('Continental Break','A second, wider quake follows Faultline. Your brace lasts longer.'),
 ],
 water:[
  node('Springwater',{heal:4}),node('Riptide',{damage:2}),node('Long Current',{reach:14}),node('Undertow Pull',{push:5,stun:48}),
  node('Salt Cut',{damage:4}),node('Clear Channel',{recovery:40}),node('Wellspring',{heal:6,hitHeal:2}),
  node('Stillwater Reserve',{cost:8}),node('Flood Cycle',{wind:32,cooldown:350}),
  cap('Tidal Eclipse','A second wave follows. Confirmed hits restore more health.'),
 ],
 air:[
  node('Tailwind',{step:8}),node('Gale Edge',{damage:3}),node('Lift Draft',{lift:210}),node('Cyclone Reach',{reach:18}),
  node('Jet Strafe',{step:11,recovery:25}),node('Pressure Drop',{wind:38}),node('Jetstream',{cost:7,lift:130}),
  node('Spiral Burst',{push:8,stun:32}),node('Open Sky',{cooldown:380,lift:150}),
  cap('Tempest Breaker','A second airborne strike follows the dash, and lift lasts longer.'),
 ],
 fire:[
  node('Coal Heart',{burn:1}),node('Flare Fist',{damage:4}),node('Heat Haze',{step:7}),node('Wildfire',{burn:2}),
  node('Furnace Reach',{reach:12}),node('Short Fuse',{wind:32}),node('Flame Economy',{cost:7}),
  node('Backdraft',{push:8,stun:32}),node('Furnace Cycle',{recovery:37,cooldown:390}),
  cap('Inferno Chain','A clean Cinder Rush leaves a third ember. Equip Inferno Chain to unleash three flame dragons.'),
 ],
 light:[
  node('Morning Mantle',{parry:140}),node('Sunblade',{damage:3}),node('Halo Span',{reach:13}),node('Prismatic Edge',{stun:52,damage:2}),
  node('Sunward Step',{step:8}),node('Flashpoint',{wind:40}),node('Long Dawn',{parry:220,cost:5}),
  node('Lumen Return',{hitHeal:5}),node('Daybreak Rhythm',{cooldown:350,recovery:30}),
  cap('Solar Reversal','A successful Dawn Guard parry sends a damaging return flash at the rival.'),
 ],
 dark:[
  node('Veil Step',{phase:90}),node('Void Edge',{damage:3}),node('Long Shadow',{reach:14}),node('Blackglass Hit',{stun:60}),
  node('Retreating Edge',{step:11}),node('Quick Fade',{wind:38}),node('Deep Phase',{phase:160,cost:6}),
  node('Eclipse Press',{damage:3,recovery:30}),node('Midnight Cycle',{cooldown:375,phase:65}),
  cap('Eclipse Veil','Night Slip leaves a delayed shadow strike and the first dodge refunds Aura.'),
 ],
 necromancer:[
  node('Grave Radius',{reach:7}),node('Bone Choir',{damage:4}),node('Restless Mark',{wind:65}),node('Grave Weight',{push:10,stun:50}),
  node('Grave Hunger',{hitHeal:5}),node('Echo Retrieval',{recovery:42}),node('Bone Bargain',{cost:7,wind:42}),
  node('Grave Resonance',{damage:5}),node('Midnight Rite',{cooldown:380,reach:6}),
  cap('Twin Revenants','Four puppets pursue nearby rivals for 30 seconds when equipped and cast.'),
 ],
 summoner:[
  node('Spirit Leash',{reach:10}),node('Twin Fangs',{damage:2}),node('Fast Call',{wind:55}),node('Familiar Grip',{stun:45}),
  node('Trail Guide',{reach:11,step:8}),node('Soft Landing',{recovery:38}),node('Spirit Bargain',{cost:7}),
  node('Pact Mend',{hitHeal:3}),node('Call Again',{cooldown:410,damage:1}),
  cap('Astral Pack','The familiar makes a fourth, wider pass after the original three.'),
 ],
} as const satisfies Record<Discipline,readonly [Node,Node,Node,Node,Node,Node,Node,Node,Node,Node]>;
const names:Record<SkillMod,string>={damage:'power damage',reach:'px reach',push:'px knockback',cost:'less Aura cost',wind:'ms faster pulses',
 cooldown:'ms less cooldown',recovery:'ms less recovery',brace:'ms more brace',heal:'health on cast',lift:'ms more flight',
 step:'px more cast movement',parry:'ms more parry time',phase:'ms more phase time',stun:'ms more stagger',burn:'ember damage',hitHeal:'health on clean hit'};
export function skillDescription(skill:Node){return skill.capstoneText??Object.entries(skill.mods).map(([key,value])=>`+${value} ${names[key as SkillMod]}`).join(' · ');}
export const treeComplete=(mask:number,index:number)=>Boolean(mask&(1<<index));
export const treeCount=(mask:number)=>treeNeeds.reduce((sum,_,i)=>sum+Number(treeComplete(mask,i)),0);
export function treeCanBuy(mask:number,index:number){return Number.isInteger(index)&&index>=0&&index<10&&!treeComplete(mask,index)&&treeNeeds[index]!.every(i=>treeComplete(mask,i));}
export function skillEffects(key:Discipline,mask:number){
 const out:Partial<Record<SkillMod,number>>={};
 skillTrees[key].forEach((node,index)=>{
  if(treeComplete(mask,index))for(const [field,value] of Object.entries(node.mods)){
   const mod=field as SkillMod;out[mod]=(out[mod]??0)+value;
  }
 });
 return out;
}
