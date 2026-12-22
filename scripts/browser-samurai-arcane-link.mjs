import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiArcaneLink(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('fire');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const aura=()=>p.locator('#aura1').evaluate(el=>el.style.width);
  const special=p.locator('[data-action=special]'),low=p.locator('[data-action=low-strike]');
  const ready=()=>special.getAttribute('data-arcane-ready');
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  async function prep(stance,fill=true){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>23;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok(await gap()<=24);
   if(fill)await tapBattleSetting(p,'#fillAura');
  }
  async function until(label,ms){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  await prep('stand');
  await low.tap();await until('Low strike hit',160);
  assert.equal(await ready(),'');assert.equal(await aura(),'100%');
  await special.tap();await until('Arcane Link · Cinder Rush',48);
  assert.equal(await aura(),'40%');assert.equal(await ready(),null);
  await until('Arcane Link hit · 2 hits',170);assert.equal(await hp(),'78');
  await step(510);assert.equal(await hp(),'72');
  assert.equal(await p.locator('#combo').textContent(),'2','Delayed embers are not additional link hits');
  await prep('low');
  await low.tap();await until('Blocked · chip damage',160);
  assert.equal(await ready(),null);await special.tap();await step(70);
  assert.equal(await aura(),'100%','Blocked opening cannot break recovery or spend Aura');
  await prep('stand',false);
  await low.tap();await until('Low strike hit',160);
  assert.equal(await ready(),null);await special.tap();
  await until('Build 60 Aura for Arcane Link',40);assert.equal(await aura(),'14%');
  await prep('stand');
  await low.tap();await until('Low strike hit',160);await step(194);
  assert.equal(await ready(),null);await special.tap();
  assert.notEqual(await cue.textContent(),'Arcane Link · Cinder Rush');
  console.log('Samurai Arcane Link PASS: clean touch confirm, actual power and Aura, block rejection, low Aura and expiry.');
 }finally{await p.close();}
}
