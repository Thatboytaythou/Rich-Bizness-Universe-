import {FUSIONS} from '../apps/web/src/pages/games/samurai-fusions.ts';
import assert from 'node:assert/strict';
import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';
export async function testSamuraiFusionFinishers(ctx,origin){
 for(const caseName of ['sky','ground','expired','blocked-fusion','airborne','blocked-finisher']){
  const p=await ctx.newPage();
  try{
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption('earth');await p.locator('#accuracyPose').selectOption(caseName==='blocked-fusion'?'low':caseName==='airborne'?'air':'stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),board=p.locator('#fightCanvas');
   const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   const ready=()=>board.getAttribute('data-fusion-ready').then(v=>v==='true');
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await p.keyboard.down('d');
   for(let t=0;t<1500;t+=16){const gap=await board.evaluate(e=>Math.abs(Number(e.dataset.p1X)-Number(e.dataset.p2X)));if(gap<=24)break;await step(16);}
   await p.keyboard.up('d');await p.keyboard.press('f');await p.locator('[data-fusion-school="water"]').tap();
   await step(650);
   if(caseName==='blocked-fusion'||caseName==='airborne'){
    assert.equal(await hp(),caseName==='blocked-fusion'?87:100);assert.equal(await ready(),false,'No confirm after guard or air evasion');
    console.log('FUSION_FINISH_DENIED_PASS',caseName);continue;
   }
   assert.equal(await hp(),64,'Both original fusion contacts land');assert.equal(await ready(),true,'Fully clean fusion arms the finish opportunity');
   assert.equal(await p.locator('[data-action=heavy] span').textContent(),'Sky Break');
   assert.equal(await p.locator('[data-action=low-kick] span').textContent(),'Ground Break');
   await step(96);assert.equal(await hp(),64,'No automatic bonus damage');
   if(caseName==='expired'){
    await step(1100);assert.equal(await ready(),false);assert.equal(await hp(),64);assert.notEqual(await p.locator('[data-action=heavy] span').textContent(),'Sky Break');
    console.log('FUSION_FINISH_EXPIRY_PASS');continue;
   }
   if(caseName==='blocked-finisher')await selectBattleSetting(p,'#accuracyPose','high');
   await p.locator('[data-action='+ (caseName==='ground'?'low-kick':'heavy')+']').tap();
   assert.equal(await hp(),64,'Finisher damage follows the cast delay');await step(32);assert.equal(await ready(),false,'Token consumed on input');
   await step(328);
   assert.equal(await hp(),caseName==='ground'?46:caseName==='blocked-finisher'?56:42,'Expected two real finisher hits / correct guarded chip');
   if(caseName==='ground')assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
   else if(caseName==='sky')assert.ok(Number(await board.getAttribute('data-p2-y'))>5,'Sky Break launches on clean contact');
   else assert.equal(Number(await board.getAttribute('data-p2-y')),0,'Guard blocks launcher effect');
   assert.equal(await ready(),false);console.log('FUSION_FINISH_BROWSER_PASS',caseName,'HP',await hp());
  }finally{await p.close();}
 }
}


// Standstill accuracy drill allows every recipe to prove all its contacts and
// then manually execute one of its two finish branches through the live deck.
export async function testAllFusionFinishers(ctx,origin){
 const p=await ctx.newPage();
 try{
 await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#accuracyPose').selectOption('stand');
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
 const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),board=p.locator('#fightCanvas');
 const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
 for(const [i,plan] of FUSIONS.entries()){
  const [school,catalyst]=plan.schools,branch=i%2?'ground':'sky';
  await p.locator('#discipline').selectOption(school);await click('#start');await step(48);
  await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await p.keyboard.down('d');for(let t=0;t<1500;t+=16){const gap=await board.evaluate(e=>Math.abs(Number(e.dataset.p1X)-Number(e.dataset.p2X)));if(gap<=24)break;await step(16);}await p.keyboard.up('d');
  await p.keyboard.press('f');await p.locator('[data-fusion-school="'+catalyst+'"]').tap();await step(plan.pulses.at(-1).delay+96);
  const before=100-plan.pulses.reduce((a,x)=>a+x.damage,0);
  assert.equal(await hp(),before,plan.name+' confirms every actual pulse');
  assert.equal(await board.getAttribute('data-fusion-ready'),'true',plan.name+' should arm finisher');
  await p.locator('[data-action='+(branch==='sky'?'heavy':'low-kick')+']').tap();await step(390);
  assert.equal(await hp(),before-(branch==='sky'?22:18),plan.name+' '+branch+' contacts');
  await click('#havocPause');await click('#havocExit');await step(16);
  console.log('ALL_FUSION_FINISH_PASS',plan.name,branch);
 }
 }finally{await p.close();}
}
