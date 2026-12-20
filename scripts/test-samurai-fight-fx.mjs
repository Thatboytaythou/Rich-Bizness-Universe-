import assert from 'node:assert/strict';
import {dashStep,impactCamera,paintStageImpact} from '../apps/web/src/pages/games/samurai-fight-fx.ts';

const total=(points,distance)=>points.slice(1).reduce((x,v,i)=>x+dashStep(distance,points[i],v),0);
for(const value of [36,-25.92]){
 assert.ok(Math.abs(total([0,.13,.38,.57,.81,1],value)-value)<1e-8);
 assert.ok(Math.abs(total([0,.4,.8,1],value)-value)<1e-8);
}
assert.ok(dashStep(36,0,.4)>36*.4);
assert.ok(dashStep(36,.4,1)>6);
const impact={kind:'counter',x:80,y:147,start:100,power:1,face:-1};
assert.deepEqual(impactCamera([impact],107,true),[0,0]);
assert.deepEqual(impactCamera([impact],240,false),[0,0]);
const n=impactCamera([impact],107,false);assert.ok(n[0]<0&&Math.abs(n[0])<=3&&Math.abs(n[1])<=2);
function ink(reduced){
 const actions=[];const c=new Proxy({}, {get(_,name){return (...args)=>actions.push([name,...args]);}});
 paintStageImpact(c,impact,180,reduced);return actions;
}
assert.ok(ink(false).filter(([n])=>n==='lineTo').length>=10);
assert.equal(ink(true).filter(([n])=>n==='lineTo').length,0);
assert.equal(ink(true).filter(([n])=>n==='ellipse').length,1);
assert.deepEqual(ink(false).map(x=>x[0]).filter(x=>/save|restore/.test(x)),['save','restore']);
console.log('Samurai Cinematic FX Rules PASS: bounded and frame-stable dash distance, camera recoil and reduced-motion rendering.');
