import assert from 'node:assert/strict';
import {freshTide,soak,react,tideEffects,tideSchools,tideWire,validTideWire} from '../apps/web/src/pages/games/samurai-tide.ts';
import {encodePixel,receivePixel} from '../apps/web/src/pages/games/samurai-pixel-net.ts';
import {createPuppets,puppetWire} from '../apps/web/src/pages/games/samurai-puppets.ts';
for(const school of tideSchools){
 const s=freshTide();assert.ok(soak(s,10));assert.equal(s.until,3010);
 assert.equal(react(s,school,100,100,0,'art',false),null);assert.equal(s.until,3010,'Guard/miss preserves mark');
 assert.deepEqual(react(s,school,2999,100,0,'art',true),tideEffects[school]);
 assert.equal(s.until,0);assert.equal(react(s,school,3000,100,0,'art',true),null,'Second pulse cannot consume again');
 assert.equal(soak(s,4000),false);assert.ok(soak(s,5999));console.log('TIDE_RECIPE_PASS',school,tideEffects[school].name);
}
const s=freshTide();assert.equal(react(s,'water',1,100,0,'wave',true),null);assert.equal(s.until,3001);
assert.equal(react(s,'water',900,100,0,'wave',true),null,'Multiple pulses cannot react with their own primer');
assert.equal(react(s,'fire',3001,100,0,'other',true),null,'Expired mark does not react');
const a=freshTide(),b=freshTide();soak(a,0);soak(b,0);react(a,'fire',20,110,0,'fire',true);assert.equal(b.until,3000);
const tides=tideWire([a,b],25);assert.ok(validTideWire(tides));
for(const v of [[tides[0],tides[0]],[[0,31,-1,0,0,0]],[[0,5,8,0,0,0]],[[0,0,0,385,0,0]],[[0,0,0,0,0,52]],[[0,0,-1,0,0,0]]])assert.equal(validTideWire(v),false);
const actor={x:383.9,y:175.9,face:1,pose:'sky-chase-strike',fighter:'element:necromancer',hint:'escape',combo:99,rush:3,school:'necromancer',skills:1023,slot:9,fp:7,fc:70,sc:Array(11).fill(50),cd:[120,50,120,120,120],wind:'sky-chase-strike',progress:.99,contact:{stamp:149999,kind:'guard-low',power:.99,physical:[384,176,-1,'high-kick']},reverse:false};
const puppets=puppetWire([createPuppets(0,4,0,130,1),createPuppets(1,4,0,250,-1)],0);
const frame={actors:[actor,actor],p1:100,p2:93,a1:100,a2:100,remaining:83,phase:'live',puppets,tides,fx:Array.from({length:3},(_,i)=>({stamp:99998+i,kind:'necromancer',x:384,y:176,face:-1,impact:true,ultimate:true}))};
const id='ABCDEF123456',bytes=encodePixel(id,9999999,{type:'frame',frame});
assert.ok(bytes.length<=1200,'Full tide + 8 summons with contact payload: '+bytes.length);
const decoded=receivePixel(bytes,'host','guest',id,0);assert.deepEqual(decoded?.frame.tides,tides);assert.deepEqual(decoded?.frame.puppets,puppets);
console.log('TIDE_WIRE_PASS',bytes.length,'bounded complete snapshot');
