import {createClient} from '@supabase/supabase-js';
import {randomBytes,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {serverConnection} from '../../packages/config/src/server-connection.js';
import {newRoom,roomAction,roomView} from '../../apps/web/src/games/bizness-party-room/party-royale-room.ts';
import {tournamentRequest} from '../../apps/web/src/games/bizness-party-room/party-royale-tournament-server.ts';
const TABLE='party_royale_rooms';
const send=(res,status,data)=>{res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(data))};
const codeOk=c=>typeof c==='string'&&/^[A-F0-9]{12}$/.test(c);
export function validBody(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return false;
 if(b.action==='tournament_list')return true;
 if(['tournament_register','tournament_withdraw','tournament_enter'].includes(b.action))return typeof b.event==='string'&&/^\d{4}-\d{2}-\d{2}-(solo|tag)$/.test(b.event)&&(b.action!=='tournament_register'||typeof b.name==='string'&&b.name.length<=40)&&(b.action!=='tournament_enter'||['heat-a','heat-b','final'].includes(b.stage));
 if(b.action==='create')return [5,10,15,20].includes(b.turns)&&[0,1,2,3].includes(b.world)&&typeof b.relaxed==='boolean'&&(b.teams===undefined||typeof b.teams==='boolean')&&(b.capacity===undefined||[4,6,8].includes(b.capacity))&&(b.tagMode===undefined||typeof b.tagMode==='boolean')&&typeof b.name==='string'&&b.name.length<=40;
 if(!codeOk(b.code)||!['join','read','start','roll','buy','shield','warp','skip','next','submit'].includes(b.action))return false;
 if(b.action==='join')return typeof b.name==='string'&&b.name.length<=40;
 if(['read','start'].includes(b.action))return b.action==='read'||Number.isInteger(b.version);
 if(!Number.isInteger(b.round)||b.round<1||b.round>20)return false;
 return b.action==='submit'?Array.isArray(b.inputs)&&b.inputs.length<=180:Number.isInteger(b.version);
}
export default async function handler(req,res){
 if(req.method!=='POST')return send(res,405,{ok:false,error:'method_not_allowed'});
 const token=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!token)return send(res,401,{ok:false,error:'signin_required'});
 let b;try{b=typeof req.body==='string'&&req.body.length<=20000?JSON.parse(req.body):req.body}catch{}
 if(!validBody(b)||JSON.stringify(b).length>20000)return send(res,400,{ok:false,error:'invalid_input'});
 const {url,pub,service}=serverConnection();if(!url||!pub||!service)return send(res,503,{ok:false,error:'room_unavailable'});
 try{
  const auth=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false}}),{data,error}=await auth.auth.getUser(token);
  if(error||!data?.user||data.user.is_anonymous)return send(res,401,{ok:false,error:'signin_required'});
  const id=data.user.id,db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  if(b.action.startsWith('tournament_')){try{return send(res,200,await tournamentRequest(db,id,b,Date.now()))}catch(e){return send(res,409,{ok:false,error:e.message||'tournament_unavailable'})}}
  if(b.action==='create'){
   const code=randomBytes(6).toString('hex').toUpperCase(),state=newRoom(id,b.name,b.turns,b.world,b.relaxed,b.teams??false,b.capacity??4,b.tagMode??false);
   state.matchId=randomUUID();
   const expires_at=new Date(Date.now()+4*3600000).toISOString();
   const prior=await db.from(TABLE).select('code,state,version,expires_at').eq('owner_id',id).is('tournament_key',null).maybeSingle();
   if(prior.error)return send(res,503,{ok:false,error:'room_unavailable'});
   if(prior.data&&Date.parse(prior.data.expires_at)>Date.now()&&prior.data.state.board?.phase!=='finished')return send(res,200,{ok:true,code:prior.data.code,version:prior.data.version,...roomView(prior.data.state,id,Date.now())});
   const created=prior.data?await db.from(TABLE).update({code,state,version:0,expires_at}).eq('owner_id',id).eq('code',prior.data.code).eq('version',prior.data.version).select('code').maybeSingle():await db.from(TABLE).insert({code,owner_id:id,state,expires_at}).select('code').maybeSingle();
   if(created.error||!created.data)return send(res,409,{ok:false,error:'room_updated'});
   return send(res,200,{ok:true,code,version:0,...roomView(state,id,Date.now())});
  }
  for(let n=0;n<4;n++){
   const {data:row,error}=await db.from(TABLE).select('state,version,expires_at').eq('code',b.code).maybeSingle();
   if(error||!row||Date.parse(row.expires_at)<=Date.now())return send(res,404,{ok:false,error:'room_unavailable'});
   if(!['read','join','submit'].includes(b.action)&&b.version!==row.version)return send(res,409,{ok:false,error:'room_updated'});
   const now=Date.now();let state;
   try{state=roomAction(row.state,id,b,now,randomBytes(4).readUInt32LE())}catch(e){return send(res,409,{ok:false,error:e.message})}
   const view=roomView(state,id,now);
   const reward=async()=>{if(state.board?.phase!=='finished')return null;const result=await db.rpc('rb_party_royale_reward',{p_code:b.code,p_user:id});return result.error?{status:'pending',xp:0}:result.data};
   if(isDeepStrictEqual(JSON.parse(JSON.stringify(state)),row.state))return send(res,200,{ok:true,code:b.code,version:row.version,...view,reward:await reward()});
   const result=await db.from(TABLE).update({state,version:row.version+1}).eq('code',b.code).eq('version',row.version).select('version').maybeSingle();
   if(result.error)return send(res,503,{ok:false,error:'room_unavailable'});
   if(result.data)return send(res,200,{ok:true,code:b.code,version:result.data.version,...view,reward:await reward()});
  }
  return send(res,409,{ok:false,error:'room_updated'});
 }catch{return send(res,503,{ok:false,error:'room_unavailable'})}
}
