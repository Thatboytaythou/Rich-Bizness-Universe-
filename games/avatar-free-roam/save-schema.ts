import { FREE_ROAM_MISSIONS } from './missions.ts';
import { clampToWorld } from './rules.ts';

export const AVATAR_FREE_ROAM_SAVE_VERSION = 1 as const;

export type AvatarFreeRoamSave = Readonly<{
  version: typeof AVATAR_FREE_ROAM_SAVE_VERSION;
  position: Readonly<{ x: number; y: number; z: number }>;
  completedMissionIds: readonly string[];
  bestScore: number;
  totalDistance: number;
  totalPlaySeconds: number;
  updatedAt: string;
}>;

export function createDefaultFreeRoamSave(): AvatarFreeRoamSave {
  return {
    version: AVATAR_FREE_ROAM_SAVE_VERSION,
    position: { x: 0, y: 0, z: 0 },
    completedMissionIds: [],
    bestScore: 0,
    totalDistance: 0,
    totalPlaySeconds: 0,
    updatedAt: new Date().toISOString()
  };
}


export const HISTORICAL_FREE_ROAM_KEY='rb.avatar-free-roam.save.v1';
export const CURRENT_FREE_ROAM_KEY='rb-afr-v1';
const object=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
function decode(raw:string|null):Record<string,unknown>|null{try{return object(JSON.parse(raw??'null'));}catch{return null;}}
const nonnegative=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);
const integer=(value:unknown,fallback=0,min=0,max=2147483647):number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max?value:fallback;
const coordinate=(value:unknown,fallback:number,max:number)=>finite(value)?Math.max(0,Math.min(max,value)):fallback;

export function decodeHistoricalFreeRoam(raw:string|null):AvatarFreeRoamSave|null{
 const data=decode(raw),position=object(data?.position);
 if(!data||data.version!==1||!position||!finite(position.x)||!finite(position.y)||!finite(position.z)||!nonnegative(data.bestScore)||!nonnegative(data.totalDistance)||!nonnegative(data.totalPlaySeconds)||!Array.isArray(data.completedMissionIds))return null;
 const allowed=new Set(FREE_ROAM_MISSIONS.map(m=>m.id));
 return {version:1,position:{x:clampToWorld(position.x),y:Math.max(0,Math.min(20,position.y)),z:clampToWorld(position.z)},completedMissionIds:[...new Set(data.completedMissionIds.filter((id):id is string=>typeof id==='string'&&allowed.has(id)))],bestScore:data.bestScore,totalDistance:data.totalDistance,totalPlaySeconds:data.totalPlaySeconds,updatedAt:typeof data.updatedAt==='string'?data.updatedAt:''};
}

const validUpgrades=new Set(['armor','dash','aura','magnet']);
export function decodeCurrentFreeRoam(raw:string|null){
 const data=decode(raw)??{};
 const xp=integer(data.xp),score=integer(data.score);
 return {score,best:integer(data.best),xp,level:integer(data.level,1,1),mission:integer(data.mission,1,1,1000),missionsDone:integer(data.missionsDone),coins:integer(data.coins),portalShards:integer(data.portalShards),upgrades:Array.isArray(data.upgrades)?[...new Set(data.upgrades.filter((id):id is string=>typeof id==='string'&&validUpgrades.has(id)))]:[],x:coordinate(data.x,640,2600),y:coordinate(data.y,400,1800)};
}


// The historical cloud writer used nested 2D position and omitted world XP
// and run score. Recover known fields only; never manufacture missing XP.
export function decodeCloudFreeRoam(value:unknown):ReturnType<typeof decodeCurrentFreeRoam>|null{
 const data=object(value),position=object(data?.position);
 if(!data||!position||!finite(position.x)||!finite(position.y)||position.x<0||position.x>2600||position.y<0||position.y>1800)return null;
 const integerField=(key:string,min=0,max=2147483647)=>typeof data[key]==='number'&&Number.isSafeInteger(data[key])&&(data[key] as number)>=min&&(data[key] as number)<=max;
 if(!['best','missionsDone','coins','portalShards'].every(key=>integerField(key))||!integerField('level',1)||!integerField('mission',1,1000)||!Array.isArray(data.upgrades)||data.upgrades.some(id=>typeof id!=='string'||!validUpgrades.has(id)))return null;
 if((data.xp!==undefined&&!integerField('xp'))||(data.score!==undefined&&!integerField('score')))return null;
 return decodeCurrentFreeRoam(JSON.stringify({...data,x:position.x,y:position.y}));
}
