// Local-only circuit. Best times are only awarded to completed three-boss clears.
import type {BossId} from './samurai-bosses.ts';
export const rushCourse=[
 {boss:'iron',arena:'EMBER GATE',stageIndex:0,health:79},
 {boss:'storm',arena:'NEON ROOFTOP',stageIndex:1,health:87},
 {boss:'eclipse',arena:'ECLIPSE TEMPLE',stageIndex:2,health:95},
] as const satisfies readonly {boss:BossId;arena:string;stageIndex:number;health:number}[];
export const RUSH_BEST='rb-samurai-boss-rush-best-v1';
export type RushRun={elapsed:number;splits:number[]};
export const freshRush=():RushRun=>({elapsed:0,splits:[]});
export function countRush(r:RushRun,dt:number){if(Number.isFinite(dt)&&dt>0&&r.splits.length<rushCourse.length)r.elapsed+=Math.min(48,dt);}
export function recordRushSplit(r:RushRun,bossNumber:number){
 if(r.splits.length!==bossNumber-1||bossNumber<1||bossNumber>rushCourse.length||r.elapsed<1)return false;
 const sum=r.splits.reduce((a,b)=>a+b,0);
 if(r.elapsed-sum<1)return false;
 r.splits.push(Math.round(r.elapsed-sum));return true;
}
export function bestRush(r:RushRun,previous:number):number|null{
 if(r.splits.length!==rushCourse.length||r.elapsed<1)return null;
 const time=Math.round(r.elapsed);
 return previous>0?Math.min(previous,time):time;
}
export const rushTime=(ms:number)=>{
 const tenths=Math.floor(Math.max(0,ms)/100);
 return Math.floor(tenths/600)+':'+String(Math.floor(tenths/10)%60).padStart(2,'0')+'.'+tenths%10;
};
