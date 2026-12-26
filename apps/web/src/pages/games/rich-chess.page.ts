import {OfflineChess,ruleSquare,type Board,type ChessMove,type Color,type Kind,type Piece} from './rich-chess-rules';
import {bindChessBoardInput} from './rich-chess-input';
import {chessPiece} from './rich-chess-pieces';
import {enterGameRoom} from './room-gateway';
import { supabase } from '../../core/supabase/client';
import './rich-chess.css';
import {loadCourt,showCourtMode} from './court';
import {escapeGameText} from './arcade-lifecycle';
import {createArcadePersistence} from './arcade-persistence';
const cloudGame=createArcadePersistence('rich-chess');
let disposed=false,matchEpoch=0,roomEpoch=0,aiTimer=0,roomBusy=false,roomPoll=0,roomReady=false,onlineSending=false;
let roomRefresh:Promise<boolean>|null=null;
// A rejected or uncertain move remains visible across identical server snapshots.
// It is cleared only by a new submission, a changed board or leaving the room.
let roomMoveNotice='';
function setRoomMoveNotice(message:string){roomMoveNotice=message;$('#log').textContent=message;}

type C=Color;type K=Kind;type P=Piece;type M=ChessMove;
const G='d23b71a5-86ea-4164-9057-7d688b9e1af6';
const vals:Record<K,number>={p:100,n:320,b:330,r:500,q:900,k:20000};
const name=(i:number)=>`${'abcdefgh'[i%8]}${8-Math.floor(i/8)}`;
const fresh=()=>{const b:Array<P|null>=Array(64).fill(null), back=['r','n','b','q','k','b','n','r'] as const;for(let i=0;i<8;i++){b[i]={c:'b',k:back[i]!};b[i+8]={c:'b',k:'p'};b[i+48]={c:'w',k:'p'};b[i+56]={c:'w',k:back[i]!};}return b;};
let offline=new OfflineChess(),inviteGame:OfflineChess|null=null,pendingPromotion:M[]=[];
let board=fresh(),turn:C='w',pick:number|null=null,legal:M[]=[],history:M[]=[],mode='solo',difficulty=2,over=false,last:M|null=null,user:any=null,profile:any=null,started=Date.now(),room:any=null,channel:any=null,flipped=false;
const root=document.querySelector<HTMLElement>('#app')!;
root.innerHTML=`<main class="rc-shell"><div class="rc-wrap"><header class="rc-top"><a href="/gaming">←</a><div class="rc-brand"><small>RICH BIZNESS ELITE GAME 01 / 28</small><h1>RICH CHESS</h1></div><span id="netState" class="rc-status">SYNCING</span></header><div class="rc-hero-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>MODE</small><strong id="modeStat">SOLO</strong></article></div><section class="rc-layout"><div class="rc-game"><div class="rc-board-shell"><div class="rc-table-head"><span>THE EMERALD TABLE</span><strong id="boardTurn" role="status" aria-atomic="true">White to move</strong><button type="button" id="boardView" aria-pressed="false">Tilt board</button></div><div class="rc-player" data-side="b"><b id="blackName">RICH AI</b><span>BLACK</span></div><div class="rc-board-frame"><div id="board" class="rc-board" role="group" aria-label="Chess board" aria-describedby="boardHelp"></div></div><div class="rc-player bottom" data-side="w"><b id="whiteName">YOU</b><span>WHITE</span></div><p id="boardHelp" class="rc-board-help">Tap a piece and a square, or drag to move. Arrow keys move focus.</p><dialog id="promotion" class="rc-promotion" aria-labelledby="promotionTitle"><h2 id="promotionTitle">Promote your pawn</h2><div><button type="button" data-promote="q">Queen</button><button type="button" data-promote="r">Rook</button><button type="button" data-promote="b">Bishop</button><button type="button" data-promote="n">Knight</button></div><button type="button" id="cancelPromotion">Cancel</button></dialog></div><aside class="rc-side"><section class="rc-card"><h3>PLAY MODE</h3><div class="rc-mode"><button class="rc-btn active" data-mode="solo">SOLO</button><button class="rc-btn" data-mode="local">LOCAL</button><button class="rc-btn" data-mode="online">ONLINE</button></div><select id="difficulty" class="rc-select"><option value="1">ROOKIE AI</option><option value="2" selected>ELITE AI</option><option value="3">BOSS AI</option></select><div class="rc-controls"><button id="newGame" class="rc-btn primary">NEW GAME</button><button id="undo" class="rc-btn">UNDO</button><button id="resign" class="rc-btn danger">RESIGN</button><button id="flip" class="rc-btn">FLIP</button></div><p id="log" class="rc-log">Make the first move.</p></section><section class="rc-card"><h3>MOVE HISTORY</h3><div id="moves" class="rc-moves"></div></section></aside></div><aside class="rc-network"><section class="rc-card"><h3>ONLINE ROOM</h3><input id="roomCode" class="rc-input" maxlength="12" placeholder="ROOM CODE"><div class="rc-controls"><button id="createRoom" class="rc-btn primary">CREATE</button><button id="joinRoom" class="rc-btn">JOIN</button></div><div class="rc-controls rc-full-rules"><button id="createFullRoom" class="rc-btn primary">FULL RULES INVITE</button><button id="joinFullRoom" class="rc-btn">JOIN INVITE</button></div><p class="rc-board-help">Full Rules invites are private and unranked. Share the room code with your opponent.</p><p id="roomState" class="rc-log">Tap In required for realtime multiplayer.</p></section><section class="rc-card"><h3>ELITE LEADERBOARD</h3><div id="leaders" class="rc-leaderboard"></div></section><section class="rc-card"><h3>TOURNAMENT READY</h3><p class="rc-log">Verified sessions, ranked scores and Rich XP sync through Gaming.</p><a class="rc-btn primary" style="display:grid;place-items:center;text-decoration:none" href="/gaming">GAMING HQ</a></section></aside></section><footer class="rc-footer">RICH CHESS v1.1 • 28-WORLD NETWORK • OFFLINE SAVE • SUPABASE REALTIME</footer></div></main>`;
loadCourt(root.querySelector<HTMLElement>('.rc-shell')!);
const $=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const valid=(r:number,c:number)=>r>=0&&r<8&&c>=0&&c<8;
function pseudo(b:Array<P|null>,from:number){const p=b[from];if(!p)return[] as M[];const out:M[]=[],r=Math.floor(from/8),c=from%8;const add=(rr:number,cc:number)=>{if(!valid(rr,cc))return false;const to=rr*8+cc,t=b[to];if(!t){out.push({from,to,piece:p});return true}if(t.c!==p.c&&t.k!=='k')out.push({from,to,piece:p,capture:t});return false};if(p.k==='p'){const d=p.c==='w'?-1:1,s=p.c==='w'?6:1,one=(r+d)*8+c;if(valid(r+d,c)&&!b[one]){out.push({from,to:one,piece:p,promotion:r+d===0||r+d===7?'q':undefined});const two=(r+2*d)*8+c;if(r===s&&!b[two])out.push({from,to:two,piece:p})}for(const dc of[-1,1]){const rr=r+d,cc=c+dc;if(valid(rr,cc)){const to=rr*8+cc,t=b[to];if(t&&t.c!==p.c&&t.k!=='k')out.push({from,to,piece:p,capture:t,promotion:rr===0||rr===7?'q':undefined})}}}if(p.k==='n')for(const[a,z]of([[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]] as const))add(r+a,c+z);if(p.k==='k')for(let a=-1;a<=1;a++)for(let z=-1;z<=1;z++)if(a||z)add(r+a,c+z);if('brq'.includes(p.k)){const ds:[number,number][]=[];if(p.k!=='r')ds.push([1,1],[1,-1],[-1,1],[-1,-1]);if(p.k!=='b')ds.push([1,0],[-1,0],[0,1],[0,-1]);for(const[a,z]of ds){let rr=r+a,cc=c+z;while(valid(rr,cc)){if(!add(rr,cc))break;rr+=a;cc+=z}}}return out}
function apply(b:Array<P|null>,m:M){const n=b.map(p=>p?{...p}:null);n[m.to]={...m.piece,k:m.promotion||m.piece.k};n[m.from]=null;
if(m.piece.k==='p'&&m.capture&&!b[m.to])n[Math.floor(m.from/8)*8+m.to%8]=null;
if(m.piece.k==='k'&&Math.abs(m.to-m.from)===2){
 const lane=Math.floor(m.from/8)*8,kingSide=m.to>m.from,rookFrom=lane+(kingSide?7:0),rookTo=m.from+(kingSide?1:-1);
 n[rookTo]=n[rookFrom]??null;n[rookFrom]=null;
}return n}
function attacked(b:Array<P|null>,i:number,c:C){const e=c==='w'?'b':'w',target=b[i];const probe=b.slice();if(target?.k==='k')probe[i]={c:target.c,k:'q'};return probe.some((p,x)=>{if(p?.c!==e)return false;if(p.k==='p')return Math.floor(i/8)-Math.floor(x/8)===(e==='w'?-1:1)&&Math.abs(i%8-x%8)===1;return pseudo(probe,x).some(m=>m.to===i)})}
function check(b:Array<P|null>,c:C){const k=b.findIndex(p=>p?.c===c&&p.k==='k');return k<0||attacked(b,k,c)}
function all(b:Array<P|null>,c:C){const out:M[]=[];b.forEach((p,i)=>{if(p?.c===c)for(const m of pseudo(b,i))if(!check(apply(b,m),c))out.push(m)});return out}
const activeMoves=(from?:number)=>mode==='online'?(inviteGame?.moves(from)??all(board,turn).filter(m=>from===undefined||m.from===from)):offline.moves(from);
const promotion=$<HTMLDialogElement>('#promotion');
function closePromotion(){pendingPromotion=[];if(promotion.open)promotion.close();}
function requestMove(from:number,to:number){
 const choices=activeMoves(from).filter(m=>m.to===to);
 if(choices.length>1&&choices.every(m=>m.promotion)){
   pendingPromotion=choices;promotion.showModal();return true;
 }
 if(choices[0]){void move(choices[0],false);return true;}
 return false;
}
promotion.querySelectorAll<HTMLButtonElement>('[data-promote]').forEach(button=>button.onclick=()=>{
 const moveChoice=pendingPromotion.find(m=>m.promotion===button.dataset.promote);
 closePromotion();if(moveChoice)void move(moveChoice,false);
});
$('#cancelPromotion').onclick=closePromotion;
promotion.addEventListener('cancel',()=>{pendingPromotion=[];});
const boardRoot=$('#board');
const boardView=$<HTMLButtonElement>('#boardView');
boardView.onclick=()=>{
 clearBoardInput();
 const tilted=$('.rc-board-shell').classList.toggle('rc-angled');
 boardView.setAttribute('aria-pressed',String(tilted));
 boardView.textContent=tilted?'Flat board':'Tilt board';
};
const cells=Array.from({length:64},(_,i)=>{
 const cell=document.createElement('button');cell.type='button';cell.dataset.i=String(i);
 cell.innerHTML='<span class="rc-token"></span><span class="rc-file" aria-hidden="true"></span><span class="rc-rank" aria-hidden="true"></span>';
 boardRoot.append(cell);return cell;
});
const pieceNames:Record<K,string>={k:'king',q:'queen',n:'knight',b:'bishop',r:'rook',p:'pawn'};
let visualFlip=false;
const canLift=(i:number)=>!disposed&&!over&&!promotion.open&&board[i]?.c===turn&&!(mode==='solo'&&turn==='b')&&(mode!=='online'||(roomReady&&!onlineSending&&room?.color===turn));
const clearBoardInput=bindChessBoardInput(boardRoot,canLift,(from,to)=>{
 if(!canLift(from))return;
 if(!requestMove(from,to)){pick=from;legal=activeMoves(from);render();}
},tap,()=>{pick=null;legal=[];render();});
function render(){
 const shell=$('.rc-shell'),table=$('.rc-board-shell');
 showCourtMode(shell,mode);root.dataset.gameplayActive=String(!over&&(pick!==null||history.length>0));
 table.classList.toggle('flipped',flipped);
 table.querySelectorAll<HTMLElement>('[data-side]').forEach(el=>el.classList.toggle('to-move',!over&&el.dataset.side===turn));
 const king=check(board,turn)?board.findIndex(p=>p?.c===turn&&p.k==='k'):-1;
 const side=turn==='w'?'White':'Black';
 const status=over?'Match ended':mode==='online'&&!room?'Join a room':mode==='online'&&!roomReady?'Room not ready':side+' to move'+(king>=0?' · Check':'');
 if($('#boardTurn').textContent!==status)$('#boardTurn').textContent=status;
 if(visualFlip!==flipped){
   const active=document.activeElement;
   boardRoot.append(...(flipped?[...cells].reverse():cells));visualFlip=flipped;
   if(active instanceof HTMLElement&&boardRoot.contains(active))active.focus({preventScroll:true});
 }
 const options=new Map(legal.map(m=>[m.to,m]));
 cells.forEach((cell,i)=>{
   const p=board[i],r=Math.floor(i/8),c=i%8,m=options.get(i);
   cell.classList.add('rc-square',(r+c)%2?'dark':'light');
   cell.classList.toggle('selected',pick===i);
   cell.classList.toggle('legal',!!m&&!m.capture);
   cell.classList.toggle('capture',!!m?.capture);
   cell.classList.toggle('last',!!last&&(last.from===i||last.to===i));
   cell.classList.toggle('in-check',king===i);
   const token=cell.firstElementChild as HTMLElement,key=p?p.c+p.k:'';
   if(token.dataset.piece!==key){
     token.dataset.piece=key;
     token.innerHTML=p?`<span data-kind="${p.k}" class="rc-piece ${p.c==='w'?'white':'black'}">${chessPiece(p.k,p.c,i)}</span>`:'';
   }
   cell.querySelector('.rc-file')!.textContent=r===(flipped?0:7)?'abcdefgh'[c]!:'';
   cell.querySelector('.rc-rank')!.textContent=c===(flipped?7:0)?String(8-r):'';
   cell.setAttribute('aria-label',name(i)+' '+(p?(p.c==='w'?'White ':'Black ')+pieceNames[p.k]:'empty')+(m?(m.capture?', legal capture':', legal move'):''));
   cell.setAttribute('aria-pressed',String(pick===i));
 });
 const log=$('#moves');
 if(log.dataset.length!==String(history.length)||log.dataset.last!==String(last?.from)+':'+String(last?.to)){
   log.dataset.length=String(history.length);log.dataset.last=String(last?.from)+':'+String(last?.to);
   log.innerHTML=history.length?history.map((m,i)=>`<div class="rc-move"><b>${i+1}.</b> ${name(m.from)}→${name(m.to)}${m.capture?' ×':''}</div>`).join(''):'<span class="rc-empty">Your moves will appear here.</span>';
   log.scrollTop=log.scrollHeight;
 }
}
function clearMatchInput(){clearBoardInput();closePromotion();pick=null;legal=[];}
function slidePiece(from:number,to:number){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const piece=root.querySelector<HTMLElement>(`[data-i="${to}"] .rc-piece`);
 const source=root.querySelector<HTMLElement>(`[data-i="${from}"]`);
 if(!piece||!source||!piece.animate)return;
 const a=source.getBoundingClientRect(),b=cells[to]!.getBoundingClientRect();
 piece.style.zIndex='3';
 piece.animate([{transform:`translate(${a.x-b.x}px,${a.y-b.y}px)`},{transform:'translate(0,0)'}],
   {duration:190,easing:'cubic-bezier(.2,.6,.28,1)'});
}
function tap(i:number){
 if(disposed||over||promotion.open||!Number.isInteger(i)||i<0||i>=64||(mode==='solo'&&turn==='b')||(mode==='online'&&(!roomReady||onlineSending||!room||room.color!==turn)))return;
 if(pick!==null&&requestMove(pick,i))return;
 if(board[i]?.c===turn){pick=i;legal=activeMoves(i);}else{pick=null;legal=[];}
 render();
}
function score(b:Array<P|null>){return b.reduce((s,p)=>s+(p?(p.c==='w'?1:-1)*vals[p.k]:0),0)}
function ai(){const list=offline.moves();if(!list.length)return;let best=list[0];if(!best)return;let low=Infinity;for(const m of list){let n=score(apply(board,m));if(difficulty>1){const reply=all(apply(board,m),'w');if(reply.length)n=Math.max(...reply.slice(0,30).map(x=>score(apply(apply(board,m),x))))}n+=Math.random()*15;if(n<low){low=n;best=m}}clearTimeout(aiTimer);const own=matchEpoch,selected=best;aiTimer=window.setTimeout(()=>{if(!disposed&&own===matchEpoch&&mode==='solo'&&turn==='b'&&!over)void move(selected,true)},380)}
async function move(m:M,remote:boolean){
 if(disposed||over)return;
 clearBoardInput();const own=matchEpoch;
 if(mode==='online'){
   if(!remote)await (room?.authority==='invite'?sendInviteMove(m):sendMove(m));
   return;
 }
 const verified=offline.move(m.from,m.to,m.promotion);if(!verified)return;
 m=verified;board=offline.board();turn=offline.turn();
 history.push(m);last=m;pick=null;legal=[];
 save();render();slidePiece(m.from,m.to);
 if(disposed||own!==matchEpoch)return;
 const result=offline.outcome();
 if(result){
   over=true;render();$('#boardTurn').textContent=result;$('#log').textContent=result;
   if(result.includes('WINS')||result.includes('STALEMATE'))await finish(result,result.includes('WHITE')?1200:result.includes('BLACK')?800:400);
   return;
 }
 $('#log').textContent=`${turn==='w'?'WHITE':'BLACK'} TO MOVE${check(board,turn)?' — CHECK':''}`;
 if(mode==='solo'&&turn==='b')ai();
}
function reset(){if(disposed)return;clearMatchInput();matchEpoch++;clearTimeout(aiTimer);offline=new OfflineChess();board=fresh();turn='w';pick=null;legal=[];history=[];last=null;over=false;started=Date.now();save();render();$('#log').textContent='New match started.';cloudGame.begin(user?.id);}
function save(){if(mode==='online')return;try{localStorage.setItem('rb-rich-chess',JSON.stringify({board,turn,history,last,mode,difficulty,flipped,ruleStart:offline.start}))}catch{}}
function parseChessBoard(raw:unknown):Array<P|null>|null{if(!Array.isArray(raw)||raw.length!==64)return null;const result:Array<P|null>=[];for(const value of raw){if(value===null){result.push(null);continue;}if(!value||typeof value!=='object'||(value.c!=='w'&&value.c!=='b')||!['k','q','r','b','n','p'].includes(value.k))return null;result.push({c:value.c,k:value.k});}if(['w','b'].some(c=>result.filter(p=>p?.c===c&&p.k==='k').length!==1))return null;return result;}
function restore(){
 clearMatchInput();
 try{
   const s=JSON.parse(localStorage.getItem('rb-rich-chess')||'null');
   const restored=parseChessBoard(s?.board);
   if(restored&&(s.turn==='w'||s.turn==='b')){
     const restoredGame=OfflineChess.restore(restored as Board,s.turn,s.history,s.ruleStart);
     offline=restoredGame;board=offline.board();turn=offline.turn();history=offline.history();last=history.at(-1)??null;
     const result=offline.outcome();over=!!result;mode=s.mode==='local'?'local':'solo';
     if([1,2,3].includes(s.difficulty))difficulty=s.difficulty;
     flipped=s.flipped===true;$<HTMLSelectElement>('#difficulty').value=String(difficulty);
     $('#modeStat').textContent=mode.toUpperCase();$('#log').textContent=result??`${turn==='w'?'WHITE':'BLACK'} TO MOVE${offline.check()?' — CHECK':''}`;
   }
 }catch{/* Leave unrecognized saved data untouched. */}
 render();if(over&&mode!=='online')$('#boardTurn').textContent=offline.outcome()??'Match ended';
}
async function finish(result:string,points:number){const own=matchEpoch;const status=await cloudGame.complete(points,mode,result,{board,turn,history,last});if(!disposed&&own===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await stats();}}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug','rich-chess').order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="rc-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',G).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();$('#best').textContent=Number(p?.best_score||0).toLocaleString();$('#wins').textContent=Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0).toLocaleString()}}
function closeRoomView(){
 roomEpoch++;inviteGame=null;roomReady=false;onlineSending=false;roomMoveNotice='';roomRefresh=null;clearInterval(roomPoll);roomPoll=0;
 const prior=channel;channel=null;room=null;if(prior)void supabase.removeChannel(prior);
}
const roomKey=()=>user?.id?'rb-chess-room:'+user.id:'';
const fullKey=()=>user?.id?'rb-full-chess-room:'+user.id:'';
function rememberRoom(key:string,other:string,code:string){
 try{sessionStorage.removeItem(other);sessionStorage.setItem(key,code);}catch{}
}
type InviteState={code:string;ready:boolean;seat:C;turn:C;ply:number;moves:Array<{from:string;to:string;promotion?:K}>;result:string|null};
const inviteResult:Record<string,string>={'white-mate':'WHITE WINS · CHECKMATE','black-mate':'BLACK WINS · CHECKMATE',stalemate:'DRAW · STALEMATE',insufficient:'DRAW · INSUFFICIENT MATERIAL',repetition:'DRAW · THREEFOLD REPETITION','fifty-moves':'DRAW · FIFTY-MOVE RULE'};
async function callInvite(body:Record<string,unknown>):Promise<InviteState>{
 const {data,error}=await supabase.functions.invoke('rich-chess-match',{body});
 if(error)throw Error('Full Rules room request did not complete.');
 if(!data||!Array.isArray(data.moves)||data.ply!==data.moves.length||data.ply>2048||!/^[A-F0-9]{12}$/.test(data.code)||!['b','w'].includes(data.seat)||!['b','w'].includes(data.turn))throw Error('Full Rules room response was not valid.');
 return data;
}
function showInvite(state:InviteState,animate=false){
 if(room?.authority!=='invite'||room.room_code!==state.code||room.color!==state.seat)throw Error('Invite room changed.');
 const game=new OfflineChess();
 const idx=(key:string)=>/^[a-h][1-8]$/.test(key)?(8-Number(key[1]))*8+'abcdefgh'.indexOf(key[0]!):-1;
 if(!state.moves.every(m=>m&&game.move(idx(m.from),idx(m.to),m.promotion))||game.turn()!==state.turn)throw Error('Invite move history could not be replayed.');
 const result=state.result&&Object.hasOwn(inviteResult,state.result)?inviteResult[state.result]:null;
 if(game.outcome()!==result)throw Error('Invite outcome could not be verified.');
 const advanced=state.ply>history.length;
 if(state.ply!==history.length||state.turn!==turn||result)roomMoveNotice='';
 if(advanced){clearMatchInput();}
 inviteGame=game;board=game.board();turn=game.turn();history=game.history();last=history.at(-1)??null;
 roomReady=state.ready;over=!!result;render();
 if(result)$('#boardTurn').textContent=result;
 if(advanced&&animate&&last)slidePiece(last.from,last.to);
 $('#log').textContent=result??(roomMoveNotice||(state.ready?`${turn==='w'?'WHITE':'BLACK'} TO MOVE`:'Waiting for the other player.'));
 roomHint('INVITE '+state.code+' · '+(state.seat==='w'?'WHITE':'BLACK')+(state.ready?'':' · WAITING'));
}
async function enterInvite(action:'create'|'join'){
 if(!user){roomHint('Tap In required.');return;}
 if(disposed||roomBusy||onlineSending)return;
 const current=roomEpoch;roomBusy=true;
 try{
   const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();
   const state=await callInvite(action==='create'?{action}:{action,code});
   if(disposed||current!==roomEpoch)return;
   closeRoomView();clearMatchInput();matchEpoch++;clearTimeout(aiTimer);
   mode='online';room={authority:'invite',room_code:state.code,color:state.seat};
   board=fresh();turn='w';history=[];over=false;last=null;
   $('#modeStat').textContent='FULL RULES';$<HTMLInputElement>('#roomCode').value=state.code;
   showInvite(state);rememberRoom(fullKey(),roomKey(),state.code);
   roomPoll=window.setInterval(()=>{if(!document.hidden&&!onlineSending)void refreshInvite(false);},1600);
 }catch(e){if(!disposed&&(current===roomEpoch||room?.authority==='invite'))roomHint(e instanceof Error?e.message:'Invite unavailable.');}
 finally{roomBusy=false;}
}
function refreshInvite(animate:boolean):Promise<boolean>{
 if(room?.authority!=='invite'||disposed)return Promise.resolve(false);
 if(roomRefresh)return roomRefresh;
 const own=roomEpoch,code=room.room_code;
 const promise=(async()=>{
   try{const state=await callInvite({action:'snapshot',code});if(disposed||own!==roomEpoch)return false;
     showInvite(state,animate);return true;
   }catch{if(!disposed&&own===roomEpoch){roomReady=false;clearMatchInput();render();roomHint('Reconnecting to Full Rules room…');}return false;}
 })().finally(()=>{if(roomRefresh===promise)roomRefresh=null;});
 roomRefresh=promise;return promise;
}
async function sendInviteMove(m:M){
 if(onlineSending||!roomReady||room?.authority!=='invite'||room.color!==turn||over)return;
 const own=roomEpoch,code=room.room_code;onlineSending=true;
 clearMatchInput();roomMoveNotice='';render();$('#log').textContent='Sending move…';
 try{
   if(roomRefresh)await roomRefresh;
   if(disposed||own!==roomEpoch||!roomReady||over||room.color!==turn)return;
   if(!activeMoves(m.from).some(x=>x.to===m.to&&x.promotion===m.promotion))return;
   const state=await callInvite({action:'move',code,expected:history.length,from:ruleSquare(m.from),to:ruleSquare(m.to),...(m.promotion?{promotion:m.promotion}:{})});
   if(!disposed&&own===roomEpoch)showInvite(state,true);
 }catch{
   if(disposed||own!==roomEpoch)return;
   await refreshInvite(false);
   if(!disposed&&own===roomEpoch)setRoomMoveNotice('Move not confirmed. Check the board before trying again.');
 }finally{if(!disposed&&own===roomEpoch)onlineSending=false;}
}
function roomHint(message:string){$('#roomState').textContent=message;}
const activeStatus=(status:unknown)=>status==='active'||status==='waiting'||status==='open';
const sameBoard=(a:Board,b:Board)=>a.every((p,i)=>p?.c===b[i]?.c&&p?.k===b[i]?.k);
function sideFrom(value:unknown):C {
 if(value==='b'||value==='black')return 'b';
 return 'w';
}
async function enterRoom(action:'create'|'join'){
 if(!user){roomHint('Tap In required.');return;}
 if(disposed||roomBusy||onlineSending)return;
 roomBusy=true;const targetCode=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const prior=roomEpoch;
 try{
   const r=await enterGameRoom('rich-chess',action,action==='create'?{max_players:2,room_type:'board',board_state:fresh(),game_state:{history:[]}}:{room_code:targetCode});
   if(disposed||prior!==roomEpoch)return;
   if(!parseChessBoard(r.board_state)||!activeStatus(r.status)){roomHint('Room board unavailable.');return;}
   closeRoomView();clearMatchInput();matchEpoch++;clearTimeout(aiTimer);
   room={...r,color:r.host_user_id===user.id?'w':'b'};
   mode='online';board=fresh();turn='w';history=[];last=null;over=false;
   $('#modeStat').textContent='ONLINE';$<HTMLInputElement>('#roomCode').value=r.room_code;
   rememberRoom(roomKey(),fullKey(),String(r.room_code));
   render();roomHint('Syncing room '+r.room_code+'…');subscribe();
   await refreshRoom(false);
 }catch(e){if(!disposed&&prior===roomEpoch)roomHint(e instanceof Error?e.message:'Room unavailable');}
 finally{roomBusy=false;}
}
function createRoom(){return enterRoom('create');}
function joinRoom(){return enterRoom('join');}
function subscribe(){
 const own=roomEpoch,id=room.id;
 const invalidate=()=>{if(own===roomEpoch&&!onlineSending)void refreshRoom(false);};
 channel=supabase.channel(`rich-chess:${id}`)
 .on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${id}`},invalidate)
 .on('postgres_changes',{event:'UPDATE',schema:'public',table:'game_rooms',filter:`id=eq.${id}`},invalidate)
 .subscribe((status:string)=>{if(status==='SUBSCRIBED')invalidate();});
 roomPoll=window.setInterval(()=>{if(!document.hidden)invalidate();},2400);
}
async function getJournal(id:string){
 const moves=await supabase.from('game_moves').select('move_number,user_id,move_data,turn').eq('room_id',id).eq('game_key','rich-chess').order('move_number',{ascending:true}).limit(1000);
 if(moves.error)throw Error('Move history unavailable.');
 const snapshot=await supabase.from('game_rooms').select('id,board_state,current_turn,status').eq('id',id).eq('game_key','rich-chess').maybeSingle();
 if(snapshot.error||!snapshot.data)throw Error('Room snapshot unavailable.');
 return {rows:moves.data??[],snapshot:snapshot.data};
}
function refreshRoom(animate:boolean):Promise<boolean>{
 if(!room||mode!=='online'||disposed)return Promise.resolve(false);
 if(roomRefresh)return roomRefresh;
 const own=roomEpoch,id=room.id;
 const work=async()=>{
   try{
     for(let attempt=0;attempt<2;attempt++){
       const {rows,snapshot}=await getJournal(id);
       if(disposed||own!==roomEpoch)return false;
       if(!activeStatus(snapshot.status)){
         roomReady=false;clearMatchInput();render();roomHint('This room has ended.');return false;
       }
       let expected=fresh(),side:C='w',guest:string|undefined;const ordered:M[]=[];
       for(const row of rows){
         const payload=row.move_data;
         if(row.move_number!==ordered.length+1||!payload||typeof payload!=='object'||Array.isArray(payload)||typeof row.user_id!=='string'||((side==='w')!==(row.user_id===room.host_user_id)))throw Error('Room move history is inconsistent.');
         if(side==='b'){guest??=row.user_id;if(guest!==row.user_id)throw Error('Room player changed.');}
         const from=payload.from;
         if(typeof from!=='number'||!Number.isInteger(from)||from<0||from>=64||expected[from]?.c!==side)throw Error('Room move history could not be replayed.');
         const verified=pseudo(expected,from).find(m=>m.to===payload.to&&!check(apply(expected,m),side));
         if(!verified)throw Error('Room move history could not be replayed.');
         expected=apply(expected,verified);ordered.push(verified);side=side==='w'?'b':'w';
         if(row.turn&&sideFrom(row.turn)!==side)throw Error('Room turn is inconsistent.');
       }
       const saved=parseChessBoard(snapshot.board_state);
       if(!saved||!sameBoard(saved,expected)||side!==sideFrom(snapshot.current_turn)){
         if(attempt===0)continue;
         throw Error('Room board and move history disagree.');
       }
       const arrivedDuringMatch=roomReady&&!over&&ordered.length>history.length;
       const changed=history.length!==ordered.length||turn!==side||!sameBoard(board,expected);
       if(changed){roomMoveNotice='';clearMatchInput();board=expected;turn=side;history=ordered;last=history.at(-1)??null;}
       const finished=!all(board,turn).length;
       over=finished;roomReady=snapshot.status==='active';render();
       if(changed&&last&&animate)slidePiece(last.from,last.to);
       if(finished){
         const result=check(board,turn)?`${turn==='w'?'BLACK':'WHITE'} WINS`:'STALEMATE';
         $('#boardTurn').textContent=result;$('#log').textContent=result;
         if(arrivedDuringMatch)void finish(result,result.includes('WHITE')?1200:result.includes('BLACK')?800:400);
       }else $('#log').textContent=roomMoveNotice||(roomReady?`${turn==='w'?'WHITE':'BLACK'} TO MOVE`:'Waiting for the other player.');
       roomHint('ROOM '+room.room_code+' · '+(room.color==='w'?'WHITE':'BLACK')+(roomReady?'':' · WAITING'));
       return true;
     }
   }catch(e){if(!disposed&&own===roomEpoch){roomReady=false;clearMatchInput();render();roomHint(e instanceof Error?e.message:'Room could not sync.');}}
   return false;
 };
 const promise=work().finally(()=>{if(roomRefresh===promise)roomRefresh=null;});roomRefresh=promise;return promise;
}
async function sendMove(m:M){
 if(!room||!user||!roomReady||onlineSending||room.color!==turn)return;
 const own=roomEpoch,id=room.id;
 onlineSending=true;roomMoveNotice='';pick=null;legal=[];render();$('#log').textContent='Sending move…';
 try{
   // Do not let an already-running poll overwrite or duplicate this submission.
   if(roomRefresh)await roomRefresh;
   if(disposed||own!==roomEpoch||!roomReady||over||room?.color!==turn)return;
   const number=history.length+1,verified=all(board,turn).find(x=>x.from===m.from&&x.to===m.to);
   if(!verified)return;
   const result=await supabase.rpc('rb_record_game_move',{
     p_room_id:id,p_from_square:ruleSquare(verified.from),p_to_square:ruleSquare(verified.to),
     p_piece:verified.piece.k,p_captured_piece:verified.capture?.k??'.',
     p_board_state:apply(board,verified),p_next_turn:turn==='w'?'b':'w',p_move_data:verified
   });
   if(disposed||own!==roomEpoch)return;
   if(result.error)throw Error('Move not confirmed. Board resynced; check before retrying.');
   const row=Array.isArray(result.data)?result.data[0]:result.data;
   if(row?.room_id!==id||row.move_number!==number)throw Error('Move confirmation did not match. Board resynced.');
   await refreshRoom(true);
 }catch(e){
   if(disposed||own!==roomEpoch)return;
   await refreshRoom(false);
   if(!disposed&&own===roomEpoch)setRoomMoveNotice(e instanceof Error?e.message:'Could not send the move.');
 }finally{if(!disposed&&own===roomEpoch)onlineSending=false;}
}
async function init(){const {data:{user:u}}=await supabase.auth.getUser();user=u;if(user){const {data:p}=await supabase.from('profiles').select('*').eq('id',user.id).maybeSingle();profile=p;$('#whiteName').textContent=String(p?.display_name||p?.username||'YOU');$('#netState').textContent='ONLINE'}else $('#netState').textContent='OFFLINE';if(disposed)return;restore();cloudGame.begin(user?.id);if(mode==='solo'&&turn==='b'&&!over)ai();if(user){
   let code='',full='';try{code=sessionStorage.getItem(roomKey())??'';full=sessionStorage.getItem(fullKey())??'';}catch{}
   if(full||code){$<HTMLInputElement>('#roomCode').value=full||code;void (full?enterInvite('join'):joinRoom());}
 }
 await stats()}
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>{const next=b.dataset.mode||'solo';if(mode==='online'&&next!=='online'){try{sessionStorage.removeItem(roomKey());sessionStorage.removeItem(fullKey());}catch{}closeRoomView();}if(room&&next==='online')return;mode=next;root.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('active',x===b));$('#modeStat').textContent=mode.toUpperCase();reset()});$('#difficulty').onchange=e=>{difficulty=Number((e.target as HTMLSelectElement).value);save()};$('#newGame').onclick=()=>{if(mode==='online'&&room){roomHint('Leave this room before starting a new board.');return;}reset();};$('#undo').onclick=()=>{if(disposed||mode==='online'||!history.length)return;clearMatchInput();matchEpoch++;clearTimeout(aiTimer);const count=mode==='solo'&&turn==='w'&&history.length>1?2:1;for(let i=0;i<count;i++)offline.undo();board=offline.board();turn=offline.turn();history=offline.history();over=false;pick=null;legal=[];last=history.at(-1)||null;$('#log').textContent=`${turn==='w'?'WHITE':'BLACK'} TO MOVE`;save();render();if(mode==='solo'&&turn==='b')ai()};$('#resign').onclick=()=>{if(mode==='online'&&room){roomHint('Use Solo or Local to leave the room.');return;}clearMatchInput();matchEpoch++;clearTimeout(aiTimer);over=true;render();$('#log').textContent='MATCH RESIGNED'};$('#flip').onclick=()=>{clearBoardInput();flipped=!flipped;save();render()};$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();$('#createFullRoom').onclick=()=>void enterInvite('create');$('#joinFullRoom').onclick=()=>void enterInvite('join');render();void init();
addEventListener('pagehide',()=>{disposed=true;matchEpoch++;roomEpoch++;clearTimeout(aiTimer);closeRoomView()},{once:true});addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
