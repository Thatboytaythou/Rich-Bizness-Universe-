import type {Discipline} from './samurai-disciplines.ts';
import type {FusionPlan,FusionPulse} from './samurai-fusions.ts';
export const FUSION_FINISH_WINDOW=1050;
export type FusionBranch='sky'|'ground';
export type FusionConfirm={id:number;plan:FusionPlan;primary:Discipline;catalyst:Discipline;next:number;until:number;health:number};
export function newFusionConfirm(id:number,plan:FusionPlan,primary:Discipline,catalyst:Discipline,health:number):FusionConfirm{
 return {id,plan,primary,catalyst,next:0,until:0,health};
}
export function fusionContact(state:FusionConfirm|null,id:number,index:number,clean:boolean,now:number):FusionConfirm|null{
 if(!state||state.id!==id)return state; // never mutate a newer cast
 if(!clean||state.next!==index||state.until)return null;
 const next=state.next+1;
 return {...state,next,until:next===state.plan.pulses.length?now+FUSION_FINISH_WINDOW:0};
}
export function fusionInterrupted(state:FusionConfirm|null,hp:number,stunned:boolean,now:number):FusionConfirm|null{
 if(!state||stunned||hp<state.health||state.until&&now>=state.until)return null;
 state.health=hp;return state;
}
export function fusionReady(state:FusionConfirm|null,now:number){return !!state&&state.next===state.plan.pulses.length&&state.until>now;}
export type FinisherPulse=FusionPulse&{laneOverride:'high'|'low';finisher?:FusionBranch};
export function fusionFinisher(state:FusionConfirm,branch:FusionBranch){
 const sky=branch==='sky',laneOverride=sky?'high':'low',target=sky?'forward':'ground';
 const pulse=(kind:Discipline,delay:number,damage:number,reach:number,push:number,stun:number,finisher?:FusionBranch):FinisherPulse=>({kind,delay,damage,reach,target,push,stun,hitHeal:0,laneOverride,...(finisher?{finisher}:{})});
 return {name:state.plan.name+' · '+(sky?'Sky Break':'Ground Break'),branch,recovery:430,step:sky?18:14,
  pulses:[pulse(state.primary,110,sky?10:8,sky?85:92,4,170),pulse(state.catalyst,285,sky?12:10,sky?105:112,sky?17:23,390,branch)]};
}
