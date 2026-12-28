import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
import {supabase} from '../../core/supabase/client';
import {CrownRide,ROUTES,type RideMode,type RideRoute} from './treehouse-ride-engine';
import {drawCrown} from './treehouse-ride-art';
import './treehouse-ride.css';

const GAME_ID='3845efe3-ed0a-44bc-a8db-9bca182bdd8f', SAVE='rb-treehouse-ride-v1';
const arcade=createArcadeLifecycle(),cloudGame=createArcadePersistence('treehouse-ride');
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="thr-shell"><header class="thr-top"><a href="/gaming.html">← HQ</a><div><small>RICH BIZNESS / SKY SERIES</small><h1>TREEHOUSE RIDE</h1></div><span id="net">OFFLINE</span></header>
<div class="thr-grid"><section class="thr-stage"><div class="thr-hud"><div><b id="name">SKY BOSS</b><div class="thr-bar"><i id="armor"></i></div><small id="armorText">100 ARMOR</small></div><div class="thr-center"><small id="questHud">CHAPTER 1</small><b id="zone">GOLD CANOPY</b></div><div><b>BOOST</b><div class="thr-bar"><i id="boost"></i></div><small id="boostText">100 BOOST</small></div></div>
<div class="thr-world"><canvas id="world" width="720" height="860" aria-label="Treehouse Ride sky-road game"></canvas><div id="fork" hidden class="thr-fork"><small>CHOOSE YOUR ROUTE</small><div><button data-route="canopy">← GOLD CANOPY<br><small>Safer • 2 shards</small></button><button data-route="storm">STORM BRIDGE →<br><small>Faster • 3 shards</small></button></div></div><div class="thr-overlay" id="overlay"><div class="thr-panel"><small>CHAPTER <span id="chapter">1</span> / SKY CAMPAIGN</small><h2>CROWN<br>CHASER</h2><p>Race the sky highway. Choose your route, fight raiders and defeat the Crown Guardian.</p><label>MODE<select id="mode"><option value="campaign">Story campaign</option><option value="survival">Endless sky</option><option value="local">90-second score hunt</option><option value="online">Convoy score relay</option></select></label><label>DIFFICULTY<select id="difficulty"><option value="1">Rookie road</option><option value="2" selected>Elite road</option><option value="3">Crown road</option></select></label><button class="thr-primary" id="start">LAUNCH RIDE</button><button id="resume" hidden>RESUME RIDE</button><button id="abort" hidden>END RUN</button></div></div></div>
<div class="thr-strip"><span id="objective">Reach the Crown Gate</span><button id="pause" disabled aria-label="Pause ride">PAUSE</button></div>
<div class="thr-controls"><div class="thr-steering"><div id="joystick" role="group" aria-label="Analog steering and throttle"><div id="knob"></div><span>STEER / SPEED</span></div><div class="thr-arrows"><button data-act="left" aria-label="Steer left">LEFT</button><button data-act="right" aria-label="Steer right">RIGHT</button></div></div><div class="thr-actions"><button data-act="up">▲ GAS</button><button data-act="down">▼ BRAKE</button><button data-act="fire" class="thr-fire">BLAST</button><button data-act="dash">NITRO</button><button data-act="ultimate" class="thr-crown">CROWN</button></div></div><p id="log" class="thr-log" role="status">Launch your ride. Use the joystick or keyboard.</p></section>
<aside class="thr-side"><section class="thr-card"><h3>FLIGHT RECORD</h3><div class="thr-record"><div><small>BEST SCORE</small><b id="best">0</b></div><div><small>ELIMINATIONS</small><b id="kills">0</b></div><div><small>RUN SHARDS</small><b id="runShards">0</b></div><div><small>TIME</small><b id="timer">0:00</b></div></div><div hidden><span id="xp"></span><span id="level"></span></div><div id="quests"></div></section><section class="thr-card"><h3>GARAGE</h3><div id="inventory"></div></section><section class="thr-card"><h3>CONVOY SCORE RELAY</h3><p>Join friends to compare scores live. Each rider controls their own route.</p><input id="roomCode" maxlength="8" placeholder="ROOM CODE"><div class="thr-row"><button id="createRoom">CREATE</button><button id="joinRoom">JOIN</button></div><p id="roomState">Tap In required for realtime convoy scores.</p></section><section class="thr-card"><h3>SKY LEADERBOARD</h3><div id="leaders">Sign in to see cloud scores.</div></section></aside></div><footer>ORIGINAL SKY RPG / CROWN CHASER</footer></main>`;
const $=<T extends HTMLElement=HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#world'),ctx=canvas.getContext('2d')!;
const upgrades=new Set<string>();let saved=readArcadeSave(SAVE);
const number=(value:unknown,fallback=0)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.floor(value):fallback;
let score=number(saved.score),best=number(saved.best),xp=number(saved.xp),level=Math.max(1,number(saved.level,1)),chapter=Math.max(1,number(saved.chapter,1)),cash=number(saved.cash),shards=number(saved.shards);
if(Array.isArray(saved.upgrades))for(const id of saved.upgrades)if(typeof id==='string')upgrades.add(id);
let run=new CrownRide(chapter,2,'campaign',upgrades),running=false,paused=false,settling=false,last=0,carry=0,lastHud=0,revision=0;
let user:any=null,profile:any=null,room:any=null,channel:any=null,connected=false,connectionRevision=0,roomBusy=false;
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
 if(arcade.disposed||running||paused||settling)return;const mode=$<HTMLSelectElement>('#mode').value as RideMode;if(mode==='online'&&!connected){log('Connect to a convoy room first.');return;}
 revision++;clearInput();run=new CrownRide(chapter,Number($<HTMLSelectElement>('#difficulty').value),mode,new Set(upgrades),Math.floor(Math.random()*0xffffffff));
 running=true;paused=false;active(true);carry=0;last=performance.now();lastHud=0;overlay(false);renderGarage();syncHud();log('GO • steer, accelerate, brake and blast');cloudGame.begin(user?.id);arcade.frame(loop);
}
function pause(){if(!running)return;running=false;paused=true;active(false);clearInput();arcade.clearFrame();overlay(true,true);syncHud();log('RIDE PAUSED');}
function resume(){if(!paused||settling)return;paused=false;running=true;active(true);last=performance.now();carry=0;overlay(false);syncHud();log('RIDE RESUMED');arcade.frame(loop);}
async function finish(aborted=false){
 if((!running&&!paused)||settling)return;const own=revision;running=false;paused=false;settling=true;active(false);clearInput();arcade.clearFrame();
 const won=!aborted&&run.status==='won';const final=Math.max(0,Math.floor(run.score+run.distance+(won?1200:0)));
 if(!aborted){score=final;best=Math.max(best,final);const earned=Math.max(25,Math.floor(final/55));xp+=earned;level=1+Math.floor(xp/1200);cash+=run.coins;shards+=run.shards;if(won&&run.mode==='campaign')chapter++;save();}
 overlay(true);syncHud();renderGarage();$<HTMLButtonElement>('#start').disabled=true;
 log(aborted?'RUN ABORTED • no rewards':(won?'CROWN GATE CLEARED':'RIDE ENDED')+' • '+final.toLocaleString()+' PTS • '+run.shards+' shards banked');
 const cloud=await cloudGame.complete(aborted?0:final,run.mode,aborted?'abandoned':won?'won':'completed',aborted?{}:readArcadeSave(SAVE),{durationSeconds:Math.max(1,Math.floor(run.elapsed))});
 if(arcade.disposed||own!==revision)return;settling=false;$<HTMLButtonElement>('#start').disabled=false;
 if(!aborted){log($('#log').textContent+(cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY'));if(cloud==='synced')void loadLeaders();}
}
function loop(t:number){if(!running)return;const elapsed=Math.max(0,Math.min(.25,(t-last)/1000||0));last=t;carry=Math.min(carry+elapsed,.25);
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
async function auth(){try{const {data:{user:u}}=await supabase.auth.getUser();if(arcade.disposed||!u)return;user=u;const{data}=await supabase.from('profiles').select('username,display_name').eq('id',u.id).maybeSingle();if(arcade.disposed)return;profile=data;set('name',String(data?.display_name||data?.username||'SKY BOSS').toUpperCase());set('net','ONLINE');void loadLeaders();}catch{}}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(6);if(arcade.disposed)return;$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<div class="thr-quest"><span>${i+1}. ${escapeGameText(x.display_name||x.username||'PLAYER')}</span><b>${Number(x.score).toLocaleString()}</b></div>`).join('')||'No scores yet.';}
async function roomAction(create:boolean){if(!user){log('TAP IN REQUIRED');return;}if(roomBusy||running||paused)return;roomBusy=true;try{const code=create?Math.random().toString(36).slice(2,8).toUpperCase():$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(!code){log('Enter a room code.');return;}
 const result=create?await supabase.from('game_rooms').insert({game_id:GAME_ID,room_code:code,host_user_id:user.id,status:'waiting',max_players:6,room_type:'realtime_rpg',metadata:{chapter,difficulty:Number($<HTMLSelectElement>('#difficulty').value)}}).select().single():await supabase.from('game_rooms').select('*').eq('game_id',GAME_ID).eq('room_code',code).maybeSingle();
 if(arcade.disposed)return;if(result.error||!result.data){log('CONVOY ROOM UNAVAILABLE');return;}room=result.data;$<HTMLInputElement>('#roomCode').value=code;await connectRoom();
 }catch{log('CONVOY CONNECTION FAILED');}finally{roomBusy=false;}}
async function connectRoom(){const rev=++connectionRevision;connected=false;arcade.clearRepeat();const prev=channel;channel=null;if(prev)await supabase.removeChannel(prev).catch(()=>undefined);if(arcade.disposed||rev!==connectionRevision)return;
 const own=supabase.channel('thr-'+room.room_code,{config:{broadcast:{self:false},presence:{key:user.id}}});channel=own;
 own.on('broadcast',{event:'ride'},({payload}:any)=>{if(arcade.disposed||rev!==connectionRevision||payload?.id===user.id)return;set('roomState','CONVOY • '+String(payload?.name||'Rider').slice(0,40)+' • '+number(payload?.score)+' PTS');}).subscribe(async(status:string)=>{if(arcade.disposed||rev!==connectionRevision)return;if(status==='SUBSCRIBED'){connected=true;await own.track({name:profile?.display_name||profile?.username||'Rider'});if(arcade.disposed||rev!==connectionRevision)return;set('roomState','ROOM '+room.room_code+' • SCORE RELAY CONNECTED');arcade.repeat(()=>own.send({type:'broadcast',event:'ride',payload:{id:user.id,name:profile?.display_name||profile?.username,score:Math.floor(run.score),distance:Math.floor(run.distance)}}),700);}else{connected=false;arcade.clearRepeat();set('roomState','CONVOY DISCONNECTED • reconnect when ready');}});
}
$('#createRoom').onclick=()=>void roomAction(true);$('#joinRoom').onclick=()=>void roomAction(false);
renderGarage();syncHud();drawCrown(ctx,run);void auth();
window.addEventListener('pagehide',()=>{running=false;paused=false;connectionRevision++;arcade.dispose();clearInput();const previous=channel;channel=null;if(previous)void supabase.removeChannel(previous);},{once:true});window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
