import assert from 'node:assert/strict';

export async function testSamuraiFinisherWeight(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideComboDrill').tap();
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const n=key=>board.getAttribute('data-'+key).then(Number);
  const y=()=>n('p2-y'),held=()=>board.getAttribute('data-impact-held');
  const gap=async()=>Math.abs(await n('p1-x')-await n('p2-x'));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms=255){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function prep(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>22;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=23);assert.equal(await held(),'false');
  }
  async function slam(){
   await tap('low-strike');await until('Low strike hit');assert.equal(await held(),'false');
   await tap('heavy');await until('Launch · follow with High Strike');
   await tap('quick');await until('Air strike · High Kick: Skyfall / Low Kick: Crosswind');
   await tap('heavy');await until('Skyfall · 4 hits');assert.equal(await hp(),60);
  }
  await p.emulateMedia({reducedMotion:'no-preference'});
  await prep();await slam();assert.equal(await held(),'true');
  const contact=await y();assert.ok(contact>0);
  await step(18);assert.equal(await y(),contact,'Contact pause holds actual body motion');
  assert.equal(await held(),'true');assert.equal(await hp(),60,'No duplicate hit during the pause');
  await step(45);assert.equal(await held(),'false');assert.ok((await y())<contact);
  await step(180);assert.equal(await y(),0);
  await p.emulateMedia({reducedMotion:'reduce'});
  await prep();await slam();assert.equal(await held(),'false');
  await step(180);assert.equal(await y(),0);assert.equal(await hp(),60);
  console.log('Samurai finisher weight PASS: clean contact holds briefly, damage is single, motion resumes, reduced-motion damage unchanged.');
 }finally{await p.close();}
}
