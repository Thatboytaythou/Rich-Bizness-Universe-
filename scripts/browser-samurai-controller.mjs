import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {FUSION_SCHOOLS,fusionPlan} from '../apps/web/src/pages/games/samurai-fusions.ts';
export async function testSamuraiController(ctx,origin){
 const p=await ctx.newPage();
 try{
  // A synthetic standard-mapped device exercises the actual Gamepad API
  // polling, edge detection and combat commands, not direct calls to runtime.
  await p.addInitScript(()=>{
   window.__padFixture={x:0,y:0,pressed:[]};
   Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>{
    const f=window.__padFixture;return [{index:0,id:'Standard controller fixture',connected:true,mapping:'standard',axes:[f.x,f.y,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:f.pressed.includes(i),touched:f.pressed.includes(i),value:f.pressed.includes(i)?1:0}))},null,null,null];
   }});
  });
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('earth');await p.locator('#accuracyPose').selectOption('stand');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
  const pad=(pressed=[],x=0,y=0)=>p.evaluate(f=>window.__padFixture=f,{pressed,x,y});
  const board=p.locator('#fightCanvas'),x=()=>board.getAttribute('data-p1-x').then(Number),y=()=>board.getAttribute('data-p1-y').then(Number);
  const hp=()=>p.locator('#p2Life').evaluate(e=>parseFloat(e.style.width)),aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
  const press=async buttons=>{await pad(buttons);await step(32);await pad();await step(16);};
  await click('#start');await step(48);assert.match(await p.locator('#padStatus').textContent(),/Standard controller connected/);
  const beforeX=await x();await pad([],0.1);await step(160);assert.equal(await x(),beforeX,'Stick deadzone prevents drift');
  await pad([],1);for(let t=0;t<1900;t+=16){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=22)break;await step(16);}await pad();await step(32);
  assert.ok(await x()>beforeX+80,'Standard joystick physically approaches target');const stopped=await x();await step(200);assert.equal(await x(),stopped,'Releasing joystick stops movement');
  const damageBefore=await hp();await pad([3]);await step(160);assert.ok(await hp()<damageBefore,'Triangle triggers real high attack damage');const damaged=await hp();await step(650);assert.equal(await hp(),damaged,'Held attack does not repeatedly fire');await pad();await step(32);
  await press([4]);assert.match(await p.locator('#fightCue').textContent(),/High guard/);await step(400);
  await press([12]);await step(80);assert.ok(await y()>0,'D-pad up jumps');await step(700);
  await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await press([4,10]);assert.equal(await p.locator('#techniqueName').textContent(),activeSkill('earth',1023,0).name);assert.equal(await aura(),100);
  const catalyst=FUSION_SCHOOLS.filter(x=>x!=='earth')[1],plan=fusionPlan('earth',catalyst);
  await press([4,5]);assert.equal(await p.locator('#quickFusionName').textContent(),plan.name);assert.equal(await aura(),100);
  const prior=await hp();await press([4,7]);assert.equal(await aura(),100-plan.cost,'Simultaneous L1/R2 spends the actual fusion cost, without accidental guard recovery');
  await step(plan.pulses.at(-1).delay+96);assert.ok(await hp()<prior,'Real controller fusion hits');
  assert.equal(await board.getAttribute('data-fusion-ready'),'true');
  await press([1]);await step(400);assert.equal(await board.getAttribute('data-fusion-ready'),'false','Controller high kick executes manual fusion finisher');
  console.log('SAMURAI_CONTROLLER_PASS standard stick, release/deadzone, face attack, guard, jump, three L1 elemental chords and real fusion finisher');
 }finally{await p.close();}
}
