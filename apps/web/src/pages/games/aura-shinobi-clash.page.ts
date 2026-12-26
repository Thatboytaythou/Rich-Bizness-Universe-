import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import {supabase} from '../../core/supabase/client';
import {subscribeAuth} from '../../core/auth/auth-store';
import {accountGameSaveKey,createGameRoom,joinGameRoom,leaveGameRoom,trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {SHINOBI,STEP,CLASH_TAP_GAP,CLASH_MAX_TAPS,CLASH_LENGTH,SEALS_TO_WIN,ShinobiDuel,type Seat,type ProgressArt,type Shinobi,type Clash,type Phase} from './aura-shinobi-engine';
import {createShinobiRenderer} from './aura-shinobi-render';
import {realmFor} from './aura-shinobi-realms';
import './aura-shinobi-clash.css';
const GAME_SLUG='aura-shinobi-clash',GAME_ID='91d23c7b-9996-4f4a-839b-e3f40dbc6de7',GAME_OWNER='aura-shinobi-clash-v2';
const cloudGame=createArcadePersistence(GAME_SLUG),saveKey='rb-aura-shinobi-clash';
const bounded=(value:unknown,fallback:number,max=100000000)=>{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):fallback;};
type Mode='campaign'|'boss'|'local'|'online';
const validSkill=(k:unknown):k is ProgressArt=>typeof k==='string'&&['power','aura','guard','ultimate'].includes(k);
const fighterFor=(key:unknown)=>SHINOBI.find(f=>f.key===key)??SHINOBI[0];
let player:Shinobi=SHINOBI[0],rival:Shinobi=SHINOBI[1],stage=1,wins=0,skillPoints=0,bestCombo=0,best=0,bestTapBurst=0,clashWins=0,unlocked=new Set<ProgressArt>();
let mode:Mode='campaign',difficulty=2,disposed=false,paused=false,active=false,epoch=0,uid:string|null=null,authReady=false,startAt=0,frame=0,last=0,accumulator=0,lastPaint=0,lastHud=0;
let duel=new ShinobiDuel(player,rival,'local',2,1);let ended=false;
const mount=document.querySelector<HTMLElement>('#app');if(!mount)throw Error('Missing #app mount');const app=mount;
if(app.dataset.gameOwner&&app.dataset.gameOwner!==GAME_OWNER)throw Error('Game owner conflict');app.dataset.gameOwner=GAME_OWNER;
app.innerHTML=`<main class="asc-shell"><div class="asc-wrap">
<header class="asc-top"><a href="/gaming" aria-label="Back to Gaming">‹ GAMING</a><div class="asc-brand"><small>06 / 28 · STORM DOJO</small><h1>AURA SHINOBI CLASH</h1></div><span class="asc-status" id="net">OFFLINE</span></header>
<section class="asc-lobby" id="lobby"><div class="asc-title"><small>POWER CLASH TOURNAMENT</small><h2>OVERPOWER THE AURA.</h2><p>Two bloodlines rush into each other. Tap to overpower your rival. Claim three energy seals to win.</p></div><div class="asc-lobby-grid"><section class="asc-card"><div class="asc-row"><h3>Choose your aura</h3><span id="wins">0</span><small>WINS</small></div><div class="asc-roster" id="roster"></div><div class="asc-row"><label for="mode">MODE</label><select class="asc-select" id="mode"><option value="campaign">Campaign</option><option value="boss">Boss Rush</option><option value="local">Local Versus</option><option value="online">Invite Online · beta</option></select></div><div id="rivalPick" hidden><label for="rival">PLAYER TWO</label><select class="asc-select" id="rival">${SHINOBI.map(f=>`<option value="${f.key}">${f.name}</option>`).join('')}</select></div><div class="asc-row"><label for="difficulty">RIVAL</label><select class="asc-select" id="difficulty"><option value="1">Rookie</option><option value="2" selected>Elite</option><option value="3">Master</option></select></div><div class="asc-row"><strong>Stage <span id="stage">1</span>/12</strong><strong>BEST TAP BURST <span id="best">0</span></strong></div><button class="asc-btn primary asc-start" id="start">START CLASH</button></section><section class="asc-card" id="skillsCard"><div class="asc-row"><h3>Aura mastery effects</h3><span id="skillBalance">0 SP</span></div><div id="skills"></div><p id="skillHelp">Earn points by winning solo duels; spend them on visual aura mastery. No mastery changes tapping speed or advantage.</p></section><section class="asc-card" id="dojo"><h3>Invite dojo · unranked</h3><p>Invite duels are unranked beta play. The existing room system is not private or server-adjudicated; do not share personal information.</p><input class="asc-input" id="roomCode" maxlength="12" placeholder="ROOM CODE" autocomplete="off"/><div class="asc-room-actions"><button class="asc-btn" id="createRoom">CREATE</button><button class="asc-btn" id="joinRoom">JOIN</button><button class="asc-btn" id="leaveRoom" hidden>LEAVE</button></div><p class="asc-log" id="roomState">Tap In required for online duels.</p></section><section class="asc-card"><h3>Solo score archive</h3><p>Legacy and solo scores are retained. Invite power duels are unranked.</p><div class="asc-leaders" id="leaders">Loading scores…</div></section></div></section>
<section class="asc-fight" id="fight" hidden>
<div class="asc-fight-top"><span id="fightMode">CAMPAIGN</span><strong id="stageLabel">STAGE 1</strong><button id="pause" class="asc-btn">PAUSE</button><button id="resign" class="asc-btn">EXIT</button></div>
<div class="asc-hud"><div class="asc-fighter"><strong id="pName"></strong><div id="pSeals" class="asc-seals" aria-label="Your energy seals"></div><small id="pSealCount">0 / 3 SEALS</small></div><div class="asc-match-clock"><div class="asc-clock" id="clock">99</div><small>FIRST TO 3</small></div><div class="asc-fighter enemy"><strong id="eName"></strong><div id="eSeals" class="asc-seals rival" aria-label="Rival energy seals"></div><small id="eSealCount">0 / 3 SEALS</small></div></div>
<div class="asc-arena" id="arena"><canvas id="battleCanvas" role="img" aria-label="Animated Shinobi power clash arena"></canvas><div class="asc-arena-caption"><span id="fightCue">FIGHT</span><strong id="clashRound">POWER LOCK 1</strong></div><section id="clashPanel" class="asc-clash" hidden aria-label="Aura power clash"><div class="asc-clash-heading"><strong id="clashKind">AURA CLASH</strong><span id="clashClock">READY</span></div><div class="asc-clash-meter"><i id="clashLeft"></i><i id="clashRight"></i></div><div class="asc-clash-score"><span id="clashSelf">YOU · 0</span><span id="clashRival">RIVAL · 0</span></div><div id="clashLead" class="asc-clash-lead" aria-hidden="true">EVEN POWER</div><p id="clashPrompt">Get ready to tap!</p><div class="asc-clash-taps"><button id="clashTap" class="asc-btn asc-clash-tap" aria-label="Tap to win clash">TAP!</button><button id="clashTap2" class="asc-btn asc-clash-tap rival" hidden aria-label="Player two clash tap">P2 TAP!</button></div></section><div id="roundScreen" class="asc-round" hidden><div id="roundSigil" class="asc-round-sigil" hidden></div><strong id="roundTitle">PAUSED</strong><p id="roundDetail"></p><button class="asc-btn primary" id="again">CONTINUE</button><button class="asc-btn" id="backLobby">LOBBY</button></div></div>
<div class="asc-worldline"><small>DIMENSION</small><strong id="worldName">JADE THUNDER TEMPLE</strong></div><div class="asc-power-info"><strong id="signatureName">CELESTIAL BURST</strong><span id="powerReadout">RUSH TO THE CLASH</span></div>
<div class="asc-duel-totals"><article><small>YOUR TOTAL TAPS</small><strong id="yourTaps">0</strong></article><article><small>RIVAL TOTAL TAPS</small><strong id="rivalTaps">0</strong></article></div>
<p class="asc-clash-instructions">Tap anywhere in your side of the arena when GO appears. Each winning clash earns one seal. No strikes, health bars or power advantages.</p>
<details class="asc-keys"><summary>Keyboard and controller</summary><p>Use Space or A to tap for player one. Enter or U taps for player two in local versus. On a controller, tap a face button. Holding a key or button does not repeat a tap.</p></details>
<p id="log" class="asc-log" role="status">Choose your fighter and begin.</p></section>
<div hidden><span id="xp">0</span><span id="level">1</span></div><footer class="asc-footer">ORIGINAL FIGHTERS · RICH BIZNESS</footer></div></main>`;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>{const e=app.querySelector<T>(s);if(!e)throw Error('Missing '+s);return e;};
const set=(s:string,t:string)=>{const e=$(s);if(e.textContent!==t)e.textContent=t;};
const renderer=createShinobiRenderer($<HTMLCanvasElement>('#battleCanvas'));
const modeSelect=$<HTMLSelectElement>('#mode'),rivalSelect=$<HTMLSelectElement>('#rival'),difficultySelect=$<HTMLSelectElement>('#difficulty');
rivalSelect.value=rival.key;
function key(){return uid?accountGameSaveKey(saveKey,uid):saveKey}
function checkpoint(){return {stage,wins,skillPoints,unlocked:[...unlocked],fighter:player.key,bestCombo,best,bestTapBurst,clashWins};}
function save(){writeArcadeSave(key(),checkpoint());}
function restore(){const s=readArcadeSave(key());stage=Math.max(1,bounded(s.stage,1,12));wins=bounded(s.wins,0);skillPoints=bounded(s.skillPoints,0);bestCombo=bounded(s.bestCombo,0);best=bounded(s.best,0);bestTapBurst=bounded(s.bestTapBurst,0);clashWins=bounded(s.clashWins,0);if(!uid){try{best=Math.max(best,bounded(localStorage.getItem('asc-best'),0))}catch{}}
 unlocked=new Set(Array.isArray(s.unlocked)?s.unlocked.filter(validSkill):[]);player=fighterFor(s.fighter);rival=SHINOBI[(SHINOBI.indexOf(player)+1)%SHINOBI.length]!;renderLobby();}
function renderLobby(){$('#roster').innerHTML=SHINOBI.map(f=>`<button class="asc-btn roster" data-fighter="${f.key}" aria-pressed="${player===f}" style="--skin:${f.palette[0]}"><i aria-hidden="true"></i><b>${f.name}</b><small>${f.title}</small><span>${f.technique}</span></button>`).join('');app.querySelectorAll<HTMLButtonElement>('[data-fighter]').forEach(b=>b.onclick=()=>{if(active)return;player=fighterFor(b.dataset.fighter);save();renderLobby();});set('#wins',String(wins));set('#best',bestTapBurst.toLocaleString());set('#stage',String(stage));renderSkills();}
const skills:[ProgressArt,string,string,number][]=[['power','POWER HALO','Wider glowing aura halo',2],['aura','PHANTOM TRAIL','Luminous trail during approach',2],['guard','COSMIC RING','Extra orb of energy around each power lock',3],['ultimate','SOVEREIGN SURGE','Brighter victory flare',5]];
function renderSkills(){set('#skillBalance',skillPoints+' SP');$('#skills').innerHTML=skills.map(([k,title,description,cost])=>`<div class="asc-skill"><div><strong>${title}</strong><small>${description}</small></div><button class="asc-btn" data-skill="${k}" data-cost="${cost}" ${unlocked.has(k)||skillPoints<cost?'disabled':''}>${unlocked.has(k)?'✓ LEARNED':cost+' SP'}</button></div>`).join('');app.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(b=>b.onclick=()=>{const item=skills.find(s=>s[0]===b.dataset.skill);if(!item||active||unlocked.has(item[0])||skillPoints<item[3])return;skillPoints-=item[3];unlocked.add(item[0]);save();renderSkills();});}
let observedClash=0,guestClashId=0,guestClashTaps=0,guestClashLast=-Infinity,clashSendTimer=0,guestSnapshotAt=0;
function clearClashInput(){clearTimeout(clashSendTimer);clashSendTimer=0;guestClashId=0;guestClashTaps=0;guestClashLast=-Infinity;observedClash=0;$('#clashPanel').hidden=true;$('#clashPanel').dataset.phase='idle';}
function clashTime(){return mode==='online'&&room?.seat===1?duel.time+Math.min(500,Math.max(0,performance.now()-guestSnapshotAt)):duel.time;}
function syncClash(){const c=duel.clash,panel=$('#clashPanel');if(!c){if(observedClash)clearClashInput();panel.hidden=true;panel.dataset.phase='idle';$('#fight').dataset.clashing='false';observedClash=0;return;}
 if(observedClash!==c.id){observedClash=c.id;guestClashId=c.id;guestClashTaps=c.taps[room?.seat??0];guestClashLast=-Infinity;}
 panel.hidden=false;$('#fight').dataset.clashing='true';const now=clashTime(),seat=room?.seat??0,ready=now>=c.readyAt&&now<c.deadline&&!paused&&active;
 const own=mode==='online'&&seat===1?Math.max(c.taps[1],guestClashTaps):c.taps[seat],other=c.taps[(1-seat) as Seat],total=own+other;
 set('#clashKind','POWER LOCK '+c.id);set('#clashClock',now<c.readyAt?'READY '+Math.ceil((c.readyAt-now)/1000):now<c.deadline?((c.deadline-now)/1000).toFixed(1)+'s':'RESOLVING');
 set('#clashSelf',(mode==='local'?'P1':'YOU')+' · '+own+(mode==='online'&&seat===1&&own>c.taps[1]?' ('+c.taps[1]+' synced)':''));set('#clashRival',(mode==='local'?'P2':'RIVAL')+' · '+other);const ratio=total?Math.max(5,Math.min(95,100*own/total)):50;$('#clashLeft').style.width=ratio+'%';$('#clashRight').style.width=(100-ratio)+'%';
 const lead=own-other,first=mode==='local'?'P1':'YOU',second=mode==='local'?'P2':'RIVAL';set('#clashLead',now<c.readyAt?'POWER LOCK FORMING':now>=c.deadline?'POWER LOCK SETTLING':lead===0?'DEAD EVEN':(lead>0?first:second)+' LEADS +'+Math.abs(lead));panel.dataset.lead=lead===0?'even':lead>0?'own':'rival';panel.style.setProperty('--own-aura',duel.actors[seat].fighter.palette[0]);panel.style.setProperty('--rival-aura',duel.actors[(1-seat) as Seat].fighter.palette[0]);
 set('#clashPrompt',now<c.readyAt?'GET READY — both sides tap on GO':now<c.deadline?'TAP TO OVERPOWER!':'Power clash settling…');
 const p1=$<HTMLButtonElement>('#clashTap'),p2=$<HTMLButtonElement>('#clashTap2');p1.disabled=!ready;p2.disabled=!ready;p2.hidden=mode!=='local';set('#clashTap',mode==='local'?'P1 TAP!':'TAP!');panel.dataset.clashId=String(c.id);panel.dataset.phase=now<c.readyAt?'ready':now<c.deadline?'tapping':'settling';panel.dataset.own=String(own);panel.dataset.rival=String(other);
}
function flushClashTaps(){clearTimeout(clashSendTimer);clashSendTimer=0;if(room?.seat!==1||!active||!guestClashId)return;void publish('clash-taps',{clashId:guestClashId,total:guestClashTaps});}
function clashTap(seat:Seat,eventTime=performance.now()){if(mode==='online'&&room?.seat===0)advanceOnlineHost();const c=duel.clash;if(!active||paused||!c)return false;const now=performance.now(),at=Number.isFinite(eventTime)?Math.max(now-500,Math.min(now,eventTime)):now,guest=mode==='online'&&room?.seat===1,t=clashTime()-(guest?now-at:0);if(t<c.readyAt||t>=c.deadline)return false;
 if(guest){if(guestClashId!==c.id||at-guestClashLast<CLASH_TAP_GAP||guestClashTaps>=CLASH_MAX_TAPS)return false;guestClashLast=at;guestClashTaps++;if(!clashSendTimer)clashSendTimer=window.setTimeout(flushClashTaps,115);}
 else if(!duel.tapClash(seat,c.id))return false;
 hud();flashTap(seat);return true;
}
const tapAnims:[Animation|null,Animation|null]=[null,null];function flashTap(seat:Seat){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const btn=$<HTMLButtonElement>(mode==='local'&&seat===1?'#clashTap2':'#clashTap');tapAnims[seat]?.cancel();tapAnims[seat]=btn.animate([{transform:'scale(.97)',filter:'brightness(1.22)'},{transform:'scale(1)',filter:'brightness(1)'}],{duration:160,easing:'ease-out'});}

for(const [id,seat] of [['#clashTap',0],['#clashTap2',1]] as const){const btn=$<HTMLButtonElement>(id);btn.onpointerdown=e=>{if(btn.disabled)return;e.preventDefault();clashTap(seat,e.timeStamp);};btn.onclick=e=>{if(e.detail===0&&!btn.disabled)clashTap(seat,e.timeStamp);};}
$('#clashPanel').onpointerdown=e=>{if(e.target instanceof HTMLElement&&e.target.closest('button'))return;const bounds=$('#clashPanel').getBoundingClientRect();if(clashTap(mode==='local'&&e.clientX>bounds.left+bounds.width/2?1:0,e.timeStamp))e.preventDefault();};
function sealDisplay(id:string,n:number){const node=$(id);if(node.dataset.count===String(n))return;node.dataset.count=String(n);node.innerHTML=Array.from({length:SEALS_TO_WIN},(_,i)=>'<i class="'+(i<n?'earned':'empty')+'" aria-hidden="true"></i>').join('');}
function hud(){const seat=room?.seat??0,other=(1-seat) as Seat,a=duel.actors[seat],b=duel.actors[other];set('#pName',a.fighter.name);set('#eName',b.fighter.name);sealDisplay('#pSeals',duel.seals[seat]);sealDisplay('#eSeals',duel.seals[other]);set('#pSealCount',duel.seals[seat]+' / 3 SEALS');set('#eSealCount',duel.seals[other]+' / 3 SEALS');set('#clock',String(duel.seconds));set('#fightCue',duel.cue);set('#clashRound','POWER LOCK '+Math.max(1,duel.clashSerial));set('#signatureName',a.fighter.technique);set('#worldName',realmFor(duel.stage,duel.clashSerial,duel.phase).realm.name);set('#powerReadout',duel.phase==='approach'?'RUSH TO CONTACT':duel.phase==='recoil'?'RESET · NEXT CLASH':duel.phase==='clash'?'OVERPOWER YOUR RIVAL':'DUEL COMPLETE');const live=duel.clash?.taps;set('#yourTaps',String(duel.totalTaps[seat]+(live?(mode==='online'&&seat===1?Math.max(live[1],guestClashTaps):live[seat]):0)));set('#rivalTaps',String(duel.totalTaps[other]+(live?.[other]??0)));
 const arena=$('#arena');arena.dataset.playerX=a.x.toFixed(2);arena.dataset.enemyX=b.x.toFixed(2);arena.dataset.phase=duel.phase;arena.dataset.ownSeals=String(duel.seals[seat]);arena.dataset.rivalSeals=String(duel.seals[other]);arena.dataset.clashRound=String(duel.clashSerial);syncClash();}
// Online host time must not depend on rendering cadence. Slow frames used to
// discard elapsed time and could leave a five-second lock running indefinitely.
let onlineClock=0,onlineLast=0,onlineDebt=0;
function stopOnlineClock(){clearInterval(onlineClock);onlineClock=0;onlineLast=0;onlineDebt=0;}
function advanceOnlineHost(now=performance.now()){
 if(disposed||!active||paused||mode!=='online'||room?.seat!==0)return;
 onlineDebt+=Math.max(0,now-onlineLast);onlineLast=now;
 const prior=duel.phase;
 // Bounded batches preserve fixed-step rules without dropping clock debt.
 for(let n=0;onlineDebt>=STEP&&n<120&&!duel.end;n++){duel.tick();onlineDebt-=STEP;}
 if(duel.end){finish(false);return;}
 if(prior!==duel.phase){hud();void sendSnapshot(true);}else void sendSnapshot(false);
}
function startOnlineClock(){stopOnlineClock();if(mode!=='online'||room?.seat!==0)return;onlineLast=performance.now();onlineClock=window.setInterval(advanceOnlineHost,40);}
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let renderBudget=16;
let resultFrame=0;function stopResult(){if(resultFrame)cancelAnimationFrame(resultFrame);resultFrame=0;}
function animateResult(){stopResult();if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const began=performance.now(),start=duel.time,current=duel;let lastFrame=0;const tick=(t:number)=>{if(disposed||active||duel!==current||$('#fight').hidden)return;const elapsed=Math.min(1100,t-began);if(t-lastFrame>=16||elapsed>=1100){renderer.draw(current,start+elapsed);lastFrame=t;}if(elapsed<1100)resultFrame=requestAnimationFrame(tick);else resultFrame=0;};resultFrame=requestAnimationFrame(tick);}
function showFight(){stopResult();clearClashInput();app.dataset.gameplayActive='true';$('#lobby').hidden=true;$('#fight').hidden=false;$('#roundScreen').hidden=true;$('#pause').hidden=mode==='online';active=true;paused=false;ended=false;document.body.classList.add('asc-playing');window.scrollTo(0,0);last=0;accumulator=0;lastPaint=0;lastHud=0;renderBudget=16;set('#fightMode',mode==='local'?'LOCAL POWER DUEL':mode.toUpperCase());set('#stageLabel',mode==='campaign'||mode==='boss'?'STAGE '+stage:'FIRST TO 3');set('#log','Win three power locks to claim the duel.');hud();renderer.resize();renderer.draw(duel);startOnlineClock();schedule();}
function start(){if(disposed||active||modeSelect.value==='online'||room){if(modeSelect.value==='online'){set('#roomState','Create or join an invite room below.');$('#dojo').scrollIntoView({block:'center'});}return;}
 mode=modeSelect.value as Mode;difficulty=Number(difficultySelect.value);rival=mode==='local'?fighterFor(rivalSelect.value):SHINOBI[(SHINOBI.indexOf(player)+stage)%SHINOBI.length]!;duel=new ShinobiDuel(player,rival,mode,difficulty,stage,unlocked);
 epoch++;startAt=Date.now();if(mode==='campaign'||mode==='boss')cloudGame.begin(uid,{mode,stage,contract:'aura-tap-only-v4'});showFight();}
function schedule(){if(!frame&&!disposed&&active&&!paused)frame=requestAnimationFrame(loop);}
function loop(now:number){frame=0;if(disposed||!active||paused)return;const delta=last?Math.min(100,now-last):0;last=now;
 pollGamepad();if(mode!=='online'){accumulator+=delta;let count=0;while(accumulator>=STEP&&count++<6){duel.tick();accumulator-=STEP;}}
 // Input and authoritative time take precedence over decorative canvas work.
 const minimum=reduceMotion.matches?80:mode==='online'?33:16;
 if(now-lastPaint>=Math.max(minimum,renderBudget)||!lastPaint){const presentation=duel.clash&&mode==='online'&&room?.seat===1?[duel.clash.taps[0],Math.max(duel.clash.taps[1],guestClashTaps)] as const:undefined;const began=performance.now();renderer.draw(duel,duel.clash?clashTime():duel.time,presentation);const cost=performance.now()-began;renderBudget=Math.max(16,Math.min(120,Math.max(cost*2.5,renderBudget*.86)));lastPaint=now;}
 if(now-lastHud>=48||!lastHud){hud();lastHud=now;}
 if(duel.end){finish(false);return;}schedule();}
function clearInputs(){previousPad=[[],[]];}
function lobby(){stopOnlineClock();stopResult();clearClashInput();clearInputs();active=false;paused=false;ended=true;app.dataset.gameplayActive='false';document.body.classList.remove('asc-playing');cancelAnimationFrame(frame);frame=0;$('#fight').hidden=true;$('#lobby').hidden=false;$('#roundScreen').hidden=true;renderLobby();window.scrollTo(0,0);}
function finish(forfeit:boolean){if(ended||!active)return;stopOnlineClock();duel.clash=null;clearClashInput();ended=true;paused=false;clearInputs();active=false;app.dataset.gameplayActive='false';cancelAnimationFrame(frame);frame=0;
 if(mode==='online'){if(room?.seat===0){if(forfeit){duel.end=true;duel.winner=1;duel.phase='complete';duel.cue='FORFEIT';}void sendSnapshot(true);}else if(forfeit)void publish('forfeit',{});}
 const seat=room?.seat??0,won=!forfeit&&duel.winner===seat,progress=mode==='campaign'||mode==='boss';
 const points=forfeit?0:duel.seals[0]*300+duel.totalTaps[0]*5+(won?900:0);
 if(progress&&!forfeit){if(won){wins++;skillPoints+=stage%2===0?2:1;stage=Math.min(12,stage+1);}best=Math.max(best,points);bestTapBurst=Math.max(bestTapBurst,duel.bestTaps[0]);clashWins+=duel.seals[0];save();const serial=epoch;void cloudGame.complete(points,mode,won?'won':duel.winner===null?'completed':'defeat',checkpoint(),{durationSeconds:Math.round((Date.now()-startAt)/1000)}).then(status=>{if(!disposed&&epoch===serial)set('#log',status==='synced'?'CLOUD SAVED':status==='unconfirmed'?'CLOUD UNCONFIRMED':'LOCAL SAVE');});}
 else if(progress&&forfeit){void cloudGame.complete(0,mode,'abandoned',{}, {durationSeconds:Math.round((Date.now()-startAt)/1000)});}
 hud();renderer.draw(duel);const round=$('#roundScreen');round.hidden=false;round.dataset.result=forfeit?'forfeit':duel.winner===null?'draw':'victory';const sigil=$('#roundSigil');sigil.hidden=forfeit||duel.winner===null;const winningSeals=duel.winner===null?0:duel.seals[duel.winner];sigil.innerHTML=Array.from({length:SEALS_TO_WIN},(_,i)=>'<i class="'+(i<winningSeals?'earned':'empty')+'"></i>').join('');if(!forfeit)animateResult();set('#roundTitle',forfeit?'DUEL ENDED':duel.winner===null?'DRAW':mode==='local'?'P'+(duel.winner+1)+' WINS':won?'VICTORY':'RIVAL WINS');set('#roundDetail',duel.seals.join(' – ')+' SEALS · '+(progress&&!forfeit?points.toLocaleString()+' SCORE · '+skillPoints+' SP':'UNRANKED · NO XP'));set('#again',mode==='online'?'LOBBY':won&&progress?'NEXT STAGE':'REMATCH');$('#again').focus({preventScroll:true});}
function togglePause(){if(!active||mode==='online')return;if(paused){paused=false;$('#roundScreen').hidden=true;app.dataset.gameplayActive='true';last=0;set('#pause','PAUSE');schedule();return;}
 paused=true;clearInputs();cancelAnimationFrame(frame);frame=0;app.dataset.gameplayActive='false';set('#pause','RESUME');$('#roundScreen').hidden=false;$('#roundScreen').dataset.result='paused';$('#roundSigil').hidden=true;set('#roundTitle','PAUSED');set('#roundDetail','Your power duel is held.');set('#again','RESUME');}
function shortcut(e:KeyboardEvent){if(!active||paused||!duel.clash)return;const k=e.key.toLowerCase();if(![' ','enter','a','u'].includes(k))return;e.preventDefault();if(!e.repeat)clashTap(mode==='local'&&(k==='enter'||k==='u')?1:0);}
window.addEventListener('keydown',shortcut);window.addEventListener('blur',clearInputs);document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();if(active&&mode!=='online'&&!paused)togglePause();}});
let previousPad:[boolean[],boolean[]]=[[],[]];function pollGamepad(){if(disposed||!active||paused)return;const pads=navigator.getGamepads?.();for(const seat of [0,1] as const){if(seat===1&&mode!=='local')continue;const pad=pads?.[seat];if(!pad){previousPad[seat]=[];continue;}for(let i=0;i<4;i++){const pressed=Boolean(pad.buttons[i]?.pressed);if(pressed&&!previousPad[seat][i]&&duel.clash)clashTap(seat);previousPad[seat][i]=pressed;}}}
modeSelect.onchange=()=>{$('#rivalPick').hidden=modeSelect.value!=='local';set('#start',modeSelect.value==='online'?'OPEN INVITE DOJO':'START CLASH');};$('#start').onclick=start;$('#pause').onclick=togglePause;$('#resign').onclick=()=>{if(mode==='online'){finish(true);return;}if(active)finish(true);lobby();};$('#backLobby').onclick=()=>{if(mode==='online')void closeRoom();else if(active)finish(true);lobby();};$('#again').onclick=()=>{if(paused){togglePause();return;}if(mode==='online'){void closeRoom();lobby();return;}lobby();start();};
// Existing room membership is the access boundary. A host owns this private,
// unranked simulation; a guest sends intent, never client-computed seals, results or rewards.
type Room={id:string;code:string;host:string;seat:Seat;generation:number;guest:string|null;match:string;lastGuest:number;lastHost:number;lastHeard:number;openedAt:string;polling:boolean};
let room:Room|null=null,roomEpoch=0,channel:ReturnType<typeof supabase.channel>|null=null,roomBusy=false,sendAt=0,sendingSnapshot=false,nextMove=0,sendTail:Promise<unknown>=Promise.resolve(),watchdog=0;
const codeField=$<HTMLInputElement>('#roomCode');
const roomControls=()=>{for(const id of ['#createRoom','#joinRoom'])$<HTMLButtonElement>(id).disabled=roomBusy||Boolean(room);$('#leaveRoom').hidden=!room;};
const message=(t:string)=>{set('#roomState',t);if(mode==='online'&&active)set('#log',t);};
async function publish(kind:string,payload:Record<string,unknown>){const current=room,owner=uid;if(!current||!owner||disposed)return false;
 const move=++nextMove;if(move>2147483647)return false;
 const job=sendTail.catch(()=>undefined).then(async()=>{if(disposed||room!==current||uid!==owner)return false;
  const {error}=await supabase.from('game_moves').insert({room_id:current.id,game_key:GAME_SLUG,user_id:owner,move_number:move,move_data:{v:4,kind,match:current.match,...payload},turn:current.seat===0?'host':'guest',metadata:{contract:'aura-shinobi-tap-v4'}});
  if(error){if(room===current)message('Connection interrupted. Waiting for room recovery.');return false;}return room===current;}).catch(()=>{if(room===current)message('Connection interrupted. Waiting for room recovery.');return false;});sendTail=job;return job;}
function viewState(){return {time:duel.time,end:duel.end,winner:duel.winner,cue:duel.cue,stage:duel.stage,phase:duel.phase,clashSerial:duel.clashSerial,seals:duel.seals,totalTaps:duel.totalTaps,bestTaps:duel.bestTaps,lastResult:duel.lastResult,clash:duel.clash,actors:duel.actors.map(a=>({fighter:a.fighter.key,x:a.x,y:a.y,facing:a.facing,pose:a.pose})),effects:duel.effects.slice(-8)};}
async function sendSnapshot(force:boolean){const current=room;if(!current||current.seat!==0||(!active&&!force)||!current.match)return;if(sendingSnapshot){if(force)void sendTail.finally(()=>{if(room===current)void sendSnapshot(true);});return;}const now=Date.now();if(!force&&now-sendAt<350)return;sendAt=now;sendingSnapshot=true;try{await publish('state',{state:viewState()});}finally{sendingSnapshot=false;}}
const number=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max?n:null;
function receiveSnapshot(raw:any){if(!raw||!Array.isArray(raw.actors)||raw.actors.length!==2||number(raw.time,0,100000)===null||typeof raw.end!=='boolean'||![null,0,1].includes(raw.winner)||typeof raw.cue!=='string'||!['approach','clash','recoil','complete'].includes(raw.phase)||!Number.isInteger(raw.clashSerial)||number(raw.clashSerial,0,25)===null||![null,0,1].includes(raw.lastResult))return false;
 const pair=(v:unknown,max:number):v is [number,number]=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&number(n,0,max)!==null);
 if(!pair(raw.seals,SEALS_TO_WIN)||!pair(raw.totalTaps,2000)||!pair(raw.bestTaps,CLASH_MAX_TAPS))return false;
 const actors=raw.actors;if(actors.some((a:any)=>!SHINOBI.some(f=>f.key===a?.fighter)||number(a.x,7,93)===null||number(a.y,0,65)===null||![1,-1].includes(a.facing)||!['idle','dash','clash','surge','retreat'].includes(a.pose)))return false;
 let clash:Clash|null=null;const c=raw.clash;
 if(c){if(!Number.isInteger(c.id)||c.id!==raw.clashSerial||c.kind!=='body'||number(c.readyAt,0,100000)===null||c.deadline!==c.readyAt+CLASH_LENGTH||number(c.settleAt,c.deadline,c.deadline+1000)===null||number(c.center,7,93)===null||!pair(c.taps,CLASH_MAX_TAPS))return false;
 clash={id:c.id,kind:'body',readyAt:c.readyAt,deadline:c.deadline,settleAt:c.settleAt,taps:[c.taps[0],c.taps[1]],center:c.center,lastTap:[-1000,-1000],aiNext:0};}
 if((raw.phase==='clash')!==Boolean(clash)||raw.end&&raw.phase!=='complete')return false;
 if(!active){mode='online';duel=new ShinobiDuel(fighterFor(actors[0].fighter),fighterFor(actors[1].fighter),'online',2,1);showFight();}
 duel.time=raw.time;guestSnapshotAt=performance.now();duel.end=raw.end;duel.winner=raw.winner;duel.cue=raw.cue.slice(0,70);duel.phase=raw.phase as Phase;duel.clashSerial=raw.clashSerial;duel.seals=[raw.seals[0],raw.seals[1]];duel.totalTaps=[raw.totalTaps[0],raw.totalTaps[1]];duel.bestTaps=[raw.bestTaps[0],raw.bestTaps[1]];duel.lastResult=raw.lastResult;duel.clash=clash;
 for(const [i,n] of actors.entries()){const a=duel.actors[i as Seat];a.fighter=fighterFor(n.fighter);for(const key of ['x','y','facing','pose'] as const)(a as any)[key]=n[key];}
 duel.effects=Array.isArray(raw.effects)?raw.effects.filter((e:any)=>e&&['seal','draw'].includes(e.kind)&&[0,1].includes(e.seat)&&number(e.x,7,93)!==null&&number(e.y,0,65)!==null&&number(e.at,0,100000)!==null&&[1,-1].includes(e.dir)).slice(-8):[];
 hud();if(duel.end)finish(false);else schedule();return true;}
async function receive(row:any,current:Room){if(room!==current||!row||row.room_id!==current.id||row.game_key!==GAME_SLUG||row.user_id===uid||!Number.isSafeInteger(row.move_number)||row.move_data?.v!==4)return;
 const data=row.move_data,from=String(row.user_id),seq=row.move_number as number;
 if(current.seat===0){
  if(data.kind==='hello'&&current.guest===from&&active&&seq>current.lastGuest){current.lastGuest=seq;void sendSnapshot(true);return;}
  if(data.kind==='hello'&&(!current.guest||current.guest===from)&&!active&&!ended){
   const {data:members,error}=await supabase.from('game_room_members').select('user_id,role,status').eq('room_id',current.id).eq('user_id',from).maybeSingle();
   if(room!==current||error||!members||!['player','guest'].includes(String(members.role))||!['active','ready'].includes(String(members.status))||active)return;
   current.guest=from;current.lastGuest=seq;current.match=crypto.randomUUID();current.lastHeard=Date.now();mode='online';duel=new ShinobiDuel(player,fighterFor(data.fighter),'online',2,1);showFight();message('Invite duel connected.');void sendSnapshot(true);return;
  }
  if(from!==current.guest||data.match!==current.match||seq<=current.lastGuest||!active)return;
  current.lastGuest=seq;current.lastHeard=Date.now();
  if(data.kind==='clash-taps'&&Number.isInteger(data.clashId)&&Number.isInteger(data.total))duel.acceptGuestClash(data.clashId,data.total);
  if(data.kind==='forfeit'){duel.end=true;duel.winner=0;duel.phase='complete';duel.cue='RIVAL LEFT';finish(false);}
 }else if(from===current.host&&data.kind==='state'&&typeof data.match==='string'&&data.match.length<=80&&seq>current.lastHost){
   if(current.match&&data.match!==current.match&&active)return;if(ended&&current.match===data.match)return;current.lastHost=seq;current.match=data.match;current.lastHeard=Date.now();receiveSnapshot(data.state);
 }
}
async function openRoom(op:'create'|'join'){if(!authReady||!uid){message('Tap In required for invite online play.');return;}if(roomBusy||room||active)return;const generation=++roomEpoch,owner=uid;roomBusy=true;roomControls();message('Connecting to invite dojo…');
 try{const result=op==='create'?await createGameRoom(GAME_SLUG,{maxPlayers:2,roomType:'private',gameState:{contract:'aura-shinobi-tap-v4'}}):await joinGameRoom(GAME_SLUG,codeField.value.trim().toUpperCase(),{metadata:{contract:'aura-shinobi-tap-v4'}});
  if(disposed||uid!==owner||generation!==roomEpoch)return;
  const raw=result.room;if(typeof raw.id!=='string'||typeof raw.room_code!=='string'||typeof raw.host_user_id!=='string'||raw.game_key!==GAME_SLUG)throw Error('Invalid room');
  if(raw.max_players!==2||(raw.game_state as any)?.contract!=='aura-shinobi-tap-v4'){await leaveGameRoom(GAME_SLUG);throw Error('Older room version. Create a fresh clash invite.');}
  const {data:recent,error:moveError}=await supabase.from('game_moves').select('move_number').eq('room_id',raw.id).eq('user_id',owner).order('move_number',{ascending:false}).limit(1);if(disposed||uid!==owner||generation!==roomEpoch)return;if(moveError)throw Error('Cannot verify room move sequence.');nextMove=bounded(recent?.[0]?.move_number,0,2147483646);sendTail=Promise.resolve();
  const current:Room={id:raw.id,code:raw.room_code,host:raw.host_user_id,seat:raw.host_user_id===owner?0:1,generation,guest:null,match:'',lastGuest:0,lastHost:0,lastHeard:Date.now(),openedAt:new Date(Date.now()-3000).toISOString(),polling:false};room=current;ended=false;modeSelect.value='online';modeSelect.onchange?.(new Event('change'));codeField.value=current.code;roomControls();
  channel=trackGameRealtimeChannel(supabase.channel('aura-shinobi:'+current.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:'room_id=eq.'+current.id},p=>void receive(p.new,current)));
  if(current.seat===1)void publish('hello',{fighter:player.key});
  channel.subscribe(status=>{if(room!==current)return;if(status==='SUBSCRIBED'){message(current.seat===0?'ROOM '+current.code+' · waiting for rival':'Connected. Waiting for host.');if(current.seat===1)void publish('hello',{fighter:player.key});}else message('Connection recovering…');});
  clearInterval(watchdog);let helloAt=0;watchdog=window.setInterval(()=>{if(room!==current)return;void pollRoom(current);if(current.seat===1){if(active){if(Date.now()-current.lastHeard>6000)message('Host connection lost. Round state is not confirmed.');}else if(!ended&&!current.match&&Date.now()-helloAt>1800){helloAt=Date.now();void publish('hello',{fighter:player.key});}}},450);
 }catch(e){if(generation===roomEpoch){if(!room)void leaveGameRoom(GAME_SLUG).catch(()=>undefined);message(e instanceof Error?e.message:'Invite room unavailable.');}}
 finally{if(generation===roomEpoch){roomBusy=false;roomControls();}}}
async function pollRoom(current:Room){if(room!==current||current.polling||disposed)return;current.polling=true;
 try{let query=supabase.from('game_moves').select('room_id,game_key,user_id,move_number,move_data,created_at').eq('room_id',current.id).eq('game_key',GAME_SLUG).gte('created_at',current.openedAt);
  if(current.seat===1)query=query.eq('user_id',current.host).gt('move_number',current.lastHost);else if(current.guest)query=query.eq('user_id',current.guest).gt('move_number',current.lastGuest);else query=query.neq('user_id',current.host);
  const {data,error}=await query.order('move_number',{ascending:true}).limit(100);if(room!==current||error)return;
  for(const row of data??[]){if(room!==current)break;await receive(row,current);}
 }catch{}finally{current.polling=false;}
}
async function closeRoom(){stopOnlineClock();clearClashInput();const current=room;room=null;roomEpoch++;roomBusy=false;clearInterval(watchdog);if(channel){const old=channel;channel=null;void releaseGameRealtimeChannel(old).catch(()=>undefined);}roomControls();if(current)try{await leaveGameRoom(GAME_SLUG);}catch{}message(uid?'Choose Create or Join to enter a invite dojo.':'Tap In required.');}
$('#createRoom').onclick=()=>void openRoom('create');$('#joinRoom').onclick=()=>void openRoom('join');$('#leaveRoom').onclick=()=>void closeRoom();
async function stats(owner:string|null,generation:number){try{const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);if(disposed||uid!==owner||generation!==epoch)return;$('#leaders').innerHTML=(s??[]).map((x:any,i:number)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Fighter')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="asc-log">No scores yet.</p>';
 if(!owner)return;const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',owner).maybeSingle();if(disposed||uid!==owner||generation!==epoch||active||!p)return;
 const progress=p.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress:{};const inventory=p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory)?p.inventory:{};
 stage=Math.max(stage,bounded(progress.stage,1,12));for(const k of Array.isArray(inventory.unlocked)?inventory.unlocked:[])if(validSkill(k))unlocked.add(k);if(!Object.keys(readArcadeSave(key())).length)skillPoints=bounded(inventory.skill_points,0);save();renderLobby();
 }catch{if(uid===owner&&!disposed)set('#leaders','Scores unavailable offline.');}}
restore();roomControls();
const unsubscribe=subscribeAuth(state=>{if(!state.ready)return;const owner=state.user?.id??null;if(authReady&&owner===uid)return;const changed=authReady&&uid!==owner;authReady=true;uid=owner;epoch++;if(changed){clearInputs();if(active)lobby();void closeRoom();}if(!active)restore();set('#net',owner?'SIGNED IN':'OFFLINE');message(owner?'Create or join a invite dojo.':'Tap In required for invite play.');void stats(owner,epoch);});
window.addEventListener('pagehide',()=>{disposed=true;epoch++;roomEpoch++;cancelAnimationFrame(frame);stopOnlineClock();stopResult();clearInterval(watchdog);clearClashInput();clearInputs();unsubscribe();renderer.dispose();if(channel)void releaseGameRealtimeChannel(channel).catch(()=>undefined);},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
