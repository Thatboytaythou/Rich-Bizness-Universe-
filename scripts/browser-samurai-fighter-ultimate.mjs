import assert from 'node:assert/strict';
import {starter,challenger,stylePresets,elementalPresets} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {fighterUltimate} from '../apps/web/src/pages/games/samurai-fighter-ultimate.ts';
import {FINISHER_WINDOW} from '../apps/web/src/pages/games/samurai-cinematic-finisher.ts';
export async function testFighterUltimate(ctx,origin,artifacts){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const ids=[starter,challenger,...stylePresets,...elementalPresets],frames=new Set();
 try{
  for(const fighter of ids){
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#fighterA').selectOption(fighter.id);await p.locator('#fighterB').selectOption('rival');
   await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   const sig=fighterUltimate(fighter);
   assert.equal(await board.getAttribute('data-p1-fighter'),fighter.id);
   const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
   await p.evaluate(()=>document.activeElement.blur());
   await p.keyboard.down('d');for(let i=0;i<140;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=20)break;await step(16);}await p.keyboard.up('d');
   await p.locator('[data-action=ultimate]').tap();
   await step(48);assert.equal(await board.getAttribute('data-p1-ultimate-rig'),sig.motif);assert.equal(await hp(),100,'No damage on startup');
   let last;
   for(let i=0;i<50;i++){await step(16);last=JSON.parse(await board.getAttribute('data-fighter-finishers'));if(last[0]?.[3]===2)break;}
   assert.deepEqual(last[0],[0,sig.name,sig.motif,2,37],fighter.id+' exact authored finisher and real receipt');
   assert.equal(await hp(),63,'Identical real elemental damage across roster');
   const endPose=await board.getAttribute('data-p2-pose'),endY=Number(await board.getAttribute('data-p2-y'));
   if(sig.lift)assert.ok(endY>0,'Real lift on final confirm');if(sig.slam)assert.equal(endPose,'knockdown','Real knockdown on final confirm');
   await step(96);frames.add(await board.evaluate(e=>e.toDataURL()));
   if(artifacts&&fighter.id.startsWith('element:'))await p.screenshot({path:artifacts+'/fighter-ultimate-'+fighter.id.slice(8)+'.png'});
   await step(FINISHER_WINDOW+180);assert.deepEqual(JSON.parse(await board.getAttribute('data-fighter-finishers')),[]);
   console.log('FIGHTER_ULTIMATE_BROWSER_PASS',fighter.name,sig.motif,2,37,'pose',endPose,'height',endY);
   await p.clock.resume();
  }
  assert.equal(frames.size,13,'Unique actual canvas frames');assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
