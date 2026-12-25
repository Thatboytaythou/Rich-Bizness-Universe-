import assert from 'node:assert/strict';
export async function testSamuraiAuthoredGuards(ctx,origin,artifacts){
 const p=await ctx.newPage();try{
  await p.emulateMedia({reducedMotion:'no-preference'});
  // Each test uses real equipped skills, real guard dummy, actual Aura
  // cost and HP. No injected game state or damage.
  for(const [school,slot,name,stance,first] of [
   ['fire',2,'Fire Wheel','low',96],['fire',2,'Fire Wheel','high',90],
   ['water',0,'Ice Wall','low',98],['water',0,'Ice Wall','high',94],
   ['water',2,'Ice Spikes','low',97],['water',2,'Ice Spikes','high',91],
   ['fire',7,'Fire Spin','low',98],['fire',7,'Fire Spin','high',96]
  ]){
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption(stance);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas'),hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   assert.equal(await board.getAttribute('data-arena-raster'),'2','Unified high-detail stage is active');
   await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
   await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
   assert.equal(await p.locator('#techniqueName').textContent(),name);assert.equal(await hp(),100);
   for(let t=0;t<1100&&(await hp())===100;t+=16)await step(16);
   assert.equal(await hp(),first,name+' '+stance+' actual first contact');
   const contacts=JSON.parse(await board.getAttribute('data-art-contacts'));
   assert.ok(contacts.some(([kind,idx,pulse,x,y,face,hit])=>kind===school&&idx===slot&&pulse===0&&hit===(stance==='high')),name+' authoritatively resolved correct guard lane');
   if(artifacts&&stance==='high')await p.screenshot({path:artifacts+'/'+name.replaceAll(' ','-')+'.png'});
   console.log('ASTRA_GUARD_BROWSER_PASS',name,stance,'damage',100-first);
   await p.clock.resume();
  }
 }finally{await p.close();}
}
