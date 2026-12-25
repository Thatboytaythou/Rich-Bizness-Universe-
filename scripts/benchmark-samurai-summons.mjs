import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
// Run against the built game locally: node scripts/benchmark-samurai-render.mjs http://127.0.0.1:8777
// Same arena, same inputs, normal and CDP-throttled CPU. No absolute FPS gate:
// measurements vary by hardware. Combat must still produce damage.
import assert from 'node:assert/strict';
const origin=process.argv[2]??'http://127.0.0.1:8777',b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
try{
 for(const rate of [1,6]){
 const p=await ctx.newPage();await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').waitFor({state:'attached'});
 const click=id=>p.locator(id).evaluate(e=>e.click());
 await p.locator('#mode').selectOption('training');await p.locator('#fighterA').selectOption('element:necromancer');await p.locator('#discipline').selectOption('necromancer');
 await click('#start');await click('#havocPause');await click('#battleSetup');await p.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');
 const board=p.locator('#fightCanvas');
 // Benchmark genuine contact, not a randomly positioned out-of-range strike.
 // Use the actual input and verify the contact-range precondition.
 await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');
 try{await p.waitForFunction(()=>{const c=document.querySelector('#fightCanvas');return Math.abs(+c.dataset.p1X-+c.dataset.p2X)<=22;},{},{timeout:4000});}finally{await p.keyboard.up('d');}
 await p.waitForTimeout(180);
 assert.ok(await board.evaluate(c=>Math.abs(+c.dataset.p1X-+c.dataset.p2X)<=24),'Verified contact-range benchmark setup');
 await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="9"]').tap();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('#fightCanvas').dataset.puppets||'[]').some(s=>s[1]===4));
 const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate});
 const result=await p.evaluate(async()=>{const c=document.querySelector('#fightCanvas'),root=c.closest('[data-game-owner]')??document.body;let last=performance.now(),start=last,count=0,mutations=0,resize=0,tiers={},intervals=[],running=true;
 const obs=new MutationObserver(rs=>{for(const r of rs){if(r.target===c&&['width','height'].includes(r.attributeName))resize++;if(r.target!==c)mutations++;}});obs.observe(root,{attributes:true,childList:true,subtree:true,characterData:true});
 const moves=['quick','low-strike','heavy','low-kick','technique','special'];let step=0;
 const timer=setInterval(()=>{document.querySelector('[data-action=guard]')?.click()},1000);
 await new Promise(resolve=>{function raf(t){if(!running)return;intervals.push(t-last);last=t;count++;const tier=c.dataset.rasterScale;tiers[tier]=(tiers[tier]??0)+1;if(t-start>=7000){running=false;resolve();}else requestAnimationFrame(raf)}requestAnimationFrame(raf)});
 clearInterval(timer);obs.disconnect();intervals.sort((a,b)=>a-b);return {fps:+(count*1000/(last-start)).toFixed(1),p95:+intervals[Math.floor(intervals.length*.95)].toFixed(1),frames:count,mutations,resize,tiers,quality:c.dataset.renderQuality,pose:c.dataset.p1Pose,damage:100-Number(document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow'))};});
 assert.ok(result.damage>0,'Real attacks still cause damage');assert.ok(await board.evaluate(c=>JSON.parse(c.dataset.puppets||'[]').some(s=>s[1]===4)), 'Four entities still active');console.log(JSON.stringify({rate,...result}));await cdp.detach();await p.close();
 }
}finally{await b.close()}
