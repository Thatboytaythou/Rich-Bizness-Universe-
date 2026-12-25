import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {createRequire} from 'node:module';import {resolve} from 'node:path';
import {havocUltimates,havocAwakenings} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
import {havocEvolutions} from '../apps/web/src/pages/games/samurai-evolution.ts';
import {forms} from '../apps/web/src/pages/games/samurai-stage-three.ts';
const VERSION=process.env.RB_TRIAL_RULES==='5'?5:process.env.RB_TRIAL_RULES==='4'?4:3;
const {validCompetitiveBody}=await import('../api/games/samurai-competitive-v'+VERSION+'.js');
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const rpc=(u,args,version=VERSION)=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[u]);return (await tx.query('select public.rb_samurai_competitive_v'+version+'($1,$2,$3,$4,$5,$6,$7,$8) as r',args)).rows[0].r;});
const advance=(m,n)=>db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+$2::int)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m,n]);
let fixtureId=0;
async function fixture(school,fighter='element:'+school){
 const id=++fixtureId,a=uid(id*3+1),b=uid(id*3+2),m=uid(id*3+3);
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'private')",[m,id.toString(16).toUpperCase().padStart(12,'A'),a,b]);
 assert.equal((await rpc(a,['join',m,null,null,null,null,fighter,school])).phase,'waiting');
 assert.equal((await rpc(b,['join',m,null,null,null,null,'original','water'])).phase,'live');
 await db.query("update rb_samurai_net.competitive_duels set x=array[130,153],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[m]);
 return{a,b,m,input:(seq,move='none',guard=0)=>rpc(a,['input',m,seq,0,guard,move,null,null]),guest:(seq,move='none',guard=0)=>rpc(b,['input',m,seq,0,guard,move,null,null])};
}
async function awaken(f){
 let r=await f.input(1,'awaken');assert.equal(r.fighters[0].awakeStage,1);assert.equal(r.fighters[0].aura,40);
 await advance(f.m,3);r=await f.input(2,'awaken');assert.equal(r.fighters[0].awakeStage,1);assert.equal(r.fighters[0].aura,40,'early evolve denied');
 await advance(f.m,4);r=await f.input(3,'awaken');assert.equal(r.fighters[0].awakeStage,2);assert.equal(r.fighters[0].aura,10);
 await advance(f.m,4);
}
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;");
 for(const f of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+f,'utf8'));
 const catalog=(await db.query('select * from rb_samurai_net.competitive_form_catalog')).rows;assert.equal(catalog.length,8);
 for(const {school,plan} of catalog)assert.deepEqual(plan,{ultimate:havocUltimates[school],awake:havocAwakenings[school],evolve:havocEvolutions[school],third:forms[school]??null});
 let formsHit=0,pulses=0;
 for(const school of Object.keys(havocUltimates)){
  const f=await fixture(school);assert.equal((await rpc(f.a,['join',f.m,null,null,null,null,'original',school],2)).error,'rules_mismatch');
  await awaken(f);
  let r=await f.input(4,'ultimate');assert.equal(r.fighters[0].aura,10);assert.ok(!r.events.some(e=>e.move==='ultimate'),'insufficient Aura denied');
  await db.query('update rb_samurai_net.competitive_duels set aura=array[100,100] where match_id=$1',[f.m]);await advance(f.m,1);
  r=await f.input(5,'ultimate');assert.equal(r.fighters[0].aura,20,'canonical 80 Aura debit');assert.equal(r.fighters[0].stage3,false,'no form without clean hits');
  await advance(f.m,9);r=await f.input(6);
  const hits=r.events.filter(e=>e.move==='ultimate'&&e.kind==='hit');assert.equal(hits.length,havocUltimates[school].pulses.length,school+' every canonical pulse');pulses+=hits.length;
  if(forms[school]){assert.equal(r.fighters[0].stage3,true,school);assert.equal(r.finishers[0][5],hits.length);assert.equal(r.finishers[0][6],hits.reduce((v,e)=>v+e.damage,0));formsHit++;}
  else assert.equal(r.fighters[0].stage3,false,school+' no family form');
  await advance(f.m,11);r=await f.input(7);assert.equal(r.fighters[0].stage3,false);assert.deepEqual(r.finishers,[]);
  r=await rpc(f.a,['join',f.m,null,null,null,null,'original',school]);assert.equal(r.fighters[0].id,'element:'+school,'immutable fighter upon rejoin');
  assert.ok(r.ultimateReady>0,'cooldown persisted across reconnect');
 }
 for(const mode of ['guard','miss','wrong','expired','interrupt']){
  const f=await fixture('fire',mode==='wrong'?'original':'element:fire');await awaken(f);
  await db.query('update rb_samurai_net.competitive_duels set aura=array[100,100] where match_id=$1',[f.m]);
  if(mode==='miss')await db.query('update rb_samurai_net.competitive_duels set x=array[35,350] where match_id=$1',[f.m]);
  if(mode==='expired')await db.query('update rb_samurai_net.competitive_duels set awake_until=array[tick+2,0] where match_id=$1',[f.m]);
  if(mode==='guard')await f.guest(1,'none',1);
  await advance(f.m,1);await f.input(4,'ultimate');
  if(mode==='interrupt')await f.guest(1,'quick');
  await advance(f.m,9);const r=await f.input(5);
  assert.equal(r.fighters[0].stage3,false,mode+' cannot trigger Stage III');assert.deepEqual(r.finishers,[]);
 }
 // Real defensive charge: no Aura grants after awakening/evolution.
 const g=await fixture('fire');await awaken(g);let seq=4;
 for(let i=1;i<=3;i++){
  let r=await g.input(seq++,'none',1);
  const before=r.fighters[0].aura;
  await g.guest(i,'quick',0);
  await advance(g.m,3);r=await g.input(seq++,'none',1);
  assert.equal(r.fighters[0].aura,Math.min(100,before+24),'correct high guard earns 24 Aura');
  await advance(g.m,2);
 }
 let earned=await g.input(seq++,'none',0);assert.ok(earned.fighters[0].aura>=80);
 await advance(g.m,2);await g.input(seq++,'ultimate');await advance(g.m,9);
 earned=await g.input(seq++);assert.equal(earned.fighters[0].stage3,true,'earned Aura finishes the actual family ultimate');
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'awaken'}),true);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'stage3'}),false);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1),seq:1,axis:0,guard:0,move:'awaken',aura:100}),false);
 assert.equal((await db.query("select has_table_privilege('authenticated','rb_samurai_net.competitive_form_catalog','SELECT') as allowed")).rows[0].allowed,false);
 console.log('HAVOC_RANKED_STAGE_III_SQL_PASS',JSON.stringify({schools:8,formsHit,pulses,blocked:true,miss:true,wrong:true,expired:true,interrupted:true,reconnect:true,strictApi:true}));
}finally{await db.close()}
