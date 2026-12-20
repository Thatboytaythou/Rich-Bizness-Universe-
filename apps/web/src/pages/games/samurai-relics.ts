export type Relic='heal'|'stride'|'channel';
export const relics={
 heal:{name:'Second Wind',detail:'Restore up to 28 health now.'},
 stride:{name:'Flashstep',detail:'Run 12% faster and dash 100 ms sooner per rank.'},
 channel:{name:'Spirit Battery',detail:'Start each new wave with 15 more Aura and gain 2 more on hits per rank.'},
} as const satisfies Record<Relic,{name:string;detail:string}>;
type RelicRun={stride:number;channel:number;claimed:number};
export const freshRelics=():RelicRun=>({stride:0,channel:0,claimed:0});
export function canClaimRelic(run:RelicRun,wave:number,kind:Relic){
 return Number.isInteger(wave)&&wave>=5&&wave%5===0&&wave>run.claimed&&(kind==='heal'||run[kind]<2);
}
export function claimRelic(run:RelicRun,wave:number,kind:Relic){
 if(!canClaimRelic(run,wave,kind))return null;
 const next={...run,claimed:wave};
 if(kind!=='heal')next[kind]++;
 return {next,heal:kind==='heal'?28:0};
}
export function relicStats(run:RelicRun){
 return {speed:1+run.stride*.12,dashDelay:670-run.stride*100,waveAura:run.channel*15,hitAura:run.channel*2};
}
