import assert from 'node:assert/strict';
import {arenaPowerFrame,arenaRemoteAge,createArenaCadence} from '../apps/web/src/pages/games/samurai-arena-presentation.ts';
import {freshSkillClock,chargeSkillClock} from '../apps/web/src/pages/games/samurai-active-skills.ts';
const soloClock=freshSkillClock(),hostClock=freshSkillClock(),guestClock=freshSkillClock();
chargeSkillClock(soloClock,0,1000,2100);chargeSkillClock(hostClock,2,1000,3300);
const base={match:false,guest:false,active:true,now:1100,solo:{school:'fire',skills:3,slot:0},host:{school:'earth',skills:7,slot:2},guestBuild:{school:'necromancer',skills:3,slot:1},soloClock,hostClock,guestClock,soloFusion:1600,hostFusion:3300,guestFusion:0,aura:[48,82],summonWait:(side,school,slot)=>side===1&&school==='necromancer'&&slot===1?25:0};
const solo=arenaPowerFrame(base);assert.deepEqual([solo.side,solo.school,solo.mask,solo.slot,solo.aura,solo.cd[1],solo.fusionWait],[0,'fire',3,0,48,20,6]);
const host=arenaPowerFrame({...base,match:true});assert.deepEqual([host.side,host.school,host.mask,host.slot,host.aura,host.cd[3],host.fusionWait],[0,'earth',7,2,48,32,22]);
const guest=arenaPowerFrame({...base,match:true,guest:true,remote:{school:'necromancer',skills:7,slot:1,sc:Array(11).fill(2),fc:14}});assert.deepEqual([guest.side,guest.school,guest.mask,guest.slot,guest.aura,guest.cd[2],guest.fusionWait],[1,'necromancer',7,1,82,25,14]);
const waiting=arenaPowerFrame({...base,match:true,guest:true});assert.equal(waiting.school,'necromancer');assert.equal(waiting.mask,3);assert.equal(waiting.cd[2],25);
assert.equal(arenaPowerFrame({...base,solo:{school:'none',skills:0,slot:-1}}).cd.length,0);
assert.equal(arenaRemoteAge(1000,800),200);assert.equal(arenaRemoteAge(800,1000),0);
for(const hz of [30,60,90,120,144]){
 const cadence=createArenaCadence();let raster=0;
 for(let frame=0;frame<hz*10;frame++)if(cadence.present(frame*1000/hz)!==null)raster++;
 assert.ok(Math.abs(raster-Math.min(60,hz)*10)<=2,hz+' Hz: '+raster+' renders');
}
const cadence=createArenaCadence();assert.equal(cadence.present(0),0);assert.equal(cadence.present(8),null);assert.ok(cadence.present(17)>0);assert.equal(cadence.present(2000),0);cadence.reset();assert.equal(cadence.present(2001),0);
console.log('SAMURAI_ARENA_PRESENTATION_PASS unified owner / guest builds, summon cooldown, authoritative time, 30/60/90/120/144 Hz raster caps');
import {castMark,castHeight,castPulseBeat} from '../apps/web/src/pages/games/samurai-elemental-cast.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
for(const [kind,range] of [['special',122],['technique',95],['ultimate',100]]){
 assert.equal(castMark(kind,180,384),180+range);assert.equal(castMark(kind,180,0),180-range);assert.equal(castMark(kind,180,190),190);
 assert.equal(castHeight(kind,0),kind==='technique'?21:19);assert.equal(castHeight(kind,40),40);
}
let checked=0;for(const school of Object.keys(disciplines))for(let slot=0;slot<10;slot++){
 const skill=activeSkill(school,1023,slot);skill.pulses.forEach((pulse,i)=>{
  const raw=castPulseBeat('technique',school,pulse,i,false);assert.deepEqual(raw,{delay:pulse.delay,reach:pulse.reach,techniqueLink:false});
  const linked=castPulseBeat('technique',school,pulse,i,true);assert.equal(linked.delay,i===0?Math.min(pulse.delay,195):pulse.delay);assert.equal(linked.reach,pulse.reach+(school==='air'&&i===0?14:0));assert.equal(linked.techniqueLink,i===0);
 });checked++;
}
assert.equal(checked,80);console.log('SAMURAI_SHARED_CAST_GEOMETRY_PASS 80 skill definitions, mark/reach/lift across seats');
