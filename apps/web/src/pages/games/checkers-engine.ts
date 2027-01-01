export type Side='gold'|'green';
export type Piece={side:Side;king:boolean}|null;
export type Move={from:number;to:number;capture?:number};
export type Position={board:Piece[];turn:Side;forcedFrom:number|null;captures:Record<Side,number>;winner:Side|'draw'|null;quiet:number;last:Move|null;notation:string[];seen:Record<string,number>};
export const other=(s:Side):Side=>s==='gold'?'green':'gold';
export const name=(i:number)=>'abcdefgh'[i%8]+String(8-Math.floor(i/8));
export function initial():Piece[]{return Array.from({length:64},(_,i)=>{const r=i>>3,c=i%8;return (r+c)%2?(r<3?{side:'green',king:false}:r>4?{side:'gold',king:false}:null):null})}
export function clone(b:Piece[]){return b.map(p=>p?{...p}:null)}
export function movesFor(b:Piece[],i:number,onlyCapture=false):Move[]{
 const p=b[i];if(!p)return [];const r=i>>3,c=i%8,out:Move[]=[];
 for(const dr of p.king?[-1,1]:[p.side==='gold'?-1:1])for(const dc of [-1,1]){
  const r1=r+dr,c1=c+dc;if(r1<0||r1>7||c1<0||c1>7)continue;const j=r1*8+c1;
  if(!b[j]&&!onlyCapture)out.push({from:i,to:j});
  else if(b[j]?.side===other(p.side)){const rr=r+2*dr,cc=c+2*dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&!b[rr*8+cc])out.push({from:i,to:rr*8+cc,capture:j})}
 }return out;
}
export function allMoves(b:Piece[],s:Side){const ms=b.flatMap((p,i)=>p?.side===s?movesFor(b,i):[]);const caps=ms.filter(m=>m.capture!==undefined);return caps.length?caps:ms}
export function legal(p:Position){return p.winner?[]:p.forcedFrom!==null?movesFor(p.board,p.forcedFrom,true):allMoves(p.board,p.turn)}
function key(p:Position){return p.turn+':'+p.board.map(x=>x?x.side==='gold'?x.king?'G':'g':x.king?'E':'e':'.').join('')}
export function fresh():Position{const p:Position={board:initial(),turn:'gold',forcedFrom:null,captures:{gold:0,green:0},winner:null,quiet:0,last:null,notation:[],seen:{}};p.seen[key(p)]=1;return p}
export function count(b:Piece[],s:Side){return b.filter(x=>x?.side===s).length}
export function play(p:Position,from:number,to:number,track=true):Position{
 const m=legal(p).find(x=>x.from===from&&x.to===to);if(!m)throw Error('illegal_move');
 const board=clone(p.board),piece=board[from]!;const wasKing=piece.king;board[to]=piece;board[from]=null;
 const captures={...p.captures};if(m.capture!==undefined){board[m.capture]=null;captures[p.turn]++;}
 const promoted=!wasKing&&(piece.side==='gold'?to<8:to>=56);if(promoted)piece.king=true;
 const chain=m.capture!==undefined&&!promoted&&movesFor(board,to,true).length>0;
 const next:Position={...p,board,captures,turn:chain?p.turn:other(p.turn),forcedFrom:chain?to:null,last:m,
  quiet:!wasKing||m.capture!==undefined?0:p.quiet+1,notation:track?[...p.notation.slice(-79),name(from)+(m.capture!==undefined?' × ':' – ')+name(to)+(promoted?' ♛':'')]:p.notation,seen:track?{...p.seen}:p.seen};
 if(!chain){
  if(!count(board,next.turn)||!allMoves(board,next.turn).length)next.winner=p.turn;
  else if(next.quiet>=80)next.winner='draw';
  else if(track){const k=key(next); // reset repetition history on an irreversible move
   next.seen=!wasKing||m.capture!==undefined?{[k]:1}:{...next.seen,[k]:(next.seen[k]??0)+1};
   if(next.seen[k]!>=3)next.winner='draw';
  }
 }return next;
}
export function restore(raw:unknown):Position|null{
 if(!raw||typeof raw!=='object')return null;const v=raw as Position&{gameOver?:boolean};
 if(!Array.isArray(v.board)||v.board.length!==64||!['gold','green'].includes(v.turn))return null;
 if(v.board.some((p,i)=>p!==null&&(!p||!['gold','green'].includes(p.side)||typeof p.king!=='boolean'||((i>>3)+i%8)%2!==1)))return null;
 if(count(v.board,'gold')>12||count(v.board,'green')>12)return null;
 const bounded=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)?Math.max(0,Math.min(max,n)):0;
 const p:Position={...fresh(),board:clone(v.board),turn:v.turn,captures:{gold:bounded(v.captures?.gold,12),green:bounded(v.captures?.green,12)},quiet:bounded(v.quiet,80),winner:['gold','green','draw'].includes(String(v.winner))?v.winner:v.gameOver?other(v.turn):null};
 if(!p.winner&&Number.isInteger(v.forcedFrom)&&v.forcedFrom!==null&&p.board[v.forcedFrom]?.side===p.turn&&movesFor(p.board,v.forcedFrom,true).length)p.forcedFrom=v.forcedFrom;
 p.notation=Array.isArray(v.notation)?v.notation.filter(x=>typeof x==='string'&&/^[a-h][1-8] [×–] [a-h][1-8]( ♛)?$/.test(x)).slice(-80):[];
 if(v.last&&[v.last.from,v.last.to].every(x=>Number.isInteger(x)&&x>=0&&x<64))p.last={from:v.last.from,to:v.last.to,...(Number.isInteger(v.last.capture)&&v.last.capture!>=0&&v.last.capture!<64?{capture:v.last.capture}: {})};
 p.seen={};if(v.seen&&typeof v.seen==='object')for(const [k,n] of Object.entries(v.seen).slice(0,85))if(/^(gold|green):[gGeE.]{64}$/.test(k)&&Number.isInteger(n)&&n>=1&&n<=3)p.seen[k]=n;
 if(!Object.keys(p.seen).length)p.seen[key(p)]=1;
 if(!p.winner&&!legal(p).length)p.winner=other(p.turn);
 return p;
}
function value(p:Position,s:Side){if(p.winner)return p.winner==='draw'?0:p.winner===s?100000:-100000;
 let n=0;p.board.forEach((x,i)=>{if(x){const r=i>>3,c=i%8;const base=x.king?180:100,advance=x.king?0:(x.side==='gold'?7-r:r)*3,centre=r>=2&&r<=5&&c>=2&&c<=5?8:0;n+=(x.side===s?1:-1)*(base+advance+centre)}});return n+2*(allMoves(p.board,s).length-allMoves(p.board,other(s)).length)}
export function chooseAI(p:Position,difficulty:string,random=Math.random):Move|null{
 const ms=legal(p);if(!ms.length)return null;if(difficulty==='rookie')return ms[Math.floor(random()*ms.length)]!;
 const depth=difficulty==='grandmaster'?4:difficulty==='boss'?3:2,side=p.turn;let budget=7500;
 const search=(q:Position,d:number,a:number,b:number):number=>{
  if(--budget<0||q.winner||d<=0&&q.forcedFrom===null)return value(q,side);
  const max=q.turn===side;let best=max?-Infinity:Infinity;for(const m of legal(q)){const n=play(q,m.from,m.to,false);const x=search(n,d-(n.turn!==q.turn?1:0),a,b);best=max?Math.max(best,x):Math.min(best,x);if(max)a=Math.max(a,best);else b=Math.min(b,best);if(a>=b||budget<0)break;}return best;
 };
 let best=ms[0]!,score=-Infinity;for(const m of ms){const n=play(p,m.from,m.to,false),v=search(n,depth-(n.turn!==side?1:0),-Infinity,Infinity)+(difficulty==='hustler'?random()*8:0);if(v>score){score=v;best=m}}return best;
}
export type Room={owner:string;guest:string|null;position:Position;round:number};
export function newRoom(owner:string):Room{return {owner,guest:null,position:fresh(),round:1}}
export function roomAction(raw:Room,id:string,action:string,from?:number,to?:number):Room{
 const r=structuredClone(raw);if(action==='join'&&!r.guest&&id!==r.owner){r.guest=id;return r}
 const seat=id===r.owner?'gold':id===r.guest?'green':null;if(!seat)throw Error('room_unavailable');
 if(action==='read'||action==='join')return r;
 if(!r.guest)throw Error('awaiting_opponent');
 if(action==='rematch'){if(seat!=='gold'||!r.position.winner)throw Error('not_available');r.position=fresh();r.round++;return r}
 if(r.position.winner)throw Error('match_complete');
 if(action==='resign'){r.position.winner=other(seat);r.position.forcedFrom=null;return r}
 if(action!=='move'||r.position.turn!==seat)throw Error('not_your_turn');
 r.position=play(r.position,from!,to!);return r;
}
export function roomView(r:Room,id:string){const seat=id===r.owner?'gold':id===r.guest?'green':null;if(!seat)throw Error('room_unavailable');return {seat,ready:!!r.guest,round:r.round,position:r.position}}
