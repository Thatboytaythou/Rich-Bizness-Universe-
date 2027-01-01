import {PartyRoyale,MiniTrial,botTrialResult,type Choice} from './party-royale-engine.ts';
// Shared pacing contract: generous family timings, quicker competitive play.
export const PARTY_TIMING={warmup:5000,submitGrace:12000,classic:{roll:30000,choice:16000,results:14000},family:{roll:45000,choice:25000,results:20000}} as const;
export function phaseAllowance(phase:string,relaxed:boolean){const t=relaxed?PARTY_TIMING.family:PARTY_TIMING.classic;return phase==='roll'?t.roll:phase==='results'?t.results:t.choice}
function nextDeadline(r:RoomState,now:number){return now+phaseAllowance(r.board?.phase??'roll',r.relaxed)}
export type TrialInput={t:number,a:'tap'|'hold'|'release',i?:number};
export type RoomMember={id:string,name:string};
export type RoomState={members:RoomMember[],turns:number,world:number,relaxed:boolean,teams:boolean,capacity:number,tagMode:boolean,matchId?:string,tournamentKey?:string,tournamentStage?:string,startedAt?:number,finishedAt?:number,participation:number[],marks:number[][],board:PartyRoyale|null,deadline:number,miniStart:number,submitted:(number|null)[]};
export type RoomAction={action:'join'|'read'|'start'|'roll'|'buy'|'shield'|'warp'|'skip'|'next'|'submit',name?:string,round?:number,inputs?:TrialInput[],version?:number};
export type BoardSnapshot=Pick<PartyRoyale,'seed'|'turns'|'world'|'relaxed'|'teams'|'tagMode'|'seats'|'round'|'active'|'phase'|'rollValue'|'message'|'miniSeat'|'miniScores'|'miniSeed'|'miniMarks'|'miniOrder'>;
export function restoreBoard(raw:BoardSnapshot){return Object.assign(new PartyRoyale(raw.seed,raw.turns,1,raw.world,raw.relaxed,raw.teams??false,raw.seats.length,raw.tagMode??false),{miniMarks:[]},raw)}
export function replayTrialResult(kind:number,seed:number,relaxed:boolean,inputs:TrialInput[],role=0){
 const trial=new MiniTrial(kind,seed,relaxed,role);let previous=0;
 if(!Array.isArray(inputs)||inputs.length>180)throw Error('invalid_inputs');
 for(const item of inputs){if(!item||!Number.isInteger(item.t)||item.t<previous||item.t>=trial.duration*1000)throw Error('invalid_input_time');
 trial.tick((item.t-previous)/1000);previous=item.t;
 if(item.a==='tap'&&kind!==3&&Number.isInteger(item.i)&&item.i!>=0&&item.i!<=8)trial.tap(item.i!);
 else if(kind===3&&(item.a==='hold'||item.a==='release'))trial.hold(item.a==='hold');
 else throw Error('invalid_input_action');
 }trial.tick(trial.duration-previous/1000);return {score:trial.score,marks:trial.marks};
}
export function replayTrial(kind:number,seed:number,relaxed:boolean,inputs:TrialInput[]){return replayTrialResult(kind,seed,relaxed,inputs).score}
export function memberName(s:unknown){return typeof s==='string'?s.trim().replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,18)||'Player':'Player'}
export function newRoom(id:string,name:string,turns:number,world:number,relaxed:boolean,teams=false,capacity=4,tagMode=false):RoomState{
 new PartyRoyale(0,turns,1,world,relaxed,teams,capacity,tagMode);return {members:[{id,name:memberName(name)}],turns,world,relaxed,teams,capacity,tagMode,participation:Array(capacity).fill(0),marks:[],board:null,deadline:0,miniStart:0,submitted:Array(capacity).fill(null)}
}
function normalize(r:RoomState,now:number){
 const b=r.board;if(!b)return;
 if(b.phase==='minigame'){
  if(!r.miniStart){r.miniStart=now+PARTY_TIMING.warmup;r.deadline=r.miniStart+(r.relaxed?18000:12000)+PARTY_TIMING.submitGrace;r.marks=b.seats.map(()=>[]);r.submitted=b.seats.map((s,i)=>{if(!s.bot)return null;const result=botTrialResult(b.mini,b.miniSeed,i,b.relaxed,b.roleOf(i));r.marks[i]=result.marks;return result.score})}
  if(now>=r.deadline)r.submitted=r.submitted.map(x=>x??0);
  if(r.submitted.every(x=>x!==null)){r.submitted.forEach((x,i)=>b.submitMini(x!,r.marks?.[i]??[]));r.deadline=nextDeadline(r,now)}
 }
}
function advance(r:RoomState,now:number){
 const b=r.board;if(!b)return;let count=0;
 while(['roll','shop','crown','portal'].includes(b.phase)&&count++<32&&(b.current.bot||now>=r.deadline)){
  if(b.phase==='roll')b.roll();else b.choose(b.current.bot?b.botChoice():'skip');
  r.deadline=nextDeadline(r,now);
 }
 normalize(r,now);
 if(b.phase==='results'&&now>=r.deadline){const end=b.round>=b.turns;b.next();if(end)r.finishedAt=now;r.miniStart=0;r.submitted=Array(r.capacity??4).fill(null);r.marks=[];r.deadline=nextDeadline(r,now);advance(r,now)}
}
export function roomAction(raw:RoomState,id:string,act:RoomAction,now:number,seed:number):RoomState{
 const r=structuredClone(raw);if(r.board)r.board=restoreBoard(r.board);
 let seat=r.members.findIndex(x=>x.id===id);
 if(act.action==='join'&&seat<0){if(r.board||r.members.length>=(r.capacity??4))throw Error('room_unavailable');r.members.push({id,name:memberName(act.name)});return r}
 if(seat<0)throw Error('room_unavailable');
 if(r.tournamentKey&&r.startedAt&&now<r.startedAt){if(act.action==='read'||act.action==='join')return r;throw Error('match_countdown');}
 advance(r,now);
 if(act.action==='read'||act.action==='join')return r;
 if(act.action==='start'){
  if(seat!==0||r.board||r.members.length<1)throw Error('need_host');
  r.board=new PartyRoyale(seed,r.turns,r.members.length,r.world,r.relaxed,r.teams??false,r.capacity??4,r.tagMode??false);
  r.members.forEach((m,i)=>r.board!.seats[i]!.name=m.name);r.startedAt=now;r.deadline=nextDeadline(r,now);return r;
 }
 const b=r.board;if(!b||act.round!==b.round)throw Error('round_changed');
 if(act.action==='submit'){
  if(b.phase!=='minigame'||now<r.miniStart+(b.relaxed?18000:12000)||now>=r.deadline||r.submitted[seat]!==null)throw Error('trial_unavailable');
  const replay=replayTrialResult(b.mini,b.miniSeed,b.relaxed,act.inputs!,b.roleOf(seat));r.submitted[seat]=replay.score;r.participation??=Array(r.capacity??4).fill(0);if(replay.score>0)r.participation[seat]=(r.participation[seat]??0)+1;r.marks??=[];r.marks[seat]=replay.marks;normalize(r,now);return r;
 }
 if(act.action==='next'){
  if(seat!==0||!b.next())throw Error('not_your_turn');if(b.phase==='finished')r.finishedAt=now;r.miniStart=0;r.submitted=Array(r.capacity??4).fill(null);r.marks=[];r.deadline=nextDeadline(r,now);advance(r,now);return r;
 }
 if(b.active!==seat||b.current.bot)throw Error('not_your_turn');
 const ok=act.action==='roll'?b.roll():['buy','shield','warp','skip'].includes(act.action)?b.choose(act.action as Choice):false;
 if(!ok)throw Error('action_unavailable');r.deadline=nextDeadline(r,now);advance(r,now);return r;
}
export function roomView(r:RoomState,id:string,now:number){
 const seat=r.members.findIndex(x=>x.id===id);if(seat<0)throw Error('room_unavailable');
 return {seat,members:r.members.map(x=>x.name),turns:r.turns,world:r.world,relaxed:r.relaxed,teams:r.teams??false,capacity:r.capacity??4,tagMode:r.tagMode??false,tournamentKey:r.tournamentKey??null,tournamentStage:r.tournamentStage??null,startAt:r.tournamentKey?r.startedAt??0:0,deadline:r.deadline,miniStart:r.miniStart,submitted:r.submitted.map(x=>x!==null),serverTime:now,board:r.board?{...r.board,seed:0}:null};
}
