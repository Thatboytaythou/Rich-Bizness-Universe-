import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import handler from '../api/games/samurai-pixel-token.js';

// Isolated database only. RB_SQL_PREFIX is the prefix containing PGlite;
// no hosted Supabase, payment system, or LiveKit room is contacted.
const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite();
const uid=i=>`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`;
const setup=`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',current_setting('request.jwt.claim.anon',true)='true')$$;`;
const call=(user,action,code=null,anon=false,rpc='rb_samurai_pixel_matchmake')=>db.transaction(async tx=>{
 await tx.exec('set local role authenticated');
 await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[user,String(anon)]);
 if(!['rb_samurai_pixel_matchmake','rb_samurai_pixel_seat'].includes(rpc))throw new Error('unexpected fixture RPC');
 return (await tx.query(`select public.${rpc}($1,$2) as r`,[action,code])).rows[0].r;
});
const seat=(u,action,code=null)=>call(u,action,code,false,'rb_samurai_pixel_seat');
const expireWaiting=async u=>db.query("update rb_samurai_net.public_queue set waiting_until=clock_timestamp()-interval '1 second' where user_id=$1",[u]);
const expireMatch=async id=>db.query("update rb_samurai_net.matches set expires_at=clock_timestamp()-interval '1 second' where id=$1",[id]);
try{
 await db.exec(setup);
 await db.exec(readFileSync('supabase/recovery/20261220095000_samurai_private_pixel_matches.sql','utf8'));
 await db.exec(readFileSync('supabase/recovery/20261224191800_samurai_public_matchmaking.sql','utf8'));
 assert.equal((await call(uid(1),'matchmake',null,true)).error,'signin_required');
 assert.equal((await call(uid(1),'leave-matchmaking','bad')).error,'invalid_code');
 assert.deepEqual(await call(uid(1),'matchmake'),{waiting:true});
 const positionBefore=(await db.query('select queued_at from rb_samurai_net.public_queue where user_id=$1',[uid(1)])).rows[0].queued_at;
 assert.deepEqual(await call(uid(1),'matchmake'),{waiting:true});
 const positionAfter=(await db.query('select queued_at from rb_samurai_net.public_queue where user_id=$1',[uid(1)])).rows[0].queued_at;
 assert.equal(String(positionBefore),String(positionAfter),'poll preserves original FIFO position');
 const b=await call(uid(2),'matchmake'),a=await call(uid(1),'matchmake');
 assert.deepEqual([a.seat,b.seat,a.id,a.code],['host','guest',b.id,b.code]);
 assert.match(a.code,/^[0-9A-F]{12}$/);assert.equal(a.queue_kind,'public');assert.equal(b.queue_kind,'public');
 assert.equal((await call(uid(2),'matchmake')).id,b.id);
 assert.deepEqual(await call(uid(1),'cancel-matchmake'),{cancelled:false,matched:true,code:a.code});
 assert.deepEqual(await call(uid(3),'cancel-matchmake'),{cancelled:true});
 assert.equal((await call(uid(3),'leave-matchmaking',a.code)).error,'unavailable');
 assert.equal((await seat(uid(3),'seat',a.code)).error,'unavailable');
 assert.equal((await seat(uid(3),'join',a.code)).error,'unavailable');
 assert.equal((await seat(uid(1),'seat',a.code)).seat,'host');
 assert.equal((await seat(uid(2),'seat',a.code)).seat,'guest');

 // Private create/join must retain independent rooms while the public
 // assignment remains reclaimable.
 const privateRoom=await seat(uid(1),'create');
 assert.notEqual(privateRoom.id,a.id);assert.equal(privateRoom.queue_kind,'private');
 assert.equal((await seat(uid(1),'create')).id,privateRoom.id);
 assert.equal((await seat(uid(4),'join',privateRoom.code)).seat,'guest');
 assert.equal((await call(uid(1),'matchmake')).id,a.id);
 assert.equal((await call(uid(1),'leave-matchmaking',privateRoom.code)).error,'unavailable');

 // Exact-code intentional leave releases only queue assignment, never seat.
 assert.deepEqual(await call(uid(1),'leave-matchmaking',a.code),{left:true});
 assert.equal((await call(uid(2),'matchmake')).id,a.id);
 assert.equal((await seat(uid(1),'seat',a.code)).id,a.id);
 assert.deepEqual(await call(uid(1),'matchmake'),{waiting:true});
 assert.deepEqual(await call(uid(1),'leave-matchmaking',a.code),{left:true},'stale leave is idempotent');
 assert.deepEqual(await call(uid(1),'matchmake'),{waiting:true},'stale leave must not remove newer queue');
 const next=await call(uid(5),'matchmake');assert.notEqual(next.id,a.id);
 assert.equal((await call(uid(1),'matchmake')).id,next.id);
 assert.equal((await call(uid(2),'matchmake')).id,a.id);

 // Six requesters/polls started concurrently. PGlite transaction callbacks
 // serialize the isolated database connection; the same production advisory
 // lock runs for every request and unique user/seat constraints are verified.
 const users=[6,7,8,9,10,11].map(uid);
 await Promise.all([...users,...users].map(u=>call(u,'matchmake')));
 const matched=await Promise.all(users.map(u=>call(u,'matchmake')));
 const rooms=new Map();
 for(let i=0;i<matched.length;i++){
  const m=matched[i];assert.ok(m.id);const list=rooms.get(m.id)??[];list.push(m.seat);rooms.set(m.id,list);
 }
 assert.equal(rooms.size,3);for(const seats of rooms.values())assert.deepEqual(seats.sort(),['guest','host']);
 const dbRows=(await db.query("select host_id,guest_id from rb_samurai_net.matches where id=any($1::uuid[])",[Array.from(rooms.keys())])).rows;
 assert.equal(new Set(dbRows.flatMap(r=>[r.host_id,r.guest_id])).size,6,'unique users and no self-matches');

 assert.deepEqual(await call(uid(12),'matchmake'),{waiting:true});
 assert.deepEqual(await call(uid(12),'cancel-matchmake'),{cancelled:true});
 assert.deepEqual(await call(uid(13),'matchmake'),{waiting:true});
 await expireWaiting(uid(13));
 assert.deepEqual(await call(uid(14),'matchmake'),{waiting:true},'expired waiting account cannot be paired');
 const fresh=await call(uid(15),'matchmake');assert.ok(fresh.id);
 assert.equal((await call(uid(14),'matchmake')).id,fresh.id);
 await expireMatch(fresh.id);
 assert.deepEqual(await call(uid(14),'matchmake'),{waiting:true},'expired assignment is released');
 assert.equal((await seat(uid(15),'seat',fresh.code)).error,'unavailable');
 assert.deepEqual(await call(uid(14),'cancel-matchmake'),{cancelled:true});

 await assert.rejects(db.transaction(async tx=>{
  await tx.exec('set local role authenticated');
  await tx.query('select * from rb_samurai_net.public_queue');
 }),/permission denied/);
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query('update rb_samurai_net.public_queue set match_id=null');}),/permission denied/);
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role anon');await tx.query("select public.rb_samurai_pixel_matchmake('matchmake',null)");}),/permission denied/);
 console.log('SAMURAI_PUBLIC_MATCHMAKING_SQL_PASS: FIFO, idempotent concurrent-request pairs, canonical seats, private rooms, cancellation race, exact-code leave, expiry, anon and direct-access denial.');

 // Run the actual API handler against the same isolated database, substituting
 // only the Supabase HTTP transport. JWTs and LiveKit grants are minted locally.
 const envNames=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET'];
 const originalEnv=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));
 const originalFetch=globalThis.fetch;
 const sessions=new Map([['test-token-for-person-20',uid(20)],['test-token-for-person-21',uid(21)],['test-token-for-person-22',uid(22)],['test-token-anonymous-23',uid(23)]]);
 try{
  process.env.SUPABASE_URL='https://matchmaking-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_matchmaking_fixture';
  process.env.LIVEKIT_URL='wss://matchmaking-room-fixture.invalid';process.env.LIVEKIT_API_KEY='fixture-key';process.env.LIVEKIT_API_SECRET='fixture-secret-for-local-token-only';
  globalThis.fetch=async(input,init)=>{
   const request=new Request(input,init),url=new URL(request.url),token=request.headers.get('Authorization')?.replace(/^Bearer /,'');
   assert.equal(url.hostname,'matchmaking-fixture.invalid');
   const user=sessions.get(token);if(!user)return Response.json({message:'unauthorized'},{status:401});
   const anonymous=token.includes('anonymous');
   if(url.pathname==='/auth/v1/user')return Response.json({id:user,is_anonymous:anonymous,aud:'authenticated',role:'authenticated'});
   const rpc=url.pathname.split('/').at(-1);assert.ok(['rb_samurai_pixel_matchmake','rb_samurai_pixel_seat'].includes(rpc));
   const body=await request.json();return Response.json(await call(user,body.p_action,body.p_code,anonymous,rpc));
  };
  const invoke=async(token,body)=>{
   const response={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(data){this.payload=JSON.parse(data);}};
   await handler({method:'POST',headers:{authorization:token?'Bearer '+token:undefined},body},response);return response;
  };
  const t20='test-token-for-person-20',t21='test-token-for-person-21',t22='test-token-for-person-22';
  assert.equal((await invoke(null,{action:'matchmake'})).statusCode,401);
  assert.equal((await invoke('test-token-anonymous-23',{action:'matchmake'})).statusCode,401);
  assert.deepEqual((await invoke(t20,{action:'matchmake'})).payload,{ok:true,waiting:true});
  const p21=(await invoke(t21,{action:'matchmake'})).payload,p20=(await invoke(t20,{action:'matchmake'})).payload;
  assert.equal(p20.ok,true);assert.equal(p21.ok,true);assert.equal(p20.queueKind,'public');assert.equal(p21.queueKind,'public');assert.equal(p20.id,p21.id);assert.equal(p20.code,p21.code);assert.equal(p20.seat,'host');assert.equal(p21.seat,'guest');
  const claims=JSON.parse(Buffer.from(p20.token.split('.')[1],'base64url').toString('utf8'));
  assert.equal(claims.sub,'host');assert.equal(claims.video.room,p20.room);assert.equal(claims.video.canPublishData,true);assert.equal(claims.video.canPublish,false);
  assert.equal((await invoke(t22,{action:'seat',code:p20.code})).statusCode,403);
  assert.deepEqual((await invoke(t20,{action:'cancel-matchmake'})).payload,{ok:true,cancelled:false,matched:true,code:p20.code});
  assert.equal((await invoke(t22,{action:'leave-matchmaking',code:p20.code})).statusCode,403);
  delete process.env.LIVEKIT_API_SECRET;
  assert.deepEqual((await invoke(t20,{action:'leave-matchmaking',code:p20.code})).payload,{ok:true,left:true},'intentional leave does not depend on LiveKit signing availability');
  assert.deepEqual((await invoke(t22,{action:'cancel-matchmake'})).payload,{ok:true,cancelled:true});
  console.log('SAMURAI_PUBLIC_MATCHMAKING_API_PASS: two authenticated real handler requests, canonical grant, outsider denied, cancelled race and leave without token minting.');
 }finally{
  globalThis.fetch=originalFetch;
  for(const [k,v] of Object.entries(originalEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }
}finally{await db.close();}
