import assert from 'node:assert/strict';
import {disciplines,freshAffinity,earnAffinity,spendAffinity,spellPlan} from '../apps/web/src/pages/games/samurai-disciplines.ts';

assert.equal(Object.keys(disciplines).length,8);
const run=freshAffinity();
assert.equal(spendAffinity(run,'force',false),false);
assert.equal(earnAffinity(run,2),false);
assert.equal(earnAffinity(run,3),true);
assert.equal(earnAffinity(run,3),false);
assert.equal(spendAffinity(run,'force',false),true);
assert.equal(spendAffinity(run,'flow',false),false);
for(const wave of [5,8,12])assert.equal(earnAffinity(run,wave),true);
assert.equal(spendAffinity(run,'force',false),true);
assert.equal(spendAffinity(run,'force',false),false);
assert.equal(spendAffinity(run,'flow',false),true);
assert.equal(spendAffinity(run,'flow',false),true);
assert.deepEqual(freshAffinity(),{force:0,flow:0,points:0,milestones:0});
const plans=Object.fromEntries(Object.keys(disciplines).map(key=>[key,spellPlan(key,run)]));
assert.equal(plans.earth.pulses[0].target,'ground');
assert.ok(plans.earth.brace>610);
assert.equal(plans.water.heal,20);
assert.ok(plans.air.lift>850&&plans.air.step>31);
assert.ok(plans.fire.step>0&&plans.fire.cooldown<plans.water.cooldown);
assert.ok(plans.light.parry>430);
assert.ok(plans.dark.phase>320&&plans.dark.step<0);
assert.equal(plans.necromancer.pulses[0].target,'spot');
assert.equal(plans.summoner.pulses.length,3);
for(const plan of Object.values(plans)){
 assert.equal(plan.cost,50);
 assert.ok(plan.recovery>0&&plan.cooldown>Math.max(...plan.pulses.map(x=>x.delay)));
}
console.log('Samurai discipline rules PASS: eight distinct powers, bounded casts, earn, spend, cap and reset.');
