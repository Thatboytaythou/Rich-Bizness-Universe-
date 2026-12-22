import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiPlayerRush(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas'),dash=p.locator('[data-action=dash]');
  const meter=p.locator('#playerRushMeter'),dashReady=()=>dash.getAttribute('data-player-rush');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms=275){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function stance(type){
   await selectBattleSetting(p,'#accuracyPose',type);
   await p.evaluate(()=>{document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});});
   await step(32);
  }
  async function prep(){
   await stance('stand');await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<95&&(await gap())>20;i++)await step(16);
   await p.keyboard.up('d');assert.ok(await gap()<=21);
  }
  async function charge(){
   await tap('quick');await until('High strike hit');assert.equal(await meter.textContent(),'RUSH 1/3');
   await step(340);await tap('low-strike');await until('2-hit combo');assert.equal(await meter.textContent(),'RUSH 2/3');
   await step(340);await tap('quick');await until('3-hit combo');assert.equal(await meter.textContent(),'RUSH READY');
   assert.equal(await dashReady(),'');assert.equal(await hp(),80);
  }
  async function directionDash(dir=1){
   const a=await p.locator('#stick').boundingBox(),b=await dash.boundingBox();assert.ok(a&&b);
   const thumb={x:a.x+a.width*(dir>0?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await prep();await stance('high');await tap('quick');await until('Blocked · chip damage');assert.equal(await meter.textContent(),'RUSH 0/3');
  await prep();await charge();await directionDash();await until('Phantom Rush hit · Low Strike');
  assert.equal(await p.locator('[data-action=low-strike] span').textContent(),'Phantom Low');
  assert.equal(await hp(),68);assert.equal(await meter.textContent(),'RUSH 0/3');
  await tap('low-strike');await until('Phantom low hit · High Kick');assert.equal(await hp(),59);
  assert.equal(await p.locator('[data-action=heavy] span').textContent(),'Phantom Kick');
  await tap('heavy');await until('Phantom Rush · knockdown');assert.equal(await hp(),42);
  assert.equal(await p.locator('[data-action=heavy] span').textContent(),'High kick');
  assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');assert.equal(await meter.textContent(),'RUSH 0/3','The rush never self-charges');
  await prep();await charge();await stance('high');await directionDash();await until('Blocked · chip damage');
  assert.equal(await meter.textContent(),'RUSH 0/3');assert.equal(await p.locator('[data-action=low-strike]').getAttribute('data-fusion-link'),null);
  await prep();await charge();await directionDash();await until('Phantom Rush hit · Low Strike');await step(450);
  await tap('low-strike');assert.equal(await cue.textContent(),'Low strike startup','A late follow-up is the ordinary move');
  await prep();await charge();await step(360);await directionDash(-1);await step(140);
  assert.equal(await meter.textContent(),'RUSH CHARGED','Retreat keeps the charge but its cooldown prevents activation');
  assert.equal(await dashReady(),null);await step(550);assert.equal(await meter.textContent(),'RUSH READY');
  assert.equal(await hp(),80);
  console.log('Samurai Phantom Rush PASS: three clean hits charge, two-thumb entry, two manual follow-ups and 38 damage, block, delay and retreat.');
 }finally{await p.close();}
}
