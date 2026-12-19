import {ENDLESS,endlessWave,endlessAward,distanceAt,timeAtDistance} from './endless.mjs';
import {DAILY} from './daily.mjs';
import {RELIC,relicWave,relicClear} from './relic.mjs';
import {SWITCHBACK,switchbackWave,queueTurn,commitTurn} from './switchback.mjs';
export {ENDLESS,DAILY,RELIC,SWITCHBACK};
export const DURATION=60, STEP=1/120, LANE_WIDTH=3.65, SPEED=25;
export const ZONES=['ROOFTOP LAUNCH','ORBITAL TUNNEL','GOLD VAULT'];
const rows=[];
const patterns=[
 [[0],[-1,1]],[[1],[0,-1]],[[-1],[0,1]],[[0,1],[-1]], [[-1,0],[1]], [[-1,1],[0]],
 [[0],[-1,1]],[[1],[0]], [[0,1],[-1]], [[-1],[0,1]],
];
for(let zone=0;zone<3;zone++){
 const base=zone*20;
 // Fixed authored runs: each wave has at least one clear lane, with a readable gap.
 for(let i=0;i<9;i++){
  const [walls,cores]=patterns[(i+zone*3)%patterns.length],at=base+3+i*1.72;
  rows.push({at,walls,cores});
 }
}
export const COURSE=Object.freeze(rows.map(r=>Object.freeze(r)));
export const STANDARD='standard',ESCAPE='vault';
const LANES=[-1,0,1];
const seal=(at,open,final=false)=>Object.freeze({at,walls:LANES.filter(l=>l!==open),cores:[open],shutter:true,open,final});
const VAULT=Object.freeze([...COURSE.filter(r=>r.at<45),
 seal(46.45,0),seal(49.15,1),seal(51.65,-1),
 seal(54.0,0),seal(56.35,-1),seal(58.75,1,true)
]);
export const courseKey=v=>v===ESCAPE?ESCAPE:v===ENDLESS?ENDLESS:v===DAILY?DAILY:v===RELIC?RELIC:v===SWITCHBACK?SWITCHBACK:STANDARD;
export const courseFor=v=>courseKey(v)===ESCAPE?VAULT:(courseKey(v)===ENDLESS||courseKey(v)===DAILY||courseKey(v)===RELIC||courseKey(v)===SWITCHBACK)?[]:COURSE;
export const isSwitchback=s=>s.courseId===SWITCHBACK;
export const isRelic=s=>s.courseId===RELIC||isSwitchback(s);
export const isEndless=s=>s.courseId===ENDLESS||isRelic(s);
export const isDaily=s=>s.courseId===DAILY;
export const isWaveCourse=s=>isEndless(s)||isDaily(s);
export function waveAt(s,i){
 if(isSwitchback(s))return switchbackWave(s,i);
 if(!isWaveCourse(s))return courseFor(s.courseId)[i]??null;
 const cache=s.waveCache;
 if(cache.has(i))return cache.get(i);
 const wave=isRelic(s)?relicWave(s.seed,i):endlessWave(s.seed,i),row=isDaily(s)&&wave?.at>=DURATION?null:wave;
 if(cache.size>=24)cache.delete(cache.keys().next().value);
 cache.set(i,row);
 return row;
}
export const runDistance=(s,t)=>isWaveCourse(s)?distanceAt(t):Math.max(0,t)*SPEED;
export const runTimeAtDistance=(s,d)=>isWaveCourse(s)?timeAtDistance(d):d/SPEED;
export const isVaultFinale=s=>s.courseId===ESCAPE&&s.t>=45&&!s.ended;
export function shutterWarning(s){
 if(!isVaultFinale(s))return null;
 const r=VAULT[s.next];
 return r?.shutter&&r.at-s.t<=1.65?r:null;
}

export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function swipeDirection(dx,dy,viewportWidth){
 const threshold=clamp(viewportWidth*.066,19,33);
 return Math.abs(dx)>=threshold&&Math.abs(dx)>=Math.abs(dy)*1.2?Math.sign(dx):0;
}
export const sectorAt=t=>Math.min(2,Math.floor(t/20));
export const createRun=(courseId=STANDARD,seed=0)=>({courseId:courseKey(courseId),seed:seed>>>0,waveCache:courseId===ENDLESS||courseId===DAILY||courseId===RELIC?new Map():null,t:0,x:0,lane:0,score:0,cores:0,chain:0,maxChain:0,shields:courseId===RELIC||courseId===SWITCHBACK?1:3,next:0,phase:0,recharge:0,guard:0,sector:0,ended:false,won:false,endReason:null,riskCores:0,mult:1,lastAward:null,lastHit:null,maneuver:null,moveStarted:0,moveReady:0,queuedTurn:0,lastTurn:null,branch:null,turns:0});
export function steer(s,dir){if(s.ended||(dir!==1&&dir!==-1))return;
 if(isSwitchback(s)&&queueTurn(s,waveAt(s,s.next),dir))return;
 s.lane=clamp(s.lane+dir,-1,1);}
export function phase(s){if(s.ended||isRelic(s)||s.recharge>0)return false;s.phase=.82;s.recharge=7.4;return true;}
export function tick(s,dt,emit=()=>{}){
 if(s.ended||!Number.isFinite(dt)||dt<=0)return;
 dt=Math.min(dt,.035);
 s.t=isEndless(s)?s.t+dt:Math.min(DURATION,s.t+dt);
 s.phase=Math.max(0,s.phase-dt);s.recharge=Math.max(0,s.recharge-dt);s.guard=Math.max(0,s.guard-dt);
 s.x+=(s.lane*LANE_WIDTH-s.x)*(1-Math.exp(-dt*12));
 const zone=sectorAt(s.t);
 if(zone!==s.sector){s.sector=zone;emit('sector');}
 if(isWaveCourse(s)){
  endlessTick(s,emit);
  if(isDaily(s)&&!s.ended&&s.t>=DURATION-1e-7){
   s.t=DURATION;s.ended=true;s.won=true;emit('finish');
  }
  return;
 }
 const course=courseFor(s.courseId);
 while(s.next<course.length&&course[s.next].at<=s.t){
  const r=course[s.next++],lane=Math.round(clamp(s.x/LANE_WIDTH,-1,1));
  if(r.walls.includes(lane)){
   if(s.phase>0){s.score+=90;emit(r.final?'vault-phase':'phased');}
   else if(r.final){
    s.ended=true;s.endReason='sealed';s.chain=0;s.score+=Math.floor(s.t*10);emit('finish');return;
   }else if(s.guard===0){s.shields--;s.guard=.9;s.chain=0;emit(r.shutter?'vault-hit':'hit');}
  }else if(r.cores.includes(lane)){s.cores++;s.chain++;s.maxChain=Math.max(s.maxChain,s.chain);s.score+=100+Math.min(10,s.chain-1)*20;emit(r.final?'vault-open':'core');}
  else s.chain=0;
 }
 if(s.shields===0||s.t>=DURATION-1e-7){s.ended=true;s.won=s.shields>0;if(s.won)s.t=DURATION;else s.endReason='shields';s.score+=Math.floor(s.t*10)+(s.won?300:0);emit('finish');}
}

function endlessTick(s,emit){
 let row=waveAt(s,s.next);
 while(row&&row.at<=s.t){
  s.next++;
  if(row.trick==='turn'){
   if(!commitTurn(s,row)){
    s.shields=0;s.ended=true;s.endReason='turn';s.lastHit={trick:'turn',preferred:row.preferred,fork:row.fork};emit('finish');return;
   }
   s.score+=row.fork&&s.lastTurn.dir===1?240:150;
   emit('turn');row=waveAt(s,s.next);continue;
  }
  const lane=Math.round(clamp(s.x/LANE_WIDTH,-1,1));
  if(isRelic(s)?!relicClear(s,row,lane):row.walls.includes(lane)){
   s.chain=0;s.mult=1;
   if(s.phase>0)emit('endless-phase'); // Escape the hit, but no farming points by phasing through walls.
   else if(s.guard===0){
    s.shields--;s.guard=.75;
    s.lastHit={wave:s.next,lane,open:row.cores,trick:row.trick??null};
    emit('hit');
   }
  }else{
   s.cores++;s.chain++;s.maxChain=Math.max(s.maxChain,s.chain);
   const risk=row.risk===lane,award=endlessAward(s.chain,risk);
   s.lastAward={points:award.points,risk,mult:award.mult,boost:award.mult>s.mult};
   s.score+=award.points;s.mult=award.mult;
   if(risk)s.riskCores++;
   emit('endless-core');
  }
  if(s.shields<=0){
   s.ended=true;s.endReason='shields';emit('finish');return;
  }
  row=waveAt(s,s.next);
 }
}
