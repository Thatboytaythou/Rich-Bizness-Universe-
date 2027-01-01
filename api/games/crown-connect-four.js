import {createClient} from '@supabase/supabase-js';
import {randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {serverConnection} from '../../packages/config/src/server-connection.js';
import {newRoom,roomAction,roomView} from '../../apps/web/src/pages/games/connect-four.engine.ts';
const table='crown_connect_four_rooms';
const send=(res,status,data)=>{res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(data));};
export function validBody(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return false;
 if(b.action==='create')return Object.keys(b).every(k=>['action','arena'].includes(k))&&[undefined,'classic','extreme'].includes(b.arena);
 if(!/^[A-F0-9]{12}$/.test(b.code??'')||!['join','read','move','power','resign','rematch'].includes(b.action))return false;
 if(Object.keys(b).some(k=>!['action','code','version','column','round','technique'].includes(k)))return false;
 if(b.action==='read'||b.action==='join')return !('column' in b)&&!('round' in b)&&!('technique' in b);
 if(!Number.isInteger(b.version)||b.version<0)return false;
 if(b.action==='rematch')return !('column' in b)&&!('technique' in b)&&Number.isSafeInteger(b.round)&&b.round>=1;
 if('round' in b)return false;
 if(b.action==='power')return ['laser','nova','vortex','gravity'].includes(b.technique)&&Number.isInteger(b.column)&&b.column>=0&&b.column<9&&(b.technique!=='gravity'||b.column===0);
 if('technique' in b)return false;
 return b.action!=='move'?!('column' in b):(Number.isInteger(b.column)&&b.column>=0&&b.column<9);
}
export default async function handler(req,res){
 if(req.method!=='POST')return send(res,405,{ok:false,error:'method_not_allowed'});
 const token=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!token)return send(res,401,{ok:false,error:'signin_required'});
 let b;try{b=typeof req.body==='string'&&req.body.length<=4000?JSON.parse(req.body):req.body}catch{}
 if(!validBody(b)||JSON.stringify(b).length>4000)return send(res,400,{ok:false,error:'invalid_input'});
 const {url,pub,service}=serverConnection();if(!url||!pub||!service)return send(res,503,{ok:false,error:'room_unavailable'});
 try{
  const {data,error}=await createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false}}).auth.getUser(token);
  if(error||!data?.user||data.user.is_anonymous)return send(res,401,{ok:false,error:'signin_required'});
  const id=data.user.id,db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),now=Date.now();
  if(b.action==='create'){
   const arena=b.arena??'classic',code=randomBytes(6).toString('hex').toUpperCase(),state=newRoom(id,arena),expires_at=new Date(now+4*3600000).toISOString();
   const prior=await db.from(table).select('code,version,state,expires_at').eq('owner_id',id).eq('arena',arena).maybeSingle();
   if(prior.error)return send(res,503,{ok:false,error:'room_unavailable'});
   if(prior.data&&Date.parse(prior.data.expires_at)>now&&!prior.data.state.position.winner)return send(res,200,{ok:true,code:prior.data.code,version:prior.data.version,...roomView(prior.data.state,id)});
   const result=prior.data?await db.from(table).update({code,state,version:0,expires_at}).eq('code',prior.data.code).eq('version',prior.data.version).select('code').maybeSingle():await db.from(table).insert({code,state,owner_id:id,arena,expires_at}).select('code').maybeSingle();
   if(result.error||!result.data)return send(res,409,{ok:false,error:'room_updated'});
   return send(res,200,{ok:true,code,version:0,...roomView(state,id)});
  }
  for(let tries=0;tries<4;tries++){
   const {data:row,error}=await db.from(table).select('state,version,expires_at').eq('code',b.code).maybeSingle();
   const at=Date.now();
   if(error||!row||Date.parse(row.expires_at)<=at)return send(res,404,{ok:false,error:'room_unavailable'});
   // Rematch votes commute only within the exact completed round. The move/resign revision guard is unchanged.
   if(b.action==='rematch'&&row.state.round!==b.round)return send(res,409,{ok:false,error:'round_updated'});
   if(!['read','join','rematch'].includes(b.action)&&row.version!==b.version)return send(res,409,{ok:false,error:'room_updated'});
   let state,view;try{state=roomAction(row.state,id,b.action,b.column,b.technique);view=roomView(state,id);}catch(e){return send(res,409,{ok:false,error:e.message});}
   if(isDeepStrictEqual(state,row.state))return send(res,200,{ok:true,code:b.code,version:row.version,...view});
   const result=await db.from(table).update({state,version:row.version+1}).eq('code',b.code).eq('version',row.version).select('version').maybeSingle();
   if(result.error)return send(res,503,{ok:false,error:'room_unavailable'});
   if(result.data)return send(res,200,{ok:true,code:b.code,version:result.data.version,...view});
  }
  return send(res,409,{ok:false,error:'room_updated'});
 }catch{return send(res,503,{ok:false,error:'room_unavailable'});}
}
