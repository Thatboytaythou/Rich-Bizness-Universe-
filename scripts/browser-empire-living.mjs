import assert from 'node:assert/strict';
export async function testEmpireLiving(browser,origin,{capture}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',error=>errors.push(error.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  await p.goto(origin+'/empire-builder.html',{waitUntil:'domcontentloaded'});
  const c=p.locator('#ebLivingCity'),read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-empire-builder-v2:guest')||'null'));
  const click=async s=>p.locator(s).tap();
  await p.locator('#mode').selectOption('campaign');await p.locator('#difficulty').selectOption('1');await click('#start');
  await p.waitForFunction(()=>document.querySelector('#ebLivingCity')?.dataset.sceneActive==='true');
  const pixels=await c.evaluate(el=>el.width*el.height);assert.ok(pixels>0&&pixels<=420000);
  assert.equal(await c.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  const sample=await c.evaluate(el=>[Number(el.dataset.sceneFrames),el.toDataURL()]);
  await p.waitForFunction(n=>Number(document.querySelector('#ebLivingCity')?.dataset.sceneFrames)>n+4,sample[0]);
  assert.notEqual(await c.evaluate(el=>el.toDataURL()),sample[1],'workers and troop poses actually change rendered pixels');
  await click('[data-tile="21"]');await click('[data-build=farm]');
  assert.equal((await read()).board[21].type,'farm');assert.equal(await c.getAttribute('data-scene-event'),'construction');
  if(capture)await capture(p,'construction',1000);
  await click('[data-tile="28"]');await click('[data-build=bank]');
  await click('[data-tile="21"]');await click('#march');assert.equal((await read()).armyPosition,21);assert.equal(await c.getAttribute('data-scene-army-tile'),'21');assert.equal(await c.getAttribute('data-scene-event'),'march');
  if(capture)await capture(p,'march',1050);
  await click('#endTurn');assert.equal(await c.getAttribute('data-scene-event'),'harvest');assert.equal((await read()).turn,2);
  if(capture)await capture(p,'harvest',900);
  await click('[data-tile="12"]');assert.ok(await p.locator('#attack').isEnabled());await click('#attack');
  assert.equal((await read()).board[12].owner,'player');assert.equal((await read()).armyPosition,12);assert.equal(await c.getAttribute('data-scene-event'),'battle');
  if(capture)await capture(p,'battle',2100);
  else {const battle=await c.evaluate(el=>el.toDataURL());await p.waitForTimeout(850);assert.notEqual(await c.evaluate(el=>el.toDataURL()),battle,'real resolved battle animates the canvas');}
  await p.waitForTimeout(2200);
  await click('#pause');assert.equal(await c.getAttribute('data-scene-active'),'false');const stopped=await c.getAttribute('data-scene-frames');await p.waitForTimeout(280);assert.equal(await c.getAttribute('data-scene-frames'),stopped,'paused scene stops animation loop');
  await p.emulateMedia({reducedMotion:'reduce'});await click('#resume');assert.equal(await c.getAttribute('data-scene-active'),'false');const staticFrame=await c.getAttribute('data-scene-frames');await p.waitForTimeout(200);assert.equal(await c.getAttribute('data-scene-frames'),staticFrame);
  assert.equal((await read()).armyPosition,12);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
  console.log('EMPIRE_LIVING_BROWSER_PASS actual worker pixels, construction, persisted troop march, harvest, real battle capture, mobile pixel cap, touch pass-through, paused and reduced-motion stop');
 }finally{await ctx.close();}
}
