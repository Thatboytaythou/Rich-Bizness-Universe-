import assert from 'node:assert/strict';
import {styles,forms} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {arsenalArt} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {motionDuration} from '../apps/web/src/pages/games/samurai-skill-motion.ts';
import {learnedCast} from '../apps/web/src/pages/games/samurai-cast-choreography.ts';
export async function testSamuraiCombatFramework(ctx,origin,artifacts){
 const cases=Object.keys(styles).flatMap(style=>forms.map(form=>({id:'framework-'+style+'-'+form.replaceAll(' ','-'),name:style+' '+form,style,form,palette:'mint',appearance:'original'})));
 const schools=Object.keys(disciplines),p=await ctx.newPage(),errors=[],frames=new Set();
 p.on('pageerror',e=>errors.push(e.message));
 // Real saved fighter format; choose each via the actual roster. No runtime
 // state injection, health edits, bypassed unlocks or synthetic damage.
 await p.addInitScript(cases=>{window.__rbFrameworkPriorRoster=localStorage.getItem('rb-samurai-pixel-roster-v1');localStorage.setItem('rb-samurai-pixel-roster-v1',JSON.stringify(cases));},cases);
 try{
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
  const health=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
  const gap=()=>board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X));
  const png=()=>board.evaluate(e=>e.toDataURL());
  for(let i=0;i<cases.length;i++){
   const profile=cases[i],school=schools[i%schools.length];
   const slot=Array.from({length:10},(_,n)=>n).find(n=>!arsenalArt(school,n)&&activeSkill(school,1023,n).pulses.length);
   const plan=activeSkill(school,1023,slot);
   await p.locator('#mode').selectOption('training');await p.locator('#fighterA').selectOption(profile.id);await p.locator('#discipline').selectOption(school);
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await p.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   assert.equal(await board.getAttribute('data-p1-style'),profile.style);assert.equal(await board.getAttribute('data-p1-gear'),profile.form);
   await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let j=0;j<3000&&(await gap())>21;j+=32)await step(32);await p.keyboard.up('d');
   assert.ok(await gap()<=24,profile.name+' actual approach');
   const hp=await health(),energy=await aura(),idle=await png();
   await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
   assert.equal(await health(),hp);assert.equal(await aura(),energy-plan.cost);assert.equal(await p.locator('#techniqueName').textContent(),plan.name);
   await step(16);assert.equal(await board.getAttribute('data-p1-cast-slot'),String(slot));
   const beat=learnedCast(school,slot,0,motionDuration(school,slot,plan)).beats[0].at;
   await step(Math.max(0,beat-32));const cast=await png();assert.notEqual(cast,idle);frames.add(cast);
   if(artifacts)await p.screenshot({path:artifacts+'/'+i+'-'+profile.id+'.png'});
   await step(motionDuration(school,slot,plan)+100);
   const damage=hp-await health();assert.ok(damage>0&&damage<=plan.pulses.reduce((a,b)=>a+b.damage,0),profile.name+' '+school+' '+plan.name+' actual damage '+damage);
   console.log('FRAMEWORK_BROWSER_CAST_PASS',profile.style,profile.form,school,plan.name,damage);
   await click('#havocPause');await click('#havocExit');await step(48);
  }
  assert.equal(frames.size,16);assert.deepEqual(errors,[]);
  console.log('UNIVERSAL_COMBAT_BROWSER_PASS 16 custom fighter style/gear combinations with actual cost, cast, animation and enemy health changes across eight schools');
 }finally{await p.evaluate(()=>{const prior=window.__rbFrameworkPriorRoster;if(prior===null)localStorage.removeItem('rb-samurai-pixel-roster-v1');else if(typeof prior==='string')localStorage.setItem('rb-samurai-pixel-roster-v1',prior);}).catch(()=>{});await p.close();}
}
