import assert from 'node:assert/strict';

export async function testRunnerCompactControls(ctx, origin) {
 const p=await ctx.newPage();
 try {
  await p.setViewportSize({width:320,height:568});
  await p.goto(origin+'/money-road-runner.html');
  const canvas=p.locator('#game');
  const start=p.locator('#start'),pause=p.locator('#pause'),end=p.locator('#end');
  const gameplay=()=>p.locator('#app').getAttribute('data-gameplay-active');
  const posture=()=>canvas.getAttribute('data-posture');
  const lane=()=>canvas.getAttribute('data-lane');
  const button=(name)=>p.locator('[data-a='+name+']');
  const fit=()=>p.locator('.mrr-mobile button,.mrr-transport button').evaluateAll(nodes=>nodes.map(el=>{
   const b=el.getBoundingClientRect();return [el.id||el.dataset.a,b.x>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight&&b.height>=44,b.bottom];
  }));
  async function assertFit(state){
   const result=await fit();
   assert.equal(result.length,7);
   assert.ok(result.every(([,fits])=>fits),state+' '+JSON.stringify(result));
  }
  await start.waitFor();
  await p.clock.install();
  await p.clock.pauseAt(await p.evaluate(()=>Date.now()+260));
  await assertFit('Ready');
  assert.ok(await pause.isDisabled()&&await end.isDisabled());
  const tap=async(locator)=>{
   const box=await locator.boundingBox();assert.ok(box);
   assert.ok(box.y>=0&&box.y+box.height<=568,'Tap target must stay within the phone viewport');
   await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  };
  await tap(start);await p.clock.runFor(32);
  assert.equal(await gameplay(),'true');
  await assertFit('Running');
  await tap(button('left'));assert.equal(await lane(),'0');
  await tap(button('right'));assert.equal(await lane(),'1');
  await tap(button('jump'));assert.equal(await posture(),'jump');
  for(let i=0;i<28&&await posture()!=='run';i++)await p.clock.runFor(16);
  assert.equal(await posture(),'run');
  await tap(button('slide'));assert.equal(await posture(),'slide');
  await tap(pause);assert.equal(await gameplay(),'false');
  const before=await lane();await tap(button('right'));assert.equal(await lane(),before);
  await tap(pause);assert.equal(await gameplay(),'true');
  await tap(end);assert.equal(await gameplay(),'false');
  assert.equal(await start.textContent(),'Run again');
  await p.clock.runFor(48);
  await assertFit('Run complete');
  await tap(start);assert.equal(await gameplay(),'true');
  assert.equal(await lane(),'1');
  assert.equal(await posture(),'run');
  console.log('Runner Compact Triggers PASS: seven visible controls, real touch movement, jump, slide, pause, resume, end and replay.');
 }finally{await p.close();}
}
