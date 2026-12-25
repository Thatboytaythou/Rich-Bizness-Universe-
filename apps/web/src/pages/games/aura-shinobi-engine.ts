// Aura Shinobi's own deterministic, frame-independent combat engine.
export const SHINOBI = [
 {key:'aura-heir',name:'AURA HEIR',title:'Storm Bloodline',hp:115,aura:120,speed:10,power:12,technique:'Celestial Burst',palette:['#7defff','#3955ff','#ecfbff'],style:'storm'},
 {key:'shadow-kage',name:'SHADOW KAGE',title:'Void Assassin',hp:100,aura:135,speed:13,power:10,technique:'Night Fang',palette:['#bc85ff','#7433d5','#f6caff'],style:'shadow'},
 {key:'golden-ronin',name:'GOLDEN RONIN',title:'Empire Blade',hp:130,aura:95,speed:8,power:14,technique:'Royal Impact',palette:['#fff498','#e28b15','#fffad6'],style:'gold'},
 {key:'smoke-oracle',name:'SMOKE ORACLE',title:'Mist Weaver',hp:105,aura:145,speed:11,power:9,technique:'Phantom Cloud',palette:['#92ffd0','#168e85','#e0fff5'],style:'mist'},
] as const;
export type Shinobi=typeof SHINOBI[number];
export const ARTS={light:{name:'Jab',wind:72,active:92,end:155,range:13,cost:0,damage:7,height:'high'},heavy:{name:'Rising fist',wind:205,active:95,end:250,range:17,cost:9,damage:17,height:'high'},low:{name:'Sweep kick',wind:138,active:105,end:190,range:16,cost:0,damage:10,height:'low'},kick:{name:'Aerial kick',wind:122,active:145,end:190,range:19,cost:6,damage:12,height:'high'},technique:{name:'Technique',wind:320,active:180,end:390,range:65,cost:35,damage:24,height:'power'},ultimate:{name:'Ultimate',wind:405,active:150,end:500,range:46,cost:60,damage:35,height:'power'}} as const;
export type Art=keyof typeof ARTS;
type ArtSpec={name:string;wind:number;active:number;end:number;range:number;cost:number;damage:number;height:'high'|'low'|'power'};
export function artSpec(fighter:Shinobi,art:Art):ArtSpec{const base=ARTS[art];if(art!=='technique')return base;switch(fighter.style){case 'storm':return {...base,wind:230,range:72,end:290,damage:21};case 'shadow':return {...base,wind:180,range:43,end:240,damage:26};case 'gold':return {...base,wind:420,range:42,end:420,damage:34};case 'mist':return {...base,wind:310,range:62,end:350,damage:19};}}
export type Command=Art|'guard'|'dash'|'jump'|'crouch'|'left'|'right';
export type Seat=0|1;
export type ProgressArt='power'|'aura'|'guard'|'ultimate';
export type ShinobiPose='idle'|'walk'|'air'|'crouch'|'guard'|'dash'|'hurt'|'clash'|Art;
export type Actor={fighter:Shinobi; x:number;y:number;vx:number;vy:number;facing:1|-1;hp:number;maxHp:number;aura:number;maxAura:number;move:number;guardUntil:number;guardSince:number;crouchUntil:number;dashUntil:number;hurtUntil:number;combo:number;bestCombo:number;lastHit:number;score:number;attack:{art:Art;at:number;resolved:boolean;dir:1|-1}|null;buffer:Art|null;pose:ShinobiPose;skill:Set<ProgressArt>};
export type Effect={kind:'cast'|'hit'|'guard'|'perfect'|'miss'|'dash'|'jump'|'clash';seat:Seat;art?:Art|undefined;x:number;y:number;at:number;dir:1|-1;amount?:number|undefined};
export const STEP=1000/60;
export const CLASH_READY=900,CLASH_LENGTH=3600,CLASH_TAP_GAP=75,CLASH_ONLINE_SETTLE=650;
export type Clash={id:number;kind:'body'|'aura';readyAt:number;deadline:number;settleAt:number;taps:[number,number];lastTap:[number,number];center:number;aiNext:number};
export const CLASH_MAX_TAPS=Math.floor(CLASH_LENGTH/CLASH_TAP_GAP)+1;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export const isArt=(v:string):v is Art=>Object.hasOwn(ARTS,v);
export const isCommand=(v:string):v is Command=>isArt(v)||['guard','dash','jump','crouch','left','right'].includes(v);
const fresh=(fighter:Shinobi,x:number,skills:Set<ProgressArt>,boss=0):Actor=>{
 const maxHp=fighter.hp+(skills.has('power')?8:0)+boss,maxAura=fighter.aura+(skills.has('aura')?18:0);
 return {fighter,x,y:0,vx:0,vy:0,facing:x<50?1:-1,hp:maxHp,maxHp,aura:maxAura,maxAura,move:0,guardUntil:0,guardSince:-1000,crouchUntil:0,dashUntil:0,hurtUntil:0,combo:0,bestCombo:0,lastHit:-1000,score:0,attack:null,buffer:null,pose:'idle',skill:new Set(skills)};
};
export class ShinobiDuel {
 actors:[Actor,Actor]; time=0; end=false; winner:Seat|null=null; cue='FIGHT'; effects:Effect[]=[]; aiAt=0;clash:Clash|null=null;clashSerial=0;clashCooldownUntil=0;
 readonly mode:'campaign'|'boss'|'local'|'online';readonly difficulty:number;readonly stage:number;readonly duration:number;readonly rng:()=>number;
 constructor(a:Shinobi,b:Shinobi,mode:'campaign'|'boss'|'local'|'online',difficulty:number,stage:number,unlocked:Set<ProgressArt>=new Set(),duration=99,rng=Math.random){this.mode=mode;this.difficulty=difficulty;this.stage=stage;this.duration=duration;this.rng=rng;this.actors=[fresh(a,24,mode==='online'?new Set():unlocked),fresh(b,76,new Set(),mode==='boss'?stage*18:0)];}
 get seconds(){return Math.max(0,Math.ceil(this.duration-this.time/1000));}
 move(seat:Seat,axis:number){const a=this.actors[seat];if(this.clash){a.move=0;return;}a.move=Number.isFinite(axis)?clamp(axis,-1,1):0;}
 emit(kind:Effect['kind'],seat:Seat,art?:Art,target?:Actor,amount?:number){const a=target??this.actors[seat];this.effects.push({kind,seat,art,x:a.x,y:a.y,at:this.time,dir:this.actors[seat].facing,amount});if(this.effects.length>44)this.effects.shift();}
 command(seat:Seat,command:Command){if(this.end||this.clash)return false;const a=this.actors[seat],b=this.actors[1-seat as Seat],t=this.time;
  if(command==='left'||command==='right'){this.move(seat,command==='left'?-1:1);return true}
  if(a.hurtUntil>t)return false;
  if(command==='guard'){if(a.attack)return false;if(a.guardUntil<=t){a.guardSince=t;a.guardUntil=t+670;}a.pose='guard';return true;}
  if(command==='crouch'){if(a.attack||a.y>1)return false;a.crouchUntil=t+650;a.pose='crouch';return true;}
  if(command==='jump'){if(a.attack||a.y>0.2||a.guardUntil>t)return false;a.vy=55;a.y=.1;this.emit('jump',seat);return true;}
  if(command==='dash'){if(a.attack||a.dashUntil>t||a.aura<6)return false;a.aura-=6;a.dashUntil=t+180;a.vx=(a.move?Math.sign(a.move):Math.sign(b.x-a.x)||a.facing)*95;a.pose='dash';this.emit('dash',seat);return true;}
  if(!isArt(command)||(command==='ultimate'&&!a.skill.has('ultimate')&&this.mode!=='online'&&seat===0))return false;
  const art=artSpec(a.fighter,command);if(a.attack){if(a.attack.resolved&&t-a.attack.at>=artSpec(a.fighter,a.attack.art).wind&&t-a.attack.at<=artSpec(a.fighter,a.attack.art).wind+artSpec(a.fighter,a.attack.art).active+artSpec(a.fighter,a.attack.art).end&&!a.buffer)a.buffer=command;return false;}
  if(a.aura<art.cost){this.cue='BUILD AURA';return false;}
  a.aura-=art.cost;a.guardUntil=t;a.crouchUntil=t;a.attack={art:command,at:t,resolved:false,dir:a.facing};a.pose=command;this.cue=command==='technique'?a.fighter.technique.toUpperCase():art.name.toUpperCase();if(art.height==='power')this.emit('cast',seat,command);
  return true;
 }
 private beginClash(kind:Clash['kind']){
  if(this.clash||this.end||this.time<this.clashCooldownUntil||this.duration*1000-this.time<CLASH_READY+CLASH_LENGTH+(this.mode==='online'?CLASH_ONLINE_SETTLE:0)+100)return false;
  const [a,b]=this.actors,center=clamp((a.x+b.x)/2,19,81);
  const sign=a.x<=b.x?1:-1;a.x=center-8*sign;b.x=center+8*sign;a.facing=sign;b.facing=sign===1?-1:1;
  // Consume the two committed actions, not a second invisible hit after the duel.
  for(const f of this.actors){f.move=0;f.vx=0;f.vy=0;f.y=0;f.attack=null;f.buffer=null;f.guardUntil=0;f.crouchUntil=0;f.dashUntil=0;f.hurtUntil=0;f.pose='clash';f.combo=0;}
  this.effects=[];const readyAt=this.time+CLASH_READY,deadline=readyAt+CLASH_LENGTH;
  this.clash={id:++this.clashSerial,kind,readyAt,deadline,settleAt:deadline+(this.mode==='online'?CLASH_ONLINE_SETTLE:0),taps:[0,0],lastTap:[-1000,-1000],center,aiNext:readyAt+160};
  this.cue=kind==='body'?'COLLISION CLASH':'AURA CLASH';return true;
 }
 tapClash(seat:Seat,id:number){const c=this.clash,t=this.time;if(!c||id!==c.id||this.end||t<c.readyAt||t>=c.deadline||t-c.lastTap[seat]<CLASH_TAP_GAP||c.taps[seat]>=CLASH_MAX_TAPS)return false;c.lastTap[seat]=t;c.taps[seat]++;return true;}
 // Unranked guest sends monotonic cumulative intent, never scores/damage.
 // The host caps a burst by elapsed authorized clash time to tolerate batching.
 acceptGuestClash(id:number,total:number){const c=this.clash;if(this.mode!=='online'||!c||id!==c.id||this.time<c.readyAt||this.time>c.settleAt||!Number.isInteger(total)||total<0||total>CLASH_MAX_TAPS)return false;
  const limit=Math.min(CLASH_MAX_TAPS,Math.floor(Math.max(0,Math.min(CLASH_LENGTH,this.time-c.readyAt))/CLASH_TAP_GAP)+1);
  if(total<=c.taps[1])return false;c.taps[1]=Math.min(total,limit);return true;}
 private resolveClash(){const c=this.clash;if(!c)return;const [a,b]=this.actors,delta=c.taps[0]-c.taps[1],champ:Seat|null=delta===0?null:delta>0?0:1;
  this.clash=null;this.clashCooldownUntil=this.time+1550;
  const order=a.x<=b.x?1:-1;a.x=clamp(c.center-18*order,7,93);b.x=clamp(c.center+18*order,7,93);
  for(const f of this.actors){f.move=0;f.vx=0;f.attack=null;f.buffer=null;f.pose='idle';}
  if(champ===null){this.cue='CLASH DRAW';this.emit('clash',0,undefined,a,0);this.emit('clash',1,undefined,b,0);return;}
  const victor=this.actors[champ],loser=this.actors[(1-champ) as Seat],damage=Math.min(38,18+Math.abs(delta)*2);
  loser.hp=Math.max(0,loser.hp-damage);loser.hurtUntil=this.time+420;loser.vx=victor.facing*42;loser.y=.3;loser.vy=24;loser.pose='hurt';
  victor.aura=Math.min(victor.maxAura,victor.aura+10);victor.score+=damage*15;victor.combo=1;victor.lastHit=this.time;victor.bestCombo=Math.max(victor.bestCombo,1);
  this.cue=victor.fighter.name+' WINS CLASH';this.emit('clash',champ,undefined,loser,damage);
 }
 private advanceClash(){const c=this.clash;if(!c)return;
  if((this.mode==='campaign'||this.mode==='boss')&&this.time>=c.readyAt&&this.time<c.deadline&&this.time>=c.aiNext){this.tapClash(1,c.id);c.aiNext=this.time+(this.difficulty===1?310:this.difficulty===2?205:137)+this.rng()*72;}
  if(this.time>=c.settleAt)this.resolveClash();
 }
 private checkEnd(){const [a,b]=this.actors;if(a.hp<=0||b.hp<=0||this.time>=this.duration*1000){this.end=true;const p=a.hp/a.maxHp,q=b.hp/b.maxHp;this.winner=Math.abs(p-q)<.0001?null:p>q?0:1;this.cue=this.winner===null?'DRAW':this.winner===0?'VICTORY':'RIVAL WINS';}}
 private resolve(seat:Seat){const a=this.actors[seat],b=this.actors[1-seat as Seat],attack=a.attack;if(!attack||attack.resolved)return;attack.resolved=true;
  const art=artSpec(a.fighter,attack.art),power=art.height==='power',forward=(b.x-a.x)*attack.dir;
  const reach=art.range,vertical=attack.art==='technique'&&a.fighter.style==='mist'?40:power?27:attack.art==='kick'?20:11;
  const dodged=b.dashUntil>this.time&&power===false&&Math.abs(b.vx)>65;
  const lowAir=art.height==='low'&&b.y>4,ducked=art.height==='high'&&b.crouchUntil>this.time&&b.y<1&&a.y<2;
  if(forward<0||forward>reach||Math.abs(a.y-b.y)>vertical||lowAir||ducked||dodged){a.combo=0;this.cue=ducked?'DUCKED':dodged?'DODGED':'OUT OF REACH';this.emit('miss',seat,attack.art);return;}
  const guarding=b.guardUntil>this.time,perfect=guarding&&this.time-b.guardSince<=155;
  let damage=Math.round(art.damage+a.fighter.power*.31+(a.skill.has('power')?3:0)+(power?5:0));
  if(a.lastHit+1350<this.time)a.combo=0;
  if(guarding){const breakGuard=attack.art==='ultimate'||(a.fighter.style==='gold'&&attack.art==='technique');
    if(!breakGuard){damage=perfect?0:Math.max(1,Math.round(damage*(b.skill.has('guard')?.16:.25)));a.combo=0;b.aura=clamp(b.aura+(perfect?10:3),0,b.maxAura);this.cue=perfect?'PERFECT GUARD':'GUARD';this.emit(perfect?'perfect':'guard',seat,attack.art,b,damage);b.hp=Math.max(0,b.hp-damage);if(perfect){a.hurtUntil=this.time+230;a.attack=null;}return;}
    b.guardUntil=this.time;damage=Math.round(damage*.75);this.cue='GUARD BREAK';
  }
  a.combo++;a.bestCombo=Math.max(a.combo,a.bestCombo);a.lastHit=this.time;a.score+=damage*Math.min(5,a.combo)*10;
  a.aura=clamp(a.aura+(power?0:3),0,a.maxAura);b.hp=Math.max(0,b.hp-damage);b.hurtUntil=this.time+(attack.art==='technique'&&a.fighter.style==='mist'?420:power?285:attack.art==='heavy'?205:145);b.attack=null;b.buffer=null;
  b.vx=attack.dir*(attack.art==='technique'&&a.fighter.style==='gold'?45:power?30:attack.art==='heavy'?22:9);
  if(attack.art==='heavy'||attack.art==='ultimate'||attack.art==='technique'&&a.fighter.style==='gold'){b.vy=attack.art==='ultimate'?47:32;b.y=Math.max(b.y,.2);}
  this.cue=(guarding?'GUARD BREAK':a.combo>1?a.combo+' HIT COMBO':art.name.toUpperCase()+' HIT');this.emit('hit',seat,attack.art,b,damage);
 }
 private ai(){const a=this.actors[1],b=this.actors[0],distance=Math.abs(a.x-b.x),direction=Math.sign(b.x-a.x);if(a.hurtUntil>this.time)return;
  if(a.attack){this.move(1,0);return;}this.move(1,distance>14?direction:0);if(this.time<this.aiAt)return;
  this.aiAt=this.time+(this.difficulty===1?680:this.difficulty===2?460:300)+this.rng()*240;
  const r=this.rng();
  if(b.attack&&!b.attack.resolved&&distance<30&&r<.46+this.difficulty*.10){this.command(1,b.attack.art==='low'?'jump':r<.17?'crouch':'guard');return;}
  if(distance>23){if(a.aura>=35&&distance<64&&r<.24)this.command(1,'technique');else if(r<.5)this.command(1,'dash');return;}
  if(b.guardUntil>this.time&&a.aura>=60&&this.difficulty>=2)this.command(1,'ultimate');
  else if(b.y>4)this.command(1,'kick');else this.command(1,r<.33?'light':r<.60?'low':r<.86?'heavy':'technique');
 }
 tick(dt=STEP){if(this.end)return;dt=clamp(dt,0,STEP);this.time+=dt;const t=this.time,sec=dt/1000;
  if(this.clash){this.advanceClash();this.effects=this.effects.filter(e=>e.at+820>t);if(!this.clash)this.checkEnd();return;}
  if(this.mode==='campaign'||this.mode==='boss')this.ai();
  const [left,right]=this.actors;
  const power=(a:Actor)=>a.attack&&!a.attack.resolved&&artSpec(a.fighter,a.attack.art).height==='power';
  if(power(left)&&power(right)&&Math.abs(left.x-right.x)<=Math.min(artSpec(left.fighter,left.attack!.art).range+artSpec(right.fighter,right.attack!.art).range,82)&&Math.abs(left.y-right.y)<13&&left.attack!.dir===-right.attack!.dir&&(right.x-left.x)*left.attack!.dir>0&&this.beginClash('aura'))return;
  for(const [i,a] of this.actors.entries()){const other=this.actors[1-i]!;if(!a.attack)a.facing=a.x<=other.x?1:-1;
   if(a.dashUntil<=t&&a.hurtUntil<=t){const target=a.attack||a.guardUntil>t||a.crouchUntil>t?0:a.move*(a.fighter.speed*2.5+5);a.vx+=(target-a.vx)*Math.min(1,sec*15);}
   a.x=clamp(a.x+a.vx*sec,7,93);if(a.y>0||a.vy>0){a.y=Math.max(0,a.y+a.vy*sec);a.vy-=105*sec;if(a.y===0)a.vy=0;}
   a.aura=clamp(a.aura+sec*5,0,a.maxAura);if(a.lastHit+1350<t)a.combo=0;
   if(a.attack){const spec=artSpec(a.fighter,a.attack.art);if(t-a.attack.at>=spec.wind)this.resolve(i as Seat);
    if(a.attack&&t-a.attack.at>=spec.wind+spec.active+spec.end){a.attack=null;const next=a.buffer;a.buffer=null;if(next)this.command(i as Seat,next);}
   }
   a.pose=a.hurtUntil>t?'hurt':a.attack?a.attack.art:a.guardUntil>t?'guard':a.crouchUntil>t?'crouch':a.dashUntil>t?'dash':a.y>0.1?'air':Math.abs(a.vx)>1?'walk':'idle';
  }
  // Capsule separation is shared by both seats. They may cross only above each other.
  const [a,b]=this.actors,delta=b.x-a.x;
  const direction=delta>=0?1:-1,mutual=a.move*direction>.35&&b.move*direction<-.35,rush=(a.dashUntil>t&&a.vx*direction>25)||(b.dashUntil>t&&b.vx*direction<-25);
  if(Math.abs(delta)<=10&&Math.abs(a.y-b.y)<5&&!a.attack&&!b.attack&&a.hurtUntil<=t&&b.hurtUntil<=t&&(mutual||rush)&&this.beginClash('body'))return;
  if(Math.abs(delta)<8&&Math.abs(a.y-b.y)<7){const d=delta>=0?1:-1,mid=clamp((a.x+b.x)/2,11,89);a.x=mid-4*d;b.x=mid+4*d;}
  this.effects=this.effects.filter(e=>e.at+820>t);
  this.checkEnd();
 }
}
