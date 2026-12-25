import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {FUSIONS,fusionPlan} from '../apps/web/src/pages/games/samurai-fusions.ts';
import {fusionFinisher,newFusionConfirm} from '../apps/web/src/pages/games/samurai-fusion-finisher.ts';
const VERSION=process.env.RB_TRIAL_RULES==='5'?5:process.env.RB_TRIAL_RULES==='4'?4:process.env.RB_TRIAL_RULES==='3'?3:2;
const {default:handler,validCompetitiveBody}=await import('../api/games/samurai-competitive-v'+VERSION+'.js');
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const rpc=(u,args,anon=false)=>db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[u,String(anon)]);return (await tx.query('select public.rb_samurai_competitive_v'+VERSION+'($1,$2,$3,$4,$5,$6,$7,$8) as r',args)).rows[0].r});
const join=(u,m,school)=>rpc(u,['join',m,null,null,null,null,'original',school]);
const input=(u,m,seq,move='none',axis=0,guard=0)=>rpc(u,['input',m,seq,axis,guard,move,null,null]);
async function fixture(idx,primary,catalyst){
 const a=uid(idx*3+1),b=uid(idx*3+2),m=uid(5000+idx),code=(idx+1).toString(16).toUpperCase().padStart(12,'B');
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'private')",[m,code,a,b]);
 assert.equal((await join(a,m,primary)).phase,'waiting');assert.equal((await join(b,m,catalyst)).phase,'live');
 await db.query("update rb_samurai_net.competitive_duels set x=array[130,153],hp=array[65,100],aura=array[100,100],started_at=clock_timestamp()-interval '110 milliseconds' where match_id=$1",[m]);
 return{a,b,m};
}
const advance=(m,n)=>db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+$2::integer)*interval '100 milliseconds')-interval '5 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m,n]);
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;");
 for(const f of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+f,'utf8'));
 const catalog=(await db.query('select * from rb_samurai_net.competitive_fusion_catalog')).rows;
 assert.equal(catalog.length,28);
 for(const {lo,hi,plan} of catalog){
  const recipe=fusionPlan(lo,hi);const {tip,...spec}=recipe;
  const finishers=Object.fromEntries(recipe.schools.map(primary=>{const catalyst=recipe.schools.find(s=>s!==primary),confirm=newFusionConfirm(1,recipe,primary,catalyst,100);return[primary,{sky:fusionFinisher(confirm,'sky'),ground:fusionFinisher(confirm,'ground')}] }));
  assert.deepEqual(plan,{...spec,finishers});
 }
 let casts=0,pulses=0,hits=0,support=0;
 for(const plan of FUSIONS)for(const primary of plan.schools){
  const catalyst=plan.schools.find(s=>s!==primary),{a,b,m}=await fixture(casts,primary,catalyst),move='fusion-'+catalyst;
  let r=await input(a,m,1,move);assert.ok(!r.error,plan.name);assert.equal(r.fighters[0].aura,100-plan.cost,plan.name);
  assert.ok(r.events.some(e=>e.kind==='cast'&&e.primary===primary&&e.catalyst===catalyst),plan.name);
  assert.ok(r.fusionReady>=Math.ceil(plan.cooldown/100),plan.name+' cooldown');
  const d=(await db.query('select skill_pulses,brace_until,parry_until,phase_until,flight_until from rb_samurai_net.competitive_duels where match_id=$1',[m])).rows[0];
  assert.equal(d.skill_pulses.length,plan.pulses.length);pulses+=plan.pulses.length;
  assert.deepEqual(d.skill_pulses.map(e=>e.school),plan.pulses.map(p=>p.kind),plan.name+' two-school pulse order');
  for(const [key,col] of [['brace','brace_until'],['parry','parry_until'],['phase','phase_until'],['lift','flight_until']])if(plan[key]){assert.ok(d[col][0]>=Math.ceil(plan[key]/100)+1);support++;}
  if(plan.heal){assert.equal(r.fighters[0].hp,65+plan.heal);support++;}
  const repeat=await input(a,m,1,move);assert.equal(repeat.status,'stale');assert.equal(repeat.fighters[0].aura,100-plan.cost);
  await advance(m,11);r=await input(a,m,2);
  const events=r.events.filter(e=>e.move===move&&e.kind!=='cast');
  for(let i=0;i<plan.pulses.length;i++)assert.ok(events.some(e=>e.pulse===i&&e.school===plan.pulses[i].kind),plan.name+' pulse '+i);
  hits+=events.filter(e=>e.kind==='hit').length;
  if(casts===0){const before=r.fighters[0].aura;await advance(m,1);r=await input(a,m,3,move);assert.equal(r.fighters[0].aura,before,'cooldown blocks a fresh-sequence repeat');}
  casts++;
 }
 assert.equal(casts,56);assert.ok(hits>=56);
 // Two clean three-pulse confirmations, Sky/Ground branches; a failed
 // sequence and same-element catalyst cannot fabricate the opportunity.
 let finishContacts=0;
 for(const [idx,branch,move] of [[60,'sky','heavy'],[61,'ground','low-kick']]){
  const {a,b,m}=await fixture(idx,'water','fire');
  let r=await input(a,m,1,'fusion-fire');await advance(m,9);r=await input(a,m,2);
  assert.ok(r.finisherReady,branch+' clean combo');const aura=r.fighters[0].aura;
  await advance(m,1);r=await input(a,m,3,move);
  assert.ok(r.events.some(e=>e.move==='fusion-'+branch&&e.kind==='cast'),branch);
  assert.equal(r.finisherReady,false);assert.equal(r.fighters[0].aura,aura);
  await advance(m,7);r=await input(a,m,4);
  const events=r.events.filter(e=>e.move==='fusion-'+branch&&e.kind!=='cast');assert.equal(events.length,2);
  assert.ok(events.some(e=>e.kind==='hit'));finishContacts+=events.filter(e=>e.kind==='hit').length;
 }
 const missed=await fixture(62,'water','fire');
 await db.query('update rb_samurai_net.competitive_duels set x=array[35,350] where match_id=$1',[missed.m]);
 let r=await input(missed.a,missed.m,1,'fusion-fire');await advance(missed.m,11);r=await input(missed.a,missed.m,2);assert.equal(r.finisherReady,false);assert.ok(r.events.some(e=>e.kind==='miss'));
 const guarded=await fixture(64,'water','fire');await input(guarded.b,guarded.m,1,'none',0,2);
 r=await input(guarded.a,guarded.m,1,'fusion-fire');await advance(guarded.m,11);r=await input(guarded.a,guarded.m,2);
 assert.ok(r.events.some(e=>e.move==='fusion-fire'&&e.kind==='guard'));assert.equal(r.finisherReady,false,'one blocked pulse cancels confirm');
 const interrupted=await fixture(65,'water','fire');
 await input(interrupted.a,interrupted.m,1,'fusion-fire');await input(interrupted.b,interrupted.m,1,'quick');
 await advance(interrupted.m,11);r=await input(interrupted.a,interrupted.m,2);
 assert.ok(r.fighters[0].hp<73,'opponent actually interrupted fusion caster');assert.equal(r.finisherReady,false,'receiving damage cancels confirm');
 const same=await fixture(63,'water','fire');
 r=await input(same.a,same.m,1,'fusion-water');assert.equal(r.fighters[0].aura,100);assert.equal(r.events.length,0);
 assert.equal((await input(same.a,same.m,2,'fusion-sky')).error,'invalid_input','clients cannot directly invoke finishers');
 assert.equal((await db.query("select has_table_privilege('authenticated','rb_samurai_net.competitive_fusion_catalog','SELECT') as allowed")).rows[0].allowed,false);
 assert.equal(validCompetitiveBody({action:'input',matchId:same.m,seq:2,axis:0,guard:0,move:'fusion-dark'}),true);
 assert.equal(validCompetitiveBody({action:'input',matchId:same.m,seq:2,axis:0,guard:0,move:'fusion-sky'}),false);
 assert.equal(validCompetitiveBody({action:'input',matchId:same.m,seq:2,axis:0,guard:0,move:'fusion-dark',damage:900}),false);
 // Exercise the actual HTTP handler through the same isolated authenticated RPC.
 const oldFetch=globalThis.fetch,keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY'],oldEnv=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.SUPABASE_URL='https://fusion-test.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_fusion_test';
  const tokens={'fusion-fixture-person-a':same.a,'fusion-fixture-outsider':uid(9999)};
  globalThis.fetch=async(i,n)=>{const req=new Request(i,n),url=new URL(req.url),token=req.headers.get('Authorization')?.replace(/^Bearer /,''),user=tokens[token];assert.equal(url.hostname,'fusion-test.invalid');if(!user)return Response.json({}, {status:401});if(url.pathname==='/auth/v1/user')return Response.json({id:user,aud:'authenticated',role:'authenticated',is_anonymous:false});assert.equal(url.pathname,'/rest/v1/rpc/rb_samurai_competitive_v'+VERSION);const x=await req.json();return Response.json(await rpc(user,[x.p_action,x.p_match,x.p_seq,x.p_axis,x.p_guard,x.p_move,x.p_fighter,x.p_school]));};
  const invoke=async(token,body)=>{const out={statusCode:0,setHeader(){},end(data){this.payload=JSON.parse(data);}};await handler({method:'POST',headers:{authorization:token?'Bearer '+token:undefined},body},out);return out};
  const data={action:'input',matchId:same.m,seq:2,axis:0,guard:0,move:'fusion-dark'};
  await advance(same.m,1);assert.equal((await invoke(null,data)).statusCode,401);assert.equal((await invoke('fusion-fixture-outsider',data)).statusCode,403);
  assert.equal((await invoke('fusion-fixture-person-a',{...data,damage:999})).statusCode,400);
  const result=await invoke('fusion-fixture-person-a',data);assert.equal(result.statusCode,200);assert.ok(result.payload.events.some(e=>e.move==='fusion-dark'&&e.kind==='cast'));
 }finally{globalThis.fetch=oldFetch;for(const[k,v]of Object.entries(oldEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 console.log('HAVOC_COMPETITIVE_FUSION_SQL_API_PASS',JSON.stringify({recipes:28,directedCasts:casts,pulses,hits,support,finishContacts,canonicalFinisherVariants:112,cleanConfirm:true,missRejected:true,guardRejected:true,interruptionRejected:true,strictApi:true}));
}catch(e){console.error(e.message,e.code??'',e.where??'');process.exitCode=1;}finally{await db.close();}
