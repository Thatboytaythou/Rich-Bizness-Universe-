import { supabase } from '../../core/supabase/client';
import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import type { Json as DatabaseJson } from '../../core/supabase/database.types';

type Json = Record<string, unknown>;
type StartResult = Readonly<{ ok: boolean; session_key: string; game_id: string; contract: string }>;
type FinishResult = Readonly<{ ok: boolean; session_key: string; score: number; xp: number; xp_event?: string; contract?: string; idempotent?: boolean }>;
type RoomResult = Readonly<{ ok: boolean; room: Record<string, unknown>; reused?: boolean }>;
type SaveResult = Readonly<{ ok: boolean; game_id?: string; game_slug?: string; save_version?: number; checksum?: string; saved_at?: string; exists?: boolean; save?: Json; checkpoint?: Json; contract?: string }>;
type RealtimeChannel = ReturnType<typeof supabase.channel>;

const activeSessions = new Map<string, string>();
const activeRooms = new Map<string, string>();
const roomQueues=new Map<string,Promise<unknown>>();
function serializeRoom<T>(scope:GameIdentity,slug:string,work:()=>Promise<T>):Promise<T>{
 const previous=roomQueues.get(slug)??Promise.resolve();
 const next=previous.catch(()=>undefined).then(()=>{assertGameIdentity(scope);return work();});
 roomQueues.set(slug,next);void next.finally(()=>{if(roomQueues.get(slug)===next)roomQueues.delete(slug);}).catch(()=>undefined);return next;
}
const starting=new Map<string,Promise<StartResult>>();
const finishing=new Map<string,Promise<FinishResult>>();
const realtimeChannels = new Set<RealtimeChannel>();
let disposed = false;

// Each account lifetime owns its own requests and caches. Same-account token
// refresh does not invalidate a game; sign-out or account change does.
type GameIdentity=Readonly<{owner:string;controller:AbortController}>;
let identity:GameIdentity|null=null;
function invalidateIdentity():void{
 identity?.controller.abort();identity=null;
 activeSessions.clear();activeRooms.clear();starting.clear();finishing.clear();roomQueues.clear();
 for(const channel of realtimeChannels)void Promise.resolve(supabase.removeChannel(channel)).catch(()=>undefined);
 realtimeChannels.clear();
}
function syncIdentity():GameIdentity|null{
 const state=getAuthSnapshot();
 const owner=state.ready&&state.user?.id?state.user.id:null;
 if(disposed||identity?.owner!==owner){
   invalidateIdentity();
   if(!disposed&&owner)identity={owner,controller:new AbortController()};
 }
 return identity;
}
const stopIdentity=subscribeAuth(()=>{syncIdentity();});
export function captureGameIdentity(expectedOwner?:string):GameIdentity{
 const scope=syncIdentity();
 if(!scope||(expectedOwner!==undefined&&scope.owner!==expectedOwner))throw Error('Rich ID changed or session unavailable');
 return scope;
}
export function assertGameIdentity(scope:GameIdentity):void{
 if(syncIdentity()!==scope||scope.controller.signal.aborted)throw Error('Stale game identity');
}

function deviceInfo(): Json {
  return {
    mobile: matchMedia('(max-width: 760px)').matches,
    touch: navigator.maxTouchPoints > 0,
    language: navigator.language,
    viewport: { width: innerWidth, height: innerHeight },
    pixel_ratio: devicePixelRatio,
    online: navigator.onLine
  };
}

function nonnegativeInteger(value:unknown,fallback=0):number{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(2147483647,Math.floor(n))):fallback;}
function readLocal(key:string):string|null{try{return localStorage.getItem(key);}catch{return null;}}
function writeLocal(key:string,value:Json):boolean{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}

export function accountGameSaveKey(key:string,owner:string):string{
  if(!owner)throw Error('Rich ID required for account save');
  return key+':owner:'+encodeURIComponent(owner);
}
function canonicalSaveKey(gameSlug:string):string{
  return accountGameSaveKey(`rb:game:${gameSlug}:save:v2`,captureGameIdentity().owner);
}

function parseLocalSave(raw: string | null): Json | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Json : null;
  } catch {
    return null;
  }
}

type GameRpc='rb_game_action'|'rb_game_save_action'|'rb_game_room_action';
async function action<T>(fn: GameRpc, args: {p_action:string;p_game_slug:string;p_payload?:Json},scope=captureGameIdentity(),external?:AbortSignal): Promise<T> {
  assertGameIdentity(scope);
  const {data:auth,error:authError}=await supabase.auth.getSession();
  assertGameIdentity(scope);
  if(authError||auth.session?.user.id!==scope.owner)throw Error('Rich ID changed or session unavailable');
  if(external?.aborted)throw Error('Game request cancelled');
  const controller=new AbortController();
  const abort=()=>controller.abort();
  scope.controller.signal.addEventListener('abort',abort,{once:true});
  external?.addEventListener('abort',abort,{once:true});
  try{
    const { data, error } = await supabase.rpc(fn,{p_action:args.p_action,p_game_slug:args.p_game_slug,p_payload:JSON.parse(JSON.stringify(args.p_payload??{})) as DatabaseJson}).abortSignal(controller.signal);
    assertGameIdentity(scope);
    if(controller.signal.aborted)throw Error('Game request cancelled');
    if(error)throw error;
    return data as unknown as T;
  }finally{
    scope.controller.signal.removeEventListener('abort',abort);
    external?.removeEventListener('abort',abort);
  }
}

export async function startGameSession(gameSlug: string, metadata: Json = {}): Promise<StartResult> {
  const scope=captureGameIdentity();
  if(finishing.has(gameSlug))throw Error('Game completion pending');
  const existing = activeSessions.get(gameSlug);
  if (existing) return { ok: true, session_key: existing, game_id: '', contract: 'client-v2' };
  const pending=starting.get(gameSlug);if(pending)return pending;
  const job=(async()=>{const result = await action<StartResult>('rb_game_action', {
    p_action: 'start_session', p_game_slug: gameSlug,
    p_payload: { platform_type: 'web', device_info: deviceInfo(), metadata: { ...metadata, client_contract: 'rich-bizness-game-runtime-client-v3' } }
  },scope);
  assertGameIdentity(scope);
  if (!result?.ok || !result.session_key) throw new Error('Game session start not confirmed');
  activeSessions.set(gameSlug, result.session_key);
  return result;})();starting.set(gameSlug,job);try{return await job;}finally{if(starting.get(gameSlug)===job)starting.delete(gameSlug);}
}

export async function finishGameSession(gameSlug: string, input: Readonly<{ score?: number; result?: string; mode?: string; durationSeconds?: number; metadata?: Json }> = {}): Promise<FinishResult> {
  const scope=captureGameIdentity();
  const pending=finishing.get(gameSlug);if(pending)return pending;
  const sessionKey = activeSessions.get(gameSlug);
  if (!sessionKey) throw new Error(`No active canonical session for ${gameSlug}`);
  const job=(async()=>{const result = await action<FinishResult>('rb_game_action', {
    p_action: 'finish_session', p_game_slug: gameSlug,
    p_payload: {
      session_key: sessionKey,
      score: nonnegativeInteger(input.score??0),
      result: input.result ?? 'completed', mode: input.mode ?? 'standard',
      duration_seconds: nonnegativeInteger(input.durationSeconds??0),
      platform_type: 'web', metadata: { ...(input.metadata ?? {}), client_contract: 'rich-bizness-game-runtime-client-v3' }
    }
  },scope);
  assertGameIdentity(scope);
  if(!result?.ok||result.session_key!==sessionKey)throw new Error('Game completion not confirmed');
  if(activeSessions.get(gameSlug)===sessionKey)activeSessions.delete(gameSlug);
  return result;})();finishing.set(gameSlug,job);try{return await job;}finally{if(finishing.get(gameSlug)===job)finishing.delete(gameSlug);}
}

export async function saveGameCheckpoint(gameSlug: string, checkpoint: Json, input: Readonly<{ saveVersion?: number; metadata?: Json; mirrorLocal?: boolean }> = {}): Promise<SaveResult> {
  const scope=captureGameIdentity();
  const envelope: Json = {
    contract: 'rb-game-save-v2', save_version: Math.max(2,nonnegativeInteger(input.saveVersion??2,2)),
    game_slug: gameSlug, saved_at: new Date().toISOString(), source: 'canonical-client',
    owner_id:scope.owner, checkpoint, device: deviceInfo(), metadata: input.metadata ?? {}
  };
  const mirrored=input.mirrorLocal!==false&&writeLocal(canonicalSaveKey(gameSlug),envelope);
  try {
    const result=await action<SaveResult>('rb_game_save_action', {
      p_action: 'save', p_game_slug: gameSlug,
      p_payload: { checkpoint, save_version: envelope.save_version, source: 'canonical-client', device: deviceInfo(), metadata: { ...(input.metadata ?? {}), client_contract: 'rich-bizness-game-runtime-client-v3' } }
    },scope);
    if(!result?.ok||result.game_slug!==gameSlug)throw Error('Cloud checkpoint not confirmed');
    return result;
  } catch (error) {
    assertGameIdentity(scope);
    if (!navigator.onLine&&mirrored) return { ok: true, game_slug: gameSlug, save_version: Number(envelope.save_version), saved_at: String(envelope.saved_at), contract: 'rb-game-save-v2' };
    throw error;
  }
}

export async function loadGameCheckpoint(gameSlug: string, input: Readonly<{ legacyKeys?: string[]; preferLocal?: boolean }> = {}): Promise<SaveResult> {
  const scope=captureGameIdentity();
  const validLocal=(value:Json|null):value is Json=>!!value&&value.owner_id===scope.owner&&value.game_slug===gameSlug&&value.contract==='rb-game-save-v2'&&!!value.checkpoint&&typeof value.checkpoint==='object'&&!Array.isArray(value.checkpoint);
  const canonicalLocal=parseLocalSave(readLocal(canonicalSaveKey(gameSlug)));
  let localSave:Json|null=validLocal(canonicalLocal)?canonicalLocal:null;
  // Old unowned keys remain intact and are never assigned to the signed-in user.
  // Only an already owner-marked, game-specific envelope is eligible for recovery.
  if(!localSave){
    for(const key of [`rb:game:${gameSlug}:save:v2`,...(input.legacyKeys??[])]){
      const value=parseLocalSave(readLocal(key));
      if(validLocal(value)){localSave=value;break;}
    }
  }
  if (input.preferLocal && localSave) return { ok: true, game_slug: gameSlug, exists: true, save: localSave, contract: 'rb-game-save-v2' };
  try {
    const cloud = await action<SaveResult>('rb_game_save_action', { p_action: 'load', p_game_slug: gameSlug, p_payload: {} },scope);
    if(!cloud?.ok||cloud.game_slug!==gameSlug||typeof cloud.exists!=='boolean')throw Error('Cloud checkpoint not confirmed');
    if(cloud.exists){
      const envelope=cloud.save;
      if(!envelope||envelope.contract!=='rb-game-save-v2'||envelope.game_slug!==gameSlug||!envelope.checkpoint||typeof envelope.checkpoint!=='object'||Array.isArray(envelope.checkpoint)||(envelope.owner_id!==undefined&&envelope.owner_id!==scope.owner))throw Error('Invalid cloud checkpoint envelope');
      return cloud;
    }
  } catch (error) {
    assertGameIdentity(scope);
    if (!localSave || navigator.onLine) throw error;
  }
  return localSave
    ? { ok: true, game_slug: gameSlug, exists: true, save: localSave, contract: 'rb-game-save-v2' }
    : { ok: true, game_slug: gameSlug, exists: false, checkpoint: {}, contract: 'rb-game-save-v2' };
}

// Best-score records are local display state, not authoritative rewards.
export function createGameBestRecord(gameSlug:'money-road-runner'|'dj-radio-run',legacyKey:string){
 const auth=getAuthSnapshot();
 const scope=auth.ready&&auth.user?captureGameIdentity(auth.user.id):null;
 const owner=scope?.owner??null;
 const key=owner?accountGameSaveKey(legacyKey,owner):legacyKey+':guest';
 const current=()=>{
   if(scope){try{assertGameIdentity(scope);return true;}catch{return false;}}
   return !getAuthSnapshot().user;
 };
 const scoreValue=(value:unknown):number|null=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=2147483647?value:null;
 const localValue=(k:string)=>{const raw=readLocal(k);return raw!==null&&/^\d+$/.test(raw)?scoreValue(Number(raw))??0:0;};
 let best=Math.max(localValue(key),owner?0:localValue(legacyKey)),ready=!scope,cloudConfirmed=false;
 async function restore():Promise<boolean>{
   if(!scope)return current();
   try{
     const result=await loadGameCheckpoint(gameSlug);
     assertGameIdentity(scope);
     if(result.exists){
       const checkpoint=result.save?.checkpoint;
       if(!checkpoint||typeof checkpoint!=='object'||Array.isArray(checkpoint))throw Error('Invalid score checkpoint');
       const raw=checkpoint as Json;
       const historical=raw.best===undefined?raw.score:raw.best;
       const recovered=scoreValue(historical);
       if(recovered===null)throw Error('Invalid historical score');
       best=Math.max(best,recovered);
     }
     cloudConfirmed=true;return true;
   }catch{return false;}
   finally{ready=true;}
 }
 function record(value:number):number{
   if(!current()||!ready)return best;
   const valid=scoreValue(value);if(valid===null)return best;
   best=Math.max(best,valid);
   try{localStorage.setItem(key,String(best));}catch{}
   return best;
 }
 return {restore,record,best:()=>current()?best:0,ready:()=>ready&&current(),cloudOwner:()=>ready&&cloudConfirmed&&current()?owner:undefined};
}

export async function getGameSaveHistory(gameSlug: string): Promise<SaveResult> {
  return action<SaveResult>('rb_game_save_action', { p_action: 'history', p_game_slug: gameSlug, p_payload: {} });
}

// One room operation owner for both typed runtime callers and the legacy gateway.
export async function runGameRoomAction(gameSlug:string,operation:'create'|'join'|'leave'|'score'|'snapshot',payload:Json={},signal?:AbortSignal):Promise<RoomResult|null>{
 const scope=captureGameIdentity();
 return serializeRoom(scope,gameSlug,async()=>{
   if(signal?.aborted)throw Error('Game request cancelled');
   const cached=activeRooms.get(gameSlug);
   if(operation==='leave'&&!cached)return null;
   if(operation==='leave'&&payload.room_id!==undefined&&payload.room_id!==cached)throw Error('Stale game room');
   const usesActiveRoom=operation==='score'||operation==='snapshot';
   if(usesActiveRoom&&(!cached||cached!==payload.room_id))throw Error('Stale game room');
   const result=await action<RoomResult>('rb_game_room_action',{p_action:operation,p_game_slug:gameSlug,p_payload:operation==='leave'?{...payload,room_id:cached}:payload},scope,signal);
   assertGameIdentity(scope);
   if(!result?.ok||typeof result.room?.id!=='string'||typeof result.room.room_code!=='string'||result.room.game_key!==gameSlug)throw Error('Canonical game room unavailable');
   if(usesActiveRoom){
     if(result.room.id!==cached)throw Error('Room response does not match the active room');
     return result;
   }
   if(operation==='leave'){
     if(result.room.id!==cached)throw Error('Room leave not confirmed');
     activeRooms.delete(gameSlug);
   }else activeRooms.set(gameSlug,result.room.id);
   return result;
 });
}
export async function createGameRoom(gameSlug: string, input: Readonly<{ roomCode?: string; maxPlayers?: number; roomType?: string; boardState?: unknown; gameState?: Json; metadata?: Json }> = {}): Promise<RoomResult> {
 const result=await runGameRoomAction(gameSlug,'create',{room_code:input.roomCode,max_players:input.maxPlayers??8,room_type:input.roomType??'realtime',board_state:input.boardState,game_state:input.gameState??{},metadata:{...(input.metadata??{}),device:deviceInfo(),client_contract:'rich-bizness-game-runtime-client-v3'}});
 if(!result)throw Error('Canonical game room unavailable');return result;
}
export async function joinGameRoom(gameSlug: string, roomCode: string, input: Readonly<{ role?: string; metadata?: Json }> = {}): Promise<RoomResult> {
 const result=await runGameRoomAction(gameSlug,'join',{room_code:roomCode.trim().toUpperCase(),role:input.role??'player',metadata:{...(input.metadata??{}),device:deviceInfo(),client_contract:'rich-bizness-game-runtime-client-v3'}});
 if(!result)throw Error('Canonical game room unavailable');return result;
}
export async function leaveGameRoom(gameSlug: string): Promise<RoomResult | null> {
 return runGameRoomAction(gameSlug,'leave',{client_contract:'rich-bizness-game-runtime-client-v3'});
}

export function trackGameRealtimeChannel(channel: RealtimeChannel): RealtimeChannel { if(disposed){void supabase.removeChannel(channel);throw new Error('Game runtime disposed');}realtimeChannels.add(channel); return channel; }
export async function releaseGameRealtimeChannel(channel: RealtimeChannel): Promise<void> { realtimeChannels.delete(channel); await supabase.removeChannel(channel); }
export function getActiveGameSession(gameSlug: string): string | null { return syncIdentity()?activeSessions.get(gameSlug)??null:null; }
export function getActiveGameRoom(gameSlug: string): string | null { return syncIdentity()?activeRooms.get(gameSlug)??null:null; }

export async function disposeGameRuntime(): Promise<void> {
  if (disposed) return;
  disposed = true;
  stopIdentity();invalidateIdentity();
}

export const RichBiznessGameRuntime = Object.freeze({
  start: startGameSession, finish: finishGameSession, active: getActiveGameSession,
  saves: Object.freeze({ save: saveGameCheckpoint, load: loadGameCheckpoint, history: getGameSaveHistory, key: canonicalSaveKey }),
  rooms: Object.freeze({ create: createGameRoom, join: joinGameRoom, leave: leaveGameRoom, active: getActiveGameRoom }),
  realtime: Object.freeze({ track: trackGameRealtimeChannel, release: releaseGameRealtimeChannel }),
  dispose: disposeGameRuntime
});

Object.defineProperty(window, 'RichBiznessGameRuntime', { value: RichBiznessGameRuntime, configurable: false, enumerable: false, writable: false });
window.addEventListener('pagehide', () => { void disposeGameRuntime(); }, { once: true });
window.addEventListener('beforeunload', () => { void disposeGameRuntime(); }, { once: true });
