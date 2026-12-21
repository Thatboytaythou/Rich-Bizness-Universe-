import assert from 'node:assert/strict';
import {freshAffinity,spellPlan} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {powerContact} from '../apps/web/src/pages/games/samurai-power-contact.ts';
function hit(kind,caster,rival,face=1,mark=caster.x){
 const p=spellPlan(kind,freshAffinity()).pulses[0];
 return powerContact({...p,kind,face,x:mark},caster,rival);
}
const caster={x:100,y:0};
for(const school of ['earth','water','necromancer']){
 assert.equal(hit(school,caster,{x:120,y:0},1,120).miss,null);
 assert.equal(hit(school,caster,{x:120,y:9},1,120).miss,'rival airborne');
}
for(const school of ['fire','light','dark']){
 assert.equal(hit(school,caster,{x:125,y:0,crouch:true}).miss,'rival ducked');
 assert.equal(hit(school,caster,{x:125,y:0}).miss,null);
 assert.equal(hit(school,caster,{x:80,y:0}).miss,'behind the cast');
 assert.equal(hit(school,caster,{x:80,y:0},-1).miss,null);
}
assert.equal(hit('necromancer',{x:190,y:0},{x:121,y:0},1,120).miss,null,'The spot stays fixed when the caster moves');
assert.equal(hit('air',{x:131,y:19},{x:164,y:0},1,100).miss,null,'Air retains its forward launch origin');
assert.equal(hit('air',{x:131,y:19},{x:164,y:58},1,100).miss,'wrong height');
assert.equal(hit('summoner',{x:200,y:0},{x:240,y:6},1,100).miss,null,'Summons use their current leash distance');
assert.equal(hit('summoner',caster,{x:165,y:0}).miss,'out of reach');
console.log('Samurai Power Contact PASS: all eight schools, directional, fixed and height boundaries.');
