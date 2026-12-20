import { Chess, DEFAULT_POSITION, type Move, type PieceSymbol, type Square } from 'chess.js';

export type Color='w'|'b';
export type Kind=PieceSymbol;
export type Piece={c:Color;k:Kind};
export type ChessMove={from:number;to:number;piece:Piece;capture?:Piece|null;promotion?:Kind|undefined;san?:string};
export type Board=Array<Piece|null>;
const FILES='abcdefgh';
const swap=(c:Color):Color=>c==='w'?'b':'w';
export const ruleSquare=(i:number):Square=>`${FILES[i%8]}${8-Math.floor(i/8)}` as Square;
const index=(s:Square)=>(8-Number(s[1]))*8+FILES.indexOf(s[0]!);
const uiMove=(m:Move):ChessMove=>({
 from:index(m.from),to:index(m.to),piece:{c:m.color,k:m.piece},
 ...(m.captured?{capture:{c:swap(m.color),k:m.captured}}:{}),
 ...(m.promotion?{promotion:m.promotion}:{}),san:m.san,
});
const exact=(a:Board,b:Board)=>a.every((piece,i)=>piece?.c===b[i]?.c&&piece?.k===b[i]?.k);
const validIndex=(i:unknown):i is number=>typeof i==='number'&&Number.isInteger(i)&&i>=0&&i<64;
function boardFen(board:Board,side:Color){
 const ranks=[];
 for(let r=0;r<8;r++){
  let rank='',empty=0;
  for(let c=0;c<8;c++){
   const p=board[r*8+c];
   if(!p){empty++;continue;}
   if(empty){rank+=empty;empty=0;}
   rank+=p.c==='w'?p.k.toUpperCase():p.k;
  }
  ranks.push(rank+(empty||''));
 }
 // Old saves without replayable history cannot prove special rights or repetition.
 return ranks.join('/')+' '+side+' - - 0 1';
}

export class OfflineChess {
 private game:Chess;
 readonly start:string;
 constructor(start=DEFAULT_POSITION){this.game=new Chess(start);this.start=this.game.fen();}
 board():Board{return this.game.board().flat().map(p=>p?{c:p.color,k:p.type}:null);}
 turn():Color{return this.game.turn();}
 history():ChessMove[]{return this.game.history({verbose:true}).map(uiMove);}
 moves(from?:number):ChessMove[]{
  if(from!==undefined&&!validIndex(from))return [];
  return this.game.moves({...from===undefined?{}:{square:ruleSquare(from)},verbose:true}).map(uiMove);
 }
 move(from:number,to:number,promotion?:Kind):ChessMove|null{
  if(!validIndex(from)||!validIndex(to))return null;
  try{return uiMove(this.game.move({from:ruleSquare(from),to:ruleSquare(to),...(promotion?{promotion}:{})}));}
  catch{return null;}
 }
 undo(){return !!this.game.undo();}
 check(){return this.game.isCheck();}
 outcome(){
  if(this.game.isCheckmate())return this.turn()==='w'?'BLACK WINS · CHECKMATE':'WHITE WINS · CHECKMATE';
  if(this.game.isStalemate())return 'DRAW · STALEMATE';
  if(this.game.isInsufficientMaterial())return 'DRAW · INSUFFICIENT MATERIAL';
  if(this.game.isThreefoldRepetition())return 'DRAW · THREEFOLD REPETITION';
  if(this.game.isDrawByFiftyMoves())return 'DRAW · FIFTY-MOVE RULE';
  return null;
 }
 static restore(board:Board,turn:Color,raw:unknown,start?:unknown){
  if(Array.isArray(raw)&&raw.length<=1000){
   try{
    const game=new OfflineChess(typeof start==='string'?start:undefined);
    if(raw.every(entry=>entry&&validIndex(entry.from)&&validIndex(entry.to)&&game.move(entry.from,entry.to,entry.promotion))&&
       turn===game.turn()&&exact(board,game.board()))return game;
   }catch{/* Legacy snapshots can recover even when their recorded path can't. */}
  }
  return new OfflineChess(boardFen(board,turn));
 }
}
