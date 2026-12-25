import assert from 'node:assert/strict';
export async function testHeroSkyline(page){
 const tap=selector=>page.locator(selector).tap();
 const input=selector=>page.locator(selector).dispatchEvent('click');
 const fly='[data-action=flight]',power='[data-action=power]';
 const px=()=>page.locator('#player').evaluate(el=>parseFloat(el.style.left));
 const hp=()=>page.locator('#eHp').evaluate(el=>parseFloat(el.style.width));
 const meter=()=>page.locator('#pEnergy').evaluate(el=>parseFloat(el.style.width));
 const active=()=>page.locator('#app').getAttribute('data-gameplay-active');
 const mini=page.locator('#rb-omni-mini');
 const freeze=()=>page.evaluate(()=>Date.now()).then(t=>page.clock.pauseAt(new Date(t+150)));
 for(const [key,style,name] of [['gold-sentinel','solar','Solar Wave'],['storm-heir','storm','Thunder Lance'],['void-tyrant','void','Gravity Rupture'],['smoke-wraith','smoke','Phantom Rush']]){
  await page.reload({waitUntil:'domcontentloaded'});
  await tap('[data-fighter="'+key+'"]');await page.locator('#mode').selectOption('local');
  await freeze();await tap('#start');
  assert.equal(await page.locator('#player .hvs-figure').getAttribute('data-hero-art'),key);
  assert.ok(await page.locator('.hvs-city-art path').count()>40);
  const full=await hp();
  if(style==='void')await input('[data-action=right]');
  const before=await meter();const x=await px();
  await tap(power);assert.equal(await hp(),full,'no hit before windup');
  assert.equal(await page.locator('[data-hero-fx]').getAttribute('data-hero-fx'),style);
  await page.clock.runFor(370);
  assert.ok(await hp()<full,name+' must damage an opponent in range');
  assert.ok(await meter()<before,'power consumes meter');
  if(style==='smoke')assert.ok(await px()>x,'phantom rush closes the gap');
  if(style==='void')assert.equal(await page.locator('#enemy').getAttribute('data-launched'),'true');
  await input('#heroExit');assert.equal(await active(),'false');await mini.waitFor({state:'visible'});
  await page.clock.runFor(1000);assert.equal(await page.locator('[data-hero-fx]').count(),0);
  await page.clock.resume();
 }
 await page.reload({waitUntil:'domcontentloaded'});await tap('[data-fighter="storm-heir"]');
 await page.locator('#mode').selectOption('local');await freeze();await tap('#start');
 const beforeFlight=await meter();await tap(fly);
 assert.equal(await page.locator('#player').getAttribute('data-hero-flight'),'true');
 assert.ok(await meter()<beforeFlight);
 const beforeDrain=await meter();await page.clock.runFor(2200);assert.ok(await meter()<beforeDrain);
 const beforeMove=await px();await tap('[data-action=right]');assert.ok(await px()>beforeMove+7,'flight increases mobility');
 await tap(fly);assert.equal(await page.locator('#player').getAttribute('data-hero-flight'),null);
 // Real touch-drag via browser touch input; one sustained deflection, then release.
 const stick=page.locator('#heroStick');await stick.scrollIntoViewIfNeeded();const box=await stick.boundingBox();assert.ok(box);
 const cdp=await page.context().newCDPSession(page);const x=box.x+box.width*.83,y=box.y+box.height/2,preStick=await px();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
 await page.clock.runFor(310);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const post=await px();assert.ok(post>preStick+6,'held joystick moves continuously');
 await page.clock.runFor(300);assert.equal(await px(),post,'release stops movement');await cdp.detach();
 await tap('#heroPause');await mini.waitFor({state:'visible'});const seconds=await page.locator('#clock').textContent();
 await page.clock.runFor(2500);assert.equal(await page.locator('#clock').textContent(),seconds,'paused round timer must stop');
 await tap('#heroPause');await mini.waitFor({state:'hidden'});await page.clock.runFor(1100);
 assert.ok(Number(await page.locator('#clock').textContent())<Number(seconds));
 await tap('#heroExit');await mini.waitFor({state:'visible'});assert.equal(await active(),'false');
 await page.clock.resume();
 // Fixed hazard placement and a non-attacking rival let us verify the actual
 // warning/contact boundary rather than treating a decorative animation as a hit.
 const ownHP=()=>page.locator('#pHp').evaluate(el=>parseFloat(el.style.width));
 for(const airborne of [false,true]){
  await page.reload({waitUntil:'domcontentloaded'});await tap('[data-fighter="storm-heir"]');await page.locator('#mode').selectOption('campaign');
  await page.locator('#difficulty').selectOption('2');
  await page.evaluate(()=>{Math.random=()=>14/76;});
  await freeze();await tap('#start');const before=await ownHP();
  if(airborne)await tap(fly);
  await page.clock.runFor(3650);assert.equal(await page.locator('#heroWarning').getAttribute('hidden'),null,'hazard is telegraphed');
  await page.clock.runFor(1000);
  if(airborne)assert.equal(await ownHP(),before,'flight evades the rooftop hit');else assert.ok(await ownHP()<before,'standing in the marked range takes damage');
  await input('#heroExit');await page.clock.resume();
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'portrait must not overflow');
 console.log('HERO_SKYLINE_BROWSER_PASS four unique fighters and powers, metered flight, sustained touch stick, pause/resume, exit and telegraphed hazard evasion');
}
