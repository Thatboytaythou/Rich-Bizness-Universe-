import assert from 'node:assert/strict';
import * as E from '../apps/web/src/pages/games/empire-frontiers-engine.ts';
const s=E.newFrontier(1);assert.equal(s.tiles.length,192);assert.equal(s.capitals.length,3);assert.equal(new Set(s.capitals).size,3);
assert.equal(E.pathTo(s,146,E.index(7,7)).length,0);const path=E.pathTo(s,146,s.capitals[2]);assert.ok(path.some(i=>s.tiles[i].terrain==='bridge'));assert.ok(path.every(i=>s.tiles[i].terrain!=='river'));
const ids=s.squads.filter(u=>u.team===0&&u.kind==='infantry').map(u=>u.id),u=s.squads.find(u=>u.id===ids[0]);assert.ok(u);
const count=u.count,hp=u.hp,id=E.splitSquad(s,u.id);assert.ok(id);assert.equal(s.squads.find(x=>x.id===id).hp+u.hp,hp);assert.equal(s.squads.find(x=>x.id===id).count+u.count,count);
assert.ok(E.orderMove(s,[u.id],E.index(3,7),'march'));const next=s.squads.find(x=>x.id===id);assert.equal(next.stance,'guard');E.stepFrontier(s,45);assert.equal(u.tile,E.index(3,7));assert.notEqual(next.tile,u.tile);
const mine=E.index(4,8),deposit=s.tiles[mine].deposit,ore=s.wallet[0].ore;E.stepFrontier(s,100);assert.ok(s.tiles[mine].deposit<deposit);assert.ok(s.wallet[0].ore>ore);
// A live worker redirect must deliver the already carried wood to the home
// stockpile before beginning a new ore route; it cannot convert wood into ore.
const redirect=E.newFrontier(1),lumber=redirect.squads.find(u=>u.team===0&&u.kind==='worker'&&u.gatherResource==='wood'),miner=redirect.squads.find(u=>u.team===0&&u.kind==='worker'&&u.id!==lumber.id);
assert.ok(E.orderMove(redirect,[miner.id],redirect.capitals[0]));for(let i=0;i<100&&!lumber.returning;i++)E.stepFrontier(redirect,1);
assert.equal(lumber.carry,40);const cargo=lumber.carry,woodBefore=redirect.wallet[0].wood,oreBefore=redirect.wallet[0].ore,oreTile=E.index(4,8),oreDeposit=redirect.tiles[oreTile].deposit;
assert.ok(E.orderGather(redirect,[lumber.id],oreTile));assert.equal(lumber.returning,true);assert.equal(lumber.gatherResource,'wood');assert.equal(lumber.gatherTile,oreTile);
for(let j=0;j<120&&lumber.carry>0;j++)E.stepFrontier(redirect,1);
assert.equal(lumber.carry,0);assert.equal(redirect.wallet[0].wood,woodBefore+cargo);assert.equal(redirect.wallet[0].ore,oreBefore);assert.equal(lumber.gatherResource,'ore');
for(let j=0;j<180&&redirect.tiles[oreTile].deposit===oreDeposit;j++)E.stepFrontier(redirect,1);
assert.ok(redirect.tiles[oreTile].deposit<oreDeposit,'redirected worker reaches and harvests actual ore');
console.log('FRONTIER_CARGO_REDIRECT_PASS original resource delivered before new harvest, no cargo conversion, real new deposit consumed');
console.log('FRONTIER_WORLD_PASS 192 districts, three civilizations, actual bridge pathfinding, independent split squads and harvested stockpiles');
const e=E.newFrontier(1),tower=E.index(3,8);const before=e.wallet[0].wood;assert.ok(E.buildFrontier(e,tower,'tower'));assert.equal(e.tiles[tower].buildUntil,50);assert.ok(e.wallet[0].wood<before);assert.equal(E.upgradeFrontier(e,tower),false);E.stepFrontier(e,51);assert.ok(E.upgradeFrontier(e,tower));assert.equal(e.tiles[tower].level,2);assert.ok(E.trainFrontier(e,'infantry'));assert.ok(E.trainFrontier(e,'infantry'));assert.equal(e.queue[1].until-e.queue[0].until,30);E.stepFrontier(e,31);assert.equal(e.queue.length,1);E.stepFrontier(e,31);assert.equal(e.queue.length,0);assert.ok(E.buildFrontier(e,E.index(2,8),'lab'));E.stepFrontier(e,65);assert.ok(E.researchFrontier(e,'steel'));E.stepFrontier(e,61);assert.ok(e.tech.includes('steel'));assert.deepEqual(E.decodeFrontier(JSON.parse(JSON.stringify(e))),e);assert.equal(E.decodeFrontier({...e,tiles:[]}),null);console.log('FRONTIER_ECONOMY_PASS paid time-based construction, level upgrades, serial training, research and exact save recovery');
for(const difficulty of [1,2,3]){
 let world=E.newFrontier(difficulty),base=world.capitals[0],target=world.capitals[1],units=()=>world.squads.filter(u=>u.team===0&&u.kind!=='worker'),build=(x,y,b)=>E.buildFrontier(world,E.index(x,y),b);
 build(3,8,'tower');build(2,10,'tower');build(4,9,'mine');build(1,10,'mill');build(2,8,'lab');
 let capturedFirst=false;
 for(let turn=0;turn<450&&world.phase==='live';turn++){
  if(turn%4===0){const pref=['farm','bank','market','forge','lab','mine','barracks','tower','mill'];const wanted=pref.find(b=>world.tiles.filter(t=>t.owner===0&&t.building===b).length<(['farm','bank','tower','mine'].includes(b)?2:1));const empty=world.tiles.map((t,i)=>({t,i})).filter(({t,i})=>!t.building&&['grass','hill'].includes(t.terrain)&&t.owner<=0&&E.around(i).some(j=>world.tiles[j].owner===0)&&E.distance(i,base)<4);if(wanted&&empty.length)E.buildFrontier(world,empty[0].i,wanted);}
  if(world.wallet[0].ore<100)E.buyFrontier(world,'ore');if(world.wallet[0].wood<80)E.buyFrontier(world,'wood');if(world.tiles[base].hp<950)E.repairFrontier(world,base);
  if(turn%3===0){const towers=world.tiles.map((t,i)=>({t,i})).filter(({t})=>t.owner===0&&t.building==='tower'&&t.level<3);if(towers.length)E.upgradeFrontier(world,towers[0].i);}
  for(const tech of ['steel','logistics','archery','doctrine'])if(!world.tech.includes(tech)){E.researchFrontier(world,tech);break;}
  if(turn%2===0){if(units().filter(u=>u.kind==='siege').length<3&&!world.queue.some(j=>j.kind==='siege')&&E.trainFrontier(world,'siege')){}else E.trainFrontier(world,'infantry');}
  if(turn%5===0){const available=units(),guards=available.filter(u=>E.distance(u.tile,base)<3&&u.kind!=='siege').slice(0,4),attackers=available.filter(u=>!guards.includes(u));if(guards.length)E.orderMove(world,guards.map(u=>u.id),base,'guard');if((attackers.length>=6||attackers.filter(u=>u.kind==='siege').length>=2)&&world.tiles[target].owner!==0)E.orderMove(world,attackers.map(u=>u.id),target,'assault');}
  if(world.tiles[target].owner===0&&target===world.capitals[1]){target=world.capitals[2];capturedFirst=true;}
  E.stepFrontier(world,20);
 }
 assert.equal(world.phase,'victory','natural strategy must defeat both rivals on '+difficulty);assert.ok(capturedFirst&&world.tick>400);assert.equal(world.tiles[world.capitals[1]].hp,0);assert.equal(world.tiles[world.capitals[2]].hp,0);assert.ok(world.score>2500);
 console.log('FRONTIER_CONQUEST_PASS',difficulty,world.tick,world.score);
}
const tech=E.newFrontier(1);tech.wallet[0]={gold:8000,food:8000,wood:8000,ore:8000};
for(const [x,y,b] of [[2,8,'lab'],[3,8,'outpost'],[1,10,'forge'],[2,10,'market'],[4,9,'tower'],[1,8,'tower'],[3,10,'tower']])assert.ok(E.buildFrontier(tech,E.index(x,y),b));E.stepFrontier(tech,65);for(const i of [E.index(4,9),E.index(1,8),E.index(3,10)])assert.ok(E.upgradeFrontier(tech,i));E.stepFrontier(tech,25);for(const i of [E.index(4,9),E.index(1,8),E.index(3,10)])assert.ok(E.upgradeFrontier(tech,i));E.stepFrontier(tech,25);
assert.equal(E.trainFrontier(tech,'siege'),false);assert.equal(E.researchFrontier(tech,'doctrine'),false);
for(const t of ['irrigation','logistics','steel','archery','cavalry','doctrine']){assert.ok(E.researchFrontier(tech,t));E.stepFrontier(tech,E.TECHNOLOGIES[t].seconds*10+1);}
assert.equal(tech.tech.length,6);
for(const k of ['worker','infantry','archer','cavalry','siege'])assert.ok(E.trainFrontier(tech,k));E.stepFrontier(tech,90);
for(const k of ['worker','infantry','archer','cavalry','siege'])assert.ok(tech.squads.some(u=>u.team===0&&u.kind===k));
const reserve=tech.wallet[0].ore,gold0=tech.wallet[0].gold;assert.ok(E.buyFrontier(tech,'ore'));assert.equal(tech.wallet[0].ore,reserve+60);assert.equal(tech.wallet[0].gold,gold0-150);assert.ok(E.tradeFrontier(tech,'ore'));assert.equal(tech.wallet[0].ore,reserve);assert.equal(tech.wallet[0].gold,gold0-45,'resource exchange cannot mint free gold');
const d=tech.tiles[tech.capitals[0]];d.hp=d.maxHp-200;assert.ok(E.repairFrontier(tech,tech.capitals[0]));assert.equal(d.hp,d.maxHp-20);
console.log('FRONTIER_ARSENAL_PASS all six techs, five independently trainable classes, genuine repairs and two-way resource trading');
