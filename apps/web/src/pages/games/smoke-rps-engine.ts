export const GESTURES = ['rock','paper','scissors'] as const;
export type Gesture = typeof GESTURES[number];
export type Mode = 'duel'|'blitz'|'gauntlet'|'local';
export type Winner = 'player'|'rival'|'draw';
export type Decision = Gesture|null;
export type Round = {player:Decision;rival:Decision;winner:Winner};
export const MODES = {duel:{target:5,seconds:8},blitz:{target:7,seconds:3},gauntlet:{target:3,seconds:5},local:{target:5,seconds:12}} as const;
export const RIVALS = [
 {name:'ONYX',title:'The unpredictable',strategy:'random'},
 {name:'VEIL',title:'The pattern reader',strategy:'history'},
 {name:'CROWN',title:'The counter specialist',strategy:'sequence'}
] as const;
export function isGesture(v:unknown):v is Gesture{return typeof v==='string'&&GESTURES.includes(v as Gesture);}
export function counter(g:Gesture):Gesture{return GESTURES[(GESTURES.indexOf(g)+1)%3]!;}
export function resolveRound(player:Decision,rival:Decision):Winner{
 if(player===rival)return 'draw';
 if(player===null)return 'rival';
 if(rival===null)return 'player';
 return counter(rival)===player?'player':'rival';
}
// AI uses only earlier completed rounds. Its decision is sealed when a round begins.
export function rivalChoice(history:readonly Round[],difficulty:number,random:()=>number=Math.random):Gesture {
 const r=()=>Math.max(0,Math.min(.999999,random()));
 const fallback=()=>GESTURES[Math.floor(r()*3)]!;
 if(difficulty===0||history.length<2||r()<(difficulty===1?.45:.26))return fallback();
 const played=history.map(x=>x.player).filter(isGesture);
 if(!played.length)return fallback();
 const recent=played.slice(-6);
 const last=recent[recent.length-1]!;
 if(difficulty===2){
  const sequence=played.slice(-20);const next:Gesture[]=[];
  for(let i=0;i<sequence.length-1;i++)if(sequence[i]===last)next.push(sequence[i+1]!);
  if(next.length>=2)return counter(mostFrequent(next));
 }
 return counter(mostFrequent(recent));
}
function mostFrequent(choices:Gesture[]):Gesture {
 const counts=GESTURES.map(g=>choices.filter(x=>x===g).length);
 return GESTURES[counts.indexOf(Math.max(...counts))]!;
}
export function roundMessage(p:Decision,r:Decision,result:Winner):string{
 if(!p&&!r)return 'Both missed the deadline. No point.';
 if(!p)return 'Time expired. Rival wins the point.';
 if(!r)return 'Rival missed the deadline. You win the point.';
 if(result==='draw')return 'Same sign. Sudden replay.';
 const winner=result==='player'?p:r;
 return winner==='rock'?'ROCK CRUSHES SCISSORS':winner==='paper'?'PAPER COVERS ROCK':'SCISSORS CUT PAPER';
}
export type Match = {mode:Mode;player:number;rival:number;streak:number;bestStreak:number;points:number;level:number;round:number;history:Round[];complete:boolean;winner:Winner|null};
export function createMatch(mode:Mode):Match{return {mode,player:0,rival:0,streak:0,bestStreak:0,points:0,level:0,round:1,history:[],complete:false,winner:null};}
export function applyRound(m:Match,p:Decision,r:Decision):Round{
 if(m.complete)throw Error('Match already completed');
 const winner=resolveRound(p,r),round={player:p,rival:r,winner};
 m.history.push(round);if(m.history.length>40)m.history.shift();
 if(winner==='player'){m.player++;m.streak++;m.bestStreak=Math.max(m.bestStreak,m.streak);m.points+=100+Math.min(5,m.streak-1)*30;}
 else if(winner==='rival'){m.rival++;m.streak=0;}
 const target=MODES[m.mode].target;
 if(m.player>=target){if(m.mode==='gauntlet'&&m.level<2){m.level++;m.player=0;m.rival=0;m.history=[];}else{m.complete=true;m.winner='player';}}
 else if(m.rival>=target){m.complete=true;m.winner='rival';}
 m.round++;return round;
}
