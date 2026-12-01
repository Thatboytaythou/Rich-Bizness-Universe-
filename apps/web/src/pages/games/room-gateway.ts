import {runGameRoomAction} from './game-runtime-client';
type Room=Record<string,any>;
export async function enterGameRoom(slug:string,action:'create'|'join',payload:Record<string,unknown>,signal?:AbortSignal):Promise<Room>{
 const result=await runGameRoomAction(slug,action,payload,signal);
 if(!result)throw Error('Canonical game room unavailable');
 return result.room;
}
export async function exitGameRoom(slug:string,id:string){await runGameRoomAction(slug,'leave',{room_id:id});}
