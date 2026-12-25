// The complete matrix remains the default for local runs. CI runs the same
// assertions on seven independent runners, with exact per-case receipts.
import assert from 'node:assert/strict';
export const MATRIX_SHARDS=['surfaces','combat-0','combat-1','combat-2','network-0','network-1','network-2'];
export const SHARD_COUNT=3;
export function matrixShard(value='all'){
 assert.ok(value==='all'||MATRIX_SHARDS.includes(value),'Unknown browser matrix shard: '+value);
 const [kind,index]=value.split('-');
 return {value,kind,ordinal:index===undefined?-1:Number(index),surfaces:value==='all'||kind==='surfaces',combat:value==='all'||kind==='combat',network:value==='all'||kind==='network'};
}
export function shardOwns(shard,kind,index){
 return shard.value==='all'||shard.kind===kind&&index%SHARD_COUNT===shard.ordinal;
}
export function verifyReceipts(receipts,sha,gameSlugs){
 assert.equal(receipts.length,MATRIX_SHARDS.length,'Every planned shard must report');
 const byName=new Map(receipts.map(r=>[r.shard,r]));assert.equal(byName.size,MATRIX_SHARDS.length,'Duplicate/missing shard');
 for(const name of MATRIX_SHARDS){const r=byName.get(name);assert.ok(r,'Missing shard '+name);assert.equal(r.sha,sha,'Wrong compiled commit for '+name);}
 const surfaces=byName.get('surfaces');assert.equal(surfaces.publicSections,true,'Public sections not exercised');
 assert.deepEqual([...surfaces.games].sort(),[...gameSlugs].sort(),'Exact 28-game surface coverage');
 assert.deepEqual(surfaces.combat,[],'Surface job must not claim combat shard cases');assert.deepEqual(surfaces.network,[],'Surface job must not claim network shard cases');
 for(const kind of ['combat','network']){
  const groups=Array.from({length:SHARD_COUNT},(_,i)=>byName.get(kind+'-'+i));
  const total=groups[0][kind+'Total'];
  assert.ok(Number.isInteger(total)&&total>=(kind==='combat'?78:100),'Missing known '+kind+' matrix cases');
  if(kind==='combat')assert.equal(surfaces.combatTotal,total,'Surface and combat jobs disagree on the full case list');
  const seen=new Set();
  for(const [ordinal,group] of groups.entries()){
   assert.equal(group[kind+'Total'],total,'Plan changed between '+kind+' shards');
   assert.deepEqual(group.games,[],'Unexpected surface coverage in '+group.shard);
   assert.equal(group.publicSections,false,'Only surfaces owns public sections');
   assert.deepEqual(group[kind==='combat'?'network':'combat'],[],'Wrong test family in '+group.shard);
   const cases=group[kind];assert.ok(cases.length>0,'Empty shard '+group.shard);
   for(const i of cases){assert.ok(Number.isInteger(i)&&i>=0&&i<total&&i%SHARD_COUNT===ordinal,'Invalid case '+kind+' '+i);assert.ok(!seen.has(i),'Duplicate '+kind+' case '+i);seen.add(i);}
  }
  assert.equal(seen.size,total,'Missing '+kind+' cases');console.log('BROWSER_SHARD_COVERAGE_PASS',kind,total);
 }
 console.log('BROWSER_SHARD_COVERAGE_PASS surfaces',gameSlugs.length,'public sections and all independent shards');
}
