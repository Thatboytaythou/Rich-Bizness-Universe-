import assert from 'node:assert/strict';
export async function testSamuraiRisingReversal(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideGuardDrill').tap();
  const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),read=p.locator('#roundRead');
  const state=()=>read.getAttribute('data-read');
  const hp=i=>p.getByRole('meter',{name:i===1?'Rich Ninja health':'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const val=key=>board.getAttribute('data-'+key).then(Number);
  const gap=async()=>Math.abs(await val('p1-x')-await val('p2-x'));
  const glow=()=>p.locator('[data-action=heavy]').getAttribute('data-guard-reversal');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(fn,expected,ms=240){
   for(let t=0;t<ms&&await fn()!==expected;t+=16)await step(16);
   assert.equal(await fn(),expected);
  }
  async function prep(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');await until(state,'high',1800);
   for(let t=0;t<160&&(await gap())>26;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=33);
   await until(()=>board.getAttribute('data-p2-pose'),'wind',450);
  }
  async function perfect(){
   await prep();await step(144);await tap('guard');
   await until(()=>cue.textContent(),'Perfect guard · +12 Aura',160);
   assert.equal(await hp(1),100);assert.equal(await glow(),'');
   assert.equal(await p.locator('[data-action=heavy] span').textContent(),'Rising Reversal');
  }
  async function launch(){
   const before=await val('p1-x');await tap('heavy');assert.equal(await cue.textContent(),'Rising Reversal startup');
   await until(()=>cue.textContent(),'Rising Reversal · follow with High Strike',180);
   assert.equal(await hp(2),83);assert.ok((await val('p2-y'))>0);assert.equal(await glow(),null);
   assert.ok((await val('p1-x'))-before<=15.2);
   await tap('quick');await until(()=>cue.textContent(),'Air strike · High Kick: Skyfall / Low Kick: Crosswind');
   assert.equal(await hp(2),76);
   assert.equal(await p.locator('[data-action=heavy] span').textContent(),'Skyfall');
   assert.equal(await p.locator('[data-action=low-kick] span').textContent(),'Crosswind');
  }
  await perfect();await launch();await tap('heavy');await until(()=>cue.textContent(),'Skyfall · 3 hits');
  assert.equal(await hp(2),62);await step(160);assert.equal(await val('p2-y'),0);
  await perfect();await launch();await tap('low-kick');await until(()=>cue.textContent(),'Crosswind · 3 hits');
  assert.equal(await hp(2),67);assert.ok(await val('p2-y')>0);
  await prep();await tap('guard');await until(()=>cue.textContent(),'Blocked · chip damage',310);
  assert.equal(await glow(),null);assert.equal(await hp(1),95);
  await perfect();await step(450);assert.equal(await glow(),null);
  await tap('heavy');assert.equal(await cue.textContent(),'High kick startup');
  console.log('Samurai Rising Reversal PASS: perfect-only launch, actual damage, Skyfall and Crosswind, normal block and expiry.');
 }finally{await p.close();}
}
