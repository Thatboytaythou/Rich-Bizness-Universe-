import assert from 'node:assert/strict';
export async function testTreehouseRide(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());p.on('pageerror',e=>errors.push(e.message));
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-treehouse-ride-v1')));
 const snap=()=>p.evaluate(()=>{const d=document.querySelector('#app').dataset;return {x:+d.rideX,speed:+d.rideSpeed,distance:+d.rideDistance,kills:+d.rideKills,route:d.rideRoute,active:d.gameplayActive};});
 // Use the actual touch hit target, not a requestAnimationFrame-based actionability
 // wait on a simulation clock that is deliberately paused. Never click through overlays.
 const tap=async s=>{
  const hit=await p.locator(s).evaluate(b=>{
   b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
   const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {x,y,ok:!b.disabled&&r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&b.contains(document.elementFromPoint(x,y))};
  });
  assert.ok(hit.ok,'Physical tap target must be visible and unobstructed: '+s+' '+JSON.stringify(hit));
  await p.touchscreen.tap(hit.x,hit.y);
 };
 try{
 await p.addInitScript(()=>{if(!localStorage.getItem('rb-treehouse-ride-v1'))localStorage.setItem('rb-treehouse-ride-v1',JSON.stringify({xp:100,level:1,best:123,chapter:2,cash:25,shards:20,upgrades:['armor'],legacyMarker:'preserve'}));});
 await p.bringToFront();const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));await p.goto(origin+'/treehouse-ride.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();
 assert.equal(await p.locator('#chapter').textContent(),'2');assert.equal(await p.locator('#best').textContent(),'123');
 if(capture)await capture(p,'launch');
 await tap('[data-up=ultimate]');assert.equal((await saved()).shards,12);assert.equal((await saved()).legacyMarker,'preserve');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.ok((await saved()).upgrades.includes('ultimate'));
 await p.locator('#difficulty').selectOption('1');await tap('#start');
 const mini=p.locator('#rb-omni-mini');await mini.waitFor({state:'hidden',timeout:8000});
 await p.clock.runFor(300);
 // Fire a real projectile down the center at the opening raider.
 await tap('[data-act=fire]');await p.clock.runFor(1250);assert.ok((await snap()).kills>=1,'opening raider must be destroyed by a real blast '+JSON.stringify(await snap()));
 if(capture)await capture(p,'combat');
 const cdp=await ctx.newCDPSession(p);const stick=await p.locator('#joystick').boundingBox();const x=stick.x+stick.width/2,y=stick.y+stick.height/2;
 assert.ok(stick.y+stick.height<=844,'joystick must remain in portrait view');assert.ok(await p.locator('[data-act=ultimate]').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+1),'all controls must fit');
 const before=await snap();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+24,y:y-22,id:1}]});await p.clock.runFor(600);const moved=await snap();assert.ok(moved.x>before.x+.2&&moved.speed>before.speed+7,'native diagonal steering and throttle '+JSON.stringify([before,moved]));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await p.clock.runFor(850);const stop=await snap();await p.clock.runFor(450);const stopped=await snap();assert.ok(Math.abs(stop.x-stopped.x)<.04,'touch cancel stops drift');assert.ok(stopped.distance>before.distance);
 if(capture)await capture(p,'road');
 // Freeze the clock for the hit test. The physical tap must reach the actual button.
 const nitro=p.locator('[data-act=dash]');
 const hit=await nitro.evaluate(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,ok:document.elementFromPoint(x,y)===b&&r.bottom<=innerHeight,boost:parseInt(document.querySelector('#boostText').textContent)}});
 assert.ok(hit.ok,'nitro button hit test '+JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);assert.ok(parseInt(await p.locator('#boostText').textContent())<=hit.boost-21);assert.ok(await nitro.isDisabled());
 await p.clock.runFor(900);if(capture)await capture(p,'nitro');
 const gas=await snap();await p.keyboard.down('ArrowDown');await p.clock.runFor(2500);await p.keyboard.up('ArrowDown');const braked=await snap();assert.ok(braked.speed<gas.speed-20,'real brake '+JSON.stringify([gas,braked]));
 // Crown button uses actual banked garage upgrade and boost. Wait until charged.
 await p.clock.runFor(2600);assert.ok(await p.locator('[data-act=ultimate]').isEnabled());await tap('[data-act=ultimate]');assert.ok(await p.locator('[data-act=ultimate]').isDisabled());await p.clock.runFor(180);if(capture)await capture(p,'crown');
 await p.keyboard.down('ArrowUp');for(let i=0;i<15&&!(await p.locator('#fork').isVisible());i++)await p.clock.runFor(600);await p.keyboard.up('ArrowUp');
 assert.ok(await p.locator('#fork').isVisible(),'fork visible on real course '+JSON.stringify(await snap()));await tap('[data-route=storm]');assert.equal((await snap()).route,'storm');if(capture)await capture(p,'storm');
 await tap('#pause');await mini.waitFor({state:'visible',timeout:8000});const frozen=await snap();await p.clock.runFor(750);assert.equal((await snap()).distance,frozen.distance);await tap('#resume');await mini.waitFor({state:'hidden'});await tap('#pause');await tap('#abort');assert.equal((await saved()).shards,12);assert.equal((await saved()).chapter,2);assert.equal((await saved()).legacyMarker,'preserve');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 console.log('TREEHOUSE_CROWN_BROWSER_PASS',width,'native diagonal touch/cancel, physical nitro, brake, equipped crown, actual route fork, pause/resume, abort and legacy reload');
 }finally{await ctx.close();}
}
