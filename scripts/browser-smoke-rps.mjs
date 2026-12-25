import assert from 'node:assert/strict';
export async function testSmokeRps(page){
 await page.locator('#rpsStart').waitFor();
 const omni=page.locator('#rb-omni-mini');
 await omni.waitFor({state:'visible'});assert.equal(await omni.count(),1);
 const tap=async selector=>page.locator(selector).tap();
 const input=async selector=>page.locator(selector).dispatchEvent('click');
 const score=async()=>[await page.locator('#pScore').textContent(),await page.locator('#rScore').textContent()];
 const phase=()=>page.locator('#rpsStage').getAttribute('data-phase');
 await page.evaluate(()=>{Math.random=()=>.01;localStorage.setItem('rb-smoke-burst-arena','{"legacy":"preserve"}');});
 await page.locator('#rpsDifficulty').selectOption('0');
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+150));
 await input('#rpsStart');
 assert.equal(await phase(),'choose');await omni.waitFor({state:'hidden'});
 assert.equal(await page.locator('#rSign').textContent(),'SEALED');
 for(let i=0;i<5;i++){
  await tap('[data-sign=paper]');assert.deepEqual(await score(),[String(i+1),'0']);
  assert.equal(await page.locator('#rSign').textContent(),'ROCK');
  assert.match(await page.locator('#rpsResult').textContent(),/PAPER COVERS ROCK/);
  await input('[data-sign=rock]');assert.deepEqual(await score(),[String(i+1),'0'],'double choice rejected');
  if(i<4)await input('#rpsNext');
 }
 assert.equal(await phase(),'complete');await omni.waitFor({state:'visible'});
 assert.match(await page.locator('#rpsOverlay').textContent(),/VICTORY/);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('rb-smoke-rps-v1')).wins),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('rb-smoke-burst-arena')),'{"legacy":"preserve"}');
 await input('[data-mode=blitz]');await input('#rpsStart');
 assert.equal(await page.locator('#rpsSeconds').textContent(),'03');assert.equal(await page.locator('#rpsClockDigits path').count(),14);
 await input('#rpsPause');await omni.waitFor({state:'visible'});await page.clock.runFor(4000);assert.equal(await page.locator('#rpsSeconds').textContent(),'03');
 await input('#rpsPause');await omni.waitFor({state:'hidden'});await page.clock.runFor(3200);assert.deepEqual(await score(),['0','1']);
 assert.match(await page.locator('#rpsResult').textContent(),/Time expired/);
 await input('#rpsNext');await input('[data-sign=rock]');assert.deepEqual(await score(),['0','1'],'tie awards neither side');
 await input('#rpsExit');
 await input('[data-mode=local]');await input('#rpsStart');
 const before=await page.evaluate(()=>localStorage.getItem('rb-smoke-rps-v1'));
 await input('[data-sign=rock]');assert.equal(await phase(),'handoff');assert.equal(await page.locator('#pSign').textContent(),'SEALED');assert.equal(await page.locator('#rSign').textContent(),'SEALED');
 await input('#rpsReady');await input('[data-sign=scissors]');assert.deepEqual(await score(),['1','0']);assert.match(await page.locator('#rpsResult').textContent(),/ROCK CRUSHES SCISSORS/);
 await input('#rpsExit');await omni.waitFor({state:'visible'});assert.equal(await page.evaluate(()=>localStorage.getItem('rb-smoke-rps-v1')),before,'local duel does not mutate solo records');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
 await page.clock.resume();
 console.log('SMOKE_RPS_BROWSER_PASS: real touch, presealed choices, all three signs, first-to-five, duplicate rejection, blitz timeout, pause, pass-play privacy, Mini Omni lifecycle and legacy-save protection');
}

export async function testSmokeRpsTechniques(page){
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#rpsStart').waitFor();
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+150));
 const click=s=>page.locator(s).dispatchEvent('click');
 const score=async()=>[await page.locator('#pScore').textContent(),await page.locator('#rScore').textContent()];
 const energy=async()=>await page.locator('#pEnergy span').textContent();
 const moves=[
 ['granite-fist','scissors',1,3],['meteor-crush','scissors',2,0],['obsidian-fort','scissors',1,1],
 ['silk-spiral','rock',1,3],['solar-shroud','rock',2,0],['mirror-veil','rock',1,1],
 ['razor-flash','paper',1,3],['eclipse-split','paper',2,0],['phantom-guard','paper',1,1]
 ];
 assert.equal(await page.locator('.rps-choices button[data-technique]').count(),9);
 assert.equal(await page.locator('[data-sign=rock] [data-rock-anatomy=closed-fist] [data-knuckle]').count(),4);
 assert.equal(await page.locator('[data-sign=paper] [data-hand-anatomy=open-palm] [data-digit]').count(),5);
 assert.equal(await page.locator('[data-sign=scissors] [data-hand-anatomy=two-finger-v] [data-digit$=extended]').count(),2);
 for(const [move,losing,seals,expectedEnergy] of moves){
  await click('[data-mode=local]');await click('#rpsStart');
  const b=page.locator('.rps-choices button[data-technique="'+move+'"]');
  await b.tap();assert.equal(await page.locator('#rpsStage').getAttribute('data-phase'),'handoff');
  assert.equal(await page.locator('#pTechnique').textContent(),'','secret move not projected at handoff');
  assert.match(await energy(),/ENERGY 2\/4/,'energy must not disclose the first sealed move');
  await click('#rpsReady');await click('[data-sign="'+losing+'"]');
  assert.deepEqual(await score(),[String(seals),'0']);
  assert.match(await energy(),new RegExp('ENERGY '+expectedEnergy+'/4'));
  assert.equal(await page.locator('#rpsTechniqueFx').getAttribute('data-effect'),move);
  if(move==='granite-fist'||move==='meteor-crush'||move==='obsidian-fort')assert.equal(await page.locator('#pSeal [data-rock-anatomy=closed-fist] [data-knuckle]').count(),4);
  assert.ok(await page.locator('#rpsTechniqueFx svg[data-technique="'+move+'"] path').count()>5);
  if(move==='meteor-crush'){const prior=await score(),energyBefore=await energy(),rows=await page.locator('#rpsHistory li').count();await click('#rpsReplay');assert.deepEqual(await score(),prior);assert.equal(await energy(),energyBefore);assert.equal(await page.locator('#rpsHistory li').count(),rows);assert.equal(await page.locator('#rpsArena').getAttribute('data-cinema-replay'),'true');}
  if(seals===2){await click('#rpsNext');assert.ok(await b.isDisabled(),'insufficient energy disables surge');}
  await click('#rpsExit');
 }
 await click('[data-mode=local]');await click('#rpsStart');
 await click('.rps-choices button[data-technique=obsidian-fort]');await click('#rpsReady');await click('.rps-choices button[data-technique=solar-shroud]');
 assert.deepEqual(await score(),['0','1'],'ward stops bonus but cannot reverse sign');
 assert.match(await page.locator('#rpsResult').textContent(),/WARD BLOCKED SURGE/);
 await click('#rpsExit');await page.clock.resume();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'portrait move grid does not overflow');
 console.log('SMOKE_RPS_TECHNIQUES_BROWSER_PASS: all nine real touch moves, per-technique FX, anatomically distinct hand art, replay without rewards, hidden decisions, energy, double seals, disabled unaffordable moves and ward counter');
}
