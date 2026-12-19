import assert from 'node:assert/strict';
import {REALMS,realmAt,approach,displayProgress} from './realms.mjs';
assert.equal(new Set(REALMS.map(r=>r.palette)).size,5);
assert.equal(realmAt(0).id,'city');
assert.equal(realmAt(60).id,'vault');
assert.deepEqual(REALMS.map(r=>r.at),[0,12,23,34,45]);
for(let i=1;i<REALMS.length;i++){
 const r=REALMS[i];
 assert.equal(realmAt(r.at-.001),REALMS[i-1]);
 assert.equal(approach(r.at-.4),r);
 assert.equal(realmAt(r.at),r);
 assert.equal(approach(r.at),null);
 assert.equal(displayProgress(r.at,i-1),100);
 assert.equal(displayProgress(r.at,i),0);
}
assert.equal(approach(7),null);
assert.equal(displayProgress(60,4),100);
console.log('PASS: five distinct visual chapters, four portal crossings, destination cues and finish progress.');
