import assert from 'node:assert/strict';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {arsenalNodes} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {paintElementalContact,elementalContactShape} from '../apps/web/src/pages/games/samurai-elemental-contact.ts';
import {castBeatState,accentCast,learnedCast} from '../apps/web/src/pages/games/samurai-cast-choreography.ts';
function draw(school,slot,face,impact=true,reduced=false,age=55){
 const trace=[];const c=new Proxy({}, {get(_,name){return (...args)=>{trace.push([name,...args]);if(name==='createRadialGradient')return {addColorStop:(...a)=>trace.push(['addColorStop',...a])};};}});
 paintElementalContact(c,{school,slot,pulse:0,x:80,y:100,age,face,impact,reduced});
 assert.ok(trace.flat().filter(x=>typeof x==='number').every(Number.isFinite));
 return trace;
}
const kinds=new Set(),authored=new Set();
for(const [school,nodes] of Object.entries(arsenalNodes))for(const slot of Object.keys(nodes).map(Number))authored.add(elementalContactShape(school,slot));
assert.equal(authored.size,12,'each authored attack has a separately identified impact');
let count=0;
for(const school of Object.keys(disciplines))for(let slot=0;slot<10;slot++){
 const left=draw(school,slot,-1),right=draw(school,slot,1);
 assert.deepEqual(left.find(x=>x[0]==='scale'),['scale',-1,1]);
 assert.deepEqual(right.find(x=>x[0]==='scale'),['scale',1,1]);
 assert.deepEqual(left.filter(x=>x[0]!=='scale'),right.filter(x=>x[0]!=='scale'));
 const save=right.filter(x=>x[0]==='save').length,restore=right.filter(x=>x[0]==='restore').length;assert.equal(save,restore,'no canvas state leakage');
 assert.ok(right.length<350,'bounded contact geometry');
 assert.ok(draw(school,slot,1,false).length<15,'no full contact on guard/dodge');
 assert.ok(!draw(school,slot,1,true,true).some(x=>x[0]==='createRadialGradient'),'reduced motion avoids bloom');
 assert.deepEqual(draw(school,slot,1,true,false,360),[]);
 kinds.add(elementalContactShape(school,slot));count++;
 const cast=learnedCast(school,slot,100,400),beat=cast.beats[0];
 for(const [i,b] of cast.beats.entries()){const state=castBeatState(cast,b.at);assert.equal(state.age,0,'each actual pulse reaches its own release');assert.equal(state.index,i);}
 for(const p of [0,.3,.7,1]){
  const rig=Array(20).fill(0);accentCast(rig,beat.gesture,p);
  if(p===0||p===1)assert.ok(rig.every(x=>x===0),'authored endpoints unchanged');
  else assert.ok(rig.some(x=>x!==0)&&rig.every(Number.isFinite));
 }
}
assert.ok(kinds.size>=21);console.log('ELEMENTAL_CONTACT_PASS',count,'slots',kinds.size,'impact profiles, 12 authored unique, both directions, guard and reduced motion, bounded geometry');
