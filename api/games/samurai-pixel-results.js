import {createClient} from '@supabase/supabase-js';
import {serverConnection} from '../../packages/config/src/server-connection.js';
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function reply(res,status,body){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(body));
}
export function validResultBody(body){
 if(!body||typeof body!=='object'||Array.isArray(body))return false;
 if(body.action==='standings'||body.action==='history')return Object.keys(body).length===1;
 if(body.action!=='confirm'||Object.keys(body).length!==6)return false;
 return typeof body.matchId==='string'&&idPattern.test(body.matchId)&&int(body.hostHp,0,100)&&int(body.guestHp,0,100)&&int(body.run,1,0xffffffff)&&int(body.round,1,1e6);
}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{ok:false,error:'method_not_allowed'});}
 const bearer=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!bearer)return reply(res,401,{ok:false,error:'signin_required'});
 let body;try{body=typeof req.body==='string'&&req.body.length<=512?JSON.parse(req.body):req.body;}catch{}
 if(!validResultBody(body))return reply(res,400,{ok:false,error:'invalid_result'});
 const {url,pub}=serverConnection();
 if(!url||!pub)return reply(res,503,{ok:false,error:'results_unavailable'});
 try{
  const client=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+bearer}}});
  const {data:user,error}=await client.auth.getUser(bearer);
  if(error||!user?.user||user.user.is_anonymous)return reply(res,401,{ok:false,error:'signin_required'});
  const {data,error:rpcError}=await client.rpc('rb_samurai_pixel_results',{
   p_action:body.action,p_match_id:body.matchId??null,p_host_hp:body.hostHp??null,p_guest_hp:body.guestHp??null,p_run:body.run??null,p_round:body.round??null
  });
  if(rpcError||!data||typeof data!=='object')return reply(res,503,{ok:false,error:'results_unavailable'});
  if(data.error==='signin_required')return reply(res,401,{ok:false,error:'signin_required'});
  if(data.error==='unavailable')return reply(res,403,{ok:false,error:'result_unavailable'});
  if(data.error)return reply(res,400,{ok:false,error:'invalid_result'});
  if(body.action==='confirm'&&!['pending','agreed','disputed','room_recorded'].includes(data.state))return reply(res,503,{ok:false,error:'results_unavailable'});
  if(body.action==='history'&&!Array.isArray(data.history)||body.action==='standings'&&!Array.isArray(data.standings))return reply(res,503,{ok:false,error:'results_unavailable'});
  return reply(res,200,{...data,ok:true});
 }catch{return reply(res,503,{ok:false,error:'results_unavailable'});}
}
