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
 const actions=[];const c=new Proxy({}, {get(_,name){return (...args)=>{actions.push([name,...args]);if(name==='createRadialGradient')return {addColorStop:(...stop)=>actions.push(['gradientStop',...stop])};};}});
 paintStageImpact(c,impact,180,reduced);return actions;
}
assert.ok(ink(false).filter(([n])=>n==='lineTo').length>=10);
assert.equal(ink(true).filter(([n])=>n==='lineTo').length,0);
assert.equal(ink(true).filter(([n])=>n==='ellipse').length,1);
assert.deepEqual(ink(false).map(x=>x[0]).filter(x=>/save|restore/.test(x)),['save','restore']);
console.log('Samurai Cinematic FX Rules PASS: bounded and frame-stable dash distance, camera recoil and reduced-motion rendering.');

const distinct=new Set();
for(const shape of ['high-hand','low-hand','high-kick','low-kick']){
 const traces=[];
 for(const face of [-1,1]){
  const actions=[];const c=new Proxy({}, {get(_,name){return (...args)=>{actions.push([name,...args]);if(name==='createRadialGradient')return {addColorStop:(...stop)=>actions.push(['gradientStop',...stop])};};}});
  paintStageImpact(c,{...impact,kind:shape.endsWith('kick')?'heavy':'strike',physical:shape,face},120,false);
  assert.deepEqual(actions.find(([n])=>n==='scale'),['scale',face,1]);
  assert.ok(actions.filter(([n])=>n==='lineTo').length>=8);
  assert.deepEqual(actions.map(x=>x[0]).filter(x=>/save|restore/.test(x)),['save','restore']);
  traces.push(JSON.stringify(actions.filter(([n])=>n!=='scale')));
 }
 assert.equal(traces[0],traces[1],'Left and right contact uses exactly mirrored stage geometry');
 distinct.add(traces[0]);
}
assert.equal(distinct.size,4,'All basic contacts render distinct silhouettes');
console.log('PHYSICAL_FX_PASS four distinct mirrored hit silhouettes, bounded paths.');

for(const shape of ['high-hand','low-hand','high-kick','low-kick']){
 const render=compact=>{const actions=[];const c=new Proxy({}, {get(_,name){return (...args)=>{actions.push([name,...args]);if(name==='createRadialGradient')return {addColorStop:(...stop)=>actions.push(['gradientStop',...stop])};};}});paintStageImpact(c,{...impact,kind:shape.endsWith('kick')?'heavy':'strike',physical:shape,face:1},120,false,compact);return actions;};
 const full=render(false),compact=render(true);
 assert.ok(compact.length<full.length,'Compact tier reduces decorative geometry');
 // The first complete closed shape remains identical; only sparks are reduced.
 const outline=trace=>{
  const j=trace.findIndex(x=>x[0]==='closePath');assert.ok(j>0,'Primary closed contact shape exists');
  // Full quality may draw open secondary trails before the primary shape.
  // Capture the complete closed path, not the unrelated open strokes.
  const i=trace.slice(0,j).findLastIndex(x=>x[0]==='beginPath');
  assert.ok(i>=0&&j>i+2,'Primary outline has nontrivial geometry');
  const path=trace.slice(i,j+1);assert.ok(path.every(([name])=>['beginPath','moveTo','lineTo','quadraticCurveTo','closePath'].includes(name)),'Primary outline contains only geometry');
  return path;
 };
 assert.deepEqual(outline(full),outline(compact));assert.ok(full.some(x=>x[0]==='createRadialGradient'));
}
console.log('IMPACT_ENERGY_PASS directional core and pressure streak retained; fewer compact draw operations');
