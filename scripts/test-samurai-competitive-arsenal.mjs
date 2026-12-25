import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {skillProfile} from '../apps/web/src/pages/games/samurai-skill-motion.ts';
const VERSION=process.env.RB_TRIAL_RULES==='5'?5:process.env.RB_TRIAL_RULES==='4'?4:process.env.RB_TRIAL_RULES==='3'?3:2;
const {default:handler,validCompetitiveBody}=await import('../api/games/samurai-competitive-v'+VERSION+'.js');
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),schools=['earth','water','air','fire','light','dark','necromancer','summoner'];
const uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const rpc=(u,version,args,anon=false)=>db.transaction(async tx=>{
 await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[u,String(anon)]);
 return (await tx.query('select public.rb_samurai_competitive'+(version===1?'':'_v'+version)+'($1,$2,$3,$4,$5,$6,$7,$8) as r',args)).rows[0].r;
});
const join=(u,m,school,version=VERSION)=>rpc(u,version,['join',m,null,null,null,null,'original',school]);
const input=(u,m,seq,move='none',axis=0,guard=0,version=VERSION)=>rpc(u,version,['input',m,seq,axis,guard,move,null,null]);
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;");
 for(const f of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+f,'utf8'));
 const catalog=(await db.query('select * from rb_samurai_net.competitive_skill_catalog order by school,slot')).rows;
 assert.equal(catalog.length,80);for(const {school,slot,plan} of catalog){const {tip,...spec}=activeSkill(school,1023,slot);assert.deepEqual(plan,{...spec,motion:skillProfile(school,slot)},school+':'+slot);}
 let casts=0,totalHits=0,matchingPulses=0,helpers=0;
 for(const [si,school] of schools.entries())for(let slot=0;slot<10;slot++){
  const test=si*10+slot,a=uid(test*3+1),b=uid(test*3+2),c=uid(test*3+3),m=uid(1000+test),code=(test+1).toString(16).toUpperCase().padStart(12,'A');
  await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'private')",[m,code,a,b]);
  assert.equal((await join(a,m,school)).phase,'waiting');assert.equal((await join(b,m,'water')).phase,'live');
  if(test===0){assert.equal((await join(a,m,school,1)).error,'rules_mismatch');assert.equal((await input(a,m,1,'heavy',0,0,1)).error,'rules_mismatch');assert.equal((await join(c,m,school)).error,'unavailable');}
  await db.query("update rb_samurai_net.competitive_duels set x=array[130,166],hp=array[65,100],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[m]);
  const plan=activeSkill(school,1023,slot),tag='skill-'+slot;
  let r=await input(a,m,1,tag);assert.ok(!r.error,school+':'+slot+' '+JSON.stringify(r));
  assert.equal(r.fighters[0].aura,100-plan.cost,school+' aura '+slot);
  assert.ok(r.events.some(e=>e.kind==='cast'&&e.slot===slot&&e.school===school),school+':'+slot+' cast');
  assert.ok(r.skillReady[slot]>=Math.ceil(plan.cooldown/100),school+' cooldown '+slot);
  let d=(await db.query('select skill_pulses,skill_summons,brace_until,parry_until,phase_until,flight_until from rb_samurai_net.competitive_duels where match_id=$1',[m])).rows[0];
  assert.equal(d.skill_pulses.length,plan.pulses.length,school+':'+slot+' independent pulses');matchingPulses+=plan.pulses.length;
  const checkSupport=(k,col)=>{if(plan[k]){assert.ok(d[col][0]>=Math.ceil(plan[k]/100)+1);helpers++;}};
  checkSupport('brace','brace_until');checkSupport('parry','parry_until');checkSupport('phase','phase_until');checkSupport('lift','flight_until');
  if(plan.heal){assert.equal(r.fighters[0].hp,Math.min(100,65+plan.heal));helpers++;}
  if(plan.step){assert.notEqual(r.fighters[0].x,130);helpers++;}
  if(school==='necromancer'&&(slot===1||slot===9)){const expected=slot===1?2:4;assert.equal(r.puppets.length,expected);assert.equal(d.skill_summons.length,expected);assert.equal(d.skill_summons[0].end-(r.tick),slot===1?50:300);helpers++;}
  // Duplicate or forged input cannot spend again and no peer may submit for a seat.
  const repeated=await input(a,m,1,tag);assert.equal(repeated.status,'stale');assert.equal(repeated.fighters[0].aura,100-plan.cost);
  const invalid=await input(a,m,2,'skill-10');assert.equal(invalid.error,'invalid_input');
  await db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+14)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m]);
  r=await input(a,m,2);assert.ok(!r.error,school+':'+slot+' resolution');
  const outcomes=r.events.filter(e=>e.slot===slot&&e.kind!=='cast');
  for(let i=0;i<plan.pulses.length;i++)assert.ok(outcomes.some(e=>e.pulse===i),school+':'+slot+' missing pulse '+i);
  if(school==='necromancer'&&(slot===1||slot===9))assert.ok(outcomes.some(e=>e.pulse===3&&e.kind==='hit'),'independent puppet strike '+slot);
  totalHits+=outcomes.filter(e=>e.kind==='hit').length;
  casts++;
 }
 // Server defense windows, fresh-sequence cooldown prevention and two-way version fencing.
 const aa=uid(4001),bb=uid(4002),mm=uid(4003);
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,'ABCDEFABCDEF',$2,$3,'private')",[mm,aa,bb]);
 await join(aa,mm,'earth');await join(bb,mm,'light');
 await db.query("update rb_samurai_net.competitive_duels set x=array[130,163],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[mm]);
 let defensive=await input(bb,mm,1,'skill-0');assert.ok(defensive.events.some(e=>e.kind==='cast'&&e.school==='light'));
 await input(aa,mm,1,'quick');
 await db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+2)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[mm]);
 defensive=await input(aa,mm,2);assert.equal(defensive.fighters[0].hp,92,'light parry returns damage');assert.equal(defensive.fighters[1].hp,100,'parry negates incoming strike');
 let cooldown=await input(bb,mm,2,'skill-0');assert.equal(cooldown.fighters[1].aura,78,'fresh seq cannot bypass skill cooldown');
 const mOld=uid(4010);
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,'ABCDEFABCDF0',$2,$3,'private')",[mOld,aa,bb]);
 assert.equal((await join(aa,mOld,'earth',1)).phase,'waiting');assert.equal((await join(bb,mOld,'earth')).error,'rules_mismatch');
 assert.equal(casts,80);assert.ok(totalHits>50,'real contacts across varied moves');assert.ok(helpers>10);
 assert.equal((await db.query("select has_table_privilege('authenticated','rb_samurai_net.competitive_skill_catalog','SELECT') as allowed")).rows[0].allowed,false);
 assert.equal((await db.query("select has_function_privilege('authenticated','rb_samurai_net.competitive_core(integer,text,uuid,integer,integer,integer,text,text,text)','EXECUTE') as allowed")).rows[0].allowed,false);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1000),seq:1,axis:0,guard:0,move:'skill-9'}),true);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1000),seq:1,axis:0,guard:0,move:'skill-10'}),false);
 assert.equal(validCompetitiveBody({action:'input',matchId:uid(1000),seq:1,axis:0,guard:0,move:'skill-9',damage:999}),false);
 const oldFetch=globalThis.fetch,keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY'],oldEnv=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.SUPABASE_URL='https://trial-arsenal-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_trial_arsenal_fixture';
  const tokens={'trial-fixture-person-a':uid(1),'trial-fixture-outsider':uid(3),'trial-fixture-anonymous':uid(3)};
  globalThis.fetch=async(input,init)=>{const req=new Request(input,init),url=new URL(req.url),token=req.headers.get('Authorization')?.replace(/^Bearer /,''),user=tokens[token];assert.equal(url.hostname,'trial-arsenal-fixture.invalid');if(!user)return Response.json({}, {status:401});if(url.pathname==='/auth/v1/user')return Response.json({id:user,is_anonymous:token.includes('anonymous'),aud:'authenticated',role:'authenticated'});assert.equal(url.pathname,'/rest/v1/rpc/rb_samurai_competitive_v'+VERSION);const x=await req.json();return Response.json(await rpc(user,VERSION,[x.p_action,x.p_match,x.p_seq,x.p_axis,x.p_guard,x.p_move,x.p_fighter,x.p_school],token.includes('anonymous')));};
  const invoke=async(token,body,method='POST')=>{const output={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(data){this.payload=JSON.parse(data);}};await handler({method,headers:{authorization:token?'Bearer '+token:undefined},body},output);return output;};
  const body={action:'join',matchId:uid(1000),fighter:'original',school:'earth'};
  assert.equal((await invoke('trial-fixture-person-a',body,'GET')).statusCode,405);
  assert.equal((await invoke(null,body)).statusCode,401);
  assert.equal((await invoke('trial-fixture-anonymous',body)).statusCode,401);
  assert.equal((await invoke('trial-fixture-outsider',body)).statusCode,403);
  assert.equal((await invoke('trial-fixture-person-a',{action:'input',matchId:uid(1000),seq:3,axis:0,guard:0,move:'skill-0',damage:900})).statusCode,400);
  const res=await invoke('trial-fixture-person-a',JSON.stringify(body));assert.equal(res.statusCode,200);assert.equal(res.payload.rules,VERSION);assert.equal(res.payload.skillReady.length,10);assert.equal(res.headers['Cache-Control'],'no-store');
 }finally{globalThis.fetch=oldFetch;for(const[k,v]of Object.entries(oldEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 console.log('HAVOC_COMPETITIVE_80_API_PASS strict authenticated handler, v2 RPC, forged payload and outsider denial');
 console.log('HAVOC_COMPETITIVE_80_SQL_PASS',JSON.stringify({casts,matchingPulses,totalHits,helpers,versionIsolation:true,strictIntents:true}));
}catch(e){console.error(e.message,e.code??'',e.where??'');process.exitCode=1;}finally{await db.close();}
