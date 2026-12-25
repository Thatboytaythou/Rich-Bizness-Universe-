import assert from 'node:assert/strict';
import {arsenalNodes,castArt,advance,specs,authoredLane,authoredContactFace} from '../apps/web/src/pages/games/samurai-strikes.ts';
const names=Object.values(arsenalNodes).flatMap(x=>Object.values(x));
assert.equal(names.length,12);assert.equal(new Set(names).size,12);
const gaps={'Fireball':72,'Fire Wheel':72,'Fire Spin':25,'Air Blade':72,'Vine Whip':72,'Thunder Strike':72,'Thunderbolt':72,'Thunderstorm':72,'Needle Spray':72,'Ice Wall':24,'Ice Spikes':72,'Ice Kick':24};
function simulate(name,gap,y=0,duck=false,d=1){
 const a={x:192,y:0},b={x:192+d*gap,y},s=castArt(name,0,a,b),hits=[];
 advance(s,0,a,b,duck,(...h)=>hits.push(h));assert.equal(hits.length,0,name+' no instant hit');
 for(let t=16;t<=specs[name][2];t+=16)advance(s,t,a,b,duck,(...h)=>hits.push(h));
 return {hits,a,b,s};
}
for(const name of names)for(const d of [-1,1]){
 const {hits}=simulate(name,gaps[name],0,false,d);assert.ok(hits.length>0,name+' lands facing '+d);
 assert.ok(hits.length<=({'Fire Spin':3,'Needle Spray':5,'Thunderstorm':3}[name]??1),name+' cannot repeat contact in same zone');
 assert.ok(hits.every(([damage])=>damage===specs[name][3]),name+' damage spec');
 if(!['Thunder Strike','Thunderstorm','Ice Wall'].includes(name))assert.equal(simulate(name,gaps[name],120,false,d).hits.length,0,name+' can evade vertically');
 if(name==='Vine Whip')assert.ok(hits[0][1]*d<0,'pulls toward caster');
 if(name==='Ice Spikes'||name==='Air Blade')assert.ok(hits[0][2]>100,'launches');
 console.log('ARSENAL_CONTACT_PASS',name,d,hits.length);
}
for(const name of ['Fireball','Fire Wheel','Air Blade','Vine Whip','Thunderbolt','Needle Spray','Ice Kick','Ice Spikes','Fire Spin'])assert.equal(simulate(name,300).hits.length,0,name+' range miss');
assert.equal(simulate('Fireball',72,0,true).hits.length,0,'duck under Fireball');
assert.equal(simulate('Thunderbolt',72,0,true).hits.length,0,'duck under Thunderbolt');
const a={x:100,y:0},b={x:145,y:0},wall=castArt('Ice Wall',0,a,b);
advance(wall,110,a,b,false,()=>{});b.x=120;advance(wall,140,a,b,false,()=>{});assert.ok(b.x>=137,'wall blocks ground crossing');b.y=50;b.x=114;advance(wall,170,a,b,false,()=>{});assert.equal(b.x,114,'jump over wall');
b.y=0;b.x=127;advance(wall,190,a,b,false,()=>{});assert.ok(b.x<=111,'wall remembers landing side');advance(wall,1490,a,b,false,()=>{});assert.equal(advance(wall,1490,a,b,false,()=>{}),false,'wall expires');
console.log('ARSENAL_12_PASS both directions, range, jump/duck, pull, launch, wall collision and expiry');

for(const name of ['Needle Spray','Ice Spikes','Fire Spin','Thunderstorm']){
 const a={x:100,y:0},b={x:155,y:0},s=castArt(name,0,a,b);
 const at=name==='Needle Spray'?280:name==='Ice Spikes'?535:name==='Fire Spin'?430:840;
 advance(s,at,a,b,false,()=>assert.fail('visual reconstruction cannot cause damage'),true);
 const existing=s.zones.map(z=>z.index);assert.ok(existing.length>0,name);
 const bit=name==='Ice Spikes'?1:1<<existing[0];advance(s,at,a,b,false,()=>assert.fail('visual-only'),true,bit);
 assert.ok(name==='Ice Spikes'?s.zones.length===0:s.zones.every(z=>z.index!==existing[0]),name+' consumed visual region is suppressed');
}
console.log('ARSENAL_CONSUMED_FX_PASS multi-region attacks retire the exact consumed pulse without changing collision');

// Astra reconciliation: classifying by the actual attack lane and resolving
// reaction direction at contact does not alter the pulse-count contract.
for(const lane of ['Fire Wheel','Ice Wall','Ice Spikes'])assert.equal(authoredLane(lane,0,19),'low');
assert.deepEqual([0,1,2].map(i=>authoredLane('Fire Spin',i,11+i*6)),['low','high','high']);
assert.equal(authoredLane('Needle Spray',0,15),'low');assert.equal(authoredLane('Needle Spray',4,29),'high');
assert.equal(authoredLane('Thunder Strike',0,48),'any');assert.equal(authoredLane('Ice Kick',0,23),'high');
for(const face of [-1,1])for(const dt of [8,16,33,48]){
 const a={x:190,y:0},b={x:190+face*22,y:0},s=castArt('Thunder Strike',0,a,b),hits=[];
 a.x+=face*44;for(let t=0;t<specs['Thunder Strike'][2];t+=dt)advance(s,t,a,b,false,(...h)=>hits.push(h));
 assert.equal(Math.sign(hits[0][1]),-face,'fixed mark knocks away from current caster side');
 assert.equal(s.hits[0].face,-face);assert.equal(authoredContactFace('Fireball',face,a.x,b.x),face,'projectile keeps committed direction');
}
console.log('ASTRA_GUARD_CONTACT_PASS 12 authored arts use canonical lanes, crossover reactions face correctly, 8–48ms steps');
const {steamContact}=await import('../apps/web/src/pages/games/samurai-strikes.ts')
for(const d of [-1,1])for(const dt of [8,16,33,48]){
 const a={x:192-d*64,y:0},b={x:192+d*64,y:0}
 const wall=castArt('Ice Wall',0,b,a),ball=castArt('Fireball',0,a,b)
 let clash=null
 for(let t=0;t<680;t+=dt){
  clash=steamContact(ball,wall,t,b)
  if(clash)break
  advance(ball,t,a,b,false,()=>assert.fail('Fireball leaked through wall'))
 }
 assert.ok(clash)
 assert.equal(clash.x,b.x-34*d)
 assert.equal(clash.y,28)
 assert.equal(steamContact(ball,wall,clash.at-1,b),null)
 assert.equal(steamContact(ball,castArt('Ice Wall',-1300,b,a),clash.at,b),null)
 assert.equal(steamContact(ball,castArt('Ice Wall',500,b,a),610,b),null)
 assert.equal(steamContact(castArt('Fireball',0,{...a,y:32},b),wall,clash.at,b),null)
 assert.equal(steamContact(ball,wall,clash.at,{x:192,y:0}),null)
 advance(ball,400,a,b,false,()=>{})
 assert.ok(ball.hits[0])
 assert.equal(steamContact(ball,wall,clash.at,b),null)
}
console.log('STEAM_PASS mirrored, 8/16/33/48 ms, late/expired walls, air, nearer targets and spent shots')
const {detectClash,clashes,response}=await import('../apps/web/src/pages/games/samurai-clashes.ts')
const {activeSkill}=await import('../apps/web/src/pages/games/samurai-active-skills.ts')
for(const [key,{first,second}] of Object.entries(clashes)){
 assert.deepEqual(response(...first,key),second)
 assert.deepEqual(response(...second,key),first)
 for(const dt of [8,16,33,48])for(const face of [-1,1]){
  const actors=[{x:192-58*face,y:0},{x:192+58*face,y:0}]
  function cast([school,slot],side,at=0){
   const origin=actors[side],name=arsenalNodes[school]?.[slot]
   if(name)return {side,school,slot,strike:castArt(name,at,origin,actors[1-side])}
   const plan=activeSkill(school,1023,slot)
   return {side,at,plan,spent:0,geometry:{origin,school,slot,face:side?-face:face,mark:192,firstDelay:plan.pulses[0].delay,linked:false}}
  }
  const a=cast(first,0),b=cast(second,1),late=cast(second,1,800)
  let hit
  for(let t=0;t<=720;t+=dt){
   hit??=detectClash(a,b,t,dt,actors)
   assert.ok(!detectClash(a,late,t,dt,actors))
   assert.ok(!detectClash(a,{...b,side:0},t,dt,actors))
  }
  assert.equal(hit?.key,key)
  assert.ok(hit.x>=134&&hit.x<=250)
 }
}
console.log('CLASH_PASS four matchups, mirrored, four intervals, same-side exclusion and late casts')
const {replayHighlights}=await import('../apps/web/src/pages/games/samurai-replay-highlights.ts')
const marker=(at,hp,art)=>({at,hp:[100,hp],args:[[],at,false,[],1,art?[{art,at:100,x:192,y:110}]:[]]})
const steam={steam:true,owner:0}
const highlights=replayHighlights({frames:[marker(100,100,steam),marker(200,100,steam),marker(300,80),marker(400,80,{clash:'eclipse',owner:1}),marker(500,0)]})
assert.deepEqual(highlights.map(m=>m.at),[0,200,300,400])
assert.deepEqual(highlights.map(m=>m.label),['Steam Clash','P2 lost 20 HP','Total Eclipse','KO · P2 down'])
console.log('Replay highlights passed: relative seeking, duplicate frames, heavy damage and KO')
const {familyForm,finishImpact,stageVisible,forms}=await import('../apps/web/src/pages/games/samurai-stage-three.ts')
const {freshFinisher,confirmFinisher,finisherWire}=await import('../apps/web/src/pages/games/samurai-cinematic-finisher.ts')
const {elementalPresets}=await import('../apps/web/src/pages/games/samurai-pixel-roster.ts')
const {havocUltimates}=await import('../apps/web/src/pages/games/samurai-havoc-techniques.ts')
for(const kind of Object.keys(forms))for(const side of [0,1])for(const face of [1,-1]){
 const ult=havocUltimates[kind],fighter=elementalPresets.find(f=>f.id==='element:'+kind)
 assert.equal(familyForm('original',kind),null)
 assert.equal(familyForm(fighter.id,'earth'),null)
 for(const test of ['clean','blocked','missed','expired','wrong']){
  const state=freshFinisher(),g={x:face>0?359:25,y:12,vy:0,pose:'hit',stun:0,airUntil:0,face:-face}
  for(const [i,pulse] of ult.pulses.entries()){
   if(test==='missed'&&!i)continue
   const now=1000+pulse.delay
   const hit=confirmFinisher(state,{kind,castName:ult.name,side,face,damage:pulse.damage,x:g.x,y:g.y,now,clean:!(test==='blocked'&&!i),ultimate:true,target:pulse.target})
   if(hit)finishImpact(state,test==='wrong'?{...fighter,id:'original'}:fighter,g,face,now,test!=='expired')
   if(i<ult.pulses.length-1)assert.equal(stageVisible(state,now),false)
  }
  assert.equal(stageVisible(state,state.at),test==='clean')
  if(test==='clean'){
   assert.ok(g.x>=16&&g.x<=368)
   assert.equal(g.vy,forms[kind].lift)
   assert.equal(g.stun,state.at+forms[kind].stun)
   assert.equal(stageVisible(state,state.at+960),false)
   const prior={...g}
   finishImpact(state,fighter,g,face,state.at,true)
   assert.deepEqual(g,prior)
   assert.equal(finisherWire([state],state.at)[0][5],ult.pulses.length)
  }
 }
}
console.log('80 Stage III cases passed, including blocked, missed, expired and mismatched attacks')

import {strikeTempo} from '../apps/web/src/pages/games/samurai-tempo.ts';
import {basicImpact,impactHeight,paintStageImpact} from '../apps/web/src/pages/games/samurai-fight-fx.ts';
for(const [move,wind,height,factor] of [['quick',82,27,.84],['heavy',218,25,.86],['low-strike',103,13,.84],['low-kick',181,6,.86]]){
 const shape=basicImpact(move);
 assert.equal(impactHeight(shape),height);
 assert.deepEqual(strikeTempo(move,'normal',false,wind),{wind:wind*factor,recovery:.94});
 assert.equal(strikeTempo(move,'normal',true,wind).wind,wind*.76);
 assert.equal(strikeTempo(move,'normal',true,60).wind,54);
 assert.deepEqual(strikeTempo(move,'chase-strike',true,wind),{wind,recovery:1});
 for(const face of [-1,1])for(const compact of [false,true])for(const reduced of [false,true]){
  const log=[],ctx=new Proxy({},{get:(o,k)=>o[k]??((...args)=>{log.push([k,...args]);return {addColorStop(){}}})});
  const fx={physical:shape,face,start:50,x:121,y:147-height,power:1,kind:'strike'};
  for(const t of [49,600])paintStageImpact(ctx,fx,t,reduced,compact);
  assert.equal(log.length,0);
  paintStageImpact(ctx,fx,102,reduced,compact);
  assert.deepEqual(log.find(a=>a[0]==='translate'),['translate',121,147-height]);
  assert.equal(log.filter(a=>a[0]==='save').length,log.filter(a=>a[0]==='restore').length);
  if(!reduced)assert.deepEqual(log.find(a=>a[0]==='scale'),['scale',face,1]);
 }
}
assert.equal(basicImpact('special'),undefined);
assert.equal(strikeTempo('special','normal',true,250).wind,250);
console.log('Overdrive timing and 32 directional impact cases passed');

import {WALL_PUSH,wallIntent,reverseLaunch,drawBurst} from '../apps/web/src/pages/games/samurai-breakout.ts';
import {freshHavocGates,havocBounds,gateFromKnockback,gateAt,hitHavocGate} from '../apps/web/src/pages/games/samurai-havoc-gates.ts';
import {auraBreakDecision} from '../apps/web/src/pages/games/samurai-rival-tactics.ts';
for(const dir of [-1,1]){
 for(let gap=0;gap<=24;gap++){
  const gates=freshHavocGates(),edge=havocBounds(gates,384)[dir<0?0:1],x=edge-dir*gap;
  const confirm=gateFromKnockback(gates,384,x,x+dir*WALL_PUSH);
  assert.equal(wallIntent(gap,2),confirm===dir);
  if(confirm){
   assert.equal(hitHavocGate(gates,dir,1,150),'cracked');
   assert.equal(wallIntent(gap,gateAt(gates,dir).integrity),false);
   assert.equal(hitHavocGate(gates,dir,1,300),'broken');
   assert.equal(wallIntent(gap,0),false);
  }
 }
 for(const kind of ['fracture','shatter','crater','reversal','knockout'])for(const compact of [true,false]){
  const log=[],ctx=new Proxy({},{get:(o,k)=>o[k]??((...args)=>{assert.ok(args.every(Number.isFinite));log.push(k)})});
  for(const t of [-1,400])drawBurst(ctx,kind,120,147,dir,t,compact);
  assert.equal(log.length,0);
  for(const t of [0,90,245,399])drawBurst(ctx,kind,120,147,dir,t,compact);
  assert.equal(log.filter(k=>k==='restore').length,4);
  assert.ok(log.includes('fill'));
 }
}
assert.equal(auraBreakDecision(100,220,false,23,8),'short');
assert.equal(auraBreakDecision(100,220,true,24,8),'spent');
assert.equal(auraBreakDecision(100,220,false,24,8),'ready');
assert.equal(reverseLaunch(110,36,1,16),true);
for(const args of [[111,36,1,16],[20,37,1,16],[20,36,0,16],[20,36,1,17]])assert.equal(reverseLaunch(...args),false);
console.log('Breakout mirrored gate prediction, air reversal limits and 20 burst configurations passed');
