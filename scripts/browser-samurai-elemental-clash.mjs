import assert from 'node:assert/strict';
export async function testElementalClashes(ctx,origin){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
 for(const [kind,slot,stance,label] of [['fire',6,'ice-wall','Steam clash'],['light',5,'surge','Static Bloom'],['fire',6,'gale','Wildfire Spiral'],['light',5,'ground','Ground Fault'],['light',7,'eclipse','Total Eclipse']]){
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption(kind);await p.locator('#accuracyPose').selectOption(stance);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<73)break;await step(16);}await p.keyboard.up('d');
   await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();let found=false;
   for(let i=0;i<140;i++){await step(8);if((await p.locator('#fightCue').textContent()).includes(label)){found=true;break;}}
   const hp=Number(await p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow'));
   assert.ok(found,label+' not found, cue: '+await p.locator('#fightCue').textContent());assert.equal(hp,100,label+' no damage before the clash');
   console.log('CLASH_BROWSER_PASS',label,hp);await p.clock.resume();
 }
 assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
