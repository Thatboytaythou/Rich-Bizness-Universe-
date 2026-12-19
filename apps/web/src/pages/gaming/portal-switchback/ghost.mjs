import {DURATION,LANE_WIDTH,clamp,ESCAPE,STANDARD,ENDLESS,DAILY,RELIC,courseKey} from './rules.mjs';

export const GHOST_KEY='rb.portal-dash.private-playtest.ghost.v1';
export const GHOST_HZ=12;
const VERSION=1,COURSE_IDS={standard:'rooftops-orbit-vault-v1',vault:'gold-vault-escape-v1'},SAMPLES=DURATION*GHOST_HZ+1,MAX_SCORE=25000,MAX_POS=Math.round(LANE_WIDTH*100);

export const ghostKeyFor=mode=>(courseKey(mode)===ENDLESS||courseKey(mode)===DAILY||courseKey(mode)===RELIC)?null:courseKey(mode)===ESCAPE?GHOST_KEY+'.vault':GHOST_KEY;
export function createRecorder(mode=STANDARD){
 const course=courseKey(mode);
 const xs=new Int16Array(SAMPLES),scores=new Uint16Array(SAMPLES),flags=new Uint8Array(SAMPLES);
 let next=0;
 function sample(s){
  const i=clamp(Math.floor((s.t+1e-7)*GHOST_HZ),0,SAMPLES-1);
  while(next<=i){
   xs[next]=clamp(Math.round(s.x*100),-MAX_POS,MAX_POS);
   scores[next]=clamp(Math.floor(s.score),0,MAX_SCORE);
   flags[next]=s.phase>0?1:0;
   next++;
  }
 }
 return {
  sample,
  complete(s){
   if(!(course!==ENDLESS&&course!==DAILY&&course!==RELIC&&courseKey(s.courseId)===course&&s.ended&&s.won&&s.t===DURATION&&Number.isInteger(s.score)&&s.score<=MAX_SCORE))return null;
   sample(s);
   if(next!==SAMPLES)return null;
   return {version:VERSION,course:COURSE_IDS[course],score:s.score,x:[...xs],scores:[...scores],flags:[...flags]};
  },
 };
}
export function readGhost(text,mode=STANDARD){
 if(courseKey(mode)===ENDLESS||courseKey(mode)===DAILY||courseKey(mode)===RELIC||typeof text!=='string'||text.length>26000)return null;
 let g;try{g=JSON.parse(text);}catch{return null;}
 if(!g||g.version!==VERSION||g.course!==COURSE_IDS[courseKey(mode)]||!Number.isInteger(g.score)||g.score<0||g.score>MAX_SCORE)return null;
 if(![g.x,g.scores,g.flags].every(a=>Array.isArray(a)&&a.length===SAMPLES))return null;
 if(g.x[0]!==0||g.scores[0]!==0||g.scores.at(-1)!==g.score)return null;
 for(let i=0;i<SAMPLES;i++){
  if(!Number.isInteger(g.x[i])||Math.abs(g.x[i])>MAX_POS||!Number.isInteger(g.scores[i])||g.scores[i]<0||g.scores[i]>g.score||(i>0&&g.scores[i]<g.scores[i-1])||(g.flags[i]!==0&&g.flags[i]!==1))return null;
 }
 return g;
}
export function ghostAt(g,t,out={}){
 if(!g)return null;
 const at=clamp(t*GHOST_HZ,0,SAMPLES-1),lo=Math.floor(at),hi=Math.min(lo+1,SAMPLES-1),a=at-lo;
 out.x=(g.x[lo]+(g.x[hi]-g.x[lo])*a)/100;
 out.score=g.scores[lo];
 out.phase=g.flags[lo]===1;
 return out;
}
export function preferGhost(current,next){return next&&(!current||next.score>current.score)?next:current;}
