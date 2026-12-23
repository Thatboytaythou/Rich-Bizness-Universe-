import { Room,RoomEvent } from 'livekit-client';
import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import type {Seat} from './samurai-pixel-net';
const TOPIC='rb-samurai-pixel-v11';
export type PixelTransport={seat:Seat;id:string;code:string;send(data:Uint8Array,reliable?:boolean):Promise<void>;close():Promise<void>};
export async function openPixelTransport(action:'create'|'join',code:string,receive:(data:Uint8Array,sender:string)=>void,status:(ready:boolean)=>void):Promise<PixelTransport>{
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw Error('Sign in before opening a private match.');
 const {response,payload}=await fetchJsonWithTimeout('/api/games/samurai-pixel-token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,code})},12000);
 const p=payload;
 if(!response.ok||p.ok!==true||typeof p.id!=='string'||typeof p.code!=='string'||typeof p.url!=='string'||!p.url.startsWith('wss://')||typeof p.token!=='string'||!['host','guest'].includes(String(p.seat))||p.room!=='samurai-pixel-'+p.id)throw Error('Private match unavailable or invite expired.');
 const seat=p.seat as Seat,id=p.id,invite=p.code,peer=seat==='host'?'guest':'host';
 const rt=new Room();
 const sync=()=>status(rt.remoteParticipants.has(peer));
 rt.on(RoomEvent.DataReceived,(data,sender,_kind,topic)=>{if(topic===TOPIC&&sender?.identity===peer)receive(data,peer);})
  .on(RoomEvent.ParticipantConnected,sync).on(RoomEvent.ParticipantDisconnected,sync)
  .on(RoomEvent.Reconnecting,()=>status(false)).on(RoomEvent.Reconnected,sync)
  .on(RoomEvent.Disconnected,()=>status(false));
 try{await rt.connect(p.url,p.token,{autoSubscribe:false});}catch(e){await rt.disconnect();throw e;}
 sync();
 return {seat,id,code:invite,send:(data,reliable=false)=>rt.localParticipant.publishData(new Uint8Array(data),{reliable,topic:TOPIC,destinationIdentities:[peer]}),close:()=>rt.disconnect()};
}
