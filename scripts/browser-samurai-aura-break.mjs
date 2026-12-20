import assert from 'node:assert/strict';
export async function testSamuraiAuraBreak(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#difficulty').selectOption('4');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const r=p.locator('#roundRead'),cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const status=()=>r.getAttribute('data-read'),pose=()=>board.getAttribute('data-p2-pose'),health=async()=>Number(await p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow'));
  const auraPct=async()=>parseFloat(await p.locator('#aura1').evaluate(e=>e.style.width));
  const advance=p.clock.runFor.bind(p.clock);
  const wait=async(pred,ms,label)=>{
   for(let t=0;t<ms;t+=16){if(await pred())return;await advance(16);}
   assert.ok(await pred(),label+': '+await cue.textContent()+' / '+await r.textContent());
  };
  const textHas=(l,s)=>async()=>(await l.textContent())?.includes(s);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function start(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await advance(48);
  }
  async function waitSweep(){
   await wait(textHas(r,'Feint! Sweep incoming'),3200,'Rival opens with a feint');
   await wait(async()=>await pose()==='wind',330,'Real sweep starts');
  }
  async function launch(){
   await wait(textHas(r,'Combo starter'),4200,'Rival telegraphs the combo starter');
   const before=await health();
   await wait(textHas(cue,'Rival launched you'),1300,'Rival links its low hit into a launch');
   assert.equal(before-await health(),19,'Low strike plus launch do real damage');
   assert.ok(Number(await board.getAttribute('data-p1-y'))>0,'Launcher actually lifts the player');
  }
  await start();await launch();
  const beforeFollow=await health();
  await tap('guard');
  assert.match(await cue.textContent(),/needs 24 Aura/);
  await wait(textHas(cue,'Rival air combo hit'),500,'Rival uses an airborne follow-up');
  assert.equal(beforeFollow-await health(),7,'Third hit is a real air strike, not a visual-only pose');
  await start();await waitSweep();
  await advance(112);await p.keyboard.down('s');await advance(16);await tap('guard');await p.keyboard.up('s');
  await wait(textHas(cue,'Perfect guard'),215,'Timed low guard earns first 12 Aura');
  await wait(textHas(r,'Quick high'),2300,'Rival telegraphs standing strike');
  await wait(async()=>await pose()==='wind',370,'Quick strike enters windup');
  await advance(16);await tap('guard');
  await wait(textHas(cue,'Perfect guard'),160,'Timed high guard earns second 12 Aura');
  assert.equal(await auraPct(),24);
  await launch();
  const beforeEscape=await health();await tap('guard');
  assert.match(await cue.textContent(),/Aura Break · 24 Aura spent/);
  assert.equal(await auraPct(),0);
  assert.equal(await status(),'counter');
  await advance(330);
  assert.equal(await health(),beforeEscape,'Aura Break cancels the pending third hit');
  assert.equal(Number(await board.getAttribute('data-p1-y')),0,'Escaping lands the player back on the floor');
  console.log('Samurai Aura Break Browser PASS: real three-hit rival combo, earned Aura, touch escape and canceled follow-up.');
 }finally{await p.close();}
}
