import assert from 'node:assert/strict';
import {createCareerCloud} from '../apps/web/src/pages/games/samurai-career-cloud.ts';
import {newCareer,careerPoints,careerSchool,completeCareerBattle,learnCareerSkill,equipCareerSkill} from '../apps/web/src/pages/games/samurai-career.ts';
const states=new Map(),events=new Map();let offline=false,lose=false;
const send=async(owner,event)=>{
 if(offline)throw Error('offline');
 const r=states.get(owner)??{state:newCareer(),revision:0};states.set(owner,r);
 let accepted=true;
 if(event&&!events.has(owner+event.id)){
  const c=r.state;accepted=event.action==='battle'?completeCareerBattle(c,event.school):event.action==='learn'?learnCareerSkill(c,event.school,event.node):equipCareerSkill(c,event.school,event.node);
  if(accepted){events.set(owner+event.id,true);r.revision++;}
 }
 if(lose&&event){lose=false;throw Error('lost reply after commit');}
 return {owner,state:structuredClone(r.state),revision:r.revision,accepted,reason:accepted?'':'Conflict'};
};
function storage(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};}
const phoneStore=storage(),pcStore=storage();let owner='a';const phone=createCareerCloud(phoneStore,()=>owner,send,()=>{}),pc=createCareerCloud(pcStore,()=>owner,send,()=>{});
await phone.sync();await pc.sync();
offline=true;for(let i=0;i<10;i++)assert.ok(phone.enqueue('a','battle','fire',null));await phone.sync();
assert.equal(careerPoints(phone.snapshot(),'fire'),1);assert.equal(phone.status().pending,10);
offline=false;lose=true;await phone.sync();assert.equal(phone.status().pending,10,'lost response retains outbox');
await phone.sync();assert.equal(phone.status().pending,0);assert.equal(careerSchool(phone.snapshot(),'fire').battles,10,'retry does not double count');
await pc.sync();assert.equal(careerPoints(pc.snapshot(),'fire'),1);
assert.ok(pc.enqueue('a','learn','fire',0));await pc.sync();await phone.sync();assert.equal(careerSchool(phone.snapshot(),'fire').skills,1);assert.equal(careerPoints(phone.snapshot(),'fire'),0);
assert.ok(!phone.enqueue('a','learn','fire',1));assert.ok(!phone.enqueue('a','battle','water',null));
owner='b';assert.equal(careerSchool(phone.snapshot(),'fire').skills,0);assert.ok(!phone.enqueue('a','battle','fire',null));await phone.sync();
owner='a';assert.equal(careerSchool(phone.snapshot(),'fire').skills,1);console.log('SAMURAI_CAREER_CLOUD_PASS offline queue, lost reply, same-account phone/PC sync, no double point, focus and identity isolation');
