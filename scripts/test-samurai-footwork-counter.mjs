import {reverseGait,gaitFoot,advanceGait} from '../apps/web/src/pages/games/samurai-locomotion.ts';
import assert from 'node:assert/strict';
import {startBackstep,confirmBackstep,backstepReady,returnStep} from '../apps/web/src/pages/games/samurai-footwork-counter.ts';
import {encodePixel,receivePixel} from '../apps/web/src/pages/games/samurai-pixel-net.ts';
for(const face of [1,-1]){
 const origin=190,attacker=origin+face*23,attackerFace=-face,reach=32;
 for(const t of [8,16,48,209]){
  const b=startBackstep(origin,face,0);
  assert.equal(confirmBackstep(b,t,origin-face*3,attacker,attackerFace,reach),false,'Inside real contact range cannot evade');
  assert.equal(confirmBackstep(b,t,origin-face*18,attacker,attackerFace,reach),true);
  assert.ok(backstepReady(b,t+1,41,true,true));assert.equal(confirmBackstep(b,t+1,origin-face*18,attacker,attackerFace,reach),false);
  assert.equal(backstepReady(b,t+650,41,true,true),false);assert.equal(backstepReady(b,t+1,41,false,true),false);assert.equal(backstepReady(b,t+1,41,true,false),false);
 }
 const expired=startBackstep(origin,face,0);assert.equal(confirmBackstep(expired,210,origin-face*18,attacker,attackerFace,reach),false);
 const far=startBackstep(origin,face,0);assert.equal(confirmBackstep(far,70,origin-face*45,attacker+face*27,attackerFace,reach),false,'Rival was never in range');
 const crossed=startBackstep(origin,face,0);assert.equal(confirmBackstep(crossed,70,origin-face*18,attacker,face,reach),false,'Wrong direction cannot confirm');
}
assert.equal(returnStep(80),24);assert.equal(returnStep(26),0);assert.equal(returnStep(48),22);
const actor={x:120,y:0,face:1,pose:'dash',fighter:'original',hint:'chase-strike',backstep:true,combo:0,rush:0,school:'none',skills:0,slot:-1,fp:-1,fc:0,sc:Array(11).fill(0),cd:[0,0,0,0,0],wind:'',progress:0,reverse:true,contact:null};
const frame={actors:[actor,{...actor,hint:'none',backstep:undefined}],p1:100,p2:100,a1:0,a2:0,remaining:90,phase:'live',fx:[]};
const id='A12B34C56DEF';
assert.equal(receivePixel(encodePixel(id,1,{type:'frame',frame}),'host','guest',id,0).frame.actors[0].backstep,true);
assert.equal(receivePixel(encodePixel(id,1,{type:'frame',frame:{...frame,actors:[{...actor,hint:'none'},frame.actors[1]]}}),'host','guest',id,0),null);
console.log('PRECISION_BACKSTEP_PASS real distance, wrong-facing, expiry, one-use, bounded return and optional validated match hint');

for(const style of ['balanced','flash','sentinel','comet'])for(const direction of [-1,1])for(const phase of [.04,.15,.4,.57,.68,.82,.95]){
 const offset=gaitFoot(phase,style,direction).planted?0:.5,before=gaitFoot(phase,style,direction,offset),afterPhase=reverseGait(phase),after=gaitFoot(afterPhase,style,-direction,offset);
 assert.ok(after.planted&&Math.abs(after.x-before.x)<1e-6,'Planted boot stays on the exact world anchor when reversing');
 const stepped=gaitFoot(advanceGait(afterPhase,.2,style),style,-direction,offset);
 if(stepped.planted)assert.ok(Math.abs((stepped.x-after.x)-direction*.2)<1e-6);
}
console.log('REVERSE_GAIT_PASS planted boot anchor carried through direction changes');
