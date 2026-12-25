import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import {resolve} from 'node:path';
import {validCompetitiveBody} from '../api/games/samurai-competitive-v4.js';
import {clashes} from '../apps/web/src/pages/games/samurai-clashes.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {canonicalCloudReplay} from '../packages/config/src/samurai-replay-wire.js';
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const rpc=(u,args,version=Number(process.env.RB_TRIAL_RULES??4))=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[u]);return (await tx.query('select public.rb_samurai_competitive_v'+version+'($1,$2,$3,$4,$5,$6,$7,$8) as r',args)).rows[0].r;});
const advance=(m,n)=>db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+$2::int)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m,n]);
let serial=0;
async function fixture(s1,s2,gap=80){
 const i=++serial,a=uid(i*3+1),b=uid(i*3+2),m=uid(i*3+3);
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'private')",[m,i.toString(16).toUpperCase().padStart(12,'A'),a,b]);
 assert.equal((await rpc(a,['join',m,null,null,null,null,'original',s1])).phase,'waiting');
 assert.equal((await rpc(b,['join',m,null,null,null,null,'rival',s2])).phase,'live');
 await db.query("update rb_samurai_net.competitive_duels set x=array[100,100+$2],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[m,gap]);
 return{a,b,m,host:(seq,move='none')=>rpc(a,['input',m,seq,0,0,move,null,null]),guest:(seq,move='none')=>rpc(b,['input',m,seq,0,0,move,null,null])};
}
const pairRules={steam:{name:'Steam clash',first:['fire',6],second:['water',0],keep:true},...clashes};
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;");
 for(const f of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+f,'utf8'));
 let count=0,wallCount=0;
 for(const [key,rule] of Object.entries(pairRules))for(const mirrored of [false,true]){
  const [a,b]=mirrored?[rule.second,rule.first]:[rule.first,rule.second],f=await fixture(a[0],b[0],80);
  let r=await f.host(1,'skill-'+a[1]);r=await f.guest(1,'skill-'+b[1]);
  assert.deepEqual(r.fighters.map(x=>x.aura),[100-activeSkill(a[0],1023,a[1]).cost,100-activeSkill(b[0],1023,b[1]).cost]);
  await advance(f.m,8);r=await f.host(2);const e=r.events.filter(e=>e.kind==='clash');
  assert.equal(e.length,1,key+' one server contact');assert.equal(e[0].clash,key);
  assert.equal(e[0].side,mirrored?1:0);assert.equal(e[0].clashFace,mirrored?-1:1);
  assert.equal(e[0].damage,0);assert.equal(e[0].keep,rule.keep);
  assert.ok(e[0].x>=100&&e[0].x<=180);assert.deepEqual(r.fighters.map(f=>f.hp),[100,100],'no damage from cancelled cast');
  assert.deepEqual(r.fighters.map(x=>x.aura),[100-activeSkill(a[0],1023,a[1]).cost,100-activeSkill(b[0],1023,b[1]).cost],'no fake contact Aura');
  if(rule.keep){assert.equal(r.walls.length,1);assert.equal(r.walls[0].side,mirrored?0:1);assert.ok(r.walls[0].remaining>0);wallCount++;}
  const duplicate=await f.host(2,'skill-'+a[1]);assert.equal(duplicate.status,'stale');assert.equal(duplicate.events.filter(x=>x.kind==='clash').length,1);
  const recovery=await rpc(f.a,['join',f.m,null,null,null,null,'rival',a[0]]);assert.equal(recovery.events.filter(x=>x.kind==='clash').length,1);
  assert.equal((await rpc(f.a,['join',f.m,null,null,null,null,'original',a[0]],3)).error,'rules_mismatch');
  await advance(f.m,8);r=await f.host(3);assert.equal(r.walls.length,0);
  assert.deepEqual(r.fighters.map(f=>f.hp),[100,100],'later pulses cancelled, no phantom damage');
  assert.equal(r.events.filter(x=>x.kind==='clash').length,1);
  // Exact real server event survives visual replay's privacy/shape boundary.
  const art={slot:e[0].slot,span:0,delay:0,resolved:true,owner:e[0].side,pulse:0,...(key==='steam'?{steam:true}:{clash:key})};
  const fx={kind:e[0].school,x:e[0].x,y:100-e[0].clashY,at:0,face:e[0].clashFace,impact:false,ultimate:false,art};
  const actors=[{x:100,y:0,face:1,pose:'idle'},{x:180,y:0,face:-1,pose:'idle'}];
  const frame=(at)=>({at,hp:[100,100],aura:[50,50],timer:90,args:[actors,at,false,[],1,[fx],true,1,null,null,0,[],3,[],[],0,[],false,2]});
  const canonical=canonicalCloudReplay({id:uid(9000+count),version:1,title:'test',created:1,partial:false,frames:[frame(0),frame(100)]});
  assert.deepEqual(canonical.frames[0].args[5][0].art,art);
  count++;
 }
 // Spatial, temporal and identity denials.
 const far=await fixture('fire','air',250);await far.host(1,'skill-6');await far.guest(1,'skill-1');await advance(far.m,10);let r=await far.host(2);assert.ok(!r.events.some(e=>e.kind==='clash'));
 const wrong=await fixture('fire','dark',80);await wrong.host(1,'skill-6');await wrong.guest(1,'skill-2');await advance(wrong.m,10);r=await wrong.host(2);assert.ok(!r.events.some(e=>e.kind==='clash'));
 const air=await fixture('fire','air',80);await db.query('update rb_samurai_net.competitive_duels set flight_until=array[70,0] where match_id=$1',[air.m]);await air.host(1,'skill-6');await air.guest(1,'skill-1');await advance(air.m,10);r=await air.host(2);assert.ok(!r.events.some(e=>e.kind==='clash'),'different heights do not intersect');
 const late=await fixture('fire','water',42);await late.host(1,'skill-6');await advance(late.m,8);r=await late.host(2);assert.ok(r.fighters[1].hp<100);await late.guest(1,'skill-0');await advance(late.m,5);r=await late.host(3);assert.ok(!r.events.some(e=>e.kind==='clash'),'late wall cannot erase landed hit');
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'clash'}),false);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'skill-6',clash:'steam'}),false);
 assert.equal((await db.query("select has_function_privilege('authenticated','rb_samurai_net.competitive_clash_contact(jsonb,jsonb,integer,integer,integer,integer,integer)','EXECUTE') as allowed")).rows[0].allowed,false);
 console.log('HAVOC_RANKED_ELEMENTAL_CLASH_SQL_PASS',JSON.stringify({pairs:5,mirrored:count,persistentWalls:wallCount,far:true,wrong:true,altitude:true,late:true,dedup:true,reconnect:true,replay:true,forgeryDenied:true}));
}finally{await db.close()}
