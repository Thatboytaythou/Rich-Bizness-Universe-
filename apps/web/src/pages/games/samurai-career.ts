import {treeCount,treeCanBuy} from './samurai-skill-trees.ts';
import {validSchoolLoadout,type SchoolLoadout} from './samurai-loadouts.ts';
import type {Discipline} from './samurai-disciplines.ts';
export const BATTLES_PER_POINT=10;
export const CAREER_KEY='rb-samurai-havoc-career-v1';
export const CAREER_SCHOOLS=['earth','water','air','fire','light','dark','necromancer','summoner'] as const satisfies readonly Discipline[];
type School=SchoolLoadout&{battles:number};
export type Career={version:1;focus:Discipline|null;schools:Partial<Record<Discipline,School>>};
const emptySchool=():School=>({battles:0,skills:0,slot:-1});
export const newCareer=():Career=>({version:1,focus:null,schools:{}});
export const careerSchool=(c:Career,s:Discipline)=>c.schools[s]??emptySchool();
export const careerPoints=(c:Career,s:Discipline)=>Math.max(0,Math.min(10,Math.floor(careerSchool(c,s).battles/BATTLES_PER_POINT))-treeCount(careerSchool(c,s).skills));
export const careerCanSelect=(c:Career,s:Discipline)=>!c.focus||c.focus===s||treeCount(careerSchool(c,c.focus).skills)===10||treeCount(careerSchool(c,s).skills)===10;
const validSchool=(v:unknown):v is School=>validSchoolLoadout('havoc',v)&&Number.isSafeInteger((v as School).battles)&&(v as School).battles>=0&&(v as School).battles<=100&&treeCount(v.skills)<=Math.floor((v as School).battles/10);
export function readCareer(storage:Pick<Storage,'getItem'>,owner:string):Career{
 try{
  const v=JSON.parse(storage.getItem(CAREER_KEY+':'+owner)??'null');
  if(v?.version!==1||!v.schools||typeof v.schools!=='object'||Array.isArray(v.schools))return newCareer();
  const c=newCareer();
  for(const school of CAREER_SCHOOLS){const entry=v.schools[school];if(validSchool(entry))c.schools[school]={battles:entry.battles,skills:entry.skills,slot:entry.slot};}
  const partial=CAREER_SCHOOLS.filter(s=>careerSchool(c,s).battles>0&&treeCount(careerSchool(c,s).skills)<10);
  // A corrupt or ambiguous career never unlocks multiple incomplete trees.
  c.focus=partial.includes(v.focus)?v.focus:partial[0]??null;
  for(const s of partial)if(s!==c.focus)delete c.schools[s];
  return c;
 }catch{return newCareer();}
}
export function saveCareer(storage:Pick<Storage,'setItem'>,owner:string,c:Career){try{storage.setItem(CAREER_KEY+':'+owner,JSON.stringify(c));return true;}catch{return false;}}
export function completeCareerBattle(c:Career,s:Discipline){
 if(!careerCanSelect(c,s))return false;
 const school=careerSchool(c,s);if(school.battles>=100)return false;
 c.focus=s;c.schools[s]={...school,battles:school.battles+1};return true;
}
export function learnCareerSkill(c:Career,s:Discipline,i:number){
 const school=careerSchool(c,s);
 if(!careerCanSelect(c,s)||!careerPoints(c,s)||!treeCanBuy(school.skills,i))return false;
 c.schools[s]={...school,skills:school.skills|(1<<i),slot:i};
 c.focus=treeCount(c.schools[s]!.skills)===10?null:s;return true;
}
export function equipCareerSkill(c:Career,s:Discipline,i:number){
 const school=careerSchool(c,s);if(i!==-1&&(!Number.isInteger(i)||i<0||i>9||!(school.skills&(1<<i))))return false;
 c.schools[s]={...school,slot:i};return true;
}
