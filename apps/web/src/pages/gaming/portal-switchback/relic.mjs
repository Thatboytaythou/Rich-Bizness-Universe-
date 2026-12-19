import {SWITCHBACK} from './switchback.mjs';
import {endlessWave} from './endless.mjs';
export const RELIC='relic';
const ACTIONS={jump:.73,slide:.59};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function relicWave(seed,index){
 const wave=endlessWave(seed,index);if(!wave)return null;
 const sequence=['jump','slide','weave','jump','slide','weave','slide','jump'];
 const trick=index<3?sequence[index]:sequence[(index+((seed>>>7)%sequence.length))%sequence.length];
 // Early jump/slide waves teach one input. Later mixed waves require lane position as well.
 const walls=trick==='weave'?wave.walls:index<7?[]:index%3===0?wave.walls.slice(0,1):[];
 const safe=[-1,0,1].filter(l=>!walls.includes(l));
 const risk=wave.risk!==null&&safe.includes(wave.risk)?wave.risk:null;
 return {at:wave.at,walls,cores:safe,risk,trick};
}
export function relicInput(dx,dy,width){
 const threshold=clamp(width*.066,19,33),x=Math.abs(dx),y=Math.abs(dy);
 if(x>=threshold&&x>y*1.14)return dx>0?'right':'left';
 if(y>=threshold&&y>x*1.14)return dy>0?'slide':'jump';
 return null;
}
export function beginManeuver(s,kind){
 if(s.ended||(s.courseId!==RELIC&&s.courseId!==SWITCHBACK)||!(kind==='jump'||kind==='slide')||(s.moveReady??0)>s.t)return false;
 s.maneuver=kind;s.moveStarted=s.t;s.moveReady=s.t+ACTIONS[kind]+.07;
 return true;
}
export function relicPose(s){
 const kind=s.maneuver,age=s.t-(s.moveStarted??0),limit=ACTIONS[kind]??0;
 if(age>=limit||age<0||!limit)return {lift:0,duck:0};
 const n=age/limit;
 return kind==='jump'?{lift:1.85*4*n*(1-n),duck:0}:{lift:0,duck:Math.min(1,n*7,(1-n)*7)};
}
export function relicClear(s,wave,lane){
 if(wave.walls.includes(lane))return false;
 if(wave.trick==='weave')return true;
 const pose=relicPose(s);
 return wave.trick==='jump'?pose.lift>=.85:pose.duck>=.74;
}
