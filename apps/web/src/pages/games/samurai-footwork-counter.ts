/** A retreat only earns a counter when the rival really misses a melee hit
 * that would have reached the defender's original position. No invulnerability. */
export const BACKSTEP_EVADE_MS=210,RETURN_WINDOW_MS=650,RETURN_MAX_DISTANCE=65,RETURN_CONTACT_DISTANCE=26,RETURN_STEP=RETURN_MAX_DISTANCE-RETURN_CONTACT_DISTANCE;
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
 return !!state&&state.ready>now&&distance<=RETURN_MAX_DISTANCE&&grounded&&free;
}
// The earned lunge must physically reach its contact distance even at the
// far end of the advertised readiness window. A 24px cap left Flash Fist
// at 37px after a 61px retreat, beyond its genuine 36.2px hitbox.
// This changes movement, not reach, damage or immunity: an opponent can
// still retreat, jump, duck, guard, or interrupt during startup.
export const returnStep=(distance:number)=>Math.min(RETURN_STEP,Math.max(0,distance-RETURN_CONTACT_DISTANCE));
