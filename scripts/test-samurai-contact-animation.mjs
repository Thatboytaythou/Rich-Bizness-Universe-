import assert from 'node:assert/strict';
import {createArticulatedFighters} from '../apps/web/src/pages/games/samurai-pixel-fighter.ts';

function sample(view,age=0,reduced=false){
 const ink=[];
 const c=new Proxy({}, {get(_,method){return (...args)=>ink.push([method,...args]);}});
 const draw=createArticulatedFighters(c,120);
 const v={x:50,y:0,face:1,...view};
 draw(v,0,200,reduced);
 if(age){ink.length=0;draw(v,0,200+age,reduced);}
 return ink.filter(([name])=>name==='lineTo'||name==='quadraticCurveTo');
}
const fetchRecoil=kind=>sample({pose:'hit',contact:{kind,power:1,at:200}});
assert.notDeepEqual(fetchRecoil('high'),fetchRecoil('low'),'High and low attacks visibly move different body parts');
assert.notDeepEqual(fetchRecoil('high'),fetchRecoil('air'));
assert.notDeepEqual(sample({pose:'guard',contact:{kind:'guard',power:1,at:200}}),sample({pose:'guard'}));
const strike=sample({pose:'quick'});
assert.ok(strike.some(([name,x,y])=>name==='lineTo'&&x===27&&y===-26),'The hand reaches extension on the contact frame');
assert.ok(strike.some(([name])=>name==='quadraticCurveTo'),'Motion accent follows the hand');
assert.ok(!sample({pose:'quick'},120).some(([name])=>name==='quadraticCurveTo'),'Motion accent expires');
assert.ok(!sample({pose:'quick'},0,true).some(([name])=>name==='quadraticCurveTo'),'No flash trail in reduced motion');
assert.deepEqual(sample({pose:'hit',contact:{kind:'high',power:1,at:200}},0,true),sample({pose:'hit'},0,true));
console.log('Samurai animation PASS: immediate extension, high/low/air and guard recoil, short stroke accents, reduced-motion behavior.');
