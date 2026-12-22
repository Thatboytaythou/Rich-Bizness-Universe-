import assert from 'node:assert/strict';

export async function testSamuraiBladeClash(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const rankedBefore=await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best'));
  const blade=p.locator('[data-action=quick]'),guard=p.locator('[data-action=guard]');
  assert.match(await blade.textContent(),/High strike/,'Default Solo remains unchanged');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideClashDrill').tap();
  assert.equal(await p.locator('#bossDrill').inputValue(),'clash');
  assert.match(await blade.textContent(),/Blade Strike/);
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas'),read=p.locator('#roundRead');
  const state=()=>read.getAttribute('data-read'),hp=i=>p.locator(i===1?'#p1Life':'#p2Life').evaluate(el=>el.parentElement.getAttribute('aria-valuenow'));
  const step=p.clock.runFor.bind(p.clock);
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  async function until(fn,want,ms){
   for(let t=0;t<ms;t+=16){if(await fn()===want)return;await step(16);}
   assert.equal(await fn(),want,await cue.textContent());
  }
  const tap=async button=>{const b=await button.boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
  async function bind(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<70&&(await gap())>24;i++)await step(16);
   await p.keyboard.up('d');
   assert.ok((await gap())<=28);
   await until(()=>board.getAttribute('data-p2-pose'),'wind',1300);
   await tap(blade);await until(state,'blade-wait',150);
   assert.equal(await hp(1),'100');assert.equal(await hp(2),'100');
   assert.equal(await board.getAttribute('data-p1-pose'),'blade-bind');
  }
  await bind();
  await until(state,'blade-ready',200);
  await tap(guard);await until(()=>cue.textContent(),'Blade parry · counter now',48);
  await tap(blade);await until(()=>cue.textContent(),'Guard counter · +4 damage',180);
  assert.equal(await hp(2),'89','The follow-up strike, not the clash, dealt damage');
  assert.equal(await hp(1),'100');
  await bind();
  await tap(guard);
  await until(state,'rival-punish',80);
  await until(()=>hp(1),'90',250);
  await bind();
  await until(state,'rival-punish',550);
  await until(()=>hp(1),'90',250);
  await bind();
  const dash=p.locator('[data-action=dash]');
  await tap(dash);
  assert.equal(await state(),'blade-wait','Early dash does not bypass the timing window');
  await until(state,'blade-ready',210);
  const before=await gap();
  await tap(dash);
  assert.equal(await state(),'blade-retreat');
  await step(152);
  assert.ok((await gap())>=before+24,'Dash physically opens space instead of just changing the prompt');
  assert.equal(await hp(1),'100');assert.equal(await hp(2),'100');
  const after=await gap();
  await tap(dash);await step(125);
  assert.ok((await gap())<=after+1,'Disengage consumes the normal Dash cooldown');
  console.log('Samurai Blade Backstep PASS: gold cue, actual retreat, no damage, shared cooldown.');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),rankedBefore,'Unranked practice preserves the prior ranked record');
  console.log('Samurai Blade Clash PASS: touch clash, gold guard window, real counter, early loss, timeout and no ranked record.');
 }finally{await p.close();}
}
