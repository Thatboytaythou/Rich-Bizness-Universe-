export const bossRoster={
 iron:{name:'Iron Gatekeeper',sequence:['sweep','cleave','sweep','mark'],rage:['cleave','sweep','mark','cleave']},
 storm:{name:'Storm Warden',sequence:['cleave','mark','cleave','sweep'],rage:['mark','cleave','sweep','cleave']},
 eclipse:{name:'Eclipse Regent',sequence:['mark','sweep','cleave','mark'],rage:['mark','cleave','mark','sweep']},
} as const;
export type BossId=keyof typeof bossRoster;
export type BossMove=typeof bossRoster[BossId]['sequence'][number];
const order:readonly BossId[]=['iron','storm','eclipse'];
export function bossForWave(wave:number):BossId|null{
 if(!Number.isInteger(wave)||wave<5||wave%5!==0)return null;
 return order[(wave/5-1)%order.length]??null;
}
const moves={
 sweep:{tell:'Floor quake · jump',name:'Faultline Sweep',read:590,range:115,damage:22,open:565},
 cleave:{tell:'High arc · duck',name:'Crown Cleave',read:500,range:94,damage:20,open:470},
 mark:{tell:'Marked ground · move',name:'Eclipse Seal',read:625,range:25,damage:26,open:530},
} as const;
export type BossBeat={move:BossMove,tell:string,name:string,read:number,range:number,damage:number,open:number};
export function bossBeat(key:BossId,step:number,secondPhase:boolean):BossBeat{
 const pattern=secondPhase?bossRoster[key].rage:bossRoster[key].sequence;
 const move=pattern[step%pattern.length]??pattern[0];
 const spec=moves[move];
 // Phase two changes the order and tempo, but keeps the same readable cues.
 return {...spec,move,read:spec.read-(secondPhase?85:0),damage:spec.damage+(secondPhase?3:0),open:spec.open-(secondPhase?35:0)};
}
export function bossContact(beat:BossBeat,origin:number,face:number,subject:{x:number;y:number;crouch:boolean;guard:boolean;guardLow:boolean}){
 const dx=subject.x-origin;
 if(Math.abs(dx)>beat.range||beat.move!=='mark'&&dx*face<0)return 'evade' as const;
 if(beat.move==='sweep'&&subject.y>=13||beat.move==='cleave'&&subject.crouch&&subject.y<3)return 'evade' as const;
 if(beat.move!=='mark'&&subject.guard&&subject.guardLow===(beat.move==='sweep'))return 'guard' as const;
 return 'hit' as const;
}
