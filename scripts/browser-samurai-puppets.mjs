import assert from 'node:assert/strict';
export async function testSamuraiPuppets(ctx,origin,artifacts){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  for(const [school,slot,count] of [['fire',9,0],['necromancer',1,2],['necromancer',9,4]]){
   await p.emulateMedia({reducedMotion:'no-preference'});
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
   const squads=()=>board.evaluate(e=>JSON.parse(e.dataset.puppets||'[]'));
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   // From actual controls, close to the same starting distance as other skill tests.
   await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=(count?36:75))break;await step(16);}await p.keyboard.up('d');
   await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
   if(!count){
    let saved=false;for(let i=0;i<26;i++){await step(16);if(!saved&&i===9&&artifacts){await p.screenshot({path:artifacts+'/Dragon.png'});saved=true;}}
    await step(850);assert.ok(await hp()<100,'Inferno Chain dragon attack caused actual damage');console.log('DRAGON_BROWSER_PASS',100-await hp());
   }else{
    await step(48);const state=(await squads())[0];assert.equal(state[1],count);assert.ok(state[2]>(count===2?46:295),'Correct duration');
    await step(1100);const afterInitial=await hp();assert.ok(afterInitial<100);
    if(artifacts){await step(500);await p.screenshot({path:artifacts+'/Puppets-'+count+'.png'});}
    await step(1500);const later=await hp();assert.ok(later<afterInitial,'Puppets attack after original cast has resolved');
    // Walk out of leash so that the final seconds cannot end the round via a KO.
    await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('a');await step(1500);await p.keyboard.up('a');
    if(count===2){await step(1600);assert.deepEqual(await squads(),[],'Tier one expires after five seconds');}
    else{await step(1900);assert.equal((await squads())[0][1],4,'Four puppets remain after five seconds');await step(28000);assert.deepEqual(await squads(),[],'Tier two expires after thirty seconds');}
    console.log('PUPPET_BROWSER_PASS',count,'damage after cast',afterInitial-later,'expiry verified');
   }
   await p.clock.resume();
  }
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
