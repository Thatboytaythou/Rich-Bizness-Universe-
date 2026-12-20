import assert from 'node:assert/strict';
export async function testSamuraiTouchStick(ctx, origin) {
 const page=await ctx.newPage();
 try {
  await page.goto(origin+'/rich-samurais-son-ninja.html');
  await page.locator('#mode').selectOption('training');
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
  await touch('touchCancel');await page.clock.runFor(380);
  const stopped=await x();await page.clock.runFor(144);
  assert.equal(await x(),stopped,'Touch cancel releases movement');
  await touch('touchStart',[at(.52,.88)]);await page.clock.runFor(48);
  assert.equal(await pose(),'crouch','A new downward touch crouches normally after cancellation');
  await touch('touchEnd');await page.clock.runFor(40);
  assert.notEqual(await pose(),'crouch');
  await touch('touchStart',[at(.52,.12)]);await page.clock.runFor(100);
  assert.ok((await y())>0,'Upward touch jumps');
  await touch('touchEnd');
  console.log('Samurai Touch Stick Browser PASS: diagonal, two-thumb attack, canceled movement, crouch and jump.');
 } finally { await page.close(); }
}
