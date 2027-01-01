import {testSmokeCityCrew} from './browser-smoke-city-crew.mjs';
import assert from 'node:assert/strict';
export async function testSmokeCity(browser,origin,{width=390,capture}={}){
 await import('./test-smoke-city-engine.mjs');
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference'}),p=await ctx.newPage(),errors=[];
 const tap=async s=>{const hit=await p.locator(s).evaluate(b=>{b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,ok:!b.disabled&&r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&b.contains(document.elementFromPoint(x,y))};});assert.ok(hit.ok,'Visible and unobstructed physical touch target '+s+' '+JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);},snap=()=>p.evaluate(()=>{const d=document.querySelector('#app').dataset;return {phase:d.schPhase,x:+d.schX,y:+d.schY,time:+d.schTime,bank:+d.schBank,earned:+d.schEarned,gate:+d.schGate,kills:+d.schKills,enemies:+d.schEnemies,target:JSON.parse(d.schTarget),nearest:JSON.parse(d.schNearest)};});
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-sch-v1')));
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.addInitScript(()=>{if(!localStorage.getItem('rb-sch-v1'))localStorage.setItem('rb-sch-v1',JSON.stringify({cash:500,parts:3,mission:1,upgrades:['armor'],x:0,y:0,xp:100,best:123}));});
 await p.bringToFront();const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));await p.goto(origin+'/smoke-city-hustle.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor({state:'visible'});
 assert.equal((await snap()).bank,3);assert.equal((await saved()).x,0);const mini=p.locator('#rb-omni-mini');await mini.waitFor({state:'visible'});
 if(capture)await capture(p,'garage');
 // No anonymous or disconnected client can enter crew mode, and denial leaves solo progress unchanged.
 const beforeCrew=await saved();await p.locator('#mode').selectOption('online');await tap('#start');assert.equal((await snap()).phase,'idle');assert.match(await p.locator('#log').textContent(),/verified crew/);assert.equal(await p.locator('#app').getAttribute('data-sch-crew-ready'),'false');await tap('#createRoom');assert.match(await p.locator('#roomState').textContent(),/Tap In required/);assert.deepEqual(await saved(),beforeCrew);await p.locator('#mode').selectOption('campaign');
 await p.locator('#difficulty').selectOption('1');await tap('#start');await mini.waitFor({state:'hidden'});assert.equal((await snap()).bank,3);
 assert.ok(await p.locator('#pause').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+1),'portrait controls fit');assert.ok(await p.locator('#city').evaluate(c=>c.width*c.height<=900000),'bounded canvas');
 const cdp=await ctx.newCDPSession(p),stick=await p.locator('#joystick').boundingBox(),x=stick.x+stick.width/2,y=stick.y+stick.height/2;const before=await snap();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+25,y:y+18,id:1}]});await p.clock.runFor(450);const moved=await snap();assert.ok(moved.x>before.x+12&&moved.y>before.y+8,'native diagonal motion '+JSON.stringify([before,moved]));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await p.clock.runFor(100);const stop=await snap();await p.clock.runFor(450);const after=await snap();assert.ok(Math.hypot(after.x-stop.x,after.y-stop.y)<.2,'native cancel no drift');
 if(capture)await capture(p,'drive');
 const keys=new Set();async function toward(t,ms=150){const s=await snap(),dx=t.x-s.x,dy=t.y-s.y,desired=new Set();if(Math.abs(dx)>10)desired.add(dx>0?'ArrowRight':'ArrowLeft');if(Math.abs(dy)>10)desired.add(dy>0?'ArrowDown':'ArrowUp');for(const key of keys)if(!desired.has(key)){await p.keyboard.up(key);keys.delete(key);}for(const key of desired)if(!keys.has(key)){await p.keyboard.down(key);keys.add(key);}await p.clock.runFor(ms);}
 async function release(){for(const k of keys)await p.keyboard.up(k);keys.clear();}
 // The simulation clock is frozen from navigation; all movement and cooldowns
 // advance only through runFor, not a race against the runner's wall clock.
 const dash=p.locator('#dash');assert.ok(await dash.isEnabled(),'Nitro enabled before physical tap '+JSON.stringify(await snap()));
 const hit=await dash.evaluate(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,inside:r.top>=0&&r.bottom<=innerHeight,hit:document.elementFromPoint(x,y)===b,boost:document.querySelector('#boostText').textContent};});
 assert.ok(hit.inside&&hit.hit,'Nitro touch target '+JSON.stringify(hit));
 await p.touchscreen.tap(hit.x,hit.y);
 assert.ok(parseInt(await p.locator('#boostText').textContent())<=parseInt(hit.boost)-19,'Nitro physical tap consumes boost');
 assert.equal(await dash.isEnabled(),false,'Nitro cooldown applied');await p.clock.runFor(750);assert.equal(await dash.isEnabled(),true,'Nitro recovered');
 let s=await snap();for(let i=0;i<100&&s.phase==='route';i++){await toward(s.target);s=await snap();}await release();assert.equal(s.phase,'crew','all real gates reached '+JSON.stringify(s));assert.equal(s.gate,2);assert.equal(s.bank,3);
 if(capture)await capture(p,'crew');let blastCaptured=false;
 for(let i=0;i<160&&s.phase==='crew';i++){const n=s.nearest;if(n){if(Math.hypot(n.x-s.x,n.y-s.y)>78){await toward(n,120);}else{await release();if(await p.locator('#power').isEnabled()){await tap('#power');if(capture&&!blastCaptured){await p.clock.runFor(100);await capture(p,'blast');blastCaptured=true;}}else if(await p.locator('#attack').isEnabled())await tap('#attack');await p.clock.runFor(350);}}else await p.clock.runFor(100);s=await snap();}
 await release();assert.equal(s.phase,'return','crew defeated '+JSON.stringify(s));assert.ok(s.earned>=4);assert.equal(s.bank,3,'earned parts not banked before return');
 for(let i=0;i<130&&s.phase==='return';i++){await toward(s.target);s=await snap();}await release();assert.equal(s.phase,'won');assert.equal((await saved()).parts,3+s.earned);assert.equal((await saved()).mission,2);if(capture)await capture(p,'victory');
 await tap('#resultClose');await mini.waitFor({state:'visible'});await tap('[data-up=engine]');assert.ok((await saved()).upgrades.includes('engine'));const bank=(await saved()).parts;if(capture){await p.locator('#inventory').scrollIntoViewIfNeeded();await capture(p,'garage-upgraded');}await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.equal((await snap()).bank,bank);assert.equal(await p.locator('[data-up=engine]').textContent(),'FITTED');
 await tap('#start');assert.equal((await snap()).bank,bank);assert.equal((await snap()).earned,0);await tap('#pause');await mini.waitFor({state:'visible'});const frozen=await snap();await p.clock.runFor(500);assert.equal((await snap()).time,frozen.time);await tap('#resume');await mini.waitFor({state:'hidden'});await tap('#pause');await tap('#abort');assert.equal((await saved()).parts,bank);assert.equal((await snap()).phase,'idle');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 console.log('SMOKE_CITY_BROWSER_PASS',width,'native diagonal touch/cancel, markers, real crew combat, banked reward, Turbo Engine, exact reload, next job, pause and abort');
 }finally{await ctx.close();}
 if(width===390)await testSmokeCityCrew(browser,origin);
}
