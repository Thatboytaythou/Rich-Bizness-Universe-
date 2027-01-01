import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
import {serverConnection} from '../../packages/config/src/server-connection.js';
import {restore} from '../../apps/web/src/pages/games/connect-four.engine.ts';
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',uidRx=new RegExp('^'+uuid+'$','i'),watchRx=new RegExp('^('+uuid+')\\.('+uuid+')$','i');
const send=(res,status,data)=>{res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');res.statusCode=status;res.end(JSON.stringify(data));};
export function spectatorArgs(body,actor){
 if(!body||typeof body!=='object'||Array.isArray(body)||!uidRx.test(actor??''))return null;
 const action=body.action,credential=typeof body.request==='string'?body.request.match(watchRx):null;
 const base={p_action:action,p_actor:actor,p_code:null,p_round:null,p_viewer:null,p_hash:null,p_lease:null};
 if(action==='watch'){
  if(Object.keys(body).some(k=>!['action','request'].includes(k))||!credential||credential[1].toLowerCase()!==actor.toLowerCase())return null;
  return {...base,p_viewer:actor,p_hash:createHash('sha256').update(body.request.toLowerCase()).digest('hex')};
 }
 if(!['allow','renew','revoke','status'].includes(action)||! /^[A-F0-9]{12}$/.test(body.code??'')||!Number.isSafeInteger(body.round)||body.round<1||body.round>2147483647)return null;
 base.p_code=body.code;base.p_round=body.round;
 const required=['allow','renew'].includes(action);
 if(Object.keys(body).some(k=>!(required?['action','code','round','request','lease']:['action','code','round']).includes(k)))return null;
 if(!required)return base;
 if(!credential||!uidRx.test(body.lease??'')||credential[1].toLowerCase()===actor.toLowerCase())return null;
 return {...base,p_viewer:credential[1].toLowerCase(),p_hash:createHash('sha256').update(body.request.toLowerCase()).digest('hex'),p_lease:body.lease.toLowerCase()};
}
export function spectatorReply(action,result){
 if(result?.ok!==true)return null;
 if(action!=='watch')return {ok:true,enabled:result.enabled===true,shared:result.shared===true};
 const position=restore(result.position);if(!position||!Number.isSafeInteger(result.round)||result.round<1||!Number.isSafeInteger(result.version)||result.version<0)return null;
 // Return only reconstructed game geometry/history; reject malformed state and never expose room codes or identities.
 return {ok:true,position,round:result.round,version:result.version};
}
export function makeSpectatorHandler({connection=serverConnection,client=createClient}={}){return async function handler(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{ok:false,error:'method_not_allowed'});}
 const token=typeof req.headers?.authorization==='string'?req.headers.authorization.match(/^Bearer ([A-Za-z0-9_.-]{16,8192})$/)?.[1]:null;
 if(!token)return send(res,401,{ok:false,error:'signin_required'});
 let body;try{body=typeof req.body==='string'&&req.body.length<=1024?JSON.parse(req.body):req.body;if(!body||JSON.stringify(body).length>1024)return send(res,400,{ok:false,error:'invalid_input'});}catch{return send(res,400,{ok:false,error:'invalid_input'});}
 const {url,pub,service}=connection();if(!url||!pub||!service)return send(res,503,{ok:false,error:'watch_unavailable'});
 try{
  const {data,error}=await client(url,pub,{auth:{persistSession:false,autoRefreshToken:false}}).auth.getUser(token);
  if(error||!data?.user||data.user.is_anonymous)return send(res,401,{ok:false,error:'signin_required'});
  const args=spectatorArgs(body,data.user.id);if(!args)return send(res,400,{ok:false,error:'invalid_input'});
  const db=client(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:result,error:rpcError}=await db.rpc('rb_crown_spectator_action',args);if(rpcError)return send(res,503,{ok:false,error:'watch_unavailable'});
  const view=spectatorReply(body.action,result);if(!view)return send(res,403,{ok:false,error:'watch_unavailable'});
  return send(res,200,view);
 }catch{return send(res,503,{ok:false,error:'watch_unavailable'});}
};}
export default makeSpectatorHandler();
