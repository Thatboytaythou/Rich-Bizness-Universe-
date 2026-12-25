/** A retreat only earns a counter when the rival really misses a melee hit
 * that would have reached the defender's original position. No invulnerability. */
export const BACKSTEP_EVADE_MS=210,RETURN_WINDOW_MS=650,RETURN_STEP=24;
export type Backstep={origin:number;face:1|-1;until:number;ready:number};
export function startBackstep(x:number,face:number,now:number):Backstep{
 return {origin:x,face:face<0?-1:1,until:now+BACKSTEP_EVADE_MS,ready:0};
}
export function confirmBackstep(state:Backstep|undefined,now:number,defenderX:number,attackerX:number,attackerFace:number,reach:number){
 if(!state||now>=state.until||state.ready>0)return false;
 const initial=state.origin-attackerX,current=defenderX-attackerX;
 // Both aimed in the same direction; the actual retreat moved the body
 // away at least six px and outside actual contact reach.
 if(initial*attackerFace<0||Math.abs(initial)>reach||current*attackerFace<0||Math.abs(current)<=reach||(state.origin-defenderX)*state.face<6||Math.abs(current)>reach+36)return false;
 state.until=0;state.ready=now+RETURN_WINDOW_MS;return true;
}
export function backstepReady(state:Backstep|undefined,now:number,distance:number,grounded:boolean,free:boolean){
 return !!state&&state.ready>now&&distance<=65&&grounded&&free;
}
export const returnStep=(distance:number)=>Math.min(RETURN_STEP,Math.max(0,distance-26));
