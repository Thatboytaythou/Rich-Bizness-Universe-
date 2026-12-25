import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import handler,{validResultBody} from '../api/games/samurai-pixel-results.js';

const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite();
const uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const setup=`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;`;
const call=(user,rpc,args,anon=false)=>db.transaction(async tx=>{
 await tx.exec('set local role authenticated');
 await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[user,String(anon)]);
 assert.ok(['rb_samurai_pixel_seat','rb_samurai_pixel_matchmake','rb_samurai_pixel_results'].includes(rpc));
 return (await tx.query(`select public.${rpc}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as r`,args)).rows[0].r;
});
const seat=(u,a,c=null)=>call(u,'rb_samurai_pixel_seat',[a,c]);
const queue=(u,a,c=null)=>call(u,'rb_samurai_pixel_matchmake',[a,c]);
const result=(u,a,id=null,hp1=null,hp2=null,run=null,round=null,anon=false)=>call(u,'rb_samurai_pixel_results',[a,id,hp1,hp2,run,round],anon);
const confirm=(u,match,h1=55,h2=0,run=4294967295,round=1)=>result(u,'confirm',match,h1,h2,run,round);
const publicRoom=async (h,g)=>{
 assert.deepEqual(await queue(h,'matchmake'),{waiting:true});
 const b=await queue(g,'matchmake'),a=await queue(h,'matchmake');assert.equal(a.id,b.id);return a;
};
const leave=async(h,g,m)=>{await queue(h,'leave-matchmaking',m.code);await queue(g,'leave-matchmaking',m.code);};
const privateRoom=async(h,g)=>{const a=await seat(h,'create');const b=await seat(g,'join',a.code);assert.equal(a.id,b.id);return a;};
const direct=()=>db.query('select * from rb_samurai_net.result_receipts');
const invalidId=uid(555);
try{
 await db.exec(setup);
 for(const sql of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql'])await db.exec(readFileSync('supabase/recovery/'+sql,'utf8'));
 // Migration safe to reapply. No modification to canonical admission or existing player data.
 await db.exec(readFileSync('supabase/recovery/20261224203000_samurai_casual_results.sql','utf8'));
 assert.deepEqual(await result(uid(1),'standings'),{standings:[],mine:null});
 assert.deepEqual(await result(uid(1),'history'),{history:[]});
 assert.equal((await result(uid(1),'history',null,null,null,null,null,true)).error,'signin_required');
 assert.equal((await result(uid(1),'arbitrary')).error,'invalid_action');
 assert.equal((await confirm(uid(1),invalidId)).error,'unavailable');
 const m=await publicRoom(uid(1),uid(2));
 assert.equal((await confirm(uid(3),m.id)).error,'unavailable');
 assert.equal((await confirm(uid(1),m.id,101,0)).error,'invalid_result');
 assert.equal((await confirm(uid(1),m.id,50,0,4294967296)).error,'invalid_result');
 assert.equal((await confirm(uid(1),m.id,50,0,1,0)).error,'invalid_result');
 assert.deepEqual(await confirm(uid(1),m.id),{state:'pending'});
 assert.deepEqual(await confirm(uid(1),m.id),{state:'pending'});
 assert.deepEqual(await result(uid(1),'history'),{history:[]},'no history on unilateral confirmation');
 assert.equal((await direct()).rows.length,0);
 assert.deepEqual(await confirm(uid(2),m.id),{state:'agreed',counted:true});
 assert.deepEqual(await confirm(uid(1),m.id),{state:'agreed',counted:true});
 assert.deepEqual(await confirm(uid(2),m.id),{state:'agreed',counted:true});
 assert.deepEqual(await confirm(uid(2),m.id,20,10,17,2),{state:'room_recorded'},'rematch cannot double count this room');
 assert.equal((await direct()).rows.length,1);
 const rank1=await result(uid(1),'standings'),rank2=await result(uid(2),'standings');
 assert.deepEqual(rank1.standings.map(x=>[x.rank,x.points,x.wins,x.losses,x.draws,x.mine]),[[1,3,1,0,0,true],[2,0,0,1,0,false]]);
 assert.equal(rank2.mine.alias,rank1.standings[1].alias);
 assert.match(rank1.mine.alias,/^RIFT-[0-9A-F]{32}$/);
 assert.equal(JSON.stringify(rank1).includes(uid(1)),false,'no account IDs in public board');
 assert.equal(JSON.stringify(rank1).includes(uid(2)),false);
 const hist1=(await result(uid(1),'history')).history[0],hist2=(await result(uid(2),'history')).history[0];
 assert.equal(hist1.match_id,m.id);assert.equal(hist1.run,4294967295);assert.equal(hist1.outcome,'win');assert.equal(hist1.my_hp,55);assert.equal(hist2.outcome,'loss');assert.equal(hist2.my_hp,0);assert.equal(hist1.opponent_alias,rank2.mine.alias);
 assert.deepEqual(await result(uid(3),'history'),{history:[]});assert.equal((await result(uid(3),'standings')).mine,null);

 // Reversed seats, different room same pair/day: history saved without rank.
 await leave(uid(1),uid(2),m);
 const reversed=await publicRoom(uid(2),uid(1));assert.notEqual(reversed.id,m.id);
 assert.deepEqual(await confirm(uid(2),reversed.id,0,50,8,2),{state:'pending'});
 assert.deepEqual(await confirm(uid(1),reversed.id,0,50,8,2),{state:'agreed',counted:false});
 assert.equal((await result(uid(1),'history')).history.length,2);
 assert.equal((await result(uid(1),'standings')).mine.points,3);
 await leave(uid(2),uid(1),reversed);

 // Distinct opponent draw counts once, including two requests concurrently.
 const draw=await publicRoom(uid(1),uid(3));
 const ds=await Promise.all([confirm(uid(1),draw.id,40,40,23),confirm(uid(3),draw.id,40,40,23)]);
 assert.equal(ds.some(x=>x.state==='agreed'&&x.counted===true),true);
 assert.equal((await result(uid(1),'standings')).mine.points,4);
 assert.equal((await result(uid(3),'standings')).mine.points,1);
 await leave(uid(1),uid(3),draw);

 // Private rooms capture consent history but never contribute to rank.
 const pm=await privateRoom(uid(4),uid(5));
 assert.deepEqual(await confirm(uid(4),pm.id),{state:'pending'});
 assert.deepEqual(await confirm(uid(5),pm.id),{state:'agreed',counted:false});
 assert.equal((await result(uid(4),'history')).history[0].queue_kind,'private');
 assert.equal((await result(uid(4),'standings')).mine,null);
 assert.equal((await result(uid(5),'standings')).mine,null);
 const unfilled=await seat(uid(6),'create');assert.equal((await confirm(uid(6),unfilled.id)).error,'unavailable');

 // Different run/round and health disagreement remain disputed, immutable.
 const disputed=await privateRoom(uid(7),uid(8));
 assert.deepEqual(await confirm(uid(7),disputed.id,60,0,21,1),{state:'pending'});
 assert.deepEqual(await confirm(uid(8),disputed.id,60,0,22,1),{state:'disputed'});
 assert.deepEqual(await confirm(uid(8),disputed.id,60,0,21,1),{state:'disputed'});
 assert.deepEqual(await confirm(uid(7),disputed.id,60,0,21,1),{state:'disputed'});
 assert.deepEqual(await result(uid(7),'history'),{history:[]});
 const disputedScore=await privateRoom(uid(9),uid(10));
 assert.deepEqual(await confirm(uid(9),disputedScore.id,60,0,21,1),{state:'pending'});
 assert.deepEqual(await confirm(uid(10),disputedScore.id,0,60,21,1),{state:'disputed'});

 // Expiry prevents new confirmations but previously agreed records survive
 // canonical room cleanup and can still be accessed by the same owners.
 const expired=await privateRoom(uid(11),uid(12));
 await db.query("update rb_samurai_net.matches set expires_at=clock_timestamp()-interval '1 second' where id=$1",[expired.id]);
 assert.equal((await confirm(uid(11),expired.id)).error,'unavailable');
 await db.query('delete from rb_samurai_net.matches where id=$1',[m.id]);
 assert.deepEqual(await confirm(uid(1),m.id),{state:'agreed',counted:true});
 assert.equal((await result(uid(1),'history')).history.some(x=>x.match_id===m.id),true);
 assert.equal((await confirm(uid(9),m.id)).error,'unavailable');

 for(const table of ['result_votes','result_players','result_receipts']){
  await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query('select * from rb_samurai_net.'+table);}),/permission denied/);
  await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query('delete from rb_samurai_net.'+table);}),/permission denied/);
 }
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role anon');await tx.query("select public.rb_samurai_pixel_results('standings')");}),/permission denied/);
 console.log('SAMURAI_CASUAL_RESULTS_SQL_PASS: two original account seats, immutable votes, conflict, exact run/round, idempotency, room and pair/day anti-farming, private history only, expiry and receipt persistence, direct and anonymous access denied, pseudonymous standings.');

 // Actual HTTP handler with isolated Supabase request transport.
 const envNames=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY'];
 const originalEnv=Object.fromEntries(envNames.map(k=>[k,process.env[k]])),originalFetch=globalThis.fetch;
 const sessions=new Map([['test-token-for-person-20',uid(20)],['test-token-for-person-21',uid(21)],['test-token-for-person-22',uid(22)],['test-token-anonymous-23',uid(23)]]);
 try{
  process.env.SUPABASE_URL='https://results-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_results_fixture';
  globalThis.fetch=async(input,init)=>{
   const request=new Request(input,init),url=new URL(request.url),token=request.headers.get('Authorization')?.replace(/^Bearer /,'');
   assert.equal(url.hostname,'results-fixture.invalid');const u=sessions.get(token);if(!u)return Response.json({message:'unauthorized'},{status:401});
   const anonymous=token.includes('anonymous');
   if(url.pathname==='/auth/v1/user')return Response.json({id:u,is_anonymous:anonymous,aud:'authenticated',role:'authenticated'});
   assert.equal(url.pathname,'/rest/v1/rpc/rb_samurai_pixel_results');
   const b=await request.json();return Response.json(await result(u,b.p_action,b.p_match_id,b.p_host_hp,b.p_guest_hp,b.p_run,b.p_round,anonymous));
  };
  const invoke=async(token,body,method='POST')=>{
   const response={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(data){this.payload=JSON.parse(data);}};
   await handler({method,headers:{authorization:token?'Bearer '+token:undefined},body},response);return response;
  };
  const a='test-token-for-person-20',b='test-token-for-person-21',c='test-token-for-person-22';
  const pm=await publicRoom(uid(20),uid(21));
  const body={action:'confirm',matchId:pm.id,hostHp:0,guestHp:15,run:4294967295,round:1};
  assert.equal(validResultBody(body),true);
  assert.equal(validResultBody({...body,userId:uid(21)}),false);
  assert.equal(validResultBody({...body,hostHp:0.5}),false);
  assert.equal((await invoke(a,body,'GET')).statusCode,405);
  assert.equal((await invoke(null,body)).statusCode,401);
  assert.equal((await invoke('test-token-anonymous-23',body)).statusCode,401);
  assert.equal((await invoke(c,body)).statusCode,403);
  assert.equal((await invoke(a,{...body,run:-1})).statusCode,400);
  assert.equal((await invoke(a,{action:'history',userId:uid(21)})).statusCode,400);
  assert.deepEqual((await invoke(a,JSON.stringify(body))).payload,{ok:true,state:'pending'});
  assert.deepEqual((await invoke(b,body)).payload,{ok:true,state:'agreed',counted:true});
  const standings=await invoke(b,{action:'standings'});
  assert.equal(standings.statusCode,200);assert.equal(standings.payload.mine.points,3);
  assert.deepEqual((await invoke(c,{action:'history'})).payload,{ok:true,history:[]});
  const hist=await invoke(a,{action:'history'});
  assert.equal(hist.payload.history[0].outcome,'loss');assert.equal(hist.headers['Cache-Control'],'no-store');
  console.log('SAMURAI_CASUAL_RESULTS_API_PASS: actual authenticated handler, bounded request, matching confirmations, standings/history, invalid/outsider/anonymous denied.');
 }finally{
  globalThis.fetch=originalFetch;
  for(const [k,v] of Object.entries(originalEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
}finally{await db.close();}
