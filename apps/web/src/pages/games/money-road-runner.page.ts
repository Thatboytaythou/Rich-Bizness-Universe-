import {metalPanel} from './arcade-cinematic';
import {createArcadePersistence} from './arcade-persistence';
import {createGameBestRecord,runGameRoomAction,trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {enterGameRoom} from './room-gateway';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
import { supabase } from '../../core/supabase/client';
import './money-road-runner.css';

type Kind='cash'|'car'|'boost'|'barrier'|'magnet';
type ObjectRow={lane:number;y:number;kind:Kind;size:number;spin:number};
const SLUG='money-road-runner';
const cloudGame=createArcadePersistence(SLUG),arcade=createArcadeLifecycle();
let disposed=false,finishing=false;
const mountRoot=document.querySelector<HTMLElement>('#app');
if(!mountRoot)throw new Error('Missing #app mount');
const root:HTMLElement=mountRoot;
if(root.dataset.gameOwner===`${SLUG}-v5`)throw new Error('Duplicate Money Road Runner mount blocked');
root.dataset.gameOwner=`${SLUG}-v5`;
root.innerHTML=`<main class="mrr-shell"><div class="mrr-wrap">
<header class="mrr-top"><a href="/gaming" aria-label="Back to Gaming">←</a><div><small>RICH BIZNESS ELITE GAME 04 / 28</small><h1>MONEY ROAD RUNNER</h1></div><span id="net" class="mrr-pill">OFFLINE READY</span></header>
<section class="mrr-hero"><div><small>ENDLESS RUNNER • SCORE RACE • OFFLINE • REALTIME</small><h2>OWN THE<br>MONEY ROAD.</h2><p>Switch lanes, jump traffic, slide barriers, chain cash streaks, trigger Rich Rush and outrun the city.</p></div><div class="mrr-stats"><article><small>SCORE</small><strong id="score">0</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>COMBO</small><strong id="combo">x1</strong></article><article><small>RICH RUSH</small><strong id="rush">0%</strong></article><article><small>DISTANCE</small><strong id="distance">0m</strong></article><article><small>RIVAL</small><strong id="rival">0</strong></article></div></section>
<section class="mrr-grid"><div class="mrr-stage"><canvas id="game" aria-label="Money Road Runner game"></canvas><div class="mrr-hud"><span id="lives">♥♥♥</span><span id="speed">1.0X</span><span id="mission">COLLECT 20 CASH</span></div><div id="countdown" class="mrr-countdown" hidden></div><div class="mrr-mobile"><button class="mrr-btn" data-a="left">←</button><button class="mrr-btn" data-a="jump">↑</button><button class="mrr-btn" data-a="slide">↓</button><button class="mrr-btn" data-a="right">→</button></div></div>
<aside class="mrr-side"><section class="mrr-card"><h3>RUN CONTROL</h3><select id="difficulty" class="mrr-select"><option value="1">ROOKIE STREET</option><option value="2" selected>ELITE CITY</option><option value="3">BOSS HIGHWAY</option></select><div class="mrr-controls"><button id="start" class="mrr-btn primary">START RUN</button><button id="pause" class="mrr-btn">PAUSE</button><button id="local" class="mrr-btn">LOCAL CHALLENGE</button><button id="end" class="mrr-btn danger">END RUN</button></div><p id="log" class="mrr-log">Arrows, WASD, swipe or touch controls.</p></section><section class="mrr-card"><h3>ONLINE SCORE RACE</h3><input id="roomCode" class="mrr-input" maxlength="8" placeholder="ROOM CODE"><div class="mrr-controls"><button id="createRoom" class="mrr-btn primary">CREATE</button><button id="joinRoom" class="mrr-btn">JOIN</button></div><p id="roomState" class="mrr-log">Tap In required for realtime score races.</p></section><section class="mrr-card"><h3>LEADERBOARD</h3><div id="leaders" class="mrr-board"></div></section></aside></section>
</div></main>`;
const $=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const canvas=$<HTMLCanvasElement>('#game'); const ctx=canvas.getContext('2d')!;
let lane=1,objects:ObjectRow[]=[],running=false,paused=false,jump=0,slide=0,score=0,combo=1,lives=3,speed=8,spawn=0,last=0,startAt=0,rival=0,rush=0,distance=0,cashCount=0,invincible=0,magnet=0,localTarget=0;
const user=getAuthSnapshot().user;
let room:{id:string;code:string}|null=null;
let channel:ReturnType<typeof supabase.channel>|null=null;
let admitting=false,scoreWrites=0,lastConfirmedScore:number|null=null,needsFinalScore=false;
let swipe:{id:number;x:number;y:number}|null=null;
const inputLifecycle=new AbortController();
const {signal:inputSignal}=inputLifecycle;
const bestRecord=createGameBestRecord(SLUG,'rb-mrr-best');
const best=bestRecord.best;
function size(){const r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;const d=Math.min(devicePixelRatio||1,2,Math.sqrt(1100000/(r.width*r.height)));canvas.width=Math.max(1,Math.round(r.width*d));canvas.height=Math.max(1,Math.round(r.height*d));ctx.setTransform(canvas.width/r.width,0,0,canvas.height/r.height,0,0)}
function hud(){canvas.dataset.lane=String(lane);canvas.dataset.posture=jump>2?'jump':slide>0?'slide':'run';$('#score').textContent=Math.floor(score).toLocaleString();$('#best').textContent=best().toLocaleString();$('#combo').textContent=`x${combo}`;$('#rush').textContent=`${Math.floor(rush)}%`;$('#distance').textContent=`${Math.floor(distance)}m`;$('#lives').textContent='♥'.repeat(lives)+'♡'.repeat(3-lives);$('#speed').textContent=`${(speed/8).toFixed(1)}X`;$('#rival').textContent=Math.floor(rival).toLocaleString();$('#mission').textContent=cashCount<20?`COLLECT ${20-cashCount} CASH`:'MISSION COMPLETE'}
function reset(){lane=1;spawn=0;last=0;swipe=null;objects=[];jump=slide=score=rush=distance=cashCount=invincible=magnet=0;combo=1;lives=3;speed=7+Number($<HTMLSelectElement>('#difficulty').value)*1.5;startAt=Date.now();hud()}
const laneX=(l:number,y:number,w:number,h:number)=>w/2+(l-1)*(w*.17+w*.11*y/h);
function road(w:number,h:number,t:number){const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#071d0b');sky.addColorStop(.45,'#041007');sky.addColorStop(1,'#010201');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);ctx.fillStyle='rgba(247,201,72,.08)';for(let i=0;i<18;i++){const px=(i*137+t*.02)%w;ctx.fillRect(px,70+(i%4)*24,2,70)}ctx.fillStyle='#111612';ctx.beginPath();ctx.moveTo(w*.34,0);ctx.lineTo(w*.66,0);ctx.lineTo(w*.98,h);ctx.lineTo(w*.02,h);ctx.closePath();ctx.fill();ctx.strokeStyle='rgba(247,201,72,.58)';ctx.lineWidth=3;ctx.stroke();ctx.setLineDash([18,22]);ctx.lineDashOffset=-(t*.12)%40;ctx.strokeStyle='rgba(255,255,255,.24)';for(let i=1;i<3;i++){ctx.beginPath();ctx.moveTo(w*(.34+.16*i),0);ctx.lineTo(w*(.02+.96*i/3),h);ctx.stroke()}ctx.setLineDash([])}
function drawObject(o:ObjectRow,w:number,h:number){const s=o.size+o.y/h*44,px=laneX(o.lane,o.y,w,h);ctx.save();ctx.translate(px,o.y);ctx.rotate(o.spin);ctx.shadowBlur=18;ctx.shadowColor=o.kind==='cash'?'#f7c948':o.kind==='boost'||o.kind==='magnet'?'#31ff63':'#ff485d';ctx.fillStyle=o.kind==='cash'?'#f7c948':o.kind==='boost'?'#31ff63':o.kind==='magnet'?'#67e8f9':o.kind==='barrier'?'#f59e0b':'#d93645';metalPanel(ctx,-s/2,-s/2,s,s,String(ctx.fillStyle));ctx.shadowBlur=0;ctx.fillStyle='#031006';ctx.font=`900 ${s*.48}px system-ui`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(o.kind==='cash'?'$':o.kind==='boost'?'⚡':o.kind==='magnet'?'◎':o.kind==='barrier'?'▰':'◆',0,0);ctx.restore()}
function draw(t=performance.now()){const w=canvas.clientWidth,h=canvas.clientHeight;ctx.clearRect(0,0,w,h);road(w,h,t);objects.forEach(o=>drawObject(o,w,h));const py=h*.83-jump,px=laneX(lane,h*.83,w,h);ctx.save();ctx.translate(px,py);ctx.shadowColor=invincible>0?'#f7c948':'#31ff63';ctx.shadowBlur=28;ctx.fillStyle=invincible>0?'#f7c948':'#31ff63';metalPanel(ctx,-25,-(slide?15:68),50,slide?28:68,String(ctx.fillStyle));ctx.fillStyle='#031006';ctx.fillRect(-13,-(slide?9:54),26,18);ctx.restore();if(!running){ctx.fillStyle='rgba(0,0,0,.58)';ctx.fillRect(0,0,w,h);ctx.fillStyle='#fff';ctx.font='900 30px system-ui';ctx.textAlign='center';ctx.fillText('MONEY ROAD RUNNER',w/2,h*.44);ctx.fillStyle='#f7c948';ctx.font='800 14px system-ui';ctx.fillText(localTarget?`BEAT ${localTarget.toLocaleString()}`:'PRESS START RUN',w/2,h*.5)}}
function act(a:string){if(disposed||!running||paused)return;if(a==='left')lane=Math.max(0,lane-1);if(a==='right')lane=Math.min(2,lane+1);if(a==='jump'&&jump<2&&slide===0)jump=96;if(a==='slide'&&jump<2)slide=520;hud();}
function togglePause(){if(disposed||!running)return;paused=!paused;swipe=null;last=0;root.dataset.gameplayActive=String(!paused);$('#pause').textContent=paused?'RESUME':'PAUSE';}
function spawnObject(){const r=Math.random(),difficulty=Number($<HTMLSelectElement>('#difficulty').value);const kind:Kind=r<.46?'cash':r<.60?'boost':r<.69?'magnet':r<.83+(difficulty-1)*.03?'barrier':'car';objects.push({lane:Math.floor(Math.random()*3),y:-40,kind,size:22,spin:0})}
async function startRun(local=false){if(disposed||admitting||running||finishing||!bestRecord.ready())return;reset();localTarget=local?best():0;running=true;paused=false;root.dataset.gameplayActive='true';$('#pause').textContent='PAUSE';$('#log').textContent=local?`Beat ${localTarget.toLocaleString()} points.`:'Run live.';needsFinalScore=false;if(room)void publishScore(0);cloudGame.begin(bestRecord.cloudOwner(),{difficulty:Number($<HTMLSelectElement>('#difficulty').value),mode:room?'online':local?'local':'solo'});}
function hit(o:ObjectRow){if(o.kind==='cash'){score+=120*combo;combo=Math.min(20,combo+1);rush=Math.min(100,rush+9);cashCount++;return}if(o.kind==='boost'){score+=300*combo;speed=Math.min(23,speed+1.8);rush=Math.min(100,rush+18);combo=Math.min(20,combo+2);return}if(o.kind==='magnet'){magnet=6000;score+=180;return}const safe=o.kind==='car'?jump>40:o.kind==='barrier'?slide>0:false;if(safe){score+=90*combo;combo=Math.min(20,combo+1);return}if(invincible>0)return;lives--;combo=1;rush=Math.max(0,rush-30);speed=Math.max(7,speed-1.4);invincible=1300}
function loop(t:number){if(disposed)return;const dt=last?Math.max(0,Math.min(34,t-last)):0;last=t;if(running&&!paused){spawn+=dt;distance+=dt*speed*.006;invincible=Math.max(0,invincible-dt);magnet=Math.max(0,magnet-dt);if(rush>=100){invincible=Math.max(invincible,3500);speed=Math.min(24,speed+2);rush=0;$('#log').textContent='RICH RUSH ACTIVATED.'}if(spawn>Math.max(250,820-speed*23)){spawn=0;spawnObject()}jump=Math.max(0,jump-dt*.29);slide=Math.max(0,slide-dt);score+=dt*.02*speed*combo;objects.forEach(o=>{o.y+=speed*dt*.092;o.spin+=dt*.0018;if(magnet>0&&o.kind==='cash'&&o.y>canvas.clientHeight*.25)o.lane=lane});objects=objects.filter(o=>{if(o.y>canvas.clientHeight*.72&&o.y<canvas.clientHeight*.93&&o.lane===lane){hit(o);return false}return o.y<canvas.clientHeight+80});speed=Math.min(23,speed+dt*.00095);if(lives<=0)void finish('crash');hud()}draw(t);arcade.frame(loop)}
async function finish(result:string){if(disposed||!running||finishing)return;running=false;finishing=true;root.dataset.gameplayActive='false';paused=false;swipe=null;$('#pause').textContent='PAUSE';const final=Math.min(2147483647,Math.floor(score)),duration=Math.max(1,Math.floor((Date.now()-startAt)/1000)),meters=Math.floor(distance),metadata={combo,cash_count:cashCount,distance:meters,difficulty:Number($<HTMLSelectElement>('#difficulty').value)};if(room){needsFinalScore=true;void publishScore(final);}try{bestRecord.record(final);$('#log').textContent=`Run complete — ${final.toLocaleString()} points · ${meters}m.`;const status=await cloudGame.complete(final,room?'online':localTarget?'local':'solo',result,{best:Math.max(best(),final),...metadata},{durationSeconds:duration,metadata});if(disposed)return;$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await leaders();if(!disposed)hud();}finally{finishing=false}}
async function leaders(){const {data}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(data||[]).map((v:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(v.display_name||v.username||'Rich Runner')}</span><strong>${Number(v.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="mrr-log">No ranked runs yet.</p>'}
async function enterRace(action:'create'|'join'){
 if(disposed||admitting)return;
 const status=$('#roomState'),input=$<HTMLInputElement>('#roomCode');
 if(!user){status.textContent='Tap In required.';return;}
 if(running||finishing){status.textContent='End the current run to change rooms.';return;}
 const code=input.value.trim().toUpperCase();
 if(action==='join'&&!code){status.textContent='Enter a room code.';return;}
 admitting=true;
 try{
   const row=await enterGameRoom(SLUG,action,action==='create'?{room_type:'score_race'}:{room_code:code},inputSignal);
   if(disposed)return;
   const race={id:String(row.id),code:String(row.room_code)};
   room=race;input.value=race.code;needsFinalScore=false;lastConfirmedScore=null;
   status.textContent='ROOM '+race.code+' · SCORE RACE';
   watchRoom(race,row.game_state);
 }catch(error){
   if(!disposed)status.textContent=error instanceof Error?error.message:'Room unavailable. Check the code and try again.';
 }finally{admitting=false;}
}

function showRival(state:unknown){
 const scores=(state as {scores?:Record<string,unknown>}|null)?.scores;
 rival=0;
 if(scores&&typeof scores==='object'&&!Array.isArray(scores)){
   for(const [owner,value] of Object.entries(scores)){
     const n=Number(value);
     if(owner!==user?.id&&Number.isSafeInteger(n)&&n>=0&&n<=2147483647)rival=Math.max(rival,n);
   }
 }
 hud();
}

function watchRoom(race:{id:string;code:string},initial:unknown){
 if(channel)void releaseGameRealtimeChannel(channel);
 showRival(initial);
 let updates=0;
 const current=()=>!disposed&&room===race;
 const feed=supabase.channel('mrr:'+race.id).on('postgres_changes',{
   event:'UPDATE',schema:'public',table:'game_rooms',filter:'id=eq.'+race.id
 },message=>{
   if(!current()||message.new.id!==race.id)return;
   updates++;
   showRival(message.new.game_state);
 });
 channel=trackGameRealtimeChannel(feed);
 feed.subscribe(status=>{
   if(!current())return;
   $('#net').textContent=status==='SUBSCRIBED'?'REALTIME RACE':'RACE · '+status;
   if(status!=='SUBSCRIBED')return;
   // Cover the join-to-subscribe window and missed updates after reconnection.
   const revision=updates;
   void runGameRoomAction(SLUG,'snapshot',{room_id:race.id},inputSignal).then(result=>{
     if(current()&&updates===revision&&result)showRival(result.room.game_state);
   }).catch(()=>{if(current())$('#net').textContent='RACE · SNAPSHOT UNCONFIRMED';});
 });
}

async function publishScore(value:number){
 const race=room;
 if(disposed||!race)return;
 scoreWrites++;
 try{
   await runGameRoomAction(SLUG,'score',{room_id:race.id,score:value},inputSignal);
   if(disposed||room!==race)return;
   lastConfirmedScore=value;
   if(!running&&Math.min(2147483647,Math.floor(score))===value)needsFinalScore=false;
   $('#roomState').textContent='ROOM '+race.code+' · SCORE RACE';
 }catch{
   if(!disposed&&room===race)$('#roomState').textContent='Room score unconfirmed · retrying';
 }finally{scoreWrites--;}
}

// One in-flight heartbeat. Start and finish enqueue their exact scores in RPC order.
arcade.repeat(()=>{
 if(!room||admitting||scoreWrites||(!needsFinalScore&&(!running||paused)))return;
 const value=Math.min(2147483647,Math.floor(score));
 if(needsFinalScore||lastConfirmedScore!==value)void publishScore(value);
},1000);
$('#start').onclick=()=>void startRun(false);$('#pause').onclick=togglePause;$('#local').onclick=()=>void startRun(true);$('#end').onclick=()=>void finish('ended');$('#createRoom').onclick=()=>void enterRace('create');$('#joinRoom').onclick=()=>void enterRace('join');
// Native click provides one activation for pointer, touch and keyboard. Do not also act on pointerdown.
root.querySelectorAll<HTMLButtonElement>('[data-a]').forEach(b=>{b.onclick=()=>act(String(b.dataset.a));});
addEventListener('keydown',e=>{if(e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,button,[contenteditable="true"]')))return;const action:Record<string,string>={ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right',ArrowUp:'jump',w:'jump',W:'jump',' ':'jump',ArrowDown:'slide',s:'slide',S:'slide'};const value=action[e.key];if(value&&running&&!paused){e.preventDefault();act(value);}},{signal:inputSignal});
canvas.addEventListener('pointerdown',e=>{if(!running||paused||!e.isPrimary)return;swipe={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture?.(e.pointerId);},{signal:inputSignal});
canvas.addEventListener('pointerup',e=>{const start=swipe;if(!start||start.id!==e.pointerId)return;swipe=null;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'slide');},{signal:inputSignal});
canvas.addEventListener('pointercancel',()=>{swipe=null;},{signal:inputSignal});
addEventListener('resize',size,{signal:inputSignal});document.addEventListener('visibilitychange',()=>{last=0;swipe=null;},{signal:inputSignal});
root.dataset.gameplayActive='false';
const cleanup=()=>{if(disposed)return;disposed=true;running=false;inputLifecycle.abort();arcade.dispose();delete root.dataset.gameplayActive;room=null;if(channel)void releaseGameRealtimeChannel(channel);channel=null;};
(window as Window&{__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
addEventListener('pagehide',cleanup,{once:true});addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
size();hud();arcade.frame(loop);void(async()=>{const restored=await bestRecord.restore();if(disposed)return;hud();if(user&&!restored)$('#log').textContent='Cloud record unconfirmed • local runs only until reload.';await leaders();if(!disposed)draw()})();
