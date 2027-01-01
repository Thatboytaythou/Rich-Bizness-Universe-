import {enterGameRoom,exitGameRoom} from './room-gateway';
import {createArcadeScene,paintDJStage,djSprites,DJ_LANE_COLORS} from './arcade-scene';
import {createArcadePersistence} from './arcade-persistence';
import {createGameBestRecord,trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import {escapeGameText,createArcadeLifecycle} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('dj-radio-run'),lifecycle=createArcadeLifecycle();let disposed=false,matchEpoch=0,finishing=false;
const inputLifecycle=new AbortController();const {signal:inputSignal}=inputLifecycle;
const bestRecord=createGameBestRecord('dj-radio-run','rb-dj-radio-run-best');
import { supabase } from '../../core/supabase/client';
import './dj-radio-run.css';

type Note={lane:number,offset:number,speed:number};
const KEYS=['A','S','K','L'] as const;
const MARKS=['◆','●','▲','■'] as const;
const NOTE_RUN=415;
const HIT_WINDOW=72;
const LATE_LIMIT=50;
const MAX_ACTIVE_GAP=5000;
const GAME_ID='d5610516-feca-4b78-9c8a-fdad8e58926a';
const GAME_SLUG='dj-radio-run',RELAY_CONTRACT='dj-score-relay-v1';
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const root:HTMLElement=mount;
if(root.dataset.gameOwner)throw new Error(`Conflicting game owner: ${root.dataset.gameOwner}`);
root.dataset.gameOwner=GAME_SLUG;
root.innerHTML=`<main class="drr-shell"><div class="drr-wrap">
<header class="drr-top"><a href="/gaming" aria-label="Back to Gaming">←</a><div class="drr-brand"><small>RICH BIZNESS · ARCADE 03</small><h1>DJ Radio Run</h1></div><span id="netState" class="drr-status">OFFLINE READY</span></header>
<section class="drr-layout">
 <section class="drr-console" aria-label="Rhythm deck">
  <div class="drr-stats" aria-label="Run statistics">
   <article><small>Score</small><strong id="score">0</strong></article>
   <article><small>Combo</small><strong id="combo">0</strong></article>
   <article><small>Best</small><strong id="best">0</strong></article>
   <article><small>Lives</small><strong id="lives">3</strong></article>
  </div>
  <div id="judgment" class="drr-judgment" data-tone="neutral"><strong id="judgmentLabel">Ready on deck</strong><span id="timingHint">Match the symbol at the hit line</span></div>
  <div class="drr-stage">
   <canvas id="gameCanvas" aria-hidden="true"></canvas>
   <div class="drr-overlay"><span class="drr-chip" id="songChip">◈ RICH FREQUENCY 01</span><span class="drr-chip" id="modeChip">SOLO</span></div>
   <div class="drr-lanes" aria-label="Touch pads">${KEYS.map((key,i)=>`<button type="button" data-lane="${i}" aria-label="Lane ${i+1}, key ${key}" aria-keyshortcuts="${key}"><span aria-hidden="true">${MARKS[i]}</span><kbd aria-hidden="true">${key}</kbd></button>`).join('')}</div>
  </div>
  <div class="drr-controls drr-transport"><button id="start" class="drr-btn primary">Start run</button><button id="pause" class="drr-btn" disabled>Pause</button><button id="reset" class="drr-btn" disabled>Reset</button><button id="end" class="drr-btn danger" disabled>End run</button></div>
  <span id="announceRun" class="drr-sr" role="status"></span><p id="log" class="drr-log">Tap Start run. Use the four pads, A S K L, or arrow keys.</p>
 </section>
 <aside class="drr-side">
  <section class="drr-card"><h2>Deck settings</h2><label for="mode">Play mode</label><select id="mode" class="drr-select"><option value="solo">Solo run</option><option value="local">Local score duel</option><option value="online">Private unranked score relay</option></select><label for="difficulty">Difficulty</label><select id="difficulty" class="drr-select"><option value="1">Rookie BPM</option><option value="2" selected>Elite BPM</option><option value="3">Boss BPM</option></select><p class="drr-log">Tap when the note crosses the bright line. The arrow on each note matches its pad.</p></section>
  <section class="drr-card"><h2>Private friend score relay</h2><label for="roomCode">Room code</label><input id="roomCode" class="drr-input" maxlength="8" placeholder="Enter code" autocapitalize="characters" autocomplete="off"/><div class="drr-controls"><button id="createRoom" class="drr-btn primary">Create</button><button id="joinRoom" class="drr-btn">Join</button><button id="leaveRoom" class="drr-btn" disabled>Leave</button></div><p id="roomState" class="drr-log" aria-live="polite">Tap In and connect with a friend. Relay scores are unranked.</p></section>
  <section class="drr-card"><h2>Leaderboard</h2><div id="leaders" class="drr-board"></div></section>
 </aside>
</section></div></main>`;
const $=<T extends HTMLElement>(q:string)=>root.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#gameCanvas');
const context=canvas.getContext('2d',{alpha:false});if(!context)throw Error('Canvas unavailable');const ctx:CanvasRenderingContext2D=context;
const scene=createArcadeScene(canvas,ctx,paintDJStage,2.5),sprites=djSprites();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reactedAt=[-Infinity,-Infinity,-Infinity,-Infinity];
let notes:Note[]=[],running=false,paused=false,score=0,combo=0,lives=3,best=bestRecord.best(),difficulty=2,mode='solo',last=0,spawn=0,user:any=null,profile:any=null,room:any=null,channel:any=null,remoteScore=0;
function resize(){if(scene.resize())draw(0);}
function stats(){$('#score').textContent=score.toLocaleString();$('#combo').textContent=String(combo);$('#best').textContent=best.toLocaleString();$('#lives').textContent=String(lives)}
const pads=Array.from(root.querySelectorAll<HTMLButtonElement>('[data-lane]'));
let lastSync=0,syncing=false,roomBusy=false,roomRevision=0,peerCheck=0,relayConnected=false;
const relayPeers=new Set<string>();
const relayReady=()=>!!room&&relayConnected&&relayPeers.size>0&&getAuthSnapshot().user?.id===user?.id;
function judgment(label:string,hint:string,tone='neutral'){
 $('#judgmentLabel').textContent=label;$('#timingHint').textContent=hint;$('#judgment').dataset.tone=tone;
}
function announce(text:string){$('#announceRun').textContent=text;}
function controls(){
 $<HTMLButtonElement>('#start').disabled=running||finishing||roomBusy||!bestRecord.ready()||($<HTMLSelectElement>('#mode').value==='online'&&!relayReady());
 for(const id of ['pause','reset','end'])$<HTMLButtonElement>('#'+id).disabled=!running;
 for(const id of ['mode','difficulty'])$<HTMLSelectElement>('#'+id).disabled=running||finishing;
 for(const id of ['createRoom','joinRoom'])$<HTMLButtonElement>('#'+id).disabled=running||finishing||roomBusy;
 $<HTMLButtonElement>('#leaveRoom').disabled=!room||roomBusy||finishing;
 for(const b of pads)b.setAttribute('aria-disabled',String(!running||paused));
}
function draw(t:number,sampleFrame=false){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(sampleFrame?t:undefined);
 const bar=h-99,laneSize=w/4,scale=bar/(NOTE_RUN-28);
 const useMotion=running&&!paused&&!reducedMotion.matches;
 const pulse=useMotion?(1+Math.cos(t*Math.PI/340))*.5:0;
 const ready=[false,false,false,false];
 for(const n of notes)if(Math.abs(n.offset)<20)ready[n.lane]=true;
 // One bright center line across all four pads; only the lined-up lane brightens.
 ctx.fillStyle='#f3fff8';ctx.globalAlpha=.63+pulse*.15;ctx.fillRect(0,bar-1,w,2);ctx.globalAlpha=1;
 for(let i=0;i<4;i++){
  const x=i*laneSize,reacted=useMotion&&t>=reactedAt[i]!&&t-reactedAt[i]!<120;
  ctx.fillStyle=DJ_LANE_COLORS[i]!;ctx.globalAlpha=reacted||ready[i]?.78:.15+pulse*.08;
  ctx.fillRect(x+4,bar-11,Math.max(1,laneSize-8),22);
  ctx.globalAlpha=1;ctx.strokeStyle=DJ_LANE_COLORS[i]!;ctx.lineWidth=1.5;
  ctx.strokeRect(x+4,bar-11,Math.max(1,laneSize-8),22);
 }
 for(const n of notes){
  const y=bar+n.offset*scale;if(y<-20||y>h)continue;
  const size=Math.min(92,laneSize-6),x=(n.lane+.5)*laneSize;
  ctx.drawImage(sprites[n.lane]!,x-size/2,y-15,size,30);
  ctx.fillStyle='#fff';ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(MARKS[n.lane]!,x,y);
 }
}
function advance(t:number){
 if(!last){last=t;return;}
 const dt=Math.max(0,t-last);last=Math.max(last,t);
 // A visible late frame must advance the same beat clock as a physical input.
 // Long suspension is a pause, not an instant loss of lives.
 if(dt>MAX_ACTIVE_GAP){setPaused(true);return;}
 for(const n of notes)n.offset+=n.speed*dt;
 spawn+=dt;
 const interval=[850,620,430][difficulty-1]??620;
 while(spawn>=interval){
  spawn-=interval;
  const speed=[.22,.31,.42][difficulty-1]??.31;
  notes.push({lane:Math.floor(Math.random()*4),offset:-NOTE_RUN+speed*spawn,speed});
 }
 const current=notes.filter(n=>n.offset<=LATE_LIMIT),missed=notes.length-current.length;
 if(!missed)return;
 notes=current;lives=Math.max(0,lives-missed);combo=0;
 judgment('Missed note','Keep your eyes on the bright line','miss');
 $('#log').textContent='MISS — a note passed the line.';
 stats();
 if(lives===0)void finish('out');
}
function loop(t:number){
 if(disposed||document.hidden||!running||paused)return;
 advance(t);
 if(!running||paused)return;
 if(mode==='online'&&relayReady()&&t-lastSync>=500&&!syncing){
  lastSync=t;syncing=true;void syncScore().finally(()=>{syncing=false});
 }
 draw(t,true);lifecycle.frame(loop);
}
function hit(lane:number){
 if(disposed||!running||paused)return;
 // Judge the physical press, not the position on the last painted frame.
 const now=performance.now();advance(now);
 if(!running||paused)return;
 reactedAt[lane]=now;
 let chosen=-1,dist=Infinity,offset=0;
 notes.forEach((n,i)=>{if(n.lane===lane&&Math.abs(n.offset)<dist){dist=Math.abs(n.offset);offset=n.offset;chosen=i;}});
 const good=chosen>=0&&dist<HIT_WINDOW;
 pads[lane]?.setAttribute('data-flash',good?'hit':'miss');
 setTimeout(()=>{if(reactedAt[lane]===now)pads[lane]?.removeAttribute('data-flash');},145);
 if(good){
  notes.splice(chosen,1);combo++;
  const points=Math.round((120-dist)*Math.max(1,combo/5)*difficulty);
  score+=points;if(mode!=='online')best=bestRecord.record(score);
  const label=dist<20?'Perfect drop!':dist<42?'Elite hit!':'Good hit';
  judgment(label,`+${points} pts · ${dist<20?'On the line':offset<0?'Early':'Late'}`,'hit');
  $('#log').textContent=label;
 }else{
  combo=0;score=Math.max(0,score-25);
  judgment('Miss',chosen>=0&&offset<0?'Too early · wait for the line':'Catch the next note','miss');
  $('#log').textContent='MISS — catch the next beat.';
 }
 stats();
}
function startRun(reset=false){
 if(disposed||finishing||roomBusy||!bestRecord.ready()||(running&&!reset))return;
 const nextMode=$<HTMLSelectElement>('#mode').value;
 if(nextMode==='online'&&!relayReady()){setRoomStatus('Connect an authorized friend before starting.');return;}
 if(!running){matchEpoch++;if(nextMode!=='online')cloudGame.begin(bestRecord.cloudOwner());}
 last=performance.now();spawn=0;
 difficulty=Math.max(1,Math.min(3,Number($<HTMLSelectElement>('#difficulty').value)||2));
 mode=nextMode;lastSync=0;
 score=0;combo=0;lives=3;notes=[];running=true;paused=false;
 root.dataset.gameplayActive='true';$('#pause').textContent='Pause';$('#modeChip').textContent=mode.toUpperCase();
 $('#log').textContent='Frequency live. Match each note at the bright line.';
 judgment('On air','Watch for the first note');announce('Run started.');
 reactedAt.fill(-Infinity);for(const b of pads)b.removeAttribute('data-flash');
 stats();controls();draw(0);lifecycle.frame(loop);
}
async function finish(result:string){
 if(!running||disposed||finishing)return;
 running=false;paused=false;finishing=true;lifecycle.clearFrame();draw(0);
 root.dataset.gameplayActive='false';$('#pause').textContent='Pause';$('#start').textContent='Play again';
 const epoch=matchEpoch;
 judgment(result==='out'?'Out of lives':'Run complete',score.toLocaleString()+' points');
 announce('Run complete. '+score.toLocaleString()+' points.');
 $('#log').textContent='RUN COMPLETE — '+score.toLocaleString()+' POINTS';
 controls();
 try{
  if(mode==='online'){await syncScore();if(!disposed&&epoch===matchEpoch)$('#log').textContent+=' • PRIVATE UNRANKED RELAY · NO RANKED RESULT';return;}
   const status=await cloudGame.complete(score,mode,result,{score,combo,difficulty,best});
  if(!disposed&&epoch===matchEpoch){
   $('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';
   if(status==='synced')await leaderboard();
  }
 }finally{finishing=false;if(!disposed)controls();}
}
async function leaderboard(){const {data}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="drr-log">No ranked runs yet.</p>'}
function setRoomStatus(message:string){$('#roomState').textContent=message;controls();}
function stopRelay(message:string){
 relayPeers.clear();
 if(running&&mode==='online'){running=false;paused=false;matchEpoch++;lifecycle.clearFrame();root.dataset.gameplayActive='false';$('#pause').textContent='Pause';$('#start').textContent='Start run';judgment('Relay ended','Reconnect with a friend');$('#log').textContent='Private relay ended • no ranked result saved.';draw(0);}
 setRoomStatus(message);
}
async function clearRoom(){
 roomRevision++;peerCheck++;relayConnected=false;lifecycle.clearRepeat();stopRelay('Private relay closed.');
 const old=channel,previous=room;channel=null;remoteScore=0;
 if(old)await releaseGameRealtimeChannel(old).catch(()=>undefined);
 if(previous)await exitGameRoom(GAME_SLUG,previous.id);
 room=null;
}
async function enterRoom(action:'create'|'join'){
 if(!user)return setRoomStatus('Tap In required.');if(disposed||running||roomBusy||finishing)return;
 const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();
 if(action==='join'&&!code)return setRoomStatus('Enter a room code.');
 roomBusy=true;controls();
 try{await clearRoom();if(disposed)return;const own=++roomRevision;const next=await enterGameRoom(GAME_SLUG,action,action==='create'?{max_players:8,room_type:'private',metadata:{contract:RELAY_CONTRACT}}:{room_code:code,metadata:{contract:RELAY_CONTRACT}});if(disposed||own!==roomRevision)return;if(next.room_type!=='private'||next.max_players!==8||next.metadata?.contract!==RELAY_CONTRACT){await exitGameRoom(GAME_SLUG,next.id);throw Error('Older room version. Create a fresh relay.')}room=next;$<HTMLInputElement>('#roomCode').value=next.room_code;$<HTMLSelectElement>('#mode').value='online';$('#modeChip').textContent='UNRANKED';setRoomStatus('ROOM '+next.room_code+' • WAITING FOR FRIEND');subscribe();}
 catch(e){if(!disposed)setRoomStatus(e instanceof Error?e.message:'Room unavailable');}
 finally{roomBusy=false;if(!disposed)controls();}
}
function createRoom(){return enterRoom('create')}
function joinRoom(){return enterRoom('join')}
async function leaveRoom(){if(disposed||roomBusy||finishing)return;roomBusy=true;controls();try{await clearRoom();}catch{if(!disposed)setRoomStatus('Room leave not confirmed. Rejoin to retry.');}finally{roomBusy=false;if(!disposed)controls()}}
function subscribe(){
 const own=roomRevision,id=room.id,uid=user.id;
 const conn=trackGameRealtimeChannel(supabase.channel('dj-radio-run:'+id,{config:{broadcast:{self:false},presence:{key:uid}}}));channel=conn;
 const current=()=>!disposed&&own===roomRevision&&room?.id===id&&channel===conn&&getAuthSnapshot().user?.id===uid;
 async function updatePeers(){
   if(!current()||!relayConnected)return;const check=++peerCheck;
   const present=Object.keys(conn.presenceState()).slice(0,16);
   const candidate=present.filter(x=>x!==uid);
   if(!present.includes(uid)||!candidate.length){stopRelay('ROOM '+room.room_code+' • WAITING FOR FRIEND');return;}
   if([...relayPeers].some(x=>!candidate.includes(x)))stopRelay('Friend left • reconnect before starting.');
   try{
    const {data,error}=await supabase.from('game_room_members').select('user_id,role,status').eq('room_id',id);
    if(!current()||check!==peerCheck)return;
    if(error)throw error;
    const allowed=new Set((data??[]).filter(m=>(m.status==='active'||m.status==='ready')&&(m.role==='host'||m.role==='player')).map(m=>m.user_id).filter((id):id is string=>typeof id==='string'));
    if(!allowed.has(uid))throw Error('Membership unavailable');
    relayPeers.clear();for(const peer of candidate)if(allowed.has(peer))relayPeers.add(peer);
    if(!relayPeers.size){stopRelay('Waiting for an authorized friend.');return;}
    setRoomStatus('ROOM '+room.room_code+' • '+relayPeers.size+' FRIEND'+(relayPeers.size===1?'':'S')+' CONNECTED · UNRANKED');
   }catch{if(current()&&check===peerCheck)stopRelay('Room membership could not be verified. Rejoin to retry.')}
 }
 conn.on('presence',{event:'sync'},()=>void updatePeers()).on('broadcast',{event:'score'},({payload})=>{
   if(!current()||!relayReady()||!relayPeers.has(payload?.id)||!Number.isSafeInteger(payload?.score)||payload.score<0||payload.score>2147483647)return;
   remoteScore=payload.score;$('#roomState').textContent='FRIEND '+remoteScore.toLocaleString()+' • YOU '+score.toLocaleString()+' · UNRANKED';
 }).subscribe(async status=>{
   if(!current())return;
   if(status==='SUBSCRIBED'){relayConnected=true;$('#netState').textContent='RELAY CONNECTED';try{const tracked=await conn.track({ready:true});if(!current())return;if(tracked!=='ok')throw Error('Presence unavailable');await updatePeers();lifecycle.repeat(()=>void updatePeers(),2000);}catch{if(current()){relayConnected=false;stopRelay('Could not confirm your presence. Rejoin.');}}}
   else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){relayConnected=false;peerCheck++;lifecycle.clearRepeat();$('#netState').textContent='RELAY DISCONNECTED';stopRelay('Friend relay disconnected. Rejoin to continue.');}
 });
}
async function syncScore(){if(!user||!relayReady()||!channel)return;const conn=channel,own=roomRevision;try{const status=await conn.send({type:'broadcast',event:'score',payload:{id:user.id,score:Math.min(2147483647,Math.max(0,Math.floor(score)))}});if(status!=='ok'&&own===roomRevision&&channel===conn){relayConnected=false;stopRelay('Score relay interrupted. Rejoin before starting.');}}catch{if(!disposed&&own===roomRevision&&channel===conn){relayConnected=false;stopRelay('Score relay interrupted. Rejoin before starting.');}}}

pads.forEach((b,lane)=>{
 b.addEventListener('pointerdown',e=>{
  if(e.button!==0||!running||paused)return;
  e.preventDefault();
  hit(lane);
 },{signal:inputSignal});
 // Keyboard and assistive-technology activation generate a zero-detail click.
 b.addEventListener('click',e=>{
  // Touch-generated click can also have detail zero (including in Chromium).
  if(e.detail!==0||('pointerType' in e?Boolean(e.pointerType):performance.now()-reactedAt[lane]!<300))return;
  hit(lane);
 },{signal:inputSignal});
});
window.addEventListener('keydown',e=>{if(e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"]')))return;const map:Record<string,number>={a:0,s:1,k:2,l:3,ArrowLeft:0,ArrowDown:1,ArrowUp:2,ArrowRight:3};const lane=map[e.key.length===1?e.key.toLowerCase():e.key];if(lane!==undefined&&running&&!paused){e.preventDefault();hit(lane);}},{signal:inputSignal});
const setPaused=(value:boolean)=>{
 if(!running||disposed)return;
 paused=value;last=performance.now();root.dataset.gameplayActive=String(!paused);$('#pause').textContent=paused?'Resume':'Pause';
 for(const b of pads)b.removeAttribute('data-flash');
 if(paused){lifecycle.clearFrame();judgment('Paused','Resume when you’re ready');draw(0);}
 else{judgment('On air','Match the note to the bright line');lifecycle.frame(loop);}
 announce(paused?'Run paused.':'Run resumed.');controls();
};
$('#start').onclick=()=>startRun();$('#pause').onclick=()=>setPaused(!paused);$('#reset').onclick=()=>startRun(true);$('#end').onclick=()=>void finish('ended');$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();$('#leaveRoom').onclick=()=>void leaveRoom();$<HTMLSelectElement>('#mode').onchange=()=>{if($<HTMLSelectElement>('#mode').value==='online'&&!relayReady())$('#roomState').textContent='Create or join a room with an authorized friend first.';controls()};
root.dataset.gameplayActive='false';
window.addEventListener('resize',resize,{signal:inputSignal});
const unsubscribe=subscribeAuth(snapshot=>{if(snapshot.ready&&user&&snapshot.user?.id!==user.id){user=null;roomRevision++;peerCheck++;relayConnected=false;lifecycle.clearRepeat();const old=channel;channel=null;room=null;stopRelay('Account changed • Tap In again.');if(old)void releaseGameRealtimeChannel(old);}});
const cleanup=()=>{if(disposed)return;disposed=true;unsubscribe();matchEpoch++;running=false;inputLifecycle.abort();lifecycle.dispose();delete root.dataset.gameplayActive;if(channel)void releaseGameRealtimeChannel(channel);channel=null;};
(window as Window&{__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
window.addEventListener('pagehide',cleanup,{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});document.addEventListener('visibilitychange',()=>{if(disposed)return;if(document.hidden){lifecycle.clearFrame();if(running)setPaused(true);}else{last=0;if(running&&!paused)lifecycle.frame(loop);}},{signal:inputSignal});
resize();stats();controls();
void (async()=>{const {data:{session}}=await supabase.auth.getSession();user=session?.user||null;const restored=await bestRecord.restore();if(disposed)return;best=bestRecord.best();stats();controls();if(user&&!restored)$('#log').textContent='Cloud record unconfirmed • local runs only until reload.';if(user){const {data}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=data;$('#netState').textContent='SYNC READY'}await leaderboard()})();
