import assert from 'node:assert/strict';
import {RELIC,STEP,createRun,waveAt,steer,tick,phase} from './rules.mjs';
import {relicInput,beginManeuver,relicPose} from './relic.mjs';
import {ghostKeyFor} from './ghost.mjs';
assert.equal(relicInput(2,-42,390),'jump');
assert.equal(relicInput(2,42,390),'slide');
assert.equal(relicInput(-45,2,390),'left');
assert.equal(relicInput(35,35,390),null);
const clean=createRun(RELIC,6526),pat=Object.create(null);
assert.equal(clean.shields,1);assert.equal(phase(clean),false);assert.equal(ghostKeyFor(RELIC),null);
let armed=-1;
while(!clean.ended&&clean.t<165){
 const row=waveAt(clean,clean.next),lane=row.risk??row.cores[0];
 while(clean.lane!==lane)steer(clean,Math.sign(lane-clean.lane));
 if(row.trick!=='weave'&&armed!==clean.next&&row.at-clean.t<.31){
  assert.equal(beginManeuver(clean,row.trick),true);
  assert.equal(beginManeuver(clean,row.trick),false);
  armed=clean.next;pat[row.trick]=(pat[row.trick]??0)+1;
 }
 tick(clean,STEP);
}
assert.equal(clean.ended,false);assert.ok(clean.score>1000);assert.ok(pat.jump>15&&pat.slide>15);
const parked=createRun(RELIC,5);while(!parked.ended)tick(parked,STEP);
assert.equal(parked.next,1);assert.equal(parked.shields,0);assert.equal(parked.lastHit.trick,'jump');
const early=createRun(RELIC,5);assert.equal(beginManeuver(early,'jump'),true);while(!early.ended)tick(early,STEP);
assert.equal(early.next,1);
const wrong=createRun(RELIC,5);while(wrong.t<2.68)tick(wrong,STEP);
assert.equal(beginManeuver(wrong,'slide'),true);while(!wrong.ended)tick(wrong,STEP);
assert.equal(wrong.next,1);
const animation=createRun(RELIC,5);beginManeuver(animation,'jump');animation.t=.34;assert.ok(relicPose(animation).lift>1.6);
console.log('PASS: timed jump and slide clears, late/early/wrong moves, one-hit fail, no Phase, and long mixed-hazard survival.');
