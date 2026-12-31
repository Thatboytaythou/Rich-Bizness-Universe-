import {PartyRoyale,championshipDeck} from './party-royale-engine.ts';
import {newRoom,roomAction,restoreBoard,memberName,type RoomState,type RoomMember} from './party-royale-room.ts';
export type TournamentFormat='solo'|'tag';
export type TournamentSlot={key:string,format:TournamentFormat,startsAt:number,title:string};
export type StageKey='heat-a'|'heat-b'|'final';
export type TournamentStage={key:StageKey,entrants:RoomMember[],readyAt:number,checkInUntil:number,status:'ready'|'complete'|'expired',qualified:RoomMember[],champions:RoomMember[],tie:boolean};
export type TournamentState={members:RoomMember[],status:'registration'|'running'|'complete'|'cancelled',stages:TournamentStage[],reason:string};
export type TournamentRoom={stage:StageKey,code:string,state:RoomState,expiresAt:number};
const DAY=86400000;
function cupDeckSeed(key:string,stage:StageKey){let hash=2166136261;for(const c of key+':'+(stage==='final'?'final':'qualifier'))hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;return hash}
// Friday and Saturday evening US Eastern in winter, fixed UTC year-round.
// The browser presents each player's local time, including DST.
export function tournamentCalendar(now:number):TournamentSlot[]{
 const day=Math.floor(now/DAY)*DAY,out:TournamentSlot[]=[];
 for(let d=-2;d<=21;d++){const startsAt=day+d*DAY,weekday=new Date(startsAt).getUTCDay();if(weekday!==6&&weekday!==0)continue;
 const format=weekday===6?'solo':'tag';const date=new Date(startsAt).toISOString().slice(0,10);
 out.push({key:date+'-'+format,format,startsAt,title:format==='solo'?'Solo Crown Cup':'Tag Team Crown Cup'});
 }
 return out;
}
export function upcomingTournaments(now:number){return tournamentCalendar(now).filter(s=>s.startsAt>now).slice(0,6)}
export function resolveTournament(key:string,now:number){return tournamentCalendar(now).find(x=>x.key===key)}
export function newTournament():TournamentState{return {members:[],status:'registration',stages:[],reason:''}}
export function registerTournament(raw:TournamentState,slot:TournamentSlot,id:string,name:string,now:number,withdraw=false):TournamentState{
 const s=structuredClone(raw);if(s.status!=='registration'||now>=slot.startsAt)throw Error('registration_closed');
 const exists=s.members.findIndex(m=>m.id===id);
 if(withdraw){if(exists>=0)s.members.splice(exists,1);return s}
 if(exists>=0)return s;if(s.members.length>=8)throw Error('tournament_full');
 s.members.push({id,name:memberName(name)});return s;
}
function stage(key:StageKey,entrants:RoomMember[],readyAt:number):TournamentStage{return {key,entrants,readyAt,checkInUntil:readyAt+20*60000,status:'ready',qualified:[],champions:[],tie:false}}
export function arrangeTournamentSeats(entrants:RoomMember[],format:TournamentFormat){
 if(format==='solo')return entrants.slice();
 // Pair consecutive registrations. Leads occupy the first half; anchors the
 // second. With an odd number, the last human lead gets the unfilled AI anchor.
 return entrants.filter((_,i)=>i%2===0).concat(entrants.filter((_,i)=>i%2===1));
}
export function createTournamentRoom(slot:TournamentSlot,stage:TournamentStage,now:number,seed:number,matchId:string):RoomState{
 if(stage.status!=='ready'||now<stage.readyAt||now>stage.checkInUntil)throw Error('check_in_closed');
 const members=arrangeTournamentSeats(stage.entrants,slot.format),cap=Math.max(4,Math.ceil(members.length/2)*2),teams=slot.format==='tag';
 const room=newRoom(members[0]!.id,members[0]!.name,stage.key==='final'?10:5,stage.key==='final'?3:1,false,teams,cap,teams);
 room.members=members;room.matchId=matchId;room.tournamentKey=slot.key;room.tournamentStage=stage.key;
 const started=roomAction(room,members[0]!.id,{action:'start'},now,seed);if(started.board)started.board.miniOrder=championshipDeck(cupDeckSeed(slot.key,stage.key),teams);return started;
}
function verifiedStage(slot:TournamentSlot,s: TournamentStage,r:RoomState){
 const b=r.board?restoreBoard(r.board):null;
 if(!b||b.phase!=='finished'||r.tournamentKey!==slot.key||r.tournamentStage!==s.key||!r.finishedAt||!r.startedAt||r.finishedAt-r.startedAt<b.turns*17000||b.turns!==(s.key==='final'?10:5)||b.round!==b.turns)return null;
 const expected=arrangeTournamentSeats(s.entrants,slot.format);
 if(r.members.length!==expected.length||!r.members.every((m,i)=>m.id===expected[i]!.id)||b.teams!==(slot.format==='tag'))return null;
 const ranked=b.teams?b.crewStandings():b.standings();
 const final=s.key==='final';
 const good=(i:number)=>i<r.members.length&&!b.seats[i]!.bot&&(r.participation[i]??0)>=Math.ceil(b.turns/2);
 const tie=ranked.length>=2&&ranked[0]!.crowns===ranked[1]!.crowns&&ranked[0]!.coins===ranked[1]!.coins;
 if(final){const champs=b.winnerSeats().filter(good).map(i=>r.members[i]!);return {...s,status:'complete' as const,qualified:[],champions:champs,tie}}
 // Qualification tiebreak: crowns, coins, final-round score, seeded seat.
 // Eliminate inactive players; a tag crew needs two participating humans.
 const sorted=ranked.slice().sort((a,b)=>b.crowns-a.crowns||b.coins-a.coins||b.last-a.last||a.i-b.i);
 let q:RoomMember[]=[];
 if(b.teams){const winner=sorted.find(x=>good(x.i)&&good(x.i+b.crewCount));if(winner)q=[r.members[winner.i]!,r.members[winner.i+b.crewCount]!] }
 else q=sorted.filter(x=>good(x.i)).slice(0,2).map(x=>r.members[x.i]!);
 return {...s,status:'complete' as const,qualified:q,champions:[],tie:false};
}
export function advanceTournament(raw:TournamentState,slot:TournamentSlot,rooms:TournamentRoom[],now:number):TournamentState{
 const s=structuredClone(raw);
 if(s.status==='registration'&&now>=slot.startsAt){
  if(s.members.length<4){s.status='cancelled';s.reason='At least four human entrants are required. Join the next cup.';return s}
  s.status='running';
  s.stages=s.members.length===8?[stage('heat-a',s.members.slice(0,4),slot.startsAt),stage('heat-b',s.members.slice(4,8),slot.startsAt)]:[stage('final',s.members,slot.startsAt)];
 }
 if(s.status!=='running')return s;
 for(let i=0;i<s.stages.length;i++){
  const st=s.stages[i]!;if(st.status!=='ready')continue;
  const found=rooms.find(r=>r.stage===st.key);
  if(found){
   const finished=verifiedStage(slot,st,found.state);
   if(finished){s.stages[i]=finished;continue}
   if(now>=found.expiresAt+60000){st.status='expired';s.status='cancelled';s.reason='A scheduled match expired before completion.';return s}
  }else if(now>st.checkInUntil+120000){st.status='expired';s.status='cancelled';s.reason='A match was not entered during check-in.';return s}
 }
 const final=s.stages.find(st=>st.key==='final');
 if(final?.status==='complete'){s.status='complete';s.reason=final.tie?'Final ended in a tie.':final.champions.length?'Champion confirmed.':'No eligible human champion.';return s}
 if(!final&&s.stages.length===2&&s.stages.every(st=>st.status==='complete')){
  const finalists=s.stages.flatMap(st=>st.qualified);
  if(finalists.length!==4||new Set(finalists.map(m=>m.id)).size!==4){s.status='cancelled';s.reason='Not enough active qualifiers for the final.';return s}
  s.stages.push(stage('final',finalists,now));
 }
 return s;
}
export function tournamentView(slot:TournamentSlot,s:TournamentState,rooms:TournamentRoom[],id:string,now:number){
 const member=s.members.some(m=>m.id===id);
 return {...slot,status:s.status,registered:member,entries:s.members.length,entriesOpen:s.status==='registration'&&now<slot.startsAt&&s.members.length<8,reason:s.reason,
  stages:s.stages.map(st=>({key:st.key,readyAt:st.readyAt,checkInUntil:st.checkInUntil,status:st.status==='ready'&&rooms.some(r=>r.stage===st.key)?'live':st.status,
    entrants:st.entrants.map(m=>m.name),qualified:st.qualified.map(m=>m.name),champions:st.champions.map(m=>m.name),tie:st.tie,
    canEnter:s.status==='running'&&st.status==='ready'&&st.entrants.some(m=>m.id===id)&&(rooms.some(r=>r.stage===st.key&&r.expiresAt>now)||now>=st.readyAt&&now<=st.checkInUntil)}))};
}
