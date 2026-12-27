import assert from 'node:assert/strict';
import {newEmpire,applyAction,forecast,economy,controlled,adjacent,countType,decodeEmpire,armyStrength,BUILDINGS,RESEARCH,armyPath,attackPath} from '../apps/web/src/pages/games/empire-builder-engine.ts';
const start=newEmpire('campaign',2);
const act=(s,a)=>{const res=applyAction(s,a);assert.ok(res.ok,res.message);return res.state;};
assert.equal(start.board.length,48);assert.equal(Object.keys(BUILDINGS).length,11);assert.equal(Object.keys(RESEARCH).length,6);
assert.equal(applyAction(start,{type:'build',tile:0,building:'bank'}).state,start,'disconnected construction cannot spend');
assert.equal(applyAction(start,{type:'research',skill:'agriculture'}).ok,false,'academy required');
assert.equal(applyAction(start,{type:'recruit',unit:'infantry'}).ok,false,'barracks required');
let s=act(start,{type:'build',tile:21,building:'farm'});
s=act(s,{type:'build',tile:28,building:'bank'});
s=act(s,{type:'build',tile:29,building:'mine'});
assert.equal(s.mission,1);assert.equal(s.actions,0);assert.ok(economy(s).food>economy(start).food);
assert.equal(applyAction(s,{type:'build',tile:30,building:'lab'}).ok,false,'orders exhausted');
const before=s.gold,inc=economy(s).gold;s=act(s,{type:'turn'});assert.equal(s.gold,before+inc);assert.equal(s.actions,3);
assert.equal(controlled(s,'enemy'),controlled(start,'enemy')+1,'rival expands from an actual border');
s=act(s,{type:'build',tile:37,building:'barracks'});s=act(s,{type:'build',tile:30,building:'lab'});const beforeFood=economy(s).food;
s=act(s,{type:'research',skill:'agriculture'});assert.ok(economy(s).food>beforeFood);
assert.deepEqual(decodeEmpire(JSON.parse(JSON.stringify(s))),s);assert.equal(decodeEmpire({...s,army:999}),null);
let legacy=Object.fromEntries(['board','gold','food','ore','power','army','turn','score'].map(k=>[k,s[k]]));const old=decodeEmpire(legacy);assert.ok(old?.legacy);assert.deepEqual(old.board,legacy.board);assert.equal(old.gold,legacy.gold);
assert.equal(applyAction(s,{type:'research',skill:'agriculture'}).ok,false);
console.log('EMPIRE_ECONOMY_PASS construction adjacency, order cap, chapter reward, production, research, rival frontier, exact restore and legacy save');
for(const difficulty of [1,2,3]){
 let world=newEmpire('campaign',difficulty);
 const attempt=a=>{const r=applyAction(world,a);if(r.ok)world=r.state;return r.ok;};
 for(let j=0;j<400&&world.phase==='active';j++){
  const frontier=world.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='neutral'&&adjacent(i).some(k=>world.board[k]?.owner==='player')).sort((a,b)=>Math.abs(a.i%8-3)+Math.abs(Math.floor(a.i/8)-1)-Math.abs(b.i%8-3)-Math.abs(Math.floor(b.i/8)-1));
  const enemies=world.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='enemy'&&forecast(world,i)?.win);
  if(!world.actions){assert.ok(attempt({type:'turn'}));continue;}
  const wanted=['farm','bank','mine','barracks','lab','tower'].find(b=>!countType(world,b));
  if(wanted&&frontier.length&&attempt({type:'build',building:wanted,tile:frontier[0].i}))continue;
  if(countType(world,'lab')&&!world.research.includes('agriculture')&&attempt({type:'research',skill:'agriculture'}))continue;
  if(countType(world,'lab')&&!world.research.includes('logistics')&&attempt({type:'research',skill:'logistics'}))continue;
  if(world.army<12&&attempt({type:'recruit',unit:'infantry'}))continue;
  if(enemies.length){enemies.sort((a,b)=>a.i===world.rivalCapital?-1:b.i===world.rivalCapital?1:a.i-b.i);if(attempt({type:'attack',tile:enemies[0].i,tactic:'assault'}))continue;}
  if(frontier.length&&attempt({type:'build',building:'bank',tile:frontier[0].i}))continue;
  if(attempt({type:'recruit',unit:'infantry'}))continue;
  assert.ok(attempt({type:'turn'}));
 }
 assert.equal(world.phase,'won','natural campaign victory on difficulty '+difficulty);assert.equal(world.mission,2);assert.ok(controlled(world,'player')>=12);assert.ok(world.turn>2);assert.equal(applyAction(world,{type:'turn'}).ok,false);
 console.log('EMPIRE_CAMPAIGN_PASS',difficulty,world.turn,world.score);
}
// Verify each research and army mechanism through the same reducer, not UI-only labels.
let lab=newEmpire('local',1);lab.board[21]={type:'lab',level:2,owner:'player'};lab.board[28]={type:'barracks',level:1,owner:'player'};lab.board[29]={type:'forge',level:1,owner:'player'};lab.board[30]={type:'outpost',level:1,owner:'player'};lab.board[37]={type:'market',level:1,owner:'player'};lab.gold=3000;lab.power=1000;lab.food=2000;lab.ore=1000;
assert.equal(applyAction(lab,{type:'research',skill:'command'}).ok,false);
for(const skill of ['agriculture','metallurgy','logistics','cavalry','fortify','command']){if(!lab.actions)lab=act(lab,{type:'turn'});lab=act(lab,{type:'research',skill});}
lab=act(lab,{type:'turn'});assert.equal(lab.actions,4);const strength=armyStrength(lab);lab=act(lab,{type:'recruit',unit:'cavalry'});lab=act(lab,{type:'recruit',unit:'siege'});assert.ok(armyStrength(lab)>strength);
const gold=lab.gold;lab=act(lab,{type:'trade',kind:'ore'});assert.equal(lab.gold,gold+145);
assert.equal(forecast(lab,19,'flank').eligible,false);lab.board[18]={type:'outpost',level:1,owner:'player'};assert.equal(forecast(lab,19,'flank').eligible,false,'isolated garrison cannot flank');lab.board[26]={type:'farm',level:1,owner:'player'};lab.board[27]={type:'bank',level:1,owner:'player'};assert.ok(forecast(lab,19,'flank').eligible);assert.ok(forecast(lab,19,'siege').strength>forecast(lab,19,'assault').strength);
const rival=lab.board[19];lab=act(lab,{type:'attack',tile:19,tactic:'siege'});assert.equal(lab.board[19].owner,'player');assert.equal(rival.owner,'enemy','pure reducer does not mutate old state');
console.log('EMPIRE_TACTICS_PASS six functional technologies, cavalry, siege, flank, trade, forecast and real capture');

let route=newEmpire('local',1);route=act(route,{type:'build',tile:21,building:'farm'});route=act(route,{type:'build',tile:29,building:'bank'});assert.deepEqual(armyPath(route,29),[20,21,29]);assert.equal(applyAction(route,{type:'march',tile:0}).ok,false);route=act(route,{type:'march',tile:29});assert.equal(route.armyPosition,29);assert.deepEqual(attackPath(route,19),[29,21,20,19]);assert.equal(decodeEmpire(route).armyPosition,29);console.log('EMPIRE_ARMY_MARCH_PASS connected march, hostile rejection, path to real attack and persisted location');
