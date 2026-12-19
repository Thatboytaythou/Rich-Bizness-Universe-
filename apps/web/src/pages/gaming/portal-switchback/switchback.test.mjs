import assert from 'node:assert/strict';
import {SWITCHBACK,STEP,createRun,waveAt,tick,steer,phase} from './rules.mjs';
import {beginManeuver} from './relic.mjs';
import {routeFrame,TURN_WINDOW,turnTime} from './switchback.mjs';
import {distanceAt} from './endless.mjs';

function pilot(s,seconds,choose=()=>1,policy='on-time'){
 while(s.t<seconds&&!s.ended){
  const r=waveAt(s,s.next),dt=r.at-s.t;
  if(r.trick==='turn'){
   if(policy==='early'&&dt>TURN_WINDOW+.005&&dt<TURN_WINDOW+.018)steer(s,r.preferred);
   if(dt<TURN_WINDOW-.08&&!s.queuedTurn&&(policy==='on-time'||policy==='wrong'))
    steer(s,r.fork?choose(r):r.preferred*(policy==='wrong'?-1:1));
  }else{
   const l=r.cores.includes(s.lane)?s.lane:r.cores[0];
   if(dt>.57&&l!==s.lane)steer(s,Math.sign(l-s.lane));
   if(r.trick==='jump'&&dt<.36)beginManeuver(s,'jump');
   if(r.trick==='slide'&&dt<.28)beginManeuver(s,'slide');
  }
  tick(s,STEP);
 }
 return s;
}
for(const p of ['none','early','wrong']){
 const run=pilot(createRun(SWITCHBACK,991),9,()=>1,p);
 assert(run.ended&&run.endReason==='turn',p);
 assert.equal(run.shields,0);
}
assert.equal(phase(createRun(SWITCHBACK)),false);
const gold=pilot(createRun(SWITCHBACK,991),13.5),cloud=pilot(createRun(SWITCHBACK,991),13.5,()=>-1);
assert.equal(gold.branch,'Gold Vault');
assert.equal(cloud.branch,'Cloud Ruins');
assert.equal(gold.turns,2);
assert.equal(cloud.turns,2);
assert.equal(waveAt(gold,gold.next).trick,'jump');
assert.equal(waveAt(cloud,cloud.next).trick,'slide');
assert.notDeepEqual(waveAt(gold,gold.next).walls,waveAt(cloud,cloud.next).walls);
assert(gold.score>cloud.score);
for(const seed of [0,1,7,991,0xfffffffe])for(const choice of [-1,1]){
 const run=pilot(createRun(SWITCHBACK,seed),165,()=>choice);
 assert(!run.ended&&run.turns>=24,JSON.stringify(run.lastHit));
}
const a=pilot(createRun(SWITCHBACK,302),47),b=pilot(createRun(SWITCHBACK,302),47);
assert.deepEqual(a,b);
// Before a bend, the road must extend away from the chase camera. A reversed
// approach hides the front faces of the road and puts future hazards behind us.
for(const t of [0,2,4]){
 const run=createRun(SWITCHBACK);run.t=t;
 const f=routeFrame(run);
 for(const depth of [1,4,8]){
  assert.ok(depth<-f.offset);
  assert.ok(Math.abs(f.project(depth,0,{}).z+depth)<1e-8,
    'look-ahead must put the opening road ahead of the ship');
 }
 assert.ok(f.project(-2,0,{}).z>0,'road behind the ship must stay behind');
 const junctionDepth=-f.offset;
 const approach=f.project(junctionDepth-.01,0,{});
 const entry=f.project(junctionDepth,0,{});
 const bend=f.project(junctionDepth+.01,0,{});
 assert.ok(approach.z>entry.z&&entry.z>bend.z,'bend entry must continue forward');
}
const start=createRun(SWITCHBACK);
start.t=4;
const frame=routeFrame(start),at=distanceAt(turnTime(0))-distanceAt(start.t);
const onLine=frame.project(at-5,0,{}),after=frame.project(at+40,0,{});
assert(Math.abs(onLine.x)<.001);
assert(after.x>30&&Math.abs(after.a-Math.PI/2)<.001);
const s=pilot(createRun(SWITCHBACK),6.5);
const entering=routeFrame(s).project(0,0,{}),future=routeFrame(s).project(25,0,{});
assert(Math.abs(entering.x)<1e-10&&Math.abs(entering.z)<1e-10);
assert(future.x>0&&future.z<0);
const fork=createRun(SWITCHBACK);fork.t=12;
const f=routeFrame(fork);
assert(f.project(52,0,{},-1).x<-20&&f.project(52,0,{},1).x>20);
console.log('PASS: late, early and wrong turns; both branches and score risk; deterministic routes, turn geometry, and 165s runs.');
