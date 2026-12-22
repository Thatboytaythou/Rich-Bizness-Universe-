import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiFallingFang(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),kick=p.locator('[data-action=low-kick]');
  const attr=key=>board.getAttribute('data-'+key);
  const x=i=>attr('p'+i+'-x').then(Number);
  const y=()=>attr('p1-y').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms=240){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function prep(stance,distance=42){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<95&&(await gap())>distance;i++)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=distance&&(await gap())>distance-2.8);
  }
  async function dive(dir,fromJump=false){
   if(fromJump){
    const a=await p.locator('#stick').boundingBox();assert.ok(a);
    await p.touchscreen.tap(a.x+a.width*.5,a.y+a.height*.12);await step(112);
   }else{await tap('flight');await step(24);}
   assert.ok(await y()>=12);assert.equal(await kick.getAttribute('data-falling-fang'),'');
   assert.equal(await kick.locator('span').textContent(),'Falling Fang');
   const a=await p.locator('#stick').boundingBox(),b=await kick.boundingBox();assert.ok(a&&b);
   const thumb={x:a.x+a.width*(dir>0?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.equal(await cue.textContent(),'Falling Fang · diving');
   assert.equal(await hp(),'100','No damage before ground contact');
  }
  await prep('duck');const before=await x(1);await dive(1);await until('Falling Fang hit · follow with Low Strike');
  assert.equal(await y(),0);assert.equal(await hp(),'86');
  assert.ok((await x(1))-before>14&&(await x(1))-before<=24);
  await tap('low-strike');await until('Low confirmed · Low Kick: Moon Breaker / High Kick: launch');
  await tap('low-kick');await until('Moon Breaker · knockdown');assert.equal(await hp(),'65');
  await prep('stand',32);await dive(1,true);await until('Falling Fang hit · follow with Low Strike');assert.equal(await hp(),'86');
  await prep('high');await dive(1);await until('Blocked · chip damage');assert.equal(await hp(),'95');
  assert.equal(await p.locator('[data-action=low-strike]').getAttribute('data-fusion-link'),null);
  await prep('air');await dive(1);await until('Falling Fang missed · rival airborne');assert.equal(await hp(),'100');
  await prep('stand');const reverse=await x(1);await dive(-1);await until('Falling Fang missed · open landing');
  assert.ok((await x(1))<reverse-14);assert.equal(await hp(),'100');
  await tap('guard');await step(210);assert.equal(await cue.textContent(),'Falling Fang missed · open landing');
  await step(205);await tap('guard');assert.equal(await cue.textContent(),'High guard');
  await prep('stand',23);await tap('low-kick');assert.equal(await cue.textContent(),'Sweep kick startup');
  console.log('Samurai Falling Fang PASS: directed two-thumb dive, real landing damage and combo, high guard, airborne evade and whiff recovery.');
 }finally{await p.close();}
}
