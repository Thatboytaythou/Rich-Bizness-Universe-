import assert from 'node:assert/strict';
import {havocEvolutions} from '../apps/web/src/pages/games/samurai-evolution.ts';
export async function testSamuraiEvolutions(ctx,origin,artifacts){
 const p=await ctx.newPage(),errors=[];await p.addInitScript(()=>{Math.random=()=>.5;});p.on('pageerror',e=>errors.push(e.message));
 try{
  for(const school of Object.keys(havocEvolutions)){
   await p.emulateMedia({reducedMotion:'no-preference'});await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   const aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width)),hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
   const tap=kind=>p.locator('[data-action='+kind+']').tap();
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await tap('awaken');await step(32);assert.equal(await aura(),40);assert.equal(await board.getAttribute('data-awakening'),school);
   assert.equal(await board.getAttribute('data-p1-evolution'),'false');
   await tap('awaken');assert.equal(await aura(),40,'Evolution cannot skip its startup');
   await step(650);await tap('awaken');await step(32);
   assert.equal(await aura(),10,school+' second form costs 30 Aura');assert.equal(await board.getAttribute('data-p1-evolution'),'true');
   assert.match(await p.locator('#awakeName').textContent(),new RegExp(havocEvolutions[school].name));
   if(school==='necromancer')assert.ok(await board.evaluate(e=>JSON.parse(e.dataset.puppets||'[]').some(s=>s[0]===0&&s[1]===2)),'Stage II summons two actual puppets');
   if(artifacts)await p.screenshot({path:artifacts+'/evolution-'+school+'.png'});
   await step(250);await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
   const before=await hp();await tap('quick');for(let i=0;i<40&&(await hp())===before;i++)await step(16);
   assert.ok(await hp()<before,school+' transformed actual melee contact');
   if(school==='fire')assert.equal(before-await hp(),12,'Fire Stage II deals 7 base +5');
   if(school==='summoner'){const after=await hp();await step(280);assert.ok(after-await hp()>=6,'Stronger Stage II spirit lands');}
   await step(7600);assert.equal(await board.getAttribute('data-p1-evolution'),'false','Stage II expires');
   console.log('EVOLUTION_BROWSER_PASS',school,havocEvolutions[school].name,'real Aura, stance, contact and expiry');await p.clock.resume();
  }
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
