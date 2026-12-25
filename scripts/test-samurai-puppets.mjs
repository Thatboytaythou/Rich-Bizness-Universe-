import assert from 'node:assert/strict';
import {createPuppets,advancePuppets,puppetWire,validPuppetWire,puppetTier} from '../apps/web/src/pages/games/samurai-puppets.ts';
import {encodePixel,receivePixel} from '../apps/web/src/pages/games/samurai-pixel-net.ts';
assert.equal(puppetTier(0),0);assert.equal(puppetTier(1),2);assert.equal(puppetTier(9),4);
for(const step of [8,16,33,48])for(const [count,duration] of [[2,5000],[4,30000]]){
 const squad=createPuppets(0,count,0,130,1),a={x:130,y:0},b={x:170,y:0,crouch:false};
 let hits=0;
 for(let t=step;t<duration;t+=step)assert.equal(advancePuppets(squad,t,step,a,b,()=>hits++),true);
 assert.ok(hits>=count,'Every tier performs actual attacks');
 assert.equal(advancePuppets(squad,duration,step,a,b,()=>assert.fail('Expired summons cannot hit')),false);
 assert.deepEqual(puppetWire([squad],duration),[]);
 const air=createPuppets(1,count,0,130,-1);
 for(let t=step;t<duration;t+=step)advancePuppets(air,t,step,a,{...b,y:34},()=>assert.fail('Airborne target should evade'));
 const far=createPuppets(0,count,0,130,1);
 for(let t=step;t<duration;t+=step)advancePuppets(far,t,step,a,{...b,x:350},()=>assert.fail('Leash must prevent remote hits'));
 console.log('PUPPET_LIFETIME_PASS',count,duration,step,'contacts',hits);
}
const wire=puppetWire([createPuppets(0,4,0,130,1),createPuppets(1,4,0,250,-1)],0);assert.ok(validPuppetWire(wire));
for(const bad of [[[0,2,51,[[1,1,0],[25,1,0]]]],[[0,4,301,wire[0][3]]],[wire[0],wire[0]],[[0,4,100,wire[0][3].slice(1)]],[...wire,wire[0]]])assert.equal(validPuppetWire(bad),false);
const actor={x:383.9,y:175.9,face:1,pose:'sky-chase-strike',fighter:'element:necromancer',hint:'escape',combo:99,rush:3,school:'necromancer',skills:1023,slot:9,fp:7,fc:70,sc:Array(11).fill(50),cd:[120,50,120,120,120],wind:'sky-chase-strike',progress:.99,contact:{stamp:149999,kind:'guard-low',power:.99},reverse:false};
const frame={actors:[actor,actor],p1:100,p2:93,a1:100,a2:100,remaining:83,phase:'live',puppets:wire,fx:Array.from({length:3},(_,i)=>({stamp:99998+i,kind:'necromancer',x:384,y:176,face:-1,impact:true,ultimate:true}))};
const id='ABCDEF123456',bytes=encodePixel(id,9999999,{type:'frame',frame});assert.ok(bytes.length<=1200,'Maximum realistic snapshot fits: '+bytes.length);assert.deepEqual(receivePixel(bytes,'host','guest',id,0)?.frame.puppets,wire);console.log('PUPPET_NET_PASS',bytes.length);
