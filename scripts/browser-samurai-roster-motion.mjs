import assert from 'node:assert/strict';
import {starter,challenger,stylePresets,elementalPresets} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
export async function testSamuraiRosterMotion(ctx,origin){
 const p=await ctx.newPage();
 const roster=[starter,challenger,...stylePresets,...elementalPresets];
 try{
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#mode').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
  const read=()=>board.evaluate(c=>({pose:c.dataset.p1Pose,x:+c.dataset.p1X,y:+c.dataset.p1Y,foot:c.dataset.p1Footwork,png:c.toDataURL()}));
  const frames={idle:new Set(),guard:new Set(),jump:new Set(),flight:new Set(),walk:new Set()};
  for(const profile of roster){
   await p.locator('#mode').selectOption('training');await p.locator('#fighterA').selectOption(profile.id);
   await click('#start');await step(48);
   await click('#havocPause');await click('#battleSetup');await p.locator('#sparring').uncheck();await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(96);
   await p.evaluate(()=>document.activeElement.blur());
   const idle=await read();frames.idle.add(idle.png);
   await p.locator('[data-action=guard]').tap({force:true});await step(48);const guard=await read();assert.equal(guard.pose,'guard',profile.name);frames.guard.add(guard.png);assert.notEqual(guard.png,idle.png);
   await step(450);await p.keyboard.down('d');await step(192);const walk=await read();await p.keyboard.up('d');assert.equal(walk.pose,'walk',profile.name);assert.ok(walk.x>idle.x&&walk.foot);frames.walk.add(walk.png);
   await step(80);await p.keyboard.press('w');await step(112);const jump=await read();assert.ok(jump.y>0&&jump.pose==='jump',profile.name+' '+JSON.stringify({y:jump.y,pose:jump.pose}));frames.jump.add(jump.png);
   await step(800);await p.locator('[data-action=flight]').tap({force:true});await step(128);const flight=await read();assert.ok(flight.y>0&&flight.pose==='flight',profile.name+' '+JSON.stringify({y:flight.y,pose:flight.pose}));frames.flight.add(flight.png);
   await click('#havocPause');await click('#havocExit');await step(48);
  }
  for(const [pose,set] of Object.entries(frames))assert.equal(set.size,13,pose+' has 13 distinct rendered frames');
  console.log('SAMURAI_ROSTER_MOTION_BROWSER_PASS 13 fighters × 5 actual arena movement states; real guard, walk, jump, flight inputs');
 }finally{await p.close();}
}
