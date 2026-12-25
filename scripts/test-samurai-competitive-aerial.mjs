import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import {resolve} from 'node:path';
import {validCompetitiveBody} from '../api/games/samurai-competitive-v5.js';
import {clashes} from '../apps/web/src/pages/games/samurai-clashes.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {canonicalCloudReplay} from '../packages/config/src/samurai-replay-wire.js';
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const rpc=(u,args,version=5)=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[u]);return (await tx.query('select public.rb_samurai_competitive_v'+version+'($1,$2,$3,$4,$5,$6,$7,$8) as r',args)).rows[0].r;});
const advance=(m,n)=>db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+$2::int)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m,n]);
let serial=0;
async function fixture(s1,s2,gap=80){
 const i=++serial,a=uid(i*3+1),b=uid(i*3+2),m=uid(i*3+3);
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'private')",[m,i.toString(16).toUpperCase().padStart(12,'A'),a,b]);
 assert.equal((await rpc(a,['join',m,null,null,null,null,'original',s1])).phase,'waiting');
 assert.equal((await rpc(b,['join',m,null,null,null,null,'rival',s2])).phase,'live');
 await db.query("update rb_samurai_net.competitive_duels set x=array[100,100+$2],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[m,gap]);
 return{a,b,m,host:(seq,move='none',guard=0)=>rpc(a,['input',m,seq,0,guard,move,null,null]),guest:(seq,move='none',guard=0)=>rpc(b,['input',m,seq,0,guard,move,null,null])};
}
const pairRules={steam:{name:'Steam clash',first:['fire',6],second:['water',0],keep:true},...clashes};
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;");
 for(const f of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+f,'utf8'));

 const hit=(r,m,side)=>r.events.filter(e=>e.move===m&&e.kind==='hit'&&e.side===side);
 for (const mirror of [false,true]) {
  const f=await fixture('fire','water',32),attack=mirror?f.guest:f.host,defend=mirror?f.host:f.guest,side=mirror?1:0;
  let r=await attack(1,'air-launch');assert.equal(r.airReady,false);
  await advance(f.m,3);r=await attack(2);assert.equal(hit(r,'air-launch',side).length,1);assert.equal(r.fighters[1-side].hp,92);assert.ok(r.fighters[1-side].y>0);assert.equal(r.airAction,'chase');assert.equal(r.airReady,true);
  let rejoin=await rpc(mirror?f.b:f.a,['join',f.m,null,null,null,null,'original','fire']);assert.equal(rejoin.airAction,'chase');
  await advance(f.m,1);r=await attack(3,'air-chase');assert.ok(r.fighters[side].y>0);
  await advance(f.m,3);r=await attack(4);assert.equal(hit(r,'air-chase',side).length,1);assert.equal(r.fighters[1-side].hp,83);assert.equal(r.airAction,'dive');
  await advance(f.m,1);r=await attack(5,'air-dive');await advance(f.m,3);r=await attack(6);
  assert.equal(hit(r,'air-dive',side).length,1);assert.equal(r.fighters[1-side].hp,69);assert.deepEqual(r.fighters.map(x=>x.y),[0,0]);assert.equal(r.airAction,'launch');assert.equal(r.airReady,false);
  const duplicate=await attack(6,'air-dive');assert.equal(duplicate.status,'stale');assert.equal(duplicate.fighters[1-side].hp,69);
  assert.equal((await rpc(mirror?f.b:f.a,['join',f.m,null,null,null,null,'original','fire'],4)).error,'rules_mismatch');
 }
 const f=await fixture('fire','water',30);
 await f.host(1,'air-launch');await advance(f.m,3);let r=await f.host(2);assert.equal(r.airAction,'chase');
 await advance(f.m,1);await f.host(3,'air-chase');r=await f.guest(1,'air-recover');
 assert.ok(r.events.some(e=>e.move==='air-recover'&&e.kind==='cast'));assert.equal(r.fighters[1].y,0);assert.equal(r.fighters[1].aura,80);
 await advance(f.m,4);r=await f.host(4);assert.equal(hit(r,'air-chase',0).length,0);assert.equal(r.fighters[1].hp,92);assert.equal(r.airAction,'launch');
 let far=await fixture('fire','water',160);await far.host(1,'air-launch');await advance(far.m,3);r=await far.host(2);assert.equal(r.fighters[1].hp,100);assert.equal(r.airAction,'launch');assert.ok(r.events.some(e=>e.move==='air-launch'&&e.kind==='miss'));
 let blocked=await fixture('fire','water',30);await blocked.guest(1,'none',1);await blocked.host(1,'air-launch');await advance(blocked.m,3);r=await blocked.host(2);assert.equal(r.fighters[1].hp,100);assert.equal(r.airAction,'launch');assert.ok(r.events.some(e=>e.move==='air-launch'&&e.kind==='guard'));
 let expired=await fixture('fire','water',30);await expired.host(1,'air-launch');await advance(expired.m,3);await expired.host(2);await advance(expired.m,27);r=await expired.host(3);assert.equal(r.airAction,'launch');assert.equal(r.fighters[1].y,0);await advance(expired.m,1);r=await expired.host(4,'air-chase');assert.ok(!r.events.some(e=>e.move==='air-chase'),'expired input cannot become a new launch');
 let poor=await fixture('fire','water',30);await db.query('update rb_samurai_net.competitive_duels set aura=array[100,0] where match_id=$1',[poor.m]);await poor.host(1,'air-launch');await advance(poor.m,3);await poor.host(2);r=await poor.guest(1,'air-recover');assert.ok(!r.events.some(e=>e.move==='air-recover'));assert.equal(r.fighters[1].y,48);
 const fake=await fixture('fire','water',30);await fake.host(1,'air-dive');await advance(fake.m,4);r=await fake.host(2);assert.equal(r.fighters[1].hp,100);assert.equal(r.events.length,0,'forged dive without chain is rejected');
 const body={action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'air-launch'};assert.equal(validCompetitiveBody(body),true);assert.equal(validCompetitiveBody({...body,move:'air-chain'}),false);assert.equal(validCompetitiveBody({...body,damage:100}),false);
 console.log('HAVOC_RANKED_AERIAL_SQL_PASS mirrored launch/pursuit/slam, actual 31 damage, paid recovery, missed and blocked launch, expiry, insufficient Aura, duplicate, recovery and forged-intent rejection');
}finally{await db.close()}
