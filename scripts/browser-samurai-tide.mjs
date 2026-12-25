import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
import {tideSchools,tideEffects} from '../apps/web/src/pages/games/samurai-tide.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {arsenalArt,specs} from '../apps/web/src/pages/games/samurai-strikes.ts';
export async function testSamuraiTide(ctx,origin,artifacts,guardOnly=false){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  const cases=[['earth',1],['water',0],['air',1],['fire',6],['light',1],['dark',1],['necromancer',0],['summoner',0]];
  for(const [school,slot] of guardOnly?[]:cases){
   await p.emulateMedia({reducedMotion:'no-preference'});
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number),state=()=>board.evaluate(e=>JSON.parse(e.dataset.tides||'[]'));
   const close=async()=>{await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');};
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await close();await p.locator('[data-action=low-kick]').tap();for(let i=0;i<45&&!(await state()).some(s=>s[0]===0&&s[1]>0);i++)await step(16);
   assert.ok((await state()).some(s=>s[0]===0&&s[1]>0),'Actual low kick applied Tide');
   const lowHealth=await hp();assert.ok(lowHealth<100);
   await step(420);await close();
   await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
   let found=null;for(let i=0;i<85;i++){await step(16);found=(await state()).find(s=>s[0]===0&&s[2]===tideSchools.indexOf(school));if(found)break;}
   assert.ok(found,school+' reaction after clean low kick + equipped art');
   const delta=lowHealth-await hp(),art=arsenalArt(school,slot),base=art?specs[art][3]:activeSkill(school,1023,slot).pulses[0].damage;
   assert.equal(delta,base+tideEffects[school].bonus,school+' exact base hit plus reaction bonus');
   assert.equal(found[1],0,'One contact consumes the mark');
   await step(140);
   if(artifacts)await p.screenshot({path:artifacts+'/'+school+'.png'});
   console.log('TIDE_BROWSER_PASS',school,tideEffects[school].name,'damage',delta,'base',base,'bonus',tideEffects[school].bonus);
   await p.clock.resume();
  }
  // No test state injection: choose the real low-guard dummy, tap the
  // guarded kick, then change stance using the actual accuracy control.
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('low');await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas'),states=()=>board.evaluate(e=>JSON.parse(e.dataset.tides||'[]'));
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
  await p.locator('[data-action=low-kick]').tap();await step(700);assert.deepEqual(await states(),[],'Blocked low kick cannot create a mark');
  await selectBattleSetting(p,'#accuracyPose','stand');await step(48);await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
  await p.locator('[data-action=low-kick]').tap();for(let i=0;i<45&&!(await states()).length;i++)await step(16);assert.ok((await states()).some(s=>s[1]>0));
  await step(420);await selectBattleSetting(p,'#accuracyPose','high');await step(48);await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
  await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="6"]').tap();await step(620);
  assert.ok((await states()).some(s=>s[1]>0&&s[2]===-1),'Blocked fireball does not consume the mark or trigger a reaction');
  await step(3000);assert.deepEqual(await states(),[],'Mark expires in the real game');
  console.log('TIDE_GUARD_EXPIRY_BROWSER_PASS clean contacts only');await p.clock.resume();
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
