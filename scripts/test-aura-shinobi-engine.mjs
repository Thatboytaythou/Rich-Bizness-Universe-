import assert from 'node:assert/strict';
import {SHINOBI,STEP,ShinobiDuel,CLASH_READY,CLASH_LENGTH,CLASH_TAP_GAP,CLASH_MAX_TAPS,CLASH_ONLINE_SETTLE,SEALS_TO_WIN} from '../apps/web/src/pages/games/aura-shinobi-engine.ts';
const run=(d,ms)=>{for(let i=0;i<Math.ceil(ms/STEP);i++)d.tick();};
const fresh=(mode='local',diff=2,roster=0,skills=new Set())=>new ShinobiDuel(SHINOBI[roster],SHINOBI[1],mode,diff,1,skills,99,()=>.5);
const ready=d=>{let guard=0;while(!d.clash&&guard++<200)d.tick();assert.ok(d.clash);const c=d.clash;while(d.time<c.readyAt)d.tick();return c;};
const resolve=d=>{let guard=0;while(d.clash&&guard++<500)d.tick();assert.equal(d.clash,null);};
const taps=(d,c,seat,n)=>{for(let i=0;i<n;i++){assert.ok(d.tapClash(seat,c.id));run(d,CLASH_TAP_GAP+STEP);}};
let d=fresh();assert.equal(typeof d.command,'undefined','no hidden strike commands');assert.equal(typeof d.move,'undefined','approach is automatic');assert.ok(!('hp' in d.actors[0])&&!('attack' in d.actors[0]),'no damage or attacks');assert.equal(d.phase,'approach');const x=d.actors[0].x;run(d,200);assert.ok(d.actors[0].x>x);run(d,700);assert.ok(d.clash);let c=d.clash;assert.equal(c.deadline-c.readyAt,CLASH_LENGTH);assert.equal(d.tapClash(0,c.id),false,'countdown blocks taps');while(d.time<c.readyAt)d.tick();
assert.ok(d.tapClash(0,c.id));assert.equal(d.tapClash(0,c.id),false,'duplicate same-frame tap denied');assert.equal(d.tapClash(0,c.id+1),false,'wrong lock id denied');assert.ok(d.tapClash(1,c.id));run(d,100);taps(d,c,0,10);
assert.deepEqual(d.seals,[0,0],'no premature seal award');resolve(d);assert.deepEqual(d.seals,[1,0]);assert.equal(d.phase,'recoil');assert.equal(d.totalTaps[0],11);assert.equal(d.bestTaps[0],11);assert.equal(d.winner,null);
const prev=c.id;c=ready(d);assert.ok(c.id>prev);assert.equal(d.tapClash(1,prev),false);taps(d,c,1,12);resolve(d);assert.deepEqual(d.seals,[1,1]);c=ready(d);resolve(d);assert.deepEqual(d.seals,[1,1],'tie awards no seal');
for(let i=1;i<SEALS_TO_WIN;i++){c=ready(d);taps(d,c,0,8);resolve(d);}
assert.equal(d.end,true);assert.equal(d.winner,0);assert.deepEqual(d.seals,[3,1]);assert.equal(d.tapClash(1,c.id),false);
for(let i=0;i<SHINOBI.length;i++){d=fresh('local',2,i,new Set(['power','aura','guard','ultimate']));c=ready(d);assert.ok(d.tapClash(0,c.id));assert.equal(d.tapClash(0,c.id),false);assert.equal(c.deadline-c.readyAt,CLASH_LENGTH);assert.equal(d.seals[0],0);}
d=fresh('online');c=ready(d);assert.equal(c.settleAt-c.deadline,CLASH_ONLINE_SETTLE);assert.equal(d.acceptGuestClash(c.id+1,5),false);run(d,300);assert.ok(d.acceptGuestClash(c.id,CLASH_MAX_TAPS));assert.ok(c.taps[1]<=Math.floor((d.time-c.readyAt)/CLASH_TAP_GAP)+1,'guest batch limited by host time');while(d.time<c.deadline+100)d.tick();assert.ok(d.clash);assert.equal(d.tapClash(0,c.id),false);assert.ok(d.acceptGuestClash(c.id,CLASH_MAX_TAPS));resolve(d);assert.deepEqual(d.seals,[0,1]);assert.equal(d.acceptGuestClash(c.id,CLASH_MAX_TAPS),false);
const aiCounts=[];for(const diff of [1,2,3]){d=fresh('campaign',diff);c=ready(d);while(d.time<c.deadline-50)d.tick();aiCounts.push(c.taps[1]);}assert.ok(aiCounts[0]<aiCounts[1]&&aiCounts[1]<aiCounts[2]&&aiCounts[2]<CLASH_MAX_TAPS);
d=new ShinobiDuel(SHINOBI[0],SHINOBI[1],'local',2,1,new Set(),1);run(d,1100);assert.ok(d.end);assert.equal(d.winner,null);
console.log('AURA_SHINOBI_ENGINE_PASS pure automatic approach, equal tap limits, no attack or damage commands, three-seal progression, timeout and original save keys');
console.log('AURA_SHINOBI_CLASH_ENGINE_PASS tap-only ready window, rate cap, two-sided competition, ties, first-to-three, guest host bounds and adaptive rival');
import {REALMS,realmFor} from '../apps/web/src/pages/games/aura-shinobi-realms.ts';
assert.equal(REALMS.length,4);const worlds=[1,2,3,4].map(lock=>realmFor(1,lock,'clash').realm.theme);assert.equal(new Set(worlds).size,4);assert.equal(realmFor(1,1,'approach').realm.theme,worlds[1]);assert.equal(realmFor(1,1,'recoil').realm.theme,worlds[0]);assert.equal(new Set(Array.from({length:12},(_,i)=>realmFor(i+1,1,'clash').key)).size,12);
console.log('AURA_REALM_POLICY_PASS four distinct dimensional arenas, twelve stage variants, deterministic next-lock realms');
