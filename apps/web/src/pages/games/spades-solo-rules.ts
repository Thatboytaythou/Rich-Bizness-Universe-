export type Suit='♠'|'♥'|'♦'|'♣';
export type Card={s:Suit;r:string;v:number};
export type Play={seat:number;card:Card};
export type Difficulty='rookie'|'elite'|'boss';
export const suitName:Record<Suit,string>={'♠':'Spades','♥':'Hearts','♦':'Diamonds','♣':'Clubs'};
export const cardName=(c:Card)=>(({A:'Ace',K:'King',Q:'Queen',J:'Jack'} as Record<string,string>)[c.r]??c.r)+' of '+suitName[c.s];
export function legalSpadesCards(h:Card[],lead:Suit|null,broken:boolean){
 if(lead){const same=h.filter(c=>c.s===lead);return same.length?same:h}
 return !broken&&h.some(c=>c.s!=='♠')?h.filter(c=>c.s!=='♠'):h;
}
export function beats(a:Card,b:Card,lead:Suit){return a.s===b.s?a.v>b.v:a.s==='♠'?true:b.s==='♠'?false:a.s===lead&&b.s!==lead}
export function trickWinner(trick:Play[]){return trick.reduce<Play|undefined>((win,p)=>!win||beats(p.card,win.card,trick[0]!.card.s)?p:win,undefined)}
export function contractResult(bids:number[],won:number[],bags:number,team:number){
 const seats=[team,team+2],contract=seats.reduce((sum,s)=>sum+bids[s]!,0),tricks=seats.reduce((sum,s)=>sum+won[s]!,0);
 const nil=seats.reduce((sum,s)=>sum+(bids[s]===0?(won[s]===0?100:-100):0),0);
 const extra=Math.max(0,tricks-contract),made=tricks>=contract;
 const nextBags=bags+(made?extra:0),penalty=Math.floor(nextBags/10)*100;
 return {contract,tricks,nil,made,extra:made?extra:0,penalty,bags:nextBags%10,delta:nil+(made?contract*10+extra:-contract*10)-penalty};
}
// Bots use their own hand and public trick, bids and score only. No opponent-card knowledge.
export function chooseSpadesCard(legal:Card[],trick:Play[],seat:number,bids:number[],won:number[],difficulty:Difficulty){
 const low=[...legal].sort((a,b)=>a.v-b.v||Number(a.s==='♠')-Number(b.s==='♠'));
 if(difficulty==='rookie'||!low.length)return low[0];
 const highest=trickWinner(trick),lead=trick[0]?.card.s;
 const winning=highest&&lead?low.filter(c=>beats(c,highest.card,lead)):[];
 const losing=highest&&lead?low.filter(c=>!beats(c,highest.card,lead)):[];
 // Protect an unbroken nil; discard the largest losing card rather than take a trick.
 if(bids[seat]===0&&won[seat]===0)return highest?(losing.at(-1)??low[0]):low[0];
 const partner=(seat+2)%4;
 if(highest?.seat===partner)return bids[partner]===0&&won[partner]===0?(winning[0]??low[0]):(losing[0]??low[0]);
 const teamNeeds=won[seat]!+won[partner]!<bids[seat]!+bids[partner]!;
 if(!highest)return teamNeeds?(difficulty==='boss'?low.at(-1):low.find(c=>c.v>=12)??low[0]):low[0];
 return teamNeeds?(winning[0]??losing.at(-1)??low[0]):(losing[0]??winning[0]??low[0]);
}
export type ChampionshipGoal=100|250|500;
export type ChampionshipRecord={hand:number;deltas:[number,number];scores:[number,number]};
export type ChampionshipSave={goal:ChampionshipGoal;humans:number;scores:[number,number];bags:[number,number];handNo:number;dealer:number;difficulty:Difficulty;history:ChampionshipRecord[]};
export const championshipWinner=(scores:number[],goal:number):number|null=>scores[0]===scores[1]||Math.max(scores[0]!,scores[1]!)<goal?null:scores[0]!>scores[1]!?0:1;
const int=(n:unknown,min:number,max:number)=>Number.isInteger(n)&&Number(n)>=min&&Number(n)<=max;
const pair=(x:unknown,min:number,max:number):x is [number,number]=>Array.isArray(x)&&x.length===2&&x.every(n=>int(n,min,max));
export function championshipSave(value:unknown):ChampionshipSave|null{
 const s=value as ChampionshipSave|null;
 if(!s||![100,250,500].includes(s.goal)||!int(s.humans,1,4)||!pair(s.scores,-100000,100000)||!pair(s.bags,0,9)||!int(s.handNo,1,10000)||!int(s.dealer,0,3)||!['rookie','elite','boss'].includes(s.difficulty)||!Array.isArray(s.history)||s.history.length>10||!s.history.every(h=>h&&int(h.hand,1,s.handNo-1)&&pair(h.deltas,-500,500)&&pair(h.scores,-100000,100000)))return null;
 return s;
}
