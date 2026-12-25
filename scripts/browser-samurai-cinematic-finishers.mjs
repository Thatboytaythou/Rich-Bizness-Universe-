import assert from 'node:assert/strict';
import {FINISHER_SCHOOLS,FINISHER_WINDOW} from '../apps/web/src/pages/games/samurai-cinematic-finisher.ts';
import {havocUltimates} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';

// End-to-end via real touchscreen/arena controls and actual health meter.
export async function testSamuraiCinematicFinishers(ctx,origin,artifacts){
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 async function setup(kind,stance='stand',close=true){
  await p.emulateMedia({reducedMotion:'no-preference'});await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption(kind);await p.locator('#accuracyPose').selectOption(stance);await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  if(close){await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');}
  const state=()=>board.evaluate(e=>JSON.parse(e.dataset.finishers||e.dataset.cinematicFinishers||'[]')),hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  return {step,state,hp};
 }
 try{
  for(const kind of FINISHER_SCHOOLS){
   const {step,state,hp}=await setup(kind),ult=havocUltimates[kind];
   assert.deepEqual(await state(),[]);
   await p.locator('[data-action=ultimate]').tap();assert.deepEqual(await state(),[],'No cinematic without clean contact');
   let last;
   for(let i=0;i<55;i++){await step(16);const w=(await state()).find(w=>w[0]===0&&w[1]===FINISHER_SCHOOLS.indexOf(kind));if(w)last=w;if(w?.[5]===ult.pulses.length)break;}
   assert.ok(last,kind+' confirmed ultimate effects');
   assert.equal(last[5],ult.pulses.length,kind+' real contacts in cinematic receipt');
   assert.equal(last[6],100-await hp(),kind+' actual damage receipt matches rival health');
   if(artifacts)await p.screenshot({path:artifacts+'/cinematic-'+kind+'.png'});
   await step(FINISHER_WINDOW+180);assert.deepEqual(await state(),[],'Cinematic expires without holding game clock');
   console.log('CINEMATIC_ULTIMATE_BROWSER_PASS',kind,last[5],last[6]);await p.clock.resume();
  }
  const guarded=await setup('fire','high');
  await p.locator('[data-action=ultimate]').tap();await guarded.step(740);
  assert.ok(await guarded.hp()<100,'High guard sustained chip from actual Solar Cataclysm');
  assert.deepEqual(await guarded.state(),[],'Blocked ultimate cannot start cinematic');await p.clock.resume();
  const far=await setup('fire','stand',false);await p.locator('[data-action=ultimate]').tap();await far.step(740);
  assert.equal(await far.hp(),100);assert.deepEqual(await far.state(),[],'Missed ultimate cannot start cinematic');await p.clock.resume();
  console.log('CINEMATIC_GUARD_MISS_BROWSER_PASS');
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
