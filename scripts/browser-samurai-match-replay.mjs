import assert from 'node:assert/strict';
export async function testSamuraiMatchReplay(browser,origin){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const p=await ctx.newPage();
 try{
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});
  const step=p.clock.runFor.bind(p.clock);
  const state=()=>p.evaluate(()=>{const d=document.querySelector('#fightCanvas').dataset;return {a:+d.p1X,b:+d.p2X,hp:[1,2].map(i=>+document.querySelector('#p'+i+'Life').parentElement.getAttribute('aria-valuenow')+100*+document.querySelector('#p'+i+'Reserve').dataset.stocks)};});
  await step(200);
  for(let i=0;i<260&&await p.locator('#havocBattleMenu').isHidden();i++){
   const v=await state();const key=v.b>v.a?'d':'a';
   if(Math.abs(v.a-v.b)>23){await p.keyboard.down(key);await step(180);await p.keyboard.up(key);}
   await p.locator('[data-action='+(['quick','heavy','low-kick','special','low-strike'][i%5])+']').evaluate(el=>el.click());
   await step(420);
  }
  assert.equal(await p.locator('#havocBattleMenu').isHidden(),false,'Actual combat reaches end of round');
  await p.clock.resume();
  await p.locator('#replayRoundOpen').click();
  const entry=p.locator('[data-replay-id]').first();await entry.waitFor({timeout:10000});assert.match(await entry.textContent(),/Havoc round/);
  await entry.click();
  const canvas=p.locator('#havocReplay canvas'),seek=p.locator('[data-replay-seek]');
  const initial=await canvas.evaluate(c=>c.toDataURL()),initialHealth=await p.locator('[data-replay-hp]').textContent();
  assert.match(initialHealth,/300 \/ 300/);
  await seek.evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});
  const final=await canvas.evaluate(c=>c.toDataURL());
  assert.notEqual(initial,final,'Recorded final arena is visually different');assert.notEqual(initialHealth,await p.locator('[data-replay-hp]').textContent(),'Actual health change recorded');
  assert.ok(Number(await seek.getAttribute('max'))>1000);
  if(process.env.RB_HAVOC_REPLAY_ART)await p.screenshot({path:process.env.RB_HAVOC_REPLAY_ART});
  await seek.evaluate(e=>{e.value='0';e.dispatchEvent(new Event('input',{bubbles:true}));});
  await p.locator('[data-replay-play]').click();await p.waitForFunction(()=>Number(document.querySelector('[data-replay-seek]')?.value)>0,null,{timeout:3000});assert.ok(Number(await seek.inputValue())>0);await p.locator('[data-replay-play]').click();
  await p.locator('[data-replay-close]').click();await p.reload();await p.locator('#replayOpen').click();await entry.waitFor({timeout:10000});
  await entry.click();await p.locator('[data-replay-delete]').click();await p.waitForFunction(()=>document.querySelector('[data-replay-status]').textContent.includes('No finished'));
  console.log('HAVOC_MATCH_REPLAY_PASS real combat, recorded visual changes and health, seek/play/pause, persists after reload, delete');
 }finally{await ctx.close();}
}
