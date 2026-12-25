import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

export async function testSamuraiReactiveTerrain(ctx,origin,artifacts){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const board=p.locator('#fightCanvas'),button=kind=>p.locator('[data-action='+kind+']');
 const terrain=()=>board.evaluate(e=>JSON.parse(e.dataset.terrain||'null'));
 const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
 const read=()=>board.evaluate(e=>({x:+e.dataset.p1X,r:+e.dataset.p2X,y:+e.dataset.p1Y,pose:e.dataset.p1Pose,terrain:JSON.parse(e.dataset.terrain||'null')}));
 async function walkLeft(step){const before=await read();await p.keyboard.down('a');await step(160);await p.keyboard.up('a');const after=await read();return {before,after,distance:before.x-after.x};}
 async function setup(stance,close=true){
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption(stance);
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
  await click('#start');await step(48);
  await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  if(close){await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){const a=await read();if(Math.abs(a.x-a.r)<=21)break;await step(16);}await p.keyboard.up('d');}
  assert.deepEqual(await terrain(),[2,2]);return step;
 }
 try{
  let step=await setup('high');
  await button('heavy').tap();await step(500);
  assert.deepEqual(await terrain(),[2,2],'Guarded heavy cannot damage terrain');
  await p.clock.resume();
  step=await setup('stand',false);
  await button('ultimate').tap();await step(800);
  assert.equal(await hp(),100);assert.deepEqual(await terrain(),[2,2],'Whiff cannot damage terrain');
  await p.clock.resume();
  step=await setup('stand');const intact=await walkLeft(step);await p.clock.resume();
  step=await setup('stand');
  console.log('HEAVY_START',await read());
  await button('heavy').tap();assert.deepEqual(await terrain(),[2,2],'Windup cannot damage terrain');
  for(let i=0;i<35;i++){await step(16);if((await terrain())[1]<2)break;}
  console.log('HEAVY_END',await read(),await hp(),await p.locator('#fightCue').textContent());
  assert.ok(await hp()<100);assert.deepEqual(await terrain(),[2,1],'Clean heavy cracks nearby conduit');
  if(artifacts)await p.screenshot({path:artifacts+'/reactive-crack.png'});
  await p.clock.resume();
  step=await setup('stand');
  await button('ultimate').tap();assert.deepEqual(await terrain(),[2,2]);
  for(let i=0;i<50;i++){await step(16);if((await terrain())[1]===0)break;}
  assert.ok(await hp()<100);assert.deepEqual(await terrain(),[2,0],'Clean ultimate shatters the nearby conduit');
  if(artifacts)await p.screenshot({path:artifacts+'/reactive-shatter.png'});
  await step(1000);
  assert.deepEqual(await terrain(),[2,0],'Conduit damage persists after effects expire');
  const broken=await walkLeft(step);
  console.log('RUBBLE_MOVEMENT',JSON.stringify({intact,broken}));
  assert.ok(intact.before.y===0&&broken.before.y===0&&intact.distance>0&&broken.distance>0&&broken.distance<intact.distance,'Walking through rubble is measurably slower than the same input on intact ground');
  if(artifacts)await p.screenshot({path:artifacts+'/reactive-rubble.png'});
  assert.deepEqual(errors,[]);
  console.log('HAVOC_REACTIVE_TERRAIN_BROWSER_PASS');
 }finally{await p.close();}
}
if(process.argv[1]?.endsWith('browser-samurai-reactive-terrain.mjs')){
 const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
 const output='/tmp/havoc-terrain-art';mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({headless:true});try{const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});await testSamuraiReactiveTerrain(ctx,'http://localhost:8793',output);}finally{await browser.close();}
}
