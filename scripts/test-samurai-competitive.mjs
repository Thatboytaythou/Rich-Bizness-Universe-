import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import handler,{validCompetitiveBody} from '../api/games/samurai-competitive.js';
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite(),uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const setup=`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;`;
const rpc=(u,name,args,a=false)=>db.transaction(async tx=>{
 await tx.exec('set local role authenticated');
 await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[u,String(a)]);
 return (await tx.query(`select public.${name}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as r`,args)).rows[0].r;
});
const room=async (a,b)=>{assert.deepEqual(await rpc(a,'rb_samurai_pixel_matchmake',['matchmake',null]),{waiting:true});return rpc(b,'rb_samurai_pixel_matchmake',['matchmake',null]);};
const comp=(u,a,room=null,seq=null,axis=null,guard=null,move=null,fighter=null,school=null,anon=false)=>rpc(u,'rb_samurai_competitive',[a,room,seq,axis,guard,move,fighter,school],anon);
const join=(u,m,f='original',s='fire')=>comp(u,'join',m,null,null,null,null,f,s);
const inp=(u,m,seq,axis=0,guard=0,move='none')=>comp(u,'input',m,seq,axis,guard,move);
// Test-only privileged clock fixture, never exposed to clients; moves and HP remain real RPC outputs.
const advance=async(m,n)=>db.query("update rb_samurai_net.competitive_duels set started_at=clock_timestamp()-((tick+$2::integer)*interval '100 milliseconds')-interval '15 milliseconds',request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m,n]);
const resetReq=m=>db.query("update rb_samurai_net.competitive_duels set request_at=array[null::timestamptz,null::timestamptz] where match_id=$1",[m]);
const check=async()=>{
 await db.exec(setup);
 for(const file of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql'])await db.exec(readFileSync('supabase/recovery/'+file,'utf8'));
 const a=uid(1),b=uid(2),c=uid(3),{id:m}=await room(a,b);
 assert.equal((await join(c,m)).error,'unavailable');
 assert.equal((await comp(a,'join',m,null,null,null,null,'original','fire',true)).error,'signin_required');
 assert.equal((await join(a,m)).phase,'waiting');
 assert.equal((await join(b,m,'element:water','water')).phase,'live');
 const rejoin=await join(a,m,'element:air','air');assert.equal(rejoin.fighters[0].id,'original');assert.equal(rejoin.fighters[0].school,'fire');
 assert.equal((await inp(a,m,5)).status,'stale');assert.equal((await inp(a,m,1,9)).error,'invalid_input');
 assert.equal((await inp(a,m,1,0,0,'takeHP')).error,'invalid_input');
 assert.equal((await inp(a,m,1,1,0,'quick')).ack,1);assert.equal((await inp(a,m,1,1,0,'quick')).status,'stale');
 assert.equal((await inp(a,m,2,1,0,'quick')).status,'rate_limited');
 await advance(m,1);let sa=1,sb=0;
 const playA=async(axis=0,guard=0,move='none')=>{await resetReq(m);const r=await inp(a,m,++sa,axis,guard,move);assert.equal(r.ack,sa);return r;};
 const playB=async(axis=0,guard=0,move='none')=>{await resetReq(m);const r=await inp(b,m,++sb,axis,guard,move);assert.equal(r.ack,sb);return r;};
 let r=await playA(1);await playB(-1);
 await advance(m,4);r=await playA();await playB();
 assert.ok(r.fighters[1].x-r.fighters[0].x<=43&&r.fighters[1].x-r.fighters[0].x>=23,'movement must approach without crossing');
 await playB(0,1);await playA(0,0,'quick');
 await advance(m,2);r=await playA();assert.equal(r.fighters[1].hp,99,'server guard blocks high strike');
 await playB();await advance(m,3);await playA();await playB(0,0,'low-kick');
 await advance(m,3);r=await playA();assert.equal(r.fighters[0].hp,89,'authoritative low kick');
 await playB();await advance(m,5);await playA(0,0,'heavy');
 await advance(m,3);r=await playA();assert.equal(r.fighters[1].hp,86,'authoritative heavy strike');await playB();
 assert.equal(r.events.at(-1).kind,'hit');
 // Keep both connected and move until several accepted live exchanges, not unilateral votes.
 for(let i=0;i<16;i++){await advance(m,5);r=await playA();await playB();}
 assert.ok(r.tick>=80);
 for(let i=0;i<25&&r.phase==='live';i++){
   await advance(m,5);await playB();r=await playA(1,0,'heavy');
   await advance(m,3);r=await playB();
   if(r.phase==='live')await playA(1);
 }
 assert.equal(r.phase,'done');assert.equal(r.outcome,'host');assert.equal(r.fighters[1].hp,0);assert.equal(r.counted,true);
 const board=await comp(a,'board');assert.equal(board.standings.find(x=>x.mine).points,3);assert.ok(!JSON.stringify(board).includes(a));
 const repeat=await join(a,m);assert.equal(repeat.counted,true);await playA();
 assert.equal((await comp(a,'board')).standings.find(x=>x.mine).wins,1,'exactly once');
 assert.equal((await rpc(a,'rb_samurai_pixel_results',['standings',null,null,null,null,null])).standings.length,0,'verified league separate from casual');
 assert.equal((await db.query("select has_table_privilege('authenticated','rb_samurai_net.competitive_duels','SELECT') as allowed")).rows[0].allowed,false);
 assert.equal((await db.query("select has_function_privilege('anon','public.rb_samurai_competitive(text,uuid,integer,integer,integer,text,text,text)','EXECUTE') as allowed")).rows[0].allowed,false);
 assert.equal(validCompetitiveBody({action:'join',matchId:m,fighter:'original',school:'earth'}),true);
 assert.equal(validCompetitiveBody({action:'input',matchId:m,seq:1,axis:1,guard:0,move:'heavy',hp:100}),false);
 assert.equal(validCompetitiveBody({action:'input',matchId:m,seq:1,axis:1,guard:0,move:'heavy'}),true);
 const d=uid(4),e=uid(5),{id:idle}=await room(d,e);await join(d,idle);await join(e,idle);
 await advance(idle,102);const gone=await inp(d,idle,1);assert.equal(gone.phase,'abandoned');assert.equal(gone.counted,false);
 const oldFetch=globalThis.fetch,keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY'],oldEnv=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.SUPABASE_URL='https://trial-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_trial_fixture';
  const tokens={'trial-fixture-person-a':a,'trial-fixture-person-b':b,'trial-fixture-outsider':c,'trial-fixture-anonymous':c};
  globalThis.fetch=async(input,init)=>{const req=new Request(input,init),url=new URL(req.url),token=req.headers.get('Authorization')?.replace(/^Bearer /,''),user=tokens[token];assert.equal(url.hostname,'trial-fixture.invalid');if(!user)return Response.json({}, {status:401});if(url.pathname==='/auth/v1/user')return Response.json({id:user,is_anonymous:token.includes('anonymous'),aud:'authenticated',role:'authenticated'});assert.equal(url.pathname,'/rest/v1/rpc/rb_samurai_competitive');const x=await req.json();return Response.json(await comp(user,x.p_action,x.p_match,x.p_seq,x.p_axis,x.p_guard,x.p_move,x.p_fighter,x.p_school,token.includes('anonymous')));};
  const invoke=async(token,body,method='POST')=>{const output={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(data){this.payload=JSON.parse(data);}};await handler({method,headers:{authorization:token?'Bearer '+token:undefined},body},output);return output;};
  const body={action:'join',matchId:m,fighter:'original',school:'fire'};
  assert.equal((await invoke('trial-fixture-person-a',body,'GET')).statusCode,405);
  assert.equal((await invoke(null,body)).statusCode,401);
  assert.equal((await invoke('trial-fixture-anonymous',body)).statusCode,401);
  assert.equal((await invoke('trial-fixture-outsider',body)).statusCode,403);
  assert.equal((await invoke('trial-fixture-person-a',{...body,otherSeat:b})).statusCode,400);
  const res=await invoke('trial-fixture-person-a',JSON.stringify(body));assert.equal(res.statusCode,200);assert.equal(res.payload.phase,'done');assert.equal(res.headers['Cache-Control'],'no-store');
  assert.equal((await invoke('trial-fixture-person-a',{action:'board'})).payload.standings.find(x=>x.mine).points,3);
 }finally{globalThis.fetch=oldFetch;for(const[k,v]of Object.entries(oldEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 console.log('HAVOC_COMPETITIVE_API_PASS: actual handler strict body, authentication, outsider/anonymous denied, exact recovered result and isolated score.');
 console.log('HAVOC_COMPETITIVE_SQL_PASS: server movement, high/low contact, guard, KO, distinct once-only ranks, immutable seats/builds, rate/sequence, strict intent, disconnect, privacy');
};
try{await check();}finally{await db.close();}
