import assert from 'node:assert/strict';
import {upcomingTournaments,resolveTournament,newTournament,registerTournament,advanceTournament,createTournamentRoom,tournamentView,checkInTournament,CUP_START_GRACE} from '../apps/web/src/games/bizness-party-room/party-royale-tournament.ts';
import {roomAction,restoreBoard} from '../apps/web/src/games/bizness-party-room/party-royale-room.ts';
import {MiniTrial,championshipDeck} from '../apps/web/src/games/bizness-party-room/party-royale-engine.ts';
import {tournamentRequest} from '../apps/web/src/games/bizness-party-room/party-royale-tournament-server.ts';
import {validBody} from '../api/games/party-royale.js';
const now=Date.parse('2026-12-31T02:00:00Z'),slots=upcomingTournaments(now);
assert.equal(slots.length,6);assert.equal(slots[0].key,'2027-01-02-solo');assert.equal(slots[1].key,'2027-01-03-tag');assert.equal(resolveTournament('2027-01-04-solo',now),undefined);
assert.equal(validBody({action:'tournament_enter',event:slots[0].key,stage:'final'}),true);assert.equal(validBody({action:'tournament_enter',event:'fake',stage:'final'}),false);
const people=Array.from({length:8},(_,i)=>({id:'p'+i,name:'Player '+(i+1)}));
function actualInput(kind,seed,relaxed,role){
 const m=new MiniTrial(kind,seed,relaxed,role),inputs=[];let last=0;
 if(kind===3){for(let t=0;t<m.duration*1000;t+=200){m.tick((t-last)/1000);last=t;const active=m.target%2===0;if(active!==m.held){m.hold(active);inputs.push({t,a:active?'hold':'release'})}}return inputs}
 if(kind===8){for(let t=200;t<m.duration*1000;t+=200){m.tick((t-last)/1000);last=t;const target=m.target;const distance=a=>Math.abs(a%3-target%3)+Math.abs(Math.floor(a/3)-Math.floor(target/3));const i=m.neighbors.sort((a,b)=>distance(a)-distance(b))[0];if(i!==undefined){m.tap(i);inputs.push({t,a:'tap',i})}}return inputs}
 if(kind===11){for(let t=50;t<m.duration*1000;t+=50){m.tick((t-last)/1000);last=t;if(!m.reveal&&!m.pressed&&t%200===0){const i=m.sequence[m.sequenceStep];if(i!==undefined){m.tap(i);inputs.push({t,a:'tap',i})}}}return inputs}
 const phase=kind===12?(role===0?.25:.75):kind===14?(role===0?.34:.73):kind>=12?.7:.6;
 for(let slot=0;;slot++){const t=Math.round((slot+phase)*m.period*1000);if(t>=m.duration*1000)break;m.tick((t-last)/1000);last=t;const i=kind>=12?m.tagTarget:kind===2?4:m.choice;m.tap(i);inputs.push({t,a:'tap',i})}
 return inputs;
}
function playRoom(room,now){
 let r=room,time=Math.max(now,room.startedAt??now);const act=(id,action,extra)=>{r=roomAction(r,id,{action,...extra},time,42)};
 for(let round=1;round<=r.board.turns;round++){
  for(const m of r.members){if(r.board.phase!=='roll')break;act(m.id,'roll',{round});if(['shop','crown','portal'].includes(r.board.phase))act(m.id,'skip',{round})}
  assert.equal(r.board.phase,'minigame');const k=r.board.mini,seed=r.board.miniSeed;time=r.miniStart+12001;
  for(let i=0;i<r.members.length;i++)act(r.members[i].id,'submit',{round,inputs:actualInput(k,seed,false,r.board.roleOf(i))});
  assert.equal(r.board.phase,'results');act(r.members[0].id,'next',{round});
 }
 assert.equal(r.board.phase,'finished');return {r,time};
}
for(const slot of slots.slice(0,2)){
 let s=newTournament();for(const p of people)s=registerTournament(s,slot,p.id,p.name,now);
 assert.equal(registerTournament(s,slot,people[0].id,'duplicate',now).members.length,8);
 assert.throws(()=>registerTournament(s,slot,'extra','Extra',now),/full/);
 assert.equal(registerTournament(s,slot,'p0','Player',now,true).members.length,7);
 assert.throws(()=>registerTournament(s,slot,'extra','Extra',slot.startsAt),/closed/);
 s=advanceTournament(s,slot,[],slot.startsAt);assert.equal(s.stages.length,2);
 assert.throws(()=>createTournamentRoom(slot,s.stages[0],slot.startsAt-1,1,'match'),/check_in_closed/);
 assert.throws(()=>createTournamentRoom(slot,s.stages[0],slot.startsAt,1,'match'),/awaiting_check_in/);
 for(const st of s.stages)for(const p of st.entrants)s=checkInTournament(s,st.key,p.id,slot.startsAt);
 const deckA=createTournamentRoom(slot,s.stages[0],slot.startsAt,42,'deck-a').board.miniOrder,deckB=createTournamentRoom(slot,s.stages[1],slot.startsAt,97,'deck-b').board.miniOrder;assert.deepEqual(deckA,deckB,'both heats share the same challenge lineup');
 const rooms=[];for(const stage of s.stages){const created=createTournamentRoom(slot,stage,slot.startsAt,42,stage.key);assert.equal(created.board.seats.length,4);assert.throws(()=>roomAction(created,'outsider',{action:'join',name:'Intruder'},slot.startsAt,42),/room_unavailable/);const {r,time}=playRoom(created,slot.startsAt);assert.ok(r.participation.every(n=>n>=3),JSON.stringify(r.participation));rooms.push({stage:stage.key,code:stage.key,state:r,expiresAt:time+1000000})}
 const finishTime=Math.max(...rooms.map(r=>r.state.finishedAt));s=advanceTournament(s,slot,rooms,finishTime);assert.equal(s.stages.length,3);let final=s.stages[2];assert.equal(final.entrants.length,4);assert.ok(final.entrants.every(p=>s.stages.slice(0,2).some(h=>h.qualified.some(q=>q.id===p.id))));
 for(const p of final.entrants)s=checkInTournament(s,'final',p.id,finishTime);final=s.stages[2];const grand=createTournamentRoom(slot,final,finishTime,55,'final-match');const f=playRoom(grand,finishTime);rooms.push({stage:'final',code:'final',state:f.r,expiresAt:f.time+1000000});
 const result=advanceTournament(s,slot,rooms,f.time);assert.equal(result.status,'complete');assert.ok(result.stages[2].champions.every(x=>final.entrants.some(p=>p.id===x.id)));
 const view=tournamentView(slot,result,rooms,people[0].id,f.time);assert.ok(!JSON.stringify(view).includes('"id"'));assert.ok(!JSON.stringify(view).includes('"code"'));
}
let partial=newTournament();for(const p of people.slice(0,5))partial=registerTournament(partial,slots[1],p.id,p.name,now);partial=advanceTournament(partial,slots[1],[],slots[1].startsAt);assert.equal(partial.stages.length,1);for(const p of partial.stages[0].entrants)partial=checkInTournament(partial,'final',p.id,slots[1].startsAt);const mixed=createTournamentRoom(slots[1],partial.stages[0],slots[1].startsAt,1,'mixed');assert.equal(mixed.board.capacity,6);assert.equal(mixed.board.seats.filter(s=>s.bot).length,1);assert.equal(mixed.board.seats[5].bot,true);assert.equal(advanceTournament(partial,slots[1],[],slots[1].startsAt+23*60000).status,'cancelled');
assert.equal(advanceTournament(newTournament(),slots[0],[],slots[0].startsAt).status,'cancelled');
console.log('PARTY_ROYALE_TOURNAMENT_PASS: recurring schedule, capped registration, withdrawal, no early entry, real solo and tag heats/finals, verified ranking, AI fill, closure, private identity');

// Minimal PostgREST-style fixture exercising the actual server orchestration,
// including compare-and-swap, idempotent stage allocation and access control.
class FixtureDB{
 tables={party_royale_tournaments:[],party_royale_rooms:[]};
 from(table){const rows=this.tables[table];let operation='select',payload,filters=[],single=false;const q={
  select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},maybeSingle(){single=true;return q},update(v){operation='update';payload=v;return q},
  upsert(v,opts){operation='upsert';payload=v;q.conflict=opts.onConflict.split(',');return q},then(resolve,reject){try{
   let result=rows.filter(r=>filters.every(f=>f(r)));
   if(operation==='upsert'){const existing=rows.find(r=>q.conflict.every(k=>r[k]===payload[k]));if(!existing){rows.push(structuredClone({...payload,version:payload.version??0}));}result=[]}
   if(operation==='update')result=result.map(r=>{Object.assign(r,structuredClone(payload));return r});
   return Promise.resolve({data:single?structuredClone(result[0]??null):structuredClone(result),error:null}).then(resolve,reject);
  }catch(e){return Promise.reject(e).then(resolve,reject)}}};return q}
}
const db=new FixtureDB(),slot=slots[0];for(const p of people)await tournamentRequest(db,p.id,{action:'tournament_register',event:slot.key,name:p.name},now);
await assert.rejects(()=>tournamentRequest(db,'outsider',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt),/not_qualified/);
const first=await tournamentRequest(db,'p0',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt);
assert.equal(first.waiting,true);assert.equal(first.code,undefined);assert.equal(db.tables.party_royale_rooms.length,0);
const second=await tournamentRequest(db,'p1',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt+90000);
assert.equal(second.waiting,true);assert.equal(db.tables.party_royale_rooms.length,0);
const duplicate=await tournamentRequest(db,'p1',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt+91000);
assert.equal(duplicate.event.stages[0].checkedIn,2);
const third=await tournamentRequest(db,'p2',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt+300000);
assert.equal(third.waiting,true);assert.equal(db.tables.party_royale_rooms.length,0);
const last=await tournamentRequest(db,'p3',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt+360000);
assert.ok(last.code);assert.equal(db.tables.party_royale_rooms.length,1);
const rowA=db.tables.party_royale_rooms[0];const start=rowA.state.startedAt;
assert.equal(start,slot.startsAt+360000+CUP_START_GRACE);
assert.equal(rowA.state.board.round,1);assert.equal(rowA.state.board.active,0);assert.equal(rowA.state.deadline,start+30000);
assert.throws(()=>roomAction(rowA.state,'p0',{action:'roll',round:1},start-1,42),/match_countdown/);
assert.equal(roomAction(rowA.state,'p0',{action:'join'},start-1,42).board.active,0);
for(const p of people.slice(0,4)){const entry=await tournamentRequest(db,p.id,{action:'tournament_enter',event:slot.key,stage:'heat-a'},start);assert.equal(entry.code,last.code);}
assert.equal(db.tables.party_royale_rooms.length,1);
console.log('PARTY_ROYALE_CHECKIN_SERVER_PASS: four staggered arrivals, no early room or turns, duplicate check-in, shared countdown, reconnect');

await assert.rejects(()=>tournamentRequest(db,'p5',{action:'tournament_enter',event:slot.key,stage:'heat-a'},slot.startsAt),/not_qualified/);
for(const p of people.slice(4))await tournamentRequest(db,p.id,{action:'tournament_enter',event:slot.key,stage:'heat-b'},slot.startsAt+360000);
for(const row of db.tables.party_royale_rooms){const played=playRoom(row.state,slot.startsAt);row.state=played.r}
const nextTime=Math.max(...db.tables.party_royale_rooms.map(x=>x.state.finishedAt));const listing=await tournamentRequest(db,'p0',{action:'tournament_list'},nextTime);
const event=listing.events.find(x=>x.key===slot.key);assert.equal(event.stages.length,3);const state=db.tables.party_royale_tournaments[0].state,final=state.stages[2];for(const p of final.entrants)await tournamentRequest(db,p.id,{action:'tournament_enter',event:slot.key,stage:'final'},nextTime);
assert.equal(db.tables.party_royale_rooms.length,3);
const finalRow=db.tables.party_royale_rooms.find(x=>x.tournament_stage==='final');const played=playRoom(finalRow.state,nextTime);finalRow.state=played.r;
const done=await tournamentRequest(db,final.entrants[0].id,{action:'tournament_list'},played.time);assert.equal(done.events.find(x=>x.key===slot.key).status,'complete');
console.log('PARTY_ROYALE_TOURNAMENT_SERVER_PASS: real endpoint orchestration, registration, qualification access, one durable room per stage and final completion');

for(const teams of [false,true]){const deck=championshipDeck(42,teams);assert.deepEqual(deck,championshipDeck(42,teams));assert.notDeepEqual(deck,championshipDeck(55,teams));assert.equal(new Set(deck).size,teams?16:12);if(teams)assert.equal(deck.slice(0,8).filter(k=>k>=12).length,4);}
console.log('PARTY_ROYALE_CHAMPIONSHIP_DECK_PASS: shared seeded selection, no repeats before exhaustion, all four tag trials spaced');
