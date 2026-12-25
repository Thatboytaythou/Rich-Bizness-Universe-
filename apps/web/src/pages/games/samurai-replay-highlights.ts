import {familyForm,forms} from './samurai-stage-three.ts';
import {FINISHER_SCHOOLS} from './samurai-cinematic-finisher.ts';
import {havocUltimates} from './samurai-havoc-techniques.ts';
import type {ReplayRecord} from './samurai-match-replay';
import {clashes} from './samurai-clashes.ts';

export function replayHighlights(record:ReplayRecord){
 const result:{at:number;label:string}[]=[];
 const start=record.frames[0]?.at??0;
 const seen=new Set<string>();
 let prior:ReplayRecord['frames'][number]|undefined;
 for(const frame of record.frames){
  const at=frame.at-start;
  for(const [seat,index,,,,hits] of frame.args[16]??[]){
   const actor=frame.args[0]?.[seat],school=FINISHER_SCHOOLS[index];
   if(!actor?.stage3||!school||hits!==havocUltimates[school].pulses.length)continue;
   const key=familyForm(actor.profile?.id,school);
   if(key&&!prior?.args[0]?.[seat]?.stage3)result.push({at,label:'Stage III · '+forms[key].name});
  }
  for(const fx of frame.args[5]??[]){
   const a=fx.art;
   if(!a?.steam&&!a?.clash)continue;
   const label=a.steam?'Steam Clash':a.clash?clashes[a.clash]?.name:undefined;
   const id=[label,a.owner,fx.at,fx.x,fx.y].join('/');
   if(!label||seen.has(id))continue;
   seen.add(id);result.push({at,label});
  }
  if(prior)for(const seat of [0,1] as const){
   const lost=prior.hp[seat]-frame.hp[seat];
   if(lost<=0)continue;
   if(frame.hp[seat]===0)result.push({at,label:'KO · P'+(seat+1)+' down'});
   else if(lost>=15)result.push({at,label:'P'+(seat+1)+' lost '+Math.round(lost)+' HP'});
  }
  prior=frame;
 }
 return result;
}
