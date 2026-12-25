import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {arsenalArt} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {skillProfile,skillZone,zoneHits,motionDuration,motionPush} from '../apps/web/src/pages/games/samurai-skill-motion.ts';
const patterns=new Set();let attacks=0,defense=0,pulses=0;
for(const school of Object.keys(disciplines))for(let slot=0;slot<10;slot++){
 if(arsenalArt(school,slot))continue;
 const plan=activeSkill(school,1023,slot),profile=skillProfile(school,slot);
 assert.ok(profile&&profile.window>0);const {name,tip,...rest}=plan;
 const fp=JSON.stringify({profile,rest});assert.ok(!patterns.has(fp),school+' '+name);patterns.add(fp);
 if(!plan.pulses.length){assert.ok(plan.heal||plan.parry||plan.phase||plan.brace);assert.ok(motionDuration(school,slot,plan)>=Math.max(plan.parry??0,plan.phase??0,plan.brace??0));defense++;continue;}
 attacks++;
 for(const face of [1,-1]){
  const origin={x:192,y:0},rival={x:192+face*21,y:0},geometry={school,slot,origin,mark:rival.x,face,firstDelay:plan.pulses[0].delay,linked:false};
  for(const [i,pulse] of plan.pulses.entries()){
   const delay=pulse.delay;let contact=null,checked=0;
   for(let age=0;age<=delay+profile.window+100;age+=8){
    const z=skillZone(geometry,pulse,i,age,origin);if(!z)continue;
    assert.ok(Number.isFinite(z.x)&&z.rx>=0&&z.ry>0);
    assert.ok(!zoneHits(z,{x:origin.x-face*300,y:0}),'no off-range contact');
    if(age<delay)assert.equal(z.active,false,'no early hit');
    if(z.lane==='low')assert.equal(zoneHits(z,{...rival,y:42}),false,'ground attack can be jumped');
    if(z.lane==='high')assert.equal(zoneHits(z,{...rival,crouch:true}),false,'high attack can be ducked');
    if(zoneHits(z,rival)&&!contact)contact=z;
    checked++;
   }
   assert.ok(checked&&contact,school+' '+name+' pulse '+i+' failed contact');
   if(profile.pull)assert.ok(motionPush(contact,pulse,origin,rival)*face<0,'pull toward owner');
   if(face===1)pulses++;
  }
 }
 console.log('SKILL_MOTION_PASS',school,slot,name,profile.kind,plan.pulses.length);
}
assert.equal(patterns.size,68);assert.equal(attacks+defense,68);
console.log('ALL_REMAINING_SKILL_GEOMETRY_PASS',attacks+' attack arts',defense+' support arts',pulses+' individual active regions');
