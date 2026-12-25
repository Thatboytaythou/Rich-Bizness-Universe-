import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MATRIX_SHARDS,SHARD_COUNT,matrixShard,shardOwns,verifyReceipts} from './browser-matrix-shards.mjs';
import {GAMES} from '../packages/config/src/games.ts';
const gameSlugs=GAMES.map(g=>g.slug);assert.equal(gameSlugs.length,28);
const workflow=readFileSync('.github/workflows/omni-development-browser.yml','utf8');
assert.deepEqual(workflow.match(/shard: \[([^\]]+)\]/)?.[1].split(',').map(s=>s.trim()),MATRIX_SHARDS,'CI matrix and test partition differ');
assert.throws(()=>matrixShard('skip'),/Unknown browser matrix shard/);
const sha='a'.repeat(40),combatTotal=78,networkTotal=100;
const receipts=MATRIX_SHARDS.map(name=>{
 const shard=matrixShard(name);
 const indices=(kind,total)=>Array.from({length:total},(_,i)=>i).filter(i=>shardOwns(shard,kind,i));
 return{shard:name,sha,publicSections:shard.surfaces,games:shard.surfaces?gameSlugs:[],combatTotal:shard.surfaces||shard.combat?combatTotal:0,combat:indices('combat',combatTotal),networkTotal:shard.network?networkTotal:0,network:indices('network',networkTotal)};
});
verifyReceipts(receipts,sha,gameSlugs);
assert.throws(()=>verifyReceipts(receipts.slice(0,-1),sha,gameSlugs),/Every planned shard/);
const wrong=structuredClone(receipts);wrong[1].sha='b'.repeat(40);assert.throws(()=>verifyReceipts(wrong,sha,gameSlugs),/Wrong compiled commit/);
const gap=structuredClone(receipts);gap[1].combat.pop();assert.throws(()=>verifyReceipts(gap,sha,gameSlugs),/Missing combat cases/);
const duplicate=structuredClone(receipts);duplicate[1].combat.push(duplicate[1].combat[0]);assert.throws(()=>verifyReceipts(duplicate,sha,gameSlugs),/Duplicate combat case/);
const wrongShard=structuredClone(receipts);wrongShard[4].network.push(1);assert.throws(()=>verifyReceipts(wrongShard,sha,gameSlugs),/Invalid case network/);
const missed=structuredClone(receipts);missed[0].games.pop();assert.throws(()=>verifyReceipts(missed,sha,gameSlugs),/Exact 28-game/);
const reduced=structuredClone(receipts);reduced[0].combatTotal=77;for(const r of reduced.filter(x=>x.shard.startsWith('combat-'))){r.combatTotal=77;r.combat=r.combat.filter(i=>i<77);}assert.throws(()=>verifyReceipts(reduced,sha,gameSlugs),/Missing known combat matrix cases/);
const changed=structuredClone(receipts);changed[2].combatTotal--;assert.throws(()=>verifyReceipts(changed,sha,gameSlugs),/Plan changed/);
for(const [kind,total] of [['combat',combatTotal],['network',networkTotal]])for(let i=0;i<total;i++){
 assert.equal(MATRIX_SHARDS.map(matrixShard).filter(shard=>shardOwns(shard,kind,i)).length,1,'Case '+kind+' '+i+' must have exactly one owner');
 assert.ok(shardOwns(matrixShard(),kind,i),'Local default must still be exhaustive');
}
assert.equal(SHARD_COUNT,3);
console.log('BROWSER_MATRIX_SHARD_POLICY_PASS: valid coverage, missing, duplicate, wrong revision and wrong shard all enforced');
