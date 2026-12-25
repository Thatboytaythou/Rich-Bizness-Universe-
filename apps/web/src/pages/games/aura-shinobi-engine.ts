// Aura Shinobi Clash is a tap-only power contest, not a strike-based fighter.
// Deterministic fixed-step simulation. Both bloodlines have exactly the same
// movement and tap admission; character selection/mastery only changes visuals.
export const SHINOBI=[
 {key:'aura-heir',name:'AURA HEIR',title:'Storm Bloodline',technique:'Celestial Burst',palette:['#7defff','#3955ff','#ecfbff'],style:'storm'},
 {key:'shadow-kage',name:'SHADOW KAGE',title:'Void Assassin',technique:'Night Fang',palette:['#bc85ff','#7433d5','#f6caff'],style:'shadow'},
 {key:'golden-ronin',name:'GOLDEN RONIN',title:'Empire Blade',technique:'Royal Impact',palette:['#fff498','#e28b15','#fffad6'],style:'gold'},
 {key:'smoke-oracle',name:'SMOKE ORACLE',title:'Mist Weaver',technique:'Phantom Cloud',palette:['#92ffd0','#168e85','#e0fff5'],style:'mist'},
] as const;
export type Shinobi=typeof SHINOBI[number];
export type Seat=0|1;
// Keep the original save keys. Old unlocks now grant visibly distinct effects,
// never a faster input budget or an advantage in an online tap contest.
export type ProgressArt='power'|'aura'|'guard'|'ultimate';
export type ShinobiPose='idle'|'dash'|'clash'|'surge'|'retreat';
export type Actor={fighter:Shinobi;x:number;y:number;facing:1|-1;pose:ShinobiPose;skill:Set<ProgressArt>};
export type Effect={kind:'seal'|'draw';seat:Seat;x:number;y:number;at:number;dir:1|-1};
export type Clash={id:number;kind:'body';readyAt:number;deadline:number;settleAt:number;taps:[number,number];lastTap:[number,number];center:number;aiNext:number};
export type Phase='approach'|'clash'|'recoil'|'complete';
export const STEP=1000/60, CLASH_READY=1000,CLASH_LENGTH=5000,CLASH_TAP_GAP=75,CLASH_ONLINE_SETTLE=800,SEALS_TO_WIN=3,CLASH_MAX_TAPS=Math.ceil(CLASH_LENGTH/CLASH_TAP_GAP);
const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n));
const fresh=(fighter:Shinobi,x:number,skill:Set<ProgressArt>):Actor=>({fighter,x,y:0,facing:x<50?1:-1,pose:'dash',skill:new Set(skill)});
export class ShinobiDuel{
 actors:[Actor,Actor];time=0;end=false;winner:Seat|null=null;cue='RUSH INTO THE CLASH';effects:Effect[]=[];
 clash:Clash|null=null;clashSerial=0;seals:[number,number]=[0,0];totalTaps:[number,number]=[0,0];bestTaps:[number,number]=[0,0];phase:Phase='approach';recoilAt=0;lastResult:Seat|null=null;
 readonly mode:'campaign'|'boss'|'local'|'online';readonly difficulty:number;readonly stage:number;readonly duration:number;readonly rng:()=>number;
 constructor(a:Shinobi,b:Shinobi,mode:'campaign'|'boss'|'local'|'online',difficulty:number,stage:number,unlocked:Set<ProgressArt>=new Set(),duration=99,rng=Math.random){this.mode=mode;this.difficulty=difficulty;this.stage=stage;this.duration=duration;this.rng=rng;this.actors=[fresh(a,22,mode==='online'?new Set():unlocked),fresh(b,78,new Set())];}
 get seconds(){return Math.max(0,Math.ceil(this.duration-this.time/1000));}
 private startClash(){if(this.end||this.clash)return;const readyAt=this.time+CLASH_READY,deadline=readyAt+CLASH_LENGTH;this.clash={id:++this.clashSerial,kind:'body',readyAt,deadline,settleAt:deadline+(this.mode==='online'?CLASH_ONLINE_SETTLE:0),taps:[0,0],lastTap:[-1000,-1000],center:50,aiNext:readyAt+140};this.phase='clash';this.cue='POWER LOCK';this.actors[0].x=42;this.actors[1].x=58;this.actors.forEach(a=>{a.pose='clash';a.y=0;});}
 tapClash(seat:Seat,id:number){const c=this.clash,t=this.time;if(!c||id!==c.id||this.end||t<c.readyAt||t>=c.deadline||t-c.lastTap[seat]<CLASH_TAP_GAP||c.taps[seat]>=CLASH_MAX_TAPS)return false;c.lastTap[seat]=t;c.taps[seat]++;return true;}
 // Unranked invite host admits cumulative, bounded tap intent. The guest has
 // no command that can directly alter seals, match result, or rewards.
 acceptGuestClash(id:number,total:number){const c=this.clash;if(this.mode!=='online'||!c||id!==c.id||this.time<c.readyAt||this.time>c.settleAt||!Number.isInteger(total)||total<0||total>CLASH_MAX_TAPS)return false;
  const limit=Math.min(CLASH_MAX_TAPS,Math.floor(Math.max(0,Math.min(CLASH_LENGTH,this.time-c.readyAt))/CLASH_TAP_GAP)+1);
  if(total<=c.taps[1])return false;c.taps[1]=Math.min(total,limit);return true;}
 private complete(winner:Seat|null){this.end=true;this.winner=winner;this.phase='complete';this.clash=null;this.cue=winner===null?'MATCH DRAW':this.actors[winner].fighter.name+' WINS THE DUEL';this.actors.forEach((a,i)=>a.pose=winner===i?'surge':'idle');}
 private resolve(){const c=this.clash;if(!c)return;const [a,b]=this.actors;
  const delta=c.taps[0]-c.taps[1],winner:Seat|null=delta===0?null:delta>0?0:1;this.lastResult=winner;this.clash=null;
  for(const i of [0,1] as const){this.totalTaps[i]+=c.taps[i];this.bestTaps[i]=Math.max(this.bestTaps[i],c.taps[i]);}
  if(winner!==null){this.seals[winner]++;const victor=this.actors[winner],rival=this.actors[(1-winner) as Seat];victor.pose='surge';rival.pose='retreat';this.effects.push({kind:'seal',seat:winner,x:50,y:0,at:this.time,dir:victor.facing});this.cue=victor.fighter.name+' CLAIMS A SEAL';}
  else{a.pose=b.pose='retreat';this.effects.push({kind:'draw',seat:0,x:50,y:0,at:this.time,dir:1});this.cue='EVEN POWER · CLASH AGAIN';}
  if(winner!==null&&this.seals[winner]>=SEALS_TO_WIN){this.complete(winner);return;}
  this.phase='recoil';this.recoilAt=this.time;}
 tick(dt=STEP){if(this.end)return;dt=clamp(dt,0,STEP);this.time+=dt;this.effects=this.effects.filter(e=>e.at+900>this.time);
  if(this.clash){const c=this.clash;
   if((this.mode==='campaign'||this.mode==='boss')&&this.time>=c.readyAt&&this.time<c.deadline&&this.time>=c.aiNext){this.tapClash(1,c.id);const pace=this.difficulty===1?340:this.difficulty===2?215:135;c.aiNext=this.time+pace+this.rng()*65;}
   if(this.time>=c.settleAt)this.resolve();
   if(this.end)return;
  }else if(this.phase==='approach'){
   // Both fighters visibly charge toward contact; idle thumb input is unnecessary.
   const [a,b]=this.actors;a.x=Math.min(42,a.x+dt*.043);b.x=Math.max(58,b.x-dt*.043);if(a.x>=42&&b.x<=58&&this.duration*1000-this.time>=CLASH_READY+CLASH_LENGTH+(this.mode==='online'?CLASH_ONLINE_SETTLE:0))this.startClash();
  }else if(this.phase==='recoil'){
   const t=clamp((this.time-this.recoilAt)/850,0,1),[a,b]=this.actors,shift=20*Math.sin(t*Math.PI*.5);a.x=42-shift;b.x=58+shift;
   if(t>=1){this.phase='approach';this.cue='NEXT POWER LOCK';a.pose=b.pose='dash';}
  }
  if(this.time>=this.duration*1000&&!this.clash&&!this.end)this.complete(this.seals[0]===this.seals[1]?null:this.seals[0]>this.seals[1]?0:1);
 }
}
