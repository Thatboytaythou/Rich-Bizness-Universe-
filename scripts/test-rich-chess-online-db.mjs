import pg from 'pg';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createChessMatchHandler} from '../supabase/functions/rich-chess-match/handler.mjs';
export const ids={a:'11111111-1111-4111-8111-111111111111',b:'22222222-2222-4222-8222-222222222222',c:'33333333-3333-4333-8333-333333333333'};
export async function setup(sql){
 await sql.query("do $$ begin if not exists(select from pg_roles where rolname='anon') then create role anon; end if; if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if; if not exists(select from pg_roles where rolname='service_role') then create role service_role; end if; end $$;");
 const ddl=await fs.readFile(new URL('../supabase/recovery/20261220064000_rich_chess_authoritative_invites.sql',import.meta.url),'utf8');
 if(sql.exec)await sql.exec(ddl);else await sql.query(ddl);
 const rpc=async args=>{
  const {rows}=await sql.query("select public.rb_chess_invite_server($1::uuid,$2::text,$3::text,$4::integer,$5::jsonb,$6::text) as reply",[args.p_actor,args.p_action,args.p_code??null,args.p_expected??null,args.p_move?JSON.stringify(args.p_move):null,args.p_result??null]);
  return rows[0].reply;
 };
 return {sql,handler:createChessMatchHandler({origins:new Set(['http://127.0.0.1:4187']),authenticate:async token=>ids[token]??null,rpc})};
}
export async function tests(connection){
 const {sql,handler}=await setup(connection);
 const url='http://127.0.0.1:4187/functions/v1/rich-chess-match';
 const go=async (as,body)=>{
  const res=await handler(new Request(url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+as},body:JSON.stringify(body)}));
  return [res.status,await res.json()];
 };
 const room=async()=>{const [status,m]=await go('a',{action:'create'});assert.equal(status,200);return m.code;};
 const move=(as,code,expected,m)=>go(as,{action:'move',code,expected,from:m.slice(0,2),to:m.slice(2,4),...(m[4]?{promotion:m[4]}:{})});
 const sequence=async(code,moves)=>{for(const [i,m] of moves.entries()){const [status,state]=await move(i%2?'b':'a',code,i,m);assert.equal(status,200,JSON.stringify(state));assert.equal(state.ply,i+1);}};
 try{
 assert.equal((await sql.query("select has_function_privilege('authenticated','public.rb_chess_invite_server(uuid,text,text,integer,jsonb,text)','execute') as client,has_function_privilege('service_role','public.rb_chess_invite_server(uuid,text,text,integer,jsonb,text)','execute') as service")).rows[0].client,false);
 const code=await room();
 assert.equal((await move('a',code,0,'e2e4'))[1].error,'not_your_turn');
 assert.equal((await go('c',{action:'snapshot',code}))[0],404);
 assert.equal((await go('b',{action:'join',code}))[0],200);
 assert.equal((await go('c',{action:'join',code}))[0],404);
 assert.equal((await move('a',code,0,'e2e5'))[0],422);
 await sequence(code,['e2e4','e7e5','g1f3','b8c6','f1c4','g8f6','e1g1']);
 const loaded=(await go('b',{action:'join',code}))[1];assert.equal(loaded.ply,7);assert.equal(loaded.moves.at(-1).to,'g1');
 assert.equal((await move('b',code,5,'f8e7'))[1].error,'stale_move');
 const race=await Promise.all([move('b',code,7,'f8e7'),move('b',code,7,'f8c5')]);assert.equal(race.filter(x=>x[0]===200).length,1);
 const ep=await room();await go('b',{action:'join',code:ep});await sequence(ep,['e2e4','a7a6','e4e5','d7d5','e5d6']);
 const p=await room();await go('b',{action:'join',code:p});await sequence(p,['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8n']);
 assert.equal((await go('a',{action:'snapshot',code:p}))[1].moves.at(-1).promotion,'n');
 const draw=await room();await go('b',{action:'join',code:draw});await sequence(draw,['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8']);assert.equal((await go('b',{action:'snapshot',code:draw}))[1].result,'repetition');
 console.log('FULL_CHESS_DB_PASS: candidate SQL in isolated PostgreSQL; private seating, castling, en passant, knight promotion, draw, stale/conflicting turns and reconnect.');
 }finally{await (sql.end?sql.end():sql.close());}
}
if(process.argv[1]===new URL(import.meta.url).pathname){
 const url=new URL(process.env.RB_CHESS_FIXTURE_URL??'postgres://postgres:fixture_only@127.0.0.1:5432/rb_chess_fixture');
 assert.equal(url.hostname,'127.0.0.1','Chess SQL checks may only run against local PostgreSQL');
 assert.equal(url.pathname,'/rb_chess_fixture','Refusing any non-fixture database');
 assert.equal(url.protocol,'postgres:','Expected disposable PostgreSQL');
 await tests(new pg.Pool({connectionString:url.href,max:4}));
}
