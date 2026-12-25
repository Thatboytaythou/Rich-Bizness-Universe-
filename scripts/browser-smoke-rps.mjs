import assert from 'node:assert/strict';
export async function testSmokeRps(page){
 await page.locator('#rpsStart').waitFor();
 const tap=async selector=>page.locator(selector).tap();
 const input=async selector=>page.locator(selector).dispatchEvent('click');
 const score=async()=>[await page.locator('#pScore').textContent(),await page.locator('#rScore').textContent()];
 const phase=()=>page.locator('#rpsStage').getAttribute('data-phase');
 await page.evaluate(()=>{Math.random=()=>.01;localStorage.setItem('rb-smoke-burst-arena','{"legacy":"preserve"}');});
 await page.locator('#rpsDifficulty').selectOption('0');
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+150));
 await input('#rpsStart');
 assert.equal(await phase(),'choose');
 assert.equal(await page.locator('#rSign').textContent(),'SEALED');
 for(let i=0;i<5;i++){
  await tap('[data-sign=paper]');assert.deepEqual(await score(),[String(i+1),'0']);
  assert.equal(await page.locator('#rSign').textContent(),'ROCK');
  assert.match(await page.locator('#rpsResult').textContent(),/PAPER COVERS ROCK/);
  await input('[data-sign=rock]');assert.deepEqual(await score(),[String(i+1),'0'],'double choice rejected');
  if(i<4)await input('#rpsNext');
 }
 assert.equal(await phase(),'complete');
 assert.match(await page.locator('#rpsOverlay').textContent(),/VICTORY/);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('rb-smoke-rps-v1')).wins),1);
 assert.equal(await page.evaluate(()=>localStorage.getItem('rb-smoke-burst-arena')),'{"legacy":"preserve"}');
 await input('[data-mode=blitz]');await input('#rpsStart');
 assert.equal(await page.locator('#rpsSeconds').textContent(),'03');assert.equal(await page.locator('#rpsClockDigits path').count(),14);
 await input('#rpsPause');await page.clock.runFor(4000);assert.equal(await page.locator('#rpsSeconds').textContent(),'03');
 await input('#rpsPause');await page.clock.runFor(3200);assert.deepEqual(await score(),['0','1']);
 assert.match(await page.locator('#rpsResult').textContent(),/Time expired/);
 await input('#rpsNext');await input('[data-sign=rock]');assert.deepEqual(await score(),['0','1'],'tie awards neither side');
 await input('#rpsExit');
 await input('[data-mode=local]');await input('#rpsStart');
 const before=await page.evaluate(()=>localStorage.getItem('rb-smoke-rps-v1'));
 await input('[data-sign=rock]');assert.equal(await phase(),'handoff');assert.equal(await page.locator('#pSign').textContent(),'SEALED');assert.equal(await page.locator('#rSign').textContent(),'SEALED');
 await input('#rpsReady');await input('[data-sign=scissors]');assert.deepEqual(await score(),['1','0']);assert.match(await page.locator('#rpsResult').textContent(),/ROCK CRUSHES SCISSORS/);
 await input('#rpsExit');assert.equal(await page.evaluate(()=>localStorage.getItem('rb-smoke-rps-v1')),before,'local duel does not mutate solo records');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
 await page.clock.resume();
 console.log('SMOKE_RPS_BROWSER_PASS: real touch, presealed choices, all three signs, first-to-five, duplicate rejection, blitz timeout, pause, pass-play privacy and legacy-save protection');
}
