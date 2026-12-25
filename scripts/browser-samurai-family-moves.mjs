import assert from 'node:assert/strict';
import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';

export async function testSamuraiFamilyMoves(ctx,origin,artifacts){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').waitFor({state:'attached'});
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const attr=name=>board.getAttribute('data-'+name),hp=()=>p.locator('#p2Life').evaluate(el=>Number(el.parentElement.getAttribute('aria-valuenow'))),
   ownHp=()=>p.locator('#p1Life').evaluate(el=>Number(el.parentElement.getAttribute('aria-valuenow'))),
   aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width)),
   gap=async()=>Math.abs(Number(await attr('p1-x'))-Number(await attr('p2-x'))),
   image=()=>board.evaluate(e=>e.toDataURL());
  const tap=kind=>p.locator('[data-action='+kind+']').tap({force:true});
  async function until(check,label,ms=600){
   for(let t=0;t<ms;t+=16){if(await check())return;await step(16);}
   assert.ok(await check(),label+' | '+await cue.textContent()+' | pose '+await attr('p1-pose')+' | gap '+await gap());
  }
  const caption=action=>p.locator('[data-action='+action+'] span').textContent();
  async function prep(id,stance='stand',close=true){
   await selectBattleSetting(p,'#fighterA',id);await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);assert.equal(await attr('p1-fighter'),id);
   if(close){await p.keyboard.down('d');await until(async()=>await gap()<=22,'Approach',2400);await p.keyboard.up('d');}
  }
  async function move(action,variant,expectName,expectedDamage,axis){
   const before=await hp();
   if(axis)await p.keyboard.down(axis);
   await tap(action);if(axis)await p.keyboard.up(axis);
   // Input may wait through the existing 42 ms chain confirm. It cannot
   // spend target health before the real windup reaches its contact.
   await until(async()=>await attr('p1-wind')===variant,'Windup '+variant,200);
   const wind=await image();assert.equal(await hp(),before,'No pre-contact damage');
   await until(async()=>await attr('p1-pose')===variant,'Contact '+variant,400);
   assert.equal(await hp(),before-expectedDamage);
   assert.match(await cue.textContent(),new RegExp(expectName));
   assert.notEqual(await image(),wind,'Visible startup and contact frames differ');
   if(artifacts)await p.screenshot({path:artifacts+'/'+variant+'.png'});
  }
  // Ashton: advancing sword cut, buffered low blade, and normal launch retained.
  await prep('element:fire');
  await move('quick','ember-draw','Ember Draw',9,'d');
  assert.equal(await caption('low-strike'),'Flame Cleave');
  await move('low-strike','flame-cleave','Flame Cleave',13);
  await tap('heavy');await until(async()=>Number(await attr('p2-y'))>1,'Ashton ordinary launcher follows Flame Cleave',400);
  assert.equal(await hp(),65);
  await prep('element:fire','duck');
  await p.keyboard.down('d');await tap('quick');await p.keyboard.up('d');
  await until(async()=>await cue.textContent()==='Ducked the high attack','High move can be ducked');
  assert.equal(await hp(),100);assert.notEqual(await caption('low-strike'),'Flame Cleave');
  await prep('element:fire','stand',false);
  await p.keyboard.down('d');await tap('quick');await p.keyboard.up('d');
  await until(async()=>await cue.textContent()==='Out of range','Real range check');
  assert.equal(await hp(),100);
  console.log('FAMILY_ASHTON_PASS real high-low blade chain, launcher, duck and range miss');

  // Avia: physical launch, faster aerial punches, then a real descending kick.
  await prep('element:air');
  await tap('low-strike');await until(async()=>await hp()===94,'Low opener');
  await tap('heavy');await until(async()=>Number(await attr('p2-y'))>1,'Launch');
  const preGale=await hp();
  await move('quick','gale-rush','Gale Rush',10);
  assert.equal(await hp(),preGale-10);
  assert.equal(await caption('heavy'),'Typhoon Drop');
  assert.equal(await caption('low-kick'),'Crosswind');
  await move('heavy','typhoon-drop','Typhoon Drop',19);
  await step(220);assert.equal(Number(await attr('p2-y')),0,'Typhoon slams the opponent down');
  console.log('FAMILY_AVIA_PASS visible launch, air rush and heavy slam damage');

  // Reagan: paid staff and spirit collision, then real upward staff follow.
  await prep('element:summoner');
  await tap('quick');await until(async()=>await hp()===93,'Earn Aura from strikes');await step(390);
  await tap('quick');await until(async()=>await hp()===86,'Earn Aura from second strike');await step(390);
  const beforeAura=await aura(),beforeSpirit=await hp();
  assert.ok(beforeAura>=18);
  await p.keyboard.down('a');await tap('heavy');await p.keyboard.up('a');
  await until(async()=>await attr('p1-wind')==='spirit-clash','Spirit Clash committed');
  assert.equal(await aura(),beforeAura-18);assert.equal(await hp(),beforeSpirit);
  const spiritWind=await image();
  await until(async()=>await attr('p1-pose')==='spirit-clash','Spirit Clash contact');
  assert.equal(await hp(),beforeSpirit-15);assert.notEqual(await image(),spiritWind);
  assert.equal(await caption('quick'),'Astral Echo');
  assert.match(await attr('element-fx'),/summoner/);
  if(artifacts)await p.screenshot({path:artifacts+'/spirit-clash.png'});
  await move('quick','astral-echo','Astral Echo',12);
  assert.ok(Number(await attr('p2-y'))>0);console.log('FAMILY_REAGAN_PASS earned Aura, spirit impact, upward staff combo');
  await prep('element:summoner','high');
  await p.keyboard.down('a');await tap('heavy');await p.keyboard.up('a');
  await until(async()=>await attr('p1-wind')==='heavy','No Aura falls back to ordinary kick');
  assert.notEqual(await attr('p1-wind'),'spirit-clash');

  // Jadah: a timed low Perfect Guard opens the signature riposte on the
  // actual Havoc rival; its real confirmation permits an aerial lift.
  await p.clock.resume();await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.locator('#fighterA').selectOption('element:water');await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
  await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#quickHavoc').click();});await step(48);
  const read=p.locator('#roundRead');
  await until(async()=>await read.getAttribute('data-read')==='low','Low sweep tell',1600);
  await until(async()=>await attr('p2-pose')==='wind','Sweep startup',440);
  await step(104);await p.keyboard.down('s');await step(16);await tap('guard');await p.keyboard.up('s');
  await until(async()=>await cue.textContent()==='Perfect guard · +12 Aura','Perfect low guard',270);
  assert.equal(await ownHp(),100);assert.equal(await hp(),100);assert.equal(await caption('low-strike'),'Tide Riposte');
  await move('low-strike','tide-riposte','Tide Riposte',11);
  await move('quick','undertow-lift','Undertow Lift',14);
  assert.ok(Number(await attr('p2-y'))>0);
  console.log('FAMILY_JADAH_PASS actual timed guard, low riposte, airborne lift damage');
 }finally{await p.close();}
}
