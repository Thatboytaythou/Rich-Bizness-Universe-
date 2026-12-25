import assert from 'node:assert/strict';
import {fighterUltimate,ultimateCastMotion,remoteUltimateElapsed,applyFighterUltimateImpact} from '../apps/web/src/pages/games/samurai-fighter-ultimate.ts';
import {paintFighterUltimates} from '../apps/web/src/pages/games/samurai-fighter-ultimate-art.ts';
import {starter,challenger,stylePresets,elementalPresets} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {havocUltimates} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
const all=[starter,challenger,...stylePresets,...elementalPresets],seen=new Set(),motions=new Set();
const trace=(profile,compact=false,reduced=false)=>{
 const ops=[];let saves=0;const c=new Proxy({globalAlpha:1},{get(o,k){return k in o?o[k]:(...args)=>{if(k==='save')saves++;if(k==='restore')saves--;assert.ok(args.every(x=>typeof x!=='number'||Number.isFinite(x)),String(k));ops.push([k,...args]);if(k==='createRadialGradient')return {addColorStop(){}}}},set(o,k,v){o[k]=v;ops.push([k,typeof v==='object'?'gradient':v]);return true;}});
 paintFighterUltimates(c,[{x:160,y:0,face:1,pose:'idle',profile},{x:210,y:0,face:-1,pose:'hit'}],[[0,3,210,0,1,2,37,12]],147,100,reduced,compact);
 assert.equal(saves,0);return ops;
};
for(const fighter of all){
 const signature=fighterUltimate(fighter);seen.add(signature.motif);
 for(const [school,ult] of Object.entries(havocUltimates)){
  const m=ultimateCastMotion(fighter,school,100,100+ult.recovery);
  assert.deepEqual(m.beats.map(b=>b.at),ult.pulses.map(p=>100+p.delay));assert.equal(m.ultimate,true);
  assert.equal(m.end,100+ult.recovery);assert.ok(m.beats.every(b=>b.school===school));
 }
 const target={x:230,y:0,vy:0,airUntil:500,stun:0,pose:'hit',face:-1};applyFighterUltimateImpact(fighter,target,1,1000);
 assert.equal(target.x,230+signature.push);assert.ok(target.stun>=1200);
 if(signature.lift)assert.ok(target.y>0&&target.vy>=signature.lift);
 if(signature.slam)assert.equal(target.pose,'knockdown');
 motions.add(JSON.stringify(trace(fighter)));
 assert.ok(trace(fighter).length<430,'bounded render commands');assert.ok(trace(fighter,true).length<=trace(fighter).length);
 assert.ok(trace(fighter,true,true).length>0);
}
assert.equal(seen.size,13);assert.equal(motions.size,13);
assert.equal(fighterUltimate({...starter,id:'constructor',style:'flash'}).motif,'fist','custom identity safe');
assert.equal(remoteUltimateElapsed(65,'fire'),0);assert.equal(remoteUltimateElapsed(62,'fire'),300);
assert.equal(remoteUltimateElapsed(60,'fire'),null);assert.equal(remoteUltimateElapsed(0,'fire'),null);
console.log('FIGHTER_ULTIMATE_PASS',all.length,'signature rigs and motifs, 104 pulse schedules, exact mechanic bounds, compact and reduced motion.');
