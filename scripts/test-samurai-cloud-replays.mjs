import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import handler,{normalizeReplay,validReplayBody} from '../api/games/samurai-cloud-replays.js';
import {canonicalCloudReplay,REPLAY_RAW_MAX} from '../packages/config/src/samurai-replay-wire.js';

const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??'.','package.json'))('@electric-sql/pglite');
const db=new PGlite();
const uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const setup='create role anon; create role authenticated; create schema auth; create schema rb_samurai_net; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting(\'request.jwt.claim.sub\',true),\'\')::uuid$$; create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object(\'is_anonymous\',current_setting(\'request.jwt.claim.anon\',true)=\'true\')$$;';
const call=(user,action,id=null,payload=null,duration=null,partial=null,anon=false)=>db.transaction(async tx=>{
 await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.anon',$2,true)",[user,String(anon)]);
 return (await tx.query('select public.rb_samurai_cloud_replays($1,$2,$3,$4,$5) as r',[action,id,payload,duration,partial])).rows[0].r;
});
const shared=token=>db.transaction(async tx=>{await tx.exec('set local role anon');return (await tx.query('select public.rb_samurai_shared_replay($1) as r',[token])).rows[0].r});
const profile={id:uid(1),name:'private real name',style:'balanced',palette:'mint',form:'aura edge'};
const frame=(at,hp)=>({at,hp:[100,hp],aura:[30,20],timer:150,args:[[{x:100,y:50,face:1,pose:'walk',profile}, {x:150,y:0,face:-1,pose:'hit',profile:{id:'element:fire',name:'other private name',style:'flash',palette:'ember',form:'bare hands'}}],at,false,[],1,[],true,1,null,null,0,[],3,[],[],0,[],false,3]});
const record=(id=randomUUID())=>({version:1,id,created:Date.now(),title:'private title',partial:false,frames:[frame(0,100),frame(100,0)],owner_id:uid(2),chat:'secret'});
const encode=r=>gzipSync(JSON.stringify(r)).toString('base64');
// Preserve bounded impact markers in actual cloud playback, including Breakout.
for(const burst of ['fracture','shatter','crater','reversal','knockout']){
 const r=record();r.frames[0].args[3]=[{x:192,y:119,start:0,power:1,kind:'wave',face:1,burst}];
 const validated=normalizeReplay(encode(canonicalCloudReplay(r)));
 assert.equal(JSON.parse(gunzipSync(Buffer.from(validated.payload,'base64'))).frames[0].args[3][0].burst,burst);
}
{const r=record();r.frames[0].args[3]=[{x:192,y:119,start:0,power:1,kind:'wave',face:1,burst:'unknown'}];assert.throws(()=>canonicalCloudReplay(r),/Invalid replay shape/);}
for(const school of ['earth','fire','water','air','summoner']){
 const r=record();const actor=r.frames[0].args[0][1];actor.profile.id='element:'+school;
 actor.stage3=school!=='earth';actor.awakened=school;actor.evolved=true;
 const validated=normalizeReplay(encode(canonicalCloudReplay(r)));
 const saved=JSON.parse(gunzipSync(Buffer.from(validated.payload,'base64'))).frames[0].args[0][1];
 assert.equal(saved.stage3,school!=='earth');assert.equal(saved.profile.id,actor.profile.id);
}
const pairs=[['fire',6,'steam'],['fire',6,'gale'],['light',5,'surge'],['light',5,'ground'],['light',7,'eclipse']];
for(const [kind,slot,key] of pairs)for(const owner of [0,1]){
 const src=record();
 const art={slot,span:0,delay:0,resolved:true,owner,pulse:0,...(key==='steam'?{steam:true}:{clash:key})};
 const fx={kind,x:192,y:119,at:0,face:owner?-1:1,impact:false,ultimate:false,art:{...art,privateNote:'drop me'}};
 src.frames[0].args[5]=[fx];
 const server=normalizeReplay(encode(canonicalCloudReplay(src)));
 const replay=canonicalCloudReplay(JSON.parse(gunzipSync(Buffer.from(server.payload,'base64'))));
 assert.deepEqual(replay.frames[0].args[5][0].art,art);
 assert.ok(!JSON.stringify(replay).includes('private real name'));
 for(const change of [{slot:0},{resolved:false},{pulse:1},{clash:'invalid'},{steam:true,clash:'gale'},{owner:2}]){
  fx.art={...art,...change};
  assert.throws(()=>canonicalCloudReplay(src));
 }
}
console.log('CLOUD_CLASH_PASS five effects, both seats, field filtering and malformed combinations');

const original=record();const cooked=canonicalCloudReplay(original);
assert.match(cooked.title,/Custom Fighter 1 vs Ashton/);assert.ok(!JSON.stringify(cooked).includes(uid(1)));assert.ok(!JSON.stringify(cooked).includes(uid(2)));assert.ok(!JSON.stringify(cooked).includes('private'));
assert.throws(()=>canonicalCloudReplay({...original,frames:[frame(100,0),frame(0,100)]}),/timing/);
assert.throws(()=>normalizeReplay(gzipSync(Buffer.alloc(REPLAY_RAW_MAX+1)).toString('base64')));
const invalid=record();invalid.frames[1].args[0][0].x=1e12;assert.throws(()=>canonicalCloudReplay(invalid));
const payload=normalizeReplay(encode(original)).payload;
try{
 await db.exec(setup);const migration=readFileSync('supabase/recovery/20261225004500_samurai_cloud_replays.sql','utf8');await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await call(uid(1),'list'),{items:[]});
 assert.deepEqual(await call(uid(1),'list',null,null,null,null,true),{error:'signin_required'});
 assert.deepEqual(await call(uid(1),'save',original.id,payload,100,false),{saved:true});
 assert.deepEqual(await call(uid(1),'save',original.id,payload,100,false),{saved:true});
 assert.deepEqual(await call(uid(1),'save',original.id,'aaaa',100,false),{error:'conflict'});
 assert.equal((await call(uid(1),'list')).items[0].shared,false);
 assert.deepEqual(await call(uid(2),'list'),{items:[]});
 for(const action of ['get','delete','share','revoke'])assert.deepEqual(await call(uid(2),action,original.id),{error:'unavailable'});
 assert.deepEqual(await shared('a'.repeat(64)),{error:'unavailable'});
 const first=(await call(uid(1),'share',original.id)).token;assert.match(first,/^[a-f0-9]{64}$/);
 assert.deepEqual(await shared(first),{payload});
 const second=(await call(uid(1),'share',original.id)).token;assert.notEqual(first,second);assert.deepEqual(await shared(first),{error:'unavailable'});
 assert.deepEqual(await shared(second),{payload});
 assert.deepEqual(await call(uid(1),'revoke',original.id),{revoked:true});assert.deepEqual(await shared(second),{error:'unavailable'});
 assert.equal((await call(uid(1),'list')).items[0].shared,false);
 for(let i=0;i<3;i++){const r=record();assert.deepEqual(await call(uid(1),'save',r.id,normalizeReplay(encode(r)).payload,100,false),{saved:true});}
 assert.deepEqual(await call(uid(1),'save',randomUUID(),payload,100,false),{error:'quota'});
 assert.equal((await call(uid(1),'list')).items.length,4);
 const token=(await call(uid(1),'share',original.id)).token;
 assert.deepEqual(await call(uid(1),'delete',original.id),{deleted:true});assert.deepEqual(await shared(token),{error:'unavailable'});
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query('select * from rb_samurai_net.cloud_replays')}),/permission denied/);
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role anon');await tx.query("select public.rb_samurai_cloud_replays('list')")}),/permission denied/);
 console.log('HAVOC_CLOUD_REPLAY_SQL_PASS private quota, idempotency, cross-account isolation, capability rotate/revoke, delete and direct grants');
 const envNames=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY'];
 const originalEnv=Object.fromEntries(envNames.map(k=>[k,process.env[k]])),originalFetch=globalThis.fetch;
 try{
  process.env.SUPABASE_URL='https://replays-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_replay_fixture';
  globalThis.fetch=async(input,init)=>{
   const request=new Request(input,init),url=new URL(request.url),token=request.headers.get('Authorization')?.replace(/^Bearer /,'');
   assert.equal(url.hostname,'replays-fixture.invalid');
   if(url.pathname.endsWith('/rb_samurai_shared_replay'))return Response.json(await shared((await request.json()).p_token));
   const u=token==='test-token-for-person-20'?uid(20):token==='test-token-for-person-21'?uid(21):null;
   if(!u)return Response.json({message:'unauthorized'},{status:401});
   if(url.pathname==='/auth/v1/user')return Response.json({id:u,is_anonymous:false,aud:'authenticated',role:'authenticated'});
   const q=await request.json();assert.equal(url.pathname,'/rest/v1/rpc/rb_samurai_cloud_replays');
   return Response.json(await call(u,q.p_action,q.p_id,q.p_payload,q.p_duration,q.p_partial));
  };
  const invoke=async(token,body,method='POST')=>{const response={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(data){this.payload=JSON.parse(data);}};await handler({method,headers:{authorization:token?'Bearer '+token:undefined},body},response);return response;};
  const a='test-token-for-person-20',b='test-token-for-person-21',r=record();
  assert.equal(validReplayBody({action:'save',payload:encode(r)}),true);
  assert.equal((await invoke(null,{action:'save',payload:encode(r)})).statusCode,401);
  assert.equal((await invoke(a,{action:'save',payload:encode(r),owner:uid(21)})).statusCode,400);
  assert.equal((await invoke(a,{action:'save',payload:'aaaa'})).statusCode,400);
  assert.equal((await invoke(a,{action:'save',payload:encode(r)})).statusCode,200);
  assert.equal((await invoke(b,{action:'get',id:r.id})).statusCode,404);
  const code=(await invoke(a,{action:'share',id:r.id})).payload.token;
  const replay=await invoke(null,{action:'shared',token:code});
  assert.equal(replay.statusCode,200);assert.equal(replay.headers['Cache-Control'],'private, no-store');
  const decoded=JSON.parse(gunzipSync(Buffer.from(replay.payload.payload,'base64')).toString());assert.deepEqual(decoded,canonicalCloudReplay(r));
  assert.equal((await invoke(a,{action:'revoke',id:r.id})).statusCode,200);assert.equal((await invoke(null,{action:'shared',token:code})).statusCode,404);
  // Direct owner RPC bypass cannot make the HTTP archive return untrusted data.
  const bad=randomUUID();await call(uid(20),'save',bad,'aaaa',100,false);const badToken=(await call(uid(20),'share',bad)).token;
  assert.equal((await invoke(a,{action:'get',id:bad})).statusCode,404);assert.equal((await invoke(null,{action:'shared',token:badToken})).statusCode,404);
  console.log('HAVOC_CLOUD_REPLAY_API_PASS real handler, bounded gzip, canonical privacy stripping, revoked capability, malformed direct RPC ignored');
 }finally{globalThis.fetch=originalFetch;for(const[k,v]of Object.entries(originalEnv))if(v===undefined)delete process.env[k];else process.env[k]=v;}
}finally{await db.close();}
