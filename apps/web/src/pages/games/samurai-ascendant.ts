export const ASCENDANT_SKILL_POINTS=3;
export const ASCENDANT_START_AURA=75;
export const ECLIPSE_THRESHOLD=50;
export const ECLIPSE_WINDUP=630;
export const ECLIPSE_RANGE=60;
export const ECLIPSE_DAMAGE=16;
export type EclipseSurge={x:number;due:number};
export function beginEclipse(health:number,already:boolean,tick:number,x:number):EclipseSurge|null{
 return already||health>ECLIPSE_THRESHOLD||health<=0?null:{x,due:tick+ECLIPSE_WINDUP};
}
export function eclipseContact(s:EclipseSurge,tick:number,x:number,y:number,groundGuard:boolean){
 if(tick<s.due)return 'pending';
 if(Math.abs(x-s.x)>ECLIPSE_RANGE||y>11)return 'escaped';
 return groundGuard?'guarded':'hit';
}
