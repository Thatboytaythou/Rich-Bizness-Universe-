import {Chess} from 'chess.js';

const roomCode=/^[A-F0-9]{12}$/;
const square=/^[a-h][1-8]$/;
const promotion=/^[qrbn]$/;
export function chessResult(game){
 if(game.isCheckmate())return game.turn()==='b'?'white-mate':'black-mate';
 if(game.isStalemate())return 'stalemate';
 if(game.isInsufficientMaterial())return 'insufficient';
 if(game.isThreefoldRepetition())return 'repetition';
 if(game.isDrawByFiftyMoves())return 'fifty-moves';
 return null;
}
export function legalChessMove(snapshot,attempt){
 if(!snapshot.ready||snapshot.result||snapshot.seat!==snapshot.turn)return {error:'not_your_turn'};
 if(snapshot.ply!==attempt.expected)return {error:'stale_move'};
 if(!square.test(attempt.from??'')||!square.test(attempt.to??'')||(attempt.promotion!==undefined&&!promotion.test(attempt.promotion)))return {error:'invalid_move'};
 if(!Array.isArray(snapshot.moves)||snapshot.moves.length!==snapshot.ply||snapshot.ply>2048)return {error:'invalid_room_state'};
 let game;
 try{
   game=new Chess();
   for(const entry of snapshot.moves)game.move(entry);
   if(game.turn()!==snapshot.turn||chessResult(game))return {error:'invalid_room_state'};
 }catch{return {error:'invalid_room_state'};}
 try{
   const {from,to,promotion}=game.move({from:attempt.from,to:attempt.to,...attempt.promotion?{promotion:attempt.promotion}:{}});
   return {move:{from,to,...promotion?{promotion}:{}},result:chessResult(game)};
 }catch{return {error:'invalid_move'};}
}

export function createChessMatchHandler({authenticate,rpc,origins}){
 const actions=new Set(['create','join','snapshot','move']);
 return async req=>{
   const origin=req.headers.get('origin');
   const headers={'cache-control':'no-store','content-type':'application/json','vary':'Origin'};
   const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
   if(origin){
     if(!origins.has(origin))return reply({error:'origin_forbidden'},403);
     Object.assign(headers,{'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,apikey,content-type,x-client-info','access-control-allow-methods':'POST,OPTIONS'});
   }
   if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(req.method!=='POST')return reply({error:'method_not_allowed'},405);
   const bearer=req.headers.get('authorization');
   if(!bearer?.startsWith('Bearer '))return reply({error:'auth_required'},401);
   if(Number(req.headers.get('content-length')??0)>2048)return reply({error:'body_limit'},413);
   try{
     const reader=req.body?.getReader();
     if(!reader)return reply({error:'invalid_request'},400);
     const chunks=[];let total=0;
     while(true){
       const {done,value}=await reader.read();if(done)break;
       total+=value.length;if(total>2048){await reader.cancel();return reply({error:'body_limit'},413);}
       chunks.push(value);
     }
     const bodyBytes=new Uint8Array(total);let at=0;
     for(const chunk of chunks){bodyBytes.set(chunk,at);at+=chunk.length;}
     let body;try{body=JSON.parse(new TextDecoder().decode(bodyBytes));}catch{return reply({error:'invalid_request'},400);}
     if(!body||typeof body!=='object'||!actions.has(body.action))return reply({error:'invalid_request'},400);
     const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
     if(body.action!=='create'&&!roomCode.test(code))return reply({error:'room_unavailable'},404);
     const actor=await authenticate(bearer.slice(7));
     if(!actor)return reply({error:'auth_required'},401);
     const args={p_actor:actor,p_action:body.action,p_code:code||null};
     if(body.action==='move'){
       if(!Number.isInteger(body.expected)||body.expected<0||body.expected>=2048)return reply({error:'invalid_move'},400);
       const current=await rpc({...args,p_action:'snapshot'});
       if(current?.error)return reply(current,current.error==='room_unavailable'?404:409);
       const result=legalChessMove(current,body);
       if(result.error)return reply(result,result.error==='invalid_move'?422:409);
       const next=await rpc({...args,p_action:'commit',p_expected:body.expected,p_move:result.move,p_result:result.result});
       return reply(next,next?.error?409:200);
     }
     const next=await rpc(args);
     return reply(next,next?.error==='create_limit'?429:next?.error?404:200);
   }catch{return reply({error:'service_unavailable'},503);}
 };
}
