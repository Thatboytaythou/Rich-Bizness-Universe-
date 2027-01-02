import {supabase} from '../../core/supabase/client';
import './crown-connect-four.css';
import {mountCrownSpectator} from './crown-spectator';
import {loadCourt,showCourtMode} from './court';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import {fresh,advance,restore,resign,opposite,allowed,winningLines,chooseColumn,chooseExtreme,arenaOf,gravityOf,movesOf,countMoves,POWERS,AI_DEPTH,type Position,type Side,type Difficulty,type Arena,type Technique,type Action} from './connect-four.engine';

type Mode='solo'|'local'|'online';
const GAME='crown-connect-four',KEY='rb-crown-connect-four',cloudGame=createArcadePersistence(GAME);
const root=document.querySelector<HTMLElement>('#app')!;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
if(root.dataset.gameOwner==='crown-connect-four-v4')throw Error('duplicate mount');
root.dataset.gameOwner='crown-connect-four-v4';
let position=fresh(),mode:Mode='solo',difficulty:Difficulty='grandmaster',round=1,streak=0,localWins=0,localBest=0,started=Date.now(),user:string|null=null,disposed=false,epoch=0,aiTimer=0,worker:Worker|null=null,saving=false,sessionBegun=false,animating=false,animationTimer=0,roomEpoch=0,poll=0,busy=false,connecting=false,reading=false,requestSeq=0,uncertain=false,code='',version=0,seat:Side|null=null,ready=false,votes:Side[]=[],notice='';
let practice:{position:Position;mode:Mode;round:number;started:number}|null=null;
let technique:Technique='drop';
const powerNames={drop:'Drop',laser:'Laser',nova:'Nova Boom',vortex:'Royal Swap',gravity:'Gravity Reversal'} as const;
const powerHints={drop:'Pick a column • FLIP reverses the board.',laser:'Erase the top enemy crown in a column.',nova:'Blast top crowns in three adjacent columns.',vortex:'Swap opposite top crowns in this column and the column to its right.',gravity:'Reverse the arena gravity and move every stack. Uses one turn.'} as const;
root.innerHTML=`<main class="ccf-shell"><div class="ccf-wrap"><header class="ccf-top"><a href="/gaming.html" aria-label="Back to Gaming">←</a><div class="ccf-brand"><small>RICH BIZNESS ELITE GAME 28 / 28</small><h1>Crown Connect Four Elite</h1></div><span id="net" class="ccf-status">OFFLINE READY</span></header><div class="ccf-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>STREAK</small><strong id="streak">0</strong></article></div><section class="ccf-layout"><section class="ccf-board-shell"><div class="ccf-arena-switch"><button data-arena="classic" aria-pressed="true">CLASSIC • 7×6</button><button data-arena="extreme" aria-pressed="false">⚡ EXTREME • 9×7</button></div><div class="ccf-playerbar"><article><span class="ccf-token gold"></span><div><small>RICH PLAYER</small><strong id="p1Name">YOU</strong></div></article><div id="turn" role="status" aria-live="polite" class="ccf-turn">GOLD CROWN TURN</div><article><div><small>CPU RIVAL</small><strong id="p2Name">GRANDMASTER</strong></div><span class="ccf-token green"></span></article></div><div id="powerTray" class="ccf-power-tray" hidden><div class="ccf-power-title"><b>POWER DUEL <span id="gravityStatus">↓ DOWN</span></b><span id="chargeSummary">I · 5 / II · 5</span></div><div class="ccf-power-buttons"><button data-power="drop" aria-pressed="true"><span>▼</span><b>DROP</b><small>∞</small></button><button data-power="laser" aria-pressed="false"><span>⚡</span><b>LASER</b><small id="charge-laser">2</small></button><button data-power="nova" aria-pressed="false"><span>✦</span><b>NOVA</b><small id="charge-nova">1</small></button><button data-power="vortex" aria-pressed="false"><span>⇄</span><b>SWAP</b><small id="charge-vortex">1</small></button><button data-power="gravity" aria-label="Flip entire board, one turn" aria-pressed="false" title="One tap to reverse gravity across the board"><span>↕</span><b>FLIP</b><small id="charge-gravity">1</small></button></div><span id="powerHelp">Choose a column to drop your crown.</span></div><div id="columns" class="ccf-column-controls"></div><div id="board" role="group" class="ccf-board" aria-label="Crown Connect Four board"></div><div class="ccf-arena-meta"><b id="roundLabel">MATCH 1</b><span id="moveCount">0 / 42 DISCS</span><span id="effectNotice" hidden></span><span id="arenaNotice" aria-live="polite">Tap a column to drop a crown.</span></div><div class="ccf-board-glow"></div></section><aside class="ccf-side"><section class="ccf-card"><h3>PLAY MODE</h3><div class="ccf-modes"><button class="ccf-btn active" data-mode="solo">SOLO AI</button><button class="ccf-btn" data-mode="local">LOCAL</button><button class="ccf-btn" data-mode="online">ONLINE</button></div><select id="difficulty" class="ccf-select"><option value="rookie">ROOKIE</option><option value="hustler">HUSTLER</option><option value="boss">BOSS</option><option value="grandmaster" selected>GRANDMASTER</option></select><div class="ccf-controls"><button id="newGame" class="ccf-btn primary">NEW MATCH</button><button id="undo" class="ccf-btn">UNDO</button><button id="resign" class="ccf-btn danger">RESIGN</button></div><p id="log" role="status" class="ccf-log">Drop a Gold Crown disc to begin.</p></section><section class="ccf-card"><h3>PRIVATE ONLINE DUEL</h3><input id="roomCode" class="ccf-input" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ROOM CODE"><div class="ccf-controls"><button id="createRoom" class="ccf-btn primary">CREATE INVITE</button><button id="joinRoom" class="ccf-btn">JOIN / RECONNECT</button><button id="leaveRoom" class="ccf-btn">LEAVE</button></div><p id="roomState" role="status" class="ccf-log">Tap In required. Private, unranked two-player duels.</p></section><section class="ccf-card"><h3>MOVE HISTORY</h3><ol id="moveRecord" class="ccf-record"></ol></section><section class="ccf-card"><h3>BEST SCORES</h3><div id="leaders" class="ccf-board-list"></div></section></aside></section><footer class="ccf-footer">CROWN CONNECT FOUR ELITE • FOUR AI TIERS • AUTHORITATIVE PRIVATE DUELS</footer></div></main>`;
const shell=$('.ccf-shell');loadCourt(shell);
const spectator=mountCrownSpectator($('.ccf-side'));
let columns:HTMLButtonElement[]=[],cells:HTMLElement[]=[];
const boardRoot=$('#board'),columnRoot=$('#columns');
const fxLayer=document.createElement('div');fxLayer.className='ccf-fx-layer';fxLayer.setAttribute('aria-hidden','true');fxLayer.innerHTML='<div class="ccf-fx-beam"></div><div class="ccf-fx-ring"></div>'+Array.from({length:8},(_,i)=>'<i style="--angle:'+i*45+'deg"></i>').join('');
function ensureGrid(){
 const width=position.board[0]!.length,height=position.board.length;
 if(columns.length===width&&cells.length===height*width)return;
 columnRoot.replaceChildren();boardRoot.replaceChildren();
 shell.style.setProperty('--ccf-cols',String(width));shell.style.setProperty('--ccf-rows',String(height));
 columns=Array.from({length:width},(_,c)=>{const b=document.createElement('button');b.dataset.col=String(c);b.type='button';b.innerHTML='<small>'+(c+1)+'</small><span>▼</span>';b.onclick=()=>play(c,false,technique);b.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();columns[(c+(e.key==='ArrowLeft'?width-1:1))%width]?.focus()}};columnRoot.append(b);return b});
 cells=Array.from({length:width*height},(_,i)=>{const el=document.createElement('div');el.className='ccf-cell';el.dataset.i=String(i);boardRoot.append(el);return el});boardRoot.append(fxLayer);
}
const name=(p:Side)=>p===1?'GOLD CROWN':'GREEN EMPIRE';
const resultText=()=>position.winner==='draw'?'DRAW — BOARD LOCKED':position.winner?name(position.winner)+' WINS':'';
const setLog=(v:string)=>{$('#log').textContent=v;$('#arenaNotice').textContent=v};
const roomKey=()=>user?'rb.connect-four.invite.'+user:'';
const saveKey=(arena:Arena)=>arena==='extreme'?KEY+'-extreme':KEY;
function save(){try{localStorage.setItem(KEY+'-arena',arenaOf(position))}catch{};if(mode!=='online')writeArcadeSave(saveKey(arenaOf(position)),{...position,mode,difficulty,round,streak,localWins,localBest,started})}
function canAct(){return !disposed&&!saving&&!connecting&&!position.winner&&!animating&&(mode!=='solo'||position.turn===1)&&(mode!=='online'||!!code&&ready&&!busy&&!uncertain&&position.turn===seat)}
function render(){
 spectator.update({user,code,round,ready:mode==='online'&&ready,finished:!!position.winner,playing:countMoves(position)>0&&!position.winner});
 ensureGrid();const extreme=arenaOf(position)==='extreme',width=position.board[0]!.length;showCourtMode(shell,mode);shell.dataset.arena=arenaOf(position);shell.dataset.gravity=gravityOf(position);shell.dataset.turn=String(position.turn);shell.classList.toggle('ccf-finished',!!position.winner);
 $('#p1Name').textContent=mode==='local'?'PLAYER 1':mode==='online'?(seat===1?'YOU • GOLD':'OPPONENT'):'YOU';
 $('#p2Name').textContent=mode==='local'?'PLAYER 2':mode==='online'?(seat===2?'YOU • GREEN':'OPPONENT'):difficulty.toUpperCase();
 const lines=winningLines(position.board).filter(x=>position.winner==='draw'||x.player===position.winner),line=lines.flatMap(x=>x.cells);const last=position.last;const effect=position.effect;
 const tray=$('#powerTray');tray.hidden=!extreme;root.querySelectorAll<HTMLButtonElement>('[data-arena]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.arena===arenaOf(position)));b.disabled=!!code||busy||saving;});
 if(extreme){$('#gravityStatus').textContent=gravityOf(position)==='up'?'↑ UP':'↓ DOWN';const charges=position.charges!;$('#chargeSummary').textContent='I · '+Object.values(charges[0]).reduce((a,b)=>a+b,0)+' / II · '+Object.values(charges[1]).reduce((a,b)=>a+b,0);for(const p of POWERS)$('#charge-'+p).textContent=String(charges[position.turn-1]![p]);root.querySelectorAll<HTMLButtonElement>('[data-power]').forEach(b=>{const t=b.dataset.power as Technique;b.setAttribute('aria-pressed',String(t===technique));b.disabled=!canAct()||!Array.from({length:width},(_,c)=>c).some(c=>allowed(position,t,c));});$('#powerHelp').textContent=powerHints[technique];}
 root.dataset.gameplayActive=String(!position.winner&&(mode==='online'?ready:countMoves(position)>0));
 $('#turn').textContent=connecting?'CONNECTING TO ROOM':position.winner?resultText():mode==='online'&&!ready?'WAITING FOR OPPONENT':animating?'CROWN IN MOTION':name(position.turn)+' TURN';
 $('#roundLabel').textContent='MATCH '+round;$('#moveCount').textContent=position.board.flat().filter(Boolean).length+' / '+(width*position.board.length)+' DISCS';
 fxLayer.dataset.effect=effect?.technique??'';fxLayer.dataset.active=String(!!effect&&animating);if(effect){const target=effect.hits.length?effect.hits.reduce((sum,h)=>sum+h.r,0)/effect.hits.length:position.board.length-1;fxLayer.style.setProperty('--impact-x',(effect.technique==='gravity'?50:(effect.column+.5)/width*100)+'%');fxLayer.style.setProperty('--impact-y',(effect.technique==='gravity'?50:(target+.5)/position.board.length*100)+'%');}
 const effectNotice=$('#effectNotice');effectNotice.hidden=!effect;effectNotice.textContent=effect?powerNames[effect.technique].toUpperCase()+' • '+(effect.technique==='gravity'?(gravityOf(position)==='up'?'GRAVITY UP':'GRAVITY DOWN')+' • '+effect.hits.length+' SHIFTED':effect.technique==='vortex'?'2 CROWNS SWAPPED':effect.hits.length+' CROWN'+(effect.hits.length===1?'':'S')+' CLEARED'):'';
 columns.forEach((b,c)=>{const valid=allowed(position,technique,c),blocked=!canAct()||!valid;b.setAttribute('aria-disabled',String(blocked));b.setAttribute('aria-label',powerNames[technique]+' in column '+(c+1));b.lastElementChild!.textContent=gravityOf(position)==='up'?'▲':'▼';b.classList.toggle('blocked',blocked);b.classList.toggle('full',!valid);b.classList.toggle('power-target',extreme&&technique!=='drop'&&canAct()&&valid)});
 cells.forEach((el,i)=>{const r=Math.floor(i/width),c=i%width,v=position.board[r]?.[c]??0,was=el.dataset.piece??'0';el.dataset.piece=String(v);
  el.classList.toggle('win',line.some(x=>x[0]===r&&x[1]===c));el.classList.toggle('last',last?.r===r&&last.c===c);el.classList.toggle('falling',animating&&last?.r===r&&last.c===c);
  const hit=effect?.hits.some(x=>x.r===r&&x.c===c)??false;el.classList.toggle('power-hit',hit);el.dataset.fx=hit?effect!.technique:'';el.classList.toggle('fx-active',hit&&animating);el.classList.toggle('laser-beam',!!(animating&&effect?.technique==='laser'&&effect.column===c));
  if(was!==String(v))el.innerHTML=v?'<span class="ccf-disc p'+v+'" style="--rows:'+(r+1)+';--rise-rows:'+(position.board.length-r)+'"></span><span aria-hidden="true" class="ccf-seat-mark">'+(v===1?'I':'II')+'</span>':'';
  const shift=effect?.shifts?.find(x=>x.to===r&&x.c===c);el.classList.toggle('gravity-shift',!!(animating&&shift));if(shift&&animating){const origin=cells[shift.from*width+c]?.getBoundingClientRect();const dest=el.getBoundingClientRect();if(origin)el.style.setProperty('--gravity-delta',(origin.top-dest.top)+'px');}else el.style.removeProperty('--gravity-delta');
  el.setAttribute('aria-label',(v?name(v):'Empty')+', row '+(r+1)+', column '+(c+1));
 });
 $('#streak').textContent=String(streak);$('#best').textContent=String(localBest);$('#wins').textContent=String(localWins);
 $('#moveRecord').innerHTML=movesOf(position).slice(-8).map((a,i)=>{const n=Math.max(0,countMoves(position)-8)+i;return '<li><b>'+(n+1)+'</b> '+(n%2?'Green':'Gold')+' · '+powerNames[a.technique]+(a.technique==='gravity'?'':(' '+(a.column+1)))+'</li>'}).join('')||'<li>No moves yet</li>';
 $<HTMLSelectElement>('#difficulty').disabled=connecting||mode!=='solo'||countMoves(position)>0&&!position.winner;
 $<HTMLButtonElement>('#undo').disabled=connecting||mode==='online'||!!position.winner||!countMoves(position)||saving;
 $<HTMLButtonElement>('#resign').disabled=connecting||!!position.winner||saving||mode==='online'&&(!ready||busy||uncertain);
 const ng=$<HTMLButtonElement>('#newGame');ng.textContent=mode==='online'?'REMATCH':'NEW MATCH';ng.disabled=connecting||saving||mode==='online'&&(!ready||!position.winner||busy||uncertain||seat!==null&&votes.includes(seat));
 $<HTMLButtonElement>('#createRoom').disabled=!user||!!code||busy;
 $<HTMLButtonElement>('#joinRoom').disabled=!user||busy;$<HTMLInputElement>('#roomCode').disabled=connecting;$<HTMLButtonElement>('#leaveRoom').disabled=!code&&!connecting;
 if(mode!=='online')save();
}
function stopMotion(){epoch++;clearTimeout(aiTimer);clearTimeout(animationTimer);worker?.terminate();worker=null;animating=false;}
function startSession(){if(!user||sessionBegun||mode==='online'||arenaOf(position)==='extreme')return;sessionBegun=true;cloudGame.begin(user,{mode,difficulty})}
function reset(){stopMotion();position=fresh(arenaOf(position));technique='drop';round++;started=Date.now();sessionBegun=false;setLog('New match — Gold opens.');render()}
function animate(){clearTimeout(animationTimer);animating=true;render();const e=epoch;animationTimer=window.setTimeout(()=>{if(disposed||epoch!==e)return;animating=false;render();if(mode==='solo'&&position.turn===2&&!position.winner)scheduleAI()},matchMedia('(prefers-reduced-motion: reduce)').matches?20:position.effect?.technique==='gravity'?1000:position.effect?800:260)}
function play(c:number,ai=false,t:Technique='drop'){if(disposed||connecting||position.winner||!ai&&!canAct()||ai&&(mode!=='solo'||position.turn!==2))return;
 if(!allowed(position,t,c))return;if(mode==='online'){void request(t==='drop'?'move':'power',t==='drop'?{column:c}:{column:c,technique:t});technique='drop';return}
 startSession();try{position=advance(position,c,t)}catch{return}
 technique='drop';setLog(position.winner?resultText():name(opposite(position.turn))+' • '+powerNames[t]+(t==='gravity'?'!':(' at column '+(c+1)+'.')));animate();
 if(position.winner)void finish();
}
function scheduleAI(){clearTimeout(aiTimer);const e=epoch;aiTimer=window.setTimeout(()=>{
 if(disposed||e!==epoch||mode!=='solo'||position.turn!==2||position.winner)return;
 setLog(difficulty.toUpperCase()+' is choosing a move…');worker?.terminate();
 const finishAI=(a:Action|null)=>{worker?.terminate();worker=null;if(a&&!disposed&&e===epoch&&mode==='solo'&&position.turn===2&&!position.winner)play(a.column,true,a.technique)};
 const fallback=()=>arenaOf(position)==='extreme'?chooseExtreme(position,difficulty):{technique:'drop' as const,column:chooseColumn(position.board,AI_DEPTH[difficulty])};
 try{worker=new Worker(new URL('./connect-four.worker.ts',import.meta.url),{type:'module'});
  worker.onmessage=(ev:MessageEvent<{epoch:number;action:Action|null}>)=>{if(ev.data.epoch===e)finishAI(ev.data.action)};
  worker.onerror=()=>finishAI(fallback());worker.postMessage({position,difficulty,epoch:e});
 }catch{finishAI(fallback())}
 },160)}
function undo(){if(connecting||mode==='online'||position.winner||!countMoves(position)||saving)return;
 stopMotion();let moves=movesOf(position).slice(0,-1);if(mode==='solo'&&moves.length%2===1)moves=moves.slice(0,-1);position=moves.reduce((p,a)=>advance(p,a.column,a.technique),fresh(arenaOf(position)));technique='drop';setLog('Previous turn undone.');render()}
async function finish(){if(!position.winner||saving||mode==='online')return;
 if(arenaOf(position)==='extreme'){setLog(resultText()+' • EXTREME PRACTICE');render();return;}
 saving=true;const e=epoch;const result=position.reason==='resign'?'resign':position.winner===1?'win':position.winner==='draw'?'draw':'loss';
 // Preserve legacy score/XP calculation for local/solo sessions; label both local seats fairly.
 if(result==='win'){streak++;localWins++}else if(result!=='resign')streak=0;
 const score=result==='win'?3000+streak*300:result==='draw'?900:300;
 localBest=Math.max(localBest,score);render();setLog(resultText()+(position.reason==='resign'?' • Resigned':''));
 sessionBegun=false;
 try{const status=await cloudGame.complete(score,mode,result,{board:position.board,turn:position.turn,streak,mode},{durationSeconds:Math.max(1,Math.floor((Date.now()-started)/1000)),metadata:{streak,difficulty,moves:position.columns.length}});if(!disposed&&epoch===e){setLog(resultText()+(status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY'));if(status==='synced')void stats()}}
 finally{saving=false;if(!disposed)render()}
}
function leave(clearSaved=true){roomEpoch++;requestSeq++;clearInterval(poll);poll=0;busy=false;connecting=false;reading=false;uncertain=false;notice='';code='';seat=null;ready=false;version=0;votes=[];if(clearSaved&&roomKey())try{localStorage.removeItem(roomKey())}catch{};$('#roomState').textContent='Private table closed.';$('#net').textContent=user?'ONLINE READY':'OFFLINE READY'}
function rememberPractice(){if(mode!=='online')practice={position:structuredClone(position),mode,round,started}}
function resumePractice(){if(!practice)return false;stopMotion();({position,mode,round,started}=practice);practice=null;sessionBegun=false;setLog('Practice board restored.');render();if(mode==='solo'&&position.turn===2&&!position.winner)scheduleAI();return true}
function activate(next:Mode){if(next===mode||saving)return;if(next==='online')rememberPractice();leave(next!=='online');if(mode==='online'&&next!=='online'&&resumePractice()&&(mode as Mode)===next)return;mode=next;reset();if(mode==='online')setLog('Create or join a private duel.')}
type Reply={ok:boolean;code:string;version:number;seat:Side;ready:boolean;position:Position;round:number;votes:Side[];error?:string};
async function request(action:string,extra:Record<string,unknown>={}){
 if(disposed||busy||!user||action==='read'&&reading)return;const mine=roomEpoch,isRead=action==='read',serial=isRead?requestSeq:++requestSeq;if(isRead)reading=true;else{busy=true;notice='';connecting=action==='create'||action==='join';if(connecting){stopMotion();$('#roomState').textContent='Connecting to the private room…';}render()}
 try{const {data}=await supabase.auth.getSession();if(!data.session?.access_token||data.session.user.id!==user)throw Error('Tap In again');
  const body=action==='create'?{action,arena:arenaOf(position)}:{action,code:action==='join'?$<HTMLInputElement>('#roomCode').value.trim().toUpperCase():code,version,...extra};
  const res=await fetch('/api/games/crown-connect-four',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  const r=await res.json() as Reply;if(disposed||mine!==roomEpoch||isRead&&serial!==requestSeq)return;
  if(!res.ok||!r.ok){uncertain=!!code;throw Error(r.error??'room_unavailable')}
  const next=restore(r.position);if(!next||!([1,2] as Side[]).includes(r.seat)||!/^[A-F0-9]{12}$/.test(r.code)||!Number.isInteger(r.version)||!Array.isArray(r.votes))throw Error('room_unavailable');
  if(action!=='create'&&action!=='join'&&r.code!==code)throw Error('room_mismatch');
  if(!['create','join'].includes(action)&&r.version<version)return;
  const entering=mode!=='online'||code!==r.code,moved=!entering&&countMoves(next)===countMoves(position)+1&&r.round===round;
  if(entering){rememberPractice();stopMotion();mode='online';sessionBegun=false;}
  position=next;if(entering||moved||action!=='read')technique='drop';code=r.code;version=r.version;seat=r.seat;ready=r.ready;round=r.round;votes=r.votes;uncertain=false;
  if(roomKey())try{localStorage.setItem(roomKey(),code)}catch{}
  $<HTMLInputElement>('#roomCode').value=code;$('#net').textContent='PRIVATE ONLINE';$('#roomState').textContent=ready?'Connected • You play '+name(seat)+'.':'Invite '+code+' • Waiting for a friend.';
  if(moved||entering)notice='';
  if(notice)setLog(notice);else if(!ready)setLog('Share the room code.');else if(position.winner)setLog(resultText()+(votes.length?' • Rematch requested':''));
  else setLog(position.turn===seat?'Your turn. Drop a crown.':'Opponent’s turn.');
  if(moved){if(position.effect)setLog(name(opposite(position.turn))+' • '+powerNames[position.effect.technique]);animate()}else render();
  if(!poll)poll=window.setInterval(()=>{if(code&&!document.hidden&&!busy)void request('read')},1000);
 }catch(e){if(!disposed&&mine===roomEpoch&&(!isRead||serial===requestSeq)){const message=String((e as Error).message).replaceAll('_',' ')+'. '+(code?'Syncing the exact room.':'Retry or Tap In.');$('#roomState').textContent=message;if(action==='move'||action==='power'){notice='Move not confirmed: '+message;setLog(notice)}uncertain=!!code}}
 finally{if(!disposed&&mine===roomEpoch){if(isRead)reading=false;else{busy=false;const resumeAI=connecting&&mode==='solo'&&position.turn===2&&!position.winner;connecting=false;if(resumeAI)scheduleAI()}render()}}
}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME).order('score',{ascending:false}).limit(8);if(disposed)return;$('#leaders').innerHTML=(s||[]).map((x:any,i)=>'<article><b>#'+(i+1)+'</b><span>'+escapeGameText(x.display_name||x.username||'Rich Player')+'</span><strong>'+Number(x.score||0).toLocaleString()+'</strong></article>').join('')||'<p class="ccf-log">No scores yet.</p>';
 if(user){const {data:p}=await supabase.from('game_player_progress').select('best_score,progress').eq('game_id','2b34e521-036b-4a04-9b4e-41741f9a4e7f').eq('user_id',user).maybeSingle();if(disposed)return;localBest=Math.max(localBest,Number(p?.best_score||0));localWins=Math.max(localWins,Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0));render()}}
$('#board').onclick=e=>{const el=(e.target as Element).closest<HTMLElement>('.ccf-cell');if(el)play(Number(el.dataset.i)%position.board[0]!.length,false,technique)};
root.querySelectorAll<HTMLButtonElement>('[data-power]').forEach(b=>b.onclick=()=>{if(!canAct())return;const t=b.dataset.power as Technique;if(t==='gravity'){play(0,false,t);return}technique=t;setLog(powerHints[technique]);render()});
function changeArena(arena:Arena){
 if(arenaOf(position)===arena||code||busy||saving)return;
 stopMotion();save();technique='drop';sessionBegun=false;
 if(mode==='online'){position=fresh(arena);round=1;setLog('Create or join a '+arena+' duel.');render();return}
 const s=readArcadeSave(saveKey(arena)),p=restore(s);position=p&&arenaOf(p)===arena?p:fresh(arena);round=Number(s.round)||1;started=Number(s.started)||Date.now();
 mode=s.mode==='local'?'local':s.mode==='solo'?'solo':mode;if(typeof s.difficulty==='string'&&s.difficulty in AI_DEPTH){difficulty=s.difficulty as Difficulty;$<HTMLSelectElement>('#difficulty').value=difficulty;}setLog(arena==='extreme'?'Power duel ready. Pick a move, then a column.':'Classic crown match restored.');render();
 if(mode==='solo'&&position.turn===2&&!position.winner)scheduleAI();
}
root.querySelectorAll<HTMLButtonElement>('[data-arena]').forEach(b=>b.onclick=()=>changeArena(b.dataset.arena as Arena));
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>activate(b.dataset.mode as Mode));
$<HTMLSelectElement>('#difficulty').onchange=()=>{difficulty=$<HTMLSelectElement>('#difficulty').value as Difficulty;render()};
$('#newGame').onclick=()=>{if(connecting)return;return mode==='online'?void request('rematch',{round}):reset()};$('#undo').onclick=undo;
$('#resign').onclick=()=>{if(connecting||position.winner||saving)return;if(mode==='online'){void request('resign');return}startSession();stopMotion();position=resign(position,mode==='solo'?1:position.turn);void finish()};
$('#createRoom').onclick=()=>void request('create');$('#joinRoom').onclick=()=>void request('join');$('#leaveRoom').onclick=()=>{const pendingPractice=connecting&&mode!=='online'&&!code;leave();if(pendingPractice){setLog('Join cancelled. Practice board restored.');render();if(mode==='solo'&&position.turn===2&&!position.winner)scheduleAI();return}if(!resumePractice()){mode='solo';reset()}};
const classic=readArcadeSave(KEY);let preferred:Arena='classic';try{if(localStorage.getItem(KEY+'-arena')==='extreme')preferred='extreme'}catch{};const saved=readArcadeSave(saveKey(preferred)),restored=restore(saved);position=fresh(preferred);streak=Math.max(0,Number(classic.streak)||0);localBest=Math.max(0,Number(classic.localBest)||0);localWins=Math.max(0,Number(classic.localWins)||0);
if(restored){position=restored;mode=saved.mode==='local'?'local':'solo';round=Number.isSafeInteger(saved.round)?Math.max(1,Number(saved.round)):1;started=Number(saved.started)||Date.now();if(typeof saved.difficulty==='string'&&saved.difficulty in AI_DEPTH)difficulty=saved.difficulty as Difficulty}
$<HTMLSelectElement>('#difficulty').value=difficulty;render();
(async()=>{const {data:{session}}=await supabase.auth.getSession();if(disposed)return;user=session?.user&&!session.user.is_anonymous?session.user.id:null;if(user){$('#net').textContent='ONLINE READY';try{const stored=localStorage.getItem(roomKey());if(stored)$<HTMLInputElement>('#roomCode').value=stored}catch{}}if(mode==='solo'&&position.turn===2&&!position.winner)scheduleAI();render();void stats()})();
window.addEventListener('pagehide',()=>{disposed=true;spectator.dispose();stopMotion();leave(false)},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
