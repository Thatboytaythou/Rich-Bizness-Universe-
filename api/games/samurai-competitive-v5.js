import {createClient} from '@supabase/supabase-js';
import {serverConnection} from '../../packages/config/src/server-connection.js';
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roster=['original','rival','style:flash','style:iron','style:comet','element:earth','element:water','element:air','element:fire','element:light','element:dark','element:necromancer','element:summoner'];
const schools=['earth','water','air','fire','light','dark','necromancer','summoner'];
const moves=['none','quick','heavy','low-strike','low-kick','dash','jump','special','ultimate','awaken','air-launch','air-chase','air-dive','air-recover'];
const num=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export function validCompetitiveBody(b){
 if(!b||typeof b!=='object'||Array.isArray(b))return false;
 if(b.action==='board')return Object.keys(b).length===1;
 if(typeof b.matchId!=='string'||!id.test(b.matchId))return false;
 if(b.action==='join')return Object.keys(b).length===4&&roster.includes(b.fighter)&&schools.includes(b.school);
 return b.action==='input'&&Object.keys(b).length===6&&num(b.seq,1,10000000)&&num(b.axis,-1,1)&&num(b.guard,0,2)&&(moves.includes(b.move)||typeof b.move==='string'&&/^(?:skill-[0-9]|fusion-(?:earth|water|air|fire|light|dark|necromancer|summoner))$/.test(b.move));
}
function reply(res,status,body){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(body));}
export default async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(res,405,{ok:false,error:'method_not_allowed'});}
 const bearer=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!bearer)return reply(res,401,{ok:false,error:'signin_required'});
 let b;try{b=typeof req.body==='string'&&req.body.length<=512?JSON.parse(req.body):req.body;}catch{}
 if(!validCompetitiveBody(b))return reply(res,400,{ok:false,error:'invalid_intent'});
 const{url,pub}=serverConnection();
 if(!url||!pub)return reply(res,503,{ok:false,error:'trial_unavailable'});
 try{
 const client=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+bearer}}});
 const{data:user,error}=await client.auth.getUser(bearer);
 if(error||!user?.user||user.user.is_anonymous)return reply(res,401,{ok:false,error:'signin_required'});
 const{data,error:rpc}=await client.rpc('rb_samurai_competitive_v5',{p_action:b.action,p_match:b.matchId??null,p_seq:b.seq??null,p_axis:b.axis??null,p_guard:b.guard??null,p_move:b.move??null,p_fighter:b.fighter??null,p_school:b.school??null});
 if(rpc||!data||typeof data!=='object')return reply(res,503,{ok:false,error:'trial_unavailable'});
 if(data.error==='signin_required')return reply(res,401,{ok:false,error:'signin_required'});
 if(data.error==='rules_mismatch')return reply(res,409,{ok:false,error:'rules_mismatch'});
 if(data.error==='unavailable'||data.error==='not_joined')return reply(res,403,{ok:false,error:'trial_unavailable'});
 if(data.error)return reply(res,400,{ok:false,error:'invalid_intent'});
 return reply(res,200,{ok:true,...data});
 }catch{return reply(res,503,{ok:false,error:'trial_unavailable'});}
}
