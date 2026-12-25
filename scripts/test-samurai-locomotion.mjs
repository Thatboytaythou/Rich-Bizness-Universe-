import assert from 'node:assert/strict';
import {advanceGait,gaitFoot,walkRig,airRig,dashRig} from '../apps/web/src/pages/games/samurai-locomotion.ts';
import {styles} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
const signatures=new Set();
for(const style of Object.keys(styles))for(const dir of [1,-1]){
 let phase=.11,world=100;const j=Array(20).fill(0),plantedSamples=[];
 for(let i=0;i<120;i++){
  const a=gaitFoot(phase,style,dir),b=gaitFoot(phase,style,dir,.5);
  assert.ok(a.y<=0&&b.y<=0,'No foot sinks through floor');
  assert.ok(a.planted||b.planted,'Ground locomotion always has a support foot');
  walkRig(j,phase,style,dir,.8);assert.ok(j.every(Number.isFinite));
  const prev=a.x+world,prevB=b.x+world;
  const next=advanceGait(phase,.5,style),nextA=gaitFoot(next,style,dir),nextB=gaitFoot(next,style,dir,.5);
  world+=dir*.5;
  if(a.planted&&nextA.planted&&next>phase){assert.ok(Math.abs(prev-(world+nextA.x))<1e-8,'Planted foot A holds world position');plantedSamples.push(prev);}
  if(b.planted&&nextB.planted&&next>phase&&Math.abs(b.x-nextB.x)<1){assert.ok(Math.abs(prevB-(world+nextB.x))<1e-8,'Planted foot B holds world position');plantedSamples.push(prevB);}
  phase=next;
 }
 assert.ok(plantedSamples.length>50);
 assert.equal(advanceGait(phase,0,style),phase,'No movement, no stepping');
 walkRig(j,.2,style,dir,.8);signatures.add(JSON.stringify(j));
 console.log('PLANTED_FOOTWORK_PASS',style,dir,plantedSamples.length);
}
assert.equal(signatures.size,8,'Four styles, forward and retreat differ');
for(const frame of [0,40,80,120,180]){const j=Array(20).fill(0);airRig(j,220,.16,true,frame);assert.ok(j.every(Number.isFinite));dashRig(j,-1,frame,1);assert.ok(j.every(Number.isFinite));}
console.log('SAMURAI_LOCOMOTION_PASS displacement-driven walk, retreat, ground plant, flight and dash');
