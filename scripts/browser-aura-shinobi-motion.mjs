import assert from 'node:assert/strict';
export async function testAuraShinobiMotion(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.setViewportSize({width:320,height:568});
  await p.goto(origin+'/aura-shinobi-clash.html');
  await p.locator('#ascBegin').waitFor();
  for(const id of ['#ascBegin','#ascStick','#ascLeap','[data-action="light"]','[data-action="heavy"]','[data-action="guard"]','[data-action="dash"]','[data-action="technique"]','#resign']){
   const box=await p.locator(id).boundingBox();
   assert.ok(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=320&&box.y>=0&&box.y+box.height<=568,'Compact touch target: '+id+' '+JSON.stringify(box));
  }
  const board=p.locator('#arena'), read=p.locator('#ascRead'),player=p.locator('#player');
  const hp=()=>NumberAttr(board,'data-rival-hp'), x=()=>NumberAttr(player,'data-x');
  const saveBefore=await p.evaluate(()=>[localStorage.getItem('asc-best'),localStorage.getItem('rb-aura-shinobi-clash')]);
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  await p.locator('#ascBegin').tap();await p.clock.runFor(32);
  assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'true');
  const before=await hp();await p.locator('[data-action="light"]').tap();await p.clock.runFor(144);
  assert.equal(await hp(),before,'A distant strike must not damage');assert.equal(await read.textContent(),'Out of reach');
  await p.clock.runFor(150);
  const cd=await ctx.newCDPSession(p);
  const stick=await p.locator('#ascStick').boundingBox();assert.ok(stick);
  const at=(x)=>({x:stick.x+x*stick.width,y:stick.y+stick.height/2,id:1});
  const send=(type,touchPoints=[])=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
  const from=await x();await send('touchStart',[at(.5)]);await send('touchMove',[at(.93)]);await p.clock.runFor(260);
  assert.ok(await x()>from+5,'Touch steer moves the character');
  const heavy=await p.locator('[data-action="heavy"]').boundingBox();assert.ok(heavy);
  await send('touchStart',[at(.93),{x:heavy.x+heavy.width/2,y:heavy.y+heavy.height/2,id:2}]);
  assert.equal(await player.getAttribute('data-pose'),'wind','Second thumb attacks while first still owns the stick');
  await send('touchCancel');assert.equal(await p.locator('#ascStick').evaluate(e=>e.style.getPropertyValue('--deflect')),'','Cancel releases steering');
  await p.locator('#resign').tap();assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');
  await p.locator('#ascBegin').tap();await p.clock.runFor(32);
  await p.locator('#ascLeap').tap();await p.clock.runFor(100);
  assert.ok(await NumberAttr(player,'data-y')>2,'Leap has actual height');
  await p.locator('#resign').tap();await p.locator('#ascBegin').tap();await p.clock.runFor(32);
  await p.locator('[data-action="technique"]').tap();assert.equal(await hp(),before,'Casting is not instant damage');
  for(let i=0;i<8&&await p.locator('#ascBolt').isHidden();i++)await p.clock.runFor(48);
  assert.ok(await p.locator('#ascBolt').isVisible(),'Aura shot is visibly in flight');
  for(let i=0;i<18&&(await hp())===before;i++)await p.clock.runFor(48);
  assert.ok(await hp()<before,'The moving projectile actually hits');
  await p.locator('#resign').tap();
  assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('asc-best'),localStorage.getItem('rb-aura-shinobi-clash')]),saveBefore,'Unranked arena leaves legacy records untouched');
  await p.locator('#mode').selectOption('local');
  assert.ok(await p.locator('#ascMotion').isHidden(),'Classic local duel keeps its own controls');
  await p.locator('#start').tap();
  const legacy=await p.locator('#eHp').getAttribute('style');
  await p.locator('[data-action="light"]').tap();
  assert.notEqual(await p.locator('#eHp').getAttribute('style'),legacy,'Classic duel still accepts touch strikes');
  console.log('Aura Shinobi Moon Gate PASS: compact controls, two-thumb movement, range, leap, Aura travel, and classic mode isolation.');
 }finally{await p.close();}
}
async function NumberAttr(locator,name){return Number(await locator.getAttribute(name));}
