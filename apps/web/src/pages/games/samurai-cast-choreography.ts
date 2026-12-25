import type {Discipline} from './samurai-disciplines.ts';
import {arsenalArt,type Art} from './samurai-strikes.ts';
import {skillProfile} from './samurai-skill-motion.ts';
import {activeSkill} from './samurai-active-skills.ts';
import type {Rig,Point} from './samurai-action-motion.ts';
export type Gesture='stomp'|'cast-ball'|'rolling'|'spin'|'blade'|'pull'|'thunder'|'beam'|'scatter'|'wall'|'kick'|'ward'|'heal'|'summon'|'phase'|'palm';
type Beat={at:number;school:Discipline;gesture?:Gesture|undefined};
export type CastMotion={at:number;end:number;beats:readonly Beat[];slot?:number|undefined;ultimate?:true};
const authored:Record<Art,{gesture:Gesture;beats:readonly number[]}>={
 Fireball:{gesture:'cast-ball',beats:[80]},'Fire Wheel':{gesture:'rolling',beats:[85]},
 'Fire Spin':{gesture:'spin',beats:[88,251,414]},'Air Blade':{gesture:'blade',beats:[65]},
 'Vine Whip':{gesture:'pull',beats:[95]},'Thunder Strike':{gesture:'thunder',beats:[259]},
 Thunderbolt:{gesture:'beam',beats:[99]},Thunderstorm:{gesture:'thunder',beats:[230,529,828]},
 'Needle Spray':{gesture:'scatter',beats:[60,108,156,204,252]},
 'Ice Wall':{gesture:'wall',beats:[94]},'Ice Spikes':{gesture:'stomp',beats:[97,237,377,517]},'Ice Kick':{gesture:'kick',beats:[107]},
};
export function gestureForSkill(school:Discipline,slot:number):Gesture{
 const art=arsenalArt(school,slot);if(art)return authored[art].gesture;
 const p=skillProfile(school,slot),plan=activeSkill(school,1023,slot);
 if(!plan.pulses.length)return plan.parry||plan.brace?'ward':plan.heal?'heal':'phase';
 switch(p?.kind){
 case 'fault':case 'quake':case 'seismic':case 'crush':case 'grave':case 'bone':return 'stomp';
 case 'boulder':case 'ember':case 'flame':return 'cast-ball';
 case 'vortex':case 'singularity':case 'chain':return 'pull';
 case 'cyclone':case 'halo':return 'spin';
 case 'crescent':case 'void':case 'ray':return 'blade';
 case 'beam':case 'prism':return 'beam';
 case 'meteor':return 'thunder';
 case 'spray':return 'scatter';
 case 'rampart':return 'wall';
 case 'armor':return 'ward';
 case 'spirit':case 'fang':case 'familiar':case 'pack':case 'revenant':return 'summon';
 case 'phase':case 'jet':return 'phase';
 case 'gust':return 'kick';
 default:return 'palm';
 }
}
/** The actor uses the launch beat, never delays the actual attack for poses.
 * A later independent projectile/ground eruption continues after recovery. */
export function learnedCast(school:Discipline,slot:number,at:number,end:number,linked=false):CastMotion{
 const art=arsenalArt(school,slot),plan=activeSkill(school,1023,slot),gesture=gestureForSkill(school,slot);
 const source=art?authored[art].beats:plan.pulses.length?plan.pulses.map((p,i)=>i===0&&linked?Math.min(p.delay,195):p.delay):[90];
 const max=Math.max(1,end-at-65);
 const times=[...new Set(source.filter((_,i)=>i===0||source[i]!<=max).map(n=>Math.min(n,max)))];
 return {at,end,slot,beats:times.map(delay=>({at:at+delay,school,gesture}))};
}
const copy=(r:Rig)=>r.map(([x,y])=>[x,y]) as unknown as number[][];
/** Explicit arm and leg intent, blended with school-specific weight/stance. */
export function gestureRigs(gather:Rig,release:Rig,gesture:Gesture|undefined):[Rig,Rig]{
 if(!gesture)return [gather,release];
 const a=copy(gather),b=copy(release);
 const set=(r:number[][],i:number,x:number,y:number)=>{r[i]=[x,y]};
 const offset=(r:number[][],i:number,x:number,y:number)=>{r[i]![0]!+=x;r[i]![1]!+=y};
 switch(gesture){
 case 'cast-ball':set(a,6,-11,-22);set(a,7,-4,-27);set(a,8,2,-18);set(a,9,-2,-27);offset(a,0,-3,2);set(b,6,13,-21);set(b,7,26,-24);set(b,8,18,-28);set(b,9,31,-25);offset(b,1,3,-1);break;
 case 'rolling':set(a,6,-12,-18);set(a,7,-18,-14);set(a,8,6,-18);set(a,9,12,-11);offset(a,1,-6,5);offset(b,0,2,4);offset(b,1,6,8);set(b,6,15,-13);set(b,7,30,-7);set(b,8,12,-8);set(b,9,23,-4);break;
 case 'spin':offset(a,0,-4,4);offset(a,1,-6,1);set(a,7,-24,-21);set(a,9,9,-24);set(b,6,-17,-18);set(b,7,-30,-14);set(b,8,21,-25);set(b,9,35,-28);offset(b,1,-5,1);set(b,4,14,-15);set(b,5,23,-9);break;
 case 'blade':offset(a,1,-6,-1);set(a,6,-9,-24);set(a,7,-22,-31);set(a,8,2,-18);set(a,9,-10,-24);offset(b,0,5,-1);offset(b,1,2,-2);set(b,6,-7,-18);set(b,7,-14,-20);set(b,8,19,-27);set(b,9,32,-32);break;
 case 'pull':set(a,6,13,-24);set(a,7,27,-22);set(a,8,14,-18);set(a,9,28,-16);offset(b,0,-7,2);offset(b,1,-10,2);set(b,6,-10,-21);set(b,7,-18,-26);set(b,8,4,-18);set(b,9,-7,-23);break;
 case 'thunder':offset(a,1,-3,-2);set(a,6,-11,-32);set(a,7,-5,-44);set(a,8,6,-33);set(a,9,0,-46);offset(b,1,2,-4);set(b,6,-9,-29);set(b,7,-15,-35);set(b,8,14,-35);set(b,9,22,-44);break;
 case 'beam':set(a,6,-12,-24);set(a,7,-6,-28);set(a,8,2,-19);set(a,9,-2,-23);set(b,6,15,-26);set(b,7,31,-23);set(b,8,17,-21);set(b,9,34,-23);offset(b,0,4,0);break;
 case 'scatter':set(a,6,-9,-22);set(a,7,-17,-26);set(a,8,0,-17);set(a,9,9,-21);set(b,6,15,-30);set(b,7,30,-35);set(b,8,20,-18);set(b,9,34,-15);break;
 case 'wall':offset(a,0,-2,3);set(a,7,-6,-35);set(a,9,6,-35);offset(b,0,-2,2);set(b,6,6,-22);set(b,7,16,-16);set(b,8,17,-28);set(b,9,24,-21);break;
 case 'stomp':offset(a,0,-4,-2);offset(a,1,-4,-1);set(a,4,10,-18);set(a,5,4,-10);set(a,7,-15,-27);set(a,9,9,-24);offset(b,0,3,3);offset(b,1,4,5);set(b,4,10,-6);set(b,5,17,0);set(b,6,10,-16);set(b,7,18,-8);set(b,8,19,-15);set(b,9,30,-6);break;
 case 'kick':offset(a,0,-3,2);set(a,4,8,-20);set(a,5,0,-13);set(a,7,-17,-20);set(a,9,10,-23);offset(b,1,-10,-2);set(b,4,17,-22);set(b,5,32,-27);set(b,6,-12,-24);set(b,7,-20,-24);set(b,8,0,-21);set(b,9,11,-22);break;
 case 'ward':offset(a,0,-2,2);set(a,6,2,-24);set(a,7,8,-32);set(a,8,7,-20);set(a,9,14,-29);offset(b,1,-3,1);set(b,6,7,-27);set(b,7,15,-34);set(b,8,8,-18);set(b,9,19,-24);break;
 case 'heal':set(a,7,-4,-24);set(a,9,4,-24);set(b,6,-12,-20);set(b,7,-15,-30);set(b,8,10,-22);set(b,9,14,-30);offset(b,1,-2,-2);break;
 case 'summon':set(a,6,-9,-19);set(a,7,-2,-17);set(a,8,6,-23);set(a,9,2,-27);set(b,6,-14,-25);set(b,7,-24,-23);set(b,8,14,-29);set(b,9,27,-32);offset(b,1,-3,-1);break;
 case 'phase':offset(a,0,-7,2);offset(a,1,-8,2);set(a,7,-18,-23);set(a,9,-5,-22);offset(b,0,-3,0);offset(b,1,6,0);set(b,6,-4,-29);set(b,7,-15,-32);set(b,8,17,-23);set(b,9,33,-23);break;
 case 'palm':set(a,7,-9,-25);set(a,9,1,-21);set(b,6,9,-21);set(b,7,19,-21);set(b,8,18,-25);set(b,9,32,-26);break;
 }
 return [a as unknown as Rig,b as unknown as Rig];
}

export function castBeatState(m:CastMotion,t:number){
 const start=(i:number)=>{
  if(i===0)return m.at;
  const previous=m.beats[i-1]!.at,at=m.beats[i]!.at;
  return Math.max(m.at,at-65,previous+Math.min(18,(at-previous)*.30));
 };
 let index=0;while(index+1<m.beats.length&&t>=start(index+1))index++;
 const beat=m.beats[index];if(!beat)return null;
 const begin=start(index);
 return {index,beat,begin,progress:Math.max(0,Math.min(1,(t-begin)/Math.max(1,beat.at-begin))),age:t-beat.at};
}
export function castGestureTip(gesture:Gesture|undefined):number{ return gesture==='stomp'||gesture==='kick'?5:gesture==='pull'?7:9; }
/** A weighted chamber and a fast limb-specific release. Offset is zero
 * at the authoritative release beat, so contact timing and reach are fixed. */
export function accentCast(j:number[],gesture:Gesture|undefined,p:number){
 if(p<=0||p>=1)return;
 const tip=castGestureTip(gesture),coil=p<.46?Math.sin(Math.PI*p/.46):0,release=p>.46?Math.sin(Math.PI*(p-.46)/.54):0;
 const lift=gesture==='thunder'? -9:gesture==='stomp'?5:gesture==='kick'?-12:gesture==='blade'?-8:gesture==='rolling'?8:gesture==='pull'?-3:-4;
 j[0]!-=coil*3;j[1]!+=coil*2;j[2]!-=coil*4;j[3]!+=coil*2;
 j[tip*2]!+=release*(gesture==='pull'?-4:3);j[tip*2+1]!+=release*lift;
 if(tip===5){j[8]!+=release*3;j[9]!+=release*lift*.45;}
 else{const elbow=tip===7?6:8;j[elbow*2]!+=release*2;j[elbow*2+1]!+=release*lift*.4;const other=tip===7?9:7;j[other*2]!-=coil*3;}
}
