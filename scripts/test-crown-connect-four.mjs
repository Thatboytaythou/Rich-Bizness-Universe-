import assert from 'node:assert/strict';
import {fresh,advance,restore,resign,chooseColumn,AI_DEPTH,newRoom,roomAction,roomView} from '../apps/web/src/pages/games/connect-four.engine.ts';
import {validBody} from '../api/games/crown-connect-four.js';
let p=fresh();for(const c of [0,1,0,1,0,1,0])p=advance(p,c);assert.equal(p.winner,1);assert.deepEqual(restore(JSON.parse(JSON.stringify(p))),p);assert.throws(()=>advance(p,2),/match_complete/);
p=fresh();for(const c of [0,1,0,1,2,1,2,1])p=advance(p,c);assert.equal(p.winner,2);
// Generate a deterministic legal full-board draw without injecting a board.
let full=fresh();let seed=17;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};for(let attempt=0;attempt<10000&&full.winner!=='draw';attempt++){full=fresh();while(!full.winner){const choices=Array.from({length:7},(_,c)=>c).filter(c=>full.board[0][c]===0).map(c=>advance(full,c));const safe=choices.filter(x=>x.winner===null||x.winner==='draw');full=(safe.length?safe:choices)[Math.floor(random()*(safe.length||choices.length))]}}
assert.equal(full.winner,'draw');assert.equal(full.columns.length,42);assert.deepEqual(restore(full),full);
p=advance(fresh(),2);assert.equal(chooseColumn(p.board,AI_DEPTH.boss),4);assert.equal(chooseColumn(p.board,AI_DEPTH.grandmaster),3);
assert.equal(new Set(Object.values(AI_DEPTH)).size,4);for(const depth of Object.values(AI_DEPTH))assert.ok(chooseColumn(p.board,depth)>=0);
assert.equal(restore({...p,board:fresh().board}),null);assert.equal(restore({...p,turn:1}),null);assert.equal(restore({...p,columns:[-1]}),null);assert.equal(resign(p,2).winner,1);
let r=newRoom('owner');assert.throws(()=>roomAction(r,'owner','move',0),/awaiting_opponent/);r=roomAction(r,'guest','join');assert.equal(roomView(r,'guest').seat,2);assert.throws(()=>roomView(r,'outsider'),/room_unavailable/);assert.throws(()=>roomAction(r,'outsider','join'),/room_unavailable/);assert.throws(()=>roomAction(r,'guest','move',0),/not_your_turn/);r=roomAction(r,'owner','move',0);assert.throws(()=>roomAction(r,'owner','move',1),/not_your_turn/);r=roomAction(r,'guest','move',1);r=roomAction(r,'guest','resign');assert.equal(r.position.winner,1);r=roomAction(r,'owner','rematch');assert.equal(r.round,1);assert.equal(roomAction(r,'owner','rematch'),r);r=roomAction(r,'guest','rematch');assert.equal(r.round,2);assert.equal(r.position.columns.length,0);
assert.ok(validBody({action:'move',code:'AABBCCDDEEFF',version:3,column:0}));assert.ok(!validBody({action:'move',code:'AABBCCDDEEFF',version:3,column:0,board:[]}));assert.ok(!validBody({action:'move',code:'AABBCCDDEEFF',version:3,column:-1}));assert.ok(!validBody({action:'move',code:'AABBCCDDEEFF',version:3,column:9}));assert.ok(!validBody({action:'resign',code:'AABBCCDDEEFF',version:3,column:0}));
console.log('CROWN_CONNECT_FOUR_ENGINE_PASS: both winners, draw, gravity, restore integrity, distinct upper CPU, private seats and mutual rematch');
const {default:handler}=await import('../api/games/crown-connect-four.js');
const keys=['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','SUPABASE_SERVICE_ROLE_KEY'];
const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]])),originalFetch=globalThis.fetch;
const owner='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333';
const tokens=new Map([['fixture.owner.token.12345',owner],['fixture.guest.token.12345',guest],['fixture.outsider.token.12345',outsider]]);
const secret='fixture-service-only-key';
let row=null,updates=0;const rows=[];
try{
 process.env.SUPABASE_URL='https://connect-four-fixture.invalid';delete process.env.NEXT_PUBLIC_SUPABASE_URL;delete process.env.VITE_SUPABASE_URL;process.env.SUPABASE_PUBLISHABLE_KEY='fixture-public-key';process.env.SUPABASE_SERVICE_ROLE_KEY=secret;
 globalThis.fetch=async(url,init)=>{
  const u=new URL(typeof url==='string'?url:url.url),h=new Headers(init?.headers),method=init?.method??'GET';assert.equal(u.origin,'https://connect-four-fixture.invalid');
  const response=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
  if(u.pathname==='/auth/v1/user'){const id=tokens.get(h.get('authorization')?.slice(7));return id?response({id,aud:'authenticated',app_metadata:{},user_metadata:{},is_anonymous:false}):response({message:'Unauthorized'},401)}
  assert.equal(u.pathname,'/rest/v1/crown_connect_four_rooms');assert.equal(h.get('authorization'),'Bearer '+secret);
  const codeFilter=u.searchParams.get('code'),ownerFilter=u.searchParams.get('owner_id'),verFilter=u.searchParams.get('version'),arenaFilter=u.searchParams.get('arena');
  const matching=rows.filter(r=>(!codeFilter||codeFilter==='eq.'+r.code)&&(!ownerFilter||ownerFilter==='eq.'+r.owner_id)&&(!verFilter||verFilter==='eq.'+r.version)&&(!arenaFilter||arenaFilter==='eq.'+r.arena));
  if(method==='GET')return response(matching);
  if(method==='POST'){row={version:0,...JSON.parse(init.body)};assert.ok(!rows.some(r=>r.owner_id===row.owner_id&&r.arena===row.arena));rows.push(row);return response([row],201)}
  assert.equal(method,'PATCH');if(!matching.length)return response([]);row=matching[0];Object.assign(row,JSON.parse(init.body));updates++;return response([row]);
 };
 const request=async(body,token='fixture.owner.token.12345')=>{let data;const res={setHeader(){},end(v){data=JSON.parse(v)}};await handler({method:'POST',headers:token?{authorization:'Bearer '+token}:{},body},res);return {status:res.statusCode,data}};
 assert.equal((await request({action:'create'},'')).status,401);
 let a=await request({action:'create'});assert.equal(a.status,200);assert.equal(a.data.ready,false);assert.equal(a.data.seat,1);assert.ok(!('owner' in a.data));
 const code=a.data.code,req=(action,version=0,extra={})=>({action,code,version,...extra});
 assert.equal((await request(req('move',0,{column:0}))).status,409);assert.equal(updates,0);
 const b=await request(req('join'),'fixture.guest.token.12345');assert.equal(b.status,200);assert.equal(b.data.seat,2);assert.equal(b.data.version,1);
 assert.equal((await request(req('read'),'fixture.outsider.token.12345')).status,409);
 assert.equal((await request(req('move',1,{column:1}),'fixture.guest.token.12345')).status,409);
 assert.equal((await request(req('move',1,{column:0,board:[]}))).status,400);assert.equal((await request(req('move',1,{column:7}))).status,409);assert.equal((await request(req('power',1,{column:0,technique:'laser'}))).status,409);
 a=await request(req('move',1,{column:0}));assert.equal(a.status,200);assert.equal(a.data.position.board[5][0],1);assert.equal(a.data.version,2);
 assert.equal((await request(req('move',1,{column:0}))).status,409);assert.equal(updates,2);
 const recovered=await request(req('read'),'fixture.guest.token.12345');assert.equal(recovered.data.position.board[5][0],1);assert.equal(recovered.data.version,2);
 const c=await request(req('resign',2),'fixture.guest.token.12345');assert.equal(c.data.position.winner,1);
 const d=await request(req('rematch',3,{round:1}));assert.equal(d.data.round,1);const e=await request(req('rematch',3,{round:1}),'fixture.guest.token.12345');assert.equal(e.data.round,2);assert.equal(e.data.position.columns.length,0);assert.equal((await request(req('rematch',3,{round:1}))).status,409);
 row.expires_at=new Date(Date.now()-1000).toISOString();assert.equal((await request(req('read'))).status,404);
 const ex=await request({action:'create',arena:'extreme'});assert.equal(ex.status,200);assert.notEqual(ex.data.code,code);assert.equal(rows.length,2);assert.equal(ex.data.position.board[0].length,9);
 const xr=(action,version=0,extra={})=>({action,code:ex.data.code,version,...extra});await request(xr('join'),'fixture.guest.token.12345');
 assert.equal((await request(xr('move',1,{column:8}))).status,200);assert.equal((await request(xr('move',2,{column:7}),'fixture.guest.token.12345')).status,200);
 assert.equal((await request(xr('power',3,{column:7,technique:'laser',charges:{laser:99}}))).status,400);
 const laser=await request(xr('power',3,{column:7,technique:'laser'}));assert.equal(laser.status,200);assert.equal(laser.data.position.charges[0].laser,1);assert.equal(laser.data.position.board[6][7],0);
 assert.equal((await request(xr('power',3,{column:7,technique:'laser'}))).status,409);const re=await request(xr('read'),'fixture.guest.token.12345');assert.deepEqual(re.data.position,laser.data.position);
 const flip=await request(xr('power',4,{column:0,technique:'gravity'}),'fixture.guest.token.12345');assert.equal(flip.status,200);assert.equal(flip.data.position.gravity,'up');assert.equal(flip.data.position.board[0][8],1);assert.equal(flip.data.position.charges[1].gravity,0);assert.equal((await request(xr('power',4,{column:0,technique:'gravity'}),'fixture.guest.token.12345')).status,409);
 const postFlip=await request(xr('read'));assert.deepEqual(postFlip.data.position,flip.data.position);assert.equal((await request(xr('power',5,{column:1,technique:'gravity'}))).status,400);
 console.log('CROWN_CONNECT_FOUR_GRAVITY_API_PASS: real authenticated global reversal, stale denial, persisted direction and charges');
 console.log('CROWN_CONNECT_FOUR_EXTREME_API_PASS: separate arena rooms, authenticated powers, forged charge rejection, stale power rejection and exact rejoin');
 console.log('CROWN_CONNECT_FOUR_API_PASS actual authenticated handler, service-only transport, exact seat and revision, invalid/forged/stale move rejection, reconnect, rematch, expiry');
}finally{globalThis.fetch=originalFetch;for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k]}}

import {allowed,legalActions,chooseExtreme,arenaOf,countMoves} from '../apps/web/src/pages/games/connect-four.engine.ts';
let x=fresh('extreme');assert.equal(x.board.length,7);assert.equal(x.board[0].length,9);assert.equal(x.charges[0].laser,2);
x=advance(x,0);x=advance(x,1);assert.equal(allowed(x,'laser',0),false);assert.equal(allowed(x,'laser',1),true);
x=advance(x,1,'laser');assert.equal(x.board[6][1],0);assert.equal(x.charges[0].laser,1);assert.equal(x.effect.hits.length,1);assert.equal(x.turn,2);
x=advance(x,2);x=advance(x,1);x=advance(x,1,'nova');assert.equal(x.charges[1].nova,0);assert.equal(x.effect.hits.length,3);assert.equal(x.board.flat().filter(Boolean).length,0);
x=advance(x,4);x=advance(x,5);x=advance(x,4,'vortex');assert.equal(x.board[6][4],2);assert.equal(x.board[6][5],1);assert.equal(x.charges[0].vortex,0);assert.equal(allowed(x,'vortex',4),true);
assert.equal(restore(JSON.parse(JSON.stringify(x))).board[6][4],2);
assert.ok(restore({...x,charges:x.charges.map(({laser,nova,vortex,gravity})=>({gravity,nova,vortex,laser}))}),'JSONB key order must not break reconnect');
assert.equal(restore({...x,charges:[{...x.charges[0],vortex:1},x.charges[1]]}),null);
assert.equal(countMoves(x),9);assert.equal(arenaOf(x),'extreme');
for(const difficulty of ['rookie','hustler','boss','grandmaster']){const a=chooseExtreme(x,difficulty);assert.ok(legalActions(x).some(v=>v.technique===a.technique&&v.column===a.column));}
let y=fresh('extreme');for(const c of [8,0,8,0,8,0,8])y=advance(y,c);assert.equal(y.winner,1);
let z=newRoom('owner','extreme');z=roomAction(z,'guest','join');z=roomAction(z,'owner','move',8);z=roomAction(z,'guest','move',7);assert.throws(()=>roomAction(z,'guest','power',8,'laser'),/not_your_turn/);z=roomAction(z,'owner','power',7,'laser');assert.equal(z.position.charges[0].laser,1);assert.equal(roomView(z,'guest').position.board[6][7],0);z=roomAction(z,'guest','resign');z=roomAction(z,'owner','rematch');z=roomAction(z,'guest','rematch');assert.equal(arenaOf(z.position),'extreme');assert.equal(z.position.charges[0].laser,2);assert.equal(z.position.charges[0].gravity,1);assert.throws(()=>roomAction(roomAction(newRoom('owner'),'guest','join'),'owner','power',0,'laser'),/illegal_move/);
console.log('CROWN_CONNECT_FOUR_EXTREME_ENGINE_PASS: 9x7, live laser/nova/swap, charge use, turn ownership, JSONB-safe restore, four AI levels, actual win and arena-preserving rematch');

import {gravityOf} from '../apps/web/src/pages/games/connect-four.engine.ts';
let g=fresh('extreme');assert.equal(allowed(g,'gravity',0),false);g=advance(g,0);g=advance(g,0,'gravity');assert.equal(gravityOf(g),'up');assert.equal(g.board[0][0],1);assert.equal(g.board[6][0],0);assert.equal(g.charges[1].gravity,0);assert.equal(g.effect.shifts.length,1);assert.deepEqual(g.effect.shifts[0],{from:6,to:0,c:0,piece:1});
g=advance(g,0);assert.equal(g.board[1][0],1);assert.equal(allowed(g,'gravity',0),false);g=advance(g,0,'laser');assert.equal(g.board[0][0],1);assert.equal(g.board[1][0],0);g=advance(g,0,'gravity');assert.equal(gravityOf(g),'down');assert.equal(g.board[6][0],1);assert.equal(g.charges[0].gravity,0);
assert.deepEqual(restore(JSON.parse(JSON.stringify(g))),g);assert.equal(restore({...g,gravity:'up'}),null);assert.equal(restore({...g,charges:[{...g.charges[0],gravity:1},g.charges[1]]}),null);
let old=fresh('extreme');old=advance(old,0);delete old.gravity;for(const c of old.charges)delete c.gravity;assert.equal(restore(old).charges[0].gravity,1);assert.equal(gravityOf(restore(old)),'down');
let win=fresh('extreme');for(const c of [0,8,1,2,2,3,3,8])win=advance(win,c);assert.equal(win.winner,null);const choice=chooseExtreme(win,'grandmaster');assert.equal(choice.technique,'gravity');win=advance(win,0,'gravity');assert.equal(win.winner,1);assert.deepEqual(win.board[0].slice(0,4),[1,1,1,1]);
// Inverted Nova clears exposed bottom crowns without holes or reordering.
let n=fresh('extreme');for(const c of [0,1,2,1])n=advance(n,c);n=advance(n,0,'gravity');n=advance(n,1,'nova');assert.equal(n.board[0][1],2);assert.equal(n.board[1][1],0);assert.equal(n.board[0][0],0);assert.equal(n.board[0][2],0);assert.equal(gravityOf(n),'up');assert.ok(restore(n));
console.log('CROWN_CONNECT_FOUR_GRAVITY_ENGINE_PASS: whole-board shift, upward drops, inverted powers, one charge per side, legacy migration, forged state rejection, tactical AI flip win');
