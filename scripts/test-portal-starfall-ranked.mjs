import assert from 'node:assert/strict';
import {Starfall} from '../apps/web/src/pages/gaming/portal-starfall-engine.ts';
import {rankStep,addRankInput,replayRank,MAX_TICKS,shipIds} from '../apps/web/src/pages/gaming/portal-starfall-ranked.ts';
import {validBody} from '../api/games/portal-starfall-ranked.js';
for(const ship of shipIds){
 const seed=1729,s=new Starfall('combat',ship,2,seed),inputs=[];
 for(let i=0;i<MAX_TICKS&&!s.done;i++){
  const a=i/170,cmd=[Math.round(Math.cos(a)*80),Math.round(Math.sin(a)*80),1,(s.usable('burst')?4:0)|(s.health<=2&&s.usable('shield')?2:0)];
  addRankInput(inputs,cmd);rankStep(s,cmd);
 }
 assert.ok(s.done&&s.score>0);
 const receipt=replayRank(seed,ship,inputs);
 assert.equal(receipt.score,s.score);assert.equal(receipt.wave,s.wave);assert.equal(receipt.kills,s.kills);assert.equal(receipt.won,s.won);
 assert.throws(()=>replayRank(seed,ship,[[1,0,0,1,0]]),/unfinished/);
 assert.throws(()=>replayRank(seed,ship,[...inputs,[1,0,0,0,0]]));
 assert.throws(()=>replayRank(seed,ship,[[MAX_TICKS+1,0,0,1,0]]));
 assert.throws(()=>replayRank(seed,ship,[[1,100,100,1,0]]));
}
assert.ok(validBody({action:'start',ship:'nova'}));
assert.ok(!validBody({action:'start',ship:'nova',seed:1729}));
assert.ok(!validBody({action:'finish',id:'11111111-1111-4111-8111-111111111111',inputs:[],score:999999}));
console.log('STARFALL_RANK_REPLAY_PASS all three ships share exact replay simulation, forged score/input rejection, incomplete and trailing log rejection');
// Exercise the actual endpoint with an isolated auth/RPC transport. No live keys.
const {default:handler}=await import('../api/games/portal-starfall-ranked.js');
const keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY'];
const prev=Object.fromEntries(keys.map(k=>[k,process.env[k]])),oldFetch=globalThis.fetch;
const uid='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222',bearer='fixture.access.token.1234',secret='fixture-server-only-key',inputs=[],s=new Starfall('combat','nova',2,1729);let applied=0;
for(let i=0;i<MAX_TICKS&&!s.done;i++){const cmd=[0,0,1,0];addRankInput(inputs,cmd);rankStep(s,cmd);}
try{
 process.env.SUPABASE_URL='https://ranked-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='fixture-public-key';process.env.SUPABASE_SERVICE_ROLE_KEY=secret;
 globalThis.fetch=async(url,init)=>{
  const path=new URL(typeof url==='string'?url:url.url).pathname,h=new Headers(init?.headers);const response=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
  if(path==='/auth/v1/user'){assert.equal(h.get('authorization'),'Bearer '+bearer);return response({id:uid,app_metadata:{},user_metadata:{},aud:'authenticated',is_anonymous:false});}
  assert.equal(path,'/rest/v1/rpc/rb_starfall_ranked_v1');assert.equal(h.get('authorization'),'Bearer '+secret);const q=JSON.parse(init.body);assert.equal(q.p_user,uid);assert.equal(q.p_id,sid);
  if(q.p_op==='session')return response({ok:true,seed:1729,ship:'nova',version:1});
  assert.equal(q.p_op,'finish');assert.deepEqual(q.p_result,replayRank(1729,'nova',inputs));applied++;return response({ok:true,finished:true,...q.p_result});
 };
 const request=async(body,token=bearer)=>{let data;const res={setHeader(){},end(v){data=JSON.parse(v);}};await handler({method:'POST',headers:token?{authorization:'Bearer '+token}:{},body},res);return {status:res.statusCode,data};};
 assert.equal((await request({action:'finish',id:sid,inputs},'')).status,401);
 assert.equal((await request({action:'finish',id:sid,inputs,score:999999})).status,400);
 assert.equal((await request({action:'finish',id:sid,inputs:[[1,0,0,1,0]]})).status,400);
 assert.equal(applied,0);
 const r=await request({action:'finish',id:sid,inputs});assert.equal(r.status,200);assert.equal(r.data.score,s.score);assert.equal(applied,1);
 console.log('STARFALL_RANK_API_PASS actual endpoint verifies bearer, uses server-only RPC, rejects forged score and unfinished replay, persists computed receipt');
}finally{globalThis.fetch=oldFetch;for(const k of keys){if(prev[k]===undefined)delete process.env[k];else process.env[k]=prev[k];}}
