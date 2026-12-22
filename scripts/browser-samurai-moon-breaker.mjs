import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiMoonBreaker(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const rankedBefore=await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best'));
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),kick=p.locator('[data-action=low-kick]');
  const attr=key=>board.getAttribute('data-'+key);
  const gap=async()=>Math.abs(Number(await attr('p1-x'))-Number(await attr('p2-x')));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const ready=()=>kick.getAttribute('data-moon-breaker');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function prep(stance){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<95&&(await gap())>22;i++)await step(16);
   await p.keyboard.up('d');assert.ok(await gap()<=23);
  }
  async function confirm(){
   await tap('quick');await until('High strike hit',170);assert.equal(await hp(),'93');
   await tap('low-strike');await until('Low confirmed · Low Kick: Moon Breaker / High Kick: launch',240);
   assert.equal(await hp(),'87');assert.equal(await ready(),'');
  }
  await prep('stand');await confirm();
  const before=await gap();await tap('low-kick');await until('Moon Breaker · knockdown',220);
  assert.equal(await hp(),'72');assert.equal(await attr('p2-pose'),'knockdown');
  assert.equal(Number(await attr('p2-y')),0);assert.ok(await gap()>=before+19);assert.equal(await ready(),null);
  assert.equal(await p.locator('#combo').textContent(),'3');
  await step(280);assert.equal(await attr('p2-pose'),'knockdown');
  await step(200);assert.notEqual(await attr('p2-pose'),'knockdown');
  await prep('stand');await confirm();await tap('heavy');await until('Launch · follow with High Strike',250);
  assert.ok(Number(await attr('p2-y'))>0);
  await prep('stand');await confirm();await step(380);assert.equal(await ready(),null);
  await tap('low-kick');assert.equal(await cue.textContent(),'Sweep kick startup');
  await prep('high');await tap('quick');await until('Blocked · chip damage',180);await step(245);
  await tap('low-strike');await until('Low strike hit',185);assert.equal(await ready(),null);
  await tap('low-kick');await step(48);assert.equal(await cue.textContent(),'Sweep kick startup');
  await prep('stand');await tap('low-kick');assert.equal(await cue.textContent(),'Sweep kick startup');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),rankedBefore,'Unranked practice preserves the prior ranked record');
  console.log('Samurai Moon Breaker PASS: real damage, grounded knockdown and recovery, launch branch, block, expiry and raw sweep.');
 }finally{await p.close();}
}
