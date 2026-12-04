import {serverConnection} from '../../packages/config/src/server-connection.js';
import {timingSafeEqual} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {RoomServiceClient} from 'livekit-server-sdk';
import {processClassroomRevocations} from '../../apps/api/_shared/classroom-revocations.js';
function respond(res,status,body){
 res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(body));
}
// No browser token or caller-supplied room identifiers are accepted.
// An operator must explicitly configure a separate worker credential.
export function workerAuthorized(header,secret){
 if(typeof secret!=='string'||secret.length<32||typeof header!=='string')return false;
 const expected=Buffer.from('Bearer '+secret),actual=Buffer.from(header);
 return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(res,405,{ok:false});}
 if(!workerAuthorized(req.headers.authorization,process.env.RB_CLASSROOM_WORKER_SECRET))return respond(res,403,{ok:false});
 const {url:SUPABASE_URL,service:SUPABASE_SERVICE_ROLE_KEY}=serverConnection();
 const {LIVEKIT_URL,LIVEKIT_API_KEY,LIVEKIT_API_SECRET}=process.env;
 if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY||!LIVEKIT_URL||!LIVEKIT_API_KEY||!LIVEKIT_API_SECRET)return respond(res,503,{ok:false});
 try{
  const host=LIVEKIT_URL.replace(/^wss:/,'https:').replace(/^ws:/,'http:');
  if(!host.startsWith('https://'))return respond(res,503,{ok:false});
  const db=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const rooms=new RoomServiceClient(host,LIVEKIT_API_KEY,LIVEKIT_API_SECRET);
  const result=await processClassroomRevocations(db,rooms);
  return respond(res,result.failed?503:200,{ok:result.failed===0,...result});
 }catch{return respond(res,503,{ok:false});}
}
