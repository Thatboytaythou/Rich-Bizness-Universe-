import assert from 'node:assert/strict';

export async function testSamuraiBosses(ctx,origin){
 const p=await ctx.newPage();
 try{
  const read=p.locator('#roundRead');
  const player=p.getByRole('meter',{name:'Rich Ninja health'});
  const board=p.locator('#fightCanvas');
  const hp=async()=>Number(await player.getAttribute('aria-valuenow'));
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p2-x'))-Number(await board.getAttribute('data-p1-x')));
  async function stepUntil(expect,max=1280){
   for(let t=0;t<max;t+=32){if(await read.getAttribute('data-read')===expect)return;await p.clock.runFor(32);}
   assert.equal(await read.getAttribute('data-read'),expect,await read.textContent());
  }
  async function start(which,tell){
   await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#mode').selectOption('training');
   await p.locator('#bossDrill').selectOption(which);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+240));
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#start').click();});
   await p.keyboard.down('d');
   await stepUntil(tell);
  }
  await start('iron','boss-sweep');
  assert.match(await read.textContent(),/jump/);
  await p.clock.runFor(220);
  const stick=await p.locator('#stick').boundingBox();assert.ok(stick);
  const cd=await ctx.newCDPSession(p);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width*.53,y:stick.y+stick.height*.12}]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  // Hold forward through the hop so a close poke can reach after the quake.
  for(let t=0;t<512&&await gap()>22;t+=16)await p.clock.runFor(16);
  await p.keyboard.up('d');
  await stepUntil('punish',768);
  assert.equal(await hp(),100,'Jump clears the boss floor attack');
  await p.clock.runFor(220);
  const strike=await p.locator('[data-action=quick]').boundingBox();assert.ok(strike);
  await p.touchscreen.tap(strike.x+strike.width/2,strike.y+strike.height/2);
  await p.clock.runFor(135);
  assert.equal(await p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow'),'87','A successful counter earns the damage bonus once');
  assert.match(await p.locator('#fightCue').textContent(),/Boss counter/);

  await start('storm','boss-cleave');
  await p.keyboard.up('d');
  await p.keyboard.down('s');await stepUntil('punish',768);await p.keyboard.up('s');
  assert.equal(await hp(),100,'Crouch evades Storm’s high attack');

  await start('eclipse','boss-mark');
  await p.keyboard.up('d');
  assert.ok(await p.locator('#bossMark').isVisible(),'The seal draws the landing area before impact');
  await p.clock.runFor(715);
  assert.equal(await hp(),74,'Standing on the mark costs health');
  assert.ok(await p.locator('#bossMark').isHidden());

  await start('eclipse','boss-mark');
  await p.keyboard.up('d');await p.keyboard.down('a');
  await stepUntil('punish',830);await p.keyboard.up('a');
  assert.equal(await hp(),100,'The fixed mark can be sidestepped');
  console.log('Samurai Chaos Bosses PASS: touch jump, counter damage, crouch, marked hit and sidestep.');
 }finally{await p.close();}
}
