import assert from 'node:assert/strict';
import {adjacent,forecast,countType,controlled,newEmpire} from '../apps/web/src/pages/games/empire-builder-engine.ts';
export async function testEmpireBuilder(p,{full=true,screenshot}={}){
 const mini=p.locator('#rb-omni-mini'),save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-empire-builder-v2:guest')||'null'));
 const click=async s=>p.locator(s).tap({timeout:6000});
 const order=async (selector,tab)=>{if(tab)await click('[data-tab='+tab+']');const b=p.locator('[data-order="'+selector+'"]');if(!await b.count()||await b.isDisabled())return false;await b.tap();return true;};
 const tile=async i=>click('[data-tile="'+i+'"]');
 await p.locator('#start').waitFor({state:'visible'});await p.locator('#mode').selectOption('campaign');await mini.waitFor({state:'visible'});
 assert.equal(await p.locator('#board .eb-tile svg').count(),48);
 assert.equal(await p.locator('#board [data-owner=player]').count(),1);
 assert.ok(await p.locator('#board').evaluate(el=>el.getBoundingClientRect().width>=innerWidth*.85));
 await p.locator('#zoom').tap();assert.ok(await p.locator('#mapScroll').evaluate(el=>el.scrollWidth>el.clientWidth||innerWidth>780));await p.locator('#zoom').tap();
 await p.locator('#difficulty').selectOption('1');
 await click('#start');await mini.waitFor({state:'hidden'});
 assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'true');
 await tile(0);assert.ok(await p.locator('[data-build=farm]').isDisabled(),'disconnected territory blocked');
 await tile(21);assert.ok(await order('build:farm'));await tile(28);assert.ok(await order('build:bank'));await tile(29);assert.ok(await order('build:mine'));
 let s=await save();assert.equal(s.actions,0);assert.equal(s.mission,1);assert.equal(s.board[21].type,'farm');assert.match(await p.locator('#chapter').textContent(),/Golden Age/);
 assert.ok(await p.locator('[data-build=bank]').count()===0||await p.locator('[data-build=bank]').isDisabled());
 await click('#endTurn');s=await save();assert.equal(s.turn,2);assert.equal(s.actions,3);assert.ok(s.gold>590);
 await tile(37);assert.ok(await order('build:barracks'));await tile(30);assert.ok(await order('build:lab'));assert.ok(await order('research:agriculture','research'));
 const snapshot=await save();await click('#pause');await mini.waitFor({state:'visible'});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#resume').waitFor({state:'visible'});await click('#resume');await mini.waitFor({state:'hidden'});assert.deepEqual(await save(),snapshot,'resume exact board, resources, research, orders');assert.ok(await p.locator('[data-tile="30"][data-building=lab]').count());
 if(screenshot)await screenshot(p,'developed');
 if(full){
  for(let j=0;j<150;j++){
   const state=await save();if(state.phase!=='active')break;
   if(!state.actions){await click('#endTurn');continue;}
   const frontier=state.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='neutral'&&adjacent(i).some(k=>state.board[k]?.owner==='player')).sort((a,b)=>Math.abs(a.i%8-3)+Math.abs(Math.floor(a.i/8)-1)-Math.abs(b.i%8-3)-Math.abs(Math.floor(b.i/8)-1));
   const rivals=state.board.map((t,i)=>({t,i})).filter(({t,i})=>t.owner==='enemy'&&forecast(state,i)?.win);
   const need=['farm','bank','mine','barracks','lab','tower'].find(b=>!countType(state,b));
   if(need&&frontier.length){await tile(frontier[0].i);if(await order('build:'+need))continue;}
   if(countType(state,'lab')&&!state.research.includes('logistics')&&await order('research:logistics','research'))continue;
   if(state.army<12&&await order('recruit:infantry','army'))continue;
   if(rivals.length){rivals.sort((a,b)=>a.i===state.rivalCapital?-1:b.i===state.rivalCapital?1:a.i-b.i);await tile(rivals[0].i);if(await order('attack'))continue;}
   if(frontier.length){await tile(frontier[0].i);if(await order('build:bank'))continue;}
   if(await order('recruit:infantry','army'))continue;
   await click('#endTurn');
  }
  s=await save();assert.equal(s.phase,'won','campaign ends after natural UI conquest');assert.ok(controlled(s,'player')>=12);assert.equal(s.board[s.rivalCapital].owner,'player');assert.match(await p.locator('#launchTitle').textContent(),/victorious/i);await mini.waitFor({state:'visible'});
  if(screenshot)await screenshot(p,'victory');
 }else{await click('#pause');await mini.waitFor({state:'visible'});}
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no page overflow');
 const legacy={board:snapshot.board,gold:snapshot.gold,food:snapshot.food,ore:snapshot.ore,power:snapshot.power,army:snapshot.army,turn:snapshot.turn,score:snapshot.score};
 await p.evaluate(legacy=>{localStorage.removeItem('rb-empire-builder-v2:guest');localStorage.setItem('rb-empire-builder',JSON.stringify(legacy));},legacy);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#resume').waitFor({state:'visible'});await click('#resume');await mini.waitFor({state:'hidden'});await click('#endTurn');const recovered=await save();assert.equal(recovered.legacy,true);assert.equal(recovered.turn,legacy.turn+1);assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-empire-builder'))),legacy,'original save never overwritten');
 await click('#pause');await mini.waitFor({state:'visible'});

 if(full){
  // Separate, explicitly seeded endgame checkpoint exercises controls that a fast
  // natural conquest does not require; actual button taps resolve each cost.
  const late=newEmpire('local',1);late.gold=4500;late.food=2500;late.ore=1800;late.power=1400;late.board[21]={type:'lab',level:1,owner:'player'};late.board[28]={type:'barracks',level:1,owner:'player'};
  await p.evaluate(late=>localStorage.setItem('rb-empire-builder-v2:guest',JSON.stringify(late)),late);
  await p.reload({waitUntil:'domcontentloaded'});await p.locator('#resume').waitFor({state:'visible'});await click('#resume');
  await tile(29);assert.ok(await order('build:mill'));await tile(30);assert.ok(await order('build:forge'));await tile(37);assert.ok(await order('build:outpost'));await click('#endTurn');
  await tile(38);assert.ok(await order('build:market'));await tile(21);const before=await p.locator('[data-tile="21"] svg').innerHTML();assert.ok(await order('upgrade'));assert.notEqual(await p.locator('[data-tile="21"] svg').innerHTML(),before);assert.equal((await save()).board[21].level,2);
  await order('research:agriculture','research');await click('#endTurn');
  for(const tech of ['logistics','metallurgy','cavalry','fortify','command']){
   if(!(await save()).actions)await click('#endTurn');
   assert.ok(await order('research:'+tech,'research'),tech+' control available');
  }
  await click('#endTurn');assert.equal((await save()).actions,4);
  assert.ok(await order('recruit:cavalry','army'));assert.ok(await order('recruit:siege','army'));
  const beforeTrade=(await save()).gold;assert.ok(await order('trade:ore','trade'));assert.equal((await save()).gold,beforeTrade+145);
  await tile(19);await click('[data-tactic=siege]');assert.ok(await order('attack'));assert.equal((await save()).board[19].owner,'player');
  assert.equal((await save()).research.length,6);await click('#pause');await mini.waitFor({state:'visible'});
  console.log('EMPIRE_ARSENAL_BROWSER_PASS upgraded visible geometry, mill, forge, stronghold, market, all six research, cavalry, siege and trade/conquest controls');
 }
 console.log('EMPIRE_BUILDER_BROWSER_PASS',await p.evaluate(()=>innerWidth),full?'full natural conquest':'compact build','illustrated terrain, zoom, real controls, economy, research, pause/resume, legacy recovery, no overflow');
}
