import assert from 'node:assert/strict';
import {arsenalNodes,castArt,advance,specs,authoredLane,authoredContactFace} from '../apps/web/src/pages/games/samurai-strikes.ts';
const names=Object.values(arsenalNodes).flatMap(x=>Object.values(x));
assert.equal(names.length,12);assert.equal(new Set(names).size,12);
const gaps={'Fireball':72,'Fire Wheel':72,'Fire Spin':25,'Air Blade':72,'Vine Whip':72,'Thunder Strike':72,'Thunderbolt':72,'Thunderstorm':72,'Needle Spray':72,'Ice Wall':24,'Ice Spikes':72,'Ice Kick':24};
function simulate(name,gap,y=0,duck=false,d=1){
 const a={x:192,y:0},b={x:192+d*gap,y},s=castArt(name,0,a,b),hits=[];
 advance(s,0,a,b,duck,(...h)=>hits.push(h));assert.equal(hits.length,0,name+' no instant hit');
 for(let t=16;t<=specs[name][2];t+=16)advance(s,t,a,b,duck,(...h)=>hits.push(h));
 return {hits,a,b,s};
}
for(const name of names)for(const d of [-1,1]){
 const {hits}=simulate(name,gaps[name],0,false,d);assert.ok(hits.length>0,name+' lands facing '+d);
 assert.ok(hits.length<=({'Fire Spin':3,'Needle Spray':5,'Thunderstorm':3}[name]??1),name+' cannot repeat contact in same zone');
 assert.ok(hits.every(([damage])=>damage===specs[name][3]),name+' damage spec');
 if(!['Thunder Strike','Thunderstorm','Ice Wall'].includes(name))assert.equal(simulate(name,gaps[name],120,false,d).hits.length,0,name+' can evade vertically');
 if(name==='Vine Whip')assert.ok(hits[0][1]*d<0,'pulls toward caster');
 if(name==='Ice Spikes'||name==='Air Blade')assert.ok(hits[0][2]>100,'launches');
 console.log('ARSENAL_CONTACT_PASS',name,d,hits.length);
}
for(const name of ['Fireball','Fire Wheel','Air Blade','Vine Whip','Thunderbolt','Needle Spray','Ice Kick','Ice Spikes','Fire Spin'])assert.equal(simulate(name,300).hits.length,0,name+' range miss');
assert.equal(simulate('Fireball',72,0,true).hits.length,0,'duck under Fireball');
assert.equal(simulate('Thunderbolt',72,0,true).hits.length,0,'duck under Thunderbolt');
const a={x:100,y:0},b={x:145,y:0},wall=castArt('Ice Wall',0,a,b);
advance(wall,110,a,b,false,()=>{});b.x=120;advance(wall,140,a,b,false,()=>{});assert.ok(b.x>=137,'wall blocks ground crossing');b.y=50;b.x=114;advance(wall,170,a,b,false,()=>{});assert.equal(b.x,114,'jump over wall');
b.y=0;b.x=127;advance(wall,190,a,b,false,()=>{});assert.ok(b.x<=111,'wall remembers landing side');advance(wall,1490,a,b,false,()=>{});assert.equal(advance(wall,1490,a,b,false,()=>{}),false,'wall expires');
console.log('ARSENAL_12_PASS both directions, range, jump/duck, pull, launch, wall collision and expiry');

for(const name of ['Needle Spray','Ice Spikes','Fire Spin','Thunderstorm']){
 const a={x:100,y:0},b={x:155,y:0},s=castArt(name,0,a,b);
 const at=name==='Needle Spray'?280:name==='Ice Spikes'?535:name==='Fire Spin'?430:840;
 advance(s,at,a,b,false,()=>assert.fail('visual reconstruction cannot cause damage'),true);
 const existing=s.zones.map(z=>z.index);assert.ok(existing.length>0,name);
 const bit=name==='Ice Spikes'?1:1<<existing[0];advance(s,at,a,b,false,()=>assert.fail('visual-only'),true,bit);
 assert.ok(name==='Ice Spikes'?s.zones.length===0:s.zones.every(z=>z.index!==existing[0]),name+' consumed visual region is suppressed');
}
console.log('ARSENAL_CONSUMED_FX_PASS multi-region attacks retire the exact consumed pulse without changing collision');

// Astra reconciliation: classifying by the actual attack lane and resolving
// reaction direction at contact does not alter the pulse-count contract.
for(const lane of ['Fire Wheel','Ice Wall','Ice Spikes'])assert.equal(authoredLane(lane,0,19),'low');
assert.deepEqual([0,1,2].map(i=>authoredLane('Fire Spin',i,11+i*6)),['low','high','high']);
assert.equal(authoredLane('Needle Spray',0,15),'low');assert.equal(authoredLane('Needle Spray',4,29),'high');
assert.equal(authoredLane('Thunder Strike',0,48),'any');assert.equal(authoredLane('Ice Kick',0,23),'high');
for(const face of [-1,1])for(const dt of [8,16,33,48]){
 const a={x:190,y:0},b={x:190+face*22,y:0},s=castArt('Thunder Strike',0,a,b),hits=[];
 a.x+=face*44;for(let t=0;t<specs['Thunder Strike'][2];t+=dt)advance(s,t,a,b,false,(...h)=>hits.push(h));
 assert.equal(Math.sign(hits[0][1]),-face,'fixed mark knocks away from current caster side');
 assert.equal(s.hits[0].face,-face);assert.equal(authoredContactFace('Fireball',face,a.x,b.x),face,'projectile keeps committed direction');
}
console.log('ASTRA_GUARD_CONTACT_PASS 12 authored arts use canonical lanes, crossover reactions face correctly, 8–48ms steps');
