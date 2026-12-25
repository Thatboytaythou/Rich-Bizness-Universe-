import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
export async function testSamuraiActiveSkills(ctx,origin){
 const p=await ctx.newPage();
 try{
 await p.goto(origin+'/rich-samurais-son-ninja.html');
 await p.locator('#quickHavoc').waitFor({state:'attached'});
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
 const step=p.clock.runFor.bind(p.clock),slot=p.locator('#activeSkillSlot'),select=p.locator('#discipline'),tech=p.locator('[data-action=technique]');
 const click=id=>p.locator(id).evaluate(el=>el.click());
 const aura=()=>p.locator('#aura1').evaluate(el=>parseFloat(el.style.width));
 await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});
 for(const school of Object.keys(disciplines)){
  await select.selectOption(school);
  assert.equal(await slot.locator('option').count(),1,'Locked abilities cannot be equipped');
  await click('#masterHavocSkills');
  assert.equal(await slot.locator('option').count(),11,school+' has all ten active moves plus standard');
  for(let i=0;i<10;i++){
   const skill=activeSkill(school,1023,i);
   await slot.selectOption('-1');await click('#quickHavoc');await step(48);
   assert.equal(await slot.isDisabled(),true,'No mid-round loadout tampering');
   const b=await tech.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.y>=0&&b.x+b.width<=p.viewportSize().width&&b.y+b.height<=p.viewportSize().height);
   const before=await aura();await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+i+'"]').tap();
   assert.equal(await p.locator('#techniqueName').textContent(),skill.name);
   assert.equal(await aura(),before-skill.cost,school+' '+skill.name+' spends the actual equipped cost');
   assert.match(await p.locator('#fightCue').textContent(),new RegExp(skill.name));
   await step(48);
   assert.equal(await p.locator('#fightCanvas').getAttribute('data-p1-cast-slot'),String(i),'Learned skill activates its own physical casting gesture');
   assert.ok((await p.locator('#fightCanvas').getAttribute('data-element-fx')).split(',').includes(school),'Cast renders matching school FX');
   assert.ok((await p.locator('#fightCanvas').getAttribute('data-art-fx')).split(',').includes(school+':'+i+':cast'),'Exact learned move renderer is active');
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);assert.equal(await aura(),before-skill.cost,'Cooldown prevents repeated spend');
   await click('#havocPause');await click('#havocExit');await step(16);
  }
  console.log('BROWSER_ACTIVE_TREE_PASS',school,'10/10 live button casts');
 }
 }finally{await p.close();}
}

export async function testSamuraiLiveArsenal(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),aura=()=>p.locator('#aura1').evaluate(el=>parseFloat(el.style.width));
  const open=p.locator('#skillDeckOpen'),deck=p.locator('#skillDeck'),skill=i=>p.locator('[data-live-skill="'+i+'"]');
  await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await p.locator('#discipline').selectOption('fire');
  await click('#quickHavoc');await step(48);
  await open.tap();assert.equal(await deck.isVisible(),true);assert.equal(await skill(0).isDisabled(),true);
  assert.equal(await aura(),60);await p.keyboard.press('1');assert.equal(await aura(),60,'Locked hotkey cannot cast');
  await click('#havocPause');await click('#havocExit');await step(16);
  await click('#masterHavocSkills');await click('#quickHavoc');await step(48);
  await open.tap();assert.equal(await deck.isVisible(),true);
  assert.equal(await deck.locator('[data-live-skill]').count(),11);
  assert.equal(await skill(6).isEnabled(),true);
  const box=await deck.boundingBox(),viewport=p.viewportSize();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height);
  await skill(6).tap();assert.equal(await aura(),45,'Direct node cast charges actual 15 Aura');assert.equal(await p.locator('#techniqueName').textContent(),'Fireball');assert.equal(await deck.isHidden(),true);
  await open.tap();assert.equal(await skill(0).isDisabled(),true,'Shared lock prevents instant chaining');assert.equal(await skill(6).isDisabled(),true,'Individual cooldown visible');
  await p.keyboard.press('1');assert.equal(await aura(),45,'Keyboard cannot bypass shared cooldown');
  await step(700);await open.tap();
  assert.equal(await skill(0).isEnabled(),true,'Other move ready after shared cooldown');
  assert.equal(await skill(6).isDisabled(),true,'Original move remains on independent cooldown');
  await p.keyboard.press('[');assert.equal(await p.locator('#techniqueName').textContent(),'Short Fuse','Cycle selects previous unlocked move, no charge');
  assert.equal(await aura(),45);
  // Clear potential rival hit stun by restarting in practice with no sparring,
  // then prove distinct casts from shared-cooldown timing and slot changes.
  await click('#havocPause');await click('#havocExit');await step(16);
  await p.locator('#mode').selectOption('training');await p.locator('#discipline').selectOption('fire');await click('#start');await step(48);
  await click('#havocPause');await click('#battleSetup');
  await p.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await open.tap();await skill(6).tap();assert.equal(await aura(),85);await step(700);await p.keyboard.press('1');assert.equal(await aura(),65,'Another learned cast works before prior move cooldown expires');
  assert.equal(await p.locator('#techniqueName').textContent(),'Coal Heart');
  await open.tap();assert.ok(await skill(6).isDisabled());assert.ok(await skill(0).isDisabled());
  console.log('LIVE_ARSENAL_PASS touchscreen, hotkey, slot cycling, locked skill security, direct cast, independent cooldowns',viewport.width);
 }finally{await p.close();}
}
