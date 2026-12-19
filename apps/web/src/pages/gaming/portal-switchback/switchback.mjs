import {distanceAt,endlessWave} from './endless.mjs';

export const SWITCHBACK='switchback';
export const TURN_WINDOW=.82, TURN_NOTICE=2.15;
const LANES=[-1,0,1], FIRST=6, LEG=6.6, RADIUS=12, ARC=RADIUS*Math.PI/2;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export const turnTime=leg=>FIRST+leg*LEG;
export function junction(seed,leg){
 const fork=leg%3===1;
 const preferred=leg===0?1:((Math.imul((seed>>>0)^leg,0x45d9f3b)>>>9)&1)?1:-1;
 return {at:turnTime(leg),leg,fork,preferred,trick:'turn',walls:[],cores:[],risk:null};
}
export function switchbackWave(s,index){
 if(!Number.isInteger(index)||index<0)return null;
 if(index===0)return {at:2.65,trick:'weave',walls:[-1],cores:[0,1],risk:1};
 const leg=Math.floor((index-1)/4),slot=(index-1)%4,turn=junction(s.seed,leg);
 if(slot===0)return turn;
 const vault=turn.fork&&s.lastTurn?.leg===leg&&s.lastTurn.dir===1;
 const wave=endlessWave(s.seed,index);
 const trick=slot===1?(turn.fork&&!vault?'slide':'jump'):slot===2?'weave':(vault?'jump':'slide');
 const walls=slot===2?wave.walls:vault&&slot===1?[1]:[];
 const cores=LANES.filter(l=>!walls.includes(l));
 return {at:turn.at+[0,1.45,3.03,4.54][slot],trick,walls,cores,risk:vault?cores.includes(0)?0:cores[0]:null};
}
export function queueTurn(s,row,dir){
 if(!row||row.trick!=='turn'||s.ended||(dir!==-1&&dir!==1))return false;
 const dt=row.at-s.t;
 if(dt>TURN_WINDOW+1e-8||dt<0)return false;
 if(!s.queuedTurn)s.queuedTurn=dir;
 return true;
}
export function commitTurn(s,row){
 const dir=s.queuedTurn;
 s.queuedTurn=0;
 if(!dir||(!row.fork&&dir!==row.preferred))return false;
 s.lastTurn={leg:row.leg,dir,fork:row.fork,at:row.at};
 if(row.fork)s.branch=dir===1?'Gold Vault':'Cloud Ruins';
 s.turns++;
 return true;
}

// One local bend at a time: use an exact quarter-circle with tangent straights.
// Express all sample points in the ship's current coordinate frame, including the chase camera.
function sample(delta,dir,out){
 const angle=clamp(delta/RADIUS,0,Math.PI/2),tail=Math.max(0,delta-ARC);
 out.a=dir*angle;
 out.x=dir*(RADIUS*(1-Math.cos(angle))+tail);
 // Before the junction, negative distance is behind the bend (+z).
 out.z=-RADIUS*Math.sin(angle)-Math.min(0,delta);
 return out;
}
export function routeFrame(s){
 const leg=Math.max(0,Math.floor((s.t-FIRST+1e-7)/LEG));
 const previous=s.lastTurn, elapsed=previous?s.t-previous.at:Infinity;
 const bend=s.endReason==='turn'?junction(s.seed,Math.floor((s.next-2)/4)):elapsed>=-.0001&&elapsed<1.3?junction(s.seed,previous.leg):junction(s.seed,s.t>=turnTime(leg)?leg+1:leg);
 const dir=previous?.leg===bend.leg?previous.dir:bend.fork?(s.queuedTurn||bend.preferred):bend.preferred;
 const offset=distanceAt(s.t)-distanceAt(bend.at),origin=sample(offset,dir,{}),c=Math.cos(origin.a),n=Math.sin(origin.a),point={};
 return {bend,dir,offset,project(depth,lane,out,side=dir){
  sample(offset+depth,side,point);
  const dx=point.x+lane*Math.cos(point.a)-origin.x,dz=point.z+lane*Math.sin(point.a)-origin.z;
  out.x=dx*c+dz*n; out.z=-dx*n+dz*c; out.a=point.a-origin.a;
  return out;
 }};
}
