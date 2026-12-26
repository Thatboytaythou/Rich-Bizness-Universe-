import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-cloud.ts'],bundle:true,write:false,format:'esm'});
const {createEvolutionCloud,cleanEvolutionCheckpoint,sameEvolutionCheckpoint,EVOLUTION_CLOUD_KEY}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const fresh=()=>cleanEvolutionCheckpoint(null),copy=v=>structuredClone(v);
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
const rows=new Map(),writes=[];let offline=false,loseWrite=false,delayWrite=null,delayRead=null;
const send=async(owner,revision,state)=>{
 if(offline)throw Error('Offline');
 if(state===null&&delayRead)await delayRead;
 if(state&&delayWrite)await delayWrite;
 let row=rows.get(owner)??{revision:0,state:null,blocked_species:[]};let accepted=true,reason='';
 if(state){
  if(revision!==row.revision){accepted=false;reason='Stale revision';}
  else if(row.blocked_species.some(id=>Object.hasOwn(state.progress.xp,id))){accepted=false;reason='Traded-away creature';}
  else if(!row.state||!sameEvolutionCheckpoint(row.state,state)){row={...row,state:copy(state),revision:revision+1};rows.set(owner,row);writes.push({owner,revision:row.revision});}
  if(loseWrite){loseWrite=false;throw Error('Lost response after commit');}
 }
 return {owner,...copy(row),accepted,reason};
};
function device(account,initial=fresh(),previous){
 let current=copy(initial),owner=account,applyAllowed=true,status,applyCount=0;const map=previous??new Map();
 const cloud=createEvolutionCloud({account,owner:()=>owner,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},current:()=>current,canApply:()=>applyAllowed,apply:s=>{applyCount++;current=s;return true;},send,changed:s=>status=s});
 return{cloud,map,get:()=>current,set:v=>current=copy(v),owner:v=>owner=v,active:v=>applyAllowed=!v,status:()=>status,applied:()=>applyCount};
}
const advanced=fresh();advanced.progress.wins=1;advanced.progress.zone=1;advanced.progress.xp['gold-sentinel']=2;advanced.progress.xp['iron-vesper']=0;advanced.expedition.records[0]={x:2,y:5,accepted:true,relic:false,wild:false,dungeon:false,boss:false,claimed:false};
const phone=device(a,advanced),pc=device(a),other=device(b),guest=device('guest',advanced);
await phone.cloud.sync();assert.equal(phone.cloud.status().phase,'saved');assert.equal(rows.get(a).revision,1,'existing account local checkpoint imported');
await pc.cloud.sync();assert.ok(sameEvolutionCheckpoint(pc.get(),advanced));assert.equal(pc.applied(),1,'fresh PC hydrates an existing Rich ID');
await other.cloud.sync();assert.equal(other.get().progress.wins,0);assert.equal(rows.get(b).revision,1);await guest.cloud.sync();assert.equal(guest.cloud.status().phase,'guest');assert.ok(!rows.has('guest'));
// A lost HTTP response after the server committed must not duplicate a revision or erase the device.
const p=copy(phone.get());p.expedition.records[0].x=3;phone.set(p);offline=true;phone.cloud.note();await phone.cloud.sync();assert.equal(phone.cloud.status().phase,'unavailable');assert.equal(phone.get().expedition.records[0].x,3);
offline=false;loseWrite=true;await phone.cloud.sync();assert.equal(rows.get(a).revision,2);assert.equal(phone.cloud.status().phase,'unavailable');await phone.cloud.sync();assert.equal(rows.get(a).revision,2);assert.equal(phone.cloud.status().phase,'saved');
// Fresh state is never installed in the middle of an adventure or battle.
pc.active(true);await pc.cloud.sync();assert.equal(pc.get().expedition.records[0].x,2);assert.equal(pc.cloud.status().phase,'pending');pc.active(false);await pc.cloud.sync();assert.equal(pc.get().expedition.records[0].x,3);
// Different offline local changes are preserved, not automatically merged into a newer cloud state.
pc.get().expedition.records[0].x=4; /* In-game map movement mutates the installed object in place. */const later=copy(phone.get());later.expedition.records[0].y=4;phone.set(later);await phone.cloud.sync();assert.equal(rows.get(a).revision,3);
await pc.cloud.sync();assert.equal(pc.cloud.status().phase,'conflict');assert.equal(pc.get().expedition.records[0].x,4);assert.equal(rows.get(a).state.expedition.records[0].y,4);assert.ok(pc.cloud.status().canRestore);
assert.equal(await pc.cloud.restore(),true);assert.equal(pc.get().expedition.records[0].x,3);assert.equal(pc.get().expedition.records[0].y,4);assert.equal(JSON.parse(pc.cloud.backup()).checkpoint.expedition.records[0].x,4);
// A new controller on the same device uses saved revision metadata, not an unconditional overwrite.
const reopened=device(a,pc.get(),pc.map);await reopened.cloud.sync();assert.equal(reopened.cloud.status().revision,3);assert.ok(pc.map.has(EVOLUTION_CLOUD_KEY+':'+a));
// Local writes arriving during an in-flight save queue the actual latest snapshot.
let release;delayWrite=new Promise(r=>release=r);const first=copy(phone.get());first.expedition.records[0].x=4;phone.set(first);const flight=phone.cloud.sync();await new Promise(r=>setTimeout(r,10));const second=copy(first);second.expedition.records[0].x=5;phone.set(second);phone.cloud.note();delayWrite=null;release();await flight;assert.equal(rows.get(a).state.expedition.records[0].x,5);assert.equal(phone.cloud.status().phase,'saved');
// Account changes during requests cannot hydrate another player's in-memory save.
let unblock;delayRead=new Promise(r=>unblock=r);const stale=device(a),inFlight=stale.cloud.sync();stale.owner(b);delayRead=null;unblock();await inFlight;assert.equal(stale.applied(),0);assert.equal(stale.get().progress.wins,0);
// A trade bumps the same revision; an old or new attempted reintroduction is not silently accepted.
let trade=rows.get(a);const traded=copy(trade.state);delete traded.progress.xp['iron-vesper'];rows.set(a,{revision:trade.revision+1,state:traded,blocked_species:['iron-vesper']});await phone.cloud.sync();assert.ok(!Object.hasOwn(phone.get().progress.xp,'iron-vesper'));assert.deepEqual(phone.cloud.blockedSpecies(),['iron-vesper']);const tamper=copy(phone.get());tamper.progress.xp['iron-vesper']=7;phone.set(tamper);await phone.cloud.sync();assert.equal(phone.cloud.status().phase,'conflict');assert.ok(!Object.hasOwn(rows.get(a).state.progress.xp,'iron-vesper'));
for(const d of [phone,pc,other,guest,reopened,stale])d.cloud.dispose();
console.log('HERO_EVOLUTION_CLOUD_PASS account import, fresh-device restore, explicit backup, stale conflict, offline/lost replies, queued writes, scope isolation and trade tombstone');
