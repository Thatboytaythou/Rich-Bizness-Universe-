export const TICK=1000/60;
export type Seat=0|1;
export type FighterSeat=0|1|2|3;
export type Move='jab'|'hook'|'kick'|'guard'|'dash'|'rage'|'finisher'|'uppercut'|'sweep'|'throw';
export type Attack=Exclude<Move,'guard'|'dash'|'rage'>;
export const BOSSES=[
 {key:'green-boss',name:'GREEN BOSS',title:'Street Emperor',hp:125,rage:100,speed:10,power:13,finisher:'Empire Breaker',color:'#38ffaa',skin:'#b77d56',coat:'#14604b'},
 {key:'gold-queen',name:'GOLD QUEEN',title:'Royal Enforcer',hp:110,rage:120,speed:13,power:11,finisher:'Crown Collapse',color:'#f9ce65',skin:'#d3926d',coat:'#775020'},
 {key:'smoke-general',name:'SMOKE GENERAL',title:'Mist Commander',hp:135,rage:95,speed:8,power:15,finisher:'Cloud Execution',color:'#a2aefc',skin:'#855237',coat:'#434975'},
 {key:'vault-king',name:'VAULT KING',title:'Diamond Tyrant',hp:145,rage:90,speed:7,power:16,finisher:'Million Dollar Drop',color:'#65dcff',skin:'#b67c59',coat:'#273c6a'}
] as const;
export type Boss=typeof BOSSES[number];
export const bossFor=(key:unknown):Boss=>BOSSES.find(b=>b.key===key)??BOSSES[0];
export const ATTACKS:Record<Attack,{wind:number;recover:number;range:number;damage:number;cost:number;knock:number;stun:number}>={
 jab:{wind:90,recover:170,range:14,damage:7,cost:0,knock:1,stun:180},
 hook:{wind:180,recover:330,range:16,damage:13,cost:6,knock:3,stun:280},
 kick:{wind:150,recover:270,range:20,damage:10,cost:4,knock:4,stun:250},
 uppercut:{wind:225,recover:390,range:15,damage:15,cost:10,knock:2,stun:420},
 sweep:{wind:170,recover:310,range:18,damage:10,cost:5,knock:3,stun:320},
 throw:{wind:260,recover:520,range:11,damage:19,cost:18,knock:9,stun:570},
 finisher:{wind:360,recover:650,range:27,damage:34,cost:0,knock:8,stun:650},
};
export type Pose='idle'|'walk'|'dash'|'guard'|'hurt'|'rage'|'ko'|Attack;
export type Actor={boss:Boss;x:number;facing:1|-1;hp:number;maxHp:number;rage:number;maxRage:number;stamina:number;motion:number;guard:boolean;guardUntil:number;rageUntil:number;dashUntil:number;pose:Pose;poseAt:number;stunUntil:number;readyAt:number;attack:Attack|null;impactAt:number;buffer:Attack|null;combo:number;bestCombo:number;lastHit:number;score:number;target:FighterSeat;air:number;vy:number;downUntil:number};
export type Impact={at:number;x:number;seat:FighterSeat;kind:Attack|'block'|'miss'|'rage'|'parry'|'ko';damage:number};
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
const actor=(boss:Boss,x:number,facing:1|-1,upgrades:ReadonlySet<string>,boost=0):Actor=>{const maxHp=boss.hp+(upgrades.has('armor')?18:0)+boost,maxRage=boss.rage+(upgrades.has('rage')?25:0);return {boss,x,facing,hp:maxHp,maxHp,rage:0,maxRage,stamina:100,motion:0,guard:false,guardUntil:0,rageUntil:0,dashUntil:0,pose:'idle',poseAt:0,stunUntil:0,readyAt:0,attack:null,impactAt:0,buffer:null,combo:0,bestCombo:0,lastHit:-10000,score:0,target:0,air:0,vy:0,downUntil:0}};
export class BossDuel{
 time=0;round=1;roundWins:[number,number]=[0,0];actors:[Actor,Actor,...Actor[]];effects:Impact[]=[];end=false;winner:FighterSeat|null=null;phase:'fight'|'break'|'complete'='fight';nextRound=0;roundStart=0;cue='FIGHT';aiAt=600;lastRivalMove:Attack|null=null;repeat=0;seed=2718;aiTimers=[0,600,850,1100];eliminations:FighterSeat[]=[];
 first:Boss;second:Boss;mode:'campaign'|'boss'|'local'|'online'|'rumble';difficulty:number;chapter:number;upgrades:ReadonlySet<string>;
 constructor(first:Boss,second:Boss,mode:'campaign'|'boss'|'local'|'online'|'rumble',difficulty=2,chapter=1,upgrades:ReadonlySet<string>=new Set()){this.first=first;this.second=second;this.mode=mode;this.difficulty=difficulty;this.chapter=chapter;this.upgrades=upgrades;this.actors=[actor(first,27,1,upgrades),actor(second,73,-1,new Set(),mode==='boss'?Math.min(60,chapter*4):0)];if(mode==='rumble'){const rivals=BOSSES.filter(b=>b!==first);this.actors=[actor(first,15,1,new Set()),actor(rivals[0]!,38,-1,new Set()),actor(rivals[1]!,62,-1,new Set()),actor(rivals[2]!,85,-1,new Set())];this.cue='ROYAL RUMBLE';}}
 get seconds(){return Math.max(0,Math.ceil(((this.mode==='rumble'?120000:99000)-(this.time-this.roundStart))/1000))}
 get alive(){return this.actors.filter(a=>a.hp>0).length;}
 targetSeat(seat:FighterSeat):FighterSeat{if(this.mode!=='rumble')return (1-seat) as FighterSeat;const a=this.actors[seat]!;let result: FighterSeat=seat,d=Infinity;for(let i=0;i<this.actors.length;i++){const b=this.actors[i]!;if(i!==seat&&b.hp>0&&Math.abs(a.x-b.x)<d){d=Math.abs(a.x-b.x);result=i as FighterSeat;}}return result;}
 setMove(seat:FighterSeat,n:number){if(this.phase==='fight'&&this.actors[seat]!.hp>0)this.actors[seat]!.motion=clamp(Number.isFinite(n)?n:0,-1,1);}
 private pose(a:Actor,p:Pose){if(a.pose!==p){a.pose=p;a.poseAt=this.time;}}
 command(seat:FighterSeat,kind:Move):boolean{const a=this.actors[seat]!,target=this.targetSeat(seat),b=this.actors[target]!,t=this.time;
 if(this.end||this.phase!=='fight'||a.hp<=0||t<a.stunUntil||t<a.downUntil||a.air>4||target===seat)return false;
 if(kind==='guard'){if(a.attack||a.guard||a.stamina<10||t<a.readyAt)return false;a.guard=true;a.guardUntil=t+600;this.pose(a,'guard');return true;}
 if(kind==='dash'){if(t<a.readyAt||a.stamina<16)return false;a.stamina-=16;a.dashUntil=t+200;a.guard=false;a.readyAt=t+240;this.pose(a,'dash');return true;}
 if(kind==='rage'){if(a.rage<a.maxRage*.65||t<a.readyAt||t<a.rageUntil)return false;a.rage-=a.maxRage*.65;a.rageUntil=t+6500;a.readyAt=t+300;a.guard=false;this.pose(a,'rage');this.effect(seat,'rage',0);this.cue=a.boss.name+' OVERDRIVE';return true;}
 if(!Object.hasOwn(ATTACKS,kind))return false;
 if(t<a.readyAt||a.attack){if(kind!=='finisher'&&a.readyAt-t<=190&&a.buffer===null){a.buffer=kind;return true;}return false;}
 const p=ATTACKS[kind];if(a.stamina<8+(kind==='finisher'?16:p.cost)||kind==='finisher'&&a.rage<a.maxRage*.9)return false;
 a.stamina-=8+(kind==='finisher'?16:p.cost);if(kind==='finisher')a.rage-=a.maxRage*.9;
 a.guard=false;a.target=target;a.facing=b.x>=a.x?1:-1;a.attack=kind;a.impactAt=t+p.wind;a.readyAt=a.impactAt+p.recover;a.buffer=null;this.pose(a,kind);this.cue=kind==='finisher'?a.boss.finisher.toUpperCase():kind.toUpperCase();
 if(seat===0){this.repeat=this.lastRivalMove===kind?this.repeat+1:1;this.lastRivalMove=kind;}return true;}
 private effect(seat:FighterSeat,kind:Impact['kind'],damage:number,target?:FighterSeat){const a=this.actors[seat]!,b=this.actors[target??a.target]??a;this.effects.push({at:this.time,x:kind==='miss'||kind==='rage'?a.x:(a.x+b.x)/2,seat,kind,damage});if(this.effects.length>14)this.effects.shift();}
 private resolve(seat:FighterSeat){const a=this.actors[seat]!,b=this.actors[a.target]!,kind=a.attack;if(!kind)return;a.attack=null;const p=ATTACKS[kind],dist=Math.abs(a.x-b.x);
 if(dist>p.range||b.hp<=0||this.time<b.dashUntil||this.time<b.downUntil&&kind!=='throw'||b.air>20&&kind==='sweep'){a.combo=0;this.effect(seat,'miss',0);this.cue='OUT OF REACH';return;}
 let damage=(p.damage+a.boss.power*.32)*(this.time<a.rageUntil?1.28:1)*(seat===0&&this.upgrades.has('power')?1.10:1);if(kind==='finisher'&&seat===0&&this.upgrades.has('finisher'))damage+=8;
 if(b.guard&&this.time<=b.guardUntil&&b.stamina>=8&&kind!=='sweep'&&kind!=='throw'){const perfect=this.time-b.poseAt<=145;b.stamina=Math.max(0,b.stamina-(perfect?7:16));damage=perfect?0:damage*.25;b.rage=Math.min(b.maxRage,b.rage+(perfect?15:5));if(perfect){a.stunUntil=this.time+290;a.readyAt=Math.max(a.readyAt,a.stunUntil);a.combo=0;a.buffer=null;this.effect(seat,'parry',0);this.cue='PERFECT PARRY';return;}this.effect(seat,'block',Math.round(damage));this.cue='GUARD BLOCK';}else{if(this.time-a.lastHit>950)a.combo=0;a.combo++;a.lastHit=this.time;a.bestCombo=Math.max(a.bestCombo,a.combo);damage*=Math.min(1.18,1+Math.max(0,a.combo-1)*.035);b.stunUntil=this.time+p.stun;b.attack=null;b.buffer=null;b.guard=false;this.pose(b,'hurt');if(kind==='uppercut'){b.vy=0.23;b.air=Math.max(1,b.air);}else if(kind==='throw'||kind==='finisher'){b.air=0;b.vy=0;b.downUntil=this.time+(kind==='throw'?650:900);}else if(kind==='sweep'&&b.air<=5){b.air=0;b.vy=0;b.downUntil=this.time+480;}else if(b.air>4){b.vy=Math.max(b.vy,.10);damage*=1.12;}b.x=clamp(b.x+a.facing*p.knock,6,94);this.effect(seat,kind,Math.round(damage));this.cue=a.combo>1?a.combo+' HIT CHAIN':kind==='finisher'?a.boss.finisher.toUpperCase():'SOLID HIT';}
 damage=Math.round(damage);b.hp=Math.max(0,b.hp-damage);a.rage=Math.min(a.maxRage,a.rage+damage*.95);b.rage=Math.min(b.maxRage,b.rage+damage*.30);a.score+=damage*10+a.combo*8;if(b.hp===0){this.pose(b,'ko');b.motion=0;b.attack=null;b.buffer=null;b.guard=false;b.air=0;b.vy=0;if(this.mode==='rumble'){const eliminated=a.target;this.eliminations.push(eliminated);this.effect(seat,'ko',0,eliminated);this.cue=b.boss.name+' ELIMINATED';if(this.alive<=1)this.finishRumble(this.actors.findIndex(x=>x.hp>0) as FighterSeat);}else this.settle(seat as Seat);}}
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 private ai(seat:FighterSeat=1){const a=this.actors[seat]!,target=this.targetSeat(seat),b=this.actors[target]!,d=Math.abs(a.x-b.x),dir=b.x>a.x?1:-1;
 if(a.hp<=0||target===seat||this.time<a.stunUntil||this.time<a.downUntil||this.time<a.readyAt){a.motion=0;return;}a.motion=d>14?dir:d<9?-dir:0;
 const next=this.mode==='rumble'?this.aiTimers[seat]!:this.aiAt;if(this.time<next)return;const delay=this.time+Math.max(230,680-this.difficulty*110)+this.random()*140;if(this.mode==='rumble')this.aiTimers[seat]=delay;else this.aiAt=delay;
 if(d>24){if(d>34&&a.stamina>65&&this.random()<.55)this.command(seat,'dash');return;}
 if(b.attack&&d<22&&this.random()<.25+.13*this.difficulty){this.command(seat,b.attack==='sweep'?'dash':'guard');return;}
 if(a.rage>=a.maxRage*.9&&d<27){this.command(seat,'finisher');return;}
 if(a.rage>=a.maxRage*.65&&a.hp<a.maxHp*.55&&this.random()<.38){this.command(seat,'rage');return;}
 const picks:Attack[]=this.repeat>=3?['hook','sweep','kick']:d>15?['kick','sweep']:d<11?['jab','hook','uppercut','throw']:['jab','jab','hook','uppercut','sweep'];this.command(seat,picks[Math.floor(this.random()*picks.length)]!);}
 private settle(winner:Seat|null){if(this.phase!=='fight')return;for(const a of this.actors){a.motion=0;a.attack=null;a.buffer=null;a.guard=false;}
 if(winner!==null)this.roundWins[winner]++;if(this.roundWins.some(n=>n>=2)||this.round>=3){this.end=true;this.phase='complete';this.winner=this.roundWins[0]===this.roundWins[1]?null:this.roundWins[0]>this.roundWins[1]?0:1;this.cue=this.winner===null?'DRAW':'MATCH OVER';}else{this.phase='break';this.nextRound=this.time+2200;this.cue=winner===null?'ROUND DRAW':this.actors[winner].boss.name+' WINS ROUND';}}
 private finishRumble(winner:FighterSeat|null){this.end=true;this.phase='complete';this.winner=winner;this.cue=winner===null?'DRAW':this.actors[winner]!.boss.name+(this.alive===1?' LAST STANDING':' WINS ON HEALTH');for(const a of this.actors){a.motion=0;a.attack=null;a.buffer=null;a.guard=false;}}
 forfeit(seat:Seat){if(this.end)return;if(this.mode==='rumble'){this.finishRumble(null);this.cue='FORFEIT';return;}this.end=true;this.phase='complete';this.winner=(1-seat) as Seat;this.cue='FORFEIT';}
 tick(){if(this.end)return;this.time+=TICK;this.effects=this.effects.filter(e=>this.time-e.at<=900);if(this.phase==='break'){if(this.time>=this.nextRound){let stats=this.actors.map(a=>({score:a.score,bestCombo:a.bestCombo}));this.actors=[actor(this.first,27,1,this.upgrades),actor(this.second,73,-1,new Set(),this.mode==='boss'?Math.min(60,this.chapter*4):0)];this.actors.forEach((a,i)=>Object.assign(a,stats[i]));this.round++;this.roundStart=this.time;this.phase='fight';this.aiAt=this.time+500;this.cue='ROUND '+this.round;}return;}
 if(this.mode==='campaign'||this.mode==='boss')this.ai();else if(this.mode==='rumble')for(const seat of [1,2,3] as const)this.ai(seat);
 for(let idx=0;idx<this.actors.length;idx++){const seat=idx as FighterSeat,a=this.actors[seat]!,b=this.actors[this.targetSeat(seat)]!;if(a.hp<=0)continue;if(a.air>0||a.vy>0){a.air=Math.max(0,a.air+a.vy*TICK);a.vy-=.0009*TICK;if(a.air===0){a.vy=0;a.downUntil=Math.max(a.downUntil,this.time+160);}}if(a.guard&&this.time>a.guardUntil)a.guard=false;if(this.time-a.lastHit>950)a.combo=0;
 a.stamina=Math.min(100,a.stamina+(a.guard?.012:.055)*TICK);if(a.attack&&this.time>=a.impactAt)this.resolve(seat);if(this.phase!=='fight')return;
 if(!a.attack&&this.time>=a.readyAt&&this.time>=a.stunUntil&&a.buffer){let k=a.buffer;a.buffer=null;this.command(seat,k);}
 if(this.time<a.stunUntil||this.time<a.downUntil||a.air>4||a.attack||a.guard)continue;
 a.facing=b.x>=a.x?1:-1;const dash=this.time<a.dashUntil;let motion=dash?(a.motion||a.facing):a.motion;let speed=(a.boss.speed*.0017+.021)*(dash?3.0:1)*(this.time<a.rageUntil?1.15:1);
 let target=clamp(a.x+motion*speed*TICK,6,94);if(this.mode==='rumble'){for(const other of this.actors){if(other===a||other.hp<=0)continue;if(motion>0&&other.x>=a.x)target=Math.min(target,Math.max(a.x,other.x-6));if(motion<0&&other.x<=a.x)target=Math.max(target,Math.min(a.x,other.x+6));}}else{if(seat===0&&a.x<=b.x)target=Math.min(target,b.x-8);if(seat===1&&a.x>=b.x)target=Math.max(target,b.x+8);}a.x=target;
 if(this.time>=a.readyAt)this.pose(a,Math.abs(motion)>.1?'walk':'idle');else if(dash)this.pose(a,'dash');}
 if(this.seconds===0&&this.mode==='rumble'){const sorted=this.actors.map((a,i)=>({i:i as FighterSeat,h:a.hp/a.maxHp})).sort((a,b)=>b.h-a.h);this.finishRumble(Math.abs(sorted[0]!.h-sorted[1]!.h)<.001?null:sorted[0]!.i);return;}if(this.seconds===0){const [a,b]=this.actors;const d=a.hp/a.maxHp-b.hp/b.maxHp;this.settle(Math.abs(d)<.001?null:d>0?0:1);}}
}
