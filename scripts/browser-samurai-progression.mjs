import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {LOADOUT_KEY,readSchoolLoadout,saveSchoolLoadout,validSchoolLoadout} from '../apps/web/src/pages/games/samurai-loadouts.ts';
const skill=(school,i)=>activeSkill(school,1023,i).name;
export async function testSamuraiProgression(ctx,origin){
 const url=origin+'/rich-samurais-son-ninja.html';
 const p=await ctx.newPage();
 try{
  await p.setViewportSize({width:320,height:568});await p.goto(url);
  const clear=()=>p.evaluate(key=>localStorage.removeItem(key),LOADOUT_KEY);await clear();
  const select=(id,value)=>p.locator(id).selectOption(value),click=id=>p.locator(id).evaluate(e=>e.click());
  // A deliberate copy must win over the lobby default, without replacing the saved private build.
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify({'private:water':{skills:1,slot:0}})),LOADOUT_KEY);
  await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select('#discipline','water');await click('#masterHavocSkills');
  await select('#activeSkillSlot','2');await click('#start');await click('#havocPause');await click('#battleSetup');
  await select('#activeSkillSlot','4');await click('#saveSoloLoadout');await click('#battleSetupBack');await click('#havocResume');
  assert.ok(await p.locator('#activeSkillSlot').isDisabled());
  assert.equal(await p.locator('#activeSkillSlot').inputValue(),'4');
  await click('#havocPause');await click('#havocExit');await click('#bringToPrivate');
  assert.equal(await p.locator('#pixelSchool').inputValue(),'water');
  assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'4');
  const builds=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),LOADOUT_KEY);
  assert.deepEqual(builds['private:water'],{skills:1,slot:0});
  assert.deepEqual(builds['havoc:water'],{skills:1023,slot:4});
  await select('#mode','training');await select('#discipline','fire');
  await click('#learnSkill');await click('#equipInspectedSkill');await click('#start');
  assert.equal(await p.locator('#activeSkillSlot').inputValue(),'0');
  await click('#havocPause');await click('#havocExit');await select('#mode','chaos');
  assert.match(await p.locator('#disciplinePoints').textContent(),/0\/10/);
  await clear();await p.reload();
  const prepare=async(mode,school)=>{await select('#mode',mode);await select('#discipline',school);};
  const open=()=>p.locator('#disciplineBranch').evaluate(e=>e.open=true);
  const points=()=>p.locator('#disciplinePoints').textContent();
  const learn=async(i)=>{await click('[data-skill="'+i+'"]');await click('#learnSkill');};
  await prepare('ascendant','fire');await open();await learn(0);await learn(1);await select('#activeSkillSlot','1');
  await select('#discipline','water');await select('#discipline','fire');assert.match(await points(),/2\/10 · 1 available/);assert.equal(await p.locator('#activeSkillSlot').inputValue(),'1');assert.match(await p.locator('#soloLoadoutStatus').textContent(),/Edited/);
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),LOADOUT_KEY),null,'Switching an unsaved school never writes to disk');await p.locator('#saveSoloLoadout').tap();
  await select('#discipline','water');assert.match(await points(),/0\/10 · 3 available/);await learn(0);await select('#activeSkillSlot','0');await p.locator('#saveSoloLoadout').tap();
  await select('#discipline','fire');assert.match(await points(),/2\/10 · 1 available/);assert.equal(await p.locator('#activeSkillSlot').inputValue(),'1');
  await click('#resetSkills');await select('#discipline','water');await select('#discipline','fire');assert.match(await points(),/0\/10 · 3 available/,'Intentional empty draft survives switch');
  await select('#mode','solo');await select('#mode','ascendant');assert.match(await points(),/0\/10 · 3 available/,'Mode switch preserves empty draft');
  await p.reload();await prepare('ascendant','fire');assert.match(await points(),/2\/10 · 1 available/);assert.equal(await p.locator('#activeSkillSlot').inputValue(),'1');
  await click('#start');assert.equal(await p.locator('#techniqueName').textContent(),skill('fire',1));assert.ok(await p.locator('#quickLearnEquip').isHidden(),'Competitive build is fixed during a fight');
  await click('#havocPause');await click('#havocExit');
  await p.reload();await prepare('ascendant','water');assert.match(await points(),/1\/10 · 2 available/);assert.equal(await p.locator('#activeSkillSlot').inputValue(),'0');
  await p.reload();await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select('#discipline','fire');assert.match(await points(),/0\/10 · 10 available/,'Ascendant budget is not copied into Havoc');await learn(0);await select('#activeSkillSlot','0');await p.locator('#saveSoloLoadout').tap();
  await p.reload();await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});assert.match(await points(),/1\/10 · 9 available/);assert.equal(await p.locator('#activeSkillSlot').inputValue(),'0');
  await p.reload();await click('#quickPrivate');await select('#pixelSchool','water');await p.locator('#pixelSkillTree').evaluate(e=>e.open=true);await click('[data-pixel-node="0"]');await click('[data-pixel-node="2"]');await select('#pixelSkillSlot','2');await p.locator('#savePrivateLoadout').tap();
  await select('#pixelSchool','fire');assert.match(await p.locator('#pixelSkillCount').textContent(),/10\/10/,'Initial mastered private draft preserved');await click('#pixelClearSkills');await click('[data-pixel-node="0"]');await select('#pixelSkillSlot','0');await p.locator('#savePrivateLoadout').tap();
  await select('#pixelSchool','water');assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'2');assert.match(await p.locator('#pixelSkillCount').textContent(),/2\/10/);
  await click('#pixelClearSkills');await select('#pixelFighter','element:fire');await select('#pixelFighter','element:water');assert.match(await p.locator('#pixelSkillCount').textContent(),/0\/10/,'Fighter switches preserve intentional empty private draft');
  await select('#mode','solo');await select('#mode','match');assert.match(await p.locator('#pixelSkillCount').textContent(),/0\/10/,'Private mode switch preserves empty draft');
  await p.reload();await click('#quickPrivate');assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'0');await select('#pixelSchool','water');assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'2');
  await p.locator('#pixelSkillTree').evaluate(e=>e.open=true);await click('#pixelClearSkills');await p.locator('#savePrivateLoadout').tap();await p.reload();await click('#quickPrivate');await select('#pixelSchool','water');assert.match(await p.locator('#pixelSkillCount').textContent(),/0\/10/,'Explicit saved reset persists on reload');
  console.log('SAMURAI_LOADOUT_DRAFT_PASS unsaved edits and reset survive school, mode and fighter switches; saved state reloads only when explicitly saved');
  await select('#pixelSchool','fire');await p.locator('#pixelSkillTree').evaluate(e=>e.open=true);await click('#pixelAllSkills');await select('#pixelSkillSlot','9');await p.locator('#copyHavocLoadout').tap();
  assert.match(await p.locator('#pixelSkillCount').textContent(),/1\/10/);assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'0','Havoc learned art enters private duel');
  await select('#pixelSchool','water');await select('#pixelSchool','fire');assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'0');
  console.log('SAMURAI_HAVOC_DUEL_COPY_PASS prepared solo skill and equipped art carry into private without automatic save');
  // Tampered stored masks cannot bypass prerequisites or the three-point budget.
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify({'ascendant:fire':{skills:1023,slot:9},'ascendant:water':{skills:512,slot:9}})),LOADOUT_KEY);
  await p.reload();await prepare('ascendant','fire');assert.match(await points(),/0\/10 · 3 available/);await select('#discipline','water');assert.match(await points(),/0\/10 · 3 available/);
  await clear();await p.reload();await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select('#discipline','fire');await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));await click('#quickHavoc');await p.clock.runFor(48);
  const havocLearn=p.locator('#quickLearnEquip');
  for(let i=0;i<10;i++){assert.ok(await havocLearn.isVisible());await havocLearn.tap();await p.clock.runFor(32);assert.equal(await p.locator('#techniqueName').textContent(),skill('fire',i));}
  assert.match(await points(),/10\/10 · 0 available/);assert.ok(await havocLearn.isHidden());assert.ok(await p.locator('#quickFusionCast').isVisible(),'Mastered Havoc learns into actual fusion control');assert.ok(await p.locator('#skillDeck').isHidden(),'All advancement stays in arena');
  await click('#havocPause');await click('#havocExit');await p.clock.resume();
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),LOADOUT_KEY),null,'In-fight learning is not automatically saved');
  console.log('SAMURAI_HAVOC_LIVE_LEARN_PASS spend all ten prep points in fight, auto-equip each art, unlock fusion in same arena');
  await clear();await p.reload();await prepare('chaos','earth');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+200));
  await p.evaluate(()=>{Math.random=()=>.12;document.querySelector('#start').click();});
  const view=p.locator('#fightCanvas'),advance=p.locator('#quickLearnEquip');
  await p.clock.runFor(48);assert.ok(await advance.isHidden(),'No free Chaos point');
  for(let i=0;i<42&&Number(await view.getAttribute('data-wave'))<4;i++){
   await p.keyboard.down('d');await p.clock.runFor(i===0?1350:330);await p.keyboard.up('d');
   const a=Number(await view.getAttribute('data-p1-x')),b=Number(await view.getAttribute('data-p2-x'));
   if(a>b){await p.keyboard.down('a');await p.clock.runFor(210);await p.keyboard.up('a');}
   await p.keyboard.press('k');await p.clock.runFor(660);
  }
  assert.ok(Number(await view.getAttribute('data-wave'))>=4,'Three actual clears earned the point');
  assert.match(await points(),/0\/10 · 1 available/);
  assert.ok(await advance.isVisible());const box=await advance.boundingBox();assert.ok(box.width>=44&&box.height>=44&&box.y+box.height<=568);
  assert.ok((await p.locator('.rs-stage').boundingBox()).height>=125);
  await advance.tap();await p.clock.runFor(32);
  assert.match(await points(),/1\/10 · 0 available/);assert.equal(await p.locator('#techniqueName').textContent(),skill('earth',0));assert.ok(await advance.isHidden());assert.ok(await p.locator('#skillDeck').isHidden());assert.ok(await p.locator('#havocBattleMenu').isHidden());
  await click('#quickLearnEquip');assert.match(await points(),/1\/10 · 0 available/,'No repeat spend');
  await click('#reset');assert.notEqual(await p.locator('[data-skill="0"]').getAttribute('data-state'),'learned');
  assert.equal(await p.evaluate(key=>localStorage.getItem(key),LOADOUT_KEY),null,'Earned run points are not saved into match builds');
  await p.clock.resume();
  await p.reload();await prepare('rush','water');await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));await click('#start');await p.clock.runFor(48);
  assert.match(await points(),/0\/10 · 2 available/);await advance.tap();await p.clock.runFor(32);assert.match(await points(),/1\/10 · 1 available/);
  await advance.tap();await p.clock.runFor(32);assert.match(await points(),/2\/10 · 0 available/);assert.ok(await advance.isHidden());
  await p.clock.resume();
  await p.reload();await prepare('training','fire');await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));await click('#start');await p.clock.runFor(48);
  for(let i=0;i<10;i++){
   assert.ok(await advance.isVisible());await advance.tap();await p.clock.runFor(32);
   assert.equal(await p.locator('#techniqueName').textContent(),skill('fire',i));
  }
  assert.ok(await advance.isHidden());assert.ok(await p.locator('#quickFusionCast').isVisible());
  assert.match(await points(),/10\/10 · practice/);assert.ok(await p.locator('#skillDeck').isHidden());
  console.log('SAMURAI_LIVE_MASTERY_PASS all ten learned and equipped in arena; fusion control returns; Rush spends two and stops');
  console.log('SAMURAI_PROGRESSION_PASS actual three-wave earn, live unlock/equip, zero double spend, reset, Fire/Water reload, three isolated modes, tamper reject');
 }finally{await p.evaluate(key=>localStorage.removeItem(key),LOADOUT_KEY).catch(()=>{});await p.close();}
}
// The pure validator enumerates all masks and slots for all saved build budgets.
let raw=null;const memory={getItem:()=>raw,setItem:(_,s)=>{raw=s;}};
for(const mode of ['havoc','ascendant','private'])for(let mask=0;mask<1024;mask++)for(let slot=-1;slot<10;slot++){
 const v={skills:mask,slot};const ok=validSchoolLoadout(mode,v);
 assert.equal(saveSchoolLoadout(memory,mode,'fire',v),ok);
 if(ok)assert.deepEqual(readSchoolLoadout(memory,mode,'fire'),v);
}
console.log('SAMURAI_LOADOUT_VALIDATOR_PASS 33792 mask/slot checks');
