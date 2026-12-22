import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiEarlyInput(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const low=p.locator('[data-action=low-strike]'),high=p.locator('[data-action=quick]'),heavy=p.locator('[data-action=heavy]'),dash=p.locator('[data-action=dash]');
  const queued=b=>b.getAttribute('data-buffered-strike');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number),gap=async()=>Math.abs(await x(1)-await x(2));
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(button){
   const b=await button.boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(fn,expected,ms=360){
   for(let t=0;t<ms&&await fn()!==expected;t+=16)await step(16);
   assert.equal(await fn(),expected);
  }
  async function prep(stance,target){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<100&&(await gap())>target;i++)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=target&&(await gap())>target-2.5);
  }
  await prep('stand',21);
  await tap(high);await tap(low);assert.equal(await hp(),100);assert.equal(await queued(low),'');
  // The first valid tap owns the slot. Repeats and later alternatives do not stack.
  await tap(low);await tap(heavy);assert.equal(await queued(heavy),null);
  await until(hp,87);assert.equal(await queued(low),null);await step(360);assert.equal(await hp(),87);
  await prep('high',21);
  await tap(high);await tap(low);assert.equal(await queued(low),'');
  await until(()=>cue.textContent(),'Blocked · chip damage');await step(350);
  assert.equal(await queued(low),null);assert.equal(await hp(),97,'Block must not release the stored low');
  await prep('stand',59);
  await tap(high);await tap(low);assert.equal(await queued(low),'');await until(()=>cue.textContent(),'Out of range');
  await step(340);assert.equal(await hp(),100);assert.equal(await queued(low),null);
  await prep('stand',21);
  await tap(high);await tap(low);assert.equal(await queued(low),'');
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal(await queued(low),null);
  await until(hp,93);await step(270);assert.equal(await hp(),93);
  await prep('stand',20);
  await tap(high);await until(hp,93);await step(330);
  await tap(low);await until(hp,87);await step(330);
  await tap(high);await until(hp,80);
  const r=await p.locator('#stick').boundingBox(),d=await dash.boundingBox();assert.ok(r&&d);
  const thumb={x:r.x+r.width*.88,y:r.y+r.height*.5,id:1},button={x:d.x+d.width*.5,y:d.y+d.height*.5,id:2};
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await tap(low);assert.equal(await queued(low),'');assert.equal(await hp(),80);
  await until(()=>cue.textContent(),'Phantom Rush · low strike');
  await tap(heavy);assert.equal(await queued(heavy),'');assert.equal(await hp(),68);
  await until(()=>cue.textContent(),'Phantom Rush · knockdown',430);
  assert.equal(await hp(),42);
  console.log('Samurai early input PASS: one stored tap, clean confirms, discard on block/whiff/blur, and both Phantom Rush follow-ups.');
 }finally{await p.close();}
}
