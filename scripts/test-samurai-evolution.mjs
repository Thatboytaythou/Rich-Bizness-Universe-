import assert from 'node:assert/strict';
import {canEvolve,havocEvolutions,HAVOC_EVOLVE_COST,HAVOC_EVOLVE_DURATION} from '../apps/web/src/pages/games/samurai-evolution.ts';
import {havocAwakenings} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
assert.equal(HAVOC_EVOLVE_COST,30);assert.equal(HAVOC_EVOLVE_DURATION,7200);
for(const key of Object.keys(havocEvolutions)){
 const evolved=havocEvolutions[key],base=havocAwakenings[key];assert.notEqual(evolved.name,base.name);
 assert.ok(Object.keys(base).some(k=>!['name','tip'].includes(k)&&evolved[k]!==base[k]),key+' actual mechanical change');
 assert.ok(canEvolve(1023,600,0,6000,1));assert.equal(canEvolve(511,1000,0,6000,1),false);assert.equal(canEvolve(1023,599,0,6000,1),false);assert.equal(canEvolve(1023,6000,0,6000,1),false);assert.equal(canEvolve(1023,1000,0,6000,2),false);
}
console.log('EVOLUTION_8_PASS distinct modifiers, ten-node gate, cooldown, one evolution per awakening');
import {encodePixel,receivePixel} from '../apps/web/src/pages/games/samurai-pixel-net.ts';
import {createPuppets,puppetWire} from '../apps/web/src/pages/games/samurai-puppets.ts';
const actor={x:383.9,y:175.9,face:1,pose:'sky-chase-strike',fighter:'element:necromancer',hint:'escape',evolved:true,combo:99,rush:3,school:'necromancer',skills:1023,slot:9,fp:7,fc:70,sc:Array(11).fill(50),cd:[120,50,120,120,72],wind:'sky-chase-strike',progress:.99,contact:{stamp:149999,kind:'guard-low',power:.99,physical:[384,176,-1,'high-kick']},reverse:false};
const puppets=puppetWire([createPuppets(0,4,0,130,1),createPuppets(1,4,0,250,-1)],0);
const terrain=[[0,2],[1,4]],tides=[[0,0,3,384,176,51],[1,30,-1,0,0,0]],finishers=[[0,3,384,176,-1,2,37,30],[1,7,384,176,1,3,36,30]];
const frame={actors:[actor,actor],p1:100,p2:93,a1:100,a2:100,remaining:83,phase:'live',puppets,tides,terrain,finishers,fx:Array.from({length:3},(_,i)=>({stamp:99998+i,kind:'necromancer',x:384,y:176,face:-1,impact:true,ultimate:true}))};
const id='ABCDEF123456',bytes=encodePixel(id,9999999,{type:'frame',frame});assert.ok(bytes.length<=1200,'Maximum combined snapshot '+bytes.length);
const f=receivePixel(bytes,'host','guest',id,0)?.frame;assert.ok(f);assert.deepEqual(f.terrain,terrain);assert.deepEqual(f.puppets,puppets);assert.deepEqual(f.tides,tides);assert.equal(f.actors[0].evolved,true);
assert.equal(receivePixel(encodePixel(id,1,{type:'frame',frame:{...frame,actors:[{...actor,skills:31},actor]}}),'host','guest',id,0),null,'Cannot receive evolved unmastered form');
console.log('TRIPLE_WIRE_PASS',bytes.length,'authoritative forms, terrain, Tide and puppets survive optional effects trimming');

const linked=encodePixel(id,9999999,{type:'frame',frame,link:[4294967295,1000000,10000000,1],rematch:true});
assert.ok(linked.length<=1200,'Maximal fenced frame must fit packet bound '+linked.length);const fenced=receivePixel(linked,'host','guest',id,0);assert.deepEqual(fenced?.link,[4294967295,1000000,10000000,1]);assert.deepEqual(fenced?.frame.terrain,terrain);assert.deepEqual(fenced?.frame.puppets,puppets);assert.deepEqual(fenced?.frame.tides,tides);
console.log('FENCED_TRIPLE_WIRE_PASS',linked.length);
