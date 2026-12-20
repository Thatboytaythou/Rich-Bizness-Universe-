import {createShinobiRound, stepShinobi, triggerShinobi, type ShinobiAction, type ShinobiRound} from './aura-shinobi-motion';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('aura-shinobi-clash');let disposed=false,matchEpoch=0;
const bounded=(value:unknown,fallback:number,max=100000000)=>{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):fallback;};
const readBest=(key:string)=>{try{return bounded(localStorage.getItem(key),0);}catch{return 0;}};
import { supabase } from '../../core/supabase/client';
import './aura-shinobi-clash.css';

type Fighter={key:string;name:string;title:string;hp:number;aura:number;speed:number;power:number;technique:string};
const GAME_ID='91d23c7b-9996-4f4a-839b-e3f40dbc6de7';
const GAME_SLUG='aura-shinobi-clash';
const GAME_OWNER='aura-shinobi-clash-v2';
const roster:Fighter[]=[
 {key:'aura-heir',name:'AURA HEIR',title:'Storm Bloodline',hp:115,aura:120,speed:10,power:12,technique:'Celestial Burst'},
 {key:'shadow-kage',name:'SHADOW KAGE',title:'Void Assassin',hp:100,aura:135,speed:13,power:10,technique:'Night Fang'},
 {key:'golden-ronin',name:'GOLDEN RONIN',title:'Empire Blade',hp:130,aura:95,speed:8,power:14,technique:'Royal Impact'},
 {key:'smoke-oracle',name:'SMOKE ORACLE',title:'Mist Weaver',hp:105,aura:145,speed:11,power:9,technique:'Phantom Cloud'}
];
function fighterAt(index:number):Fighter{const f=roster[index];if(!f)throw Error('Invalid fighter roster index');return f;}
let player=fighterAt(0),enemy=fighterAt(1),mode='arena',difficulty=2,stage=1,wins=0,hp=100,enemyHp=100,aura=100,enemyAura=100,combo=0,bestCombo=0,score=0,seconds=99,running=false,guarding=false,enemyGuard=false,timer=0,aiTimer=0,user:any=null,profile:any=null,room:any=null,channel:any=null,started=Date.now(),skillPoints=0,unlocked=new Set<string>();
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const app:HTMLElement=mount;
const activeOwner=app.dataset.gameOwner;
if(activeOwner&&activeOwner!==GAME_OWNER)throw new Error(`Game owner conflict: ${activeOwner} overlaps ${GAME_OWNER}`);
app.dataset.gameOwner=GAME_OWNER;
app.innerHTML=`<main class="asc-shell" data-arena-mode="true"><div class="asc-wrap"><header class="asc-top"><a href="/gaming">← GAMING</a><div class="asc-brand"><small>RICH BIZNESS ELITE GAME 06 / 28</small><h1>AURA SHINOBI CLASH</h1></div><span class="asc-status" id="net">OFFLINE READY</span></header><section class="asc-hero"><div><small class="asc-kicker">CAMPAIGN • BOSS RUSH • LOCAL VERSUS • REALTIME • OFFLINE</small><h2>UNLEASH<br>THE AURA.</h2><p>Original high-energy shinobi combat with four fighters, stage progression, boss phases, techniques, skill upgrades, ranked multiplayer and persistent Rich XP.</p></div><div class="asc-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article></div></section><section class="asc-grid"><div class="asc-stage"><div class="asc-hud"><div class="asc-fighter"><strong id="pName">AURA HEIR</strong><div class="asc-bar"><i id="pHp"></i></div><div class="asc-bar asc-aura"><i id="pAura"></i></div></div><div class="asc-clock" id="clock">99</div><div class="asc-fighter enemy"><strong id="eName">SHADOW KAGE</strong><div class="asc-bar"><i id="eHp"></i></div><div class="asc-bar asc-aura"><i id="eAura"></i></div></div></div><div class="asc-arena" id="arena"><div class="asc-moon"></div><i id="ascBolt" hidden></i><div class="asc-player" id="player"><div class="asc-aura-ring"></div><div class="asc-hair"></div><div class="asc-head"></div><div class="asc-body"></div></div><div class="asc-enemy" id="enemy"><div class="asc-aura-ring"></div><div class="asc-hair"></div><div class="asc-head"></div><div class="asc-body"></div></div></div><p id="ascRead" role="status">Unranked arena · Move, leap, and strike</p><div id="ascMotion" aria-label="Arena movement">
  <div id="ascStick" aria-label="Slide left or right to move"><span aria-hidden="true">◀</span><i aria-hidden="true"></i><span aria-hidden="true">▶</span></div>
  <button class="asc-btn" id="ascLeap">Leap</button><button class="asc-btn primary" id="ascBegin">Enter Arena</button>
</div><div class="asc-controls"><button class="asc-btn" data-action="light">QUICK</button><button class="asc-btn" data-action="heavy">HEAVY</button><button class="asc-btn" data-action="guard">GUARD</button><button class="asc-btn" data-action="dash">DASH</button><button class="asc-btn" data-action="technique">AURA</button><button class="asc-btn danger" id="resign">RESIGN</button></div></div><aside class="asc-side"><section class="asc-card"><h3>FIGHT COMMAND</h3><select class="asc-select" id="mode"><option value="arena">MOON GATE ARENA · SOLO</option><option value="campaign">CAMPAIGN</option><option value="boss">BOSS RUSH</option><option value="local">LOCAL VERSUS</option><option value="online">ONLINE RANKED</option></select><select class="asc-select" id="difficulty"><option value="1">ROOKIE AI</option><option value="2" selected>ELITE AI</option><option value="3">BOSS AI</option></select><button class="asc-btn primary" id="start">START FIGHT</button><p class="asc-log" id="log">Choose your fighter and begin.</p><p class="asc-log" id="ascHint">Arena: joystick or ←/→ to move, Leap or Space to jump. A/S/D/F: strike, heavy, guard, Aura. Shift: dash. Arena rounds don’t change rankings or XP.</p></section><section class="asc-card"><h3>FIGHTER ROSTER</h3><div class="asc-roster" id="roster"></div></section><section class="asc-card"><h3>SHINOBI SKILL TREE</h3><div id="skills"></div></section><section class="asc-card"><h3>REALTIME DOJO</h3><input class="asc-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="asc-roster"><button class="asc-btn primary" id="createRoom">CREATE</button><button class="asc-btn" id="joinRoom">JOIN</button></div><p class="asc-log" id="roomState">Tap In required for online ranked fights.</p></section><section class="asc-card"><h3>ELITE LEADERBOARD</h3><div class="asc-leaders" id="leaders"></div></section></aside></section><footer class="asc-footer">AURA SHINOBI CLASH v1.1 • ORIGINAL FIGHTERS • CAMPAIGN SAVE • SUPABASE REALTIME</footer></div></main>`;
const $=<T extends HTMLElement>(s:string)=>{const el=app.querySelector<T>(s);if(!el)throw new Error(`Missing ${s}`);return el};
const clamp=(n:number,a=0,b=100)=>Math.max(a,Math.min(b,n));
function renderRoster(){ $('#roster').innerHTML=roster.map(f=>`<button class="asc-btn ${player.key===f.key?'active':''}" data-fighter="${f.key}">${f.name}<br><small>${f.title}</small></button>`).join('');app.querySelectorAll<HTMLButtonElement>('[data-fighter]').forEach(b=>b.onclick=()=>{if(running)return;player=roster.find(f=>f.key===b.dataset.fighter)||fighterAt(0);enemy=fighterAt((roster.indexOf(player)+stage)%roster.length);renderRoster();syncHud();}); }
function renderSkills(){const skills:[string,string,number][]=[['power','POWER CORE',2],['aura','AURA CAPACITY',2],['guard','PERFECT GUARD',3],['ultimate','ULTIMATE TECHNIQUE',5]];$('#skills').innerHTML=skills.map(([k,n,c])=>`<div class="asc-skill"><div><b>${n}</b><small>${unlocked.has(k)?'UNLOCKED':`${c} POINTS`}</small></div><button class="asc-btn" data-skill="${k}" data-cost="${c}" ${unlocked.has(k)?'disabled':''}>${unlocked.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="asc-log">Skill points: <b>${skillPoints}</b></p>`;app.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(b=>b.onclick=()=>{const cost=Number(b.dataset.cost);if(skillPoints<cost)return toast('NOT ENOUGH SKILL POINTS');skillPoints-=cost;unlocked.add(b.dataset.skill!);saveLocal();renderSkills();});}
function syncHud(){hp=clamp(hp,0,player.hp);enemyHp=clamp(enemyHp,0,Math.max(enemy.hp,enemyHp));aura=clamp(aura,0,player.aura);enemyAura=clamp(enemyAura,0,enemy.aura);$('#pName').textContent=player.name;$('#eName').textContent=enemy.name;$('#pHp').style.width=`${hp/player.hp*100}%`;$('#eHp').style.width=`${enemyHp/(enemy.hp+(mode==='boss'?stage*18:0))*100}%`;$('#pAura').style.width=`${aura/player.aura*100}%`;$('#eAura').style.width=`${enemyAura/enemy.aura*100}%`;$('#clock').textContent=String(seconds);$('#level').textContent=String(stage);$('#best').textContent=String(Math.max(score,readBest('asc-best')));$('#wins').textContent=String(wins);}
function toast(t:string){const e=document.createElement('div');e.className='asc-toast';e.textContent=t;app.append(e);setTimeout(()=>e.remove(),1300)}
function reset(){if(disposed)return;matchEpoch++;hp=player.hp+(unlocked.has('power')?8:0);enemy=fighterAt((roster.indexOf(player)+stage)%roster.length);enemyHp=enemy.hp+(mode==='boss'?stage*18:0);aura=player.aura+(unlocked.has('aura')?18:0);enemyAura=enemy.aura;combo=0;score=0;seconds=99;guarding=false;enemyGuard=false;running=true;app.dataset.gameplayActive='true';started=Date.now();score=0;cloudGame.begin(user?.id);syncHud();clearInterval(timer);clearInterval(aiTimer);timer=window.setInterval(()=>{seconds--;aura=clamp(aura+1,0,player.aura+18);enemyAura=clamp(enemyAura+1,0,enemy.aura);syncHud();if(seconds<=0)void finish(hp>=enemyHp)},1000);if(mode!=='local'&&mode!=='online')aiTimer=window.setInterval(enemyAI,Math.max(420,1100-difficulty*190));$('#log').textContent=`STAGE ${stage} • ${mode.toUpperCase()}`;}
function animate(target:string,cls:string){const e=$(target);e.classList.remove(cls);void e.offsetWidth;e.classList.add(cls);setTimeout(()=>e.classList.remove(cls),300)}
function damage(base:number,toEnemy=true){const targetGuard=toEnemy?enemyGuard:guarding;const reduction=targetGuard?(unlocked.has('guard')&&!toEnemy?.16:.28):1;const final=Math.max(1,Math.round(base*reduction*(Math.random()*.24+.9)));if(toEnemy)enemyHp-=final;else hp-=final;animate(toEnemy?'#enemy':'#player','asc-hit');syncHud();if(enemyHp<=0||hp<=0)void finish(enemyHp<=0);}
function action(kind:string,fromEnemy=false){if(!running)return;if(mode==='arena'){if(!fromEnemy&&moonRound&&['light','heavy','guard','dash','technique'].includes(kind)){triggerShinobi(moonRound,0,kind as ShinobiAction,moveAxis());paintMoon();}return;}if(!['light','heavy','guard','dash','technique'].includes(kind))return;const actor=fromEnemy?enemy:player;let cost=0,base=0;if(kind==='light'){base=7+actor.power*.45;if(!fromEnemy)combo++;}if(kind==='heavy'){base=13+actor.power*.8;cost=12;}if(kind==='guard'){if(fromEnemy)enemyGuard=true;else guarding=true;(()=>{const epoch=matchEpoch;setTimeout(()=>{if(disposed||epoch!==matchEpoch)return;if(fromEnemy)enemyGuard=false;else guarding=false},520)})();return;}if(kind==='dash'){base=5+actor.speed*.5;cost=6;}if(kind==='technique'){cost=35;base=22+actor.power+(unlocked.has('ultimate')&&!fromEnemy?14:0);spawnProjectile(fromEnemy);}const energy=fromEnemy?enemyAura:aura;if(energy<cost)return fromEnemy?undefined:toast('BUILD MORE AURA');if(fromEnemy)enemyAura-=cost;else aura-=cost;if(!fromEnemy){bestCombo=Math.max(bestCombo,combo);score+=Math.round(base*Math.max(1,combo));animate('#player','asc-attack')}else animate('#enemy','asc-attack');damage(base,!fromEnemy);syncHud();if(mode==='online'&&room&&!fromEnemy)void sendMove(kind);}
function spawnProjectile(fromEnemy:boolean){const p=document.createElement('i');p.className='asc-projectile';p.style.bottom='42%';p.style.left=fromEnemy?'68%':'24%';$('#arena').append(p);p.animate([{transform:'translateX(0)'},{transform:`translateX(${fromEnemy?'-360':'360'}px)`}],{duration:330,fill:'forwards'});setTimeout(()=>{const impact=document.createElement('i');impact.className='asc-impact';impact.style.left=fromEnemy?'24%':'68%';impact.style.bottom='35%';$('#arena').append(impact);p.remove();setTimeout(()=>impact.remove(),420)},320)}
function enemyAI(){if(!running)return;const r=Math.random();if(hp<35&&enemyAura>=35&&r>.45)return action('technique',true);if(r<.18)return action('guard',true);if(r<.48)return action('light',true);if(r<.74)return action('heavy',true);return action('dash',true)}
async function finish(playerWon:boolean){if(!running)return;running=false;app.dataset.gameplayActive='false';clearInterval(timer);clearInterval(aiTimer);const result=playerWon?'VICTORY':'DEFEAT';const points=Math.max(150,score+(playerWon?900:250)+stage*120);if(playerWon){wins++;skillPoints+=stage%2===0?2:1;if(mode==='campaign'||mode==='boss')stage=Math.min(12,stage+1)}else combo=0;try{localStorage.setItem('asc-best',String(Math.max(points,readBest('asc-best'))));}catch{}$('#log').textContent=`${result} • ${points.toLocaleString()} SCORE`;toast(result);saveLocal();renderSkills();syncHud();if(user)await persist(result,points,playerWon);}
async function persist(result:string,points:number,won:boolean){const epoch=matchEpoch;const status=await cloudGame.complete(points,mode,won?'won':'defeat',{stage,wins,skillPoints,unlocked:[...unlocked],fighter:player.key,bestCombo});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await loadStats();}}
function saveLocal(){writeArcadeSave('rb-aura-shinobi-clash',{stage,wins,skillPoints,unlocked:[...unlocked],fighter:player.key,bestCombo})}
function restore(){try{const s=JSON.parse(localStorage.getItem('rb-aura-shinobi-clash')||'{}');stage=Math.max(1,bounded(s.stage,1,12));wins=bounded(s.wins,0,100000000);skillPoints=bounded(s.skillPoints,0,100000000);unlocked=new Set<string>(Array.isArray(s.unlocked)?s.unlocked.filter((k:unknown)=>typeof k==='string'):[]);bestCombo=bounded(s.bestCombo,0,100000000);player=roster.find(f=>f.key===s.fighter)||fighterAt(0)}catch{}renderRoster();renderSkills();syncHud()}
async function loadStats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Fighter')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="asc-log">No ranked fighters yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();if(p){const progress=p.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress:{};const inventory=p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory)?p.inventory:{};stage=Math.max(stage,bounded(progress.stage,1,12));skillPoints=Math.max(skillPoints,bounded(inventory.skill_points,0));if(Array.isArray(inventory.unlocked))for(const k of inventory.unlocked)if(typeof k==='string')unlocked.add(k);renderSkills();syncHud()}}}
async function createRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data:r,error}=await supabase.from('game_rooms').insert({room_code:code,game_key:GAME_SLUG,host_user_id:user.id,status:'active',current_turn:'host',game_state:{host_hp:player.hp,guest_hp:player.hp}}).select().single();if(error)return $('#roomState').textContent=error.message;await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'host',status:'active'});room={...r,role:'host'};$<HTMLInputElement>('#roomCode').value=code;$('#roomState').textContent=`ROOM ${code} — WAITING`;subscribe();}
async function joinRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const {data:r}=await supabase.from('game_rooms').select('*').eq('room_code',code).eq('game_key',GAME_SLUG).maybeSingle();if(!r)return $('#roomState').textContent='Room not found.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'guest',status:'active'});room={...r,role:'guest'};if(mode==='arena'&&running)stopMoon();mode='online';$<HTMLSelectElement>('#mode').value='online';updateMode();$('#roomState').textContent=`JOINED ${code}`;subscribe();reset();}
function subscribe(){if(channel)void supabase.removeChannel(channel);channel=supabase.channel(`aura-shinobi:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${room.id}`},(p:any)=>{if(p.new.user_id!==user?.id)action(p.new.move_data?.action||'light',true)}).subscribe(s=>$('#net').textContent=s==='SUBSCRIBED'?'REALTIME READY':'SYNCING');}
async function sendMove(kind:string){if(!room||!user)return;await supabase.from('game_moves').insert({room_id:room.id,game_key:GAME_SLUG,user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:Date.now(),move_data:{action:kind,score,hp,aura},turn:room.role,metadata:{fighter:player.key}})}
async function boot(){restore();const {data:{user:u}}=await supabase.auth.getUser();user=u;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=p;$('#net').textContent='SIGNED IN'}await loadStats();}
const shell=$('.asc-shell'),ninja=$('#player'),rival=$('#enemy'),bolt=$('#ascBolt'),arena=$('#arena');
const begin=$<HTMLButtonElement>('#ascBegin'),read=$('#ascRead'),stick=$('#ascStick'),selector=$<HTMLSelectElement>('#mode');
const input=new AbortController(),signal=input.signal;
const held=new Set<string>();
let finger:number|null=null,moveX=0,moonRound:ShinobiRound|null=null,moonFrame=0,frameTime=0,carry=0;
const moveAxis=()=>clamp(moveX+Number(held.has('arrowright'))-Number(held.has('arrowleft')),-1,1);
function releaseStick(){
 const id=finger;finger=null;moveX=0;stick.style.removeProperty('--deflect');
 if(id!==null&&stick.hasPointerCapture(id))stick.releasePointerCapture(id);
}
function clearControls(){held.clear();releaseStick();frameTime=0;carry=0;}
function setRead(msg:string){if(read.textContent!==msg)read.textContent=msg;}
function paintMoon(){
 const s=moonRound;if(!s)return;
 const set=(el:HTMLElement,name:string,value:string)=>{if(el.style.getPropertyValue(name)!==value)el.style.setProperty(name,value);};
 const data=(el:HTMLElement,name:string,value:string)=>{if(el.dataset[name]!==value)el.dataset[name]=value;};
 for(const [el,f] of [[ninja,s.a],[rival,s.b]] as const){
  set(el,'--fighter-x',f.x.toFixed(2)+'%');set(el,'--fighter-y',f.y.toFixed(2)+'%');set(el,'--face',String(f.facing));
  data(el,'pose',f.pose);data(el,'x',String(Math.round(f.x)));data(el,'y',String(Math.round(f.y)));
 }
 bolt.hidden=!s.bolt;if(s.bolt){set(bolt,'--shot-x',s.bolt.x.toFixed(2)+'%');set(bolt,'--shot-y',s.bolt.y.toFixed(2)+'%');}
 data(arena,'playerHp',String(s.a.hp));data(arena,'rivalHp',String(s.b.hp));
 set($('#pHp'),'width',s.a.hp/s.a.kit.hp*100+'%');set($('#eHp'),'width',s.b.hp/s.b.kit.hp*100+'%');
 set($('#pAura'),'width',Math.round(s.a.energy/s.a.kit.aura*100)+'%');set($('#eAura'),'width',Math.round(s.b.energy/s.b.kit.aura*100)+'%');
 const time=String(Math.max(0,60-Math.floor(s.t/1000)));const clock=$('#clock');if(clock.textContent!==time)clock.textContent=time;
 setRead(s.read||s.cue);
}
function stopMoon(message?:string){
 if(moonFrame)cancelAnimationFrame(moonFrame);moonFrame=0;clearControls();
 if(!moonRound)return;
 running=false;app.dataset.gameplayActive='false';selector.disabled=false;
 begin.disabled=false;begin.textContent='Rematch';$<HTMLButtonElement>('#start').disabled=false;
 if(message)setRead(message);
}
function moonTick(now:number){
 if(disposed||!running||!moonRound||mode!=='arena')return;
 if(frameTime)carry+=clamp(now-frameTime,0,80);frameTime=now;
 while(carry>=16&&!moonRound.result){stepShinobi(moonRound,16,moveAxis(),difficulty);carry-=16;}
 paintMoon();
 if(moonRound.result){stopMoon();return;}moonFrame=requestAnimationFrame(moonTick);
}
function updateMode(){
 if(running){selector.value=mode;return;}
 const isMoon=selector.value==='arena';
 shell.dataset.arenaMode=String(isMoon);
 if(!isMoon){moonRound=null;syncHud();read.textContent='';}
 else if(!running){
  setRead('Unranked arena · Move, leap, and strike');
  begin.disabled=false;begin.textContent='Enter Arena';
  moonRound=createShinobiRound(player,enemy);paintMoon();moonRound=null;
  setRead('Unranked arena · Move, leap, and strike');
 }
}
function startSelected(){
 const next=selector.value;
 if(mode==='arena'&&running)return;
 mode=next;difficulty=clamp(Number($<HTMLSelectElement>('#difficulty').value),1,3);
 if(next!=='arena'){moonRound=null;clearControls();reset();return;}
 clearInterval(timer);clearInterval(aiTimer);clearControls();matchEpoch++;
 enemy=fighterAt((roster.indexOf(player)+1)%roster.length);
 moonRound=createShinobiRound(player,enemy);running=true;app.dataset.gameplayActive='true';
 $('#pName').textContent=player.name;$('#eName').textContent=enemy.name;
 selector.disabled=true;begin.disabled=true;begin.textContent='In fight';$<HTMLButtonElement>('#start').disabled=true;
 $('#log').textContent='MOON GATE ARENA · UNRANKED';paintMoon();moonFrame=requestAnimationFrame(moonTick);
}
function positionStick(e:PointerEvent){
 const box=stick.getBoundingClientRect();const n=clamp((e.clientX-box.left-box.width/2)/(box.width*.32),-1,1);
 moveX=Math.abs(n)<.16?0:n;stick.style.setProperty('--deflect',(moveX*15)+'px');
}
stick.addEventListener('pointerdown',e=>{if(mode!=='arena'||!running||finger!==null||e.button!==0)return;finger=e.pointerId;stick.setPointerCapture(e.pointerId);positionStick(e);},{signal});
stick.addEventListener('pointermove',e=>{if(e.pointerId===finger)positionStick(e);},{signal});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,e=>{if((e as PointerEvent).pointerId===finger)releaseStick();},{signal});
function bindTrigger(el:HTMLElement,fire:()=>void){
 let touchAt=-Infinity;
 el.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;e.preventDefault();touchAt=performance.now();fire();},{signal});
 el.addEventListener('click',e=>{if(e.detail===0||performance.now()-touchAt>650)fire();},{signal});
}
app.querySelectorAll<HTMLElement>('[data-action]').forEach(b=>bindTrigger(b,()=>action(b.dataset.action!)));
bindTrigger($('#ascLeap'),()=>{if(mode==='arena'&&running&&moonRound){triggerShinobi(moonRound,0,'jump',moveAxis());paintMoon();}});
begin.onclick=startSelected;$('#start').onclick=startSelected;
selector.onchange=updateMode;
$('#resign').onclick=()=>{if(mode==='arena'){if(running)stopMoon('Arena ended · rematch available');}else void finish(false);};
$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();
window.addEventListener('keydown',e=>{
 if(!running||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||
  (e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,button,[contenteditable]')))return;
 const key=e.key.toLowerCase(),p1:Record<string,string>={a:'light',s:'heavy',d:'guard',f:'technique',arrowleft:'dash',arrowright:'dash'};
 const p2:Record<string,string>={j:'light',k:'heavy',l:'guard',i:'technique'};
 if(mode==='arena'&&moonRound){
  if(key==='arrowleft'||key==='arrowright'){e.preventDefault();held.add(key);return;}
  const act=key===' '? 'jump':key==='shift'?'dash':p1[key] as ShinobiAction|undefined;
  if(act){e.preventDefault();if(!e.repeat){triggerShinobi(moonRound,0,act,moveAxis());paintMoon();}}
  return;
 }
 const act=mode==='local'?(p1[key]||p2[key]):p1[key];if(act&&!e.repeat){e.preventDefault();action(act,mode==='local'&&Boolean(p2[key]));}
},{signal});
window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()),{signal});
window.addEventListener('blur',clearControls,{signal});document.addEventListener('visibilitychange',clearControls,{signal});
window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;stopMoon();input.abort();running=false;clearInterval(timer);clearInterval(aiTimer);if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});void boot();updateMode();
