import assert from 'node:assert/strict';

export async function testSamuraiGuide(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.setViewportSize({width:320,height:568});
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const launch=p.locator('#samuraiGuideOpen'),guide=p.locator('#samuraiGuide'),mode=p.locator('#mode');
  await launch.waitFor();
  const r=await launch.boundingBox();assert.ok(r&&r.height>=44&&r.y+r.height<=568,'Guide is visible on opening phone screen');
  const initial=await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best'));
  const school=p.locator('#discipline'),tree=p.locator('#disciplineBranch');
  for(const id of ['earth','water','air','fire','light','dark','necromancer','summoner']){
   await launch.tap();assert.ok(await guide.isVisible());
   assert.ok(await guide.evaluate(el=>{const b=el.getBoundingClientRect();return b.x>=0&&b.right<=innerWidth&&b.y>=0&&b.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+2;}),'Guide fits without horizontal scrolling');
   await guide.locator('[data-guide-school="'+id+'"]').tap();
   assert.ok(await guide.isHidden());
   assert.equal(await mode.inputValue(),'training');
   assert.equal(await school.inputValue(),id);
   assert.equal(await tree.evaluate(el=>el.open),true);
   assert.equal(await tree.locator('[data-skill]:visible').count(),10);
   assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false','Selecting a school does not start a fight');
  }
  for(const id of ['solo','local','training','chaos','rush','ascendant','match','online']){
   await launch.tap();
   await guide.locator('[data-guide-mode="'+id+'"]').tap();
   assert.equal(await mode.inputValue(),id);
   assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false','Guide does not start a round or enter an online match');
   if(id==='rush')assert.match(await p.locator('#disciplinePoints').textContent(),/2 available/);
   if(id==='match')assert.ok(await p.locator('#pixelCode').isVisible());
   if(id==='online')assert.ok(await p.locator('#roomCode').isVisible());
  }
  await launch.tap();await guide.locator('[data-guide-mode="training"]').tap();
  await p.locator('#start').tap();
  assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'true');
  await launch.tap();
  assert.equal(await guide.locator('[data-guide-mode]:not([disabled])').count(),0);
  assert.equal(await guide.locator('[data-guide-school]:not([disabled])').count(),0);
  assert.match(await guide.textContent(),/Low Strike → High Kick/);
  const comboBefore=await p.locator('#combo').textContent();
  await p.keyboard.press('j');
  assert.equal(await p.locator('#combo').textContent(),comboBefore);
  assert.notEqual(await p.locator('#fightCanvas').getAttribute('data-p1-pose'),'wind','Keys in the guide do not fire behind it');
  await p.keyboard.press('Escape');assert.ok(await guide.isHidden());
  assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'true');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),initial);
  console.log('Samurai Guide PASS: compact opener, eight schools, eight mode shortcuts, safe mid-fight help and no score write.');
 }finally{await p.close();}
}
