import assert from 'node:assert/strict';
import {createCity,loadCareer,startCity,tick,active,strike,boost,buy,pause,resume,rideToggle,GARAGE,blocked,BUILDINGS} from '../apps/web/src/pages/games/smoke-city-engine.ts';
const old={parts:7,cash:500,mission:1,x:0,y:0,upgrades:['armor'],xp:42,best:1234,ride:false};
const c=loadCareer(old);assert.equal(c.x,0);assert.equal(c.y,0);assert.equal(c.parts,7);const s=createCity(c);
startCity(s,'campaign',1);assert.equal(c.parts,7);assert.equal(s.earned,0);assert.equal(s.hp,140);assert.equal(buy(s,'engine'),false);
function move(s,target){for(let i=0;i<1200&&Math.hypot(s.x-target.x,s.y-target.y)>20&&active(s);i++){const dx=target.x-s.x,dy=target.y-s.y,l=Math.hypot(dx,dy);tick(s,dx/l,dy/l,.03);}}
function complete(s){while(s.phase==='route')move(s,{...s.target});assert.equal(s.phase,'crew');const boss=s.rivals.some(e=>e.boss);for(let i=0;i<1800&&s.phase==='crew';i++){const target=s.rivals[0];if(target){const dx=target.x-s.x,dy=target.y-s.y,l=Math.hypot(dx,dy);if(l>35)tick(s,dx/l,dy/l,.03);else tick(s,0,0,.03);if(l<130&&s.boost>=30&&s.cooldown===0)strike(s,true);else if(l<80&&s.cooldown===0)strike(s);}else tick(s,0,0,.03);}assert.equal(s.phase,'return');if(boss)assert.equal(s.bossDown,true);const parts=s.career.parts,earned=s.earned;assert.ok(earned>0);while(s.phase==='return')move(s,{...s.target});assert.equal(s.phase,'won');assert.equal(s.career.parts,parts+earned);}
complete(s);assert.equal(c.mission,2);assert.equal(c.upgrades.includes('armor'),true);assert.equal(buy(s,'engine'),true);assert.equal(buy(s,'engine'),false);const bank=c.parts;startCity(s,'campaign',1);assert.equal(c.parts,bank);complete(s);assert.equal(c.mission,3);startCity(s,'campaign',1);complete(s);assert.equal(s.bossDown,true);assert.equal(c.mission,4);
// Nitro, stop, pause, zero drift, failure preservation and separate mode timing.
startCity(s,'local',1);assert.equal(boost(s),true);assert.equal(rideToggle(s),true);tick(s,1,0,.03);const x=s.x;pause(s);tick(s,1,0,.03);assert.equal(s.x,x);resume(s);tick(s,0,0,.03);assert.equal(s.x,x);assert.equal(c.parts>bank,true);
assert.equal(BUILDINGS.length,24);assert.ok(blocked(40,40));assert.equal(blocked(GARAGE.x,GARAGE.y,12),false);
const collision=createCity(loadCareer({}));startCity(collision,'campaign',1);for(let i=0;i<180;i++)tick(collision,-1,-1,.03);assert.equal(blocked(collision.x,collision.y,12),false);
// Losing or aborting the simulation cannot consume the old bank.
const loss=createCity(loadCareer({parts:9,cash:400}));startCity(loss,'survival',3);for(let i=0;i<3000&&active(loss);i++)tick(loss,0,0,.03);assert.equal(loss.phase,'lost');assert.equal(loss.career.parts,9);assert.equal(loss.career.cash,400);
console.log('SMOKE_CITY_ENGINE_PASS legacy bank, three jobs including Kingpin, returns, garage and input lifecycle');
