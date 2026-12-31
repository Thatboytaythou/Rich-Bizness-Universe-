import {newMemory,memoryAction,memoryView,intervalFor,validColor,validLevel,validRule,expectedPattern,botAttempt,type ColorIndex,type MemoryState,type MemoryView,type MemoryLevel,type MemoryRule} from './color-memory-engine';
import './color-memory.css';
type RemoteView=MemoryView&{code:string;version:number;ok:true};
type Options={host:HTMLElement;active:(on:boolean)=>void;legacy:()=>void;token:()=>Promise<string|null>;account:()=>string|null};
const ruleNames={classic:'Echo',reverse:'Reverse',shift:'Color Shift'};
const ruleHint={classic:'Tap the colors in the same order.',reverse:'Tap the colors from last to first.',shift:'Tap the next numbered pad for each color (4 wraps to 1).'};
const names=['Ruby','Sapphire','Emerald','Amber'],glyphs=['◆','●','▲','✦'];
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]!/4294967296;
export function mountColorMemory({host,active,legacy,token,account}:Options){
 host.innerHTML=`<section class="cm-shell" aria-labelledby="cm-title">
 <header class="cm-head"><div><p class="cm-eyebrow">RICH BIZNESS • GAME 25</p><h2 id="cm-title">CHROMA<br><em>CLASH</em></h2><p>Watch the rhythm. Remember the colors. Outlast your rivals.</p></div><span class="cm-badge">MEMORY DUEL</span></header>
 <div id="cm-lobby" class="cm-lobby"><div class="cm-card"><h3>Choose your match</h3><div class="cm-settings"><label>Players<select id="cm-players"><option value="2">2 players</option><option value="3">3 players</option><option value="4" selected>4 players</option></select></label><label>Rounds<select id="cm-rounds"><option value="5">5 rounds</option><option value="8" selected>8 rounds</option><option value="12">12 rounds</option></select></label><label>Difficulty<select id="cm-level"><option value="family">Family</option><option value="arcade" selected>Arcade</option><option value="elite">Elite</option></select></label></div><label class="cm-rule-label">Challenge mode<select id="cm-rule"><option value="classic">Echo • original sequence</option><option value="reverse">Reverse • last to first</option><option value="shift">Color Shift • next pad</option></select></label>
 <button id="cm-local" class="cm-primary">LOCAL • PASS &amp; PLAY</button><button id="cm-bots" class="cm-secondary">SOLO VS AI RIVALS</button><button id="cm-online" class="cm-secondary">CREATE ONLINE ROOM</button><label class="cm-join-label" for="cm-code">Friend's room code</label><div class="cm-join"><input id="cm-code" maxlength="12" placeholder="12-character code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button id="cm-join" class="cm-secondary">JOIN</button></div><button id="cm-reconnect" class="cm-secondary" hidden>RECONNECT</button><a id="cm-signin" href="/tap-in.html?next=%2Frich-color-clash.html" hidden>Tap In for online play</a><p class="cm-note">Online rooms are private and unranked. Local matches share one device.</p></div>
 <div class="cm-card cm-rules"><h3>How to win</h3><p>Each player watches a new pattern on their turn, then repeats it using the four pads. Sequences get longer and faster. Every correct color earns 100 points; perfect rounds build a streak bonus. Choose Echo, Reverse or Color Shift. Practice against AI rivals or challenge your friends.</p><button class="cm-secondary" id="cm-legacy">CLASSIC CARD CLASH</button></div></div>
 <section id="cm-arena" class="cm-arena" hidden><div class="cm-match-head"><div><span id="cm-mode"></span><strong id="cm-round"></strong></div><button id="cm-sound" aria-pressed="false" class="cm-small" title="Toggle sound">SOUND OFF</button><button id="cm-exit" class="cm-small">EXIT</button></div>
 <div id="cm-room" class="cm-room" hidden><strong id="cm-room-code"></strong><button id="cm-copy" class="cm-small">COPY CODE</button></div>
 <div id="cm-scores" class="cm-scores"></div><div class="cm-readout"><span id="cm-phase">READY</span><strong id="cm-turn"></strong><span id="cm-time"></span><span id="cm-rule-banner"></span><div class="cm-meter"><i id="cm-meter"></i></div></div>
 <div class="cm-pads" aria-label="Four memory pads">${names.map((n,i)=>`<button type="button" class="cm-pad cm-c${i}" data-cm-pad="${i}" aria-label="${n} ${i+1}" disabled><b>${glyphs[i]}</b><span>${n}</span><small>${i+1}</small></button>`).join('')}<div class="cm-core" aria-hidden="true"><span>RB</span><small>CHROMA</small></div></div>
 <div id="cm-progress" class="cm-progress" aria-label="Your sequence progress"></div><p id="cm-feedback" class="cm-feedback"></p>
 <button id="cm-start" class="cm-primary" hidden>START MATCH</button><button id="cm-watch" class="cm-primary" hidden>WATCH SEQUENCE</button><button id="cm-rematch" class="cm-primary" hidden>REMATCH</button><button id="cm-refresh" class="cm-secondary" hidden>SYNC ROOM</button></section>
 <p class="cm-status" id="cm-status" role="status"></p></section>`;
 const q=<T extends HTMLElement=HTMLElement>(id:string)=>host.querySelector<T>('#cm-'+id)!;
 const btn=(id:string)=>q<HTMLButtonElement>(id);
 const pads=Array.from(host.querySelectorAll<HTMLButtonElement>('[data-cm-pad]'));
 let state:MemoryState|null=null,view:MemoryView|null=null,remote=false,code='',version=0,open=true,generation=0,busy=false,poll=0,frame=0,offset=0,attempt:ColorIndex[]=[],pattern:ColorIndex[]=[],botInputs:ColorIndex[]=[],botTaps=0,key='',lastFlash=-2,sound=false,audio:AudioContext|undefined,feedback='',uncertain=false,pending:{action:string;extra:Record<string,unknown>}|null=null;
 const currentTime=()=>remote?Date.now()+offset:Date.now();
 const saveKey=()=>account()?'rb.color-memory.room.'+account():'';
 function saved(){try{return saveKey()?localStorage.getItem(saveKey())??'':''}catch{return ''}}
 function status(s:string){q('status').textContent=s}
 function beep(c:number){if(!sound)return;try{audio??=new AudioContext();void audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=[286,371,482,619][c]!;g.gain.setValueAtTime(.075,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.16);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.17)}catch{/* visual cues remain */}}
 function refreshLobby(){const signed=!!account();q('signin').hidden=signed;btn('online').disabled=busy||!signed;btn('join').disabled=busy||!signed;btn('reconnect').hidden=!signed||!/^[A-F0-9]{12}$/.test(saved());btn('reconnect').disabled=busy;}
 function absorb(v:MemoryView){
  const nextKey=v.round+':'+v.turn+':'+v.revealAt;
  if(nextKey!==key){key=nextKey;attempt=[];pattern=[];botInputs=[];lastFlash=-2;}
  if(v.pattern.length)pattern=[...v.pattern];
  view=v;offset=v.serverNow-Date.now();feedback=v.last;
  paint();
 }
 function local(action:string,inputs?:ColorIndex[]){
  if(!state)return;try{const id=state.seats[state.turn]?.id??state.seats[0]!.id;
   state=memoryAction(state,action==='start'||action==='rematch'?state.seats[0]!.id:id,action,Date.now(),random,inputs);
   absorb(memoryView(state,state.seats[state.turn]?.id??state.seats[0]!.id,Date.now()));
  }catch{status('Wait for the correct phase.');}
 }
 async function request(action:string,extra:Record<string,unknown>={}){
  if(!open)return;if(busy){if(action!=='read')pending={action,extra};return;}busy=true;const mine=generation;refreshLobby();if(action!=='read')paint();
  try{
   const access=await token();if(!access)throw Error('Sign in to play online.');
   const r=await fetch('/api/games/color-memory',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+access},body:JSON.stringify({action,code,version,...extra}),signal:AbortSignal.timeout(8000)});
   const data=await r.json() as RemoteView&{error?:string};if(mine!==generation||!open)return;
   if(!r.ok||!data.ok){if(r.status===409&&data.error==='room_updated'){uncertain=true;status('Room changed. Syncing…');return;}throw Error(data.error??'Room unavailable.');}
   if(remote&&code&&action!=='join'&&action!=='create'&&data.code!==code)throw Error('Room mismatch.');
   remote=true;code=data.code;version=data.version;if(uncertain&&action==='read'&&data.phase==='watch'&&data.you===data.turn)attempt=[];uncertain=false;try{if(saveKey())localStorage.setItem(saveKey(),code)}catch{}
   absorb(data);status('Private room connected.');
  }catch{if(mine===generation&&open){uncertain=!!view&&remote;status('Connection unavailable. Retry or sync the room.');}}
  finally{if(mine===generation&&open){busy=false;refreshLobby();paint();const queued=pending;pending=null;if(queued)void request(queued.action,queued.extra);}}
 }
 function action(a:string,extra:Record<string,unknown>={}){if(remote)void request(a,extra);else local(a,extra.inputs as ColorIndex[]|undefined);}
 function show(){host.hidden=false;open=true;refreshLobby();status('');if(!frame)frame=requestAnimationFrame(tick);}
 function exit(){generation++;busy=false;pending=null;view=null;state=null;attempt=[];pattern=[];botInputs=[];botTaps=0;q('arena').dataset.botTaps='0';feedback='';code='';version=0;remote=false;uncertain=false;active(false);paint();status('Choose another match or reconnect.');}
 function paint(){
  q('lobby').hidden=!!view;q('arena').hidden=!view;refreshLobby();
  const v=view;if(!v)return;
  const own=(!remote||v.you===v.turn)&&!v.seats[v.turn]?.bot,phase=v.phase,hostSeat=!remote||v.you===0;
  active(phase==='ready'||phase==='watch');
  q('mode').textContent=(remote?'PRIVATE ONLINE':v.seats.some(p=>p.bot)?'SOLO • AI RIVALS':'LOCAL • PASS & PLAY')+' / '+ruleNames[v.rule??'classic'];q('round').textContent='ROUND '+v.round+' / '+v.rounds;
  q('room').hidden=!remote;q('room-code').textContent=code;
  q('rule-banner').textContent=ruleHint[v.rule??'classic'];
  q('scores').innerHTML=v.seats.map((p,i)=>`<div class="cm-score ${i===v.turn&&phase!=='complete'?'current':''}"><span>${p.bot?'AI RIVAL '+i:'PLAYER '+(i+1)}${remote&&i===v.you?' • YOU':''}</span><strong>${p.score.toLocaleString()}</strong><small>${p.perfect} perfect · ${p.streak}×</small></div>`).join('');
  btn('start').hidden=phase!=='lobby'||!hostSeat;btn('start').disabled=busy||v.seats.length<2;
  btn('watch').hidden=phase!=='ready'||!own;btn('watch').disabled=busy||uncertain;
  btn('rematch').hidden=phase!=='complete'||!hostSeat;btn('rematch').disabled=busy;
  btn('refresh').hidden=!remote;btn('refresh').disabled=busy;
  if(phase==='lobby'){q('phase').textContent='WAITING ROOM';q('turn').textContent=v.seats.length+' / '+v.capacity+' players';q('feedback').textContent='Share the room code. Host can start with two or more.';}
  if(phase==='ready'){q('phase').textContent='READY';q('turn').textContent='PLAYER '+(v.turn+1)+(own?' • YOUR TURN':' • WATCHING');q('feedback').textContent=feedback||'Get ready to memorize.';}
  if(phase==='complete'){const max=Math.max(...v.seats.map(s=>s.score));const winners=v.seats.map((s,i)=>s.score===max?i+1:0).filter(Boolean);q('phase').textContent='CROWN RESULTS';q('turn').textContent=winners.length===1?'PLAYER '+winners[0]+' WINS':'TIE • '+winners.map(i=>'P'+i).join(' / ');q('feedback').textContent='Final score '+max.toLocaleString()+' points • '+feedback;}
  if(phase!=='watch'){q('time').textContent='';q('meter').style.width='0%';q('progress').replaceChildren();pads.forEach(p=>{p.disabled=true;p.classList.remove('lit','hit');});}
 }
 function tick(){
  if(!open)return;
  const v=view,now=currentTime();
  if(v?.phase==='watch'){
   const isBot=!remote&&!!v.seats[v.turn]?.bot,own=(!remote||v.you===v.turn)&&!isBot,interval=intervalFor(v);
   const index=Math.floor((now-v.revealAt)/interval),reveal=now>=v.revealAt&&now<v.inputAt&&index>=0&&index<v.length;
   const lit=(own||isBot)&&reveal&&((now-v.revealAt)%interval)<interval*.65?pattern[index]??-1:-1;
   if(lit!==lastFlash){lastFlash=lit;if(lit>=0)beep(lit);}
   const can=own&&now>=v.inputAt&&now<v.deadline&&!busy&&!uncertain;
   pads.forEach((p,i)=>{p.disabled=!can;p.classList.toggle('lit',lit===i);});
   q('phase').textContent=now<v.revealAt?'GET READY':now<v.inputAt?'WATCH THE PATTERN':now<v.deadline?'REPEAT THE PATTERN':'TIME UP';
   q('turn').textContent=own?'PLAYER '+(v.turn+1)+' • '+v.length+' COLORS':(isBot?'AI RIVAL '+v.turn:'PLAYER '+(v.turn+1))+' IS PLAYING';
   q('time').textContent=now<v.inputAt?'':Math.max(0,Math.ceil((v.deadline-now)/1000))+'s';
   q('meter').style.width=Math.max(0,Math.min(100,(v.deadline-now)/(v.deadline-v.inputAt)*100))+'%';
   q('feedback').textContent=isBot?(now<v.inputAt?'AI rival is memorizing…':'AI rival is entering colors…'):own?(now<v.inputAt?'Memorize the flashing colors.':ruleHint[v.rule??'classic']):'Waiting for their result.';
   q('progress').textContent=Array.from({length:v.length},(_,i)=>i<attempt.length?'●':'○').join(' ');
   if(isBot&&state&&now>=v.inputAt+650&&now<v.deadline){
    if(!botInputs.length)botInputs=botAttempt(state,random);
    const step=Math.floor((now-v.inputAt-650)/260);
    if(step>=attempt.length&&attempt.length<botInputs.length){const c=botInputs[attempt.length]!;attempt.push(c);q('arena').dataset.botTaps=String(++botTaps);beep(c);pads[c]?.classList.add('hit');window.setTimeout(()=>pads[c]?.classList.remove('hit'),150);}
    if(attempt.length===botInputs.length&&step>=botInputs.length)local('submit',[...botInputs]);
   }
   else if(now>=v.deadline&&!busy){if(remote){if(now-poll>550){poll=now;void request('read');}}else local('read');}
  }else if(v?.phase==='ready'&&!remote&&v.seats[v.turn]?.bot){local('watch');}
  else if(v?.phase==='ready'&&remote&&v.readyDeadline){q('time').textContent=Math.max(0,Math.ceil((v.readyDeadline-now)/1000))+'s to start';}
  if(remote&&v&&!busy&&((v.phase!=='watch'&&v.phase!=='ready')||v.you!==v.turn||uncertain||(v.phase==='ready'&&now>=v.readyDeadline))&&now-poll>900){poll=now;void request('read');}
  frame=requestAnimationFrame(tick);
 }
 function tap(c:ColorIndex){
  const v=view,now=currentTime();if(!v||v.phase!=='watch'||(remote&&v.you!==v.turn)||v.seats[v.turn]?.bot||now<v.inputAt||now>=v.deadline||busy||uncertain||attempt.length>=v.length)return;
  attempt.push(c);beep(c);pads[c]?.classList.add('hit');window.setTimeout(()=>pads[c]?.classList.remove('hit'),150);
  // Early mismatch ends the attempt; if a reconnect missed the reveal, submit the full pattern.
  if((pattern.length===v.length&&expectedPattern(pattern,v.rule)[attempt.length-1]!==c)||attempt.length===v.length)action('submit',{inputs:[...attempt]});
 }
 pads.forEach((p,i)=>p.onclick=()=>tap(i as ColorIndex));
 const keyboard=(e:KeyboardEvent)=>{if(host.hidden||!view||e.repeat||/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement)?.tagName??''))return;const n=Number(e.key)-1;if(validColor(n)){e.preventDefault();tap(n);}};
 document.addEventListener('keydown',keyboard);
 function settings(){const level=q<HTMLSelectElement>('level').value,rule=q<HTMLSelectElement>('rule').value;return {capacity:Number(q<HTMLSelectElement>('players').value),rounds:Number(q<HTMLSelectElement>('rounds').value),level:(validLevel(level)?level:'arcade') as MemoryLevel,rule:(validRule(rule)?rule:'classic') as MemoryRule};}
 btn('local').onclick=()=>{exit();const s=settings();state=newMemory('local-0',s.capacity,s.rounds,s.level,false,s.rule);local('start');status('Pass the phone between turns.');};
 btn('bots').onclick=()=>{exit();const s=settings();state=newMemory('local-0',s.capacity,s.rounds,s.level,false,s.rule,true);local('start');status('AI rivals are ready.');};
 btn('online').onclick=()=>{exit();void request('create',settings());};
 btn('join').onclick=()=>{const c=q<HTMLInputElement>('code').value.trim().toUpperCase();if(!/^[A-F0-9]{12}$/.test(c)){status('Enter a valid 12-character room code.');return;}exit();void request('join',{code:c});};
 btn('reconnect').onclick=()=>{const c=saved();exit();void request('join',{code:c});};
 btn('start').onclick=()=>action('start');btn('watch').onclick=()=>action('watch');btn('rematch').onclick=()=>action('rematch');btn('refresh').onclick=()=>void request('read');btn('exit').onclick=exit;
 btn('legacy').onclick=()=>{hide();legacy();};
 btn('copy').onclick=async()=>{try{await navigator.clipboard.writeText(code);status('Room code copied.')}catch{status('Share code '+code)}};
 btn('sound').onclick=()=>{sound=!sound;btn('sound').textContent=sound?'SOUND ON':'SOUND OFF';btn('sound').setAttribute('aria-pressed',String(sound));if(sound)beep(0);};
 function hide(){exit();open=false;generation++;cancelAnimationFrame(frame);frame=0;host.hidden=true;}
 function dispose(){hide();document.removeEventListener('keydown',keyboard);void audio?.close().catch(()=>{});}
 return {show,hide,dispose,refreshLobby};
}
