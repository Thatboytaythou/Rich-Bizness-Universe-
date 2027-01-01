import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import {supabase} from '../../core/supabase/client';
import {loadCourt,showCourtMode} from './court';
import {fresh,restore,legal,play,chooseAI,count,other,type Position,type Side,type Move} from './checkers-engine';
import './rich-checkers-elite.css';
const root=document.querySelector<HTMLElement>('#app')!;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const cloudGame=createArcadePersistence('rich-checkers-elite'),KEY='rb-rich-checkers-elite';
const GAME_ID='a0af0645-8098-46db-90a4-ee7a0e081c1c';
if(root.dataset.gameOwner==='rich-checkers-elite-v4')throw Error('duplicate mount');root.dataset.gameOwner='rich-checkers-elite-v4';
let practiceSnapshot:{position:Position;history:Position[];mode:string;round:number;flipped:boolean}|null=null;
let position=fresh(),selected:number|null=null,history:Position[]=[],mode='solo',difficulty='hustler',flipped=false,visualFlip=false,disposed=false,epoch=0,aiTimer=0,roomEpoch=0,poll=0,busy=false,reading=false,requestSeq=0,moveNotice='',uncertain=false,code='',version=0,seat:Side|null=null,ready=false,round=1,activity=false,user:string|null=null,streak=0,localBest=0,localWins=0;
root.innerHTML=`<main class="rce-shell"><div class="rce-wrap"><header class="rce-top"><a href="/gaming.html" aria-label="Back to Gaming">←</a><div class="rce-brand"><small>RICH BIZNESS ELITE GAME 27 / 28</small><h1>Rich Checkers Elite</h1></div><span id="net" class="rce-status">OFFLINE READY</span></header><div class="rce-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>PIECES</small><strong id="pieces">12–12</strong></article></div><section class="rce-layout"><section class="rce-board-wrap"><div class="rce-player"><span class="rce-disc green"></span><div><small>CPU / RIVAL</small><strong id="greenName">GREEN EMPIRE</strong></div><b id="greenCount">12</b></div><div class="rce-table-label"><span>THE IMPERIAL TABLE</span><b id="roundLabel">ROUND 1</b></div><div class="rce-meta"><span id="turn" role="status" aria-live="polite" class="rce-turn">GOLD TO MOVE</span><span id="rule">FORCED CAPTURES</span></div><div id="board" role="group" class="rce-board" aria-label="Rich Checkers board"></div><div class="rce-player bottom"><span class="rce-disc gold"></span><div><small>RICH PLAYER</small><strong id="goldName">YOU</strong></div><b id="goldCount">12</b></div><div class="rce-capture-strip"><span>GOLD CAPTURES <b id="goldCaptures">0</b></span><span>GREEN CAPTURES <b id="greenCaptures">0</b></span></div><p class="rce-note" id="boardNotice" role="status">Tap a piece, then a highlighted square.</p></section><aside class="rce-side"><section class="rce-panel"><h3>PLAY MODE</h3><div class="rce-modes"><button class="rce-btn active" data-mode="solo">SOLO</button><button class="rce-btn" data-mode="local">LOCAL</button><button class="rce-btn" data-mode="online">ONLINE</button></div><label class="rce-label">CPU DIFFICULTY</label><select id="difficulty" class="rce-select"><option value="rookie">ROOKIE</option><option value="hustler" selected>HUSTLER</option><option value="boss">BOSS</option><option value="grandmaster">GRANDMASTER</option></select><button id="newGame" class="rce-btn primary">NEW MATCH</button><button id="undo" class="rce-btn gold">UNDO PRACTICE MOVE</button><button id="flip" class="rce-btn">FLIP BOARD</button><button id="resign" class="rce-btn danger">RESIGN MATCH</button><p id="log" class="rce-log">Select a gold piece. Captures are mandatory.</p></section><section class="rce-panel"><h3>PRIVATE ONLINE DUEL</h3><input id="roomCode" class="rce-input" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ROOM CODE"><button id="createRoom" class="rce-btn primary">CREATE INVITE</button><button id="joinRoom" class="rce-btn">JOIN / RECONNECT</button><button id="leaveRoom" class="rce-btn">LEAVE TABLE</button><p id="roomState" class="rce-log">Tap In required. Two real players, private and unranked.</p></section><section class="rce-panel"><h3>MOVE RECORD</h3><ol id="moveRecord" class="rce-record"></ol></section><section class="rce-panel"><h3>ELITE LEADERBOARD</h3><div id="leaders" class="rce-board-list"></div></section></aside></section><footer class="rce-footer">RICH CHECKERS ELITE • CROWN CHAMPIONSHIP • PRIVATE VERIFIED DUELS</footer></div></main>`;

const shell=$('.rce-shell');loadCourt(shell);
const boardRoot=$('#board'),cells=Array.from({length:64},(_,i)=>{const b=document.createElement('button');b.type='button';b.dataset.i=String(i);b.className='rce-square '+(((i>>3)+i%8)%2?'dark':'light');b.innerHTML='<span class="rce-token"></span><small aria-hidden="true"></small>';boardRoot.append(b);return b});
const setLog=(s:string)=>{$('#log').textContent=s;$('#boardNotice').textContent=s};
const canAct=()=>!disposed&&!position.winner&&!(mode==='solo'&&position.turn==='green')&&(mode!=='online'||!!code&&ready&&!busy&&!uncertain&&seat===position.turn);
const roomKey=()=>user?'rb.checkers.invite.'+user:'';
function save(){if(mode!=='online')writeArcadeSave(KEY,{...position,gameOver:!!position.winner,mode,difficulty,history:history.slice(-80),flipped,round,localBest,localWins,streak})}
function render(){
 showCourtMode(shell,mode);shell.classList.toggle("rce-flipped",flipped);if(mode==='online'){$('#goldName').textContent=seat==='gold'?'YOU • GOLD':'OPPONENT';$('#greenName').textContent=seat==='green'?'YOU • GREEN':'OPPONENT'}else{$('#goldName').textContent=mode==='local'?'PLAYER 1':'YOU'}
 const playing=!position.winner&&(mode==='online'?ready:position.notation.length>0||history.length>0||selected!==null||position.forcedFrom!==null||position.turn==='green');
 root.dataset.gameplayActive=String(playing);activity=playing;
 if(visualFlip!==flipped){boardRoot.append(...(flipped?[...cells].reverse():cells));visualFlip=flipped;}
 const all=legal(position),options=selected===null?[]:all.filter(m=>m.from===selected),forced=all.some(m=>m.capture!==undefined);
 const last=position.last;
 cells.forEach((b,i)=>{const p=position.board[i],r=i>>3,c=i%8,m=options.find(x=>x.to===i);
  b.classList.toggle('selected',selected===i);b.classList.toggle('legal',!!m);b.classList.toggle('capture',m?.capture!==undefined);
  b.classList.toggle('last',last?.from===i||last?.to===i);b.classList.toggle('available',canAct()&&forced&&all.some(x=>x.from===i));b.setAttribute('aria-pressed',String(selected===i));
  b.setAttribute('aria-label','abcdefgh'[c]!+(8-r)+' '+(p?p.side+(p.king?' king':' piece'):'empty')+(m?', legal move':''));
  const token=b.firstElementChild as HTMLElement,key=p?p.side+(p.king?'K':'M'):'';
  if(token.dataset.piece!==key){token.dataset.piece=key;token.innerHTML=p?'<span class="rce-piece '+p.side+(p.king?' king':'')+'">'+(p.king?'♛':'')+'</span>':''}
  b.lastElementChild!.textContent=r===(flipped?0:7)?'ABCDEFGH'[c]!:'';
 });
 $('#turn').textContent=position.winner?(position.winner==='draw'?'MATCH DRAWN':position.winner.toUpperCase()+' WINS'):mode==='online'&&!ready?'WAITING FOR OPPONENT':position.turn.toUpperCase()+' TO MOVE';
 $('#rule').textContent=position.forcedFrom!==null?'CHAIN JUMP REQUIRED':forced?'CAPTURE REQUIRED':'FORCED CAPTURES ON';
 $('#roundLabel').textContent='ROUND '+round;
 $('#pieces').textContent=count(position.board,'gold')+'–'+count(position.board,'green');
 for(const side of ['gold','green'] as const){$('#'+side+'Count').textContent=String(count(position.board,side));$('#'+side+'Captures').textContent=String(position.captures[side]);}
 $('#best').textContent=String(localBest);$('#wins').textContent=String(localWins);
 $('#moveRecord').innerHTML=position.notation.slice(-8).map(x=>'<li>'+escapeGameText(x)+'</li>').join('')||'<li>No moves yet</li>';
 $<HTMLButtonElement>('#undo').disabled=mode==='online'||!!position.winner||!history.length;
 $<HTMLButtonElement>('#resign').disabled=!!position.winner||mode==='online'&&(!ready||busy||uncertain);
 $<HTMLButtonElement>('#newGame').disabled=mode==='online'&&(!ready||seat!=='gold'||!position.winner||busy||uncertain);
 $<HTMLButtonElement>('#createRoom').disabled=!user||!!code||busy;
 $<HTMLButtonElement>('#joinRoom').disabled=!user||busy;
 $<HTMLButtonElement>('#leaveRoom').disabled=!code;
 save();
}
function pick(i:number){
 if(!canAct())return;
 const allowed=legal(position),m=allowed.find(x=>x.from===selected&&x.to===i);
 if(m){move(m);return}
 if(position.forcedFrom!==null){selected=position.forcedFrom;setLog('Continue the required capture with this piece.');render();return}
 if(allowed.some(x=>x.from===i)){selected=i;setLog('Choose a highlighted square.');}
 else{selected=null;if(position.board[i]?.side===position.turn)setLog('Another piece must capture.');}
 render();
}
boardRoot.addEventListener('click',e=>{const b=(e.target as Element).closest<HTMLButtonElement>('[data-i]');if(b)pick(Number(b.dataset.i))});
boardRoot.addEventListener('keydown',e=>{const b=(e.target as Element).closest<HTMLButtonElement>('[data-i]');if(!b)return;const delta:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8};if(e.key==='Escape'){selected=position.forcedFrom;render();return}const d=delta[e.key];if(d===undefined)return;e.preventDefault();const i=Number(b.dataset.i),n=i+(flipped?-d:d);if(n>=0&&n<64&&(Math.abs(d)===8||(n>>3)===(i>>3)))cells[n]?.focus()});
function animate(m:Move){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const el=cells[m.to]?.querySelector<HTMLElement>('.rce-piece');const src=cells[m.from]?.getBoundingClientRect(),dst=cells[m.to]?.getBoundingClientRect();if(el&&src&&dst)el.animate([{transform:'translate('+(src.x-dst.x)+'px,'+(src.y-dst.y)+'px) scale(1.12)'},{transform:'translate(0,0) scale(1)'}],{duration:220,easing:'cubic-bezier(.16,.85,.28,1)'});}
function move(m:Move,ai=false){if(disposed||position.winner||(!ai&&!canAct()))return;if(mode==='online'){void request('move',{from:m.from,to:m.to});return}
 if(position.forcedFrom===null)history.push(structuredClone(position));
 const before=position;try{position=play(position,m.from,m.to)}catch{return}
 selected=position.forcedFrom;setLog(position.forcedFrom!==null?'CHAIN JUMP — capture again.':position.board[m.to]?.king&&!before.board[m.from]?.king?'CROWNED! Your piece is a king.':m.capture!==undefined?'Capture landed.':'Position advanced.');
 render();animate(m);if(position.winner)void finish();else if(mode==='solo'&&position.turn==='green')scheduleAI();
}
function scheduleAI(){clearTimeout(aiTimer);const mine=epoch;aiTimer=window.setTimeout(()=>{if(disposed||mine!==epoch||mode!=='solo'||position.turn!=='green'||position.winner)return;const m=chooseAI(position,difficulty);if(m)move(m,true)},position.forcedFrom===null?320:220)}
async function finish(){const winner=position.winner;if(!winner)return;
 const mine=epoch;const win=winner==='gold';streak=win?streak+1:0;const score=count(position.board,'gold')*300+position.board.filter(p=>p?.side==='gold'&&p.king).length*550+position.captures.gold*240+(win?5000:winner==='draw'?1500:500)+streak*250;
 if(win)localWins++;localBest=Math.max(localBest,score);setLog(winner==='draw'?'Draw — a balanced battle.':winner.toUpperCase()+' WINS THE CROWN.');render();
 const result=await cloudGame.complete(score,mode,win?'win':winner==='draw'?'draw':'loss',{...position,mode,difficulty,gameOver:true});
 if(!disposed&&mine===epoch){$('#log').textContent+=(result==='synced'?' • CLOUD SAVED':result==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY');if(result==='synced')void stats();}
}
function reset(){epoch++;clearTimeout(aiTimer);position=fresh();history=[];selected=null;round++;setLog('Select a gold piece. Captures are mandatory.');if(mode!=='online')cloudGame.begin(user);render()}
function undo(){if(mode==='online'||position.winner||!history.length)return;epoch++;clearTimeout(aiTimer);const ended=!!position.winner;position=history.pop()!;while(mode==='solo'&&position.turn==='green'&&history.length)position=history.pop()!;selected=position.forcedFrom;if(ended)cloudGame.begin(user);setLog('Last turn undone.');render();if(mode==='solo'&&position.turn==='green')scheduleAI()}
function leave(clearSaved=true){roomEpoch++;clearInterval(poll);poll=0;busy=false;reading=false;requestSeq++;moveNotice='';uncertain=false;code='';seat=null;ready=false;version=0;if(clearSaved&&roomKey())try{localStorage.removeItem(roomKey())}catch{};$('#roomState').textContent='Private invite table closed.';$('#net').textContent=user?'ONLINE READY':'OFFLINE READY';}
function rememberPractice(){if(mode!=='online')practiceSnapshot={position:structuredClone(position),history:structuredClone(history),mode,round,flipped};}
function restorePractice(){if(!practiceSnapshot)return false;({position,history,mode,round,flipped}=practiceSnapshot);practiceSnapshot=null;selected=position.forcedFrom;epoch++;cloudGame.begin(user);setLog('Practice board restored.');render();if(mode==='solo'&&position.turn==='green'&&!position.winner)scheduleAI();return true}
function activate(next:string){if(next===mode)return;roomEpoch++;busy=false;if(next==='online')rememberPractice();if(code)leave();if(mode==='online'&&next!=='online'&&restorePractice()&&mode===next)return;mode=next;flipped=false;reset();}
type Reply={ok:boolean;code:string;version:number;seat:Side;ready:boolean;round:number;position:Position;error?:string};
async function request(action:string,extra:Record<string,unknown>={}){
 if(disposed||busy||!user||action==='read'&&reading)return;const mine=roomEpoch,isRead=action==='read',serial=isRead?requestSeq:++requestSeq;if(isRead)reading=true;else{busy=true;moveNotice='';render()}try{
  const {data}=await supabase.auth.getSession();if(!data.session?.access_token||data.session.user.id!==user)throw Error('Tap In again');
  const body=action==='create'?{action}:{action,code:action==='join'?$<HTMLInputElement>('#roomCode').value.trim().toUpperCase():code,version,...extra};
  const res=await fetch('/api/games/checkers-elite',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  const r=await res.json() as Reply;if(mine!==roomEpoch||disposed||isRead&&serial!==requestSeq)return;
  if(!res.ok||!r.ok){uncertain=!!code;throw Error(r.error??'room_unavailable')}
  const next=restore(r.position);if(!next||!['gold','green'].includes(r.seat)||!/^[A-F0-9]{12}$/.test(r.code)||!Number.isInteger(r.version))throw Error('room_unavailable');
  if(action!=='create'&&action!=='join'&&r.code!==code)throw Error('room_mismatch');
  const entering=mode!=='online'||code!==r.code;
  if(entering){rememberPractice();epoch++;clearTimeout(aiTimer);history=[];mode='online';flipped=r.seat==='green';}
  const moved=(!entering&&version!==r.version)?next.last:null;code=r.code;version=r.version;seat=r.seat;ready=r.ready;round=r.round;position=next;uncertain=false;
  if(entering||moved||position.forcedFrom!==null)selected=position.forcedFrom; // keep a selection on an unchanged poll
  $<HTMLInputElement>('#roomCode').value=code;try{if(roomKey())localStorage.setItem(roomKey(),code)}catch{}
  $('#net').textContent='PRIVATE ONLINE';$('#roomState').textContent=ready?'Connected • You play '+seat+'.':'Invite '+code+' • Waiting for a friend.';
  if(moved||entering)moveNotice='';if(moveNotice)setLog(moveNotice);else if(action!=='read'||moved||entering)setLog(!ready?'Share the room code.':position.winner?position.winner==='draw'?'Draw.':position.winner.toUpperCase()+' WINS THE CROWN.':position.turn===seat?'Your turn.':'Opponent’s turn.');
  render();if(moved)animate(moved);
  if(!poll)poll=window.setInterval(()=>{if(code&&!document.hidden&&!busy)void request('read')},1500);
 }catch(e){if(!disposed&&mine===roomEpoch&&(!isRead||serial===requestSeq)){const message=String((e as Error).message).replaceAll('_',' ')+'. '+(code?'Syncing the exact room.':'Retry or Tap In.');$('#roomState').textContent=message;if(action==='move'){moveNotice='Move not confirmed: '+message;setLog(moveNotice)}uncertain=!!code;}}
 finally{if(!disposed&&mine===roomEpoch){if(isRead)reading=false;else busy=false;render()}}
}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug','rich-checkers-elite').order('score',{ascending:false}).limit(8);if(disposed)return;$('#leaders').innerHTML=(s||[]).map((x:any,i)=>'<article><b>#'+(i+1)+'</b><span>'+escapeGameText(x.display_name||x.username||'Rich Player')+'</span><strong>'+Number(x.score||0).toLocaleString()+'</strong></article>').join('')||'<p class="rce-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('best_score,progress').eq('game_id',GAME_ID).eq('user_id',user).maybeSingle();if(disposed)return;localBest=Math.max(localBest,Number(p?.best_score||0));localWins=Math.max(localWins,Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0));render()}}
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>activate(b.dataset.mode!));
$<HTMLSelectElement>('#difficulty').onchange=()=>{difficulty=$<HTMLSelectElement>('#difficulty').value;save()};
$('#newGame').onclick=()=>mode==='online'?void request('rematch'):reset();
$('#undo').onclick=undo;$('#flip').onclick=()=>{flipped=!flipped;render()};
$('#resign').onclick=()=>{if(mode==='online'){void request('resign');return}if(position.winner)return;epoch++;clearTimeout(aiTimer);position.winner=other(position.turn);position.forcedFrom=null;selected=null;void finish()};
$('#createRoom').onclick=()=>void request('create');$('#joinRoom').onclick=()=>void request('join');$('#leaveRoom').onclick=()=>{leave();if(!restorePractice()){mode='solo';flipped=false;reset()}};
const saved=readArcadeSave(KEY),old=restore(saved);if(old){position=old;selected=old.forcedFrom;mode=saved.mode==='local'?'local':'solo';difficulty=['rookie','hustler','boss','grandmaster'].includes(String(saved.difficulty))?String(saved.difficulty):'hustler';flipped=!!saved.flipped;history=Array.isArray(saved.history)?saved.history.map(restore).filter((x):x is Position=>!!x).slice(-80):[];round=Number.isSafeInteger(saved.round)?Math.max(1,Number(saved.round)):1;localBest=Number(saved.localBest)||0;localWins=Number(saved.localWins)||0;streak=Number(saved.streak)||0;}
$<HTMLSelectElement>('#difficulty').value=difficulty;render();
(async()=>{const {data:{session}}=await supabase.auth.getSession();if(disposed)return;user=session?.user&&!session.user.is_anonymous?session.user.id:null;if(!position.winner)cloudGame.begin(user);if(mode==='solo'&&position.turn==='green'&&!position.winner)scheduleAI();if(user){$('#net').textContent='ONLINE READY';try{const savedCode=localStorage.getItem(roomKey());if(savedCode)$<HTMLInputElement>('#roomCode').value=savedCode}catch{};}render();void stats()})();
window.addEventListener('pagehide',()=>{disposed=true;epoch++;clearTimeout(aiTimer);leave(false)},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
