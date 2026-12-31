import assert from 'node:assert/strict';
import {PartyRoyale, MiniTrial, TILES, botTrial} from '../apps/web/src/games/bizness-party-room/party-royale-engine.ts';
for(const n of [1,2,3,4]){const b=new PartyRoyale(17,5,n);assert.equal(b.seats.filter(x=>!x.bot).length,n);assert.equal(b.seats.length,4);for(let round=1;round<=5;round++){for(let i=0;i<4;i++){assert.equal(b.active,i);assert.equal(b.round,round);assert.ok(b.roll());assert.ok(b.rollValue>=1&&b.rollValue<=9);if(b.phase==='shop'||b.phase==='crown'||b.phase==='portal'){const balance=b.current.coins;const phase=b.phase;const buy=phase==='shop'?balance>=5&&!b.current.boost:phase==='crown'&&balance>=20;assert.ok(b.purchase(buy));}assert.ok(b.seats.every(x=>x.pos>=0&&x.pos<TILES.length&&x.coins>=0));}assert.equal(b.phase,'minigame');assert.ok(!b.roll());for(let i=0;i<4;i++)assert.ok(b.submitMini(90*i));assert.equal(b.phase,'results');assert.ok(!b.submitMini(999));assert.ok(b.next());}assert.equal(b.phase,'finished');assert.equal(b.standings().length,4);assert.ok(!b.roll());}
for(let k=0;k<4;k++){const m=new MiniTrial(k,169),n=new MiniTrial(k,169);assert.equal(m.target,n.target);m.tick(k===2?.7:.1);let target=k===3?4:m.target;if(k===3&&m.target%2!==0){m.tick(1.2);target=4}m.tap(target);const score=m.score;assert.equal(m.tap(target),false);assert.equal(m.score,score);for(let i=0;i<120;i++)m.tick(.1);assert.equal(m.done,true);assert.equal(m.tap(0),false);assert.equal(botTrial(k,169,1),botTrial(k,169,1));}
console.log('PARTY_ROYALE_ENGINE_PASS: four-player turns, purchase bounds, five complete rounds, seeded minigames, single attempts, bot replay and winner');
const crown=new MiniTrial(3,1);assert.equal(crown.target%2,0);crown.hold(true);crown.tick(.5);assert.equal(crown.score,50);crown.hold(false);crown.tick(.25);assert.equal(crown.score,50);const crown30=new MiniTrial(3,1),crown60=new MiniTrial(3,1);crown30.hold(true);crown60.hold(true);for(let i=0;i<30;i++)crown30.tick(1/30);for(let i=0;i<60;i++)crown60.tick(1/60);assert.equal(crown30.score,crown60.score);console.log('PARTY_ROYALE_CROWN_HOLD_PASS: release and equal elapsed-time score at 30/60Hz');
for(const world of [0,1,2,3])for(const relaxed of [false,true]){
 const b=new PartyRoyale(5,10,4,world,relaxed);assert.equal(b.tiles.length,24);assert.equal(b.tiles.filter(x=>x==='crown').length,2);
 for(let k=0;k<8;k++){
  const t=new MiniTrial(k,5,relaxed);t.tick(t.period*.6);if(k===3){t.hold(true);t.tick(.1);t.hold(false)}else{const ix=k===2?4:t.choice;assert.ok(t.tap(ix), 'valid action '+k);assert.ok(t.score>0)}
  t.tick(t.duration);assert.ok(t.done);assert.equal(t.elapsed,relaxed?18:12);
 }
}
console.log('PARTY_ROYALE_FAMILY_PASS: three boards, eight challenge rules, relaxed pacing');

// New games: explicit movement, timed intercept, timed throw, and three-step memory.
for(const relaxed of [false,true]){
 const courier=new MiniTrial(8,123,relaxed);const original=courier.position;assert.equal(courier.tap((original+4)%9),false);assert.equal(courier.position,original);
 const goal=courier.target;
 while(courier.position!==goal){const current=courier.position;const next=courier.neighbors.find(i=>Math.abs(i%3-goal%3)+Math.abs(Math.floor(i/3)-Math.floor(goal/3))<Math.abs(current%3-goal%3)+Math.abs(Math.floor(current/3)-Math.floor(goal/3)));assert.ok(next!==undefined);courier.tick(.16);assert.ok(courier.tap(next));}
 assert.equal(courier.score,100);assert.equal(courier.tap(courier.neighbors[0]),false);
 const meteor=new MiniTrial(9,123,relaxed);assert.ok(meteor.tap(meteor.choice));meteor.tick(meteor.period+.01);assert.equal(meteor.score,120);
 const hoops=new MiniTrial(10,123,relaxed);assert.equal(hoops.tap(hoops.choice),false);hoops.tick(hoops.period*.58);assert.ok(hoops.tap(hoops.choice));assert.equal(hoops.score,150);assert.equal(hoops.tap(hoops.choice),false);
 const workshop=new MiniTrial(11,123,relaxed);assert.equal(workshop.tap(workshop.sequence[0]),false);workshop.tick(workshop.period*.50);for(const key of workshop.sequence){workshop.tick(.15);assert.ok(workshop.tap(key));}assert.equal(workshop.score,300);
 for(let k=8;k<12;k++){assert.equal(botTrial(k,123,1,relaxed),botTrial(k,123,1,relaxed));assert.ok(botTrial(k,123,1,relaxed)>0);}
}
const team=new PartyRoyale(5,15,4,3,false,true);
team.phase='shop';assert.ok(team.choose('shield'));assert.equal(team.seats[0].shield,true);assert.equal(team.seats[0].coins,6);
team.active=0;team.phase='portal';team.current.pos=3;assert.ok(team.choose('warp'));assert.equal(team.seats[0].pos,7);
team.active=0;team.phase='portal';const coins=team.current.coins;assert.ok(team.choose('skip'));assert.equal(team.seats[0].coins,coins+4);
team.active=0;team.phase='shop';assert.equal(team.choose('shield'),false);
team.active=0;team.phase='roll';team.current.pos=0;const trap=team.tiles.findIndex(x=>x==='trap');team.current.pos=(trap+22)%24;team.seed=0;assert.ok(team.roll());assert.equal(team.seats[0].shield,false);
team.phase='minigame';team.miniSeat=0;team.miniScores=[];const before=team.seats.map(s=>s.coins);[200,100,300,100].forEach(n=>assert.ok(team.submitMini(n)));assert.deepEqual(team.seats.map((s,i)=>s.coins-before[i]),[12,5,12,5]);assert.equal(team.crewStandings()[0].last,500);
console.log('PARTY_ROYALE_EXPANSION_PASS: four worlds, navigation, catch, shot timing, sequences, portal branches, shield consumption and 2v2 rewards');

// Minigame reward fairness: empty submissions cannot win participation coins.
// Tag combos only pay participating paired humans/bots.
for(const teams of [false,true]){
 const game=new PartyRoyale(44,5,4,0,false,teams,4,teams);game.phase='minigame';game.round=teams?2:1;
 const starting=game.seats.map(x=>x.coins);
 for(let i=0;i<4;i++)game.submitMini(0,[]);
 assert.deepEqual(game.seats.map(x=>x.coins),starting);
}
const mixed=new PartyRoyale(12,5,4,0,false,true,4,true);mixed.phase='minigame';mixed.round=2;
 [500,0,0,0].forEach(n=>mixed.submitMini(n));assert.ok(mixed.seats[0].coins>10);assert.equal(mixed.seats[2].coins,10);
for(let k=0;k<16;k++)for(const relaxed of [false,true]){
 const a=botTrial(k,91,4,relaxed),b=botTrial(k,91,4,relaxed);
 assert.equal(a,b);assert.ok(a>=0&&a<=1200);
}
console.log('PARTY_ROYALE_COMPETITION_PASS: zero-score players earn no coins, pair participation verified, bounded reproducible AI skills');
