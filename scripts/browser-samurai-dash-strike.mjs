import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiDashStrike(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const high=p.locator('[data-action=quick]'),dash=p.locator('[data-action=dash]'),cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const ready=()=>high.getAttribute('data-dash-strike');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  async function prep(stance){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>53;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())>45&&(await gap())<=54);
  }
  async function touchDash(dx){
   const a=await p.locator('#stick').boundingBox(),b=await dash.boundingBox();
   assert.ok(a&&b);
   const thumb={x:a.x+a.width*dx,y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function until(label,ms){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  await prep('stand');const beforeDash=await x(1);
  await touchDash(.88);assert.equal(await ready(),'');
  await step(32);await high.tap();await until('Dash Strike startup',48);
  assert.equal(await ready(),null);
  await until('Dash Strike hit',160);
  assert.equal(await hp(),'90');
  assert.ok((await x(1))-beforeDash>=30&&(await x(1))-beforeDash<=37,'The existing dash closes distance without extra teleport');
  await prep('high');await touchDash(.88);await step(32);await high.tap();
  await until('Blocked · chip damage',175);assert.equal(await hp(),'96');
  await prep('duck');await touchDash(.88);await step(32);await high.tap();
  await until('Ducked the high attack',175);assert.equal(await hp(),'100');
  await prep('stand');await touchDash(.12);assert.equal(await ready(),null,'A retreat never gives a forward attack');
  await step(36);await high.tap();await step(100);assert.equal(await hp(),'100');
  await prep('stand');await touchDash(.88);await step(144);
  assert.equal(await ready(),null,'The dash strike window closes');
  await high.tap();assert.equal(await cue.textContent(),'High strike startup','A late input is an ordinary strike');
  console.log('Samurai Dash Strike PASS: two-thumb entry, real reach, normal dash distance, high guard, crouch, retreat and expiry.');
 }finally{await p.close();}
}
