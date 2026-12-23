import assert from 'node:assert/strict';
export async function testSamuraiChainExpansion(ctx,origin){
 for(const width of [320,390]){
  const p=await ctx.newPage();
  try{
   await p.setViewportSize({width,height:width===320?568:844});await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas'),cue=p.locator('#fightCue');
   const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   const tap=async k=>{const b=await p.locator('[data-action='+k+']').boundingBox();assert.ok(b&&b.width>=44&&b.height>=44);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
   const pose=()=>board.getAttribute('data-p1-pose');
   const until=async(fn,expect,ms=480)=>{for(let t=0;t<ms&&await fn()!==expect;t+=16)await step(16);assert.equal(await fn(),expect,await cue.textContent());};
   const label=k=>p.locator('[data-action='+k+'] span').textContent();
   const prep=async(gap=21)=>{
    await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();document.querySelector('#reset').click();});
    await step(48);await p.keyboard.down('d');for(let i=0;i<100;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=gap)break;await step(16);}await p.keyboard.up('d');
   };
   const opener=async()=>{await tap('low-strike');await until(hp,94);assert.equal(await label('quick'),'Rift Elbow');};
   await prep();await opener();await tap('quick');await until(pose,'rift-elbow');assert.equal(await hp(),85);assert.equal(await label('heavy'),'Launch');assert.equal(await label('low-kick'),'Rift Sweep');
   await tap('low-kick');await until(pose,'moon-breaker');assert.equal(await hp(),71);assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
   await prep();await opener();await tap('quick');await until(pose,'rift-elbow');await tap('heavy');await until(pose,'launcher');
   assert.ok(Number(await board.getAttribute('data-p2-y'))>0);await tap('quick');await until(pose,'air-follow');assert.equal(await label('quick'),'Rift Volley');assert.equal(await hp(),65);
   await tap('quick');await until(pose,'air-volley');assert.equal(await hp(),57);assert.notEqual(await label('quick'),'Rift Volley','One extension per launch');
   await tap('heavy');await until(pose,'skyfall');assert.equal(await hp(),43);assert.equal(await p.locator('#combo').textContent(),'6');await step(300);assert.equal(Number(await board.getAttribute('data-p2-y')),0);
   await prep();await opener();await tap('quick');await until(pose,'rift-elbow');await tap('heavy');await until(pose,'launcher');await tap('quick');await until(pose,'air-follow');await tap('quick');await until(pose,'air-volley');
   await tap('low-kick');await until(pose,'crosswind');assert.equal(await hp(),48);assert.equal(await p.locator('#combo').textContent(),'6');
   // No raw move or whiff opens the new follow-ups; delayed input expires.
   await prep(70);await tap('low-strike');await tap('quick');await step(440);assert.equal(await hp(),100);assert.notEqual(await label('quick'),'Rift Elbow');
   await prep();await opener();await step(450);assert.notEqual(await label('quick'),'Rift Elbow');await tap('quick');await step(150);assert.notEqual(await pose(),'rift-elbow');
   console.log('SAMURAI_CHAIN_EXPANSION_PASS',width,'Rift Elbow → sweep or launch, Rift Volley into both finishers, 6 real hits, expiry and whiff');
  }finally{await p.close();}
 }
}
