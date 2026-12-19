import assert from 'node:assert/strict';
import {COURSE,STANDARD,ESCAPE,STEP,DURATION,courseFor,createRun,phase,shutterWarning,steer,tick} from './rules.mjs';
import {createRecorder,readGhost,ghostKeyFor} from './ghost.mjs';
const rows=courseFor(ESCAPE);
assert.equal(courseFor(STANDARD),COURSE);
assert.deepEqual(rows.filter(r=>r.at<45),COURSE.filter(r=>r.at<45));
const shutters=rows.filter(r=>r.shutter);
assert.equal(shutters.length,6);
assert.ok(shutters.every((r,i)=>r.at>=46.4&&r.at<=59&&r.walls.length===2&&!r.walls.includes(r.open)&&r.cores[0]===r.open&&(!i||r.at-shutters[i-1].at>=2)));
assert.equal(shutters.at(-1).final,true);
function fly(which,plan='open'){
 const s=createRun(which),testRows=courseFor(which),events=[],warningSet=new Set(),rec=createRecorder(which);rec.sample(s);
 while(!s.ended){
  const row=testRows[s.next];
  const lane=row?(row.final&&plan!=='open'?row.walls[0]:row.cores[0]):s.lane;
  while(lane!==s.lane)steer(s,Math.sign(lane-s.lane));
  const warning=shutterWarning(s);
  if(warning){assert.ok(warning.at>s.t&&warning.at-s.t<=1.65);warningSet.add(warning.at);}
  if(row?.final&&plan==='phase'&&row.at-s.t<.32&&s.recharge===0)assert.equal(phase(s),true);
  tick(s,STEP,e=>events.push(e));rec.sample(s);
 }
 return {s,events,warningSet,replay:rec.complete(s)};
}
const standard=fly(STANDARD),open=fly(ESCAPE),phased=fly(ESCAPE,'phase'),sealed=fly(ESCAPE,'miss');
assert.equal(standard.s.cores,27);assert.equal(standard.s.t,DURATION);
assert.equal(open.s.shields,3);assert.equal(open.s.won,true);assert.equal(open.warningSet.size,6);
assert.ok(open.events.includes('vault-open'));
assert.equal(phased.s.won,true);assert.ok(phased.events.includes('vault-phase'));
assert.equal(sealed.s.won,false);assert.equal(sealed.s.endReason,'sealed');assert.equal(sealed.replay,null);
assert.ok(readGhost(JSON.stringify(open.replay),ESCAPE));assert.ok(readGhost(JSON.stringify(standard.replay)));
assert.equal(readGhost(JSON.stringify(open.replay)),null);
assert.equal(readGhost(JSON.stringify(standard.replay),ESCAPE),null);
assert.notEqual(ghostKeyFor(ESCAPE),ghostKeyFor(STANDARD));
console.log('PASS: six telegraphed shutters, open-lane and Phase finishes, sealed-gate loss, and isolated Ghost Race files.');
