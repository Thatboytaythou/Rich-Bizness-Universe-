import assert from 'node:assert/strict';
export async function testSamuraiCommandUI(ctx,origin){
 for(const [width,height] of [[320,568],[390,844],[1366,768]]){
  const p=await ctx.newPage();
  try{
   await p.setViewportSize({width,height});await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#quickPrivate').waitFor();
   assert.ok(await p.locator('.rs-dojo-banner').isVisible());
   if(width===320)assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#stick,[data-action]:not([hidden])')].every(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>=44;})),'Compact opening lobby keeps every combat target within the screen');
   if(width===390)assert.ok(await p.evaluate(()=>['quickHavoc','quickPrivate','start','reset','quickAscendant','havocLoadout'].every(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&r.height>=44;})),'All six opening launch actions fit the standard phone');
   await p.locator('[data-dojo-mode=match]').click();
   assert.equal(await p.locator('#mode').inputValue(),'match');
   assert.equal(await p.locator('[data-fighter-pick]').count(),13);
   assert.ok(await p.locator('#difficultyFields').isHidden());
   await p.locator('[data-fighter-pick="element:summoner"]').click();
   assert.equal(await p.locator('#pixelSchool').inputValue(),'summoner');
   await p.locator('#pixelSchoolStrip [data-school-choice=earth]').click();
   assert.equal(await p.locator('#pixelSchool').inputValue(),'earth');
   await p.locator('#pixelSkillCount').click();
   assert.equal(await p.locator('#pixelTreeProgress').getAttribute('aria-valuenow'),'0');
   await p.locator('[data-pixel-node="0"]').click();
   assert.equal(await p.locator('#pixelTreeProgress').getAttribute('aria-valuenow'),'1');
   await p.locator('#pixelAllSkills').click();
   assert.equal(await p.locator('#pixelTreeProgress').getAttribute('aria-valuenow'),'10');
   assert.ok(await p.locator('#pixelStartSlot #start').isDisabled());
   assert.ok(await p.locator('#pixelCopy').isDisabled());
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await p.locator('[data-dojo-mode=training]').click();
   assert.equal(await p.locator('#mode').inputValue(),'training');
   assert.ok(await p.locator('#dojoActions #start').isVisible());
   await p.locator('#soloSchoolStrip [data-school-choice=earth]').click();
   assert.equal(await p.locator('#discipline').inputValue(),'earth');
   await p.locator('#start').click();
   await p.locator('#havocPause').click();await p.locator('#battleSetup').click();
   assert.equal(await p.locator('#havocBattleTitle').textContent(),'Fighter loadout');
   assert.ok(await p.locator('#disciplineBranch').isVisible());
   await p.locator('[data-skill="0"]').click();await p.locator('#learnSkill').click();
   assert.equal(await p.locator('#soloTreeProgress').getAttribute('aria-valuenow'),'1');
   await p.locator('#equipInspectedSkill').click();assert.equal(await p.locator('#activeSkillSlot').inputValue(),'0');
   await p.locator('[data-skill="1"]').click();
   assert.match(await p.locator('#skillDelta').textContent(),/Active move:/);
   const sizes=await p.evaluate(()=>{const card=document.querySelector('.rs-battle-menu-card').getBoundingClientRect();return {top:card.top,bottom:card.bottom,left:card.left,right:card.right};});
   assert.ok(sizes.top>=0&&sizes.bottom<=height+1&&sizes.left>=0&&sizes.right<=width+1,JSON.stringify(sizes));
   await p.locator('#battleSetupBack').click();assert.equal(await p.locator('#havocBattleTitle').textContent(),'Battle paused');
   await p.locator('#havocResume').click();assert.ok(await p.locator('#havocBattleMenu').isHidden());
   await p.locator('#havocPause').click();await p.locator('#havocExit').click();
   assert.ok(await p.locator('#mode').isVisible());
   console.log('SAMURAI_COMMAND_UI_PASS',width,height);
  }finally{await p.close();}
 }
}
