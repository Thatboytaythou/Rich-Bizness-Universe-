import {enterGameRoom} from './room-gateway';
import {createArcadeScene,paintDJStage,djSprites,DJ_LANE_COLORS} from './arcade-scene';
import {createArcadePersistence} from './arcade-persistence';
import {createGameBestRecord} from './game-runtime-client';
import {escapeGameText,createArcadeLifecycle} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('dj-radio-run'),lifecycle=createArcadeLifecycle();let disposed=false,matchEpoch=0,finishing=false;
const inputLifecycle=new AbortController();const {signal:inputSignal}=inputLifecycle;
const bestRecord=createGameBestRecord('dj-radio-run','rb-dj-radio-run-best');
import { supabase } from '../../core/supabase/client';
import './dj-radio-run.css';

type Note={lane:number,y:number,speed:number,hit:boolean};
const GAME_ID='d5610516-feca-4b78-9c8a-fdad8e58926a';
const GAME_SLUG='dj-radio-run';
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const root:HTMLElement=mount;
if(root.dataset.gameOwner)throw new Error(`Conflicting game owner: ${root.dataset.gameOwner}`);
root.dataset.gameOwner=GAME_SLUG;
root.innerHTML=`<main class="drr-shell"><div class="drr-wrap"><header class="drr-top"><a href="/gaming">←</a><div class="drr-brand"><small>RICH BIZNESS ELITE GAME 03 / 28</small><h1>DJ RADIO RUN</h1></div><span id="netState" class="drr-status">OFFLINE READY</span></header><section class="drr-hero"><div class="drr-copy"><small>RHYTHM • RUNNER • SOLO • LOCAL • REALTIME SCORE RACE</small><h2>RUN<br/>THE BEAT.</h2><p>Hit four neon lanes on rhythm, build elite combos, survive escalating speed, chase tournaments, and sync high scores and Rich XP through Gaming.</p></div><div class="drr-stats"><article><small>SCORE</small><strong id="score">0</strong></article><article><small>COMBO</small><strong id="combo">0</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>LIVES</small><strong id="lives">3</strong></article></div></section><section class="drr-layout"><div class="drr-stage"><canvas id="gameCanvas"></canvas><div class="drr-overlay"><span class="drr-chip" id="modeChip">SOLO</span><span class="drr-chip" id="songChip">RICH FREQUENCY 01</span></div><div class="drr-lanes">${['A','S','K','L'].map((k,i)=>`<button data-lane="${i}">${k}</button>`).join('')}</div></div><aside class="drr-side"><section class="drr-card"><h3>PLAY CONTROL</h3><select id="mode" class="drr-select"><option value="solo">SOLO RUN</option><option value="local">LOCAL SCORE DUEL</option><option value="online">ONLINE SCORE RACE</option></select><select id="difficulty" class="drr-select"><option value="1">ROOKIE BPM</option><option value="2" selected>ELITE BPM</option><option value="3">BOSS BPM</option></select><div class="drr-controls"><button id="start" class="drr-btn primary">START RUN</button><button id="pause" class="drr-btn">PAUSE</button><button id="reset" class="drr-btn">RESET</button><button id="end" class="drr-btn danger">END RUN</button></div><p id="log" class="drr-log">Tap Start Run. Use A S K L or the four touch pads.</p></section><section class="drr-card"><h3>ONLINE ROOM</h3><input id="roomCode" class="drr-input" maxlength="8" placeholder="ROOM CODE"/><div class="drr-controls"><button id="createRoom" class="drr-btn primary">CREATE</button><button id="joinRoom" class="drr-btn">JOIN</button></div><p id="roomState" class="drr-log">Tap In required for realtime score racing.</p></section><section class="drr-card"><h3>ELITE LEADERBOARD</h3><div id="leaders" class="drr-board"></div></section></aside></section><footer class="drr-footer">DJ RADIO RUN v1.0 • OFFLINE SAVE • SUPABASE REALTIME • RICH XP</footer></div></main>`;

const $=<T extends HTMLElement>(q:string)=>root.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#gameCanvas');
const context=canvas.getContext('2d',{alpha:false});if(!context)throw Error('Canvas unavailable');const ctx:CanvasRenderingContext2D=context;
const scene=createArcadeScene(canvas,ctx,paintDJStage,2.5),sprites=djSprites();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reactedAt=[-Infinity,-Infinity,-Infinity,-Infinity];
let notes:Note[]=[],running=false,paused=false,score=0,combo=0,lives=3,best=bestRecord.best(),difficulty=2,mode='solo',last=0,spawn=0,started=0,user:any=null,profile:any=null,room:any=null,channel:any=null,moveNo=0,remoteScore=0;
function resize(){if(scene.resize())draw(0);}
function stats(){$('#score').textContent=score.toLocaleString();$('#combo').textContent=String(combo);$('#best').textContent=best.toLocaleString();$('#lives').textContent=String(lives)}
function draw(t:number,sampleFrame=false){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(sampleFrame?t:undefined);
 const bar=h-115,laneSize=w/4;
 const pulse=running&&!paused&&!reducedMotion.matches?(1+Math.cos(t*Math.PI/340))*.5:0;
 ctx.fillStyle='#eafffa';ctx.globalAlpha=.26+pulse*.23;ctx.fillRect(0,bar+2,w,2);ctx.globalAlpha=1;
 for(let i=0;i<4;i++){
  const x=i*laneSize,reacted=running&&!paused&&t-reactedAt[i]!<120;
  ctx.fillStyle=DJ_LANE_COLORS[i]!;ctx.globalAlpha=reacted?.74:.2+pulse*.12;
  ctx.fillRect(x+6,bar-8,Math.max(1,laneSize-12),20);
  ctx.globalAlpha=1;ctx.strokeStyle=DJ_LANE_COLORS[i]!;ctx.lineWidth=2;
  ctx.strokeRect(x+6,bar-8,Math.max(1,laneSize-12),20);
 }
 for(const n of notes)if(n.y>=-34&&n.y<h)ctx.drawImage(sprites[n.lane]!,n.lane*laneSize+4,n.y-6,Math.max(1,laneSize-8),45);
}
let lastSync=0,syncing=false,roomBusy=false,roomRevision=0;function loop(t:number){if(disposed||document.hidden)return;if(!last)last=t;const dt=Math.min(34,t-last);last=t;if(running&&!paused){const missLine=scene.box.height-65;spawn+=dt;const interval=[850,620,430][difficulty-1]??620;if(spawn>interval){spawn=0;notes.push({lane:Math.floor(Math.random()*4),y:-40,speed:[.22,.31,.42][difficulty-1]??.31,hit:false})}for(const n of notes)n.y+=n.speed*dt;const miss=notes.filter(n=>n.y>missLine);if(miss.length){lives=Math.max(0,lives-miss.length);combo=0;notes=notes.filter(n=>n.y<=missLine);stats();if(lives<=0)void finish('out')}if(running&&mode==='online'&&room&&t-lastSync>=500&&!syncing){lastSync=t;syncing=true;void syncScore().finally(()=>{syncing=false});}}draw(t,running&&!paused);if(running&&!paused)lifecycle.frame(loop)}
function hit(lane:number){if(disposed||!running||paused)return;reactedAt[lane]=performance.now();const target=scene.box.height-115;let chosen=-1,dist=999;notes.forEach((n,i)=>{if(n.lane===lane){const d=Math.abs(n.y-target);if(d<dist){dist=d;chosen=i}}});const button=root.querySelector<HTMLButtonElement>(`[data-lane="${lane}"]`);button?.classList.add('hit');setTimeout(()=>button?.classList.remove('hit'),100);if(chosen>=0&&dist<72){notes.splice(chosen,1);combo++;score+=Math.round((120-dist)*Math.max(1,combo/5)*difficulty);best=bestRecord.record(score);$('#log').textContent=dist<20?'PERFECT DROP!':dist<42?'ELITE HIT!':'GOOD HIT';stats()}else{combo=0;score=Math.max(0,score-25);$('#log').textContent='MISS — catch the next beat.';stats()}}
function startRun(reset=false){if(disposed||finishing||!bestRecord.ready()||(running&&!reset))return;if(!running){matchEpoch++;cloudGame.begin(bestRecord.cloudOwner());}last=0;spawn=0;difficulty=Math.max(1,Math.min(3,Number($<HTMLSelectElement>('#difficulty').value)||2));mode=($<HTMLSelectElement>('#mode')).value;score=0;combo=0;lives=3;notes=[];started=Date.now();running=true;paused=false;root.dataset.gameplayActive='true';$('#pause').textContent='PAUSE';$('#modeChip').textContent=mode.toUpperCase();$('#log').textContent='Frequency live. Run the beat.';reactedAt.fill(-Infinity);stats();lifecycle.frame(loop)}
async function finish(result:string){if(!running||disposed||finishing)return;running=false;paused=false;lifecycle.clearFrame();draw(0);finishing=true;root.dataset.gameplayActive='false';$('#pause').textContent='PAUSE';const epoch=matchEpoch;$('#log').textContent='RUN COMPLETE — '+score.toLocaleString()+' POINTS';try{const status=await cloudGame.complete(score,mode,result,{score,combo,difficulty,best});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await leaderboard();}}finally{finishing=false;}}
async function leaderboard(){const {data}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="drr-log">No ranked runs yet.</p>'}
async function enterRoom(action:'create'|'join'){if(!user)return $('#roomState').textContent='Tap In required.';if(disposed||roomBusy)return;roomBusy=true;const own=++roomRevision;try{const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const r=await enterGameRoom(GAME_SLUG,action,action==='create'?{max_players:8,room_type:'score_race',game_state:{type:'score-race'}}:{room_code:code});if(disposed||own!==roomRevision)return;room=r;$<HTMLInputElement>('#roomCode').value=r.room_code;mode='online';$<HTMLSelectElement>('#mode').value='online';$('#modeChip').textContent='ONLINE';$('#roomState').textContent='ROOM '+r.room_code+' · SCORE RACE';subscribe();}catch(e){if(!disposed&&own===roomRevision)$('#roomState').textContent=e instanceof Error?e.message:'Room unavailable';}finally{roomBusy=false;}}
function createRoom(){return enterRoom('create')}
function joinRoom(){return enterRoom('join')}
function subscribe(){const own=roomRevision,id=room.id;if(channel)void supabase.removeChannel(channel);channel=supabase.channel('dj-radio-run:'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:'room_id=eq.'+id},(p:any)=>{if(disposed||own!==roomRevision||room?.id!==id||p.new.user_id===user?.id)return;const n=Number(p.new.move_data?.score);if(!Number.isFinite(n)||n<0)return;remoteScore=n;$('#roomState').textContent='RIVAL '+remoteScore.toLocaleString()+' • YOU '+score.toLocaleString()}).subscribe((status:string)=>{if(!disposed&&own===roomRevision)$('#netState').textContent=status==='SUBSCRIBED'?'REALTIME LIVE':status});}
async function syncScore(){if(!user||!room)return;moveNo++;await supabase.from('game_moves').insert({room_id:room.id,game_key:GAME_SLUG,user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:moveNo,move_data:{score,combo,lives},turn:'race'})}

root.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach(b=>b.onclick=()=>hit(Number(b.dataset.lane)));
window.addEventListener('keydown',e=>{if(e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,button,[contenteditable="true"]')))return;const map:Record<string,number>={a:0,s:1,k:2,l:3,ArrowLeft:0,ArrowDown:1,ArrowUp:2,ArrowRight:3};const lane=map[e.key];if(lane!==undefined&&running&&!paused){e.preventDefault();hit(lane);}},{signal:inputSignal});
const setPaused=(value:boolean)=>{if(!running||disposed)return;paused=value;last=0;root.dataset.gameplayActive=String(!paused);$('#pause').textContent=paused?'RESUME':'PAUSE';if(paused){lifecycle.clearFrame();draw(0);}else lifecycle.frame(loop);};
$('#start').onclick=()=>startRun();$('#pause').onclick=()=>setPaused(!paused);$('#reset').onclick=()=>startRun(true);$('#end').onclick=()=>void finish('ended');$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();
root.dataset.gameplayActive='false';
window.addEventListener('resize',resize,{signal:inputSignal});
const cleanup=()=>{if(disposed)return;disposed=true;matchEpoch++;running=false;inputLifecycle.abort();lifecycle.dispose();delete root.dataset.gameplayActive;if(channel)void supabase.removeChannel(channel);channel=null;};
(window as Window&{__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
window.addEventListener('pagehide',cleanup,{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});document.addEventListener('visibilitychange',()=>{if(disposed)return;if(document.hidden){lifecycle.clearFrame();if(running)setPaused(true);}else{last=0;if(running&&!paused)lifecycle.frame(loop);}},{signal:inputSignal});
resize();stats();
void (async()=>{const {data:{session}}=await supabase.auth.getSession();user=session?.user||null;const restored=await bestRecord.restore();if(disposed)return;best=bestRecord.best();stats();if(user&&!restored)$('#log').textContent='Cloud record unconfirmed • local runs only until reload.';if(user){const {data}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=data;$('#netState').textContent='SYNC READY'}await leaderboard()})();
