import assert from 'node:assert/strict';
import {newMemory,memoryAction,memoryView,intervalFor,lengthFor,expectedPattern,botAttempt} from '../apps/web/src/pages/games/color-memory-engine.ts';
import {validBody} from '../api/games/color-memory.js';
const ids=['a','b','c','d'];const rand=()=>.25;let now=2000;
function action(s,id,a,input){return memoryAction(s,id,a,now,rand,input)}
for(const capacity of [2,3,4]){
 let s=newMemory('a',capacity,5,'arcade',true);
 for(const id of ids.slice(1,capacity))s=action(s,id,'join');
 assert.equal(s.seats.length,capacity);assert.throws(()=>action(s,'z','join'),/room_unavailable/);
 assert.throws(()=>action(s,'b','start'),/not_available/);
 s=action(s,'a','start');
 assert.throws(()=>action(s,'b','watch'),/not_your_turn/);
 for(let r=1;r<=5;r++)for(let i=0;i<capacity;i++){
  assert.equal(s.round,r);assert.equal(s.turn,i);
  s=action(s,ids[i],'watch');
  assert.equal(s.pattern.length,lengthFor(r));assert.equal(memoryView(s,ids[i],now).pattern.length,lengthFor(r));
  assert.equal(memoryView(s,ids[(i+1)%capacity],now).pattern.length,0);
  assert.equal('id' in memoryView(s,ids[i],now).seats[0],false);
  assert.throws(()=>action(s,'outsider','read'),/room_unavailable/);
  assert.throws(()=>action(s,ids[i],'submit',s.pattern),/invalid_attempt/);
  now=s.inputAt+100;assert.equal(memoryView(s,ids[i],now).pattern.length,0);
  assert.throws(()=>action(s,ids[i],'submit',[1]),/incomplete_attempt/);
  const old=s;
  s=action(s,ids[i],'submit',i===0?s.pattern:[0]);
  assert.equal(s.seats[i].perfect,i===0?r:0);
  assert.ok(s.seats[0].score>0);
  assert.throws(()=>action(s,ids[i],'submit',old.pattern),/not_your_turn|invalid_attempt/);
  now+=100;
 }
 assert.equal(s.phase,'complete');assert.ok(s.seats[0].score>s.seats[1].score);
 s=action(s,'a','rematch');assert.equal(s.phase,'ready');assert.equal(s.seats[0].score,0);
 now=s.readyDeadline+5;s=action(s,'b','read');assert.equal(s.turn,1);
 s=action(s,'b','watch');now=s.deadline;s=action(s,'a','read');assert.equal(s.phase,'ready');
}
const local=newMemory('a',4,8,'family',false);assert.equal(local.seats.length,4);
assert.ok(intervalFor({...local,round:8})<intervalFor(local));assert.ok(intervalFor({...local,level:'elite'})<intervalFor(local));
assert.ok(validBody({action:'create',capacity:4,rounds:5,level:'elite'}));
assert.ok(!validBody({action:'create',capacity:5,rounds:5,level:'elite'}));
assert.ok(!validBody({action:'submit',code:'AABBCCDDEEFF',version:0,inputs:[4]}));
assert.ok(validBody({action:'submit',code:'AABBCCDDEEFF',version:0,inputs:[0,1,2,3]}));
console.log('COLOR_MEMORY_ENGINE_PASS: 2/3/4 seats, all rounds, escalating patterns, private projection, timed attempts, scoring, timeout, rematch, server validation');

assert.deepEqual(expectedPattern([0,1,3],'reverse'),[3,1,0]);
assert.deepEqual(expectedPattern([0,1,3],'shift'),[1,2,0]);
for(const rule of ['classic','reverse','shift']){
 let s=newMemory('a',2,5,'elite',false,rule,true);
 assert.equal(s.seats[1].bot,true);
 s=action(s,'local-0','start');
 for(let round=1;round<=5;round++){
  for(let seat=0;seat<2;seat++){
   const id='local-'+seat;let j=0;s=memoryAction(s,id,'watch',now,()=>[.01,.3,.9,.5][j++%4]);
   const inputs=seat===0?expectedPattern(s.pattern,rule):botAttempt(s,()=>round===2?.99:.01);
   now=s.inputAt+1000;s=action(s,id,'submit',inputs);now+=100;
  }
 }
 assert.equal(s.phase,'complete');assert.equal(s.seats[0].streak,5);assert.equal(s.seats[0].bestStreak,5);assert.equal(s.seats[1].bestStreak,3);
 s=action(s,'local-0','rematch');assert.equal(s.seats[0].bestStreak,0);
}
assert.ok(validBody({action:'create',capacity:4,rounds:5,level:'elite',rule:'reverse'}));
assert.ok(!validBody({action:'create',capacity:4,rounds:5,level:'elite',rule:'bad'}));
assert.equal(newMemory('a',4,5,'family',true,'shift',true).seats[0].bot,false);
console.log('COLOR_MEMORY_VARIANTS_PASS: Echo, Reverse, Shift, streaks, AI wins/misses, rematch, no online bots');
