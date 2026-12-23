import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {FUSION_SCHOOLS,fusionPlan} from '../apps/web/src/pages/games/samurai-fusions.ts';
export async function testSamuraiQuickArts(ctx,origin){
 for(const width of [320,390]){
  const height=width===320?568:844,p=await ctx.newPage();
  try{
   await p.setViewportSize({width,height});await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption('earth');await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
   const board=p.locator('#fightCanvas'),aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width)),hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   await click('#start');await step(48);
   assert.ok(await p.locator('#quickArts').isVisible());assert.ok(await p.locator('#quickArtCast').isDisabled());assert.ok(await p.locator('#quickFusionCast').isDisabled());
   await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   // Both thumb decks and all four new in-arena actions are usable, the arena isn't hidden.
   const boxes=await p.evaluate(()=>[...document.querySelectorAll('#stick,[data-action]:not([hidden]),#quickArts button:not([hidden])')].map(e=>{const b=e.getBoundingClientRect();return {id:e.id||e.dataset.action,x:b.x,y:b.y,w:b.width,h:b.height,hit:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};}));
   for(const b of boxes)assert.ok(b.w>=44&&b.h>=44&&b.x>=0&&b.y>=0&&b.x+b.w<=width+1&&b.y+b.h<=height+1&&b.hit,JSON.stringify(b));
   assert.ok((await p.locator('.rs-stage').boundingBox()).height>=125);
   await p.keyboard.down('d');for(let t=0;t<1500;t+=16){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=24)break;await step(16);}await p.keyboard.up('d');
   const first=activeSkill('earth',1023,0),second=activeSkill('earth',1023,1);
   assert.equal(await p.locator('#quickArtName').textContent(),first.name);
   await p.locator('#quickArtCycle').tap();await step(16);assert.equal(await p.locator('#techniqueName').textContent(),first.name);
   assert.equal(await aura(),100);assert.equal(await p.locator('#quickArtName').textContent(),second.name);
   const before=await aura(),life=await hp();await p.locator('#quickArtCast').tap();await step(32);assert.equal(await aura(),before-second.cost);assert.equal(await p.locator('#techniqueName').textContent(),second.name);
   assert.ok(await p.locator('#skillDeck').isHidden());assert.ok(await p.locator('#quickArtCast').isDisabled(),'Shared cooldown prevents duplicate spend');
   await step(700);assert.ok(await hp()<life,'Real impact, not just animation');
   await click('#havocPause');await click('#battleSetup');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   const choices=FUSION_SCHOOLS.filter(x=>x!=='earth'),startPlan=fusionPlan('earth',choices[0]),nextPlan=fusionPlan('earth',choices[1]);
   assert.equal(await p.locator('#quickFusionName').textContent(),startPlan.name);await p.locator('#quickFusionCycle').tap();await step(16);assert.equal(await p.locator('#quickFusionName').textContent(),nextPlan.name);
   const charged=await aura(),prior=await hp();await p.locator('#quickFusionCast').tap();await step(32);assert.equal(await aura(),charged-nextPlan.cost);assert.ok(await p.locator('#skillDeck').isHidden());assert.ok(await p.locator('#quickFusionCast').isDisabled());
   await step(nextPlan.pulses.at(-1).delay+96);assert.ok(await hp()<prior,'Fusion genuinely hits');assert.equal(await board.getAttribute('data-fusion-ready'),'true');
   await p.locator('[data-action=heavy]').tap();await step(350);assert.equal(await board.getAttribute('data-fusion-ready'),'false');
   console.log('SAMURAI_QUICK_ARTS_PASS',width,height,'direct skill, cycle, fusion, manual finish, real targets');
  }finally{await p.close();}
 }
}
