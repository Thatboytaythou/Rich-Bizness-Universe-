export type StudioMode='campaign'|'survival'|'local'|'online';
export type BeatNote={id:number;lane:number;at:number;state:'pending'|'hit'|'miss'};
export const LABELS=['NEON RIVAL','SMOKE SYNDICATE','GOLD EXECUTIVE','VOID LABEL'] as const;
export const LANE_COLORS=['#5be8c6','#9aa4ff','#ffab72','#f7d170'] as const;
export const LANE_NAMES=['BASS','DRUMS','VOCALS','LEAD'] as const;
const patterns=[[0,1,2,3,1,0,3,2],[1,3,0,2,3,1,2,0],[2,0,1,3,0,2,3,1],[3,1,2,0,2,3,0,1]];
export function makeChart(chapter:number,difficulty:number,mode:StudioMode){
 const bpm=96+12*(difficulty-1)+4*((chapter-1)%4), beat=60000/bpm;
 const duration=mode==='survival'?90000:36000;
 const pattern=patterns[(chapter-1)%patterns.length]??patterns[0]!;
 const notes:BeatNote[]=[];for(let i=0;1800+i*beat<duration-1000;i++){
  const lane=pattern[i%pattern.length]??0;notes.push({id:notes.length,lane,at:Math.round(1800+i*beat),state:'pending'});
  if(difficulty>=2&&i%8===5&&1800+(i+.5)*beat<duration-1000)notes.push({id:notes.length,lane:(lane+2)%4,at:Math.round(1800+(i+.5)*beat),state:'pending'});
 }
 return {notes,bpm,duration};
}
export class StudioBattle{
 readonly notes:BeatNote[];readonly bpm:number;readonly duration:number;readonly maxHp:number;readonly rivalMax:number;
 time=0;score=0;combo=0;maxCombo=0;energy=0;hits=0;perfects=0;misses=0;hp:number;rivalHp:number;status:'active'|'won'|'lost'='active';cue='GET READY';fx='';fxAt=-Infinity;lastHitLane=-1;hitAt=-Infinity;private lastAttempt=[-Infinity,-Infinity,-Infinity,-Infinity];
 readonly chapter:number;readonly difficulty:number;readonly mode:StudioMode;readonly upgrades:ReadonlySet<string>;readonly level:number;
 constructor(chapter:number,difficulty:number,mode:StudioMode,upgrades:ReadonlySet<string>,level:number){
  this.chapter=chapter;this.difficulty=difficulty;this.mode=mode;this.upgrades=upgrades;this.level=level;
  const chart=makeChart(chapter,difficulty,mode);this.notes=chart.notes;this.bpm=chart.bpm;this.duration=chart.duration;
  this.maxHp=100+(upgrades.has('shield')?35:0)+Math.min(25,level*2);this.hp=this.maxHp;
  this.rivalMax=360+difficulty*45+Math.min(100,chapter*10);this.rivalHp=this.rivalMax;
 }
 get window(){return this.upgrades.has('timing')?200:165;}
 get accuracy(){return this.hits+this.misses?Math.round(this.hits/(this.hits+this.misses)*100):100;}
 get next(){return this.notes.find(n=>n.state==='pending');}
 private miss(){this.combo=0;this.misses++;this.hp=Math.max(0,this.hp-(this.upgrades.has('shield')?3:5));this.energy=Math.max(0,this.energy-2);this.cue='MISSED • FIND THE BEAT';}
 advance(ms:number){
  if(this.status!=='active')return;this.time=Math.min(this.duration,Math.max(this.time,ms));
  for(const n of this.notes){if(n.state==='pending'&&this.time>n.at+this.window){n.state='miss';this.miss();}}
  if(this.hp<=0)this.status='lost';
  else if(this.time>=this.duration)this.status=this.rivalHp<=0||(this.mode==='survival'&&this.accuracy>=60)?'won':'lost';
 }
 hit(lane:number,ms:number){
  this.advance(ms);if(this.status!=='active'||!Number.isInteger(lane)||lane<0||lane>3)return false;
  if(this.time-(this.lastAttempt[lane]??-Infinity)<80)return false;this.lastAttempt[lane]=this.time;
  const n=this.notes.find(n=>n.state==='pending'&&n.lane===lane&&Math.abs(n.at-this.time)<=this.window);
  if(!n){this.combo=0;this.hp=Math.max(0,this.hp-2);this.energy=Math.max(0,this.energy-2);this.cue='OFF BEAT';if(this.hp<=0)this.status='lost';return false;} // no second score for an already consumed note
  const error=Math.abs(n.at-this.time),perfect=error<=(this.upgrades.has('timing')?75:55),great=error<=110;
  n.state='hit';this.hits++;if(perfect)this.perfects++;
  this.combo++;this.maxCombo=Math.max(this.maxCombo,this.combo);this.energy=Math.min(100,this.energy+(perfect?13:great?10:6));
  const gain=perfect?500:great?300:160;this.score+=Math.round(gain*(1+Math.min(32,this.combo)*.045));this.rivalHp=Math.max(0,this.rivalHp-(perfect?8:great?6:3));this.lastHitLane=lane;this.hitAt=this.time;
  this.cue=perfect?'PERFECT':great?'GREAT':'GOOD';return true;
 }
 power(kind:'aura'|'gold',ms:number){
  this.advance(ms);const cost=kind==='aura'?45:100;
  if(this.status!=='active'||this.energy<cost||this.rivalHp<=0)return false;
  this.energy-=cost;const damage=kind==='aura'?(this.upgrades.has('aura')?75:50):(this.upgrades.has('gold')?180:125);
  this.rivalHp=Math.max(0,this.rivalHp-damage);this.score+=kind==='aura'?1200:3000;
  this.fx=kind==='aura'?'AURA DROP':'GOLD RECORD';this.fxAt=this.time;this.cue=this.fx;return true;
 }
}
export function careerReward(b:StudioBattle,career:{chapter:number;best:number;fans:number;xp:number;level:number;maxCombo:number}){
 const won=b.status==='won',final=Math.max(0,b.score+(won?3500+career.chapter*500:500)+b.maxCombo*90),gain=Math.max(60,Math.floor(final/45));
 const xp=career.xp+gain;
 return {...career,score:final,best:Math.max(career.best,final),xp,level:Math.max(career.level,1+Math.floor(xp/2500)),fans:career.fans+(won?1200+career.chapter*350:0),chapter:career.chapter+(won&&b.mode==='campaign'?1:0),maxCombo:Math.max(career.maxCombo,b.maxCombo)};
}
