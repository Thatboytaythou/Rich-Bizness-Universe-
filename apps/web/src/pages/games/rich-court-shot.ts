export const GREEN_RADIUS=6;
export const SHOT_CHARGE_PER_MS=.105;
export const SHOT_FLIGHT_MS=500;
export const shotTarget=(distance:number,extendedRange:boolean)=>extendedRange&&distance>420?70:76;
export function shotPower(heldMs:number){
 return Math.min(100,Math.max(0,heldMs)*SHOT_CHARGE_PER_MS);
}
export const courtReleaseOffsetMs=(heldMs:number,target:number)=>Math.round(Math.abs(Math.max(0,heldMs)-target/SHOT_CHARGE_PER_MS));
export function judgeCourtShot(power:number,target:number,contested:boolean,handle:boolean){
 const miss=power-target,green=Math.abs(miss)<=GREEN_RADIUS;
 const timing=green?'green':miss<0?'early':'late';
 const chance=green&&!contested?1:Math.max(.08,Math.min(1,1-Math.abs(miss)/52-(contested?.22:0)+(handle?.06:0)));
 return {timing,chance} as const;
}
