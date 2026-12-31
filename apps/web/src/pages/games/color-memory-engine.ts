export type ColorIndex=0|1|2|3;
export type MemoryLevel='family'|'arcade'|'elite';
export type MemoryRule='classic'|'reverse'|'shift';
export type Seat={id:string;score:number;perfect:number;streak:number;bestStreak:number;bot?:boolean};
export type MemoryState={capacity:number;rounds:number;level:MemoryLevel;rule?:MemoryRule;seats:Seat[];round:number;turn:number;phase:'lobby'|'ready'|'watch'|'complete';pattern:ColorIndex[];revealAt:number;inputAt:number;deadline:number;readyDeadline:number;last:string;online:boolean};
export const MEMORY_TIMING={family:820,arcade:620,elite:450} as const;
export const validColor=(n:unknown):n is ColorIndex=>Number.isInteger(n)&&Number(n)>=0&&Number(n)<4;
export const validLevel=(x:unknown):x is MemoryLevel=>x==='family'||x==='arcade'||x==='elite';
export const validCapacity=(x:unknown)=>x===2||x===3||x===4;
export const validRounds=(x:unknown)=>x===5||x===8||x===12;
export const validRule=(x:unknown):x is MemoryRule=>x==='classic'||x==='reverse'||x==='shift';
export function expectedPattern(pattern:ColorIndex[],rule:MemoryRule='classic'):ColorIndex[]{return rule==='reverse'?[...pattern].reverse():rule==='shift'?pattern.map(c=>((c+1)%4) as ColorIndex):[...pattern];}
export function newMemory(id:string,capacity:number,rounds:number,level:MemoryLevel,online:boolean,rule:MemoryRule='classic',bots=false):MemoryState{
 if(!validCapacity(capacity)||!validRounds(rounds)||!validLevel(level)||!validRule(rule))throw Error('invalid_settings');
 return {capacity,rounds,level,rule,seats:Array.from({length:online?1:capacity},(_,i)=>({id:online?id:'local-'+i,score:0,perfect:0,streak:0,bestStreak:0,bot:!online&&bots&&i>0})),round:1,turn:0,phase:'lobby',pattern:[],revealAt:0,inputAt:0,deadline:0,readyDeadline:0,last:'',online};
}
export const lengthFor=(round:number)=>Math.min(15,round+2);
export const intervalFor=(s:Pick<MemoryState,'level'|'round'>)=>Math.max(300,MEMORY_TIMING[s.level]-Math.floor((s.round-1)/2)*35);
const ready=(s:MemoryState,now:number)=>{s.phase='ready';s.pattern=[];s.revealAt=s.inputAt=s.deadline=0;s.readyDeadline=s.online?now+25000:0;};
function advance(s:MemoryState,now:number,message:string){
 s.last=message;
 if(++s.turn>=s.seats.length){s.turn=0;if(s.round>=s.rounds){s.phase='complete';s.pattern=[];s.readyDeadline=0;return;}s.round++;}
 ready(s,now);
}
export function memoryAction(previous:MemoryState,id:string,action:string,now:number,random:()=>number,inputs:unknown=null):MemoryState{
 const s=structuredClone(previous);
 const seat=s.seats.findIndex(p=>p.id===id);
 if(action==='join'){
  if(seat>=0)return s;
  if(!s.online||s.phase!=='lobby'||s.seats.length>=s.capacity)throw Error('room_unavailable');
  s.seats.push({id,score:0,perfect:0,streak:0,bestStreak:0});return s;
 }
 if(seat<0)throw Error('room_unavailable');
 if(action==='read'){
  if(s.phase==='watch'&&now>=s.deadline){s.seats[s.turn]!.streak=0;advance(s,now,'Time expired for Player '+(s.turn+1)+'.');}
  else if(s.phase==='ready'&&s.readyDeadline&&now>=s.readyDeadline){s.seats[s.turn]!.streak=0;advance(s,now,'Player '+(s.turn+1)+' skipped an inactive turn.');}
  return s;
 }
 if(action==='start'||action==='rematch'){
  if(seat!==0||s.seats.length<2||(action==='start'?s.phase!=='lobby':s.phase!=='complete'))throw Error('not_available');
  s.round=1;s.turn=0;s.last='';s.seats.forEach(p=>{p.score=0;p.perfect=0;p.streak=0;p.bestStreak=0;});ready(s,now);return s;
 }
 if(seat!==s.turn)throw Error('not_your_turn');
 if(action==='watch'){
  if(s.phase!=='ready'||(s.readyDeadline&&now>=s.readyDeadline))throw Error('not_ready');
  s.pattern=Array.from({length:lengthFor(s.round)},()=>Math.min(3,Math.floor(random()*4)) as ColorIndex);
  s.phase='watch';s.revealAt=now+(s.online?1750:350);s.inputAt=s.revealAt+s.pattern.length*intervalFor(s)+250;
  s.deadline=s.inputAt+(s.level==='family'?19000:s.level==='arcade'?15000:12000);return s;
 }
 if(action!=='submit'||s.phase!=='watch'||now<s.inputAt||now>=s.deadline||!Array.isArray(inputs)||!inputs.length||inputs.length>s.pattern.length||!inputs.every(validColor))throw Error('invalid_attempt');
 const answer=expectedPattern(s.pattern,s.rule);
 let matched=0;while(matched<inputs.length&&inputs[matched]===answer[matched])matched++;
 if(matched===inputs.length&&inputs.length<s.pattern.length)throw Error('incomplete_attempt');
 const perfect=matched===s.pattern.length,p=s.seats[seat]!;
 p.streak=perfect?(p.streak??0)+1:0;p.bestStreak=Math.max(p.bestStreak??0,p.streak);
 const points=matched*100+(perfect?150+Math.min(5,p.streak-1)*75+Math.max(0,Math.floor((s.deadline-now)/250)):0);
 p.score+=points;if(perfect)p.perfect++;
 advance(s,now,'Player '+(seat+1)+' '+(perfect?'perfect sequence':'matched '+matched+'/'+s.pattern.length)+' · +'+points+' pts');
 return s;
}
export function memoryView(s:MemoryState,id:string,now:number){
 const you=s.seats.findIndex(p=>p.id===id);if(you<0)throw Error('room_unavailable');
 const watching=s.phase==='watch'&&you===s.turn&&now<s.inputAt;
 return {...s,seats:s.seats.map(({score,perfect,streak,bestStreak,bot})=>({score,perfect,streak:streak??0,bestStreak:bestStreak??0,bot:!!bot})),you,pattern:watching?[...s.pattern]:[],length:s.phase==='watch'?s.pattern.length:lengthFor(s.round),serverNow:now};
}
export type MemoryView=ReturnType<typeof memoryView>;

// Local practice only. Bots demonstrate realistic memory errors; never enter online rooms.
export function botAttempt(s:MemoryState,random:()=>number):ColorIndex[]{
 const answer=expectedPattern(s.pattern,s.rule),accuracy={family:.78,arcade:.88,elite:.94}[s.level];
 const input:ColorIndex[]=[];for(const c of answer){if(random()>Math.max(.55,accuracy-(s.round-1)*.012)){input.push(((c+1+Math.floor(random()*3))%4) as ColorIndex);break;}input.push(c);}return input;
}
