export const GUARD_HOLD_MS=310;
export const PERFECT_GUARD_MS=106;
export const GUARD_COUNTER_MS=385;
export const GUARD_COUNTER_DAMAGE=4;
export const GUARD_AURA=12;
export type StrikeHeight='high'|'low'|'any';

export function isPerfectGuard(now:number,guardUntil:number,guardLow:boolean,height:StrikeHeight){
 const age=now-(guardUntil-GUARD_HOLD_MS);
 return guardUntil>now&&height!=='any'&&guardLow===(height==='low')&&age>=0&&age<=PERFECT_GUARD_MS;
}
export function takeGuardCounter(now:number,counterUntil:number,cleanMelee:boolean){
 return cleanMelee&&counterUntil>now?GUARD_COUNTER_DAMAGE:0;
}
