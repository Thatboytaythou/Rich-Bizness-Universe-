import assert from 'node:assert/strict';

// Exercises the shipped controls and rendered effects, with local versus to remove AI randomness.
export async function testFighterGameplay(page, slug){
 const smoke=slug==='smoke-burst-arena', right=smoke?'move-right':'right', power=smoke?'burst':'ultimate';
 const button=kind=>page.locator('[data-action="'+kind+'"]');
 const press=kind=>button(kind).tap();
 const input=kind=>button(kind).dispatchEvent('click');
 const freeze=async()=>page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+100));
 const cue=()=>page.locator('#fightCue').textContent();
 const health=()=>page.locator('#eHp').evaluate(el=>parseFloat(el.style.width));
 const stage=page.locator('#fightStage');
 await page.locator('#mode').selectOption('local');
 // Freeze before creating the round so CI scheduling cannot change its combat timeline.
 await freeze();
 await page.locator('#start').tap();
 await stage.waitFor({state:'visible'});
 assert.ok(await page.locator('#p2Keys').isVisible(),'player two keyboard map must be available');
 assert.match(await page.locator('#signatureName').textContent(),smoke?/Crown Tempest.*Projectile.*40/:/Solar Dominion.*Guard Breaker.*46/);
 const full=await health();
 assert.equal(await page.locator('#player').evaluate(el=>el.style.left),'26%');
 await press('light');
 await page.clock.runFor(390);
 assert.equal(await health(),full,'melee cannot damage outside range');
 assert.match(await cue(),/Out of reach/);

 if(smoke){
  const roomCode=page.locator('#roomCode');
  await roomCode.fill('ABC');
  await roomCode.press('KeyF');
  assert.equal((await roomCode.inputValue()).toUpperCase(),'ABCF','combat shortcut must not swallow room input');
  assert.equal(await health(),full);
  await roomCode.blur();
 }else{
  // Skyline retired its unsafe legacy room input; the real native select
  // must still own keyboard events, not dispatch hidden combat shortcuts.
  assert.equal(await page.locator('#roomCode,#createRoom,#joinRoom').count(),0);
  assert.equal(await page.locator('#onlineTrainerArena').getAttribute('href'),'/hero-villain-showdown.html#evoOnline');
  const difficulty=page.locator('#difficulty'),selected=await difficulty.inputValue();
  await difficulty.focus();
  await difficulty.press('KeyF');
  assert.equal(await difficulty.inputValue(),selected);
  assert.equal(await page.locator('#player').getAttribute('data-fighter-cue'),null,'focused select must not start a light windup');
  await page.clock.runFor(390);
  assert.equal(await health(),full,'focused selector must not dispatch combat');
  await difficulty.blur();
 }

 for(let i=0;i<4;i++)await press(right);
 assert.equal(await page.locator('#player').evaluate(el=>el.style.left),'54%','touch must move once per tap');
 const light=page.locator('[data-action=light]');
 await light.focus();await light.press('Enter');
 await page.clock.runFor(140);
 assert.ok(await health()<full,'native keyboard button activation should land a light strike');
 assert.match(await cue(),/Light strike landed/);
 const afterLight=await health();
 await page.clock.runFor(300);

 await press('heavy');
 assert.equal(await health(),afterLight,'heavy attack must not apply damage before its windup');
 const guardWindup=await page.locator('#player').getAttribute('data-fighter-cue');
 assert.equal(guardWindup,'heavy','guard timing setup must begin the heavy windup; arena cue: '+await cue());
 await page.clock.runFor(170);
 await page.keyboard.press(smoke?'k':'l');
 await page.clock.runFor(125);
 assert.ok(afterLight-await health()<5,'well-timed guard should absorb most of a heavy strike');
 assert.match(await cue(),/Perfect guard/);
 await page.clock.runFor(800);
 await page.clock.resume();
 const beforePower=await health();

 // Sample at insertion, not several cross-process round trips later: effects expire rapidly.
 await page.evaluate(()=>{
  const arena=document.querySelector('#arena');
  window.rbSuperAnchor=new Promise(resolve=>{
   const observer=new MutationObserver(records=>{
    const fx=records.flatMap(r=>[...r.addedNodes]).find(n=>n instanceof HTMLElement&&n.dataset.fighterFx==='super');
    if(!fx)return;
    observer.disconnect();
    const box=document.querySelector('#enemy').getBoundingClientRect(),bounds=arena.getBoundingClientRect();
    const x=box.left+box.width/2-bounds.left-arena.clientLeft;
    resolve(Math.abs(parseFloat(fx.style.left)-x));
   });
   observer.observe(arena,{childList:true});
  });
 });
 await press(power);
 await page.clock.runFor(500);
 assert.ok(await health()<beforePower,'special should land and consume meter');
 const anchorError=await page.evaluate(()=>Promise.race([window.rbSuperAnchor,new Promise(resolve=>setTimeout(()=>resolve(Infinity),800))]));
 assert.ok(anchorError<12,'impact must anchor to the target on a narrow screen');
 await page.clock.runFor(600);

 // Keep the windup pending across browser round trips under CI contention.
 // Use a real touchscreen event, then restart before advancing game time.
 const heavy=button('heavy');
 await heavy.scrollIntoViewIfNeeded();
 const heavyBox=await heavy.boundingBox();
 assert.ok(heavyBox,'heavy attack control must be visible');
 await freeze();
 await page.touchscreen.tap(heavyBox.x+heavyBox.width/2,heavyBox.y+heavyBox.height/2);
 assert.equal(await page.locator('#player').getAttribute('data-fighter-cue'),'heavy','touch must begin the heavy windup before restart');
 await page.locator('#start').dispatchEvent('click');
 await page.clock.runFor(500);
 assert.equal(await health(),full,'an old attack must not land in a restarted round');
 assert.equal(await page.locator('#player').getAttribute('data-fighter-cue'),null);
 await page.clock.resume();
 const startingX=await page.locator('#player').evaluate(el=>parseFloat(el.style.left));
 await press('dash');
 assert.equal(await page.locator('#player').evaluate(el=>parseFloat(el.style.left)),startingX+14,'dash closes distance once');
 await page.clock.runFor(200);
 await press(right);await press(right);
 await freeze();
 await input('light');await page.clock.runFor(360);
 await input('light');await page.clock.runFor(360);
 assert.match(await cue(),/2 hits.*Heavy now/,'two connected light strikes prime the launcher');
 await input('heavy');
 await page.clock.runFor(235);
 assert.equal(await page.locator('#enemy').getAttribute('data-launched'),'true');
 assert.match(await cue(),/Launched/);
 await page.clock.runFor(230);
 await input('jump');await input('light');
 await page.clock.runFor(150);
 assert.match(await cue(),/Air follow-up.*4 hits/);
 await page.clock.runFor(850);
 assert.equal(await page.locator('#enemy').getAttribute('data-launched'),null,'launched state must expire');
 await page.clock.resume();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'phone layout must not overflow');
 // Pick the rush specialist on a fresh board; unlike the projectiles/breakers, the hit moves the attacker.
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('[data-fighter="'+(smoke?'mist-reaper':'smoke-wraith')+'"]').tap();
 assert.match(await page.locator('#signatureName').textContent(),/Rush.*34 meter/);
 await page.locator('#mode').selectOption('local');
 await page.locator('#start').tap();
 const rushHealth=await health();
 await press(right);
 const xBeforeRush=await page.locator('#player').evaluate(el=>parseFloat(el.style.left));
 await press(power);await page.clock.runFor(310);
 assert.ok(await health()<rushHealth,'rush signature must deal damage');
 assert.ok(await page.locator('#player').evaluate(el=>parseFloat(el.style.left))>xBeforeRush,'rush signature must close the gap');

 console.log(slug+' FIGHTER_GAMEPLAY_PASS: touch, keyboard, range, guard, signature, launch, air follow-up and restart');
}

// Exercises decisions the old fighter build could not express: lateral evasion,
// attacks that track it, interruptible windups, guard pressure, and a no-write Lab.
export async function testFighterTactics(page, slug){
 const smoke=slug==='smoke-burst-arena', right=smoke?'move-right':'right';
 const node=kind=>page.locator('[data-action="'+kind+'"]');
 const input=kind=>node(kind).dispatchEvent('click');
 const cue=()=>page.locator('#fightCue').textContent();
 const hp=id=>page.locator(id).evaluate(el=>parseFloat(el.style.width));
 const freeze=async()=>page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+160));
 const match=async(fighter,mode='local')=>{
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('[data-fighter="'+fighter+'"]').tap();
  await page.locator('#mode').selectOption(mode);
  // Keep every recovery and windup on one deterministic clock. Freezing
  // halfway through the round can mix real-time callbacks with virtual time
  // under the 28-game parallel matrix and miss the exact startup frame.
  await freeze();
  await page.locator('#start').tap();
 };
 const p2Heavy=smoke?'o':'k',p2Guard=smoke?'k':'l';
 await match(smoke?'cloud-prince':'gold-sentinel');
 for(let i=0;i<4;i++)await node(right).tap();
 const x=()=>page.locator('#player').evaluate(el=>parseFloat(el.style.left));
 const old=await x();
 await node('backstep').tap();
 assert.ok(await x()<old,'backstep must retreat rather than only changing a pose');
 await page.clock.runFor(300);
 for(let i=0;i<2;i++)await node(right).tap();
 const playerFull=await hp('#pHp');
 await page.keyboard.press(p2Heavy);await page.clock.runFor(100);
 await input('sidestep');
 assert.equal(await page.locator('#player').getAttribute('data-fighter-pose'),'sidestep');
 await page.clock.runFor(215);
 assert.equal(await hp('#pHp'),playerFull);
 assert.match(await cue(),/Sidestep evaded/);
 await page.clock.runFor(650);
 const enemyFull=await hp('#eHp');
 await input('technique');await page.clock.runFor(80);
 assert.equal(await page.locator('#player').getAttribute('data-fighter-pose'),'windup-sweep','Tracking sweep must visibly wind up; cue: '+await cue());
 await page.keyboard.press('m');await page.clock.runFor(145);
 assert.ok(await hp('#eHp')<enemyFull,'the sweep must track a sidestep');
 await page.clock.runFor(650);
 await page.keyboard.press(p2Heavy);await input('light');
 await page.clock.runFor(120);
 assert.equal(await page.locator('#enemy').getAttribute('data-fighter-pose'),'stagger');
 await page.clock.runFor(300);
 assert.equal(await hp('#pHp'),playerFull,'hit stun must cancel a pending attack');
 await page.clock.resume();

 await match(smoke?'golden-smoke':'void-tyrant');
 for(let i=0;i<4;i++)await node(right).tap();
 for(let i=0;i<2;i++){
  await input('technique');await page.clock.runFor(120);
  await page.keyboard.press(p2Guard);await page.clock.runFor(260);
  if(i===0){
   assert.match(await page.locator('#fighterGuard').textContent(),/P2 38%/);
   await page.clock.runFor(545);
  }
 }
 assert.match(await cue(),/Guard shattered/);
 assert.equal(await page.locator('#enemy').getAttribute('data-fighter-pose'),'guard-break');
 await page.clock.resume();

 const savePrefix=smoke?'rb-smoke-burst-arena':'rb-hero-villain-showdown';
 const bestKey=smoke?'sba-best':'hvs-best';
 const readSave=()=>page.evaluate(([a,b])=>[localStorage.getItem(a),localStorage.getItem(b)],[savePrefix,bestKey]);
 await match(smoke?'cloud-prince':'gold-sentinel','training');
 const before=await readSave();
 const clock=page.locator('#clock');
 const beforeTime=await clock.textContent();
 await page.locator('#fightDummy').selectOption('react');
 await page.clock.runFor(3100);
 assert.equal(await clock.textContent(),beforeTime,'practice timer must not count down');
 await page.locator('#exitTraining').tap();
 assert.match(await cue(),/Nothing was recorded/);
 assert.deepEqual(await readSave(),before,'Training Lab must not write progression or records');
 await page.clock.resume();
 console.log(slug+' FIGHTER_TACTICS_PASS: footwork, tracking, interruption, guard break and no-write training');
}
