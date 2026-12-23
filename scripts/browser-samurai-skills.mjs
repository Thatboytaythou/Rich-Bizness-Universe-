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
 await click('#havocLoadout');
 for(const school of Object.keys(disciplines)){
  await select.selectOption(school);
  assert.equal(await slot.locator('option').count(),1,'Locked abilities cannot be equipped');
  await click('#masterHavocSkills');
  assert.equal(await slot.locator('option').count(),11,school+' has all ten active moves plus standard');
  for(let i=0;i<10;i++){
   const skill=activeSkill(school,1023,i);
   await slot.selectOption(String(i));await click('#quickHavoc');await step(48);
   assert.equal(await p.locator('#techniqueName').textContent(),skill.name);
   assert.equal(await slot.isDisabled(),true,'No mid-round loadout tampering');
   const b=await tech.boundingBox();assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.y>=0&&b.x+b.width<=p.viewportSize().width&&b.y+b.height<=p.viewportSize().height);
   const before=await aura();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
   assert.equal(await aura(),before-skill.cost,school+' '+skill.name+' spends the actual equipped cost');
   assert.match(await p.locator('#fightCue').textContent(),new RegExp(skill.name));
   await step(48);
   assert.ok((await p.locator('#fightCanvas').getAttribute('data-element-fx')).split(',').includes(school),'Cast renders matching school FX');
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);assert.equal(await aura(),before-skill.cost,'Cooldown prevents repeated spend');
   await click('#havocPause');await click('#havocExit');await step(16);
  }
  console.log('BROWSER_ACTIVE_TREE_PASS',school,'10/10 live button casts');
 }
 }finally{await p.close();}
}
