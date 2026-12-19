export const RESTART_SECONDS=.75;
export function retryPlan(retry,same,seed,nextSeed){
 return {seconds:retry?RESTART_SECONDS:2.7,seed:same?(seed>>>0):(nextSeed>>>0)};
}
export function scoreTarget(score,best){
 if(best<=0)return {fill:0,label:'SET YOUR FIRST BEST',beaten:false};
 const diff=score-best;
 return {fill:Math.min(100,score/best*100),label:diff===0?'BEST MATCHED':diff>0?'NEW BEST +'+diff.toLocaleString():(-diff).toLocaleString()+' TO BEAT BEST',beaten:diff>0};
}
