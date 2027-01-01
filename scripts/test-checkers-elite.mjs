import assert from 'node:assert/strict';
import {fresh,legal,play,restore,chooseAI,roomAction,roomView,newRoom} from '../apps/web/src/pages/games/checkers-engine.ts';
import {validBody} from '../api/games/checkers-elite.js';
let p=fresh();assert.equal(p.board.filter(Boolean).length,24);assert.equal(legal(p).length,7);
assert.throws(()=>play(p,40,32),/illegal_move/);p=play(p,40,33);assert.equal(p.turn,'green');assert.equal(p.board[33].side,'gold');
assert.equal(chooseAI(p,'rookie',()=>0).from,17);for(const level of ['hustler','boss','grandmaster'])assert.ok(legal(p).some(m=>JSON.stringify(m)===JSON.stringify(chooseAI(p,level,()=>.5))));
const fixture=pieces=>{const b=Array(64).fill(null);for(const [i,side,king=false] of pieces)b[i]={side,king};return restore({board:b,turn:'gold',captures:{gold:0,green:0}})};
p=fixture([[40,'gold'],[42,'gold'],[33,'green'],[19,'green'],[3,'green']]);assert.ok(legal(p).every(m=>m.capture!==undefined));assert.throws(()=>play(p,42,35),/illegal_move/);
p=play(p,40,26);assert.equal(p.forcedFrom,26);assert.equal(p.turn,'gold');assert.equal(p.captures.gold,1);
p=restore(JSON.parse(JSON.stringify(p)));assert.equal(p.forcedFrom,26);p=play(p,26,12);assert.equal(p.turn,'green');assert.equal(p.captures.gold,2);
p=fixture([[17,'gold'],[10,'green'],[12,'green']]);p=play(p,17,3);assert.equal(p.board[3].king,true);assert.equal(p.turn,'green');assert.equal(p.forcedFrom,null);
p=fixture([[17,'gold',true],[10,'green']]);p=play(p,17,3);assert.equal(p.winner,'gold');assert.equal(legal(p).length,0);
p=fixture([[40,'gold',true],[3,'green',true]]);p.quiet=79;p=play(p,40,33);assert.equal(p.winner,'draw');
let r=newRoom('owner');assert.throws(()=>roomAction(r,'owner','move',40,33),/awaiting_opponent/);r=roomAction(r,'guest','join');assert.equal(roomView(r,'guest').seat,'green');assert.throws(()=>roomView(r,'outsider'),/room_unavailable/);assert.throws(()=>roomAction(r,'outsider','join'),/room_unavailable/);assert.throws(()=>roomAction(r,'guest','move',17,24),/not_your_turn/);r=roomAction(r,'owner','move',40,33);assert.throws(()=>roomAction(r,'owner','move',42,35),/not_your_turn/);r=roomAction(r,'guest','move',17,24);assert.equal(r.position.turn,'gold');r=roomAction(r,'guest','resign');assert.equal(r.position.winner,'gold');assert.throws(()=>roomAction(r,'guest','rematch'),/not_available/);r=roomAction(r,'owner','rematch');assert.equal(r.round,2);assert.equal(r.position.board.filter(Boolean).length,24);
assert.ok(validBody({action:'move',code:'AABBCCDDEEFF',version:3,from:40,to:33}));assert.ok(!validBody({action:'move',code:'AABBCCDDEEFF',version:3,from:40,to:33,board:[]}));assert.ok(!validBody({action:'move',code:'AABBCCDDEEFF',version:3,from:-1,to:33}));
console.log('CHECKERS_ELITE_ENGINE_PASS: forced capture, multi-jump reload, promotion, draw, legal AI, private seats, resign and rematch');
const {default:handler}=await import('../api/games/checkers-elite.js');
const keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY'];
const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]])),originalFetch=globalThis.fetch;
const owner='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
const tokens=new Map([['fixture.owner.token.12345',owner],['fixture.guest.token.12345',guest],['fixture.outsider.token.12345',outsider]]);
const secret='fixture-service-only-key';
let row=null,updates=0;
try{
 process.env.SUPABASE_URL='https://checkers-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='fixture-public-key';process.env.SUPABASE_SERVICE_ROLE_KEY=secret;
 globalThis.fetch=async(url,init)=>{
  const u=new URL(typeof url==='string'?url:url.url),h=new Headers(init?.headers),method=init?.method??'GET';assert.equal(u.origin,'https://checkers-fixture.invalid');
  const response=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
  if(u.pathname==='/auth/v1/user'){const id=tokens.get(h.get('authorization')?.slice(7));return id?response({id,aud:'authenticated',app_metadata:{},user_metadata:{},is_anonymous:false}):response({message:'Unauthorized'},401)}
  assert.equal(u.pathname,'/rest/v1/checkers_elite_rooms');assert.equal(h.get('authorization'),'Bearer '+secret);
  const codeFilter=u.searchParams.get('code'),ownerFilter=u.searchParams.get('owner_id'),verFilter=u.searchParams.get('version');
  const matches=row&&(!codeFilter||codeFilter==='eq.'+row.code)&&(!ownerFilter||ownerFilter==='eq.'+row.owner_id)&&(!verFilter||verFilter==='eq.'+row.version);
  if(method==='GET')return response(matches?[row]:[]);
  if(method==='POST'){assert.equal(row,null);row={version:0,...JSON.parse(init.body)};return response([row],201)}
  assert.equal(method,'PATCH');if(!matches)return response([]);row={...row,...JSON.parse(init.body)};updates++;return response([row]);
 };
 const request=async(body,token='fixture.owner.token.12345')=>{let data;const res={setHeader(){},end(v){data=JSON.parse(v)}};await handler({method:'POST',headers:token?{authorization:'Bearer '+token}:{},body},res);return {status:res.statusCode,data}};
 assert.equal((await request({action:'create'},'')).status,401);
 let a=await request({action:'create'});assert.equal(a.status,200);assert.equal(a.data.ready,false);assert.equal(a.data.seat,'gold');assert.ok(!('owner' in a.data));
 const code=a.data.code,req=(action,version=0,extra={})=>({action,code,version,...extra});
 assert.equal((await request(req('move',0,{from:40,to:33}))).status,409);assert.equal(updates,0);
 const b=await request(req('join'),'fixture.guest.token.12345');assert.equal(b.status,200);assert.equal(b.data.seat,'green');assert.equal(b.data.version,1);
 assert.equal((await request(req('read'),'fixture.outsider.token.12345')).status,409);
 assert.equal((await request(req('move',1,{from:17,to:24}),'fixture.guest.token.12345')).status,409);
 assert.equal((await request(req('move',1,{from:40,to:33,board:[]}))).status,400);
 a=await request(req('move',1,{from:40,to:33}));assert.equal(a.status,200);assert.equal(a.data.position.board[33].side,'gold');assert.equal(a.data.version,2);
 assert.equal((await request(req('move',1,{from:40,to:33}))).status,409);assert.equal(updates,2);
 const recovered=await request(req('read'),'fixture.guest.token.12345');assert.equal(recovered.data.position.board[33].side,'gold');assert.equal(recovered.data.version,2);
 const c=await request(req('resign',2),'fixture.guest.token.12345');assert.equal(c.data.position.winner,'gold');
 const d=await request(req('rematch',3));assert.equal(d.data.round,2);assert.equal(d.data.position.board.filter(Boolean).length,24);
 row.expires_at=new Date(Date.now()-1000).toISOString();assert.equal((await request(req('read'))).status,404);
 console.log('CHECKERS_ELITE_API_PASS actual authenticated handler, service-only transport, exact seat and revision, invalid/forged/stale move rejection, reconnect, rematch, expiry');
}finally{globalThis.fetch=originalFetch;for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k]}}
