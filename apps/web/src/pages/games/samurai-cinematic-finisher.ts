// Cinematics are an authoritative combat presentation receipt, not an attack.
// Only the existing, successful Ultimate collision path may confirm one.
import type {Discipline} from './samurai-disciplines.ts';
import {havocUltimates} from './samurai-havoc-techniques.ts';
export const FINISHER_WINDOW=960;
export const FINISHER_SCHOOLS=['earth','water','air','fire','light','dark','necromancer','summoner'] as const;
export type FinisherState={stage3?:boolean;applied?:boolean;kind:Discipline|null;side:0|1;first:number;at:number;x:number;y:number;face:number;hits:number;damage:number};
export const freshFinisher=():FinisherState=>({kind:null,side:0,first:-1,at:-1,x:0,y:0,face:1,hits:0,damage:0});
export type FinisherContact={kind:Discipline;castName:string;ultimate?:boolean;target?:string;side:0|1;x:number;y:number;face:number;damage:number;now:number;clean:boolean};
const limit=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
export function confirmFinisher(state:FinisherState,contact:FinisherContact){
 const {kind,castName,ultimate,target,side,x,y,face,damage,now,clean}=contact;
 if(!clean||!ultimate||target==='burn'||castName!==havocUltimates[kind]?.name||!Number.isFinite(now)||now<0||!Number.isFinite(damage)||damage<=0||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(face)||!(side===0||side===1)||face===0)return false;
 const continuing=state.kind===kind&&state.side===side&&now>=state.at&&now-state.first<=750;
 // Both standard two-pulse and the three-pulse Astral Legion are finite.
 const max=havocUltimates[kind].pulses.length;
 if(continuing&&(now===state.at||state.hits>=max))return false;
 if(!continuing){state.stage3=false;state.applied=false;state.kind=kind;state.side=side;state.first=now;state.hits=0;state.damage=0;}
 state.at=now;state.x=limit(Math.round(x),0,384);state.y=limit(Math.round(y),0,176);state.face=face<0?-1:1;
 state.hits++;state.damage=limit(state.damage+Math.round(damage),0,100);
 return true;
}
// Quantized world-space anchor and age: no busy or combat state travels here.
export type FinisherWire=[side:0|1,kind:number,x:number,y:number,face:number,hits:number,damage:number,age:number];
export function finisherWire(states:readonly FinisherState[],now:number):FinisherWire[]{
 return states.slice(0,2).flatMap(s=>{
  const index=s.kind===null?-1:FINISHER_SCHOOLS.indexOf(s.kind),age=now-s.at;
  if(index<0||s.hits===0||age<0||age>=FINISHER_WINDOW)return [];
  return [[s.side,index,s.x,s.y,s.face,s.hits,s.damage,Math.floor(age/10)] as FinisherWire];
 });
}
export function validFinisherWire(v:unknown):v is FinisherWire[]{
 const int=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isInteger(x)&&x>=a&&x<=b;
 return Array.isArray(v)&&v.length<=2&&new Set(v.map(s=>Array.isArray(s)?s[0]:null)).size===v.length&&v.every(s=>Array.isArray(s)&&s.length===8&&(s[0]===0||s[0]===1)&&int(s[1],0,7)&&int(s[2],0,384)&&int(s[3],0,176)&&(s[4]===-1||s[4]===1)&&int(s[5],1,s[1]===7?3:2)&&int(s[6],1,100)&&int(s[7],0,Math.ceil(FINISHER_WINDOW/10)-1));
}
export function finisherCamera(wires:readonly FinisherWire[],elapsed=0,reduced=false):readonly [number,number]{
 if(reduced)return [0,0];
 let x=0,y=0;
 for(const [,,,,face,hits,,age] of wires){
  const t=age*10+Math.max(0,elapsed);
  if(t>=230)continue;
  const envelope=Math.sin(Math.PI*t/230)*(hits>1?2.5:1.3);
  x+=face*envelope*Math.cos(t/23);y-=envelope*Math.sin(t/41)*.7;
 }
 return [Math.round(limit(x,-3,3)*10)/10,Math.round(limit(y,-2,2)*10)/10];
}
