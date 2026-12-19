import assert from 'node:assert/strict';
import {retryPlan,scoreTarget,RESTART_SECONDS} from './surge.mjs';
import {ENDLESS,STEP,createRun,steer,tick,waveAt} from './rules.mjs';
assert.equal(RESTART_SECONDS,.75);
assert.deepEqual(retryPlan(false,false,23,67),{seconds:2.7,seed:67});
assert.deepEqual(retryPlan(true,true,23,67),{seconds:.75,seed:23});
assert.deepEqual(retryPlan(true,false,23,67),{seconds:.75,seed:67});
assert.equal(scoreTarget(0,0).label,'SET YOUR FIRST BEST');
assert.deepEqual(scoreTarget(100,200),{fill:50,label:'100 TO BEAT BEST',beaten:false});
assert.equal(scoreTarget(201,200).beaten,true);
const run=createRun(ENDLESS,31),events=[];
while(!run.ended&&run.next<6){
 const r=waveAt(run,run.next),l=r.risk??r.cores[0];
 while(run.lane!==l)steer(run,Math.sign(l-run.lane));
 tick(run,STEP,e=>{if(e==='endless-core')events.push(run.lastAward);});
}
assert.equal(events.length,6);
assert.ok(events.some(a=>a.risk&&a.points>=185));
assert.ok(events.some(a=>a.boost&&a.mult===2));
assert.equal(events.reduce((total,a)=>total+a.points,0),run.score);
while(!run.ended){
 const r=waveAt(run,run.next),l=r.walls[0];
 while(run.lane!==l)steer(run,Math.sign(l-run.lane));
 tick(run,STEP);
}
assert.equal(run.lastHit.wave,run.next);
assert.ok(run.lastHit.open.length&&!run.lastHit.open.includes(run.lastHit.lane));
console.log('PASS: rapid same-seed and new-seed retries, accurate points, chain boosts, and collision debrief.');
