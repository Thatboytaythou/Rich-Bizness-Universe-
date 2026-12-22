import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';

export async function testSamuraiSeries(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('[data-guide-mode=ascendant]').tap();
  const start=p.locator('#start'),series=p.locator('#seriesScore'),timer=p.locator('#timer'),cue=p.locator('#fightCue');
  await p.locator('#discipline').selectOption('water');
  const skills=p.locator('#disciplinePoints');
  await p.locator('#disciplineBranch summary').tap();await p.locator('#disciplineBranch [data-skill="0"]').tap();await p.locator('#learnSkill').tap();await p.locator('#disciplineBranch summary').tap();
  const loadout=await skills.textContent();
  const ranked=()=>p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best'));
  const saved=await ranked();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  // Isolate the actual fight clock and round flow from CPU damage. The Ascendant
  // combat test runs the unmodified RAF loop and completes a normal knockout round.
  await p.evaluate(()=>{window.requestAnimationFrame=()=>0;window.scrollTo({top:0,behavior:'instant'});});
  const advance=p.clock.runFor.bind(p.clock);
  await start.tap();
  for(let i=1;i<=3;i++){
   assert.equal(await timer.textContent(),'120');assert.equal(await series.textContent(),`R${i}/3 · 0–0`);
   assert.equal(await p.locator('#aura1').evaluate(e=>e.style.width),'75%');
   assert.equal(await skills.textContent(),loadout);
   assert.ok(await p.locator('#discipline').isDisabled());
   await advance(119000);assert.equal(await timer.textContent(),'1');
   await advance(1000);
   if(i<3){
    assert.equal(await cue.textContent(),`Round ${i} tied`);assert.equal(await start.textContent(),'Next round');
    await advance(5000);assert.equal(await timer.textContent(),'0');assert.equal(await series.textContent(),`R${i}/3 · 0–0`);
    await start.tap();assert.equal(await cue.textContent(),`Round ${i+1} · Fight!`);
   }
  }
  assert.equal(await cue.textContent(),'Ascendant Duel drawn');assert.match(await p.locator('#log').textContent(),/No score or XP awarded/);
  assert.equal(await ranked(),saved);
  await start.tap();assert.equal(await series.textContent(),'R1/3 · 0–0');
  await advance(120000);assert.equal(await start.textContent(),'Next round');
  await restartBattle(p);assert.equal(await series.textContent(),'R1/3 · 0–0');assert.equal(await timer.textContent(),'120');
  console.log('Samurai Series PASS: two-minute clock, three timed rounds, safe intermission, preserved build, draw, rematch, reset and no score.');
 }finally{await p.close();}
}
