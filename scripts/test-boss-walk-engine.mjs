import assert from 'node:assert/strict';
import {BossDuel,BOSSES,TICK,ATTACKS} from '../apps/web/src/pages/games/boss-walk-engine.ts';
const run=(d,ms)=>{for(let n=0;n<Math.ceil(ms/TICK);n++)d.tick();};
const fresh=(mode='local',difficulty=2)=>new BossDuel(BOSSES[0],BOSSES[1],mode,difficulty);
const close=d=>{d.setMove(0,1);run(d,1600);d.setMove(0,0);assert.ok(Math.abs(d.actors[0].x-d.actors[1].x)<=14);};
let d=fresh();const start=d.actors[1].hp;assert.ok(d.command(0,'jab'));run(d,300);assert.equal(d.actors[1].hp,start,'out of range never deals damage');close(d);assert.ok(d.command(0,'jab'));run(d,65);assert.equal(d.actors[1].hp,start,'windup never deals early damage');run(d,65);assert.ok(d.actors[1].hp<start);assert.ok(d.actors[0].combo===1);
run(d,160);assert.ok(d.command(0,'hook'));run(d,500);assert.ok(d.actors[0].bestCombo>=2,'real chain counts consecutive contacts');
d=fresh();close(d);assert.ok(d.command(0,'jab'));assert.ok(d.command(1,'guard'));run(d,190);assert.equal(d.actors[1].hp,start,'timed guard parries');assert.equal(d.effects.at(-1).kind,'parry');assert.ok(d.actors[0].stunUntil>d.time);
d=fresh();close(d);assert.ok(d.command(1,'guard'));assert.ok(d.command(0,'sweep'));run(d,190);assert.ok(d.actors[1].hp<start,'low sweep beats guarding');
d=fresh();assert.ok(d.command(0,'dash'));run(d,220);assert.ok(d.actors[0].x>40);assert.ok(d.actors[0].stamina<100);assert.equal(d.command(0,'finisher'),false,'no free finishers');close(d);d.actors[0].rage=d.actors[0].maxRage;assert.ok(d.command(0,'finisher'));run(d,450);assert.ok(d.actors[1].hp<start-30);assert.ok(d.effects.some(e=>e.kind==='finisher'));assert.ok(d.actors[0].rage<d.actors[0].maxRage);
d=fresh();for(let round=1;round<=2;round++){close(d);for(let n=0;n<20&&d.phase==='fight';n++){close(d);if(d.command(0,'hook'))run(d,550);}assert.equal(d.roundWins[0],round);if(round===1){assert.equal(d.phase,'break');run(d,2400);assert.equal(d.round,2);assert.equal(d.actors[1].hp,start);}}assert.equal(d.end,true);assert.equal(d.winner,0);assert.equal(d.command(0,'jab'),false);
d=fresh('online');run(d,3000);assert.equal(d.actors[1].x,73,'no phantom online AI');assert.equal(d.actors[0].hp,BOSSES[0].hp);
d=fresh('campaign',3);run(d,5000);assert.ok(d.actors[1].x<73);assert.ok(d.actors[0].hp<BOSSES[0].hp||d.actors[1].attack,'AI approaches and attacks rather than random damage');assert.ok(d.effects.length<=14);
assert.deepEqual(Object.keys(ATTACKS).sort(),['finisher','hook','jab','kick','sweep','throw','uppercut']);
console.log('BOSS_WALK_ENGINE_PASS range, timed impact, chains, parry, sweep, dash, earned finisher, two-round victory, adaptive opponent and no online bot');

// Launches and throws are physical states, not cosmetic overlays.
d=fresh();close(d);assert.ok(d.command(0,'uppercut'));run(d,290);assert.ok(d.actors[1].air>0);assert.ok(d.actors[1].vy>0);run(d,840);assert.equal(d.actors[1].air,0);
d=fresh();close(d);assert.ok(d.command(1,'guard'));assert.ok(d.command(0,'throw'));run(d,300);assert.ok(d.actors[1].hp<start-15);assert.ok(d.actors[1].downUntil>d.time);assert.equal(d.command(1,'jab'),false);
d=fresh('rumble',3);assert.equal(d.actors.length,4);assert.equal(new Set(d.actors.map(x=>x.boss.key)).size,4);assert.equal(d.seconds,120);assert.equal(d.alive,4);run(d,4000);assert.ok(d.actors.slice(1).some(a=>a.hp<a.maxHp),'three actual rivals fight each other');for(let i=0;i<7300&&!d.end;i++)d.tick();assert.equal(d.end,true);assert.ok(d.eliminations.length>=1);assert.equal(new Set(d.eliminations).size,d.eliminations.length);assert.ok(d.winner===null||d.actors[d.winner].hp>0);assert.equal(d.command(0,'jab'),false);
console.log('BOSS_ROYAL_RUMBLE_ENGINE_PASS four distinct independent fighters, free-for-all targets and eliminations, 120s time limit, launch physics, guard-break grapple and knockdown');
