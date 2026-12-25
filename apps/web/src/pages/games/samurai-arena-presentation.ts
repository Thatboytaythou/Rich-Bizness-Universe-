// One read-only combat presentation for the arena, quick arts, and full tree.
// It projects the actual authoritative build and timer; it never changes
// combat, unlocks, points, network state, or account records.
import type {Discipline} from './samurai-disciplines.ts';
import {skillCooldowns,type SkillClock} from './samurai-active-skills.ts';
export type ArenaBuild={school:Discipline|'none';skills:number;slot:number};
export type ArenaPowerInput={
 match:boolean;guest:boolean;active:boolean;now:number;solo:ArenaBuild;
 host: ArenaBuild;guestBuild:ArenaBuild;remote?: (ArenaBuild & {sc:readonly number[];fc:number})|undefined;
 soloClock:SkillClock;hostClock:SkillClock;guestClock:SkillClock;
 soloFusion:number;hostFusion:number;guestFusion:number;
 aura:readonly [number,number];summonWait:(side:0|1,school:Discipline,slot:number)=>number;
};
export function arenaPowerFrame(input:ArenaPowerInput){
 const side:0|1=input.match&&input.guest?1:0;
 const remote=side===1?input.remote:undefined;
 const build=input.match?(side===1?remote??input.guestBuild:input.host):input.solo;
 const clock=input.match?(side===1?input.guestClock:input.hostClock):input.soloClock;
 const fusion=input.match?(side===1?input.guestFusion:input.hostFusion):input.soloFusion;
 const {school,skills:mask,slot}=build;
 const cd=school==='none'?[]:(remote?.sc??skillCooldowns(clock,input.now)).map((wait,i)=>Math.max(wait,input.summonWait(side,school,i-1)));
 const fusionWait=remote?.fc??Math.ceil(Math.max(0,Math.max(fusion,clock.global)-input.now)/100);
 return {side,school,mask,slot,cd,aura:input.aura[side],fusionWait,active:input.active};
}
export type ArenaPowerFrame=ReturnType<typeof arenaPowerFrame>;
// A single timestamp for both fighters, all temporary network effects and
// the renderer. The old packet cannot be rejuvenated by a later draw call.
export function arenaRemoteAge(now:number,received:number){return Math.max(0,now-received);}

// Render at the display's natural rate up to 60 fps. High-refresh phones
// still poll controls and advance simulation on every animation callback;
// only the expensive canvas raster and recorded frame are rate-limited.
export function createArenaCadence(){
 const period=1000/60;
 let next=-Infinity,last=-Infinity;
 return {
  reset(){next=last=-Infinity;},
  present(now:number):number|null{
   if(!Number.isFinite(now))return null;
   if(now<last||now-last>180){next=now;last=-Infinity;}
   if(now+0.75<next)return null;
   const interval=Number.isFinite(last)?now-last:0;
   // Retain fractional phase at 90/120 Hz without doing catch-up renders.
   next=Math.max(now-period,next)+period;
   last=now;
   return interval;
  }
 };
}
