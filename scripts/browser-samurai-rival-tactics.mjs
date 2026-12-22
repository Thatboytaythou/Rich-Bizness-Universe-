import assert from 'node:assert/strict';
export async function testSamuraiRivalTactics(ctx,origin) {
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const sel=p.locator('#difficulty'),mode=p.locator('#mode'),board=p.locator('#fightCanvas'),read=p.locator('#roundRead');
  const cue=p.locator('#fightCue'),state=()=>read.getAttribute('data-read'),pose=()=>board.getAttribute('data-p2-pose');
  const hp=()=>p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  await mode.selectOption('training');
  assert.ok(await sel.locator('option[value="4"]').isDisabled(),'Master AI cannot leak into training');
  await mode.selectOption('solo');await sel.selectOption('4');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock);
  async function until(readValue,expected,ms) {
   for(let t=0;t<ms;t+=16){if(await readValue()===expected)return;await step(16);}
   assert.equal(await readValue(),expected,'timing: '+(await cue.textContent())+' '+(await read.textContent()));
  }
  const tap=async(key)=>{
   const b=await p.locator('[data-action='+key+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  };
  async function begin(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);
  }
  await begin();
  await until(state,'rival-feint',3200);
  assert.equal(await hp(),'100','A feint cannot damage before turning into an actual strike');
  await until(state,'low',320);
  assert.match(await read.textContent(),/Feint! Sweep/);
  await until(pose,'wind',320);
  await step(112);
  const stick=await p.locator('#stick').boundingBox();assert.ok(stick);
  const cd=await ctx.newCDPSession(p);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width*.5,y:stick.y+stick.height*.12}]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until(state,'punish',290);
  assert.equal(await hp(),'100','A properly timed touch jump evades the actual sweep');
  assert.match(await read.textContent(),/counter/);
  await begin();
  await p.keyboard.down('d');
  for(let t=0;t<800&&(await gap())>49;t+=16)await step(16);
  await p.keyboard.up('d');
  assert.ok((await gap())>46 && (await gap())<=49,'Start beyond grounded reach even as the rival closes during startup');
  await tap('quick');await until(()=>cue.textContent(),'Out of range',144);
  await until(state,'rival-punish',330);
  assert.match(await read.textContent(),/Missed swing/);
  assert.equal(await hp(),'100','A punish is telegraphed before dealing damage');
  await until(pose,'wind',350);
  for(let i=0;i<22&&(await hp())==='100';i++)await step(16);
  assert.ok(Number(await hp())<100,'A real punish lands if the player does not react');
  await p.reload();
  await sel.selectOption('3');
  async function baitSweep(){
   await begin();
   await p.keyboard.down('d');
   for(let t=0;t<800&&(await gap())>48;t+=16)await step(16);
   await p.keyboard.up('d');
   assert.ok((await gap())>=45&&(await gap())<=48);
   await tap('quick');
   await until(()=>read.textContent(),'Rival steps in · sweep coming',190);
   const edge=await gap();
   assert.equal(await hp(),'100','Closing step cannot deal damage');
   await step(120);
   assert.ok((await gap())<edge-5,'Rival actually closes the gap rather than attacking at phantom range');
   assert.equal(await hp(),'100');
   await until(pose,'wind',280);
  }
  await baitSweep();
  await until(hp,'90',285);
  await baitSweep();
  async function jumpSweep(){
   const sweepStick=await p.locator('#stick').boundingBox();assert.ok(sweepStick);
   await step(48);
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sweepStick.x+sweepStick.width*.5,y:sweepStick.y+sweepStick.height*.12}]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await until(state,'punish',270);
  }
  await jumpSweep();
  await until(state,'punish',270);
  assert.equal(await hp(),'100','Jumping the step-in sweep prevents all damage');
  assert.match(await read.textContent(),/Rival open/);
  await until(()=>board.getAttribute('data-p1-y'),'0',610);
  assert.equal(await state(),'punish','The rival stays vulnerable long enough to land and retaliate');
  await tap('quick');
  await until(()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow'),'93',160);
  const strike=p.locator('[data-action=quick] span');
  const rivalHp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const kickLabel=kind=>p.locator('[data-action='+kind+'] span').textContent();
  async function vault(){
   await baitSweep();await jumpSweep();
   assert.equal(await strike.textContent(),'Vault Strike','Jumping the real sweep changes the High Strike button');
   const originalGap=await gap();
   await tap('quick');await until(()=>cue.textContent(),'Vault Strike · diving',80);
   assert.equal(await rivalHp(),'100','Vault Strike does no startup damage');
   await step(32);
   assert.equal(await rivalHp(),'100','Vault Strike does not hit before landing');
   assert.ok((await gap())<originalGap-2,'Vault Strike actually moves toward the rival');
   await until(()=>cue.textContent(),'Vault Strike · counter landed',340);
   assert.equal(await rivalHp(),'84','One confirmed landing deals the stronger counter damage');
   assert.equal(await board.getAttribute('data-p1-y'),'0');
   assert.notEqual(await strike.textContent(),'Vault Strike','The same sweep cannot grant a second dive');
   await step(64);
   assert.equal(await rivalHp(),'84','Landing only hits once');
  }
  await vault();
  assert.equal(await kickLabel('low-kick'),'Rift Sweep');
  assert.equal(await kickLabel('heavy'),'Rift Lift');
  const afterVaultGap=await gap();
  await tap('low-kick');await until(()=>cue.textContent(),'Rift Sweep · closing in',96);
  assert.equal(await rivalHp(),'84','The chase cannot damage at startup');
  await step(48);
  assert.ok(await gap()<afterVaultGap-5,'Rift Sweep physically closes the gap');
  await until(()=>cue.textContent(),'Rift Sweep · knockdown',175);
  assert.equal(await rivalHp(),'70');
  assert.equal(await pose(),'knockdown');
  assert.notEqual(await kickLabel('heavy'),'Rift Lift','The low route spends the shared opening');
  await vault();
  await tap('heavy');await until(()=>cue.textContent(),'Rift Lift · follow with High Strike',230);
  assert.equal(await rivalHp(),'72');
  assert.ok(Number(await board.getAttribute('data-p2-y'))>=5,'The high route launches the rival instead of knocking them down');
  await tap('quick');await until(rivalHp,'65',210);
  await vault();await step(365);
  assert.notEqual(await kickLabel('low-kick'),'Rift Sweep','The combo has a brief timing window');
  assert.notEqual(await kickLabel('heavy'),'Rift Lift');
  console.log('Samurai Boss Solo PASS: real step-in sweep, clean damage, touch jump, and immediate player counter.');
  console.log('Samurai Rival Tactics Browser PASS: feint into swept lane, touch dodge and real whiff punish.');
 }finally{await p.close();}
}
