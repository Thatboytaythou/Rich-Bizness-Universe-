import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';

export async function testSamuraiCrosswindChase(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas'),dash=p.locator('[data-action=dash]'),high=p.locator('[data-action=quick]');
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const ready=()=>dash.getAttribute('data-crosswind-chase');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms=250){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function prep(){
   await selectBattleSetting(p,'#accuracyPose','stand');
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>22;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=23);assert.equal(await ready(),null);
   await tap('low-strike');await until('Low strike hit');
   await tap('heavy');await until('Launch · follow with High Strike');
   await tap('quick');await until('Air strike · High Kick: Skyfall / Low Kick: Crosswind');
   await tap('low-kick');await until('Crosswind · 4 hits');assert.equal(await hp(),65);assert.equal(await ready(),'');
  }
  async function dashWithThumb(dir){
   const a=await p.locator('#stick').boundingBox(),b=await dash.boundingBox();assert.ok(a&&b);
   const thumb={x:a.x+a.width*(dir>0?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await prep();const before=await x(1),initialGap=await gap();
  await dashWithThumb(1);assert.equal(await cue.textContent(),'Crosswind Chase');
  await step(16);assert.equal(await high.locator('span').textContent(),'Chase Strike');
  await tap('quick');await until('Chase Strike hit');
  assert.equal(await hp(),54);
  assert.ok((await x(1))-before>=48&&(await x(1))-before<=52.2,'No extra teleport or steering is applied');
  assert.ok(await gap()<initialGap-30);assert.equal(await ready(),null);
  await prep();await dashWithThumb(-1);assert.equal(await cue.textContent(),'Crosswind · 4 hits');
  assert.equal(await ready(),'');await step(390);assert.equal(await ready(),null);assert.equal(await hp(),65);
  await prep();await dashWithThumb(1);await step(215);await tap('quick');
  assert.equal(await cue.textContent(),'High strike startup','A late press returns to the ordinary attack');
  console.log('Samurai Crosswind Chase PASS: optional forward burst, bounded distance, manual fifth hit, no retreat trigger and expiry.');
 }finally{await p.close();}
}
