import assert from 'node:assert/strict';
import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';
export async function testSamuraiDepth(ctx,origin){
 const p=await ctx.newPage();
 try{
  for(const width of [390,320]){
   await p.setViewportSize({width,height:width===390?844:568});
   await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
   const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),action=k=>p.locator('[data-action='+k+']');
   const num=k=>board.getAttribute('data-'+k).then(Number),gap=async()=>Math.abs(await num('p2-x')-await num('p1-x'));
   const hp=side=>p.getByRole('meter',{name:side===1?'Rich Ninja health':'Rival health'}).getAttribute('aria-valuenow').then(Number);
   const aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
   const step=p.clock.runFor.bind(p.clock);
   const cd=await ctx.newCDPSession(p);
   async function tap(kind){const b=await action(kind).boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);}
   async function steerTap(kind,forward=true){
    const a=await p.locator('#stick').boundingBox(),b=await action(kind).boundingBox();assert.ok(a&&b);
    const right=((await num('p2-x'))>(await num('p1-x')))===forward;
    const thumb={x:a.x+a.width*(right?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
    await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }
   async function until(pred,ms=500){for(let t=0;t<ms;t+=16){if(await pred())return;await step(16);}assert.ok(await pred(),'Cue: '+await cue.textContent()+' gap '+await gap());}
   const textIs=s=>async()=>await cue.textContent()===s;
   async function start(){await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();document.querySelector('#reset').click();});await step(48);}
   async function approach(){await p.keyboard.down('d');await until(async()=>await gap()<=21,2200);await p.keyboard.up('d');}
   await start();await approach();
   await steerTap('low-kick');assert.match(await cue.textContent(),/^Sweep kick startup/,'No raw Phantom Sweep without hit confirmation');
   await start();await approach();
   await tap('quick');await until(async()=>await hp(2)===93);
   await steerTap('low-kick');assert.equal(await hp(2),93,'Sweep cannot hit at startup');
   await until(textIs('Phantom Sweep · knockdown'));assert.equal(await hp(2),81);
   assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
   await start();await approach();
   await tap('quick');await steerTap('low-kick');
   await until(textIs('Phantom Sweep · knockdown'),580);assert.equal(await hp(2),81,'Early directional input survives thumb release only after confirmed high strike');
   await start();await approach();
   await tap('quick');await steerTap('low-kick');await p.evaluate(()=>dispatchEvent(new Event('blur')));
   await until(async()=>await hp(2)===93);await tap('low-kick');await step(220);
   assert.notEqual(await cue.textContent(),'Phantom Sweep · knockdown','Blur clears buffered directional input');
   console.log('PASS',width,'confirmed and buffered directional sweep, real delayed damage and knockdown; blur clears input');
   await selectBattleSetting(p,'#accuracyPose','high');await start();await approach();
   await tap('quick');await until(textIs('Blocked · chip damage'));
   await steerTap('low-kick');await step(240);
   assert.notEqual(await cue.textContent(),'Phantom Sweep · knockdown','Blocked high strike cannot grant the new sweep');
   await selectBattleSetting(p,'#accuracyPose','stand');
   await start();await approach();
   await tap('low-strike');await until(async()=>await hp(2)===94);
   await tap('heavy');await until(textIs('Launch · follow with High Strike'));assert.equal(await hp(2),81);
   assert.ok(await action('dash').getAttribute('data-sky-chase')!==null);
   const before=await aura(),beforeX=await num('p1-x');
   await steerTap('dash');assert.equal(await cue.textContent(),'Sky Chase · High Strike to pursue');assert.equal(await aura(),before-14);assert.equal(await hp(2),81);
   assert.equal(await action('quick').locator('span').textContent(),'Sky Chase Strike');
   await tap('quick');await step(64);assert.ok(await num('p1-x')>beforeX,'Pursuit physically advances before the strike');assert.equal(await hp(2),81);await until(textIs('Sky Chase Strike · High Kick or Low Kick'),360);assert.equal(await hp(2),71);
   await tap('heavy');await until(textIs('Skyfall · 4 hits'),380);assert.equal(await hp(2),57);
   console.log('PASS',width,'paid aerial pursuit and 43-damage four-hit combo');
   await p.clock.resume();await p.reload();await p.locator('#quickHavoc').waitFor({state:'visible'});
   await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
   await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});await step(48);
   let oldAura=await aura();await steerTap('dash',false);assert.equal(await aura(),oldAura,'Neutral backdash is not a paid escape');
   await start();await until(async()=>await action('dash').getAttribute('data-impact-escape')!==null,9500);
   const damageBefore=await hp(1),gapBefore=await gap();oldAura=await aura();assert.ok(damageBefore<100);
   await steerTap('dash',false);assert.equal(await cue.textContent(),'Impact Escape · 32 Aura spent');assert.equal(await aura(),oldAura-32);
   await step(160);assert.ok(await gap()>gapBefore+10,'Escape physically retreats');assert.equal(await hp(1),damageBefore,'No immediate chained hit after escape');
   console.log('PASS',width,'real rival ground-hit escape costs Aura and cancels follow-up');
   await p.clock.resume();
  }
 }finally{await p.close();}
}
