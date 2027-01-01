export type Cell=0|1|2;
export type Board=Cell[][];
export const ROWS=6,COLS=7;
export function emptyBoard(rows=ROWS,cols=COLS):Board{return Array.from({length:rows},()=>Array<Cell>(cols).fill(0));}
export function parseBoard(raw:unknown):Board|null{
 if(!Array.isArray(raw)||raw.length!==ROWS)return null;const result:Board=[];
 for(const row of raw){if(!Array.isArray(row)||row.length!==COLS||!row.every(v=>v===0||v===1||v===2))return null;result.push([...row]);}
 for(let c=0;c<COLS;c++){let gap=false;for(let r=ROWS-1;r>=0;r--){if(result[r]?.[c]===0)gap=true;else if(gap)return null;}}
 return result;
}
export function validColumns(b:Board,gravity:Gravity='down'):number[]{return Array.from({length:b[0]?.length??0},(_,c)=>c).filter(c=>(gravity==='up'?b[b.length-1]?.[c]:b[0]?.[c])===0);}
export function rowForColumn(c:number,b:Board,gravity:Gravity='down'):number{if(!Number.isInteger(c)||c<0||c>=(b[0]?.length??0))return -1;if(gravity==='up'){for(let r=0;r<b.length;r++)if(b[r]?.[c]===0)return r;}else for(let r=b.length-1;r>=0;r--)if(b[r]?.[c]===0)return r;return -1;}
export function copyBoard(b:Board):Board{return b.map(r=>[...r]);}
export function dropDisc(b:Board,c:number,p:1|2,gravity:Gravity='down'):number{const r=rowForColumn(c,b,gravity),row=b[r];if(r<0||!row)return -1;row[c]=p;return r;}
const directions:readonly (readonly [number,number])[]=[[0,1],[1,0],[1,1],[1,-1]];
export function winningLines(b:Board):{player:1|2;cells:number[][]}[]{const result:{player:1|2;cells:number[][]}[]=[];for(let r=0;r<b.length;r++)for(let c=0;c<(b[0]?.length??0);c++){const p=b[r]?.[c];if(p!==1&&p!==2)continue;for(const [dr,dc] of directions){const cells:number[][]=[];for(let k=0;k<4;k++){const rr=r+dr*k,cc=c+dc*k;if(b[rr]?.[cc]!==p)break;cells.push([rr,cc]);}if(cells.length===4)result.push({player:p,cells});}}return result;}
export function winningLine(b:Board):{player:Side;cells:number[][]}|null{for(let r=0;r<b.length;r++)for(let c=0;c<(b[0]?.length??0);c++){const p=b[r]?.[c];if(p!==1&&p!==2)continue;for(const [dr,dc] of directions){const cells:number[][]=[];for(let k=0;k<4;k++){const rr=r+dr*k,cc=c+dc*k;if(b[rr]?.[cc]!==p)break;cells.push([rr,cc]);}if(cells.length===4)return {player:p,cells};}}return null;}
function immediate(p:1|2,b:Board){for(const c of validColumns(b)){const x=copyBoard(b);dropDisc(x,c,p);if(winningLine(x))return c;}return null;}
function scoreWindow(a:Cell[],p:1|2){const o=p===1?2:1,n=a.filter(x=>x===p).length,e=a.filter(x=>x===0).length,q=a.filter(x=>x===o).length;return n===4?100000:n===3&&e===1?160:n===2&&e===2?24:q===3&&e===1?-190:q===2&&e===2?-20:0;}
function evaluate(b:Board,p:1|2){let score=0;for(let r=0;r<b.length;r++){if(b[r]?.[Math.floor((b[0]?.length??7)/2)]===p)score+=12;for(let c=0;c<(b[0]?.length??0);c++)for(const [dr,dc] of directions){const endR=r+3*dr,endC=c+3*dc;if(endR<0||endR>=b.length||endC<0||endC>=(b[0]?.length??0))continue;const cells:Cell[]=[];for(let k=0;k<4;k++){const v=b[r+k*dr]?.[c+k*dc];if(v!==undefined)cells.push(v);}if(cells.length===4)score+=scoreWindow(cells,p);}}return score;}
function minimax(b:Board,d:number,max:boolean,a=-Infinity,z=Infinity):number{const w=winningLine(b);if(w)return w.player===2?1000000+d:-1000000-d;const cols=validColumns(b);if(!d||!cols.length)return evaluate(b,2);let v=max?-Infinity:Infinity;for(const c of cols){const x=copyBoard(b);dropDisc(x,c,max?2:1);const next=minimax(x,d-1,!max,a,z);if(max){v=Math.max(v,next);a=Math.max(a,v);}else{v=Math.min(v,next);z=Math.min(z,v);}if(a>=z)break;}return v;}
export function chooseColumn(b:Board,requestedDepth:number):number{const cols=validColumns(b);if(!cols.length)return -1;const win=immediate(2,b);if(win!==null)return win;const block=immediate(1,b);if(block!==null)return block;const depth=Number.isFinite(requestedDepth)?Math.max(1,Math.min(5,Math.floor(requestedDepth))):2;let best=-Infinity;let selected=cols[0]??-1;for(const c of cols){const x=copyBoard(b);dropDisc(x,c,2);const s=minimax(x,depth-1,false)+(3-Math.abs(3-c))*2;if(s>best){best=s;selected=c;}}return selected;}

export type Side=1|2;
export type Winner=Side|'draw'|null;
export type Arena='classic'|'extreme';
export type Gravity='down'|'up';
export type Technique='drop'|'laser'|'nova'|'vortex'|'gravity';
export type Power=Exclude<Technique,'drop'>;
export type Action={technique:Technique;column:number};
export type Charge=Record<Power,number>;
export type Effect={technique:Power;column:number;hits:{r:number;c:number;piece:Side}[];shifts?:{from:number;to:number;c:number;piece:Side}[]};
export type Position={board:Board;turn:Side;winner:Winner;reason:'line'|'draw'|'resign'|null;columns:number[];last:{r:number;c:number}|null;arena?:'extreme';gravity?:Gravity;actions?:Action[];charges?:[Charge,Charge];effect?:Effect|null};
export const EXTREME_ROWS=7,EXTREME_COLS=9;
export const POWERS=['laser','nova','vortex','gravity'] as const;
export const powerCharge=():Charge=>({laser:2,nova:1,vortex:1,gravity:1});
export const arenaOf=(p:Position):Arena=>p.arena==='extreme'?'extreme':'classic';
export const movesOf=(p:Position):Action[]=>p.actions??p.columns.map(column=>({technique:'drop',column}));
export const countMoves=(p:Position)=>p.actions?.length??p.columns.length;
export const gravityOf=(p:Position):Gravity=>p.gravity==='up'?'up':'down';
function top(b:Board,c:number,g:Gravity='down'){if(g==='down')return b.findIndex(r=>r[c]===1||r[c]===2);for(let r=b.length-1;r>=0;r--)if(b[r]?.[c]===1||b[r]?.[c]===2)return r;return -1;}
export function allowed(p:Position,technique:Technique,c:number):boolean{
 if(p.winner||!Number.isInteger(c)||c<0||c>=(p.board[0]?.length??0))return false;
 if(technique==='drop')return rowForColumn(c,p.board,gravityOf(p))>=0;
 if(p.arena!=='extreme'||!POWERS.includes(technique)||!(p.charges?.[p.turn-1]?.[technique]))return false;
 const g=gravityOf(p);if(technique==='gravity')return c===0&&p.board[0]!.some((_,k)=>p.board.some(r=>r[k]!==0)&&p.board.some(r=>r[k]===0));
 const r=top(p.board,c,g),enemy=opposite(p.turn);
 if(technique==='laser')return r>=0&&p.board[r]?.[c]===enemy;
 if(technique==='nova')return [c-1,c,c+1].some(k=>{const i=top(p.board,k,g);return i>=0&&p.board[i]?.[k]===enemy});
 const r2=top(p.board,c+1,g);return r>=0&&r2>=0&&p.board[r]?.[c]!==p.board[r2]?.[c+1];
}
export function legalActions(p:Position):Action[]{const out:Action[]=[];for(const technique of (p.arena==='extreme'?['drop',...POWERS]:['drop']) as Technique[])for(let c=0;c<(p.board[0]?.length??0);c++)if(allowed(p,technique,c))out.push({technique,column:c});return out;}

export const AI_DEPTH=Object.freeze({rookie:1,hustler:2,boss:4,grandmaster:5});
export type Difficulty=keyof typeof AI_DEPTH;
export const opposite=(p:Side):Side=>p===1?2:1;
export function fresh(arena:Arena='classic'):Position{
 const base:Position={board:arena==='extreme'?emptyBoard(EXTREME_ROWS,EXTREME_COLS):emptyBoard(),turn:1,winner:null,reason:null,columns:[],last:null};
 return arena==='extreme'?{...base,arena:'extreme',gravity:'down',actions:[],charges:[powerCharge(),powerCharge()],effect:null}:base;
}
export function advance(p:Position,c:number,technique:Technique='drop'):Position{
 if(p.winner)throw Error('match_complete');
 if(!allowed(p,technique,c))throw Error('illegal_move');
 const board=copyBoard(p.board),hits:Effect['hits']=[],charges=p.charges?.map(x=>({...x})) as [Charge,Charge]|undefined;
 let last:Position['last']=null,gravity=gravityOf(p);const shifts:NonNullable<Effect['shifts']>=[];
 const remove=(k:number)=>{const r=top(board,k,gravity);if(r<0)return;const piece=board[r]?.[k];if(piece===1||piece===2){hits.push({r,c:k,piece});board[r]![k]=0;}};
 if(technique==='drop'){const r=dropDisc(board,c,p.turn,gravity);last={r,c};}
 else{
  charges![p.turn-1]![technique]--;
  if(technique==='laser')remove(c);
  else if(technique==='nova')for(const k of [c-1,c,c+1])remove(k);
  else if(technique==='gravity'){gravity=gravity==='down'?'up':'down';for(let k=0;k<board[0]!.length;k++){const originals:{r:number;piece:Side}[]=[];for(let r=0;r<board.length;r++){const piece=board[r]![k];if(piece===1||piece===2)originals.push({r,piece});board[r]![k]=0;}const offset=gravity==='up'?0:board.length-originals.length;originals.forEach(({r,piece},i)=>{const to=offset+i;board[to]![k]=piece;if(r!==to){shifts.push({from:r,to,c:k,piece});hits.push({r:to,c:k,piece});}});}}
  else{const r=top(board,c,gravity),q=top(board,c+1,gravity),a=board[r]![c] as Side,b=board[q]![c+1] as Side;hits.push({r,c,piece:a},{r:q,c:c+1,piece:b});board[r]![c]=b;board[q]![c+1]=a;}
 }
 const lines=winningLines(board),sides=new Set(lines.map(x=>x.player));const winner:Winner=sides.size>1?'draw':lines[0]?.player??(!validColumns(board,gravity).length?'draw':null);
 const base:Position={board,turn:opposite(p.turn),winner,reason:winner==='draw'?'draw':winner?'line':null,columns:technique==='drop'?[...p.columns,c]:p.columns,last};
 return p.arena==='extreme'?{...base,arena:'extreme',gravity,actions:[...(p.actions??[]),{technique,column:c}],charges:charges!,effect:technique==='drop'?null:{technique,column:c,hits,...(technique==='gravity'?{shifts}:{})}}:base;
}
// Extreme searches virtual board-game actions, bounded by a deterministic node budget;
// higher difficulty sees deeper combinations, all without blocking the UI thread.
export function chooseExtreme(p:Position,difficulty:Difficulty):Action|null{
 if(p.winner)return null;const depth={rookie:1,hustler:2,boss:3,grandmaster:4}[difficulty],perspective=p.turn;
 let budget=2400;
 const score=(v:Position,d=0)=>v.winner?(v.winner==='draw'?0:v.winner===perspective?1000000+d:-1000000-d):evaluate(v.board,perspective)+(v.charges?.[perspective-1]?Object.values(v.charges[perspective-1]!).reduce((a,b)=>a+b,0)*12:0)-(v.charges?.[opposite(perspective)-1]?Object.values(v.charges[opposite(perspective)-1]!).reduce((a,b)=>a+b,0)*12:0);
 const rank=(v:Position)=>legalActions(v).map(a=>({a,v:advance(v,a.column,a.technique)})).sort((a,b)=>v.turn===perspective?score(b.v)-score(a.v):score(a.v)-score(b.v));
 function search(v:Position,d:number,a:number,z:number):number{
  if(!d||v.winner||--budget<=0)return score(v,d);const max=v.turn===perspective,options=rank(v).slice(0,8);if(!options.length)return score(v,d);
  let result=max?-Infinity:Infinity;for(const item of options){const val=search(item.v,d-1,a,z);if(max){result=Math.max(result,val);a=Math.max(a,result)}else{result=Math.min(result,val);z=Math.min(z,result)}if(a>=z||budget<=0)break;}return result;
 }
 const options=rank(p);if(!options.length)return null;
 let best=options[0]!,value=-Infinity;for(const item of options.slice(0,depth===1?options.length:12)){const s=search(item.v,depth-1,-Infinity,Infinity);if(s>value){value=s;best=item}if(budget<=0)break}return best.a;
}
export function resign(p:Position,seat:Side):Position{if(p.winner)throw Error('match_complete');return {...p,winner:opposite(seat),reason:'resign'}}
export function restore(raw:unknown):Position|null{
 if(!raw||typeof raw!=='object')return null;
 const v=raw as Partial<Position>,ext=v.arena==='extreme';if(v.arena!==undefined&&!ext||!Array.isArray(v.columns)||v.columns.length>(ext?80:42))return null;
 if(ext&&(!Array.isArray(v.actions)||v.actions.length>92))return null;
 let p=fresh(ext?'extreme':'classic');try{for(const a of (ext?v.actions!:v.columns.map(column=>({technique:'drop' as const,column})))){if(!a||!Number.isInteger(a.column)||!['drop',...POWERS].includes(a.technique))return null;p=advance(p,a.column,a.technique)}}catch{return null}
 if(v.reason==='resign'&&!p.winner&&(v.winner===1||v.winner===2))p=resign(p,opposite(v.winner));
 if(v.turn!==p.turn||v.winner!==p.winner||v.reason!==p.reason||JSON.stringify(v.board)!==JSON.stringify(p.board)||JSON.stringify(v.columns)!==JSON.stringify(p.columns))return null;
 if(ext){const legacy=v.gravity===undefined&&!v.actions?.some(a=>a.technique==='gravity');if(!legacy&&v.gravity!==p.gravity)return null;if(!Array.isArray(v.charges)||v.charges.length!==2||POWERS.some(k=>!(legacy&&k==='gravity')&&(v.charges?.[0]?.[k]!==p.charges?.[0]?.[k]||v.charges?.[1]?.[k]!==p.charges?.[1]?.[k])))return null;}
 return p;
}
export type Room={owner:string;guest:string|null;position:Position;round:number;votes:Side[]};
export function newRoom(owner:string,arena:Arena='classic'):Room{return {owner,guest:null,position:fresh(arena),round:1,votes:[]}}
export function roomView(r:Room,id:string){const seat:Side|null=r.owner===id?1:r.guest===id?2:null;if(!seat)throw Error('room_unavailable');return {seat,ready:!!r.guest,position:r.position,round:r.round,votes:r.votes}}
export function roomAction(r:Room,id:string,action:string,column?:number,technique:Technique='drop'):Room{
 if(action==='join'){if(r.owner===id||r.guest===id)return r;if(r.guest)throw Error('room_unavailable');return {...r,guest:id}}
 const {seat,ready}=roomView(r,id);
 if(action==='read')return r;
 if(!ready)throw Error('awaiting_opponent');
 if(action==='move'||action==='power'){if(action==='power'&&technique==='drop')throw Error('illegal_move');if(action==='move'&&technique!=='drop')throw Error('illegal_move');if(r.position.turn!==seat)throw Error('not_your_turn');return {...r,position:advance(r.position,column!,technique)}}
 if(action==='resign')return {...r,position:resign(r.position,seat)};
 if(action==='rematch'){if(!r.position.winner)throw Error('not_available');if(r.votes.includes(seat))return r;const votes=[...r.votes,seat];return votes.length===2?{...r,round:r.round+1,position:fresh(arenaOf(r.position)),votes:[]}:{...r,votes}}
 throw Error('invalid_action');
}
