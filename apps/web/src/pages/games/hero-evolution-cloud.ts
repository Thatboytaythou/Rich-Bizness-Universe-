import {readProgress,starterProgress,upgradeLevelCurve,species,type Progress} from './hero-evolution-engine.ts';
import {readExpedition,type ExpeditionSave} from './hero-expedition-engine.ts';

export const EVOLUTION_CLOUD_KEY='rb-hero-evolution-cloud-v1';
export const EVOLUTION_BACKUP_KEY='rb-hero-evolution-device-backup-v1';
export type EvolutionCheckpoint={progress:Progress;expedition:ExpeditionSave};
export type EvolutionCloudReply={owner:string;state:EvolutionCheckpoint|null;revision:number;accepted:boolean;reason:string;blocked_species:string[]};
export type EvolutionCloudStatus={phase:'guest'|'pending'|'syncing'|'saved'|'conflict'|'unavailable';reason:string;revision:number;canRestore:boolean;hasBackup:boolean};
type Meta={revision:number;base:EvolutionCheckpoint;blocked:string[]};
type Config={account:string;owner:()=>string;storage:Pick<Storage,'getItem'|'setItem'>;current:()=>EvolutionCheckpoint;canApply:()=>boolean;canSave?:()=>boolean;apply:(checkpoint:EvolutionCheckpoint)=>boolean;send:(owner:string,revision:number|null,state:EvolutionCheckpoint|null)=>Promise<EvolutionCloudReply>;changed:(status:EvolutionCloudStatus)=>void};
const empty=():EvolutionCheckpoint=>({progress:starterProgress(),expedition:{version:1,records:{}}});
function canonical(value:unknown):string{return JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
export const sameEvolutionCheckpoint=(a:EvolutionCheckpoint,b:EvolutionCheckpoint)=>canonical(a)===canonical(b);
const upgradedCheckpoint=(s:EvolutionCheckpoint):EvolutionCheckpoint=>({progress:upgradeLevelCurve(s.progress),expedition:s.expedition});
const sameConverted=(a:EvolutionCheckpoint,b:EvolutionCheckpoint)=>sameEvolutionCheckpoint(upgradedCheckpoint(a),upgradedCheckpoint(b));
export function cleanEvolutionCheckpoint(raw:unknown):EvolutionCheckpoint{
 const value=(raw&&typeof raw==='object'?raw:{}) as Partial<EvolutionCheckpoint>;
 const progress=readProgress(value.progress);return {progress,expedition:readExpedition(value.expedition,progress.zone)};
}
const validBlocked=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=60&&new Set(v).size===v.length&&v.every(k=>typeof k==='string'&&!!species(k));
const validRevision=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

/** Device saves remain the playable source during outages. Cloud mutations are compare-and-set
 * against the revision we actually loaded; no automatic conflict merging or last-write-wins.
 * A fresh device restores only into the same verified account and outside any active battle.
 */
export function createEvolutionCloud(config:Config){
 const {account,storage}=config;const key=EVOLUTION_CLOUD_KEY+':'+account,backupKey=EVOLUTION_BACKUP_KEY+':'+account;
 let disposed=false;const inScope=()=>!disposed&&account!=='guest'&&config.owner()===account;
 let meta:Meta|null=null,blocked:string[]=[],remote:EvolutionCloudReply|null=null,timer:ReturnType<typeof setTimeout>|null=null,active:Promise<void>|null=null,queued=false,resync=false;
 let state:EvolutionCloudStatus={phase:account==='guest'?'guest':'pending',reason:account==='guest'?'Guest adventure stays on this device.':'Checking Rich ID save…',revision:0,canRestore:false,hasBackup:false};
 try{
  const raw=JSON.parse(storage.getItem(key)??'null');
  if(raw&&validRevision(raw.revision)&&raw.revision>0&&raw.base?.progress?.version===1&&raw.base?.expedition?.version===1&&validBlocked(raw.blocked)){
   meta={revision:raw.revision,base:cleanEvolutionCheckpoint(raw.base),blocked:raw.blocked};blocked=[...raw.blocked];
  }
 }catch{/* Keep the actual save intact when metadata is missing. */}
 const snapshot=()=>cleanEvolutionCheckpoint(config.current());
 const hasBackup=()=>{try{return !!storage.getItem(backupKey);}catch{return false;}};
 function notify(phase:EvolutionCloudStatus['phase'],reason:string){
  state={phase,reason,revision:meta?.revision??0,canRestore:!!remote?.state&&config.canApply()&&inScope(),hasBackup:hasBackup()};
  if(inScope()||account==='guest')config.changed(state);
 }
 function remember(reply:EvolutionCloudReply){
  if(!reply.state||!inScope())return false;
  meta={revision:reply.revision,base:cleanEvolutionCheckpoint(reply.state),blocked:[...reply.blocked_species]};
  try{storage.setItem(key,JSON.stringify(meta));return true;}catch{return false;}
 }
 async function request(revision:number|null,checkpoint:EvolutionCheckpoint|null){
  if(!inScope())throw Error('Rich ID changed');
  const reply=await config.send(account,revision,checkpoint);
  if(!inScope()||!reply||reply.owner!==account||!validRevision(reply.revision)||typeof reply.accepted!=='boolean'||typeof reply.reason!=='string'||!validBlocked(reply.blocked_species)||
     (reply.revision===0?reply.state!==null:!reply.state||reply.state.progress?.version!==1||reply.state.expedition?.version!==1))throw Error('Invalid account save response');
  const checked={...reply,state:reply.state?cleanEvolutionCheckpoint(reply.state):null};
  if(reply.state&&canonical(checked.state)!==canonical(reply.state))throw Error('Cloud save failed validation');
  blocked=[...reply.blocked_species];remote=checked;return checked;
 }
 function restoreClean(reply:EvolutionCloudReply){
  if(!reply.state||!inScope())return false;
  if(config.canSave?.()===false||!sameEvolutionCheckpoint(snapshot(),reply.state)){
   if(!config.canApply()){notify('pending','Return to your party to restore Rich ID progress.');return false;}
   if(!config.apply(cleanEvolutionCheckpoint(reply.state))){notify('unavailable','Cloud save exists, but this device could not store it.');return false;}
  }
  if(!remember(reply)){notify('unavailable','Cloud save confirmed, but device sync metadata could not be stored.');return false;}
  if(reply.state.progress.levelCurve!==2&&snapshot().progress.levelCurve===2&&sameConverted(snapshot(),reply.state)){queued=true;notify('pending','Existing evolution forms preserved; syncing the new level scale.');}else notify('saved','Rich ID progress restored and saved across devices.');return true;
 }
 async function run(){
  if(!inScope())return;
  notify('syncing','Checking Rich ID progress…');
  try{
   const reply=await request(null,null);if(!reply.accepted)throw Error('Cloud read not confirmed');
   const local=snapshot();
   if(reply.state&&sameEvolutionCheckpoint(local,reply.state)){restoreClean(reply);return;}
   if(reply.state&&meta&&reply.revision<meta.revision){notify('conflict','Cloud revision moved backwards. Device progress retained.');return;}
   const exactCurveUpgrade=!!reply.state&&reply.state.progress.levelCurve!==2&&local.progress.levelCurve===2&&sameConverted(local,reply.state);
   if(reply.state&&!exactCurveUpgrade){
    if(!meta){
     if(sameEvolutionCheckpoint(local,empty())){restoreClean(reply);return;}
     notify('conflict','This device already has its own progress. Restore Rich ID only if you want its saved copy; your device copy will be backed up.');return;
    }
    if(reply.revision!==meta.revision||!sameEvolutionCheckpoint(reply.state,meta.base)){
     if(sameEvolutionCheckpoint(local,meta.base)||sameConverted(local,meta.base)){restoreClean(reply);return;}
     notify('conflict','Another device or trade changed Rich ID while this device had unsaved progress. Neither copy was overwritten.');return;
    }
   }else if(!reply.state&&meta&&meta.revision>0){notify('conflict','Cloud copy was not found. Your existing device progress is safe.');return;}
   if(config.canSave?.()===false){notify('pending','Choose your first Rookie to start a Rich ID adventure.');return;}
   const baseRevision=reply.revision;
   // Check again before serializing: a trade may have blocked a captured creature.
   if(blocked.some(id=>Object.hasOwn(local.progress.xp,id))){notify('conflict','A traded-away creature must be traded back before it can be saved. Device progress retained.');return;}
   const saved=await request(baseRevision,local);
   if(!saved.accepted||!saved.state||!sameEvolutionCheckpoint(saved.state,local)){
    notify('conflict',(saved.reason||'Cloud rejected this checkpoint')+'. Device progress retained.');return;
   }
   if(!remember(saved)){notify('unavailable','Cloud saved the checkpoint, but device sync metadata could not be stored.');return;}
   if(sameEvolutionCheckpoint(snapshot(),local))notify('saved','Rich ID progress saved across devices.');
   else{queued=true;notify('pending','Newer device progress is queued for Rich ID.');}
  }catch{if(inScope())notify('unavailable','Rich ID save unavailable. Your adventure remains on this device. Try Sync again.');}
 }
 function sync():Promise<void>{
  if(!inScope()){if(account==='guest')notify('guest','Guest adventure stays on this device.');return Promise.resolve();}
  if(timer){clearTimeout(timer);timer=null;}
  if(active){resync=true;return active;}
  active=(async()=>{let attempts=0;do{queued=false;resync=false;await run();attempts++;}while(inScope()&&attempts<4&&(resync||queued&&state.phase==='pending'));})().finally(()=>{active=null;if(inScope()&&resync){resync=false;void sync();}else if(queued&&inScope()&&state.phase==='pending')note();});
  return active;
 }
 function note(){
  if(!inScope())return;
  if(state.phase==='conflict'){notify('conflict',state.reason);return;}
  if(active){queued=true;if(state.phase!=='syncing')notify('pending','Newer device progress is queued for Rich ID.');return;}
  if(timer)clearTimeout(timer);notify('pending','Device checkpoint saved · Rich ID sync queued.');
  timer=setTimeout(()=>{timer=null;void sync();},250);
 }
 async function restore():Promise<boolean>{
  if(!inScope()||!config.canApply()||active)return false;
  if(timer){clearTimeout(timer);timer=null;}
  let ok=false;
  active=(async()=>{
   notify('syncing','Retrieving the latest Rich ID copy…');
   try{
    const reply=await request(null,null);if(!reply.accepted||!reply.state)throw Error('No cloud copy available');
    if(!config.canApply())throw Error('Battle active');
    const device=snapshot();
    if(!sameEvolutionCheckpoint(device,reply.state)){
     // Preserve the complete local state before the player explicitly replaces it.
     storage.setItem(backupKey,JSON.stringify({owner:account,createdAt:new Date().toISOString(),checkpoint:device}));
    }
    ok=restoreClean(reply);
   }catch{if(inScope())notify('unavailable','Could not restore Rich ID. Your current device copy is unchanged.');}
  })().finally(()=>{active=null;if(queued&&state.phase==='pending')note();});
  await active;return ok;
 }
 function backup():string|null{
  if(!inScope())return null;try{return storage.getItem(backupKey);}catch{return null;}
 }
 function dispose(){disposed=true;if(timer){clearTimeout(timer);timer=null;}queued=false;resync=false;}
 return{sync,note,restore,backup,dispose,status:()=>({...state,canRestore:!!remote?.state&&inScope()&&config.canApply(),hasBackup:hasBackup()}),blockedSpecies:()=>[...blocked]};
}
