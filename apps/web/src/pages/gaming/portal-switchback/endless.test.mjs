import assert from 'node:assert/strict';
import {ENDLESS,STEP,LANE_WIDTH,createRun,tick,steer,waveAt,phase} from './rules.mjs';
import {endlessWave,speedAt,distanceAt,timeAtDistance,nextCrossing,elapsedLabel} from './endless.mjs';
import {ghostKeyFor} from './ghost.mjs';

for(const seed of [0,1,42,43981,0xffffffff]){
 let prev=0;
 for(let i=0;i<5000;i++){
  const w=endlessWave(seed,i);
  assert.ok(w.at-prev>=.81999);
  assert.ok(w.walls.length>=1&&w.walls.length<=2);
  assert.ok(w.cores.length>=1&&w.cores.every(l=>!w.walls.includes(l)));
  if(w.risk!==null)assert.ok(w.cores.includes(w.risk)&&w.cores.some(l=>l!==w.risk));
  prev=w.at;
 }
}
assert.notDeepEqual(Array.from({length:12},(_,i)=>endlessWave(1,i)),Array.from({length:12},(_,i)=>endlessWave(42,i)));
for(const t of [0,.5,20,60,133,240,1200,14400]){
 assert.ok(Math.abs(timeAtDistance(distanceAt(t))-t)<1e-6);
}
assert.ok(speedAt(120)>speedAt(0));assert.equal(nextCrossing(0,59.5,true),.5);assert.equal(nextCrossing(0,0,true),60);
assert.equal(elapsedLabel(125.6),'02:05');assert.equal(ghostKeyFor(ENDLESS),null);
function fly(risk,ts){
 const s=createRun(ENDLESS,42);
 while(s.t<ts&&!s.ended){
  const row=waveAt(s,s.next),l=(risk&&row.risk!==null)?row.risk:(row.cores.find(x=>x!==row.risk)??row.cores[0]);
  while(s.lane!==l)steer(s,Math.sign(l-s.lane));
  tick(s,STEP);
 }
 return s;
}
const safe=fly(false,150),bold=fly(true,150),long=fly(true,600);
assert.equal(safe.shields,3);assert.equal(bold.shields,3);
assert.equal(bold.ended,false);assert.ok(bold.next>80&&bold.score>safe.score&&bold.riskCores>0);
assert.equal(bold.mult,6);
assert.equal(long.ended,false);assert.ok(long.next>600);
assert.ok(long.waveCache.size<=24);
const parked=createRun(ENDLESS,3);
while(!parked.ended){
 const row=waveAt(parked,parked.next),l=row.walls[0];
 while(parked.lane!==l)steer(parked,Math.sign(l-parked.lane));
 tick(parked,STEP);
}
assert.equal(parked.shields,0);assert.equal(parked.endReason,'shields');assert.equal(parked.score,0);
const protectedRun=createRun(ENDLESS,42),opening=waveAt(protectedRun,0);
protectedRun.lane=opening.walls[0];protectedRun.x=protectedRun.lane*LANE_WIDTH;
while(protectedRun.t<2.55)tick(protectedRun,STEP);
assert.equal(phase(protectedRun),true);
while(protectedRun.t<3.2)tick(protectedRun,STEP);
assert.equal(protectedRun.shields,3);assert.equal(protectedRun.score,0);assert.equal(protectedRun.chain,0);
console.log('PASS: distinct seeded waves, fair openings, 10-minute survival, risk score separation, Phase without points, and bounded memory.');
