import { Room,RoomEvent } from 'livekit-client';
import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import type {Seat} from './samurai-pixel-net';
const TOPIC='rb-samurai-pixel-v13';
export type PixelTransport={seat:Seat;id:string;code:string;send(data:Uint8Array,reliable?:boolean):Promise<void>;close():Promise<void>};
export async function openPixelTransport(action:'create'|'join',code:string,receive:(data:Uint8Array,sender:string)=>void,status:(ready:boolean)=>void,signal?:AbortSignal,stage:(message:string)=>void=()=>{}):Promise<PixelTransport>{
 stage('Checking Rich ID…');
 const {data:{session}}=await supabase.auth.getSession();
 if(signal?.aborted)throw Error('Invite cancelled.');
 if(!session)throw Error('Sign in before opening a private match.');
 stage(action==='create'?'Requesting an invite code…':'Checking the invite code…');
 const {response,payload}=await fetchJsonWithTimeout('/api/games/samurai-pixel-token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,code}),signal:signal??null},12000);
 const p=payload;
 if(signal?.aborted)throw Error('Invite cancelled.');
 if(response.status===401)throw Error('Sign in again through Tap In before starting a private match.');
 if(response.status===403)throw Error('That invite is expired, full or unavailable. Request a new code.');
 if(response.status===503)throw Error('The arena service is unavailable. Try again in a moment.');
 if(!response.ok||p.ok!==true||typeof p.id!=='string'||typeof p.code!=='string'||typeof p.url!=='string'||!p.url.startsWith('wss://')||typeof p.token!=='string'||!['host','guest'].includes(String(p.seat))||p.room!=='samurai-pixel-'+p.id)throw Error('Private match unavailable or invite expired.');
 const seat=p.seat as Seat,id=p.id,invite=p.code,peer=seat==='host'?'guest':'host';
 stage('Connecting to the fight server…');
 const rt=new Room();
 const sync=()=>status(rt.remoteParticipants.has(peer));
 rt.on(RoomEvent.DataReceived,(data,sender,_kind,topic)=>{if(topic===TOPIC&&sender?.identity===peer)receive(data,peer);})
  .on(RoomEvent.ParticipantConnected,sync).on(RoomEvent.ParticipantDisconnected,sync)
  .on(RoomEvent.Reconnecting,()=>status(false)).on(RoomEvent.Reconnected,sync)
  .on(RoomEvent.Disconnected,()=>status(false));
 const cancel=()=>{void rt.disconnect().catch(()=>{});};
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  if(signal?.aborted)throw Error('Invite cancelled.');
  await rt.connect(p.url,p.token,{autoSubscribe:false,maxRetries:0,websocketTimeout:8000,peerConnectionTimeout:8000});
  if(signal?.aborted)throw Error('Invite cancelled.');
 }catch(e){void rt.disconnect().catch(()=>{});if(signal?.aborted)throw Error('Invite cancelled.');throw Error('Could not connect to the fight server. Retry, or open the game in Safari or Chrome.');}
 finally{signal?.removeEventListener('abort',cancel);}
 sync();
 return {seat,id,code:invite,send:(data,reliable=false)=>rt.localParticipant.publishData(new Uint8Array(data),{reliable,topic:TOPIC,destinationIdentities:[peer]}),close:()=>rt.disconnect()};
}
