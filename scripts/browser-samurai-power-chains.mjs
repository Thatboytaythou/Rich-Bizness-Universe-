import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {selectBattleSetting,tapBattleSetting} from './browser-samurai-battle-ui.mjs';
import {havocAwakenings} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
export async function testSamuraiPowerChains(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.addInitScript(()=>{Math.random=()=>.5;});await p.setViewportSize({width:320,height:568});await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),rail=p.locator('#quickArtCast'),tech=p.locator('[data-action=technique]');
  const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow'))),aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width)),click=id=>p.locator(id).evaluate(e=>e.click());
  const wait=async(fn,match,ms=380)=>{for(let t=0;t<ms;t+=16){const x=await fn();if(match(x))return x;await step(16);}const x=await fn();assert.ok(match(x),String(x)+' / '+await cue.textContent());return x;};
  const setup=async(school,slot,stance='stand',gap=21)=>{
   await p.reload();await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption(stance);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));await click('#start');await step(48);
   await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await p.locator('#activeSkillSlot').selectOption(String(slot));await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   await p.keyboard.down('d');for(let i=0;i<100;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=gap)break;await step(16);}await p.keyboard.up('d');
  };
  const tap=kind=>p.locator('[data-action='+kind+']').tap();
  const elbow=async()=>{await tap('low-strike');const first=await wait(hp,n=>n<100);await tap('quick');const second=await wait(hp,n=>n<first);assert.equal(await board.getAttribute('data-p1-pose'),'rift-elbow');assert.ok(first-second>=9);return second;};
  for(const [school,index] of [['earth',5],['water',1],['air',1],['fire',0],['light',1],['dark',5],['necromancer',2],['summoner',2]]){
   await setup(school,index-1);await elbow();
   const art=activeSkill(school,1023,index),before=await aura(),life=await hp();
   assert.ok(await rail.getAttribute('data-power-link')!==null,'Confirmed attack highlights the direct art');
   assert.equal(await p.locator('#quickArtName').textContent(),art.name);
   await rail.tap();assert.equal(await aura(),before-art.cost,'Actual art cost spent exactly once');
   assert.match(await cue.textContent(),/technique link/);
   await wait(hp,n=>n<life,480);assert.ok(await p.locator('#skillDeck').isHidden(),'No separate menu');
   assert.ok((await board.getAttribute('data-element-fx')).includes(school));
   assert.equal(await rail.getAttribute('data-power-link'),null,'Elemental art consumed the melee cancel');
   console.log('MELEE_ART_CHAIN_PASS',school,art.name,life-await hp(),'actual damage');
  }
  await setup('fire',-1);let life=await elbow();const before=await aura();await tap('special');assert.ok(await aura()<before);assert.match(await cue.textContent(),/^Arcane Link/);await wait(hp,n=>n<life);
  await setup('fire',-1);life=await elbow();await tap('ultimate');assert.equal(await aura(),20);await wait(hp,n=>n<life,520);
  await setup('fire',-1);life=await elbow();await p.locator('#quickFusionCast').tap();assert.ok(await aura()<100);await wait(hp,n=>n<life,520);
  await setup('fire',-1);await elbow();await tap('awaken');assert.equal(await aura(),40);assert.match(await cue.textContent(),new RegExp(havocAwakenings.fire.name));await wait(()=>board.getAttribute('data-p1-awake'),x=>x==='fire');
  await setup('water',4);await elbow();const pos=Number(await board.getAttribute('data-p1-x'));await rail.tap();assert.equal(await aura(),82);await step(150);assert.ok(Number(await board.getAttribute('data-p1-x'))<pos-10,'Defensive Clear Channel physically retreats');
  await setup('fire',-1);await tap('quick');life=await wait(hp,n=>n<100);assert.ok(await tech.getAttribute('data-power-link')!==null);await tap('technique');assert.equal(await aura(),70);await wait(hp,n=>n<life);
  await setup('fire',-1);await elbow();await step(390);assert.equal(await tech.getAttribute('data-power-link'),null,'Expired elbow cannot remain a cancel');
  await setup('fire',-1,'low');await tap('low-strike');await wait(()=>cue.textContent(),x=>x==='Blocked · chip damage');assert.equal(await tech.getAttribute('data-power-link'),null);await tap('technique');assert.equal(await aura(),100);
  await setup('fire',-1,'stand',65);await tap('quick');await wait(()=>cue.textContent(),x=>x==='Out of range');assert.equal(await tech.getAttribute('data-power-link'),null);await tap('technique');assert.equal(await aura(),100);
  console.log('MELEE_POWER_CHAIN_PASS signature, ultimate, fusion, awakening, defensive movement, block and whiff rejection');
 }finally{await p.close();}
}
