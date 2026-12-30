import {createClient} from '@supabase/supabase-js';
import {serverConnection} from '../../packages/config/src/server-connection.js';
import {replayRank,shipIds,RANK_VERSION} from '../../apps/web/src/pages/gaming/portal-starfall-ranked.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const result=(res,status,data)=>{res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(data));};
export function validBody(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return false;
 const n=Object.keys(b).length;
 if(b.action==='career')return n===1;
 if(b.action==='start')return n===2&&shipIds.includes(b.ship);
 return b.action==='finish'&&n===3&&typeof b.id==='string'&&uuid.test(b.id)&&Array.isArray(b.inputs)&&b.inputs.length<=7201;
}
export default async function handler(req,res){
 if(req.method!=='POST')return result(res,405,{ok:false,error:'method_not_allowed'});
 const bearer=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!bearer)return result(res,401,{ok:false,error:'signin_required'});
 let b;try{b=typeof req.body==='string'&&req.body.length<=300000?JSON.parse(req.body):req.body;}catch{}
 if(!validBody(b)||JSON.stringify(b).length>300000)return result(res,400,{ok:false,error:'invalid_input'});
 const {url,pub,service}=serverConnection();if(!url||!pub||!service)return result(res,503,{ok:false,error:'rank_unavailable'});
 try{
  const auth=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await auth.auth.getUser(bearer);
  if(error||!data?.user||data.user.is_anonymous)return result(res,401,{ok:false,error:'signin_required'});
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const call=async(op,args={})=>{const r=await db.rpc('rb_starfall_ranked_v1',{p_op:op,p_user:data.user.id,...args});if(r.error||!r.data)throw Error('rank_unavailable');return r.data;};
  let r;
  if(b.action==='career')r=await call('career');
  else if(b.action==='start')r=await call('start',{p_ship:b.ship});
  else{
   const session=await call('session',{p_id:b.id});
   if(!session.ok)return result(res,409,session);
   if(session.finished)return result(res,200,session);
   if(session.version!==RANK_VERSION)return result(res,409,{ok:false,error:'rules_changed'});
   let verified;try{verified=replayRank(session.seed,session.ship,b.inputs);}catch{return result(res,400,{ok:false,error:'invalid_replay'});}
   r=await call('finish',{p_id:b.id,p_result:verified});
  }
  return result(res,r.ok?200:409,r);
 }catch{return result(res,503,{ok:false,error:'rank_unavailable'});}
}
