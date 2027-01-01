import {randomBytes,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import type {SupabaseClient} from '@supabase/supabase-js';
import {advanceTournament,createTournamentRoom,checkInTournament,allCheckedIn,newTournament,registerTournament,resolveTournament,tournamentCalendar,tournamentView,type TournamentSlot,type TournamentState,type TournamentRoom,type StageKey} from './party-royale-tournament.ts';
const TABLE='party_royale_tournaments',ROOMS='party_royale_rooms';
type Request={action:string,event?:string,name?:string,stage?:StageKey};
type EventRow={event_key:string,starts_at:string,format:string,version:number,state:TournamentState};
async function readRooms(db:SupabaseClient,key:string):Promise<TournamentRoom[]>{
 const {data,error}=await db.from(ROOMS).select('code,tournament_stage,state,expires_at').eq('tournament_key',key);
 if(error)throw Error('tournament_unavailable');
 return (data??[]).map(r=>({stage:r.tournament_stage,code:r.code,state:r.state,expiresAt:Date.parse(r.expires_at)}));
}
async function readEvent(db:SupabaseClient,key:string):Promise<EventRow|null>{
 const {data,error}=await db.from(TABLE).select('event_key,starts_at,format,version,state').eq('event_key',key).maybeSingle();
 if(error)throw Error('tournament_unavailable');return data as EventRow|null;
}
async function reconcile(db:SupabaseClient,slot:TournamentSlot,id:string,now:number,request?:Request){
 if(request?.action==='tournament_register'){
  if(now>=slot.startsAt)throw Error('registration_closed');
  const created=await db.from(TABLE).upsert({event_key:slot.key,starts_at:new Date(slot.startsAt).toISOString(),format:slot.format,state:newTournament()},{onConflict:'event_key',ignoreDuplicates:true});
  if(created.error)throw Error('tournament_unavailable');
 }
 for(let attempt=0;attempt<5;attempt++){
  const row=await readEvent(db,slot.key);
  if(!row){if(request)throw Error('tournament_unavailable');return {s:newTournament(),rooms:[] as TournamentRoom[]}}
  if(row.format!==slot.format||Date.parse(row.starts_at)!==slot.startsAt)throw Error('tournament_configuration_mismatch');
  const rooms=row.state.status==='running'||now>=slot.startsAt?await readRooms(db,slot.key):[];
  let s=advanceTournament(row.state,slot,rooms,now);
  if(request?.action==='tournament_register'||request?.action==='tournament_withdraw')s=registerTournament(s,slot,id,request.name??'Player',now,request.action==='tournament_withdraw');
  if(request?.action==='tournament_enter'&&!rooms.some(r=>r.stage===request.stage))s=checkInTournament(s,request.stage!,id,now);
  if(isDeepStrictEqual(s,row.state))return {s,rooms};
  const result=await db.from(TABLE).update({state:s,version:row.version+1}).eq('event_key',slot.key).eq('version',row.version).select('version').maybeSingle();
  if(result.error)throw Error('tournament_unavailable');if(result.data)return {s,rooms};
 }
 throw Error('tournament_updated');
}
export async function tournamentRequest(db:SupabaseClient,id:string,request:Request,now:number){
 if(request.action==='tournament_list'){
  const events=tournamentCalendar(now),future=events.filter(e=>e.startsAt>now).slice(0,6),past=events.filter(e=>e.startsAt<=now);
  const views=await Promise.all([...past,...future].map(async slot=>{const {s,rooms}=await reconcile(db,slot,id,now);return slot.startsAt<=now&&!s.members.some(m=>m.id===id)?null:tournamentView(slot,s,rooms,id,now)}));
  return {ok:true,events:views.filter(Boolean),serverTime:now};
 }
 const slot=resolveTournament(request.event??'',now);if(!slot)throw Error('tournament_unavailable');
 const {s,rooms}=await reconcile(db,slot,id,now,request);
 if(request.action==='tournament_enter'){
  const stage=s.stages.find(st=>st.key===request.stage);
  if(s.status!=='running'||!stage||stage.status!=='ready'||!stage.entrants.some(m=>m.id===id))throw Error('not_qualified');
  let room=rooms.find(r=>r.stage===stage.key);
  if(!room&&!allCheckedIn(stage))return {ok:true,waiting:true,event:tournamentView(slot,s,rooms,id,now)};
  if(!room){
   const state=createTournamentRoom(slot,stage,now,randomBytes(4).readUInt32LE(),randomUUID());
   const code=randomBytes(6).toString('hex').toUpperCase();
   const result=await db.from(ROOMS).upsert({code,owner_id:state.members[0]!.id,tournament_key:slot.key,tournament_stage:stage.key,state,expires_at:new Date(now+4*3600000).toISOString()},{onConflict:'tournament_key,tournament_stage',ignoreDuplicates:true});
   if(result.error)throw Error('tournament_room_unavailable');
   room=(await readRooms(db,slot.key)).find(r=>r.stage===stage.key);
  }
  if(!room||room.expiresAt<=now||!room.state.members.some(m=>m.id===id))throw Error('tournament_room_unavailable');
  return {ok:true,code:room.code,event:tournamentView(slot,s,[...rooms.filter(r=>r.stage!==room!.stage),room],id,now)};
 }
 return {ok:true,event:tournamentView(slot,s,rooms,id,now)};
}
