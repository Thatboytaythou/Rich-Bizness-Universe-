export const GESTURES = ['rock','paper','scissors'] as const;
export type Gesture = typeof GESTURES[number];
export type Mode = 'duel'|'blitz'|'gauntlet'|'local';
export type Winner = 'player'|'rival'|'draw';
export type Decision = Gesture|null;
export const TECHNIQUES = {
 'granite-fist':{gesture:'rock',kind:'charge',name:'Granite Fist',short:'Granite',cost:0},
 'meteor-crush':{gesture:'rock',kind:'surge',name:'Meteor Crush',short:'Meteor',cost:2},
 'obsidian-fort':{gesture:'rock',kind:'ward',name:'Obsidian Fort',short:'Fort',cost:1},
 'silk-spiral':{gesture:'paper',kind:'charge',name:'Silk Spiral',short:'Silk',cost:0},
 'solar-shroud':{gesture:'paper',kind:'surge',name:'Solar Shroud',short:'Solar',cost:2},
 'mirror-veil':{gesture:'paper',kind:'ward',name:'Mirror Veil',short:'Veil',cost:1},
 'razor-flash':{gesture:'scissors',kind:'charge',name:'Razor Flash',short:'Razor',cost:0},
 'eclipse-split':{gesture:'scissors',kind:'surge',name:'Eclipse Split',short:'Eclipse',cost:2},
 'phantom-guard':{gesture:'scissors',kind:'ward',name:'Phantom Guard',short:'Phantom',cost:1}
} as const;
export type Technique=keyof typeof TECHNIQUES;
export type TechniqueDecision=Technique|null;
export type Round = {player:Decision;rival:Decision;winner:Winner;playerMove?:TechniqueDecision;rivalMove?:TechniqueDecision;seals?:number;blocked?:boolean};
export const MAX_ENERGY=4;
export const START_ENERGY=2;
export function isTechnique(v:unknown):v is Technique{return typeof v==='string'&&Object.hasOwn(TECHNIQUES,v);}
export const baseTechnique=(g:Gesture):Technique=>g==='rock'?'granite-fist':g==='paper'?'silk-spiral':'razor-flash';
export const techniqueList=(g:Gesture):Technique[]=>(Object.keys(TECHNIQUES) as Technique[]).filter(k=>TECHNIQUES[k].gesture===g);
export const signFor=(m:TechniqueDecision):Decision=>m?TECHNIQUES[m].gesture:null;
export const canUse=(move:Technique,energy:number)=>energy>=TECHNIQUES[move].cost;
export const roleText=(move:Technique)=>TECHNIQUES[move].kind==='charge'?'+1 ENERGY':TECHNIQUES[move].kind==='surge'?'2 SEALS · −2':'WARD · −1';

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
export type Match = {mode:Mode;playerEnergy:number;rivalEnergy:number;player:number;rival:number;streak:number;bestStreak:number;points:number;level:number;round:number;history:Round[];complete:boolean;winner:Winner|null};
export function createMatch(mode:Mode):Match{return {mode,playerEnergy:START_ENERGY,rivalEnergy:START_ENERGY,player:0,rival:0,streak:0,bestStreak:0,points:0,level:0,round:1,history:[],complete:false,winner:null};}
export function chooseRivalTechnique(m:Match,difficulty:number,random:()=>number=Math.random):Technique{
 const gesture=rivalChoice(m.history,difficulty,random),moves=techniqueList(gesture);
 if(difficulty===0)return moves[0]!;
 const prior=m.history.slice(-5);
 // Rival choice uses only previously revealed moves and its own energy.
 const surgeCount=prior.filter(x=>x.playerMove&&TECHNIQUES[x.playerMove].kind==='surge').length;
 const r=random();
 if(m.rivalEnergy>=1&&surgeCount>=2&&r<.45)return moves[2]!;
 if(m.rivalEnergy>=2&&r<(difficulty===2?.62:.45))return moves[1]!;
 return moves[0]!;
}
export function applyTechniqueRound(m:Match,p:TechniqueDecision,r:TechniqueDecision):Round{
 if(m.complete)throw Error('Match already completed');
 if(p&&!canUse(p,m.playerEnergy)||r&&!canUse(r,m.rivalEnergy))throw Error('Insufficient technique energy');
 const pSign=signFor(p),rSign=signFor(r),winner=resolveRound(pSign,rSign);
 const updateEnergy=(move:TechniqueDecision,energy:number)=>move?Math.min(MAX_ENERGY,energy-TECHNIQUES[move].cost+(TECHNIQUES[move].kind==='charge'?1:0)):energy;
 m.playerEnergy=updateEnergy(p,m.playerEnergy);m.rivalEnergy=updateEnergy(r,m.rivalEnergy);
 const winning=winner==='player'?p:winner==='rival'?r:null;
 const losing=winner==='player'?r:winner==='rival'?p:null;
 // A surge earns a second seal only on an actual sign win against an active choice.
 // A ward cancels only that bonus. It can never reverse the winning sign.
 const surge=winning&&losing&&TECHNIQUES[winning].kind==='surge';
 const blocked=Boolean(surge&&losing&&TECHNIQUES[losing].kind==='ward');
 const target=MODES[m.mode].target;
 const requested=winner==='draw'?0:surge&&!blocked?2:1;
 const seals=winner==='player'?Math.min(requested,target-m.player):winner==='rival'?Math.min(requested,target-m.rival):0;
 const round:Round={player:pSign,rival:rSign,winner,playerMove:p,rivalMove:r,seals,blocked};
 m.history.push(round);if(m.history.length>40)m.history.shift();
 if(winner==='player'){m.player+=seals;m.streak++;m.bestStreak=Math.max(m.bestStreak,m.streak);m.points+=100*seals+Math.min(5,m.streak-1)*30;}
 else if(winner==='rival'){m.rival+=seals;m.streak=0;}
 if(m.player>=target){if(m.mode==='gauntlet'&&m.level<2){m.level++;m.player=0;m.rival=0;m.history=[];m.playerEnergy=START_ENERGY;m.rivalEnergy=START_ENERGY;}else{m.complete=true;m.winner='player';}}
 else if(m.rival>=target){m.complete=true;m.winner='rival';}
 m.round++;return round;
}
export function applyRound(m:Match,p:Decision,r:Decision):Round{
 return applyTechniqueRound(m,p?baseTechnique(p):null,r?baseTechnique(r):null);
}
