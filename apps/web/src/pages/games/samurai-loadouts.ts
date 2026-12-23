import {treeComplete,treeCount,treeNeeds} from './samurai-skill-trees.ts';
import type {Discipline} from './samurai-disciplines.ts';

export type LoadoutMode='havoc'|'ascendant'|'private';
export type SchoolLoadout={skills:number;slot:number};
export const LOADOUT_KEY='rb-samurai-elemental-loadouts-v1';
const limits:Record<LoadoutMode,number>={havoc:10,ascendant:3,private:10};
export function validSchoolLoadout(mode:LoadoutMode,value:unknown):value is SchoolLoadout{
 if(!value||typeof value!=='object')return false;
 const {skills,slot}=value as SchoolLoadout;
 return Number.isInteger(skills)&&skills>=0&&skills<=1023&&treeCount(skills)<=limits[mode]
  &&treeNeeds.every((needs,i)=>!treeComplete(skills,i)||needs.every(n=>treeComplete(skills,n)))
  &&Number.isInteger(slot)&&slot>=-1&&slot<10&&(slot===-1||treeComplete(skills,slot));
}
type StorageAccess=Pick<Storage,'getItem'|'setItem'>;
function all(storage:StorageAccess):Record<string,unknown>{
 const raw:unknown=JSON.parse(storage.getItem(LOADOUT_KEY)??'{}');
 return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
}
export function readSchoolLoadout(storage:StorageAccess,mode:LoadoutMode,school:Discipline):SchoolLoadout|null{
 try{const entry=all(storage)[mode+':'+school];return validSchoolLoadout(mode,entry)?{skills:entry.skills,slot:entry.slot}:null;}catch{return null;}
}
export function saveSchoolLoadout(storage:StorageAccess,mode:LoadoutMode,school:Discipline,value:SchoolLoadout):boolean{
 if(!validSchoolLoadout(mode,value))return false;
 try{let data:Record<string,unknown>;try{data=all(storage);}catch{data={};}
  data[mode+':'+school]={skills:value.skills,slot:value.slot};storage.setItem(LOADOUT_KEY,JSON.stringify(data));return true;
 }catch{return false;}
}
