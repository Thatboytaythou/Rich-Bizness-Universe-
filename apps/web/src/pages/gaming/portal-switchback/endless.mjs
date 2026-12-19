// Stateless, deterministic wave generator. Only the current wave and visible lookahead need to exist.
export const ENDLESS='endless';
const ACCEL=.14,TOP=44,BASE=25,RAMP=(TOP-BASE)/ACCEL;
const RAMP_Z=BASE*RAMP+ACCEL*RAMP*RAMP/2;
const GAP_START=2.22,GAP_MIN=.82,GAP_STEP=.022,GAP_RAMP=Math.ceil((GAP_START-GAP_MIN)/GAP_STEP);
const lanes=Object.freeze([-1,0,1]);
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
const mix=(seed,index,salt)=>{
 let n=(seed^Math.imul(index+1,0x5bd1e995)^salt)>>>0;
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))>>>0;
};
export function endlessWave(seed,index){
 if(!Number.isInteger(index)||index<0)return null;
 const n=Math.min(index,GAP_RAMP),at=3+n*GAP_START-GAP_STEP*n*(n-1)/2+Math.max(0,index-GAP_RAMP)*GAP_MIN;
 const roll=mix(seed,index,0x518534a1);
 // Gold-risk rows always offer an ordinary core farther from the barricade.
 const risk=index>=2&&(index%5===2||index%5===4);
 const doubles=!risk&&index>=5&&(roll%100)<Math.min(64,20+Math.floor(index*.57));
 if(doubles){
  const open=lanes[mix(seed,Math.floor(index/2),0x7f4a7c15)%3];
  return {at,walls:lanes.filter(l=>l!==open),cores:[open],risk:null};
 }
 const blocker=risk?(roll%2===0?-1:1):lanes[roll%3];
 return {at,walls:[blocker],cores:lanes.filter(l=>l!==blocker),risk:risk?0:null};
}
export const speedAt=t=>BASE+ACCEL*clamp(t,0,RAMP);
export function distanceAt(t){
 const n=clamp(t,0,RAMP);
 return BASE*n+ACCEL*n*n/2+TOP*Math.max(0,t-RAMP);
}
export function timeAtDistance(z){
 if(z<=0)return 0;
 return z>RAMP_Z?RAMP+(z-RAMP_Z)/TOP:2*z/(BASE+Math.sqrt(BASE*BASE+2*ACCEL*z));
}
export const courseTime=(t,endless)=>endless?((t%60)+60)%60:t;
export function nextCrossing(at,t,endless){
 if(!endless)return at===0?Infinity:at-t;
 let lap=Math.floor(t/60),when=lap*60+at;
 if(when===0||when<t-.10)when+=60;
 return when-t;
}
export function endlessAward(streak,risk){
 const mult=1+Math.min(5,Math.floor(Math.max(0,streak-1)/4));
 return {points:(risk?185:100)*mult,mult};
}
export function elapsedLabel(t){
 const sec=Math.max(0,Math.floor(t)),m=Math.floor(sec/60);
 return String(m).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
}
