import {createClient} from '@supabase/supabase-js';
import {gzipSync,gunzipSync} from 'node:zlib';
import {serverConnection} from '../../packages/config/src/server-connection.js';
import {canonicalCloudReplay,REPLAY_RAW_MAX,REPLAY_B64_MAX} from '../../packages/config/src/samurai-replay-wire.js';
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,token=/^[a-f0-9]{64}$/;
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const payload=v=>typeof v==='string'&&v.length>=4&&v.length<=REPLAY_B64_MAX&&v.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v);
function reply(res,status,body){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');res.setHeader('X-Robots-Tag','noindex, nofollow');res.statusCode=status;res.end(JSON.stringify(body));
}
export function validReplayBody(body){
 if(!obj(body))return false;
 const count=Object.keys(body).length;
 if(body.action==='list')return count===1;
 if(body.action==='shared')return count===2&&typeof body.token==='string'&&token.test(body.token);
 if(['get','delete','share','revoke'].includes(body.action))return count===2&&typeof body.id==='string'&&id.test(body.id);
 return body.action==='save'&&count===2&&payload(body.payload);
}
export function normalizeReplay(value){
 if(!payload(value))throw Error('Replay payload invalid');
 const raw=gunzipSync(Buffer.from(value,'base64'),{maxOutputLength:REPLAY_RAW_MAX});
 const canonical=canonicalCloudReplay(JSON.parse(raw.toString('utf8')));
 const json=JSON.stringify(canonical);if(Buffer.byteLength(json)>REPLAY_RAW_MAX)throw Error('Replay too large');
 const compressed=gzipSync(json,{level:6}).toString('base64');
 if(compressed.length>REPLAY_B64_MAX)throw Error('Replay too large');
 return {payload:compressed,canonical,duration:Math.round(canonical.frames.at(-1).at-canonical.frames[0].at)};
}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{ok:false,error:'method_not_allowed'});}
 let body;try{body=typeof req.body==='string'&&req.body.length<=REPLAY_B64_MAX+100?JSON.parse(req.body):req.body;}catch{}
 if(!validReplayBody(body))return reply(res,400,{ok:false,error:'invalid_replay'});
 const bearer=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(body.action!=='shared'&&!bearer)return reply(res,401,{ok:false,error:'signin_required'});
 const {url,pub}=serverConnection();if(!url||!pub)return reply(res,503,{ok:false,error:'replays_unavailable'});
 try{
  const client=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},...(body.action!=='shared'?{global:{headers:{Authorization:'Bearer '+bearer}}}:{})});
  let rpc;
  if(body.action==='shared')rpc=await client.rpc('rb_samurai_shared_replay',{p_token:body.token});
  else{
   const {data:user,error}=await client.auth.getUser(bearer);
   if(error||!user?.user||user.user.is_anonymous)return reply(res,401,{ok:false,error:'signin_required'});
   let normalized=null;
   if(body.action==='save'){try{normalized=normalizeReplay(body.payload);}catch{return reply(res,400,{ok:false,error:'invalid_replay'});}}
   rpc=await client.rpc('rb_samurai_cloud_replays',{p_action:body.action,p_id:body.id??normalized?.canonical.id??null,p_payload:normalized?.payload??null,p_duration:normalized?.duration??null,p_partial:normalized?.canonical.partial??null});
  }
  const data=rpc.data;
  if(rpc.error||!obj(data))return reply(res,503,{ok:false,error:'replays_unavailable'});
  if(data.error==='signin_required')return reply(res,401,{ok:false,error:data.error});
  if(data.error==='unavailable')return reply(res,404,{ok:false,error:'replay_unavailable'});
  if(data.error==='quota'||data.error==='conflict')return reply(res,409,{ok:false,error:data.error});
  if(data.error)return reply(res,400,{ok:false,error:'invalid_replay'});
  if(body.action==='get'||body.action==='shared'){
   try{return reply(res,200,{ok:true,payload:normalizeReplay(data.payload).payload});}catch{return reply(res,404,{ok:false,error:'replay_unavailable'});}
  }
  if(body.action==='list'&&!Array.isArray(data.items))return reply(res,503,{ok:false,error:'replays_unavailable'});
  if(body.action==='share'&&!(typeof data.token==='string'&&token.test(data.token)))return reply(res,503,{ok:false,error:'replays_unavailable'});
  return reply(res,200,{...data,ok:true});
 }catch{return reply(res,503,{ok:false,error:'replays_unavailable'});}
}
