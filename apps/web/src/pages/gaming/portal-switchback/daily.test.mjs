import assert from 'node:assert/strict';
import {dailyCircuit,medal,readDayRecords,saveDayRecord,dailyResult} from './daily.mjs';
import {DAILY,ENDLESS,STEP,createRun,waveAt,steer,tick} from './rules.mjs';
import {ghostKeyFor} from './ghost.mjs';
const a=dailyCircuit(Date.parse('2026-12-18T23:50:00Z')),b=dailyCircuit(Date.parse('2026-12-18T06:50:00-05:00')),c=dailyCircuit(Date.parse('2026-12-19T00:00:00Z'));
assert.deepEqual(a,b);assert.notEqual(a.seed,c.seed);
const d=createRun(DAILY,a.seed),another=createRun(DAILY,b.seed),next=createRun(DAILY,c.seed);
assert.deepEqual(Array.from({length:15},(_,i)=>waveAt(d,i)),Array.from({length:15},(_,i)=>waveAt(another,i)));
assert.notDeepEqual(Array.from({length:15},(_,i)=>waveAt(d,i)),Array.from({length:15},(_,i)=>waveAt(next,i)));
while(!d.ended){
 const r=waveAt(d,d.next),l=r?.risk??r?.cores[0]??d.lane;
 while(d.lane!==l)steer(d,Math.sign(l-d.lane));
 tick(d,STEP);
}
assert.equal(d.t,60);assert.equal(d.won,true);assert.ok(d.score>=11500);
assert.equal(medal(true,d.score),'Gold');assert.equal(medal(false,d.score),'DNF');
const still=createRun(ENDLESS,a.seed);assert.ok(waveAt(still,d.next));assert.equal(waveAt(d,d.next),null);
assert.equal(ghostKeyFor(DAILY),null);
let records=saveDayRecord({},a.id,{score:15003,cleared:false});records=saveDayRecord(records,a.id,{score:12500,cleared:true});
assert.equal(records[a.id].score,12500);assert.equal(records[a.id].cleared,true);
assert.equal(saveDayRecord(records,a.id,{score:16500,cleared:false}),records);
const added=saveDayRecord(records,c.id,{score:8400,cleared:true});assert.equal(Object.keys(added).length,2);
let many={};for(let i=1;i<29;i++)many['2026-12-'+String(i).padStart(2,'0')]={score:i,cleared:true};
assert.equal(Object.keys(readDayRecords(JSON.stringify(many))).length,21);
assert.match(dailyResult(a.id,12500,true),/2026-12-18 UTC.*12,500 pts.*Gold medal/);
console.log('PASS: UTC-identical routes, new route next day, 60-second finish, medals, local bests, and share text.');
