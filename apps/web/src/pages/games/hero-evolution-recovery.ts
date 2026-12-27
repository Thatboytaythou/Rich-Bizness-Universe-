import {canAct,createBattle,resolveTurn,species,type Battle,type Command,type Progress} from './hero-evolution-engine';
import {createMap,currentSite,eligible,expeditionBattle,habitatBattle,atSecret,type Encounter,type ExpeditionSave,type HuntRank} from './hero-expedition-engine';

export type BattleOrigin={zone:number;kind:Encounter;rank?:HuntRank};
export type BattleJournal={version:1;rivalRules?:1|2;fingerprint:string;zone:number;origin:BattleOrigin|null;commands:Command[];paused:boolean};
const canonical=(v:unknown):string=>JSON.stringify(v,(_key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
const fingerprint=(p:Progress,w:ExpeditionSave)=>canonical({progress:p,expedition:w});
export const newBattleJournal=(p:Progress,w:ExpeditionSave,zone:number,origin:BattleOrigin|null):BattleJournal=>({version:1,rivalRules:2,fingerprint:fingerprint(p,w),zone,origin,commands:[],paused:false});
const validCommand=(v:unknown):v is Command=>typeof v==='string'&&/^(strike|guard|signature|bind|(?:art|master):[1-3]|move:[1-4]|swap:[0-2]|card:[a-z]+)$/.test(v);
export function recoverBattle(raw:unknown,p:Progress,w:ExpeditionSave,blocked:readonly string[]=[]):{journal:BattleJournal;battle:Battle}|null{
 if(!raw||typeof raw!=='object')return null;
 const j=raw as BattleJournal;
 if(j.version!==1||j.fingerprint!==fingerprint(p,w)||!Number.isInteger(j.zone)||j.zone<0||j.zone>p.zone||!Array.isArray(j.commands)||j.commands.length>100||!j.commands.every(validCommand)||typeof j.paused!=='boolean')return null;
 let battle:Battle|null;
 if(j.origin===null)battle=createBattle(p,j.zone);
 else{
  const o=j.origin;if(!o||o.zone!==j.zone||!['wild','dungeon','boss'].includes(o.kind)||o.rank!==undefined&&(o.kind!=='wild'||![1,2,3,4].includes(o.rank)))return null;
  const map=createMap(j.zone),q=w.records[j.zone];if(!q||(o.rank===4?!atSecret(map,q):currentSite(map,q)!==o.kind||!eligible(o.kind,q)))return null;
  battle=o.rank===undefined?expeditionBattle(p,j.zone,o.kind,j.rivalRules===2?2:1):habitatBattle(p,map,q,o.rank,j.rivalRules===2?2:1);
 }
 if(!battle)return null;
 battle.rivalRules=j.rivalRules===2?2:1;
 for(const cmd of j.commands){
  const rival=battle.rival[battle.enemy];
  if(!canAct(battle,cmd)||cmd==='bind'&&(!rival||!species(rival.id)||blocked.includes(rival.id)))return null;
  battle=resolveTurn(battle,cmd);
 }
 return {journal:j,battle};
}
