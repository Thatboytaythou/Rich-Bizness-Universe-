import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
export async function testSamuraiBufferedPowers(ctx,origin){
 const p=await ctx.newPage();
 try{
 await p.addInitScript(()=>{Math.random=()=>.5;});await p.setViewportSize({width:320,height:568});
 const click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas'),cue=p.locator('#fightCue');
 const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow'))),aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
 const gap=()=>board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X)),tech=p.locator('[data-action=technique]');
 const tap=async kind=>{const b=await p.locator('[data-action='+kind+']').boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
 let step;
 const until=async(fn,condition,ms=680)=>{for(let t=0;t<ms;t+=16){const v=await fn();if(condition(v))return v;await step(16);}const v=await fn();assert.ok(condition(v),JSON.stringify(v)+' / '+await cue.textContent());return v;};
 async function prep(stance='stand',distance=21,fighter){
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption('fire');if(fighter)await p.locator('#fighterA').selectOption(fighter);await p.locator('#accuracyPose').selectOption(stance);
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+250));step=p.clock.runFor.bind(p.clock);
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await p.locator('#activeSkillSlot').selectOption('6');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await p.keyboard.down('d');for(let i=0;i<120&&(await gap())>distance;i++)await step(16);await p.keyboard.up('d');
  assert.ok(await gap()<=distance&&await gap()>distance-3);
 }
 await prep();await tap('quick');await tap('technique');
 assert.equal(await hp(),100);assert.equal(await aura(),100);assert.equal(await tech.getAttribute('data-buffered-strike'),'');
 // Changes after the initial tap cannot replace the exact scheduled art.
 await tap('ultimate');await p.keyboard.press(']');await tap('low-strike');
 const first=await until(hp,n=>n<100);assert.equal(first,93);
 const art=activeSkill('fire',1023,6);
 await until(aura,n=>n===100-art.cost);assert.equal(await tech.getAttribute('data-buffered-strike'),null);
 await until(hp,n=>n<first,620);assert.match(await board.getAttribute('data-element-fx'),/fire/);
 await step(1200);assert.equal(await aura(),100-art.cost,'Only one buffered power is paid');
 console.log('BUFFERED_POWER_PASS clean high strike into actual Fireball, single cost and fixed art');
 await prep('high');await tap('quick');await tap('technique');assert.equal(await tech.getAttribute('data-buffered-strike'),'');
 await until(()=>cue.textContent(),x=>x==='Blocked · chip damage');await step(600);assert.equal(await hp(),97);assert.equal(await aura(),100);assert.equal(await tech.getAttribute('data-buffered-strike'),null);
 await prep('stand',64);await tap('quick');await tap('technique');await until(()=>cue.textContent(),x=>x==='Out of range');await step(600);assert.equal(await hp(),100);assert.equal(await aura(),100);
 await prep();await tap('quick');await tap('technique');await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await until(hp,n=>n<100);await step(600);assert.equal(await hp(),93);assert.equal(await aura(),100);
 await prep();await tap('quick');await tap('low-strike');await tap('technique');assert.equal(await tech.getAttribute('data-buffered-strike'),null);await until(hp,n=>n===87);await step(600);assert.equal(await hp(),87);assert.equal(await aura(),100);
 console.log('BUFFERED_POWER_SAFETY_PASS block, whiff, blur and melee-slot ownership never cast or spend Aura');
 await prep('stand',21,'element:fire');await p.keyboard.down('d');await tap('quick');await p.keyboard.up('d');await until(()=>board.getAttribute('data-p1-wind'),v=>v==='ember-draw',64);
 await tap('technique');assert.equal(await tech.getAttribute('data-buffered-strike'),'');
 await until(hp,n=>n===91);await until(aura,n=>n===100-art.cost);await until(hp,n=>n<91);
 console.log('BUFFERED_FAMILY_POWER_PASS Ashton Ember Draw into Fireball without replacing his signature chain');
 }finally{await p.close();}
}
