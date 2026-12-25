import assert from 'node:assert/strict';
export async function testSamuraiHavoc(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),button=k=>p.locator('[data-action='+k+']');
  const n=k=>board.getAttribute('data-'+k).then(Number);
  const gap=async()=>Math.abs(await n('p1-x')-await n('p2-x'));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const aura=()=>p.locator('#aura1').evaluate(el=>el.style.width);
  async function until(test,message,ms=400){
   for(let t=0;t<ms;t+=16){if(await test())return;await step(16);}
   assert.ok(await test(),message+' ('+await cue.textContent()+', gap '+await gap()+')');
  }
  async function touchAt(b,xx=.5,yy=.5){
   assert.ok(b);
   await p.touchscreen.tap(b.x+b.width*xx,b.y+b.height*yy);
  }
  async function tap(action){await touchAt(await button(action).boundingBox());}
  async function jump(){await touchAt(await p.locator('#stick').boundingBox(),.5,.12);}
  async function start(first=false){
   await p.evaluate(first=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});if(first){document.querySelector('#havocLoadout').click();const c=document.querySelector('#havocTrial');if(!c.checked)c.click();}document.querySelector(first?'#quickHavoc':'#reset').click();},first);
   await step(48);
  }
  await start(true);
  assert.ok(await p.locator('#app').evaluate(el=>el.hasAttribute('data-havoc-screen')),'Havoc is a dedicated battle screen');
  assert.ok(await p.locator('.rs-side').isHidden(),'No loadout or scoreboard tabs during combat');
  const cockpit=await p.evaluate(()=>{
   const deck=document.querySelector('#havocCombatDeck'),arena=document.querySelector('#arena');
   const list=[document.querySelector('#stick'),...deck.querySelectorAll('[data-action]:not([hidden])')];
   return {rect:arena.getBoundingClientRect().toJSON(),viewport:{w:innerWidth,h:innerHeight},
    stage:document.querySelector('.rs-stage').getBoundingClientRect().toJSON(),
    controls:list.map(el=>{const b=el.getBoundingClientRect();return {name:el.id||el.dataset.action,...b.toJSON(),hit:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}})};
  });
  assert.equal(cockpit.controls.length,13,'Joystick and all twelve actions are visible together');
  for(const c of cockpit.controls){
   assert.ok(c.width>=44&&c.height>=44&&c.left>=0&&c.top>=0&&c.right<=cockpit.viewport.w&&c.bottom<=cockpit.viewport.h&&c.hit,'Reachable '+c.name+' '+JSON.stringify(c));
  }
  for(let i=0;i<cockpit.controls.length;i++)for(let j=0;j<i;j++){
   const a=cockpit.controls[i],b=cockpit.controls[j];
   assert.ok(a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom,'Controls must not overlap: '+a.name+' / '+b.name);
  }
  assert.ok(cockpit.stage.height>=125,'Arena remains visible above controls');
  const cameraFits=async()=>{
   const left=await n('camera-left'),width=await n('camera-width'),a=await n('p1-x'),b=await n('p2-x');
   assert.ok(width>=144&&width<=384&&a>=left&&b>=left&&a<=left+width&&b<=left+width,'Adaptive camera keeps both fighters in frame');
  };
  await cameraFits();
  if(p.viewportSize().width>=380)assert.ok(await n('camera-width')<384,'Portrait camera closes in during close combat');

  const oldTime=await p.locator('#timer').textContent(),oldX=await n('p1-x');
  await p.locator('#havocPause').tap();assert.ok(await p.locator('#havocBattleMenu').isVisible());
  await step(2200);assert.equal(await p.locator('#timer').textContent(),oldTime,'Pause freezes round clock');assert.equal(await n('p1-x'),oldX,'Pause freezes physics');assert.equal(await hp(),100);
  await p.locator('#havocResume').tap();assert.ok(await p.locator('#havocBattleMenu').isHidden());
  await start();
  const moveBox=await p.locator('#stick').boundingBox(),hitBox=await button('quick').boundingBox();
  const thumb={x:moveBox.x+moveBox.width*.88,y:moveBox.y+moveBox.height*.5,id:1};
  const hitThumb={x:hitBox.x+hitBox.width*.5,y:hitBox.y+hitBox.height*.5,id:2};
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
  await until(async()=>await gap()<=22,'Steer on the new thumb deck',380);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,hitThumb]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await until(async()=>await hp()===93,'Two thumbs can move and attack in one gesture');
  await cameraFits();await start();
  assert.equal(await p.locator('#difficulty').inputValue(),'5');
  assert.match(await p.locator('#mapTitle').textContent(),/HAVOC/);
  assert.equal(await aura(),'60%');
  assert.match(await button('special').textContent(),/Cinder Rush/);
  await tap('special');await until(async()=>await hp()<100,'Opening power reaches the rival');
  assert.equal(await hp(),84);assert.equal(await aura(),'0%');
  await step(500);assert.ok(await hp()<84,'Cinder Rush leaves damaging embers');
  await start();await jump();await step(115);
  assert.ok(await n('p1-y')>8,'The touch stick starts a jump');
  const x=await n('p1-x');
  await tap('dash');await until(async()=>await cue.textContent()==='Air Dash','First airborne dash');
  await step(155);assert.ok(await n('p1-x')>x+23);assert.ok(await n('p1-y')>8);
  await tap('dash');assert.equal(await cue.textContent(),'Air Dash resets when you land');
  await start();
  const stick=await p.locator('#stick').boundingBox();assert.ok(stick);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width*.89,y:stick.y+stick.height*.5}]});
  await until(async()=>await gap()<=21,'Touch steer into range',380);
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await tap('low-strike');await until(async()=>await hp()===94,'Ground low strike connects');
  await tap('heavy');await until(async()=>await n('p2-y')>=5,'Launcher lifts the rival');
  await tap('quick');await until(async()=>await cue.textContent()==='Air strike · High Kick: Skyfall / Low Kick: Crosswind','Air strike opens two finishers');
  await tap('heavy');await until(async()=>await cue.textContent()==='Skyfall · 4 hits','Skyfall closes the full chain');
  assert.equal(await hp(),60);
  await start();
  const leftGate=()=>n('left-gate'),rightGate=()=>n('right-gate');
  assert.equal(await leftGate(),2);
  assert.equal(await rightGate(),2);
  await p.keyboard.down('a');
  await until(async()=>await n('p1-x')===72,'Intact gate blocks movement',850);
  await cameraFits();
  await step(48);
  assert.equal(await n('p1-x'),72);
  await tap('heavy');
  assert.equal(await leftGate(),2,'No damage while the kick winds up');
  await until(async()=>await leftGate()===1,'First gate kick cracks it',240);
  assert.equal(await n('p1-x'),72,'Cracked gate still blocks movement');
  await step(300);
  await tap('heavy');
  await until(async()=>await leftGate()===0,'Second gate kick breaks it',320);
  assert.equal(await rightGate(),2,'Gates break independently');
  await until(async()=>await n('p1-x')<60,'Broken gate opens playable floor',690);
  await p.keyboard.up('a');
  await start();
  assert.equal(await leftGate(),2,'A new match restores the gate');
  await start();
  const ownHp=()=>p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow').then(Number);
  const read=p.locator('#roundRead');
  await until(async()=>await read.getAttribute('data-read')==='low','Rival reveals a low sweep',2000);
  await until(async()=>await board.getAttribute('data-p2-pose')==='wind','Rival winds up the sweep',420);
  await step(104);
  await p.keyboard.down('s');await step(16);await tap('guard');await p.keyboard.up('s');
  await until(async()=>await cue.textContent()==='Perfect guard · +12 Aura','Timed low guard takes no damage',160);
  assert.equal(await ownHp(),100);assert.equal(await hp(),100);
  assert.match(await button('quick').textContent(),/Crescent Reversal/);
  await tap('quick');
  assert.equal(await hp(),100,'Crescent does not hit before the animation connects');
  await until(async()=>await cue.textContent()==='Crescent Reversal · follow with High Strike','Crescent lands and launches',230);
  assert.equal(await hp(),87);assert.ok(await n('p2-y')>=5);
  await tap('quick');
  await until(async()=>await cue.textContent()==='Air strike · High Kick: Skyfall / Low Kick: Crosswind','Crescent leads into the aerial branch');
  await tap('low-kick');
  await until(async()=>await cue.textContent()==='Crosswind · 3 hits','Crosswind finishes the Crescent combo');
  assert.ok(await hp()<78);
  await p.reload();
  const select=p.locator('#discipline');
  const powers={earth:'Continental Break',water:'Tidal Eclipse',air:'Tempest Breaker',fire:'Inferno Chain',light:'Solar Reversal',dark:'Eclipse Veil',necromancer:'Twin Revenants',summoner:'Astral Pack'};
  await p.locator('#havocLoadout').tap();await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});
  assert.equal(await select.inputValue(),'fire');
  assert.ok(await p.locator('#disciplineBranch').evaluate(el=>el.open));
  const inspect=i=>p.locator('[data-skill="'+i+'"]').evaluate(el=>el.click());
  const learn=p.locator('#learnSkill');
  for(const [school,signature] of Object.entries(powers).sort(([a],[b])=>Number(a==='fire')-Number(b==='fire'))){
   await select.selectOption(school);
   assert.match(await p.locator('#disciplinePoints').textContent(),/0\/10 · 10 available/);
   await inspect(9);assert.ok(await learn.isDisabled(),'Signature cannot skip prerequisites');
   for(let i=0;i<10;i++){
    await inspect(i);
    assert.ok(await learn.isEnabled(),school+' skill '+i+' is reachable');
    await learn.evaluate(el=>el.click());
   }
   assert.match(await p.locator('#disciplinePoints').textContent(),/10\/10 · 0 available/);
   assert.equal(await p.locator('#powerCastLabel').textContent(),signature);
  }
  await start(true);
  assert.equal(await p.locator('#powerCastLabel').textContent(),'Inferno Chain');
  assert.ok(await select.isDisabled(),'No mid-match swapping');
  assert.ok(await learn.isDisabled(),'No mid-match skill purchases');
  await tap('special');await until(async()=>await hp()===80,'Upgraded Fire hits for 20 instead of 16');
  await step(720);assert.ok(await hp()<=62,'Upgraded Fire leaves stronger delayed embers');
  await start();
  assert.equal(await p.locator('#powerCastLabel').textContent(),'Inferno Chain','Rematch keeps the equipped tree');
  for(const [school,name,cost] of [
   ['earth','Stone Bastion',25],['water','Slipstream',25],['air','Gale Step',25],['fire','Flashpoint',30],
   ['light','Halo Counter',25],['dark','Phantom Step',25],['necromancer','Grave Snare',25],['summoner','Wisp Screen',30],
  ]){
   await p.reload();await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});
   assert.equal(await button('technique').count(),1,'Technique exists in mounted game');
   assert.ok(await button('technique').isHidden(),'No extra button in classic Solo');
   await p.locator('#havocLoadout').tap();await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});
   await select.selectOption(school);
   await start(true);
   const rect=await button('technique').boundingBox();
   assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=p.viewportSize().width&&rect.height>=44,school+' touch target fits');
   assert.match(await button('technique').textContent(),new RegExp(name));
   if(school==='fire'||school==='summoner'){
    await p.keyboard.down('d');await until(async()=>await gap()<27,'Approach for close technique');await p.keyboard.up('d');
   }
   const beforeX=await n('p1-x');
   await tap('technique');
   assert.equal(await cue.textContent(),name);
   assert.equal(await aura(),(60-cost)+'%');
   assert.equal(await hp(),100,'No technique damage at input');
   await tap('technique');
   assert.equal(await cue.textContent(),name+' recovering');
   assert.equal(await aura(),(60-cost)+'%','Cooldown rejects double spend');
   assert.equal(await p.locator('#powerMeter').textContent(),(60-cost)+'/60 Aura','Technique doesn’t start the signature cooldown');
   if(school==='air'||school==='water'||school==='dark'){
    await step(175);
    assert.ok(school==='dark'?await n('p1-x')>beforeX+20:await n('p1-x')<beforeX-16,school+' moves the fighter');
    if(school==='air')assert.ok(await n('p1-y')>8,'Gale Step lifts off the ground');
   }
   if(school==='fire'||school==='summoner'){
    await until(async()=>await hp()<100,name+' deals damage at impact',450);
   }
  }
  const ultimateFrames=new Set();
  for(const [school,name,damage] of [
   ['earth','Titan Rupture',35],['water','Leviathan Tide',27],['air','Tempest Crown',31],['fire','Solar Cataclysm',37],
   ['light','Celestial Verdict',32],['dark','Event Horizon',33],['necromancer','Grave Sovereign',39],['summoner','Astral Legion',36],
  ]){
   await p.reload();await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});
   assert.equal(await button('ultimate').count(),1,'Ultimate exists in mounted game');
   assert.ok(await button('ultimate').isHidden(),'Ultimate hidden before Havoc starts');
   await p.locator('#havocLoadout').tap();await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select.selectOption(school);await start(true);
   const rect=await button('ultimate').boundingBox();assert.ok(rect&&rect.height>=44&&rect.width>=44&&rect.x>=0&&rect.x+rect.width<=p.viewportSize().width);
   assert.match(await button('ultimate').textContent(),new RegExp(name));
   async function tapUltimate(){
    await button('ultimate').evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}));await tap('ultimate');
    await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   }
   await tapUltimate();assert.equal(await cue.textContent(),'Build 80 Aura for '+name);assert.equal(await aura(),'60%');
   await p.keyboard.down('d');await until(async()=>await gap()<=18,'Approach for '+name);await p.keyboard.up('d');
   await tap('quick');await until(async()=>await hp()===93,'First hit charges Aura');
   await tap('low-strike');await until(async()=>await hp()===87,'Low hit confirms and charges Aura');
   assert.equal(await aura(),'88%');await tapUltimate();assert.equal(await cue.textContent(),name+' · Ultimate');
   assert.equal(await aura(),'8%');assert.equal(await hp(),87,'No impact on input');
   await step(64);
   ultimateFrames.add(await board.evaluate(el=>el.toDataURL()));
   await tapUltimate();assert.equal(await cue.textContent(),name+' recovering');assert.equal(await aura(),'8%','Double cast costs nothing');
   await until(async()=>await hp()===87-damage,name+' lands every wave',800);
   assert.ok(Number(await p.locator('#combo').textContent())>=4,'Ultimate counts real linked impacts');
   await step(100);assert.match(await p.locator('#ultimateMeter').textContent(),/s$/);
  }
  assert.equal(ultimateFrames.size,8,'All eight school effects produce unique rendered frames');
  console.log('Havoc ultimate PASS: eight distinct casts, charged by melee, real delayed damage, cooldown and separate rendered effects.');
  const awakenedFrames=new Set();
  async function awakenSchool(school,name){
   await p.reload();await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});
   assert.equal(await button('awaken').count(),1,'Awaken exists in mounted game');
   assert.ok(await button('awaken').isHidden());
   await p.locator('#havocLoadout').tap();await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});await select.selectOption(school);await start(true);
   const rect=await button('awaken').boundingBox();assert.ok(rect&&rect.width>=44&&rect.height>=44&&rect.x+rect.width<=p.viewportSize().width);
   assert.match(await button('awaken').textContent(),new RegExp(name));
   async function touchAwaken(){
    await button('awaken').evaluate(el=>el.scrollIntoView({block:'nearest',behavior:'instant'}));await tap('awaken');
    await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   }
   await touchAwaken();assert.equal(await cue.textContent(),name+' · Awakened');assert.equal(await aura(),'0%');assert.equal(await hp(),100);
   await step(32);assert.equal(await board.getAttribute('data-awakening'),school);
   awakenedFrames.add(await board.evaluate(el=>el.toDataURL()));
   await touchAwaken();assert.equal(await cue.textContent(),name+' active · master ten arts for Stage II');assert.equal(await aura(),'0%');assert.equal(await board.getAttribute('data-p1-evolution'),'false','Early second activation cannot grant Stage II');
   await step(210);assert.match(await p.locator('#awakeMeter').textContent(),/Active/);
  }
  async function closeAwaken(){
   await p.keyboard.down('d');await until(async()=>await gap()<=19,'Approach with transformation',420);await p.keyboard.up('d');
  }
  await awakenSchool('fire','Inferno Form');await closeAwaken();await tap('quick');
  await until(async()=>await hp()===90,'Fire adds three actual melee damage');
  await awakenSchool('summoner','Astral Host');await closeAwaken();await tap('quick');
  await until(async()=>await hp()===93,'Summoner normal melee connects');
  await until(async()=>await hp()===89,'Delayed spirit hits for four, not on button input');
  await awakenSchool('necromancer','Revenant Crown');await closeAwaken();await tap('quick');await until(async()=>await hp()===93,'Necromancer melee connects');
  await step(280);assert.equal(await board.getAttribute('data-p2-pose'),'hit','Revenant prolongs real hit stun');
  await awakenSchool('dark','Void Shade');const beforeDash=await n('p1-x');await p.keyboard.down('a');await tap('dash');await p.keyboard.up('a');await step(155);
  assert.ok(await n('p1-x')<beforeDash-35,'Void Shade increases retreat dash distance');
  await awakenSchool('air','Tempest Form');await jump();await step(380);
  assert.ok(await n('p1-y')>=43,'Tempest makes the actual jump higher');
  await awakenSchool('earth','Titan Armor');await until(async()=>await ownHp()<100,'Rival hits Earth Armor',1800);
  assert.equal(await ownHp(),93,'Earth reduces a 10-damage sweep by 30 percent');
  await step(6200);assert.equal(await board.getAttribute('data-awakening'),null,'Aura expires after six seconds');
  assert.doesNotMatch(await p.locator('#awakeMeter').textContent(),/Active/);
  await awakenSchool('light','Radiant Aegis');
  await until(async()=>await read.getAttribute('data-read')==='low','Rival reveals a sweep',1400);
  await until(async()=>await board.getAttribute('data-p2-pose')==='wind','Sweep winds up');
  await p.keyboard.down('s');await step(16);await tap('guard');await p.keyboard.up('s');
  await until(async()=>await cue.textContent()==='Radiant Aegis · no chip','Early ordinary low guard blocks with no chip',350);assert.equal(await ownHp(),100);
  await awakenSchool('water','Leviathan Flow');await until(async()=>await ownHp()<100,'Rival hits Water form',1800);
  const damaged=await ownHp();await step(300);
  await closeAwaken();await tap('quick');await until(async()=>await hp()===93,'Water lands a clean hit',450);
  assert.equal(await ownHp(),damaged+3,'Leviathan Flow heals on actual melee contact');
  assert.equal(awakenedFrames.size,8,'Each school draws its distinctive aura');
  await start();assert.equal(await board.getAttribute('data-awakening'),null,'Reset clears awakening state');
  console.log('Havoc Awakening PASS: eight separate forms, aura cost, expiration, reset and school-specific movement/combat effects.');
  async function confirmTechnique(school,name){
   await p.reload();
   await p.locator('#havocLoadout').tap();await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});
   await select.selectOption(school);
   await start(true);
   assert.equal(await button('technique').getAttribute('data-arcane-ready'),null);
   await tap('low-strike');await step(215);
   assert.equal(await hp(),100,'Whiffed low does not connect');
   assert.equal(await button('technique').getAttribute('data-arcane-ready'),null,'Whiff does not unlock a link');
   await start();
   await p.keyboard.down('d');await until(async()=>await gap()<=20,'Approach for low confirm');await p.keyboard.up('d');
   await tap('low-strike');await until(async()=>await hp()===94,'Low strike lands');
   assert.notEqual(await button('technique').getAttribute('data-arcane-ready'),null);
   await tap('technique');assert.equal(await cue.textContent(),name+' · technique link','Cancel during recovery');
   assert.equal(await hp(),94,'Linked technique has a real wind-up');
  }
  await confirmTechnique('fire','Flashpoint');
  await until(async()=>/Flashpoint · High Kick: Rift Lift/.test(await cue.textContent()),'Flashpoint opens a genuine kick branch');
  assert.equal(await hp(),83);
  await tap('low-kick');await until(async()=>await cue.textContent()==='Rift Sweep · knockdown','Low Kick cashes out on the ground');
  assert.equal(await hp(),69);assert.equal(await p.locator('#combo').textContent(),'3');
  await confirmTechnique('fire','Flashpoint');
  await until(async()=>/Flashpoint · High Kick: Rift Lift/.test(await cue.textContent()),'Restart the branch');
  await tap('heavy');await until(async()=>await cue.textContent()==='Rift Lift · follow with High Strike','High Kick launches');
  await tap('quick');await until(async()=>/Air strike · High Kick/.test(await cue.textContent()),'Rift Lift extends into air');
  await tap('low-kick');await until(async()=>await cue.textContent()==='Crosswind · 5 hits','Fire cleanly links to a five-hit aerial finish');
  await confirmTechnique('air','Gale Step');
  await until(async()=>await cue.textContent()==='Gale Step · High Strike for Air Strike','Linked Air technique lifts the rival');
  await tap('quick');await until(async()=>/Air strike · High Kick/.test(await cue.textContent()),'Gale Step enables an air follow');
  await tap('heavy');await until(async()=>await cue.textContent()==='Skyfall · 4 hits','Gale Step skips straight to the air route');
  console.log('Havoc technique links PASS: no link on a miss; both Fire kick branches and the Air finisher connect.');
  async function makeRivalRead(lane){
   await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});await start(true);
   assert.ok(!(await read.getAttribute('data-read')).startsWith('adapt'));
   await p.keyboard.down('d');await until(async()=>await gap()<=20,'Reach neutral opener range');await p.keyboard.up('d');
   for(let i=0;i<3;i++){
    const health=await hp();await tap(lane==='high'?'quick':'low-strike');
    await until(async()=>await hp()<health,'Repeated opener '+(i+1)+' reaches rival',390);
    if(i<2){
     assert.ok(!(await read.getAttribute('data-read')).startsWith('adapt'),'No adaptation after fewer than three');
     await step(233);
    }
   }
   await until(async()=>await read.getAttribute('data-read')==='adapt-tell','Rival reads three completed openers',1500);
   assert.match(await read.textContent(),new RegExp(lane+' opener'));
   assert.ok(!(await board.getAttribute('data-p2-pose')).startsWith('guard'),'The tell comes before the guard');
   await until(async()=>await read.getAttribute('data-read')==='adapt-'+lane,'Rival commits to one guard',300);
  }
  await makeRivalRead('high');
  let before=await hp();
  await tap('quick');await until(async()=>await cue.textContent()==='Blocked · chip damage','Repeated high meets matching guard');
  assert.ok(await hp()>before-7&&await hp()<before);
  await makeRivalRead('low');
  before=await hp();
  await tap('quick');await until(async()=>await hp()===before-7,'Switching high beats the low guard');
  assert.notEqual(await cue.textContent(),'Blocked · chip damage');
  await start();
  assert.ok(!(await read.getAttribute('data-read')).startsWith('adapt'),'Match restart clears the read');
  console.log('Havoc rival PASS: tell, matching guard, opposite-lane damage, and clean restart.');
  const throwTarget=await button('throw').boundingBox();
  assert.ok(throwTarget&&throwTarget.width>=44&&throwTarget.height>=44&&throwTarget.x>=0&&throwTarget.x+throwTarget.width<=p.viewportSize().width,'Throw has a usable touch target');
  await tap('throw');assert.equal(await cue.textContent(),'Rift Throw · reach');
  assert.equal(await hp(),100,'Throw does not hit on input');
  await until(async()=>await cue.textContent()==='Rift Throw missed · too far','Long range throw fails');
  assert.equal(await hp(),100);
  await tap('throw');assert.equal(await cue.textContent(),'Rift Throw missed · too far','Throw has whiff recovery');
  for(const lane of ['high','low']){
   await makeRivalRead(lane);
   const health=await hp(),rivalX=await n('p2-x');
   await tap('throw');assert.equal(await cue.textContent(),'Rift Throw · reach');
   assert.equal(await hp(),health,'No instant throw damage');
   await until(async()=>await cue.textContent()==='Rift Throw · guard broken','Throw beats '+lane+' guard',350);
   assert.equal(await hp(),health-16);
   assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
   assert.ok(await n('p2-x')>rivalX+20,'Throw pushes the rival away');
  }
  console.log('Rift Throw PASS: separate touch input, whiff recovery, both guard lanes, full damage and knockdown.');

  await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});await start(true);
  const xBefore=await n('p1-x');
  await tap('guard');await step(16);
  assert.match(await button('dash').textContent(),/Guard Slip/);
  await tap('dash');assert.equal(await cue.textContent(),'Guard Slip · evade');
  assert.equal(await aura(),'42%');await step(250);
  assert.ok(await n('p1-x')<xBefore-8,'Guard Slip actually steps back');
  assert.doesNotMatch(await button('quick').textContent(),/Crescent Reversal/,'A slip without an attack opens no counter');
  await tap('guard');await step(16);await tap('dash');
  assert.equal(await cue.textContent(),'Guard Slip recovering');
  assert.equal(await aura(),'42%','Cooldown does not deduct Aura twice');
  await start();
  await until(async()=>await read.getAttribute('data-read')==='low','Rival reveals a real sweep',2000);
  await until(async()=>await board.getAttribute('data-p2-pose')==='wind','Rival starts sweep windup',420);
  await step(96);await tap('guard');await tap('dash');
  assert.equal(await aura(),'42%');
  await until(async()=>await cue.textContent()==='Guard Slip · counter open','Timed slip evades a real sweep',180);
  assert.equal(await ownHp(),100);
  assert.equal(await hp(),100,'Guard Slip itself does not attack');
  assert.match(await button('quick').textContent(),/Crescent Reversal/);
  await tap('quick');await until(async()=>await cue.textContent()==='Crescent Reversal · follow with High Strike','Slip gives a counter launch');
  await tap('quick');await until(async()=>/Air strike · High Kick/.test(await cue.textContent()),'Air follow-up');
  await tap('heavy');await until(async()=>await cue.textContent()==='Skyfall · 3 hits','Slip flows into a three-hit counter');
  console.log('Guard Slip PASS: paid backstep, no free opening, cooldown, actual sweep evade, and counter combo.');
  async function styleStart(id,close=true){
   await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});
   await p.locator('#fighterA').selectOption(id);await start(true);
   if(close){
    await p.keyboard.down('d');await until(async()=>await gap()<=19,'Approach with '+id,440);await p.keyboard.up('d');
   }
  }
  await styleStart('style:flash',false);
  await tap('quick');await until(async()=>await cue.textContent()==='Out of range','Flash opener misses at long range');
  assert.doesNotMatch(await button('low-kick').textContent(),/Slip Cut/);
  await styleStart('style:flash');
  await tap('quick');await until(async()=>await hp()===93,'Flash opens with quick strike');
  await tap('low-kick');await until(async()=>await cue.textContent()==='Slip Cut · High Strike for Flash Return','Slip Cut confirms');assert.equal(await hp(),85);
  const flashX=await n('p1-x');await tap('quick');await step(112);assert.ok(await n('p1-x')<flashX-10,'Flash first steps back before it can return');
  await until(async()=>await cue.textContent()==='Flash Return · knockdown','Flash Return closes the three-hit chain',400);
  assert.equal(await hp(),73);assert.equal(await p.locator('#combo').textContent(),'3');assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
  await styleStart('style:iron');
  await p.keyboard.down('d');await tap('heavy');await p.keyboard.up('d');
  assert.equal(await cue.textContent(),'Iron Break startup');assert.equal(await aura(),'30%');
  await until(async()=>await cue.textContent()==='Iron Break · Low Kick for Orbit Slam','Iron Break confirms',500);
  assert.equal(await hp(),83);assert.match(await button('low-kick').textContent(),/Orbit Slam/);
  await tap('low-kick');await until(async()=>await cue.textContent()==='Orbit Slam · knockdown','Orbit Slam lands',400);
  assert.equal(await hp(),65);assert.equal(await board.getAttribute('data-p2-pose'),'knockdown');
  await styleStart('style:comet');
  await tap('low-strike');await until(async()=>await hp()===94,'Comet opens low');assert.match(await button('heavy').textContent(),/Comet Rise/);
  await tap('heavy');await until(async()=>await cue.textContent()==='Comet Rise · follow with High Strike','Comet launches');
  assert.equal(await hp(),80);await tap('quick');
  await until(async()=>/High Kick: Comet Crash/.test(await cue.textContent()),'Comet opens the aerial finisher');
  const highY=await n('p2-y');assert.ok(highY>12,'Comet carries the rival high into the air');
  await tap('heavy');await until(async()=>await cue.textContent()==='Comet Crash · 4 hits','Comet Crash connects',400);
  assert.equal(await hp(),55);await step(160);assert.ok(await n('p2-y')<highY,'Comet Crash drives the rival down');
  console.log('Havoc distinctive styles PASS: Flash retreat and return, Iron guard breaker to slam, Comet aerial rise and crash.');

  console.log('Havoc techniques PASS: all eight touch casts fit, spend Aura once, and leave the signature cooldown alone.');
  await start();await p.locator('#havocPause').tap();await p.locator('#havocExit').tap();
  assert.ok(await p.locator('.rs-side').isVisible(),'Exit returns to the original dojo and loadout');
  assert.ok(await p.locator('#mode').isEnabled());assert.ok(await p.locator('#quickHavoc').isVisible());
  assert.ok(await button('ultimate').isHidden());assert.ok(await p.locator('#havocBattleMenu').isHidden());
  await start(true);assert.ok(await p.locator('#havocBattleHead').isVisible(),'Reenter reuses the same battle screen');
  console.log('Havoc cockpit PASS: all controls visible, hit testable, nonoverlapping; Pause, Resume and Exit work.');
  await p.reload();
  await p.locator('#mode').selectOption('training');
  assert.ok(await p.locator('#difficulty option[value="5"]').isDisabled());
  assert.ok(await p.locator('#quickHavoc').isHidden());
  assert.ok(await button('throw').isHidden());
  assert.ok(await button('ultimate').isHidden());
  assert.ok(await button('awaken').isHidden());
  console.log('Samurai Havoc PASS: opening Cinder Rush, real air dash limit, touch approach complete Skyfall chain, breakable gates, and Crescent Reversal into Crosswind.');
 }finally{await p.close();}
}
