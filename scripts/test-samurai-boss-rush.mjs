import assert from 'node:assert/strict';
import {rushCourse,freshRush,countRush,recordRushSplit,bestRush,rushTime} from '../apps/web/src/pages/games/samurai-boss-rush.ts';
assert.deepEqual(rushCourse.map(x=>x.boss),['iron','storm','eclipse']);
assert.equal(new Set(rushCourse.map(x=>x.arena)).size,3);
const run=freshRush();
assert.equal(recordRushSplit(run,1),false);
assert.equal(bestRush(run,0),null);
for(const n of [1,2,3]){
 for(let i=0;i<25*n;i++)countRush(run,40);
 assert.equal(recordRushSplit(run,n),true);
 assert.equal(recordRushSplit(run,n),false);
 if(n<3)assert.equal(bestRush(run,0),null);
}
assert.deepEqual(run.splits,[1000,2000,3000]);
assert.equal(bestRush(run,0),6000);
assert.equal(bestRush(run,4000),4000);
assert.equal(bestRush(run,8000),6000);
countRush(run,40);assert.equal(run.elapsed,6000,'Finished time cannot keep ticking');
assert.equal(rushTime(85320),'1:25.3');
assert.deepEqual(freshRush(),{elapsed:0,splits:[]});
console.log('Samurai Boss Rush Rules PASS: fixed boss order, ordered splits, completed clears only and local best time.');
