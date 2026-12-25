import assert from 'node:assert/strict';
import {CAREER_KEY} from '../apps/web/src/pages/games/samurai-career.ts';
export async function testSamuraiCareer(ctx,origin){
 const p=await ctx.newPage(),url=origin+'/rich-samurais-son-ninja.html',key=CAREER_KEY+':guest';
 try{
  await p.goto(url);await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.evaluate(k=>localStorage.removeItem(k),key);
  const click=id=>p.locator(id).evaluate(el=>el.click()),read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)??'null'),key);
  await click('#havocLoadout');assert.match(await p.locator('#disciplinePoints').textContent(),/0\/10 · 0 available/);
  assert.ok(await p.locator('#masterHavocSkills').isHidden());assert.ok(await p.locator('#learnSkill').isDisabled());
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  const step=p.clock.runFor.bind(p.clock);await click('#quickHavoc');await step(48);
  assert.ok(await p.locator('#timer').textContent().then(Number)>=60);assert.ok(await p.locator('[data-action=awaken]').isDisabled());assert.ok(await p.locator('[data-action=ultimate]').isDisabled());
  assert.match(await p.locator('#p1Reserve').textContent(),/300\/300 HP/);
  await p.locator('#skillDeckOpen').tap();await p.locator('#skillDeckTree').tap();
  assert.equal(await p.locator('[data-career-node]').count(),10);assert.equal(await p.locator('#careerTreeSchools span').count(),8);assert.ok(await p.locator('[data-career-node="0"]').isDisabled());
  const arena=await p.locator('#arena').boundingBox();assert.ok(arena.height<=p.viewportSize().height+1&&arena.width<=p.viewportSize().width+1);
  await p.locator('#skillDeckClose').tap();await click('#havocPause');await click('#havocExit');assert.equal(await read(),null,'Abandoning does not earn battle credit');
  await p.clock.resume();
  // Offline fixture establishes nine already-completed rounds: exercise the tenth using the actual gameplay path.
  await p.evaluate(k=>localStorage.setItem(k,JSON.stringify({version:1,focus:'fire',schools:{fire:{battles:9,skills:0,slot:-1}}})),key);
  await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});
  await click('#havocLoadout');assert.ok(await p.locator('#discipline option[value=water]').isDisabled(),'Cannot develop another tree halfway through');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});
  await step(48);await p.locator('[data-action=special]').tap({force:true});await step(760);
  assert.ok(Number(await p.locator('#p2Life').evaluate(e=>parseFloat(e.style.width)))<100,'Real first hit qualifies battle');
  for(let i=0;i<160&&!(await p.locator('#havocBattleMenu').isVisible());i++)await step(1000);
  assert.ok(await p.locator('#havocBattleMenu').isVisible(),'Battle genuinely ends');
  const earned=await read();assert.equal(earned.schools.fire.battles,10);
  assert.match(await p.locator('#havocBattleNote').textContent(),/Skill point earned/);
  // Progress is persisted; reopening the page or restarting can't re-credit the same completed round.
  await p.clock.resume();await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});
  await click('#quickHavoc');await p.locator('#skillDeckOpen').tap();await p.locator('#skillDeckTree').tap();
  const first=p.locator('[data-career-node="0"]');assert.ok(await first.isEnabled());await first.tap();
  assert.equal((await read()).schools.fire.skills,1);assert.equal((await read()).schools.fire.battles,10);
  assert.ok(await p.locator('[data-career-node="1"]').isDisabled(),'A point cannot be spent twice');
  await p.locator('#skillDeckClose').tap();assert.equal(await p.locator('#techniqueName').textContent(),'Coal Heart');
  console.log('HAVOC_CAREER_BROWSER_PASS no free arts, eight schools, ten nodes, complete 10th battle, spend & equip inside arena, persistence, focus lock');
 }finally{await p.evaluate(k=>localStorage.removeItem(k),key).catch(()=>{});await p.close();}
}
