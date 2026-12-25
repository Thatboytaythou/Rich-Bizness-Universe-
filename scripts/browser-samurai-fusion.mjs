import assert from 'node:assert/strict';
import {FUSION_SCHOOLS,fusionPlan} from '../apps/web/src/pages/games/samurai-fusions.ts';
export async function testSamuraiFusions(ctx,origin){
 const p=await ctx.newPage();
 try{
 await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
 await p.evaluate(()=>{Math.random=()=>.5});
 const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),aura=()=>p.locator('#aura1').evaluate(el=>parseFloat(el.style.width));
 const select=p.locator('#discipline'),open=p.locator('#skillDeckOpen'),deck=p.locator('#skillDeck'),button=k=>p.locator('[data-fusion-school="'+k+'"]');
 const n=k=>p.locator('#fightCanvas').getAttribute('data-'+k).then(Number);
 const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
 async function show(){await p.keyboard.press('f');assert.ok(await deck.isVisible());assert.ok(await p.locator('#fusionGrid').isVisible());}
 async function exit(){await click('#havocPause');await click('#havocExit');await step(16);}
 await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select.selectOption('fire');await click('#quickHavoc');await step(48);
 await show();assert.equal(await button('earth').isDisabled(),true);await p.keyboard.press('1');assert.equal(await aura(),60,'Locked fusion cannot charge or cast');await exit();
 let casts=0,contacts=0;
 for(const school of FUSION_SCHOOLS){
  await select.selectOption(school);await click('#masterHavocSkills');
  for(const catalyst of FUSION_SCHOOLS.filter(x=>x!==school)){
   const plan=fusionPlan(school,catalyst);
   await click('#quickHavoc');await step(48);await p.keyboard.down('d');
   for(let i=0;i<34&&Math.abs(await n('p1-x')-await n('p2-x'))>24;i++)await step(16);
   await p.keyboard.up('d');assert.ok(Math.abs(await n('p1-x')-await n('p2-x'))<=27,'Close enough for contact');
   await open.tap();await p.locator('#skillDeckFusion').tap();
   assert.equal(await p.locator('#fusionGrid [data-fusion-school]:visible').count(),7);
   assert.equal(await button(school).isHidden(),true,'No self fusion');
   assert.match(await button(catalyst).textContent(),new RegExp(plan.name));
   const rect=await deck.boundingBox();assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=p.viewportSize().width&&rect.y+rect.height<=p.viewportSize().height);
   const before=await aura();await button(catalyst).tap();assert.equal(await aura(),before-plan.cost,plan.name+' actual cost');
   assert.match(await p.locator('#fightCue').textContent(),new RegExp(plan.name));await step(32);
   const fx=(await p.locator('#fightCanvas').getAttribute('data-element-fx')).split(',');
   assert.ok(fx.includes(school)&&fx.includes(catalyst),'Both actual school FX at cast');casts++;
   await show();assert.ok(await button(catalyst).isDisabled());assert.ok(await button(FUSION_SCHOOLS.find(x=>x!==school&&x!==catalyst)).isDisabled(),'Fusion family shares cooldown');
   await p.keyboard.press(String(FUSION_SCHOOLS.filter(x=>x!==school).indexOf(catalyst)+1));assert.equal(await aura(),before-plan.cost,'Hotkey cannot double-spend');
   await step(840);assert.ok(await hp()<100,plan.name+' actually contacts rival: '+await p.locator('#fightCue').textContent());contacts++;
   await exit();
  }
  console.log('BROWSER_FUSION_PASS',school,'7/7 real touch casts, dual FX, contact and shared cooldown');
 }
 assert.equal(casts,56);assert.equal(contacts,56);
 }finally{await p.close();}
}

export async function testSamuraiFusionDefense(ctx,origin){
 for(const [stance,expected] of [['low',87],['air',100],['high',64]]){
  const p=await ctx.newPage();
  try{
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption('earth');await p.locator('#accuracyPose').selectOption(stance);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click());
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await p.keyboard.down('d');
   for(let t=0;t<1300;t+=16){
    const gap=await p.locator('#fightCanvas').evaluate(e=>Math.abs(Number(e.dataset.p1X)-Number(e.dataset.p2X)));if(gap<=48)break;await step(16);
   }
   await p.keyboard.up('d');await p.keyboard.press('f');await p.locator('[data-fusion-school="water"]').tap();await step(620);
   const hp=await p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   assert.equal(hp,expected,'Obsidian Delta '+stance+' guard/evasion is real; cue '+await p.locator('#fightCue').textContent());
   console.log('FUSION_COUNTERPLAY_PASS',stance,'rival health',hp);
  }finally{await p.close();}
 }
}
