import { createClient } from '@supabase/supabase-js';
import { AccessToken } from 'livekit-server-sdk';
import {serverConnection} from '../../packages/config/src/server-connection.js';

const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codePattern=/^[A-F0-9]{12}$/;
const actions=new Set(['create','join','seat']);
function reply(res,status,body){
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(body));
}
export function pixelGrant(seat,now=Date.now()){
 if(!seat||!idPattern.test(seat.id)||!codePattern.test(seat.code)||!['host','guest'].includes(seat.seat))return null;
 const seconds=Math.floor((Date.parse(seat.expires_at)-now)/1000);
 if(!Number.isFinite(seconds)||seconds<=0)return null;
 const room='samurai-pixel-'+seat.id;
 return {id:seat.id,code:seat.code,seat:seat.seat,room,ttl:Math.min(120,seconds),
  grant:{room,roomJoin:true,canPublish:false,canSubscribe:false,canPublishData:true,canUpdateOwnMetadata:false,roomAdmin:false}};
}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{ok:false,error:'method_not_allowed'});}
 const bearer=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!bearer)return reply(res,401,{ok:false,error:'signin_required'});
 let body;
 try{body=typeof req.body==='string'&&req.body.length<400?JSON.parse(req.body):req.body;}catch{}
 const action=body?.action,code=body?.code;
 if(!actions.has(action)||(action!=='create'&&!codePattern.test(typeof code==='string'?code:'')))return reply(res,400,{ok:false,error:'invalid_invite'});
 const {url,pub}=serverConnection();
 const liveUrl=(process.env.LIVEKIT_URL||process.env.NEXT_PUBLIC_LIVEKIT_URL||process.env.VITE_LIVEKIT_URL)?.trim(),key=process.env.LIVEKIT_API_KEY?.trim(),secret=process.env.LIVEKIT_API_SECRET?.trim();
 let valid=false;try{const origin=new URL(liveUrl);valid=origin.protocol==='wss:'&&!origin.username&&!origin.password;}catch{}
 if(!url||!pub||!valid||!key||!secret)return reply(res,503,{ok:false,error:'arena_unavailable'});
 try{
  const client=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+bearer}}});
  const {data:user,error}=await client.auth.getUser(bearer);
  if(error||!user?.user||user.user.is_anonymous)return reply(res,401,{ok:false,error:'signin_required'});
  const {data:seat,error:seatError}=await client.rpc('rb_samurai_pixel_seat',{p_action:action,p_code:action==='create'?null:code});
  if(seatError)return reply(res,503,{ok:false,error:'arena_unavailable'});
  const access=pixelGrant(seat);
  if(!access)return reply(res,403,{ok:false,error:'invite_unavailable'});
  const token=new AccessToken(key,secret,{identity:access.seat,ttl:access.ttl});
  token.addGrant(access.grant);
  return reply(res,200,{ok:true,url:liveUrl,token:await token.toJwt(),room:access.room,seat:access.seat,id:access.id,code:access.code});
 }catch{return reply(res,503,{ok:false,error:'arena_unavailable'});}
}
