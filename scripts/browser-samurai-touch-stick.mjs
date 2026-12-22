import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiTouchStick(ctx, origin) {
 const page=await ctx.newPage();
 try {
  await page.goto(origin+'/rich-samurais-son-ninja.html');
  await page.locator('#mode').selectOption('training');
  // A pursuing rival can physically push P1 after the pointer is already
  // released. Isolate the input check with the supported stationary dummy.
  await page.locator('#sparring').uncheck();
  await page.clock.install();
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+220));
  await page.evaluate(()=>{document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#start').click();});
  await page.clock.runFor(48);
  const [pad,attack]=await Promise.all([page.locator('#stick').boundingBox(),page.locator('[data-action=quick]').boundingBox()]);
  assert.ok(pad&&attack);
  const cd=await ctx.newCDPSession(page);
  const touch=(type,touchPoints=[])=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
  const at=(x,y)=>({x:pad.x+pad.width*x,y:pad.y+pad.height*y,id:1});
  const hit={x:attack.x+attack.width/2,y:attack.y+attack.height/2,id:2};
  const board=page.locator('#fightCanvas');
  const x=async()=>Number(await board.getAttribute('data-p1-x'));
  const y=async()=>Number(await board.getAttribute('data-p1-y'));
  const pose=()=>board.getAttribute('data-p1-pose');
  const start=await x();
  await touch('touchStart',[at(.5,.5)]);await touch('touchMove',[at(.91,.74)]);await page.clock.runFor(330);
  assert.ok((await x())>start+10 && (await y())===0,'Horizontal diagonal moves without jumping or crouching');
  await touch('touchStart',[at(.91,.74),hit]);await page.clock.runFor(48);
  assert.equal(await pose(),'wind','Second thumb attacks while first owns the stick');
  const position2=()=>board.getAttribute('data-p2-x');
  const dummy=await position2();
  const knobReleased=()=>page.locator('#stick').evaluate(el=>!el.style.getPropertyValue('--dx')&&!el.style.getPropertyValue('--dy'));
  assert.equal(await knobReleased(),false,'Active steering deflects the knob');
  await touch('touchCancel');
  assert.equal(await knobReleased(),true,'Cancel returns the knob immediately, before advancing a frame');
  await page.clock.runFor(380);
  const stopped=await x();await page.clock.runFor(144);
  assert.equal(await position2(),dummy,'The rival stays still for the input isolation');
  assert.equal(await x(),stopped,'Touch cancel releases movement');
  await touch('touchStart',[at(.52,.88)]);await page.clock.runFor(48);
  assert.equal(await pose(),'crouch','A new downward touch crouches normally after cancellation');
  await touch('touchEnd');
  assert.equal(await knobReleased(),true,'Pointer release also centers the knob');
  await page.clock.runFor(40);
  assert.notEqual(await pose(),'crouch');
  await touch('touchStart',[at(.52,.12)]);await page.clock.runFor(100);
  assert.ok((await y())>0,'Upward touch jumps');
  await touch('touchEnd');
  const faceCue=()=>page.locator('#fightCue').textContent();
  const reset=async()=>{await restartBattle(page);await page.clock.runFor(48);};
  // Hold the left thumb through a real air strike, then reverse without releasing it.
  await reset();
  const initialAirX=await x();
  await touch('touchStart',[at(.82,.20)]);await page.clock.runFor(145);
  assert.ok((await x())>initialAirX+8&&(await y())>10,'Up-right produces a directed jump, not a ground walk');
  const beforeAirTurn=await x();
  await touch('touchStart',[at(.82,.20),hit]);await page.clock.runFor(28);
  assert.equal(await pose(),'wind','Right thumb starts an attack during a diagonal jump');
  await touch('touchMove',[at(.15,.50),hit]);await page.clock.runFor(105);
  assert.ok((await x())<beforeAirTurn-2&&(await y())>0,'Left thumb can reverse direction during the air strike');
  assert.equal(await pose(),'quick','Steering does not cancel the attack');
  await touch('touchEnd');
  await reset();
  const initialLeftX=await x();
  await touch('touchStart',[at(.18,.20)]);await page.clock.runFor(145);
  assert.ok((await x())<initialLeftX-8&&(await y())>10,'Up-left also produces a directed jump');
  await touch('touchEnd');

  // An up gesture in the final recovery frames should not disappear.
  await reset();await page.locator('[data-action=quick]').tap();
  await page.clock.runFor(220);
  await touch('touchStart',[at(.50,.12)]);
  await page.clock.runFor(24);
  assert.equal(await y(),0,'Buffered jump does not cut short attack recovery');
  await page.clock.runFor(120);
  assert.ok((await y())>0,'Held up gesture triggers as soon as recovery ends');
  await touch('touchEnd');
  await reset();await page.locator('[data-action=quick]').tap();await page.clock.runFor(220);
  await touch('touchStart',[at(.50,.12)]);await touch('touchCancel');await page.clock.runFor(144);
  assert.equal(await y(),0,'Cancelling an input clears a pending jump');

  for(const [action,expected] of [
   ['quick','High strike startup'],['heavy','High kick startup'],['low-strike','Low strike startup'],
   ['low-kick','Sweep kick startup'],['guard','High guard'],['special','Land more hits to charge Aura'],['flight','Air step']
  ]){
   await reset();
   await page.locator('[data-action='+action+']').tap();
   assert.equal(await faceCue(),expected,action+' must dispatch its own touch action');
  }
  await reset();
  const beforeDash=await x();
  await page.locator('[data-action=dash]').tap();
  await page.clock.runFor(80);
  assert.ok((await x())>beforeDash+8,'Dash button moves the fighter instead of only animating');
  console.log('Samurai Touch Stick Browser PASS: two-thumb input, cancel, release, crouch, jump, four attacks, guard, Aura, flight, dash and reset.');
 } finally { await page.close(); }
}
