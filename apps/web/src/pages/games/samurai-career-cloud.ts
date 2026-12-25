import {CAREER_SCHOOLS,newCareer,readCareer,careerSchool,completeCareerBattle,learnCareerSkill,equipCareerSkill,type Career} from './samurai-career.ts';
import type {Discipline} from './samurai-disciplines.ts';
export const CAREER_CLOUD_KEY='rb-samurai-career-cloud-v1';
export type CareerAction='battle'|'learn'|'equip';
export type CareerEvent={id:string;action:CareerAction;school:Discipline;node:number|null};
export type CareerReply={owner:string;state:Career;revision:number;accepted:boolean;reason:string};
type RecordState={base:Career;revision:number;pending:CareerEvent[];confirmed:boolean};
type Status={phase:'local'|'syncing'|'saved'|'pending'|'conflict';pending:number;reason:string};
const initial=():RecordState=>({base:newCareer(),revision:0,pending:[],confirmed:false});
const normal=(state:unknown)=>readCareer({getItem:()=>JSON.stringify(state)},'');
function validEvent(e:unknown):e is CareerEvent{
 if(!e||typeof e!=='object')return false;const v=e as CareerEvent;
 return /^[a-f0-9-]{36}$/i.test(v.id)&&CAREER_SCHOOLS.includes(v.school)&&
  (v.action==='battle'?v.node===null:(v.action==='learn'||v.action==='equip')&&Number.isInteger(v.node)&&v.node!>=(v.action==='learn'?0:-1)&&v.node!<=9);
}
function transition(c:Career,e:CareerEvent){
 if(e.action==='battle')return completeCareerBattle(c,e.school);
 if(e.action==='learn'){
  if(careerSchool(c,e.school).skills&(1<<e.node!))return equipCareerSkill(c,e.school,e.node!);
  return learnCareerSkill(c,e.school,e.node!);
 }
 return equipCareerSkill(c,e.school,e.node!);
}
function projected(r:RecordState){const c=structuredClone(r.base);for(const e of r.pending)transition(c,e);return c;}
export function createCareerCloud(storage:Pick<Storage,'getItem'|'setItem'>,owner:()=>string,send:(owner:string,event:CareerEvent|null)=>Promise<CareerReply>,changed:()=>void){
 const busy=new Map<string,Promise<void>>(),statuses=new Map<string,Status>();
 const key=(id:string)=>CAREER_CLOUD_KEY+':'+id;
 function load(id:string):RecordState{
  try{const raw=JSON.parse(storage.getItem(key(id))??'null');if(!raw||!Array.isArray(raw.pending)||!Number.isSafeInteger(raw.revision)||raw.revision<0)return initial();
   return{base:normal(raw.base),revision:raw.revision,pending:raw.pending.filter(validEvent).slice(0,4096),confirmed:raw.confirmed===true};}
  catch{return initial();}
 }
 function save(id:string,r:RecordState){try{storage.setItem(key(id),JSON.stringify(r));return true;}catch{return false;}}
 function note(id:string,phase:Status['phase'],reason=''){statuses.set(id,{phase,pending:load(id).pending.length,reason});if(owner()===id)changed();}
 function validReply(reply:CareerReply,id:string){return reply&&reply.owner===id&&Number.isSafeInteger(reply.revision)&&reply.revision>=0&&reply.state?.version===1&&typeof reply.accepted==='boolean';}
 async function run(id:string){
  if(id==='guest'||owner()!==id)return;
  note(id,'syncing');
  try{
   const read=await send(id,null);if(!validReply(read,id)||!read.accepted)throw Error('Career service unavailable');
   let r=load(id);
   if(read.revision>=r.revision){r.base=normal(read.state);r.revision=read.revision;r.confirmed=true;}
   if(!save(id,r))throw Error('Device storage unavailable');
   let conflict='';
   while(owner()===id&&r.pending.length){
    const e=r.pending[0]!,reply=await send(id,e);
    if(!validReply(reply,id))throw Error('Career service response unavailable');
    r=load(id);
    if(reply.revision>=r.revision){r.base=normal(reply.state);r.revision=reply.revision;r.confirmed=true;}
    r.pending=r.pending.filter(x=>x.id!==e.id);
    if(!reply.accepted)conflict=reply.reason||'An action could not be applied';
    if(!save(id,r))throw Error('Device storage unavailable');
   }
   note(id,conflict?'conflict':r.pending.length?'pending':'saved',conflict);
  }catch{note(id,'pending','Career sync unavailable · queued actions kept on this device');}
 }
 function sync(id=owner()){
  const active=busy.get(id);if(active)return active;
  const p=Promise.resolve().then(()=>run(id)).finally(()=>{busy.delete(id);});busy.set(id,p);return p;
 }
 function enqueue(id:string,action:CareerAction,school:Discipline,node:number|null){
  if(id==='guest'||owner()!==id)return false;
  const r=load(id),c=projected(r);
  if(action==='equip'&&careerSchool(c,school).slot===node)return true;
  if(r.pending.length>=4096)return false;
  const e={id:crypto.randomUUID(),action,school,node};
  if(!validEvent(e)||!transition(c,e))return false;
  r.pending.push(e);if(!save(id,r))return false;
  // Defer notifications until the caller has completed its local action.
  void sync(id);return true;
 }
 function status(id=owner()):Status{
  if(id==='guest')return{phase:'local',pending:0,reason:'Guest progress stays on this device'};
  const s=statuses.get(id);if(s)return s;const r=load(id);return {phase:r.confirmed&&!r.pending.length?'saved':'pending',reason:r.confirmed?'':'Sync Rich ID career',pending:r.pending.length};
 }
 return {snapshot:(id=owner())=>projected(load(id)),enqueue,sync,status};
}
