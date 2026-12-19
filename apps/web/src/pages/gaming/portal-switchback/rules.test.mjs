import assert from 'node:assert/strict';
import {COURSE,DURATION,STEP,createRun,phase,steer,tick} from './rules.mjs';
assert.equal(COURSE.length,27);
assert.ok(COURSE.every((r,i)=>r.walls.length<3&&!r.cores.some(x=>r.walls.includes(x))&&(!i||r.at>COURSE[i-1].at)));
const safe=createRun(), events=[];
while(!safe.ended){
  const r=COURSE[safe.next];
  if(r){const next=r.cores[0];while(safe.lane!==next)steer(safe,Math.sign(next-safe.lane));}
  tick(safe,STEP,e=>events.push(e));
}
assert.equal(safe.t,DURATION);assert.equal(safe.won,true);assert.equal(safe.shields,3);assert.equal(safe.cores,27);
assert.equal(events.filter(e=>e==='sector').length,2);
const unlucky=createRun();
while(!unlucky.ended){const r=COURSE[unlucky.next];if(r){while(unlucky.lane!==r.walls[0])steer(unlucky,Math.sign(r.walls[0]-unlucky.lane));}tick(unlucky,STEP);}
assert.equal(unlucky.won,false);assert.equal(unlucky.shields,0);assert.ok(unlucky.t<20);
const active=createRun();
while(active.t<2.8)tick(active,STEP);
assert.equal(phase(active),true);assert.equal(phase(active),false);
while(active.t<3.2)tick(active,STEP);
assert.equal(active.shields,3);assert.equal(active.score,90);
while(active.t<10.3&&!active.ended)tick(active,STEP);
assert.equal(phase(active),true);
console.log('PASS: 60-second route with all three worlds, all 27 cores, fail/retry state, and phase cooldown.');
