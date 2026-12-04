import {mountOmniMini} from '../../core/navigation/omni-mini';
import {enterGameRoom} from './room-gateway';
import {metalSphere} from './arcade-cinematic';
import {createArcadePersistence} from './arcade-persistence';
import {accountGameSaveKey,loadGameCheckpoint,captureGameIdentity,assertGameIdentity} from './game-runtime-client';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import {escapeGameText} from './arcade-lifecycle';
import { supabase } from '../../core/supabase/client';
import {CURRENT_FREE_ROAM_KEY,HISTORICAL_FREE_ROAM_KEY,decodeCurrentFreeRoam,decodeHistoricalFreeRoam,decodeCloudFreeRoam} from '../../../../../games/avatar-free-roam/save-schema';
import {FREE_ROAM_MISSIONS} from '../../../../../games/avatar-free-roam/missions';
import './avatar-free-roam.css';

type Enemy={id:number;x:number;y:number;hp:number;max:number;speed:number;boss?:boolean};
type Loot={x:number;y:number;kind:string};

const GAME_ID='f4cfc366-a4bf-4b8d-b4cb-755da293711f';
const SAVE=CURRENT_FREE_ROAM_KEY;
const OWNER='rich-bizness-game-avatar-free-roam-v3';

type CleanupHost=Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null};

export async function mount():Promise<void>{
  const app=document.querySelector<HTMLElement>('#app');
  if(!app)throw new Error('Missing #app mount');
  const mountEpoch=app.dataset.pageEpoch??'';
  let destroyed=false;
  const auth=getAuthSnapshot(),initialOwner=auth.ready?auth.user?.id??null:null;
  const accountScope=initialOwner?captureGameIdentity(initialOwner):null;
  const saveKey=initialOwner?accountGameSaveKey(SAVE,initialOwner):SAVE;
  const isCurrent=()=>!destroyed&&app.dataset.pageEpoch===mountEpoch&&app.dataset.pageOwner===OWNER&&(getAuthSnapshot().user?.id??null)===initialOwner;
  let restoring=true,restoreBlocked=false;

  const lifecycle=new AbortController();
  const {signal}=lifecycle;
  let raf=0;
  let roomTimer:number|undefined;
  let channel:any=null;
  let user:any=null;
  const cloudGame=createArcadePersistence('avatar-free-roam');let saving=false;
  let profile:any=null;
  let room:any=null;
  let roomBusy=false,roomRevision=0;const peers=new Map<string,{x:number;y:number;seen:number;name:string}>();
  const toastTimers=new Set<number>();

  const cleanup=()=>{
    if(destroyed)return;
    destroyed=true;delete app.dataset.gameplayActive;roomRevision++;peers.clear();
    lifecycle.abort();
    cancelAnimationFrame(raf);
    if(roomTimer!==undefined)window.clearInterval(roomTimer);
    for(const timer of toastTimers)window.clearTimeout(timer);
    toastTimers.clear();
    if(channel)void supabase.removeChannel(channel);
    channel=null;
    room=null;
  };
  (window as CleanupHost).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',cleanup,{once:true,signal});
  window.addEventListener('beforeunload',cleanup,{once:true,signal});

  if(!isCurrent())return;
  app.innerHTML=`<main class="afr-shell"><div class="afr-wrap"><header class="afr-top"><a href="/gaming.html">← GAMING HQ</a><div class="afr-brand"><small>CANONICAL GAME 14 / 28</small><h1>AVATAR FREE ROAM</h1></div><span class="afr-status" id="net">OFFLINE WORLD READY</span></header><section class="afr-hero"><div><small class="afr-kicker">OPEN WORLD • MISSIONS • COMBAT • LOOT • PORTALS • REALTIME • OFFLINE</small><h2>OWN THE<br>UNIVERSE.</h2><p>Control your Rich Bizness character across a living portal city. Explore districts, fight smoke creatures, complete missions, collect elite gear, upgrade powers, enter portals, and synchronize progress with Gaming, Avatar and Meta.</p></div><div class="afr-stats"><article hidden style="display:none"><small>WORLD SCORE PROGRESS</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>WORLD DIFFICULTY TIER</small><strong id="level">1</strong></article><article><small>MISSIONS</small><strong id="missions">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article></div></section><section class="afr-grid"><div class="afr-stage"><div class="afr-hud"><div class="afr-hud-box"><b id="name">PORTAL RONIN</b><div class="afr-bar"><i id="hp"></i></div><small id="healthText">100 / 100 HP</small></div><div class="afr-zone" id="zone">PORTAL PLAZA</div><div class="afr-hud-box"><b id="questHud">MISSION 1</b><div class="afr-bar"><i id="energy"></i></div><small id="energyText">100 ENERGY</small></div></div><canvas id="world" width="1280" height="800" aria-label="Avatar Free Roam game world"></canvas><div class="afr-controls"><button class="afr-btn" data-act="left">LEFT</button><button class="afr-btn" data-act="up">UP</button><button class="afr-btn" data-act="down">DOWN</button><button class="afr-btn" data-act="right">RIGHT</button><button class="afr-btn" data-act="attack">STRIKE</button><button class="afr-btn" data-act="dash">DASH</button><button class="afr-btn primary" data-act="power">AURA</button></div></div><aside class="afr-side"><section class="afr-card"><h3>WORLD COMMAND</h3><select class="afr-select" id="mode"><option value="campaign">STORY CAMPAIGN</option><option value="survival">VOID SURVIVAL</option><option value="local">LOCAL SCORE HUNT</option><option value="online">REALTIME EXPEDITION</option></select><select class="afr-select" id="difficulty"><option value="1">ROOKIE WORLD</option><option value="2" selected>ELITE WORLD</option><option value="3">BOSS WORLD</option></select><button class="afr-btn primary" id="start">ENTER WORLD</button><p class="afr-log" id="log">Choose a mode and enter the portal city.</p></section><section class="afr-card"><h3>ACTIVE MISSIONS</h3><div id="quests"></div><details id="historicalSave" hidden><summary>HISTORICAL WORLD RECORD</summary><p class="afr-log" id="historicalStats"></p><div id="historicalMissions"></div></details></section><section class="afr-card"><h3>GEAR & POWERS</h3><div id="inventory"></div></section><section class="afr-card"><h3>REALTIME PARTY</h3><input class="afr-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="afr-row"><button class="afr-btn primary" id="createRoom">CREATE</button><button class="afr-btn" id="joinRoom">JOIN</button></div><p class="afr-log" id="roomState">Tap In required for realtime expeditions.</p></section><section class="afr-card"><h3>WORLD LEADERBOARD</h3><div id="leaders"></div></section></aside></section><footer class="afr-footer">AVATAR FREE ROAM v2.0 • CANONICAL GAME 14 / 28 • GAMING + AVATAR + META SYNC</footer></div></main>`;

  app.dataset.gameplayActive='false';
  mountOmniMini('avatar-free-roam',false,true);
  const $=<T extends HTMLElement>(selector:string):T=>{
    const element=app.querySelector<T>(selector);
    if(!element)throw new Error(`Missing ${selector}`);
    return element;
  };
  const canvas=$<HTMLCanvasElement>('#world');
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Canvas 2D unavailable');

  let running=false,mode='campaign',difficulty=2,started=Date.now(),last=0,score=0,best=0,xp=0,level=1,mission=1,missionsDone=0,energy=100,hp=100,maxHp=100,coins=0,kills=0,portalShards=0,expeditionShards=0,worldTime=0;
  const keys=new Set<string>(),enemies:Enemy[]=[],loot:Loot[]=[],particles:{x:number;y:number;r:number;life:number}[]=[];
  const p={x:640,y:400,r:18,speed:220,dir:0},camera={x:0,y:0},world={w:2600,h:1800};
  const upgrades=new Set<string>();
  const zones=[{n:'PORTAL PLAZA',x:0,y:0,w:850,h:620,c:'#0a2112'},{n:'SMOKE ALLEY',x:850,y:0,w:900,h:620,c:'#15121d'},{n:'GOLD MARKET',x:1750,y:0,w:850,h:620,c:'#211b09'},{n:'META GARDENS',x:0,y:620,w:1000,h:1180,c:'#092019'},{n:'VOID DISTRICT',x:1000,y:620,w:900,h:1180,c:'#130b1b'},{n:'BOSS TOWER',x:1900,y:620,w:700,h:1180,c:'#201008'}];
  const quests=()=>[{t:'Clear Smoke Creatures',v:kills,g:8+mission*2},{t:'Collect Portal Shards',v:expeditionShards,g:3+Math.floor(mission/2)},{t:'Reach the Boss Tower',v:p.x>1900&&p.y>620?1:0,g:1}];
  const toast=(text:string)=>{if(!isCurrent())return;const element=document.createElement('div');element.className='afr-toast';element.textContent=text;app.append(element);const timer=window.setTimeout(()=>{toastTimers.delete(timer);element.remove();},1300);toastTimers.add(timer);};
  const save=()=>{if(!isCurrent()||restoring||restoreBlocked)return;try{if(accountScope)assertGameIdentity(accountScope);localStorage.setItem(saveKey,JSON.stringify({score,best,xp,level,mission,missionsDone,coins,portalShards,upgrades:[...upgrades],x:p.x,y:p.y}));}catch{}};
  const renderSide=()=>{if(!isCurrent())return;const q=quests();$('#quests').innerHTML=q.map(item=>`<div class="afr-quest"><div><b>${item.t}</b><small>${Math.min(item.v,item.g)} / ${item.g}</small></div><span>${item.v>=item.g?'✓':'ACTIVE'}</span></div>`).join('');const items=[['armor','RICH ARMOR',4],['dash','PHASE DASH',4],['aura','OMEGA AURA',6],['magnet','LOOT MAGNET',5]] as const;$('#inventory').innerHTML=items.map(([key,name,cost])=>`<div class="afr-item"><div><b>${name}</b><small>${upgrades.has(key)?'EQUIPPED':`${cost} SHARDS`}</small></div><button class="afr-btn" data-up="${key}" data-cost="${cost}" ${upgrades.has(key)?'disabled':''}>${upgrades.has(key)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="afr-log">Coins: <b>${coins}</b> • Shards: <b>${portalShards}</b></p>`;app.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(button=>button.onclick=()=>{if(!isCurrent()||restoring||restoreBlocked)return;const cost=Number(button.dataset.cost);if(upgrades.has(button.dataset.up!))return;if(portalShards<cost)return toast('MORE PORTAL SHARDS NEEDED');portalShards-=cost;upgrades.add(button.dataset.up!);save();renderSide();});};
  const syncHud=()=>{if(!isCurrent())return;maxHp=100+(upgrades.has('armor')?35:0)+level*3;hp=Math.min(hp,maxHp);$('#hp').style.width=`${hp/maxHp*100}%`;$('#energy').style.width=`${energy}%`;$('#healthText').textContent=`${Math.ceil(hp)} / ${maxHp} HP`;$('#energyText').textContent=`${Math.ceil(energy)} ENERGY`;$('#xp').textContent=String(xp);$('#level').textContent=String(level);$('#missions').textContent=String(missionsDone);$('#best').textContent=String(Math.max(best,score));$('#questHud').textContent=`MISSION ${mission}`;const zone=zones.find(item=>p.x>=item.x&&p.x<item.x+item.w&&p.y>=item.y&&p.y<item.y+item.h);$('#zone').textContent=zone?.n||'PORTAL WILDS';};
  const readSave=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
  const applySave=(state:ReturnType<typeof decodeCurrentFreeRoam>)=>{
    score=state.score;best=state.best;xp=state.xp;level=state.level;mission=state.mission;missionsDone=state.missionsDone;coins=state.coins;portalShards=state.portalShards;
    upgrades.clear();for(const item of state.upgrades)upgrades.add(item);
    p.x=state.x;p.y=state.y;
  };
  const load=()=>{
    applySave(decodeCurrentFreeRoam(readSave(saveKey)));
    // Display original achievements separately. No conversion to current XP,
    // currency, score, missions or cloud awards; no storage write on recovery.
    const historical=decodeHistoricalFreeRoam(readSave(initialOwner?accountGameSaveKey(HISTORICAL_FREE_ROAM_KEY,initialOwner):HISTORICAL_FREE_ROAM_KEY));
    if(historical){
      $('#historicalSave').hidden=false;
      $('#historicalStats').textContent=`Best score: ${historical.bestScore.toLocaleString()} • Distance: ${historical.totalDistance.toLocaleString()} • Playtime: ${historical.totalPlaySeconds.toLocaleString()}s • Checkpoint: ${historical.position.x}, ${historical.position.y}, ${historical.position.z}`;
      $('#historicalMissions').replaceChildren(...FREE_ROAM_MISSIONS.map(item=>{const row=document.createElement('p');row.className='afr-log';row.textContent=item.title+' — '+(historical.completedMissionIds.includes(item.id)?'COMPLETE':'NOT COMPLETED');return row;}));
    }
    renderSide();syncHud();
  };
  const spawnWave=()=>{enemies.length=0;const count=6+mission*2+difficulty*2;for(let index=0;index<count;index++){const angle=Math.random()*Math.PI*2,distance=420+Math.random()*500;enemies.push({id:index,x:Math.max(30,Math.min(world.w-30,p.x+Math.cos(angle)*distance)),y:Math.max(30,Math.min(world.h-30,p.y+Math.sin(angle)*distance)),hp:35+difficulty*12+mission*4,max:35+difficulty*12+mission*4,speed:45+difficulty*14});}enemies.push({id:999,x:2250,y:1200,hp:220+mission*35,max:220+mission*35,speed:36+difficulty*8,boss:true});};
  const attack=(power=false)=>{if(!isCurrent()||!running)return;const cost=power?38:5;if(energy<cost)return toast('ENERGY LOW');energy-=cost;const range=power?160:72,damage=(power?58:22)+level*3+(upgrades.has('aura')&&power?35:0);for(const enemy of enemies){const distance=Math.hypot(enemy.x-p.x,enemy.y-p.y);if(distance<range){enemy.hp-=damage;for(let index=0;index<8;index++)particles.push({x:enemy.x,y:enemy.y,r:3+Math.random()*8,life:1});if(enemy.hp<=0){kills++;score+=enemy.boss?2200:180+mission*30;coins+=enemy.boss?60:5;loot.push({x:enemy.x,y:enemy.y,kind:Math.random()>.6?'shard':'coin'});}}}for(let index=enemies.length-1;index>=0;index--)if((enemies[index]?.hp??1)<=0)enemies.splice(index,1);syncHud();renderSide();};
  const dash=()=>{if(!isCurrent()||energy<18)return;energy-=18;const boost=upgrades.has('dash')?190:120;p.x=Math.max(20,Math.min(world.w-20,p.x+Math.cos(p.dir)*boost));p.y=Math.max(20,Math.min(world.h-20,p.y+Math.sin(p.dir)*boost));};
  const persist=async(final:number,won:boolean)=>{if(!isCurrent())return;const duration=Math.max(1,Math.floor((Date.now()-started)/1000));const metadata={mission,level,kills,portalShards,expeditionShards};const status=await cloudGame.complete(final,mode,won?'MISSION_COMPLETE':'DEFEAT',{score,xp,mission,level,best,missionsDone,coins,portalShards,upgrades:[...upgrades],position:{x:p.x,y:p.y}},{durationSeconds:duration,metadata});if(isCurrent())$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';};
  const finish=async(won:boolean)=>{if(!isCurrent()||!running)return;running=false;app.dataset.gameplayActive='false';const final=Math.max(0,score+(won?1500+mission*300:200)+kills*45+expeditionShards*80);best=Math.max(best,final);if(won){missionsDone++;mission++;xp+=Math.floor(final/12);level=Math.max(level,1+Math.floor(xp/1800));toast('MISSION COMPLETE');$('#log').textContent=`PORTAL CLEARED • ${final.toLocaleString()} SCORE • Mission ${mission} unlocked.`;}else{xp+=Math.floor(final/25);toast('WORLD DEFEAT');$('#log').textContent=`EXPEDITION ENDED • ${final.toLocaleString()} SCORE`;}save();renderSide();syncHud();saving=true;try{await persist(final,won);}finally{saving=false;}};
  const update=(dt:number)=>{if(!isCurrent())return;worldTime+=dt;let dx=0,dy=0;if(keys.has('arrowleft')||keys.has('a'))dx--;if(keys.has('arrowright')||keys.has('d'))dx++;if(keys.has('arrowup')||keys.has('w'))dy--;if(keys.has('arrowdown')||keys.has('s'))dy++;if(dx||dy){const length=Math.hypot(dx,dy);dx/=length;dy/=length;p.dir=Math.atan2(dy,dx);p.x+=dx*p.speed*dt;p.y+=dy*p.speed*dt;}p.x=Math.max(20,Math.min(world.w-20,p.x));p.y=Math.max(20,Math.min(world.h-20,p.y));energy=Math.min(100,energy+8*dt);for(const enemy of enemies){const distance=Math.hypot(p.x-enemy.x,p.y-enemy.y);if(distance<500){enemy.x+=(p.x-enemy.x)/Math.max(distance,1)*enemy.speed*dt;enemy.y+=(p.y-enemy.y)/Math.max(distance,1)*enemy.speed*dt;}if(distance<p.r+18){hp-=((enemy.boss?24:9)+difficulty*2)*dt;if(hp<=0){void finish(false);return;}}}for(const item of loot){const distance=Math.hypot(p.x-item.x,p.y-item.y);if(distance<(upgrades.has('magnet')?170:36)){if(item.kind==='shard'){portalShards++;expeditionShards++;}else coins+=8;item.x=-999;renderSide();}}for(let index=loot.length-1;index>=0;index--)if((loot[index]?.x??0)<=-100)loot.splice(index,1);for(const point of particles){point.life-=dt;point.r+=20*dt;}for(let index=particles.length-1;index>=0;index--)if((particles[index]?.life??1)<=0)particles.splice(index,1);camera.x+=(p.x-canvas.width/2-camera.x)*Math.min(1,dt*6);camera.y+=(p.y-canvas.height/2-camera.y)*Math.min(1,dt*6);camera.x=Math.max(0,Math.min(world.w-canvas.width,camera.x));camera.y=Math.max(0,Math.min(world.h-canvas.height,camera.y));if(quests().every(item=>item.v>=item.g))void finish(true);syncHud();};
  const draw=()=>{if(!isCurrent())return;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(-camera.x,-camera.y);for(const zone of zones){ctx.fillStyle=zone.c;ctx.fillRect(zone.x,zone.y,zone.w,zone.h);const light=ctx.createLinearGradient(zone.x,zone.y,zone.x+zone.w,zone.y+zone.h);light.addColorStop(0,'rgba(255,221,156,.13)');light.addColorStop(1,'rgba(0,0,0,.22)');ctx.fillStyle=light;ctx.fillRect(zone.x,zone.y,zone.w,zone.h);ctx.strokeStyle='rgba(247,201,72,.18)';ctx.lineWidth=4;ctx.strokeRect(zone.x+2,zone.y+2,zone.w-4,zone.h-4);ctx.fillStyle='rgba(255,255,255,.08)';ctx.font='900 44px system-ui';ctx.fillText(zone.n,zone.x+30,zone.y+70);}for(const item of loot){ctx.beginPath();ctx.fillStyle=item.kind==='shard'?'#31ff63':'#f7c948';metalSphere(ctx,item.x,item.y,9,String(ctx.fillStyle));}for(const enemy of enemies){ctx.beginPath();ctx.fillStyle=enemy.boss?'#f7c948':'#892cff';metalSphere(ctx,enemy.x,enemy.y,enemy.boss?32:20,String(ctx.fillStyle));ctx.strokeStyle=enemy.boss?'#fff1a0':'#d9a0ff';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle='#190816';ctx.fillRect(enemy.x-28,enemy.y-(enemy.boss?48:36),56,5);ctx.fillStyle='#31ff63';ctx.fillRect(enemy.x-28,enemy.y-(enemy.boss?48:36),56*Math.max(0,enemy.hp/enemy.max),5);}for(const point of particles){ctx.globalAlpha=point.life;ctx.beginPath();ctx.fillStyle='#31ff63';ctx.arc(point.x,point.y,point.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;for(const [id,peer] of peers){if(performance.now()-peer.seen>4000){peers.delete(id);continue;}metalSphere(ctx,peer.x,peer.y,17,'#79d8ff');ctx.fillStyle='#def4ff';ctx.font='700 15px system-ui';ctx.textAlign='center';ctx.fillText(peer.name,peer.x,peer.y-25);}ctx.textAlign='start';ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.dir);ctx.beginPath();ctx.fillStyle='#f7c948';ctx.arc(0,0,p.r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#31ff63';ctx.lineWidth=7;ctx.stroke();ctx.fillStyle='#020402';ctx.fillRect(5,-4,22,8);ctx.restore();ctx.restore();};
  const loop=(time:number)=>{if(!isCurrent()||!running)return;const dt=Math.min(.035,(time-last)/1000||0);last=time;update(dt);draw();if(isCurrent()&&running)raf=requestAnimationFrame(loop);};
  const start=()=>{if(!isCurrent()||running||saving||restoring||restoreBlocked)return;mode=$<HTMLSelectElement>('#mode').value;difficulty=Number($<HTMLSelectElement>('#difficulty').value);running=true;app.dataset.gameplayActive='true';started=Date.now();cloudGame.begin(user?.id,{mode,difficulty,mission});last=0;hp=maxHp;energy=100;kills=0;expeditionShards=0;score=0;loot.length=0;particles.length=0;spawnWave();renderSide();syncHud();$('#log').textContent=`MISSION ${mission} • ${mode.toUpperCase()} • Explore, fight and complete all objectives.`;raf=requestAnimationFrame(loop);};
  const loadLeaders=async()=>{const {data}=await supabase.from('game_scores').select('score,profiles(display_name,username)').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(6);if(!isCurrent())return;$('#leaders').innerHTML=(data||[]).map((item:any,index)=>`<div class="afr-player"><span>${index+1}. ${escapeGameText(item.profiles?.display_name||item.profiles?.username||'PLAYER')}</span><b>${Number(item.score).toLocaleString()}</b></div>`).join('')||'<p class="afr-log">Be the first world legend.</p>';};
  const connectRoom=async()=>{if(!isCurrent()||!room||!user)return;const own=++roomRevision,id=String(room.id),code=String(room.room_code);if(roomTimer!==undefined){window.clearInterval(roomTimer);roomTimer=undefined;}peers.clear();const previous=channel;channel=null;if(previous)await supabase.removeChannel(previous);if(!isCurrent()||own!==roomRevision)return;const next=supabase.channel('afr-'+id,{config:{broadcast:{self:false},presence:{key:user.id}}});channel=next;const valid=()=>isCurrent()&&own===roomRevision&&channel===next;next.on('broadcast',{event:'position'},({payload})=>{if(!valid()||!payload||typeof payload.id!=='string'||payload.id===user.id||payload.id.length>80||!Number.isFinite(payload.x)||!Number.isFinite(payload.y)||payload.x<0||payload.y<0||payload.x>world.w||payload.y>world.h)return;if(!peers.has(payload.id)&&peers.size>=7)return;peers.set(payload.id,{x:payload.x,y:payload.y,seen:performance.now(),name:String(payload.name||'Player').slice(0,24)});}).subscribe(async(status:string)=>{if(!valid())return;if(roomTimer!==undefined){window.clearInterval(roomTimer);roomTimer=undefined;}if(status!=='SUBSCRIBED'){$('#roomState').textContent='Realtime '+status.toLowerCase();return;}await next.track({name:profile?.display_name||profile?.username||'Player'});if(!valid())return;$('#roomState').textContent='ROOM '+code+' • REALTIME CONNECTED';roomTimer=window.setInterval(()=>{if(valid()&&!document.hidden)void next.send({type:'broadcast',event:'position',payload:{id:user.id,name:profile?.display_name||profile?.username,x:p.x,y:p.y,zone:$('#zone').textContent}});},650);});};
  const enterRoom=async(action:'create'|'join')=>{if(!user)return toast('TAP IN REQUIRED');if(roomBusy||!isCurrent())return;roomBusy=true;try{const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const next=await enterGameRoom('avatar-free-roam',action,action==='create'?{max_players:8,room_type:'realtime_rpg',game_state:{mission,difficulty}}:{room_code:code},signal);if(!isCurrent())return;room=next;$<HTMLInputElement>('#roomCode').value=next.room_code;await connectRoom();}catch(e){if(isCurrent())toast(e instanceof Error?e.message:'ROOM UNAVAILABLE');}finally{roomBusy=false;}};
  const createRoom=()=>enterRoom('create');
  const joinRoom=()=>enterRoom('join');

  window.addEventListener('keydown',event=>{if(!isCurrent())return;const key=event.key.toLowerCase();keys.add(key);if(event.key===' ')attack(false);if(key==='q')attack(true);if(key==='shift')dash();},{signal});
  window.addEventListener('keyup',event=>{if(isCurrent())keys.delete(event.key.toLowerCase());},{signal});
  app.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(button=>{const action=button.dataset.act!;const movement={left:'arrowleft',right:'arrowright',up:'arrowup',down:'arrowdown'}[action as 'left'|'right'|'up'|'down'];if(movement){button.addEventListener('pointerdown',()=>{if(isCurrent())keys.add(movement);},{signal});const stop=()=>keys.delete(movement);button.addEventListener('pointerup',stop,{signal});button.addEventListener('pointerleave',stop,{signal});}else button.addEventListener('click',()=>{if(!isCurrent())return;action==='attack'?attack(false):action==='power'?attack(true):dash();},{signal});});
  $('#start').addEventListener('click',start,{signal});
  $('#createRoom').addEventListener('click',()=>void createRoom(),{signal});
  $('#joinRoom').addEventListener('click',()=>void joinRoom(),{signal});

  load();
  draw();
  user=auth.ready?auth.user:null;
  if(accountScope&&readSave(saveKey)===null){
    try{
      const result=await loadGameCheckpoint('avatar-free-roam');
      assertGameIdentity(accountScope);
      if(!isCurrent())return;
      if(result.exists){
        const restored=decodeCloudFreeRoam(result.save?.checkpoint);
        if(!restored)throw Error('Unsupported checkpoint');
        applySave(restored);renderSide();syncHud();draw();
        $('#log').textContent='ACCOUNT CLOUD CHECKPOINT RESTORED • No rewards issued';
      }
    }catch{
      if(!isCurrent())return;
      restoreBlocked=true;
      $('#log').textContent='ACCOUNT SAVE UNCONFIRMED • Reload to retry before starting a new expedition.';
      $<HTMLButtonElement>('#start').disabled=true;
    }
  }
  restoring=false;
  if(user){const {data}=await supabase.from('profiles').select('username,display_name,avatar_url,rich_points,rich_level').eq('id',user.id).maybeSingle();if(!isCurrent())return;profile=data;$('#name').textContent=String(data?.display_name||data?.username||'PORTAL RONIN').toUpperCase();$('#net').textContent=restoreBlocked?'SAVE CHECK REQUIRED':'ONLINE SYNC READY';await loadLeaders();}
}
