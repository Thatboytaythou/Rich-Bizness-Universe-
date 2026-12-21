import assert from 'node:assert/strict';
export async function testSamuraiRoundTwoCounter(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').selectOption('ascendant');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock);
  const cue=p.locator('#fightCue'),state=()=>p.locator('#roundRead').getAttribute('data-read'),board=p.locator('#fightCanvas');
  const num=(key)=>board.getAttribute('data-'+key).then(Number), hp=i=>p.getByRole('meter',{name:i===1?'Rich Ninja health':'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const start=p.locator('#start'), glow=()=>p.locator('[data-action=heavy]').getAttribute('data-guard-reversal');
  async function tap(a){const r=await p.locator('[data-action='+a+']').boundingBox();await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);}
  async function until(pred,ms,quantum=16){
   for(let t=0;t<ms;t+=quantum){if(await pred())return;await step(quantum);}
   assert.ok(await pred(),[await cue.textContent(),await state(),await hp(1),await hp(2)].join(' | '));
  }
  const label=s=>async()=>await cue.textContent()===s;
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#start').click();});
  await until(async()=>await start.textContent()==='Next round',38000,256);
  console.log('Round 1 ended without changing the animation loop:',await cue.textContent(),await p.locator('#seriesScore').textContent());
  await start.tap();assert.match(await p.locator('#seriesScore').textContent(),/^R2/);
  await until(async()=>await state()==='master-dive',4000);
  const h0=await hp(1);await tap('guard');await until(label('Master Dive blocked'),500);
  assert.equal(h0-await hp(1),5);assert.equal(await glow(),null);console.log('Round 2: immediate Guard chips (5) and does not grant the launcher.');
  await until(async()=>await state()==='master-dive',9500,16);
  const h1=await hp(1),h2=await hp(2);
  await until(async()=>await state()==='master-impact',200,8);
  assert.ok((await num('p2-y'))>0);assert.equal(await hp(1),h1,'Impact tell precedes contact');
  await tap('guard');await until(label('Perfect guard · +12 Aura'),450);
  assert.equal(await hp(1),h1);assert.equal(await glow(),'');
  await tap('heavy');await until(label('Rising Reversal · follow with High Strike'),450);
  assert.equal(h2-await hp(2),17);
  await tap('quick');await until(label('Air strike · High Kick: Skyfall / Low Kick: Crosswind'),450);
  await tap('heavy');await until(label('Skyfall · 3 hits'),450);
  assert.equal(h2-await hp(2),38);
  console.log('Samurai Round 2 counter PASS: early Guard vs. impact-timed Guard and a real 38-damage Skyfall after a normally completed first round.');
 }finally{await p.close();}
}
