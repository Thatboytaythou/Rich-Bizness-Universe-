import assert from 'node:assert/strict';

export async function testSamuraiMasterDive(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideDiveDrill').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),read=p.locator('#roundRead');
  const state=()=>read.getAttribute('data-read');
  const px=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const py=i=>board.getAttribute('data-p'+i+'-y').then(Number);
  const hp=i=>p.getByRole('meter',{name:i===1?'Rich Ninja health':'Rival health'}).getAttribute('aria-valuenow').then(Number);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(fn,expected,ms=550){
   for(let t=0;t<ms&&await fn()!==expected;t+=16)await step(16);
   assert.equal(await fn(),expected);
  }
  async function approach(){
   await p.keyboard.down('d');
   for(let i=0;i<90&&Math.abs(await px(1)-await px(2))>44;i++)await step(16);
   await p.keyboard.up('d');
  }
  async function startDrill(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await approach();
   await until(state,'master-leap',1700);
   assert.equal(await hp(1),100);
  }
  await startDrill();await until(state,'master-dive');assert.ok(await py(2)>=12);
  assert.equal(await hp(1),100,'The tell and leap do not deal damage');
  await until(()=>cue.textContent(),'Master Dive hit');assert.equal(await hp(1),86);
  await startDrill();await until(state,'master-dive');await tap('guard');
  await until(()=>cue.textContent(),'Master Dive blocked');assert.equal(await hp(1),95);
  await startDrill();
  const stick=await p.locator('#stick').boundingBox();assert.ok(stick);
  await p.touchscreen.tap(stick.x+stick.width/2,stick.y+stick.height*.12);
  await until(()=>cue.textContent(),'Master Dive missed · open landing',650);
  assert.equal(await hp(1),100);assert.equal(await state(),'punish');
  assert.ok(Math.abs(await px(1)-await px(2))<=36);
  await until(()=>py(1),0,460);await tap('quick');await step(120);
  assert.equal(await hp(2),93,'Player can land a real retaliation after the airborne evade');
  // Exercise the exact gate in the real duel: use its two-minute timeout for
  // round one without a running CPU, then restore real animation for round two.
  await p.reload();await p.locator('#mode').selectOption('ascendant');
  await p.evaluate(()=>{globalThis.savedDuelRAF=requestAnimationFrame;window.requestAnimationFrame=()=>0;});
  await p.locator('#start').tap();await step(120000);
  assert.equal(await p.locator('#start').textContent(),'Next round');
  await p.evaluate(()=>{window.requestAnimationFrame=globalThis.savedDuelRAF;});
  await p.locator('#start').tap();
  assert.equal(await p.locator('#seriesScore').textContent(),'R2/3 · 0–0');
  await approach();await until(state,'master-leap',1700);
  await until(state,"master-dive");
  console.log('Samurai Master Dive PASS: aerial tell, real hit, high guard, touch jump counter and Round 2 activation.');
 }finally{await p.close();}
}
