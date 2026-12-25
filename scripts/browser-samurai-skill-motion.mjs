import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {arsenalArt} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {motionDuration} from '../apps/web/src/pages/games/samurai-skill-motion.ts';
import {puppetTier} from '../apps/web/src/pages/games/samurai-puppets.ts';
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
  const summons=school==='necromancer'?puppetTier(slot):0;
  if(summons){
   // The summon is a separate, real damage source during the learned
   // motion window. Account for each visible blade's strike edge and each
   // uniquely confirmed cast pulse, instead of assuming only the cast can hit.
   const contacts=new Set();let previous=[],bladeHits=0;
   for(let elapsed=0;elapsed<duration+100;elapsed+=16){
    await step(Math.min(16,duration+100-elapsed));
    const evidence=await board.evaluate(e=>({contacts:JSON.parse(e.dataset.artContacts||'[]'),puppets:JSON.parse(e.dataset.puppets||'[]')}));
    const direct=evidence.contacts.filter(x=>x[0]===school&&x[1]===slot&&x[6]===true).map(x=>x[2]);
    assert.equal(direct.length,new Set(direct).size,plan.name+' duplicate resolved pulse');
    for(const index of direct){assert.ok(Number.isInteger(index)&&index>=0&&index<plan.pulses.length);contacts.add(index);}
    const squad=evidence.puppets.find(x=>x[0]===0);assert.equal(squad?.[1],summons,plan.name+' summoned squad exists');
    const current=squad[3].map(x=>x[2]);
    bladeHits+=current.filter((hit,i)=>hit&&!previous[i]).length;previous=current;
   }
   assert.ok(contacts.size>0,plan.name+' original cast must connect');
   const directDamage=[...contacts].reduce((sum,index)=>sum+plan.pulses[index].damage,0);
   const bladeDamage=bladeHits*(summons===4?3:2);
   assert.equal(before-await health(),directDamage+bladeDamage,plan.name+' each actual cast pulse and independent puppet strike applies exactly once');
   console.log('SUMMON_MOTION_CONTACT_PASS',plan.name,'direct pulses',contacts.size,'direct damage',directDamage,'puppet hits',bladeHits,'puppet damage',bladeDamage);
  }else{
   await step(duration+100);
   assert.ok(before-await health()<=plan.pulses.reduce((sum,pulse)=>sum+pulse.damage,0),school+' '+plan.name+' pulse cannot apply twice');
  }
  assert.ok(await health()<before,school+' '+slot+' '+plan.name+' no real damage; cue '+await p.locator('#fightCue').textContent()+' gap '+await gap());
  console.log('BROWSER_MOTION_DAMAGE_PASS',school,slot,plan.name,'damage',before-await health());
  await click('#havocPause');await click('#havocExit');await p.clock.resume();
 }
 assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
