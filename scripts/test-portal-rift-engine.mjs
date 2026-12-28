import assert from 'node:assert/strict';
import {createRift,riftAction,tickRift,restoreRift,validRiftAction} from '../apps/web/src/pages/games/portal-rift-engine.ts';
const N=11,dirs=[[-N,'up'],[N,'down'],[-1,'left'],[1,'right']];
function route(s,from,to){const q=[[from,[]]],seen=new Set([from]);for(const [i,path] of q){if(i===to)return path;for(const [d,k] of dirs){const n=i+d;if(n<0||n>=121||s.map[n]!==0||seen.has(n))continue;seen.add(n);q.push([n,[...path,k]])}}throw Error('Unreachable')}
for(let seed=1;seed<101;seed++)for(let stage=1;stage<=5;stage++){
 const s=createRift(seed,stage,'expedition',2);assert.deepEqual(s,createRift(seed,stage,'expedition',2));assert.equal(new Set(s.shards).size,3);
 for(const target of [...s.shards,s.gate])assert.ok(route(s,s.players.host,target).length>0);
 assert.deepEqual(restoreRift(JSON.parse(JSON.stringify(s))),s);
}
let state=createRift(20261227,1,'expedition',1);
for(let i=1;i<=5;i++){
 assert.equal(state.stage,i);assert.equal(riftAction(state,{type:'gate'}),'REACH THE EXIT GATE');
 for(const target of [...state.shards,state.gate])for(const d of route(state,state.players.host,target))riftAction(state,{type:'move',dir:d});
 assert.equal(state.collected.length,3);assert.equal(state.players.host,state.gate);
 const old=state.time;riftAction(state,{type:'glyph',glyph:(state.code[0]+1)%4});assert.equal(state.time,old-4);
 for(const glyph of state.code)riftAction(state,{type:'glyph',glyph});assert.equal(state.entered.length,3);
 riftAction(state,{type:'gate'});
}
assert.equal(state.status,'won');assert.ok(state.score>5000);
const endless=createRift(19,5,'endless',2);for(const target of [...endless.shards,endless.gate])for(const d of route(endless,endless.players.host,target))riftAction(endless,{type:'move',dir:d});for(const glyph of endless.code)riftAction(endless,{type:'glyph',glyph});riftAction(endless,{type:'gate'});assert.equal(endless.stage,6);
const coop=createRift(35,1,'coop',2),guest=coop.players.guest;
for(const d of route(coop,guest,coop.shards[0]))riftAction(coop,{type:'move',dir:d},'guest');
assert.equal(coop.collected.length,1);assert.equal(coop.players.host,guest);assert.notEqual(coop.players.guest,guest);
assert.equal(riftAction(coop,{type:'pulse'},'guest'),'HAZARDS FROZEN · 4 SEC');assert.equal(coop.freeze,4);assert.equal(coop.energy,68);tickRift(coop,.25);assert.ok(coop.freeze<4&&coop.time<97);
const paused=restoreRift({...coop,status:'paused'});const time=paused.time;tickRift(paused,.25);assert.equal(paused.time,time);assert.equal(riftAction(paused,{type:'move',dir:'up'}),'OFFLINE / PAUSED');
assert.equal(restoreRift({...coop,map:Array(121).fill(0)}),null);assert.equal(restoreRift({...coop,energy:999}),null);assert.equal(restoreRift({...coop,collected:[999]}),null);assert.equal(validRiftAction({type:'move',dir:'fake'}),false);
const trial=createRift(123,1,'trial',3);assert.ok(trial.time<createRift(123,1,'expedition',3).time);for(let i=0;i<420;i++)tickRift(trial,.25);assert.equal(trial.status,'lost');
console.log('PORTAL_RIFT_ENGINE_PASS 500 deterministic connected dimension layouts, campaign, endless, shared guest shards, hazards, relay, timer, and validated recovery');
