import assert from 'node:assert/strict';
import {CAREER_KEY} from '../apps/web/src/pages/games/samurai-career.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
export async function testSamuraiCareerControls(ctx,origin){
 const key=CAREER_KEY+':guest',url=origin+'/rich-samurais-son-ninja.html';
 for(const [width,height] of [[320,568],[390,844]]){
  const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   await p.setViewportSize({width,height});await p.goto(url);await p.locator('#quickHavoc').waitFor({state:'attached'});
   // Offline fixture: two legitimately earned points, no legacy loadout.
   await p.evaluate(key=>{localStorage.removeItem('rb-samurai-elemental-loadouts-v1');localStorage.setItem(key,JSON.stringify({version:1,focus:'fire',schools:{fire:{battles:20,skills:0,slot:-1}}}));},key);
   await p.reload();await p.locator('#quickHavoc').waitFor({state:'attached'});
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),read=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).schools.fire,key),aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
   await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click()});await step(48);
   const targets=await p.evaluate(()=>[...document.querySelectorAll('#stick,[data-action]:not([hidden]),#quickArts button:not([hidden])')].map(e=>{const b=e.getBoundingClientRect();return {id:e.id||e.dataset.action,x:b.x,y:b.y,w:b.width,h:b.height,hit:e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}}));
   for(const b of targets)assert.ok(b.w>=44&&b.h>=44&&b.x>=0&&b.y>=0&&b.x+b.w<=width+1&&b.y+b.h<=height+1&&b.hit,JSON.stringify(b));
   assert.equal(targets.length,17,'All battle controls are visible, even those intentionally locked');
   const before=await aura();await p.locator('#quickLearnEquip').tap();await step(16);
   assert.deepEqual(await read(),{battles:20,skills:1,slot:0});assert.equal(await aura(),before,'Learning uses one skill point, not Aura');
   assert.equal(await p.locator('#techniqueName').textContent(),activeSkill('fire',1,0).name);
   await p.locator('#skillDeckOpen').tap();await p.locator('#skillDeckTree').tap();
   assert.equal(await p.locator('[data-career-node="0"]').getAttribute('aria-pressed'),'true');
   await p.keyboard.press('2');await step(16);
   assert.deepEqual(await read(),{battles:20,skills:3,slot:1});assert.equal(await aura(),before,'Tree keyboard shortcut equips/learns, never casts');
   assert.ok(await p.locator('#careerTree').isVisible());assert.equal(await p.locator('[data-career-node="1"]').getAttribute('aria-pressed'),'true');
   await p.locator('[data-career-node="0"]').tap();await step(16);assert.equal((await read()).slot,0);assert.equal((await read()).skills,3);
   await p.locator('#skillDeckClose').tap();
   await p.locator('[data-career-node="1"]').evaluate(e=>e.click());assert.equal((await read()).slot,0,'Hidden tree controls do not change equipped skill');
   assert.ok(await p.locator('#quickLearnEquip').isHidden(),'Both points spent; no repeated learning');
   assert.ok(await p.locator('#quickFusionCast').isDisabled(),'Fusion remains locked until mastery');
   await p.keyboard.down('d');for(let t=0;t<550;t+=16){const gap=await p.locator('#fightCanvas').evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X));if(gap<=22)break;await step(16);}await p.keyboard.up('d');
   const hp=()=>p.locator('#p2Life').evaluate(e=>parseFloat(e.style.width));const prior=await hp();
   const cost=activeSkill('fire',3,0).cost;await p.locator('[data-action=technique]').tap({force:true});assert.equal(await aura(),before-cost);
   for(let t=0;t<750&&await hp()>=prior;t+=16)await step(16);assert.ok(await hp()<prior,'Equipped skill performs a real hit');
   await click('#havocPause');await click('#havocExit');assert.equal((await read()).battles,20,'Abandoned round earns no credit');
   await click('#quickPrivate');await p.locator('#pixelFighter').selectOption('element:fire');await p.locator('#pixelSchool').selectOption('fire');await p.locator('#pixelSkillTree').evaluate(e=>e.open=true);
   const copy=p.locator('#copyHavocLoadout');assert.ok(await copy.isEnabled(),'Earned career build is copyable without a legacy save');assert.equal(await copy.textContent(),'Use earned Havoc build');
   await copy.tap();assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'0');assert.match(await p.locator('#pixelSkillCount').textContent(),/2\/10/);
   await click('#pixelSpar');await step(48);
   assert.equal(await p.locator('#playerName').textContent(),'Ashton');assert.equal(await p.locator('#techniqueName').textContent(),activeSkill('fire',3,0).name);
   assert.match(await p.locator('#battleName').textContent(),/PRACTICE/);assert.equal((await read()).battles,20);
   await click('#havocPause');await click('#havocExit');assert.deepEqual(errors,[]);
   console.log('HAVOC_CAREER_CONTROL_PASS',width,height,'17 targets, touch learn/equip, keyboard tree, hidden control guard, real cast, earned build copy and Ashton sparring');
  }finally{await p.evaluate(key=>localStorage.removeItem(key),key).catch(()=>{});await p.close();}
 }
}
