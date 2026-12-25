import assert from 'node:assert/strict';
import {arsenalArt,specs as strikeSpecs} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {disciplines,freshAffinity,earnAffinity,spendAffinity,spellPlan,abilityName,stagesToEarn,skillForecast,disciplineTip} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {skillTrees,skillDescription,treeNeeds,treeCanBuy,treeCount} from '../apps/web/src/pages/games/samurai-skill-trees.ts';

const keys=Object.keys(disciplines);
assert.equal(keys.length,8);
const seen=new Set();
const partial=(skill,set)=>{
 for(const req of treeNeeds[skill]){partial(req,set);set.add(req);}
};
for(const key of keys){
 assert.equal(skillTrees[key].length,10);
 for(const [id,skill] of skillTrees[key].entries()){
  assert.ok(!seen.has(skill.name),'Distinct skill names across the roster');seen.add(skill.name);
  assert.ok(skillDescription(skill).length>6);
  const run=freshAffinity();
  const preview=skillForecast(key,run,id);
  assert.ok(preview.stats.length,key+' '+skill.name+' has a visible, effective forecast');
  assert.deepEqual(run,freshAffinity(),'Inspecting must not spend or unlock');
  assert.ok(disciplineTip(key).length>20);
  if(id>0)assert.equal(treeCanBuy(run.skills,id),false);
  const parents=new Set();partial(id,parents);
  for(const i of [...parents].sort((a,b)=>a-b))assert.equal(spendAffinity(run,i,true),true);
  const before=spellPlan(key,run);
  assert.equal(spendAffinity(run,id,true),true);
  assert.notDeepEqual(before,spellPlan(key,run),key+' '+skill.name+' affects combat');
  assert.equal(spendAffinity(run,id,true),false,'No double spending');
  assert.equal(run.points,0,'Training spends no Chaos skill points');
 }
}
assert.equal(seen.size,80);
const run=freshAffinity();
assert.equal(spendAffinity(run,0,false),false);
assert.equal(earnAffinity(run,2),false);
assert.equal(earnAffinity(run,3),true);
assert.equal(earnAffinity(run,3),false);
assert.equal(spendAffinity(run,9,false),false);
assert.equal(spendAffinity(run,0,false),true);
assert.equal(spendAffinity(run,1,false),false);
for(const wave of stagesToEarn.slice(1))assert.equal(earnAffinity(run,wave),true);
for(let i=1;i<10;i++)assert.equal(spendAffinity(run,i,false),true);
assert.equal(run.points,0);
assert.equal(treeCount(run.skills),10);
assert.equal(earnAffinity(run,33),false);
assert.deepEqual(freshAffinity(),{skills:0,points:0,milestones:0});
const plans=Object.fromEntries(keys.map(key=>[key,spellPlan(key,run)]));
assert.equal(plans.earth.pulses.length,2);
assert.equal(plans.water.pulses.length,2);
assert.equal(plans.air.pulses.length,2);
assert.equal(plans.fire.burnCount,3);
assert.ok(plans.light.parryPower>0);
assert.ok(plans.dark.dodgeAura>0);
assert.equal(plans.necromancer.pulses[1].target,'spot');
assert.equal(plans.summoner.pulses.length,4);
for(const key of keys){
 assert.equal(abilityName(key,run),skillTrees[key][9].name);
 const plan=plans[key];
 assert.ok(plan.cost>=38&&plan.cost<=60);
 assert.ok(plan.recovery>0&&plan.cooldown>Math.max(...plan.pulses.map(x=>x.delay)));
}
console.log('Samurai Skill Trees PASS: 80 functional nodes, eight signatures, prerequisites, earned spending and reset.');

const earth=skillForecast('earth',freshAffinity(),0);
assert.deepEqual(earth.stats.find(x=>x.label==='Brace time'),{label:'Brace time',from:610,to:760,unit:'ms'});
const summoner=skillForecast('summoner',freshAffinity(),9);
assert.ok(summoner.missing.includes('Familiar Grip')&&summoner.missing.includes('Spirit Bargain'));
assert.deepEqual(summoner.stats.find(x=>x.label==='Hit waves or passes'),{label:'Hit waves or passes',from:3,to:4,unit:''});
console.log('Samurai skill forecasts PASS: every node previews real combat changes without spending.');
const {activeSkill,unlockedActiveSkill}=await import('../apps/web/src/pages/games/samurai-active-skills.ts');
const {havocTechniques}=await import('../apps/web/src/pages/games/samurai-havoc-techniques.ts');
const moveFingerprints=new Set();
for(const school of keys)for(let i=0;i<10;i++){
 const active=activeSkill(school,1023,i);
 const art=arsenalArt(school,i);
 assert.equal(active.name,art??(skillTrees[school][i].name+(i===9?' Art':'')));
 assert.equal(unlockedActiveSkill(school,1023,i),true);
 assert.equal(activeSkill(school,0,i),havocTechniques[school],'Locked nodes cannot be cast');
 assert.ok(active.cost>=15&&active.cost<=48&&active.cooldown>=1500);
 assert.ok(active.pulses.length||active.heal||active.parry||active.phase||active.brace||active.lift||active.step);
 assert.ok(active.pulses.every(p=>p.delay>0&&p.delay<active.cooldown&&p.damage>0&&p.reach>0));
 const {name,tip,...mechanics}=active;
 const fingerprint=JSON.stringify(art?{art,spec:strikeSpecs[art],cost:active.cost,cooldown:active.cooldown}:mechanics);
 assert.ok(!moveFingerprints.has(fingerprint),school+' '+name+' must have distinct mechanics');moveFingerprints.add(fingerprint);
}
assert.equal(moveFingerprints.size,80);
console.log('SAMURAI_ACTIVE_SKILL_PASS 80 distinct active moves, unlock enforcement, costs and cooldowns');
const {freshSkillClock,skillReadyAt,chargeSkillClock,skillCooldowns,skillActionSlot,nextLearnedSkill,SKILL_CAST_ACTIONS}=await import('../apps/web/src/pages/games/samurai-active-skills.ts');
const clock=freshSkillClock();chargeSkillClock(clock,0,100,1900);
assert.equal(skillReadyAt(clock,0),2000);assert.equal(skillReadyAt(clock,1),750);
assert.equal(skillCooldowns(clock,100)[1],19);assert.equal(skillCooldowns(clock,100)[2],7);
chargeSkillClock(clock,1,750,2200);assert.equal(skillReadyAt(clock,0),2000);assert.equal(skillReadyAt(clock,1),2950);
assert.equal(skillActionSlot('skill-9'),9);assert.equal(skillActionSlot('skill-standard'),-1);assert.equal(skillActionSlot('skill-12'),null);
assert.equal(SKILL_CAST_ACTIONS.length,11);assert.equal(nextLearnedSkill(1,0,1),-1);assert.equal(nextLearnedSkill(1,-1,-1),0);
console.log('SKILL_COOLDOWN_PASS separate recovery per move, global anti-spam, unlocked cycling');
const {FUSION_SCHOOLS,FUSIONS,fusionPlan,fusionUnlocked,FUSION_ACTIONS,fusionAction}=await import('../apps/web/src/pages/games/samurai-fusions.ts');
assert.equal(FUSIONS.length,28);assert.equal(new Set(FUSIONS.map(p=>p.name)).size,28);
assert.equal(fusionUnlocked(1023),true);assert.equal(fusionUnlocked(1022),false);assert.equal(fusionUnlocked(0),false);
for(const a of FUSION_SCHOOLS){
 assert.equal(fusionPlan(a,a),undefined);
 for(const b of FUSION_SCHOOLS.filter(x=>x!==a)){
  const p=fusionPlan(a,b);assert.ok(p);assert.equal(p,fusionPlan(b,a));
  assert.ok(p.cost>=50&&p.cost<=60&&p.cooldown<=7000&&p.cooldown>p.recovery);
  assert.deepEqual(new Set(p.pulses.map(x=>x.kind)),new Set([a,b]),p.name+' has real pulses from both schools');
  assert.ok(p.pulses.every(x=>x.delay>0&&x.delay<p.cooldown&&x.damage>0&&x.reach>0));
  assert.ok(p.pulses.reduce((sum,x)=>sum+x.damage,0)<=45);
 }
}
for(const [i,school] of FUSION_SCHOOLS.entries())assert.equal(fusionAction(FUSION_ACTIONS[i]),school);
assert.equal(fusionAction('fusion-hacked'),null);
console.log('FUSION_RECIPES_PASS all 28 distinct combinations, 56 orientations, dual-element real contacts, bounded cost and damage');
const {newFusionConfirm,fusionContact,fusionInterrupted,fusionReady,fusionFinisher,FUSION_FINISH_WINDOW}=await import('../apps/web/src/pages/games/samurai-fusion-finisher.ts');
const {powerContact}=await import('../apps/web/src/pages/games/samurai-power-contact.ts');
for(const p of FUSIONS)for(const primary of p.schools){
 const catalyst=p.schools.find(k=>k!==primary);let state=newFusionConfirm(12,p,primary,catalyst,100);
 assert.equal(fusionReady(state,0),false);
 assert.equal(fusionContact(state,12,0,false,100),null,'A missed or blocked opening cancels confirmation');
 assert.equal(fusionContact(state,11,0,true,100),state,'Older cast cannot affect new one');
 assert.equal(fusionInterrupted(state,99,false,100),null);assert.equal(fusionInterrupted(state,100,true,100),null);
 for(let i=0;i<p.pulses.length;i++)state=fusionContact(state,12,i,true,100+i*150);
 const now=100+(p.pulses.length-1)*150;assert.ok(fusionReady(state,now));assert.equal(fusionReady(state,now+FUSION_FINISH_WINDOW),false);
 for(const branch of ['sky','ground']){
  const fin=fusionFinisher(state,branch);assert.equal(fin.pulses.length,2);assert.equal(fin.pulses[1].finisher,branch);
  assert.deepEqual(fin.pulses.map(x=>x.kind),[primary,catalyst]);
  assert.equal(fin.pulses.reduce((a,b)=>a+b.damage,0),branch==='sky'?22:18);
  const evt={...fin.pulses[0],x:0,face:1},caster={x:0,y:0},rival={x:25,y:0,crouch:true};
  assert.equal(powerContact(evt,caster,rival).miss,branch==='sky'?'rival ducked':null);
  assert.equal(powerContact(evt,caster,{x:25,y:40}).miss,branch==='ground'?'rival airborne':'wrong height');
 }
}
console.log('FUSION_FINISHER_PASS 28 recipes, both orientations, two manual branches, interruption, expiry, high/low geometry');
