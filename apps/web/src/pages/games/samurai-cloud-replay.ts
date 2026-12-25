import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import {canonicalCloudReplay,REPLAY_RAW_MAX,REPLAY_B64_MAX} from '../../../../../packages/config/src/samurai-replay-wire.js';
import type {ReplayRecord} from './samurai-match-replay';

export type CloudReplayEntry={id:string;created_at:string;duration_ms:number;partial:boolean;shared:boolean};
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const replayToken=/^[a-f0-9]{64}$/;
const payloadPattern=/^[A-Za-z0-9+/]+={0,2}$/;
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function item(v:unknown):v is CloudReplayEntry{
 return obj(v)&&typeof v.id==='string'&&id.test(v.id)&&typeof v.created_at==='string'&&Number.isFinite(Date.parse(v.created_at))&&typeof v.duration_ms==='number'&&Number.isInteger(v.duration_ms)&&v.duration_ms>=1&&v.duration_ms<=240000&&typeof v.partial==='boolean'&&typeof v.shared==='boolean';
}
async function readBound(stream:ReadableStream<Uint8Array>,max:number):Promise<Uint8Array>{
 const reader=stream.getReader(),parts:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(value){size+=value.byteLength;if(size>max)throw Error('Replay is too large to safely open.');parts.push(value);}}}
 catch(e){void reader.cancel();throw e;}finally{reader.releaseLock();}
 const output=new Uint8Array(size);let offset=0;for(const part of parts){output.set(part,offset);offset+=part.byteLength;}return output;
}
export async function encodeCloudReplay(record:ReplayRecord){
 if(typeof CompressionStream==='undefined')throw Error('Cloud replays need a browser with gzip support.');
 const bytes=new TextEncoder().encode(JSON.stringify(canonicalCloudReplay(record)));
 if(bytes.byteLength>REPLAY_RAW_MAX)throw Error('This replay is too large for the cloud archive.');
 const buffer=await readBound(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),Math.floor(REPLAY_B64_MAX*.75));
 let binary='';for(let i=0;i<buffer.length;i+=8192)binary+=String.fromCharCode(...buffer.subarray(i,i+8192));
 const result=btoa(binary);if(result.length>REPLAY_B64_MAX)throw Error('This replay is too large for the cloud archive.');return result;
}
export async function decodeCloudReplay(payload:unknown):Promise<ReplayRecord>{
 if(typeof DecompressionStream==='undefined')throw Error('Cloud replays need a browser with gzip support.');
 if(typeof payload!=='string'||payload.length>REPLAY_B64_MAX||payload.length<4||payload.length%4!==0||!payloadPattern.test(payload))throw Error('Invalid replay data.');
 const bytes=Uint8Array.from(atob(payload),s=>s.charCodeAt(0));
 const raw=await readBound(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),REPLAY_RAW_MAX);
 return canonicalCloudReplay(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))) as ReplayRecord;
}
async function request(owner:string|null,body:Record<string,unknown>,signal?:AbortSignal){
 let auth:string|undefined;
 if(owner!==null){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session||session.user.id!==owner||session.user.is_anonymous||owner==='guest')throw Error('Tap In to save or share cloud replays.');
  auth='Bearer '+session.access_token;
 }
 const headers:Record<string,string>={'Content-Type':'application/json'};if(auth)headers.Authorization=auth;
 const {response,payload}=await fetchJsonWithTimeout('/api/games/samurai-cloud-replays',{method:'POST',headers,body:JSON.stringify(body),signal:signal??null},20000);
 if(response.status===401)throw Error('Tap In again to view your cloud replays.');
 if(response.status===404)throw Error('This replay is unavailable or its link was revoked.');
 if(response.status===409&&obj(payload)&&payload.error==='quota')throw Error('Cloud archive full. Delete one of your four cloud replays to save another.');
 if(response.status===409)throw Error('A different replay with this ID is already saved.');
 if(!response.ok||!obj(payload)||payload.ok!==true)throw Error('Cloud archive unavailable. Your local replays are safe.');
 return payload;
}
export async function listCloudReplays(owner:string,signal?:AbortSignal):Promise<CloudReplayEntry[]>{
 const r=await request(owner,{action:'list'},signal);
 if(!Array.isArray(r.items)||r.items.length>4||!r.items.every(item))throw Error('Invalid cloud archive response.');
 return r.items;
}
export async function saveCloudReplay(owner:string,record:ReplayRecord,signal?:AbortSignal){
 const encoded=await encodeCloudReplay(record);if(signal?.aborted)throw Error('Replay request cancelled.');
 const r=await request(owner,{action:'save',payload:encoded},signal);if(r.saved!==true)throw Error('Cloud save failed.');
}
export async function openCloudReplay(owner:string,id:string,signal?:AbortSignal){return decodeCloudReplay((await request(owner,{action:'get',id},signal)).payload);}
export async function openSharedReplay(token:string,signal?:AbortSignal){if(!replayToken.test(token))throw Error('Invalid replay link.');return decodeCloudReplay((await request(null,{action:'shared',token},signal)).payload);}
export async function deleteCloudReplay(owner:string,id:string,signal?:AbortSignal){const r=await request(owner,{action:'delete',id},signal);if(r.deleted!==true)throw Error('Delete failed.');}
export async function revokeCloudReplay(owner:string,id:string,signal?:AbortSignal){const r=await request(owner,{action:'revoke',id},signal);if(r.revoked!==true)throw Error('Link revocation failed.');}
export async function shareCloudReplay(owner:string,id:string,signal?:AbortSignal){
 const r=await request(owner,{action:'share',id},signal);if(typeof r.token!=='string'||!replayToken.test(r.token))throw Error('Invalid share response.');return r.token;
}
export function cloudReplayUrl(token:string,loc:Pick<Location,'origin'|'pathname'>=location){
 if(!replayToken.test(token))throw Error('Invalid replay link.');
 const path=loc.pathname==='/rich-samurais-son-ninja.html'?loc.pathname:'/rich-samurais-son-ninja';
 // Never promote a staging replay to production, or include a token in an HTTP query.
 const u=new URL(path,loc.origin);u.hash='replay='+token;return u.href;
}
