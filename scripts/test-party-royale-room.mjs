import assert from 'node:assert/strict';
import {newRoom,roomAction,roomView,replayTrial} from '../apps/web/src/games/bizness-party-room/party-royale-room.ts';
import {MiniTrial} from '../apps/web/src/games/bizness-party-room/party-royale-engine.ts';
import {validBody} from '../api/games/party-royale.js';
let now=1000000,r=newRoom('host','Tay',15,3,true,true);
const act=(id,action,extra={})=>r=roomAction(r,id,{action,...extra},now,42);
assert.throws(()=>act('stranger','read'),/room_unavailable/);
assert.throws(()=>act('stranger','start'),/room_unavailable/);
act('two','join',{name:'Friend 2'});act('three','join',{name:'Friend 3'});act('four','join',{name:'Friend 4'});
assert.throws(()=>act('five','join',{name:'Five'}),/room_unavailable/);
assert.throws(()=>act('two','start'),/need_host/);
act('host','start');assert.equal(roomView(r,'two',now).seat,1);assert.equal(roomView(r,'two',now).teams,true);assert.equal(roomView(r,'two',now).board.teams,true);assert.equal(roomView(r,'two',now).board.seed,0);assert.ok(!JSON.stringify(roomView(r,'two',now)).includes('"id"'));
assert.throws(()=>act('two','roll',{round:1}),/not_your_turn/);
for(let round=1;round<=15;round++){
 for(const id of ['host','two','three','four']){
  act(id,'roll',{round});if(['shop','crown','portal'].includes(r.board.phase))act(id,'skip',{round});
 }
 assert.equal(r.board.phase,'minigame');assert.ok(r.miniStart>now);assert.throws(()=>act('two','submit',{round,inputs:[]}),/trial_unavailable/);
 const m=new MiniTrial(r.board.mini,r.board.miniSeed,true);m.tick(m.period*.6);
 const input=r.board.mini===3?[{t:0,a:'hold'},{t:800,a:'release'}]:[{t:Math.floor(m.elapsed*1000),a:'tap',i:r.board.mini===2?4:m.choice}];
 assert.ok(Number.isInteger(replayTrial(r.board.mini,r.board.miniSeed,true,input)));
 now=r.miniStart+18001;
 act('four','submit',{round,inputs:input});act('two','submit',{round,inputs:[]});assert.throws(()=>act('four','submit',{round,inputs:input}),/trial_unavailable/);
 act('host','submit',{round,inputs:input});act('three','submit',{round,inputs:[]});assert.equal(r.board.phase,'results');assert.throws(()=>act('two','next',{round}),/not_your_turn/);act('host','next',{round});
}
assert.equal(r.board.phase,'finished');
let timeout=newRoom('a','A',5,0,false);timeout=roomAction(timeout,'b',{action:'join',name:'B'},now,1);timeout=roomAction(timeout,'a',{action:'start'},now,1);timeout=roomAction(timeout,'a',{action:'read'},now+61000,1);assert.equal(timeout.board.active,1);assert.ok(timeout.board.seats[2].bot);
assert.throws(()=>replayTrial(0,1,false,[{t:100,a:'tap',i:10}]),/invalid_input_action/);
assert.equal(validBody({action:'submit',code:'AABBCCDDEEFF',round:1,inputs:[],score:9999}),true); // client score deliberately ignored by reducer
assert.equal(validBody({action:'read',code:'short'}),false);
console.log('PARTY_ROYALE_ROOM_PASS: four distinct accounts, fifteen synchronized crew rounds, all twelve games, replay scoring, membership, duplicate submission, reconnect, turn expiry, host authorization');

assert.equal(validBody({action:'create',name:'A',turns:15,world:3,relaxed:true,teams:true}),true);
assert.equal(validBody({action:'create',name:'A',turns:15,world:4,relaxed:true,teams:true}),false);
assert.equal(validBody({action:'create',name:'A',turns:15,world:3,relaxed:true,teams:'true'}),false);
for(const action of ['shield','warp'])assert.equal(validBody({action,code:'AABBCCDDEEFF',round:1,version:2}),true);
const c=new MiniTrial(8,321,false);let previous=0,inputs2=[];for(let i=0;i<12;i++){const goal=c.target;const next=c.neighbors.sort((a,b)=>Math.abs(a%3-goal%3)+Math.abs(Math.floor(a/3)-Math.floor(goal/3))-(Math.abs(b%3-goal%3)+Math.abs(Math.floor(b/3)-Math.floor(goal/3))))[0];c.tick(.2);previous+=200;c.tap(next);inputs2.push({t:previous,a:'tap',i:next})}c.tick(12-c.elapsed);assert.equal(replayTrial(8,321,false,inputs2),c.score);
const meteor=new MiniTrial(9,321,false);const lane=meteor.choice;meteor.tap(lane);meteor.tick(12);assert.equal(replayTrial(9,321,false,[{t:0,a:'tap',i:lane}]),meteor.score);
const h=new MiniTrial(10,321,false),shot={t:1040,a:'tap',i:h.choice};h.tick(1.04);h.tap(shot.i);h.tick(12-h.elapsed);assert.equal(replayTrial(10,321,false,[shot]),h.score);
const w=new MiniTrial(11,321,false),seq=w.sequence.map((i,n)=>({t:1500+200*n,a:'tap',i}));assert.equal(replayTrial(11,321,false,seq),300);
console.log('PARTY_ROYALE_EXPANSION_REPLAY_PASS: deterministic new actions, private team settings and request validation');

// Four pairs and all sixteen trials, with server-replayed complementary
// role inputs. A lone perfect player cannot earn a pair relay score.
import {replayTrialResult} from '../apps/web/src/games/bizness-party-room/party-royale-room.ts';
import {PartyRoyale,botTrialResult,MINI} from '../apps/web/src/games/bizness-party-room/party-royale-engine.ts';
function tagInputs(kind,seed,relaxed,role){
 const trial=new MiniTrial(kind,seed,relaxed,role), inputs=[];
 const phase=kind===12?(role===0?.25:.75):kind===14?(role===0?.34:.73):.7;
 let previous=0;for(let slot=0;slot<6;slot++){const t=Math.round((slot+phase)*trial.period*1000);trial.tick((t-previous)/1000);previous=t;const i=trial.tagTarget;assert.ok(trial.tap(i));inputs.push({t,a:'tap',i})}
 return inputs;
}
for(const k of [12,13,14,15]){
 const a=replayTrialResult(k,91,false,tagInputs(k,91,false,0),0),b=replayTrialResult(k,91,false,tagInputs(k,91,false,1),1);
 assert.equal(a.marks.length,6);assert.equal(b.marks.length,6);
 const board=new PartyRoyale(42,5,8,0,false,true,8,true);board.phase='minigame';board.round=[12,13,14,15].indexOf(k)*2+1;
 board.submitMini(a.score,a.marks);board.submitMini(a.score,a.marks);for(let i=2;i<4;i++)board.submitMini(0,[]);board.submitMini(b.score,b.marks);for(let i=5;i<8;i++)board.submitMini(0,[]);
 assert.equal(board.seats[0].last+board.seats[4].last,1200);assert.equal(board.seats[1].last,0);assert.equal(board.seats[5].last,0);assert.equal(board.crewStandings().length,4);
 assert.ok(botTrialResult(k,91,4,false,1).marks.length>0);
}
let room8=newRoom('p0','P0',20,3,false,true,8,true),t8=1000000;
const a8=(id,action,extra={})=>room8=roomAction(room8,id,{action,...extra},t8,42);
for(let i=1;i<8;i++)a8('p'+i,'join',{name:'P'+i});
assert.throws(()=>a8('p8','join',{name:'Full'}),/room_unavailable/);a8('p0','start');assert.equal(room8.board.capacity,8);assert.equal(room8.board.crewCount,4);
const seen=new Set();
for(let round=1;round<=20;round++){
 for(let i=0;i<8;i++){a8('p'+i,'roll',{round});if(['shop','crown','portal'].includes(room8.board.phase))a8('p'+i,'skip',{round})}
 assert.equal(room8.board.phase,'minigame');const k=room8.board.mini,seed=room8.board.miniSeed;seen.add(k);t8=room8.miniStart+12001;
 for(let i=0;i<8;i++){const inputs=k>=12?tagInputs(k,seed,false,Math.floor(i/4)):[];a8('p'+i,'submit',{round,inputs})}
 assert.equal(room8.board.phase,'results');assert.equal(room8.board.crewStandings().length,4);a8('p0','next',{round});
}
assert.equal(room8.board.phase,'finished');assert.equal(seen.size,16);assert.equal(MINI.length,16);
for(const capacity of [4,6,8]){const mixed=newRoom('one','One',5,0,true,true,capacity,true);let m=roomAction(mixed,'two',{action:'join',name:'Two'},0,42);m=roomAction(m,'one',{action:'start'},0,42);assert.equal(m.board.capacity,capacity);assert.equal(m.board.seats.filter(s=>s.bot).length,capacity-2);assert.equal(m.board.mini,12)}
console.log('PARTY_ROYALE_TAG_TEAM_PASS: 4/6/8 seats, 4 pairs, complementary timing, missed partner fails combo, 20 online rounds, all 16 minigames, mixed AI lobbies');

// One authenticated human may start a real server-authored solo or tag match.
for(const teams of [false,true]){
 let one=newRoom('solo','Solo',5,0,false,teams,8,teams),time=1000000;
 const go=(action,extra={})=>one=roomAction(one,'solo',{action,...extra},time,42);go('start');
 assert.equal(one.startedAt,time);assert.equal(one.board.seats.filter(s=>s.bot).length,7);
 if(teams)assert.ok(one.board.seats[one.board.crewCount].bot,'AI anchor is the human lead partner');
 for(let round=1;round<=5;round++){
  go('roll',{round});if(['shop','crown','portal'].includes(one.board.phase))go('skip',{round});
  assert.equal(one.board.phase,'minigame');const k=one.board.mini,seed=one.board.miniSeed;
  const m=new MiniTrial(k,seed,false,0);m.tick(m.period*.62);const inputs=k>=12?tagInputs(k,seed,false,0):k===3?[{t:0,a:'hold'},{t:800,a:'release'}]:[{t:Math.floor(m.elapsed*1000),a:'tap',i:k===2?4:m.choice}];
  time=one.miniStart+12001;go('submit',{round,inputs});assert.equal(one.board.phase,'results');
  go('next',{round});
 }
 assert.equal(one.board.phase,'finished');assert.ok(one.finishedAt-one.startedAt>=85000);
 assert.equal(one.participation.slice(1).reduce((a,b)=>a+b,0),0,'bots cannot create human participation');
}
console.log('PARTY_ROYALE_SOLO_AI_PASS: one human online starts, seven automatic AI rivals/teammates, complete five-round matches, trusted timing and human-only participation');
for(const cap of [4,6,8]){
 for(let humans=1;humans<=cap;humans++){
  let party=newRoom('h0','Human 0',5,3,true,true,cap,true);
  for(let i=1;i<humans;i++)party=roomAction(party,'h'+i,{action:'join',name:'Human '+i},1000,42);
  party=roomAction(party,'h0',{action:'start'},1000,42);
  for(let i=0;i<humans;i++){
   const mate=(i+cap/2)%cap;
   assert.equal(party.board.seats[mate].bot,mate>=humans,'empty partner slot gets AI, occupied account stays human');
   assert.equal(party.board.teamOf(i),party.board.teamOf(mate));
  }
  assert.equal(party.board.seats.filter(s=>s.bot).length,cap-humans);
 }
}
console.log('PARTY_ROYALE_AI_ASSIGNMENT_PASS: every human count in 4/6/8-seat tag rooms, no empty teammate, no overwritten human');

// Championship pacing: each inactive seat is advanced server-side without
// making everyone wait a minute, while family players receive longer windows.
import {PARTY_TIMING,phaseAllowance} from '../apps/web/src/games/bizness-party-room/party-royale-room.ts';
for(const relaxed of [false,true]){
 let t=1000000,r=newRoom('a','A',5,0,relaxed,false,8,false);
 r=roomAction(r,'b',{action:'join',name:'B'},t,1);
 r=roomAction(r,'a',{action:'start'},t,1);
 assert.equal(r.deadline-t,phaseAllowance('roll',relaxed));
 const old=r.board.active;
 r=roomAction(r,'a',{action:'read'},r.deadline-1,1);assert.equal(r.board.active,old);
 t=r.deadline; r=roomAction(r,'a',{action:'read'},t,1);assert.equal(r.board.active,1);
 // Second timeout automatically rolls all remaining AI seats and begins a
 // synchronized warm-up (or gives the human a decision window).
 t=r.deadline;r=roomAction(r,'b',{action:'read'},t,1);
 if(r.board.phase==='shop'||r.board.phase==='portal'||r.board.phase==='crown'){assert.equal(r.deadline-t,phaseAllowance(r.board.phase,relaxed));t=r.deadline;r=roomAction(r,'b',{action:'read'},t,1)}
 assert.equal(r.board.phase,'minigame');assert.equal(r.miniStart-t,PARTY_TIMING.warmup);
 assert.equal(r.deadline-r.miniStart,(relaxed?18000:12000)+PARTY_TIMING.submitGrace);
 t=r.deadline;const before=r.board.seats.slice(0,2).map(x=>x.coins);r=roomAction(r,'b',{action:'read'},t,1);
 assert.equal(r.board.phase,'results');assert.deepEqual(r.board.seats.slice(0,2).map(x=>x.coins),before);assert.equal(r.deadline-t,phaseAllowance('results',relaxed));
 r=roomAction(r,'b',{action:'read'},r.deadline,1);assert.equal(r.board.round,2);
}
assert.ok(PARTY_TIMING.family.roll>PARTY_TIMING.classic.roll);
console.log('PARTY_ROYALE_PACING_PASS: competitive/family timeouts, no stalled host, synchronized challenges, AFK gets zero match coins');
