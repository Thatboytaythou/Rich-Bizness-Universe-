import {createArcadeScene,paintRunnerCity,runnerSprites} from './arcade-scene';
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
const canvas=$<HTMLCanvasElement>('#game'); const ctx=canvas.getContext('2d',{alpha:false})!;
const scene=createArcadeScene(canvas,ctx,paintRunnerCity,2),sprites=runnerSprites();
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let visualLane=1,lastHudPaint=-Infinity;
const hudNodes=new Map<string,HTMLElement>();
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
function size(){if(scene.resize())draw();}
function hud(t=performance.now(),force=false){
 const nextLane=String(lane),posture=jump>2?'jump':slide>0?'slide':'run';
 if(canvas.dataset.lane!==nextLane)canvas.dataset.lane=nextLane;
 if(canvas.dataset.posture!==posture)canvas.dataset.posture=posture;
 if(!force&&t-lastHudPaint<90)return;
 lastHudPaint=t;
 const values={score:Math.floor(score).toLocaleString(),best:best().toLocaleString(),combo:`x${combo}`,rush:`${Math.floor(rush)}%`,distance:`${Math.floor(distance)}m`,lives:'♥'.repeat(Math.max(0,lives))+'♡'.repeat(Math.min(3,3-lives)),speed:`${(speed/8).toFixed(1)}X`,rival:Math.floor(rival).toLocaleString(),mission:cashCount<20?`COLLECT ${20-cashCount} CASH`:'MISSION COMPLETE'};
 for(const [id,value] of Object.entries(values)){let node=hudNodes.get(id);if(!node){node=$('#'+id);hudNodes.set(id,node);}if(node.textContent!==value)node.textContent=value;}
}
function reset(){lane=visualLane=1;spawn=0;last=0;swipe=null;objects=[];jump=slide=score=rush=distance=cashCount=invincible=magnet=0;combo=1;lives=3;speed=7+Number($<HTMLSelectElement>('#difficulty').value)*1.5;startAt=Date.now();hud(performance.now(),true)}
const laneX=(l:number,y:number,w:number,h:number)=>w/2+(l-1)*(w*.17+w*.11*y/h);
function stripes(w:number,h:number,t:number){
 const phase=reducedMotion.matches?0:t*.00055%1;
 ctx.strokeStyle='#e5ffc79c';ctx.lineCap='round';
 for(const i of [1,2]){
  const line=(y:number)=>w*(.34+(.32*i/3))+(y/h)*(w*(.02+.96*i/3)-w*(.34+.32*i/3));
  for(let j=0;j<10;j++){const a=(j+phase)/10,b=Math.min(1,a+.045),y=h*(.28+.72*a*a),yy=h*(.28+.72*b*b);
   ctx.lineWidth=1.6+a*2.5;ctx.beginPath();ctx.moveTo(line(y),y);ctx.lineTo(line(yy),yy);ctx.stroke();
  }
 }
}
function draw(t=performance.now(),sampleFrame=false){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(sampleFrame?t:undefined);stripes(w,h,t);
 for(const o of objects){
  if(o.y<-60||o.y>h+60)continue;
  const size=(o.size+o.y/h*44)*1.35,px=laneX(o.lane,o.y,w,h);
  if(o.kind==='car'||o.kind==='barrier')ctx.drawImage(sprites[o.kind],px-size/2,o.y-size/2,size,size);
  else{ctx.save();ctx.translate(px,o.y);if(!reducedMotion.matches)ctx.rotate(o.spin*.38);ctx.drawImage(sprites[o.kind],-size/2,-size/2,size,size);ctx.restore();}
 }
 const py=h*.83-jump,px=laneX(visualLane,h*.83,w,h);
 ctx.fillStyle='#0008';ctx.beginPath();ctx.ellipse(px,h*.835,25,7,0,0,Math.PI*2);ctx.fill();
 const sprite=sprites[invincible>0?'rush':'runner'];
 ctx.drawImage(sprite,px-39,py-(slide?31:78),78,slide?38:88);
 if(!running){
  ctx.fillStyle='#03101888';ctx.fillRect(0,h*.33,w,h*.23);
  ctx.fillStyle='#fff4dd';ctx.font='900 30px system-ui';ctx.textAlign='center';ctx.fillText('MONEY ROAD RUNNER',w/2,h*.44,Math.max(1,w-16));
  ctx.fillStyle='#f7c948';ctx.font='800 14px system-ui';ctx.fillText(localTarget?`BEAT ${localTarget.toLocaleString()}`:'PRESS START RUN',w/2,h*.5);
 }
}
function act(a:string){if(disposed||!running||paused)return;if(a==='left')lane=Math.max(0,lane-1);if(a==='right')lane=Math.min(2,lane+1);if(a==='jump'&&jump<2&&slide===0)jump=96;if(a==='slide'&&jump<2)slide=520;if(reducedMotion.matches)visualLane=lane;hud(performance.now(),true);}
function togglePause(){if(disposed||!running)return;paused=!paused;swipe=null;last=0;root.dataset.gameplayActive=String(!paused);$('#pause').textContent=paused?'RESUME':'PAUSE';if(paused){arcade.clearFrame();hud(performance.now(),true);draw(0);}else arcade.frame(loop);}
function spawnObject(){const r=Math.random(),difficulty=Number($<HTMLSelectElement>('#difficulty').value);const kind:Kind=r<.46?'cash':r<.60?'boost':r<.69?'magnet':r<.83+(difficulty-1)*.03?'barrier':'car';objects.push({lane:Math.floor(Math.random()*3),y:-40,kind,size:22,spin:0})}
async function startRun(local=false){if(disposed||admitting||running||finishing||!bestRecord.ready())return;reset();localTarget=local?best():0;running=true;paused=false;root.dataset.gameplayActive='true';$('#pause').textContent='PAUSE';$('#log').textContent=local?`Beat ${localTarget.toLocaleString()} points.`:'Run live.';needsFinalScore=false;if(room)void publishScore(0);cloudGame.begin(bestRecord.cloudOwner(),{difficulty:Number($<HTMLSelectElement>('#difficulty').value),mode:room?'online':local?'local':'solo'});arcade.frame(loop);}
function hit(o:ObjectRow){if(o.kind==='cash'){score+=120*combo;combo=Math.min(20,combo+1);rush=Math.min(100,rush+9);cashCount++;return}if(o.kind==='boost'){score+=300*combo;speed=Math.min(23,speed+1.8);rush=Math.min(100,rush+18);combo=Math.min(20,combo+2);return}if(o.kind==='magnet'){magnet=6000;score+=180;return}const safe=o.kind==='car'?jump>40:o.kind==='barrier'?slide>0:false;if(safe){score+=90*combo;combo=Math.min(20,combo+1);return}if(invincible>0)return;lives--;combo=1;rush=Math.max(0,rush-30);speed=Math.max(7,speed-1.4);invincible=1300}
function loop(t:number){if(disposed)return;const dt=last?Math.max(0,Math.min(34,t-last)):0;last=t;if(running&&!paused){const h=scene.box.height;visualLane=reducedMotion.matches?lane:visualLane+(lane-visualLane)*Math.min(1,dt/56);spawn+=dt;distance+=dt*speed*.006;invincible=Math.max(0,invincible-dt);magnet=Math.max(0,magnet-dt);if(rush>=100){invincible=Math.max(invincible,3500);speed=Math.min(24,speed+2);rush=0;$('#log').textContent='RICH RUSH ACTIVATED.'}if(spawn>Math.max(250,820-speed*23)){spawn=0;spawnObject()}jump=Math.max(0,jump-dt*.29);slide=Math.max(0,slide-dt);score+=dt*.02*speed*combo;objects.forEach(o=>{o.y+=speed*dt*.092;o.spin+=dt*.0018;if(magnet>0&&o.kind==='cash'&&o.y>h*.25)o.lane=lane});objects=objects.filter(o=>{if(o.y>h*.72&&o.y<h*.93&&o.lane===lane){hit(o);return false}return o.y<h+80});speed=Math.min(23,speed+dt*.00095);if(lives<=0)void finish('crash');hud(t)}draw(t,running&&!paused);if(running&&!paused)arcade.frame(loop)}
async function finish(result:string){if(disposed||!running||finishing)return;running=false;finishing=true;root.dataset.gameplayActive='false';paused=false;swipe=null;arcade.clearFrame();draw(0);$('#pause').textContent='PAUSE';const final=Math.min(2147483647,Math.floor(score)),duration=Math.max(1,Math.floor((Date.now()-startAt)/1000)),meters=Math.floor(distance),metadata={combo,cash_count:cashCount,distance:meters,difficulty:Number($<HTMLSelectElement>('#difficulty').value)};if(room){needsFinalScore=true;void publishScore(final);}try{bestRecord.record(final);hud(performance.now(),true);$('#log').textContent=`Run complete — ${final.toLocaleString()} points · ${meters}m.`;const status=await cloudGame.complete(final,room?'online':localTarget?'local':'solo',result,{best:Math.max(best(),final),...metadata},{durationSeconds:duration,metadata});if(disposed)return;$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await leaders();if(!disposed)hud(performance.now(),true);}finally{finishing=false}}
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
 hud(performance.now(),true);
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
size();hud(performance.now(),true);void(async()=>{const restored=await bestRecord.restore();if(disposed)return;hud(performance.now(),true);if(user&&!restored)$('#log').textContent='Cloud record unconfirmed • local runs only until reload.';await leaders();if(!disposed)draw()})();
