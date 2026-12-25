import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
import assert from 'node:assert/strict';
const origin=process.argv[2]??'http://127.0.0.1:8787',b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:Number(process.env.BENCH_WIDTH||390),height:Number(process.env.BENCH_HEIGHT||844)},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'no-preference'});
await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
try{
 for(const rate of (process.env.BENCH_RATE?[Number(process.env.BENCH_RATE)]:[1,6])){
  const p=await ctx.newPage();await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#fighterA').selectOption('element:fire');await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('stand');
  const click=id=>p.locator(id).evaluate(e=>e.click());
  await click('#start');await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');
  await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');try{await p.waitForFunction(()=>{const c=document.querySelector('#fightCanvas');return Math.abs(+c.dataset.p1X-+c.dataset.p2X)<=20},{},{timeout:3000});}finally{await p.keyboard.up('d');}
  const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  const result=await p.evaluate(async()=>{const canvas=document.querySelector('#fightCanvas');let frames=0,last=performance.now(),start=last,intervals=[],quality={},rasters={},active=0,damage=0,finishers=0;
   document.querySelector('[data-action=ultimate]').click();
   await new Promise(resolve=>{function measure(now){
    const receipt=JSON.parse(canvas.dataset.fighterFinishers||'[]');
    if(receipt.length){active++;intervals.push(now-last);finishers=Math.max(finishers,receipt[0][3]);damage=Math.max(damage,receipt[0][4]);const q=canvas.dataset.renderQuality;quality[q]=(quality[q]??0)+1;const raster=canvas.dataset.rasterScale;rasters[raster]=(rasters[raster]??0)+1;}
    last=now;frames++;if(now-start>=2300)resolve();else requestAnimationFrame(measure);
   }requestAnimationFrame(measure)});
   intervals.sort((a,b)=>a-b);return {activeFrames:active,meanFps:Math.round(1000/(intervals.reduce((a,b)=>a+b,0)/intervals.length)*10)/10,p95Ms:intervals[Math.floor(intervals.length*.95)],finishers,damage,quality,rasters,frames};
  });
  assert.equal(result.finishers,2);assert.equal(result.damage,37);assert.ok(result.activeFrames>8);console.log('ULTIMATE_BENCH',JSON.stringify({rate,...result}));await cdp.detach();await p.close();
 }
}finally{await b.close()}
