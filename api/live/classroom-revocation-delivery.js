import {createClient} from '@supabase/supabase-js';
import {RoomServiceClient} from 'livekit-server-sdk';
import {processClassroomRevocations} from '../../apps/api/_shared/classroom-revocations.js';
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
function respond(res,status,body){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(body));}
// Only a server-verified identity may deliver already persisted revocations.
// No caller-provided room names, user IDs, worker credentials or consent changes.
export async function deliverParticipantRevocations(auth,admin,rooms,token,requestId){
 if(!uuid(requestId)||!token)return {status:400,body:{ok:false}};
 const {data,error}=await auth.auth.getUser(token);
 const user=data?.user;
 if(error||!user||user.is_anonymous||!uuid(user.id))return {status:401,body:{ok:false}};
 const result=await processClassroomRevocations(admin,rooms,{requestId,userId:user.id});
 return {status:result.failed?503:200,body:{ok:result.failed===0}};
}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(res,405,{ok:false});}
 const header=req.headers.authorization;
 if(typeof header!=='string'||!header.startsWith('Bearer '))return respond(res,401,{ok:false});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!body||!uuid(body.requestId)||Object.keys(body).some(k=>k!=='requestId'))return respond(res,400,{ok:false});
  const url=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
  const {SUPABASE_SERVICE_ROLE_KEY,LIVEKIT_URL,LIVEKIT_API_KEY,LIVEKIT_API_SECRET}=process.env;
  if(!url||!key||!SUPABASE_SERVICE_ROLE_KEY||!LIVEKIT_URL||!LIVEKIT_API_KEY||!LIVEKIT_API_SECRET)return respond(res,503,{ok:false});
  const host=LIVEKIT_URL.replace(/^wss:/,'https:');
  if(!host.startsWith('https://'))return respond(res,503,{ok:false});
  const options={auth:{persistSession:false,autoRefreshToken:false}};
  const result=await deliverParticipantRevocations(createClient(url,key,options),createClient(url,SUPABASE_SERVICE_ROLE_KEY,options),new RoomServiceClient(host,LIVEKIT_API_KEY,LIVEKIT_API_SECRET),header.slice(7).trim(),body.requestId);
  return respond(res,result.status,result.body);
 }catch{return respond(res,503,{ok:false});}
}
