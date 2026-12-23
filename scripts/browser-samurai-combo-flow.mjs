import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';

export async function testSamuraiComboFlow(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('fire');
  const cue=p.locator('#fightCue'),read=p.locator('#fusionRoute'),board=p.locator('#fightCanvas'),dash=p.locator('[data-action=dash]');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(action){
   const button=await p.locator('[data-action='+action+']').boundingBox();assert.ok(button);
   await p.touchscreen.tap(button.x+button.width/2,button.y+button.height/2);
  }
  async function prep(stance,fill=false){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>63;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())>60&&(await gap())<=63);
   if(fill){await tapBattleSetting(p,'#fillAura');await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));}
  }
  async function dashIn(){
   const a=await p.locator('#stick').boundingBox(),b=await dash.boundingBox();assert.ok(a&&b);
   const thumb={x:a.x+a.width*.88,y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await step(32);await tap('quick');
  }
  async function until(label,ms=205){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function link(power){
   await dashIn();await until('Dash Strike hit');assert.equal(await hp(),'90');
   assert.match(await read.textContent(),/Low Strike/);
   assert.equal(await p.locator('[data-action=low-strike]').getAttribute('data-fusion-link'),'');
   const start=await x(1);
   await tap('low-strike');await until('Low confirmed · Low Kick: Moon Breaker / High Kick: launch');
   const advance=(await x(1))-start;
   assert.ok(advance>=5&&advance<=9.2,'The follow-up travels a short, bounded distance: '+advance);
   assert.equal(await hp(),'84');
   assert.equal(await read.textContent(),'High Strike · Rift Elbow / High Kick · launch / Low Kick · Moon Breaker'+(power?' / Power · Arcane Link':''));
   assert.equal(await p.locator('[data-action=quick] span').textContent(),'Rift Elbow');
  }
  await prep('stand');await link(false);await tap('low-kick');await until('Moon Breaker · knockdown');
  assert.equal(await hp(),'69');assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
  await prep('stand');await link(false);await tap('heavy');await until('Launch · follow with High Strike');
  assert.match(await read.textContent(),/air follow-up/);
  await tap('quick');await until('Air strike · High Kick: Skyfall / Low Kick: Crosswind');
  assert.equal(await read.textContent(),'High Strike · Rift Volley / High Kick · Skyfall / Low Kick · Crosswind');
  await tap('heavy');await until('Skyfall · 5 hits');assert.equal(await hp(),'50');
  await step(160);assert.equal(Number(await board.getAttribute('data-p2-y')),0);
  await prep('stand',true);await link(true);await tap('special');await until('Arcane Link · Cinder Rush');
  await until('Arcane Link hit · 3 hits');assert.equal(await hp(),'68');
  await prep('high');await dashIn();await until('Blocked · chip damage');assert.ok(await read.isHidden());
  await prep('stand');await dashIn();await until('Dash Strike hit');await step(200);
  assert.ok(await read.isHidden(),'An expired dash confirm does not keep glowing');
  console.log('Samurai Combo Flow PASS: two-thumb entry, bounded step, all three real branches, block and expiry.');
 }finally{await p.close();}
}
