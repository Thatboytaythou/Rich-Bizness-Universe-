import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
import {supabase} from '../../core/supabase/client';
import {enterGameRoom,exitGameRoom} from './room-gateway';
import {trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {CrownRide,ROUTES,type RideMode,type RideRoute} from './treehouse-ride-engine';
import {drawCrown} from './treehouse-ride-art';
import './treehouse-ride.css';

const GAME_ID='3845efe3-ed0a-44bc-a8db-9bca182bdd8f', SAVE='rb-treehouse-ride-v1';
const arcade=createArcadeLifecycle(),cloudGame=createArcadePersistence('treehouse-ride');
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="thr-shell"><header class="thr-top"><a href="/gaming.html">← HQ</a><div><small>RICH BIZNESS / SKY SERIES</small><h1>TREEHOUSE RIDE</h1></div><span id="net">OFFLINE</span></header>
<div class="thr-grid"><section class="thr-stage"><div class="thr-hud"><div><b id="name">SKY BOSS</b><div class="thr-bar"><i id="armor"></i></div><small id="armorText">100 ARMOR</small></div><div class="thr-center"><small id="questHud">CHAPTER 1</small><b id="zone">GOLD CANOPY</b></div><div><b>BOOST</b><div class="thr-bar"><i id="boost"></i></div><small id="boostText">100 BOOST</small></div></div>
<div class="thr-world"><canvas id="world" width="720" height="860" aria-label="Treehouse Ride sky-road game"></canvas><div id="fork" hidden class="thr-fork"><small>CHOOSE YOUR ROUTE</small><div><button data-route="canopy">← GOLD CANOPY<br><small>Safer • 2 shards</small></button><button data-route="storm">STORM BRIDGE →<br><small>Faster • 3 shards</small></button></div></div><div class="thr-overlay" id="overlay"><div class="thr-panel"><small>CHAPTER <span id="chapter">1</span> / SKY CAMPAIGN</small><h2>CROWN<br>CHASER</h2><p>Race the sky highway. Choose your route, fight raiders and defeat the Crown Guardian.</p><label>MODE<select id="mode"><option value="campaign">Story campaign</option><option value="survival">Endless sky</option><option value="local">90-second score hunt</option><option value="online">Friend convoy · unranked score relay</option></select></label><label>DIFFICULTY<select id="difficulty"><option value="1">Rookie road</option><option value="2" selected>Elite road</option><option value="3">Crown road</option></select></label><button class="thr-primary" id="start">LAUNCH RIDE</button><button id="resume" hidden>RESUME RIDE</button><button id="abort" hidden>END RUN</button></div></div></div>
<div class="thr-strip"><span id="objective">Reach the Crown Gate</span><button id="pause" disabled aria-label="Pause ride">PAUSE</button></div>
<div class="thr-controls"><div class="thr-steering"><div id="joystick" role="group" aria-label="Analog steering and throttle"><div id="knob"></div><span>STEER / SPEED</span></div><div class="thr-arrows"><button data-act="left" aria-label="Steer left">LEFT</button><button data-act="right" aria-label="Steer right">RIGHT</button></div></div><div class="thr-actions"><button data-act="up">▲ GAS</button><button data-act="down">▼ BRAKE</button><button data-act="fire" class="thr-fire">BLAST</button><button data-act="dash">NITRO</button><button data-act="ultimate" class="thr-crown">CROWN</button></div></div><p id="log" class="thr-log" role="status">Launch your ride. Use the joystick or keyboard.</p></section>
<aside class="thr-side"><section class="thr-card"><h3>FLIGHT RECORD</h3><div class="thr-record"><div><small>BEST SCORE</small><b id="best">0</b></div><div><small>ELIMINATIONS</small><b id="kills">0</b></div><div><small>RUN SHARDS</small><b id="runShards">0</b></div><div><small>TIME</small><b id="timer">0:00</b></div></div><div hidden><span id="xp"></span><span id="level"></span></div><div id="quests"></div></section><section class="thr-card"><h3>GARAGE</h3><div id="inventory"></div></section><section class="thr-card"><h3>CONVOY SCORE RELAY</h3><p>Compare live scores with up to five friends. Everyone rides their own route. Unranked; no convoy career rewards.</p><input id="roomCode" maxlength="8" placeholder="ROOM CODE"><div class="thr-row"><button id="createRoom">CREATE</button><button id="joinRoom">JOIN</button><button id="leaveRoom" disabled>LEAVE</button></div><p id="roomState" role="status">Tap In and wait for a verified rider to begin.</p></section><section class="thr-card"><h3>SKY LEADERBOARD</h3><div id="leaders">Sign in to see cloud scores.</div></section></aside></div><footer>ORIGINAL SKY RPG / CROWN CHASER</footer></main>`;
const $=<T extends HTMLElement=HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#world'),ctx=canvas.getContext('2d')!;
const upgrades=new Set<string>();let saved=readArcadeSave(SAVE);
const number=(value:unknown,fallback=0)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.floor(value):fallback;
let score=number(saved.score),best=number(saved.best),xp=number(saved.xp),level=Math.max(1,number(saved.level,1)),chapter=Math.max(1,number(saved.chapter,1)),cash=number(saved.cash),shards=number(saved.shards);
if(Array.isArray(saved.upgrades))for(const id of saved.upgrades)if(typeof id==='string')upgrades.add(id);
let run=new CrownRide(chapter,2,'campaign',upgrades),running=false,paused=false,settling=false,last=0,carry=0,lastHud=0,revision=0;
let user:any=null,room:any=null,channel:any=null,connected=false,connectionRevision=0,roomBusy=false;
const GAME_SLUG='treehouse-ride',CONVOY_CONTRACT='treehouse-score-relay-v1',CONVOY_CAPACITY=6,CONVOY_TTL=6500;
type ConvoyPresence={room:string;contract:string;session:string;sequence:number;score:number};
type ConvoyPeer={session:string;sequence:number;score:number;seenAt:number};
let checking=false,membersAt=0,seq=0,session='',members=new Set<string>(),peers=new Map<string,ConvoyPeer>();
function livePeers(){const now=Date.now();return [...peers.entries()].filter(([id,p])=>members.has(id)&&now-p.seenAt<CONVOY_TTL);}
function convoyReady(){return Boolean(user&&room&&channel&&connected&&members.has(user.id)&&Date.now()-membersAt<CONVOY_TTL&&livePeers().length);}
function roomControls(){$<HTMLButtonElement>('#createRoom').disabled=roomBusy||Boolean(room)||running||paused||settling;$<HTMLButtonElement>('#joinRoom').disabled=roomBusy||Boolean(room)||running||paused||settling;$<HTMLButtonElement>('#leaveRoom').disabled=roomBusy||!room;}
function convoyStatus(){const ready=convoyReady(),other=livePeers();app.dataset.rideConvoyReady=String(ready);if(room)set('roomState',ready?`ROOM ${room.room_code} • ${other.length} VERIFIED FRIEND${other.length===1?'':'S'} · BEST LIVE SCORE ${Math.max(...other.map(([,p])=>p.score))} • UNRANKED`:`ROOM ${room.room_code} • WAITING FOR VERIFIED RIDER`);if((running||paused)&&run.mode==='online'&&!ready)void finish(true,'CONVOY CONNECTION LOST • RIDE ABANDONED • NO REWARDS');}
const keys=new Set<string>(),held=new Map<number,string>();let stickId:number|null=null,steer=0,throttle=0;
const set=(id:string,value:string)=>{const e=$('#'+id);if(e.textContent!==value)e.textContent=value;};
const log=(value:string)=>set('log',value);
function save(){saved={...saved,score,best,xp,level,chapter,cash,shards,upgrades:[...upgrades]};return writeArcadeSave(SAVE,saved);}
function clearInput(){keys.clear();held.clear();stickId=null;steer=throttle=0;$('#knob').style.transform='translate(-50%,-50%)';}
function pressed(key:string){return keys.has(key)||[...held.values()].includes(key);}
function input(){return {steer:Math.max(-1,Math.min(1,steer+(pressed('right')?1:0)-(pressed('left')?1:0))),throttle:Math.max(-1,Math.min(1,throttle+(pressed('up')?1:0)-(pressed('down')?1:0))),fire:pressed('fire')};}
function renderGarage(){
 const items=[['armor','CROWN ARMOR','+45 hull',6],['turbo','QUANTUM TURBO','Higher cruising speed',6],['magnet','RICH MAGNET','Wider pickup radius',5],['ultimate','OMEGA CROWN','4s shield + rapid fire',8]] as const;
 $('#inventory').innerHTML=items.map(([k,n,description,c])=>`<div class="thr-item"><div><b>${n}</b><small>${description} • ${upgrades.has(k)?'EQUIPPED':c+' shards'}</small></div><button data-up="${k}" data-cost="${c}" ${upgrades.has(k)||running||paused?'disabled':''}>${upgrades.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="thr-log">Banked coins <b>${cash}</b> • Shards <b>${shards}</b></p>`;
 document.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(b=>b.onclick=()=>{if(running||paused||upgrades.has(b.dataset.up!))return;const cost=Number(b.dataset.cost);if(shards<cost){log('Collect more shards to unlock this upgrade.');return;}shards-=cost;upgrades.add(b.dataset.up!);save();renderGarage();syncHud();log('GARAGE UPGRADE EQUIPPED • next ride');});
}
function syncHud(){
 $('#armor').style.width=`${run.armor/run.maxArmor*100}%`;$('#boost').style.width=`${run.boost}%`;
 set('armorText',Math.ceil(run.armor)+' ARMOR');set('boostText',Math.ceil(run.boost)+' BOOST');
 set('chapter',String(chapter));set('questHud','CHAPTER '+chapter);set('zone',ROUTES[run.route].name);
 set('best',best.toLocaleString());set('xp',String(xp));set('level',String(level));set('kills',String(run.kills));set('runShards',String(run.shards));
 set('timer',Math.floor(run.elapsed/60)+':'+String(Math.floor(run.elapsed%60)).padStart(2,'0'));
 set('objective',run.bossDefeated?'Reach Crown Gate':run.bossSpawned?'Defeat the Crown Guardian':run.fork?'Choose your route!':'Race • collect • destroy');
 const details=`<div class="thr-quest"><span>Gate distance</span><b>${Math.min(run.target,Math.floor(run.distance))}/${run.target}</b></div><div class="thr-quest"><span>Sky raiders defeated</span><b>${run.kills}</b></div><div class="thr-quest"><span>Crown Guardian</span><b>${run.bossDefeated?'DEFEATED':run.bossSpawned?'ACTIVE':'AHEAD'}</b></div>`;
 if($('#quests').innerHTML!==details)$('#quests').innerHTML=details;
 $('#fork').hidden=!running||!run.fork;
 app.dataset.rideSpeed=String(Math.round(run.speed*100)/100);app.dataset.rideX=String(Math.round(run.x*1000)/1000);app.dataset.rideDistance=String(Math.floor(run.distance));app.dataset.rideKills=String(run.kills);app.dataset.rideRoute=run.route;
 const disable=(q:string,v:boolean)=>{const b=$<HTMLButtonElement>(q);if(b.disabled!==v)b.disabled=v;};
 disable('[data-act="dash"]',!running||run.boost<22||run.dashTime>0);disable('[data-act="ultimate"]',!running||!upgrades.has('ultimate')||run.boost<65||run.crownTime>0);disable('#pause',!running);
}
function overlay(show:boolean,canResume=false){$('#overlay').hidden=!show;$('#start').hidden=canResume;$('#resume').hidden=!canResume;$('#abort').hidden=!canResume;$<HTMLSelectElement>('#mode').disabled=canResume;$<HTMLSelectElement>('#difficulty').disabled=canResume;}
function active(value:boolean){app.dataset.gameplayActive=String(value);}
function start(){
 if(arcade.disposed||running||paused||settling)return;const mode=$<HTMLSelectElement>('#mode').value as RideMode;if(mode==='online'&&!convoyReady()){const msg='Create or join a convoy room and wait for a verified rider.';log(msg);set('roomState',msg);return;}
 revision++;clearInput();run=new CrownRide(chapter,Number($<HTMLSelectElement>('#difficulty').value),mode,new Set(upgrades),Math.floor(Math.random()*0xffffffff));
 running=true;paused=false;active(true);carry=0;last=performance.now();lastHud=0;overlay(false);renderGarage();syncHud();log(mode==='online'?'UNRANKED CONVOY • Compare live scores; no career rewards.':'GO • steer, accelerate, brake and blast');if(mode!=='online')cloudGame.begin(user?.id);roomControls();arcade.frame(loop);
}
function pause(){if(!running)return;running=false;paused=true;active(false);clearInput();arcade.clearFrame();overlay(true,true);syncHud();log('RIDE PAUSED');}
function resume(){if(!paused||settling)return;if(run.mode==='online'&&!convoyReady()){void finish(true,'CONVOY CONNECTION LOST • RIDE ABANDONED • NO REWARDS');return;}paused=false;running=true;active(true);last=performance.now();carry=0;overlay(false);syncHud();log('RIDE RESUMED');arcade.frame(loop);}
async function finish(aborted=false,reason=''){
 if((!running&&!paused)||settling)return;const own=revision;running=false;paused=false;settling=true;active(false);clearInput();arcade.clearFrame();
 const won=!aborted&&run.status==='won';const final=Math.max(0,Math.floor(run.score+run.distance+(won?1200:0)));
 if(run.mode==='online'){const other=livePeers();overlay(true);syncHud();renderGarage();settling=false;roomControls();log(reason||(aborted?'CONVOY RIDE ABANDONED • NO REWARDS':`UNRANKED CONVOY COMPLETE • Your ride ${final.toLocaleString()} PTS · ${other.length?'Highest live friend score '+Math.max(...other.map(([,p])=>p.score)).toLocaleString():'No live friend score'} · No verified winner or career rewards.`));return;}
 if(!aborted){score=final;best=Math.max(best,final);const earned=Math.max(25,Math.floor(final/55));xp+=earned;level=1+Math.floor(xp/1200);cash+=run.coins;shards+=run.shards;if(won&&run.mode==='campaign')chapter++;save();}
 overlay(true);syncHud();renderGarage();$<HTMLButtonElement>('#start').disabled=true;
 log(aborted?'RUN ABORTED • no rewards':(won?'CROWN GATE CLEARED':'RIDE ENDED')+' • '+final.toLocaleString()+' PTS • '+run.shards+' shards banked');
 const cloud=await cloudGame.complete(aborted?0:final,run.mode,aborted?'abandoned':won?'won':'completed',aborted?{}:readArcadeSave(SAVE),{durationSeconds:Math.max(1,Math.floor(run.elapsed))});
 if(arcade.disposed||own!==revision)return;settling=false;$<HTMLButtonElement>('#start').disabled=false;roomControls();
 if(!aborted){log($('#log').textContent+(cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY'));if(cloud==='synced')void loadLeaders();}
}
function loop(t:number){if(!running)return;if(run.mode==='online'&&!convoyReady()){void finish(true,'CONVOY CONNECTION LOST • RIDE ABANDONED • NO REWARDS');return;}const elapsed=Math.max(0,Math.min(.25,(t-last)/1000||0));last=t;carry=Math.min(carry+elapsed,.25);
 while(carry>=1/60&&running){run.step(1/60,input());carry-=1/60;if(run.status!=='riding'){drawCrown(ctx,run);void finish();return;}}
 drawCrown(ctx,run);if(t-lastHud>=120){lastHud=t;syncHud();if(run.event!==lastEvent){lastEvent=run.event;log(lastEvent);}}arcade.frame(loop);
}
let lastEvent='';
function action(name:string){if(!running)return;if(name==='fire')run.fire();else if(name==='dash'){if(!run.dash())log('Nitro requires 22 boost.');}else if(name==='ultimate'){if(!run.crown())log('Unlock Omega Crown in the garage and charge 65 boost.');}syncHud();}
const keyMap:Record<string,string>={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',' ':'fire',q:'dash',e:'ultimate'};
window.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement&&e.key===' ')return;const k=keyMap[e.key.toLowerCase()];if(k&&running){e.preventDefault();if(!e.repeat)action(k);keys.add(k);}if(e.key==='Escape'){if(running)pause();else if(paused)resume();}});
window.addEventListener('keyup',e=>{const k=keyMap[e.key.toLowerCase()];if(k)keys.delete(k);});
document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(b=>{const a=b.dataset.act!;b.addEventListener('pointerdown',e=>{if(!running||b.disabled)return;e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,a);action(a);});const release=(e:PointerEvent)=>held.delete(e.pointerId);b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);b.addEventListener('click',e=>{if(e.detail===0)action(a);});});
const stick=$('#joystick');function position(e:PointerEvent){const r=stick.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.38),y=(e.clientY-r.top-r.height/2)/(r.height*.38);const length=Math.max(1,Math.hypot(x,y));steer=x/length;throttle=-y/length;$('#knob').style.transform=`translate(calc(-50% + ${steer*r.width*.30}px),calc(-50% + ${-throttle*r.height*.30}px))`;}
stick.addEventListener('pointerdown',e=>{if(!running||stickId!==null)return;e.preventDefault();stickId=e.pointerId;stick.setPointerCapture(e.pointerId);position(e);});
stick.addEventListener('pointermove',e=>{if(stickId===e.pointerId)position(e);});for(const name of ['pointerup','pointercancel','lostpointercapture'] as const)stick.addEventListener(name,e=>{if(stickId===e.pointerId){stickId=null;steer=throttle=0;$('#knob').style.transform='translate(-50%,-50%)';}});
document.querySelectorAll<HTMLButtonElement>('[data-route]').forEach(b=>b.onclick=()=>{if(running&&run.choose(b.dataset.route as RideRoute)){syncHud();log(run.event);}});
$('#start').onclick=start;$('#pause').onclick=pause;$('#resume').onclick=resume;$('#abort').onclick=()=>void finish(true);
window.addEventListener('blur',clearInput);document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause();});
async function auth(){try{const {data:{user:u}}=await supabase.auth.getUser();if(arcade.disposed||!u)return;user=u;const{data}=await supabase.from('profiles').select('username,display_name').eq('id',u.id).maybeSingle();if(arcade.disposed)return;set('name',String(data?.display_name||data?.username||'SKY BOSS').toUpperCase());set('net','SIGNED IN');void loadLeaders();}catch{}}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(6);if(arcade.disposed)return;$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<div class="thr-quest"><span>${i+1}. ${escapeGameText(x.display_name||x.username||'PLAYER')}</span><b>${Number(x.score).toLocaleString()}</b></div>`).join('')||'No scores yet.';}
async function roomAction(op:'create'|'join'){
 if(!user){log('TAP IN REQUIRED');return;}if(roomBusy||room||running||paused||settling||arcade.disposed)return;
 const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(op==='join'&&!/^[A-Z0-9]{4,8}$/.test(code)){log('Enter a valid room code.');return;}roomBusy=true;roomControls();const rev=++connectionRevision;
 try{const raw=await enterGameRoom(GAME_SLUG,op,op==='create'?{max_players:CONVOY_CAPACITY,room_type:'private',metadata:{contract:CONVOY_CONTRACT}}:{room_code:code,metadata:{contract:CONVOY_CONTRACT}});
  if(arcade.disposed||rev!==connectionRevision)return;
  if(typeof raw.id!=='string'||typeof raw.room_code!=='string'||typeof raw.host_user_id!=='string'||raw.game_key!==GAME_SLUG||raw.max_players!==CONVOY_CAPACITY||raw.room_type!=='private'||raw.metadata?.contract!==CONVOY_CONTRACT||!['waiting','open','active'].includes(raw.status)){if(typeof raw.id==='string')await exitGameRoom(GAME_SLUG,raw.id);throw Error('Room unavailable');}
  room=raw;$<HTMLInputElement>('#roomCode').value=room.room_code;$<HTMLSelectElement>('#mode').value='online';session=crypto.randomUUID();seq=membersAt=0;members.clear();peers.clear();connected=false;
  const own=trackGameRealtimeChannel(supabase.channel('thr-convoy:'+room.id,{config:{presence:{key:user.id}}}));channel=own;
  own.on('presence',{event:'sync'},()=>{if(arcade.disposed||rev!==connectionRevision||!connected)return;readConvoy(own.presenceState());convoyStatus();}).subscribe(status=>{
   if(arcade.disposed||rev!==connectionRevision)return;
   if(status==='SUBSCRIBED'){connected=true;void refreshConvoy();arcade.repeat(()=>void refreshConvoy(),1500);}
   else{connected=false;membersAt=0;members.clear();peers.clear();arcade.clearRepeat();convoyStatus();}
  });convoyStatus();
 }catch{set('roomState','CONVOY ROOM UNAVAILABLE • CREATE OR JOIN AGAIN');}
 finally{if(!arcade.disposed&&rev===connectionRevision){roomBusy=false;roomControls();}}
}
function readConvoy(state:Record<string,unknown[]>){
 for(const id of peers.keys())if(!members.has(id))peers.delete(id);
 for(const id of members){if(id===user?.id)continue;
  const entries=(state[id]??[]).filter((v):v is ConvoyPresence=>{const p=v as Partial<ConvoyPresence>;return Boolean(p&&p.room===room?.id&&p.contract===CONVOY_CONTRACT&&typeof p.session==='string'&&p.session.length===36&&Number.isSafeInteger(p.sequence)&&p.sequence!>0&&Number.isSafeInteger(p.score)&&p.score!>=0&&p.score!<=2147483647);});
  const p=entries.sort((a,b)=>b.sequence-a.sequence)[0];if(!p){peers.delete(id);continue;}
  const lastPeer=peers.get(id);if(!lastPeer||lastPeer.session!==p.session||p.sequence>lastPeer.sequence)peers.set(id,{session:p.session,sequence:p.sequence,score:p.score,seenAt:Date.now()});
 }
}
async function refreshConvoy(){
 if(checking||!room||!user||!channel||!connected||arcade.disposed)return;checking=true;
 const own=channel,r=room,rev=connectionRevision,owner=user.id;
 try{const {data,error}=await supabase.from('game_room_members').select('user_id,role,status').eq('room_id',r.id).in('status',['active','ready']).in('role',['host','player']);
  if(arcade.disposed||rev!==connectionRevision||!connected||own!==channel)return;
  if(error||!data)throw Error('Membership unavailable');members=new Set(data.map(m=>m.user_id).filter((id):id is string=>typeof id==='string'));membersAt=Date.now();
  if(!members.has(owner)||members.size>CONVOY_CAPACITY)throw Error('Membership mismatch');
  readConvoy(own.presenceState());const liveScore=run.mode==='online'?Math.min(2147483647,Math.max(0,Math.floor(run.score+run.distance+(run.status==='won'?1200:0)))):0;
  const ack=await own.track({room:r.id,contract:CONVOY_CONTRACT,session,sequence:++seq,score:liveScore});
  if(arcade.disposed||rev!==connectionRevision||own!==channel)return;if(ack!=='ok')throw Error('Presence unavailable');
 }catch{if(rev===connectionRevision){members.clear();membersAt=0;peers.clear();}}
 finally{if(!arcade.disposed&&rev===connectionRevision){checking=false;convoyStatus();}}
}
async function leaveConvoy(){
 if(!room||roomBusy)return;roomBusy=true;roomControls();if((running||paused)&&run.mode==='online')void finish(true,'CONVOY ABANDONED • NO REWARDS');const r=room,own=channel;connectionRevision++;arcade.clearRepeat();connected=false;checking=false;members.clear();peers.clear();membersAt=0;channel=null;app.dataset.rideConvoyReady='false';try{if(own)await releaseGameRealtimeChannel(own);}catch{}
 try{await exitGameRoom(GAME_SLUG,r.id);room=null;set('roomState','ROOM LEFT • NO CONVOY REWARDS');}catch{set('roomState','COULD NOT CONFIRM LEAVE • RETRY LEAVE');}
 finally{roomBusy=false;roomControls();}
}
$('#createRoom').onclick=()=>void roomAction('create');$('#joinRoom').onclick=()=>void roomAction('join');$('#leaveRoom').onclick=()=>void leaveConvoy();roomControls();
renderGarage();syncHud();drawCrown(ctx,run);void auth();
window.addEventListener('pagehide',()=>{running=false;paused=false;connectionRevision++;arcade.dispose();clearInput();const previous=channel;channel=null;if(previous)void releaseGameRealtimeChannel(previous);},{once:true});window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
