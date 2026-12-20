import type { FighterProfile } from './samurai-pixel-roster';
const rivals:readonly FighterProfile[]=[
 {id:'shade',name:'Neon Shade',style:'balanced',palette:'ember',form:'pulse gloves'},
 {id:'volt',name:'Volt Runner',style:'flash',palette:'lime',form:'bare hands'},
 {id:'iron',name:'Iron Eclipse',style:'sentinel',palette:'gold',form:'orbit staff'},
 {id:'comet',name:'Violet Comet',style:'comet',palette:'violet',form:'aura edge'},
 {id:'frost',name:'Ice Phantom',style:'flash',palette:'ice',form:'aura edge'},
 {id:'nova',name:'Rose Nova',style:'comet',palette:'rose',form:'pulse gloves'}
];
const stages=['EMBER GATE','NEON ROOFTOP','ECLIPSE TEMPLE'] as const;
export function chaosWave(wave:number,seed:number){
 const n=Math.max(1,Math.floor(wave)),boss=n%5===0;
 const block=Math.floor((n-1)/5);
 const index=boss?(block*3+2+seed)%rivals.length:(n-1+seed+block)%rivals.length;
 const rival=rivals[index]!;
 return {
  profile:boss?{...rival,name:'Boss · '+rival.name}:rival,
  stage:stages[Math.floor((n-1)/2)%stages.length]!,
  stageIndex:Math.floor((n-1)/2)%stages.length,
  health:Math.min(100,55+(n-1)*8+(boss?10:0)),
  recovery:Math.max(375,865-(n-1)*44-(boss?95:0)),
  pursuit:Math.min(.99,.58+(n-1)*.037+(boss?.1:0)),
  heal:Math.max(12,25-Math.floor((n-1)/3)),boss
 };
}
