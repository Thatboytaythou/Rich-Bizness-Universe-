export type ShinobiAction = 'light' | 'heavy' | 'guard' | 'dash' | 'technique' | 'jump';
type Move = 'light' | 'heavy' | 'technique';
type Fighter = {hp:number;aura:number;speed:number;power:number};
type Body = {x:number;y:number;vy:number;hp:number;energy:number;guardUntil:number;lockUntil:number;
 dashUntil:number;dashReady:number;facing:number;stun:number;pending:{move:Move;due:number}|null;pose:string;kit:Fighter};
type Bolt = {owner:0|1;x:number;y:number;vx:number;expires:number};
export type ShinobiRound = {a:Body;b:Body;t:number;bolt:Bolt|null;nextRival:number;rivalBeat:number;result:''|'Victory'|'Defeat'|'Draw';cue:string;read:string};
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const moves={light:{wind:95,rest:145,reach:12,mult:.38,base:6,cost:0},
 heavy:{wind:245,rest:225,reach:17,mult:.55,base:12,cost:12},
 technique:{wind:285,rest:245,reach:0,mult:.55,base:17,cost:30}};
const body=(kit:Fighter,x:number,facing:number):Body=>({x,y:0,vy:0,hp:kit.hp,energy:Math.min(kit.aura,64),guardUntil:0,lockUntil:0,dashUntil:0,dashReady:0,facing,stun:0,pending:null,pose:'idle',kit});
export function createShinobiRound(a:Fighter,b:Fighter):ShinobiRound {
 return {a:body(a,23,1),b:body(b,77,-1),t:0,bolt:null,nextRival:520,rivalBeat:0,result:'',cue:'Move in or charge an Aura shot.',read:''};
}
export function triggerShinobi(s:ShinobiRound,side:0|1,act:ShinobiAction,axis=0) {
 const f=side?s.b:s.a,g=side?s.a:s.b;
 if(s.result||f.stun>s.t||f.lockUntil>s.t) return false;
 if(act==='jump'){
  if(f.y>0||f.vy>0)return false;
  f.vy=86;f.pose='jump';if(!side)s.cue='Leap';return true;
 }
 if(act==='guard'){
  f.guardUntil=s.t+270;f.lockUntil=s.t+360;f.pose='guard';if(!side)s.cue='Guard up';return true;
 }
 if(act==='dash'){
  if(f.dashReady>s.t||f.y>0)return false;
  f.facing=Math.sign(axis)||Math.sign(g.x-f.x)||f.facing;
  f.dashUntil=s.t+132;f.dashReady=s.t+620;f.lockUntil=s.t+180;f.pose='dash';
  if(!side)s.cue='Shadow step';return true;
 }
 const move=moves[act];
 if(f.energy<move.cost){if(!side)s.cue='Not enough Aura';return false;}
 if(act==='technique'&&s.bolt){if(!side)s.cue='Wait for the current shot';return false;}
 f.facing=Math.sign(g.x-f.x)||f.facing;
 f.energy-=move.cost;f.pending={move:act,due:s.t+move.wind};f.lockUntil=s.t+move.wind+move.rest;f.pose='wind';
 if(side)s.read=act==='technique'?'Aura shot incoming':act==='heavy'?'Rival heavy incoming':'Rival strike incoming';
 else s.cue=act==='light'?'Quick strike windup':act==='heavy'?'Heavy slash windup':'Charging Aura shot';
 return true;
}
function impact(s:ShinobiRound,side:0|1,act:Move){
 const f=side?s.b:s.a,g=side?s.a:s.b,move=moves[act],guarded=g.guardUntil>s.t;
 const n=Math.round((move.base+f.kit.power*move.mult)*(guarded?.22:1));
 g.hp=Math.max(0,g.hp-n);
 if(!guarded){
  g.stun=s.t+(act==='light'?145:210);g.pending=null;g.guardUntil=0;g.dashUntil=0;
  g.pose='hit';g.x=clamp(g.x+f.facing*(act==='light'?2:4),7,93);
  if(!side)s.read='';
 }
 if(act==='light'&&!guarded)f.energy=Math.min(f.kit.aura,f.energy+7);
 s.cue=guarded?'Blocked · reduced damage':side?'Rival hit':act==='technique'?'Aura shot hit':'Clean hit';
}
function approach(f:Body,axis:number,now:number,dt:number){
 if(f.stun<=now){
  if(f.dashUntil>now) f.x=clamp(f.x+f.facing*113*dt/1000,7,93);
  else if(f.lockUntil<=now){
   f.x=clamp(f.x+axis*(22+f.kit.speed*.65)*dt/1000,7,93);
   f.pose=f.y>0?'jump':axis?'walk':'idle';
  }
 }
 if(f.vy||f.y){
  f.y=Math.max(0,f.y+f.vy*dt/1000);f.vy=f.y>0?f.vy-235*dt/1000:0;
 }
}
function resolve(s:ShinobiRound,side:0|1){
 const f=side?s.b:s.a,g=side?s.a:s.b,active=f.pending;
 if(!active||active.due>s.t)return;
 f.pending=null;
 if(side)s.read='';
 if(f.stun>s.t)return;
 f.pose=active.move;
 if(active.move==='technique'){
  if(!s.bolt)s.bolt={owner:side,x:f.x+f.facing*4,y:f.y+2,vx:f.facing*99,expires:s.t+960};
  return;
 }
 const dx=g.x-f.x;
 if(Math.abs(dx)>moves[active.move].reach||dx*f.facing<0||Math.abs(g.y-f.y)>7){
  if(!side)s.cue='Out of reach';
  else s.read='Rival missed · counter now';
  return;
 }
 impact(s,side,active.move);
}
export function stepShinobi(s:ShinobiRound,dt:number,input:number,difficulty=2){
 if(s.result||!Number.isFinite(dt)||dt<=0)return;
 const ms=Math.min(40,dt);s.t+=ms;
 const gap=s.b.x-s.a.x,dist=Math.abs(gap);
 if(s.t>=s.nextRival&&s.b.lockUntil<=s.t&&s.b.stun<=s.t){
  const pattern = ['heavy','light','guard','technique'] as const;
  const choice=pattern[s.rivalBeat%pattern.length]!;
  if(dist<=18||choice==='technique'&&dist<=55){
   const mode=choice==='technique'&&s.b.energy<30?'light':choice;
   if(triggerShinobi(s,1,mode)){s.rivalBeat++;s.nextRival=s.t+(difficulty===1?1120:difficulty===3?620:825);}
  }
 }
 approach(s.a,clamp(Number.isFinite(input)?input:0,-1,1),s.t,ms);
 approach(s.b,dist>12?-Math.sign(gap)*(.64+difficulty*.11):0,s.t,ms);
 if(Math.abs(s.b.x-s.a.x)<7||gap*(s.b.x-s.a.x)<0){
  const direction=Math.sign(gap)||1,mid=clamp((s.a.x+s.b.x)/2,10.5,89.5);
  s.a.x=mid-direction*3.5;s.b.x=mid+direction*3.5;
 }
 if(s.a.lockUntil<=s.t)s.a.facing=Math.sign(s.b.x-s.a.x)||s.a.facing;
 if(s.b.lockUntil<=s.t)s.b.facing=Math.sign(s.a.x-s.b.x)||s.b.facing;
 resolve(s,0);if(s.b.hp>0)resolve(s,1);
 if(s.bolt){
  const bolt=s.bolt,target=bolt.owner?s.a:s.b, next=bolt.x+bolt.vx*ms/1000;
  const inPath=target.x>=Math.min(bolt.x,next)-2&&target.x<=Math.max(bolt.x,next)+2;
  if(inPath&&Math.abs(bolt.y-target.y)<8){impact(s,bolt.owner,'technique');s.bolt=null;}
  else if(next<0||next>100||s.t>=bolt.expires)s.bolt=null;
  else bolt.x=next;
 }
 for(const f of [s.a,s.b])f.energy=Math.min(f.kit.aura,f.energy+ms*.003);
 if(!s.a.hp||!s.b.hp||s.t>=60000){
  const diff=s.a.hp/s.a.kit.hp-s.b.hp/s.b.kit.hp;
  s.result=diff>.001?'Victory':diff<-.001?'Defeat':'Draw';s.read='';s.cue=s.result+' · rematch available';
 }
}
