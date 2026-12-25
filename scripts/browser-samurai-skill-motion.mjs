import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {arsenalArt} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {motionDuration} from '../apps/web/src/pages/games/samurai-skill-motion.ts';
// All non-arsenal learned attack nodes must affect real rival health, not just
// change a label or emit a visual. Run through touch controls and actual arena.
export async function testSamuraiSkillMotion(ctx,origin,schools=Object.keys(disciplines)){
 const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
 for(const school of schools)for(let slot=0;slot<10;slot++){
  if(arsenalArt(school,slot))continue;
  const plan=activeSkill(school,1023,slot);if(!plan.pulses.length)continue;
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+400));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click());
  await p.locator('#mode').selectOption('training');await p.locator('#discipline').selectOption(school);
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');
  await p.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  const board=p.locator('#fightCanvas'),health=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  await p.keyboard.down('d');await step(750);for(let t=0;t<2800&&(await gap())>21;t+=32)await step(32);await p.keyboard.up('d');
  assert.ok(await gap()<=24,school+' '+plan.name+' target position');
  const before=await health(),energy=await aura();
  await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
  assert.equal(await p.locator('#techniqueName').textContent(),plan.name);
  assert.equal(await aura(),energy-plan.cost);
  assert.equal(await health(),before,plan.name+' no instant damage');
  await step(32);assert.ok((await board.getAttribute('data-art-fx')).includes(school+':'+slot+':cast'));
  const duration=motionDuration(school,slot,plan);
  await step(duration+100);
  assert.ok(await health()<before,school+' '+slot+' '+plan.name+' no real damage; cue '+await p.locator('#fightCue').textContent()+' gap '+await gap());
  assert.ok(before-await health()<=plan.pulses.reduce((sum,pulse)=>sum+pulse.damage,0),school+' '+plan.name+' pulse cannot apply twice');
  console.log('BROWSER_MOTION_DAMAGE_PASS',school,slot,plan.name,'damage',before-await health());
  await click('#havocPause');await click('#havocExit');await p.clock.resume();
 }
 assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
