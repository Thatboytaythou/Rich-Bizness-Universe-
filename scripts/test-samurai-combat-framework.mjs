import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {combatRecipe,composeCombatRig,paintCombatFocus} from '../apps/web/src/pages/games/samurai-combat-framework.ts';
import {gestureRigs,gestureForSkill,learnedCast,castGestureTip} from '../apps/web/src/pages/games/samurai-cast-choreography.ts';
import {createArticulatedFighters} from '../apps/web/src/pages/games/samurai-pixel-fighter.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {forms,styles} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
const base=[[-3,-14],[-4,-28],[-10,-8],[-15,0],[9,-8],[14,0],[-10,-23],[-15,-27],[10,-23],[15,-27]];
const release=[[2,-16],[4,-30],[-10,-8],[-15,0],[12,-9],[17,0],[-15,-27],[-25,-20],[16,-27],[30,-25]];
const recipes=new Set(),visuals=new Set(),poses=new Set(),gearSignatures=new Set();
function recorder(){const calls=[];const c=new Proxy({}, {get(_,name){return (...args)=>calls.push([name,...args]);}});return {calls,c};}
for(const form of forms){
 const {calls,c}=recorder();paintCombatFocus(c,form,10,2,0,0,'#fff7aa','#aa8833',.85,false);
 gearSignatures.add(JSON.stringify(calls));assert.ok(calls.flat().filter(x=>typeof x==='number').every(Number.isFinite));
 assert.equal(calls.filter(x=>x[0]==='save').length,calls.filter(x=>x[0]==='restore').length);
}
assert.equal(gearSignatures.size,4);
for(const school of Object.keys(disciplines))for(let slot=0;slot<10;slot++)for(const style of Object.keys(styles))for(const form of forms){
 const r=combatRecipe(school,slot,style,form);recipes.add(r.key);assert.equal(combatRecipe(school,slot,style,form),r,'Recipe memoized');
 const gesture=gestureForSkill(school,slot),raw=gestureRigs(base,release,gesture),tip=castGestureTip(gesture);
 const composed=composeCombatRig(...raw,gesture,r);
 assert.deepEqual(composed[1][tip],raw[1][tip],'Authoritative wrist/boot endpoint unchanged');
 for(const i of [3,5])for(let phase=0;phase<2;phase++)assert.deepEqual(composed[phase][i],raw[phase][i],'Foot anchor unchanged');
 assert.ok(composed.flat(2).every(Number.isFinite));poses.add(JSON.stringify([school,composed]));
 const plan=activeSkill(school,1023,slot),before=JSON.stringify(plan);
 const cast=learnedCast(school,slot,200,1400),beat=cast.beats[0].at;
 const profile={id:'framework-test',name:'Test',style,form,palette:'mint',appearance:'original'};
 // Exercise real renderer, from both facings. Verify distinct frame traces.
 const {calls,c}=recorder(),draw=createArticulatedFighters(c,147);
 const frames=[];
 for(const face of [1,-1]){
  const v={x:50,y:0,face,pose:'special',profile,cast};
  for(const t of [200,Math.max(201,beat-20),beat,Math.min(cast.end-1,beat+95)]){
   calls.length=0;draw(v,0,t,false);assert.ok(calls.flat().filter(x=>typeof x==='number').every(Number.isFinite));frames.push(JSON.stringify(calls.filter(x=>['lineTo','moveTo','rotate','translate'].includes(x[0]))));
  }
 }
 assert.notEqual(frames[1],frames[2],'Real cast moves through release');
 visuals.add(createHash('sha256').update(JSON.stringify(frames)).digest('hex'));
 assert.equal(JSON.stringify(activeSkill(school,1023,slot)),before,'Visual framework cannot change canonical skill plan');
}
assert.equal(recipes.size,1280);assert.equal(poses.size,1280);assert.equal(visuals.size,1280);
assert.throws(()=>combatRecipe('fire',10,'flash','bare hands'));
console.log('UNIVERSAL_COMBAT_FRAMEWORK_PASS 1280 unique rendered style/form/power combinations, 10240 finite frames, mirrored facing, immutable cast and foot endpoints, 4 focus rigs');
