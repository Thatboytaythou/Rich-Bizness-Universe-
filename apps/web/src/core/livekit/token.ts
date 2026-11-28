import {fetchJsonWithTimeout} from '../lifecycle/browser-capabilities';
import { supabase } from '../supabase/client';
export type LiveKitConnection=Readonly<{url:string;token:string;room:string;role:string;expiresIn:number}>;
type ResourceGrant={streamId:string;role:'host'|'viewer'}|{callId:string};
export async function getLiveKitConnection(room:string,resource?:ResourceGrant):Promise<LiveKitConnection>{
 const normalizedRoom=room.trim();
 if(!/^[A-Za-z0-9_-]{3,128}$/.test(normalizedRoom)||!resource)throw Error('A verified resource ID is required for LiveKit access.');
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session)throw Error('Sign in is required to join this room.');
 const body='callId' in resource?{kind:'dm_call',callId:resource.callId}:{roomName:normalizedRoom,streamId:resource.streamId,role:resource.role};
 const {response,payload}=await fetchJsonWithTimeout('/api/live/token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(body)},12000);
 if(!response.ok||payload.ok!==true||payload.roomName!==normalizedRoom||typeof payload.url!=='string'||!payload.url.startsWith('wss://')||typeof payload.token!=='string'||typeof payload.role!=='string')throw Error('Unable to authorize LiveKit room.');
 const ttl=typeof payload.expiresIn==='number'?payload.expiresIn:payload.expiresIn==='10m'?600:0;
 if(!ttl)throw Error('Invalid token lifetime.');
 return Object.freeze({url:payload.url,token:payload.token,room:payload.roomName,role:payload.role,expiresIn:ttl});
}
