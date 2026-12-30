import {Starfall,STEP,type ShipId} from './portal-starfall-engine.ts';
export const RANK_VERSION=1,MAX_TICKS=7201;
export type RankInput=[number,number,number,number]; // fixed-point axes, fire flag, power mask
export type RankChunk=[number,...RankInput];
export type RankResult={score:number;wave:number;kills:number;won:boolean;ticks:number};
export const shipIds=['phantom','nova','titan'] as const;
export function rankStep(run:Starfall,input:RankInput){
 const [x,y,fire,powers]=input;
 run.steer(x/100,y/100);
 run.setFire(fire===1);
 if(powers&1)run.power('dash');
 if(powers&2)run.power('shield');
 if(powers&4)run.power('burst');
 run.tick(STEP);
}
export function addRankInput(chunks:RankChunk[],input:RankInput){
 const prev=chunks.at(-1);
 if(prev&&prev.slice(1).every((v,i)=>v===input[i]))prev[0]++;
 else chunks.push([1,...input]);
}
export function replayRank(seed:number,ship:ShipId,chunks:unknown):RankResult{
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!shipIds.includes(ship)||!Array.isArray(chunks)||!chunks.length||chunks.length>MAX_TICKS)throw Error('invalid replay');
 let ticks=0;const run=new Starfall('combat',ship,2,seed);
 for(const chunk of chunks){
  if(!Array.isArray(chunk)||chunk.length!==5||!chunk.every(Number.isInteger))throw Error('invalid input');
  const [n,x,y,fire,powers]=chunk;
  if(n<1||ticks+n>MAX_TICKS||Math.abs(x)>100||Math.abs(y)>100||Math.hypot(x,y)>102||fire<0||fire>1||powers<0||powers>7)throw Error('invalid bounds');
  for(let i=0;i<n;i++){if(run.done)throw Error('trailing input');rankStep(run,[x,y,fire,powers]);ticks++;}
 }
 if(!run.done)throw Error('unfinished flight');
 return {score:run.score,wave:run.wave,kills:run.kills,won:run.won,ticks};
}
