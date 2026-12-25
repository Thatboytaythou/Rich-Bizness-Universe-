import {createSmokeInvite} from './smoke-burst-invite';
import {bindFightButtons,createFighterCombat,ignoreFightShortcut,signatureFor,techniqueFor,STRIKES,type Strike} from './fighter-combat';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('smoke-burst-arena');let disposed=false,matchEpoch=0;
const bounded=(value:unknown,fallback:number,max=100000000)=>{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):fallback;};
const readBest=(key:string)=>{try{return bounded(localStorage.getItem(key),0);}catch{return 0;}};
import { supabase } from '../../core/supabase/client';
import './smoke-burst-arena.css';
import './fighter-combat.css';

type Fighter={key:string;name:string;title:string;hp:number;meter:number;speed:number;power:number;burst:string};
const GAME_ID='2a220995-fdf0-4caa-8ba9-a3ee018f686e';
const GAME_SLUG='smoke-burst-arena';
const GAME_OWNER='smoke-burst-arena-v5';
const roster:Fighter[]=[
 {key:'cloud-prince',name:'CLOUD PRINCE',title:'Royal Vapor',hp:118,meter:120,speed:11,power:12,burst:'Crown Tempest'},
 {key:'mist-reaper',name:'MIST REAPER',title:'Silent Executioner',hp:100,meter:145,speed:14,power:10,burst:'Void Cyclone'},
 {key:'golden-smoke',name:'GOLDEN SMOKE',title:'Empire Brawler',hp:135,meter:100,speed:8,power:15,burst:'Fortune Detonation'},
 {key:'storm-daughter',name:'STORM DAUGHTER',title:'Sky Breaker',hp:108,meter:135,speed:13,power:11,burst:'Thunder Cloud'}
];
function fighterAt(index:number):Fighter{const f=roster[index];if(!f)throw Error('Invalid fighter roster index');return f;}
let player=fighterAt(0),enemy=fighterAt(1),mode='campaign',difficulty=2,arenaIndex=0,chapter=1,wins=0,hp=100,enemyHp=100,meter=100,enemyMeter=100,combo=0,bestCombo=0,score=0,seconds=99,running=false,guarding=false,enemyGuard=false,airborne=false,enemyAirborne=false,timer=0,aiTimer=0,hazardTimer=0,user:any=null,profile:any=null,room:any=null,channel:any=null,started=Date.now(),upgradePoints=0,unlocked=new Set<string>();
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const app:HTMLElement=mount;
if(app.dataset.gameOwner&&app.dataset.gameOwner!==GAME_OWNER)throw new Error(`Game mount already owned by ${app.dataset.gameOwner}`);
app.dataset.gameOwner=GAME_OWNER;
app.innerHTML=`<main class="sba-shell"><div class="sba-wrap"><header class="sba-top"><a href="/gaming">← GAMING</a><div class="sba-brand"><small>RICH BIZNESS ELITE GAME 08 / 28</small><h1>SMOKE BURST ARENA</h1></div><span class="sba-status" id="net">OFFLINE READY</span></header><section class="sba-hero"><div><small class="sba-kicker">AERIAL COMBAT • DESTRUCTIBLE HAZARDS • CAMPAIGN • LOCAL • REALTIME • OFFLINE</small><h2>BREAK<br>THE SKY.</h2><p>Advanced controllable arena fighting with four original fighters, air combos, smoke powers, dynamic hazards, boss phases, arena rotation, progression, ranked multiplayer and persistent Rich XP.</p></div><div class="sba-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>CHAPTER</small><strong id="chapter">1</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article></div></section><section class="sba-card rb-invite-entry" id="smokeInviteEntry"><div><b>DUEL A FRIEND</b><p>Two real players. Private code. Unranked.</p></div><button type="button" class="sba-btn primary" id="openSmokeInvite">INVITE MATCH</button></section><section class="sba-grid"><div class="sba-stage rb-fight-stage" id="fightStage" tabindex="-1"><div class="sba-hud"><div class="sba-fighter"><strong id="pName">CLOUD PRINCE</strong><div class="sba-bar"><i id="pHp"></i></div><div class="sba-bar sba-meter"><i id="pMeter"></i></div></div><div class="sba-clock" id="clock">99</div><div class="sba-fighter enemy"><strong id="eName">MIST REAPER</strong><div class="sba-bar"><i id="eHp"></i></div><div class="sba-bar sba-meter"><i id="eMeter"></i></div></div></div><div class="sba-arena rb-fight-arena" id="arena"><div class="sba-cloud c1"></div><div class="sba-cloud c2"></div><div class="sba-player" id="player"><div class="sba-aura"></div><div class="sba-head"></div><div class="sba-body"></div><i class="rb-fight-arm back" aria-hidden="true"></i><i class="rb-fight-arm front" aria-hidden="true"></i><i class="rb-fight-boot back" aria-hidden="true"></i><i class="rb-fight-boot front" aria-hidden="true"></i></div><div class="sba-enemy" id="enemy"><div class="sba-aura"></div><div class="sba-head"></div><div class="sba-body"></div><i class="rb-fight-arm back" aria-hidden="true"></i><i class="rb-fight-arm front" aria-hidden="true"></i><i class="rb-fight-boot back" aria-hidden="true"></i><i class="rb-fight-boot front" aria-hidden="true"></i></div></div><p id="fightCue" class="rb-fight-readout" role="status">Start a match to enter the arena.</p><p class="rb-fight-command"><strong id="signatureName"></strong><strong id="techniqueName"></strong><span id="fighterGuard"></span><span id="comboRoute">Light → Light → Heavy launches · Jump + light follows up</span></p><div class="sba-controls" role="group" aria-label="Fighter controls"><button class="sba-btn" data-action="move-left">LEFT</button><button class="sba-btn" data-action="move-right">RIGHT</button><button class="sba-btn" data-action="jump">JUMP</button><button class="sba-btn" data-action="dash">DASH</button><button class="sba-btn" data-action="backstep">BACKSTEP</button><button class="sba-btn" data-action="sidestep">SIDESTEP</button><button class="sba-btn" data-action="technique">TECHNIQUE</button><button class="sba-btn" data-action="light">STRIKE</button><button class="sba-btn" data-action="heavy">HEAVY</button><button class="sba-btn" data-action="guard">GUARD</button><button class="sba-btn primary" data-action="burst">BURST</button></div><div class="rb-fight-training" id="fightTraining" hidden><label>Practice opponent <select id="fightDummy" class="sba-select"><option value="idle">Stand still</option><option value="guard">Guard drill</option><option value="react">Sparring drill</option></select></label><button id="exitTraining" class="sba-btn">END PRACTICE</button></div><p id="fightHelp" class="rb-fight-help">Get close for melee. Guard on the opponent’s gold flash. A/D move · W jump · Shift dash · Q sidestep · Z backstep · E technique · F light · G heavy · S guard · H burst.<span hidden id="p2Keys"> Player two: J/L move · I jump · Y dash · M sidestep · N backstep · . technique · U light · O heavy · K guard · P burst.</span></p></div><aside class="sba-side"><section class="sba-card"><h3>ARENA COMMAND</h3><select class="sba-select" id="mode"><option value="campaign">CAMPAIGN</option><option value="boss">BOSS PHASES</option><option value="local">LOCAL VERSUS</option><option value="training">TRAINING LAB</option><option value="online">ONLINE RANKED</option></select><select class="sba-select" id="difficulty"><option value="1">ROOKIE AI</option><option value="2" selected>ELITE AI</option><option value="3">BOSS AI</option></select><select class="sba-select" id="arenaSelect"><option value="0">SKY TEMPLE</option><option value="1">NEON ROOFTOP</option><option value="2">GOLD VAULT</option></select><button class="sba-btn primary" id="start">START BATTLE</button><p class="sba-log" id="log">Choose your fighter and enter the arena.</p></section><section class="sba-card"><h3>FIGHTER ROSTER</h3><div class="sba-roster" id="roster"></div></section><section class="sba-card"><h3>SMOKE TECH TREE</h3><div id="upgrades"></div></section><section class="sba-card"><h3>REALTIME ARENA</h3><input class="sba-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="sba-roster"><button class="sba-btn primary" id="createRoom">CREATE</button><button class="sba-btn" id="joinRoom">JOIN</button></div><p class="sba-log" id="roomState">Tap In required for ranked rooms.</p></section><section class="sba-card"><h3>ELITE LEADERBOARD</h3><div class="sba-leaders" id="leaders"></div></section></aside></section><footer class="sba-footer">SMOKE BURST ARENA v1.0 • ORIGINAL FIGHTERS • AIR COMBOS • SUPABASE REALTIME</footer></div></main>`;
const $=<T extends HTMLElement>(s:string)=>app.querySelector<T>(s)!;
const clamp=(n:number,a=0,b=100)=>Math.max(a,Math.min(b,n));
function renderRoster(){ $('#roster').innerHTML=roster.map(f=>`<button class="sba-btn ${player.key===f.key?'active':''}" data-fighter="${f.key}">${f.name}<br><small>${f.title}</small></button>`).join('');app.querySelectorAll<HTMLButtonElement>('[data-fighter]').forEach(b=>b.onclick=()=>{if(running)return;player=roster.find(f=>f.key===b.dataset.fighter)||fighterAt(0);enemy=fighterAt((roster.indexOf(player)+chapter)%roster.length);renderRoster();syncHud();}); }
function renderUpgrades(){const list:[string,string,number][]=[['armor','SMOKE ARMOR',2],['meter','BURST CAPACITY',2],['air','AERIAL CHAIN',3],['finisher','OMEGA BURST',5]];$('#upgrades').innerHTML=list.map(([k,n,c])=>`<div class="sba-upgrade"><div><b>${n}</b><small>${unlocked.has(k)?'UNLOCKED':`${c} POINTS`}</small></div><button class="sba-btn" data-upgrade="${k}" data-cost="${c}" ${unlocked.has(k)?'disabled':''}>${unlocked.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="sba-log">Upgrade points: <b>${upgradePoints}</b></p>`;app.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(b=>b.onclick=()=>{const cost=Number(b.dataset.cost);if(upgradePoints<cost)return toast('NOT ENOUGH POINTS');upgradePoints-=cost;unlocked.add(b.dataset.upgrade!);saveLocal();renderUpgrades();});}
function syncHud(){hp=clamp(hp,0,player.hp+20);enemyHp=clamp(enemyHp,0,enemy.hp+chapter*12);meter=clamp(meter,0,player.meter+25);enemyMeter=clamp(enemyMeter,0,enemy.meter+20);$('#pName').textContent=player.name;$('#eName').textContent=enemy.name;const sig=signatureFor(player.key),title=player.burst+(mode==='online'?'':' · '+sig.label+' · '+sig.cost+' meter');if($('#signatureName').textContent!==title)$('#signatureName').textContent=title; const skill=techniqueFor(player.key), tech=skill.name+' · '+skill.role+' · '+skill.cost+' meter';if($('#techniqueName').textContent!==tech)$('#techniqueName').textContent=tech;
 const guardLine='Guard P1 '+combat.guardRoom(0)+'% · P2 '+combat.guardRoom(1)+'%';
 if($('#fighterGuard').textContent!==guardLine)$('#fighterGuard').textContent=guardLine;const pa=$('#player'),ea=$('#enemy');if(pa.dataset.fighterSkin!==player.key)pa.dataset.fighterSkin=player.key;if(ea.dataset.fighterSkin!==enemy.key)ea.dataset.fighterSkin=enemy.key;$('#pHp').style.width=`${hp/(player.hp+(unlocked.has('armor')?14:0))*100}%`;$('#eHp').style.width=`${enemyHp/(enemy.hp+(mode==='boss'?chapter*18:0))*100}%`;$('#pMeter').style.width=`${meter/(player.meter+(unlocked.has('meter')?20:0))*100}%`;$('#eMeter').style.width=`${enemyMeter/enemy.meter*100}%`;$('#clock').textContent=String(seconds);$('#chapter').textContent=String(chapter);$('#best').textContent=String(Math.max(score,readBest('sba-best')));$('#wins').textContent=String(wins);}
function toast(t:string){const e=document.createElement('div');e.className='sba-toast';e.textContent=t;app.append(e);setTimeout(()=>e.remove(),1300)}
function applyArena(){const a=$('#arena');a.style.background=arenaIndex===1?'radial-gradient(circle at 50% 20%,rgba(247,201,72,.2),transparent 26%),linear-gradient(#091223 0 48%,#07090f 48%)':arenaIndex===2?'radial-gradient(circle at 50% 20%,rgba(255,225,120,.25),transparent 28%),linear-gradient(#281d08 0 48%,#090704 48%)':'radial-gradient(circle at 50% 20%,rgba(255,235,151,.2),transparent 28%),linear-gradient(#102418 0 48%,#071008 48%)';}
const combat=createFighterCombat($('#arena'),[$('#player'),$('#enemy')]);
const guardTime:[number,number]=[0,0];
function cue(text:string){if($('#fightCue').textContent!==text)$('#fightCue').textContent=text}
function clearEffects(recenter=true){
 combat.reset(recenter);guardTime.fill(0);
 for(const id of ['#player','#enemy']){
  const el=$(id);delete el.dataset.guard;el.classList.remove('sba-jump','sba-hit','sba-attack');
 }
 $('#arena').querySelectorAll('.sba-hazard').forEach(el=>el.remove());
}
function reset(){if(disposed)return;matchEpoch++;clearEffects();hp=player.hp+(unlocked.has('armor')?14:0);enemy=fighterAt((roster.indexOf(player)+chapter)%roster.length);enemyHp=enemy.hp+(mode==='boss'?chapter*18:0);meter=player.meter+(unlocked.has('meter')?20:0);enemyMeter=enemy.meter;combo=0;seconds=99;guarding=false;enemyGuard=false;airborne=false;enemyAirborne=false;running=true;app.dataset.gameplayActive='true';$('#p2Keys').hidden=mode!=='local';$('#comboRoute').hidden=mode==='online';app.querySelectorAll<HTMLElement>('[data-action=dash],[data-action=sidestep],[data-action=backstep],[data-action=technique],#techniqueName,#fighterGuard').forEach(el=>{el.hidden=mode==='online';});
 $('#fightTraining').hidden=mode!=='training';
 cue(mode==='training'?'Training Lab: no XP, records, or timer. Try sidestepping a linear hit.':'Fight! Move into range or wait for a windup.');started=Date.now();score=0;if(mode!=='training')cloudGame.begin(user?.id);applyArena();syncHud();clearInterval(timer);clearInterval(aiTimer);clearInterval(hazardTimer);timer=window.setInterval(()=>{if(mode!=='training')seconds--;meter=clamp(meter+1,0,player.meter+25);enemyMeter=clamp(enemyMeter+1,0,enemy.meter+20);syncHud();if(seconds<=0)void finish(hp>=enemyHp)},1000);if(mode!=='local'&&mode!=='training')aiTimer=window.setInterval(enemyAI,Math.max(390,1050-difficulty*190));if(mode==='training')aiTimer=window.setInterval(trainingAI,670);if(mode!=='local'&&mode!=='training')hazardTimer=window.setInterval(spawnHazard,arenaIndex===2?2200:3300);$('#log').textContent=`CHAPTER ${chapter} • ${mode.toUpperCase()} • ${['SKY TEMPLE','NEON ROOFTOP','GOLD VAULT'][arenaIndex]}`;}
function move(side:number,enemyMove=false){combat.move(enemyMove?1:0,side);if(mode==='online'&&room&&!enemyMove)void sendMove(side<0?'move-left':'move-right');}
function jump(enemyJump=false){if(enemyJump?enemyAirborne:airborne)return;if(enemyJump)enemyAirborne=true;else airborne=true;const el=$(enemyJump?'#enemy':'#player');el.classList.add('sba-jump');combat.later(()=>{el.classList.remove('sba-jump');if(enemyJump)enemyAirborne=false;else airborne=false},520);if(mode==='online'&&room&&!enemyJump)void sendMove('jump');}
function animate(sel:string,cls:string){const e=$(sel);e.classList.remove(cls);void e.offsetWidth;e.classList.add(cls);combat.later(()=>e.classList.remove(cls),280)}
function damage(base:number,toEnemy=true,perfect=false,breaker=false){const guarded=toEnemy?enemyGuard:guarding;const reduction=guarded?(perfect?.12:breaker?.58:.28):1;const final=Math.max(1,Math.round(base*reduction*(Math.random()*.22+.9)));if(toEnemy)enemyHp-=final;else hp-=final;if(!guarded)animate(toEnemy?'#enemy':'#player','sba-hit');syncHud();if(enemyHp<=0||hp<=0)void finish(enemyHp<=0);}
function action(kind:string,fromEnemy=false){
 if(!running)return;
 const slot=fromEnemy?1:0,defender=fromEnemy?0:1,localRules=mode!=='online';
 if(mode==='training'&&kind==='guard'&&fromEnemy&&$<HTMLSelectElement>('#fightDummy').value==='guard'&&enemyGuard)return;
 if(localRules&&combat.airborne(slot))return;
 if(kind==='sidestep'||kind==='backstep'){
  if(!localRules)return;
  const cost=kind==='sidestep'?10:5;
  if((fromEnemy?enemyMeter:meter)<cost){if(!fromEnemy)cue('Not enough meter to evade.');return}
  if(!combat.step(slot,kind))return;
  if(fromEnemy)enemyMeter-=cost;else meter-=cost;syncHud();
  if(!fromEnemy||mode==='local')cue(kind==='sidestep'?'Sidestep: slips linear strikes. Sweeps still track.':'Backstep: disengage and punish short-range misses.');
  return;
 }
 if(kind==='dash'){
  if(!localRules)return;
  if((fromEnemy?enemyMeter:meter)<8){if(!fromEnemy)cue('Dash needs 8 meter.');return}
  if(!combat.dash(slot))return;
  if(fromEnemy)enemyMeter-=8;else meter-=8;syncHud();
  cue(fromEnemy?'Opponent dashed in.':'Dash in! Follow with a strike.');return;
 }
 if(kind==='move-left'||kind==='move-right'||kind==='jump'){
  if(localRules&&!combat.ready(slot))return;
  if(kind==='jump')return jump(fromEnemy);
  return move(kind==='move-left'?-7:7,fromEnemy);
 }
 if(kind==='guard'){
  if(localRules&&!combat.guard(slot))return;
  const actor=$(fromEnemy?'#enemy':'#player');actor.dataset.guard='true';
  guardTime[slot]=performance.now();
  if(fromEnemy)enemyGuard=true;else guarding=true;
  if(!fromEnemy||mode==='local')cue(fromEnemy?'Player two is guarding.':'Guard up. Catch the hit, then strike back.');
  combat.later(()=>{delete actor.dataset.guard;if(fromEnemy)enemyGuard=false;else guarding=false;},520);
  return;
 }
 const strike:Strike|undefined=kind==='burst'?'super':kind==='technique'&&localRules?'technique':kind==='light'||kind==='heavy'?kind:undefined;
 if(!strike||(localRules&&!combat.ready(slot)))return;
 const a=fromEnemy?enemy:player,signature=signatureFor(a.key),tech=techniqueFor(a.key);
 const advanced=localRules?combat.route(slot,strike):{launcher:false,counter:false};
 const frame=strike==='super'&&localRules?signature:strike==='technique'?tech:advanced.counter?{lead:135,recovery:330,reach:30}:
  advanced.launcher?{lead:220,recovery:205,reach:STRIKES.heavy.reach}:STRIKES[strike];
 const cost=strike==='super'?(localRules?signature.cost:40):strike==='technique'?tech.cost:strike==='heavy'?12:0;
 if((fromEnemy?enemyMeter:meter)<cost){if(!fromEnemy)cue('Not enough meter. Use light attacks while it refills.');return}
 const label=strike==='super'?a.burst:strike==='technique'?tech.name:advanced.counter?'Counter strike':advanced.launcher?'Launcher':strike==='heavy'?'Heavy strike':'Light strike';
 const resolve=()=>{
  if(!running||disposed||(localRules&&combat.airborne(slot)))return;
  let base=strike==='technique'?tech.damage+a.power*.35:strike==='light'?7+a.power*.45:strike==='heavy'?14+a.power*.8:24+a.power+(!fromEnemy&&unlocked.has('finisher')?16:0);
  const airAttack=$(fromEnemy?'#enemy':'#player').classList.contains('sba-jump');
  const juggled=localRules&&combat.airborne(defender);
  const airTarget=$(fromEnemy?'#player':'#enemy').classList.contains('sba-jump');
  const tracks=strike==='technique'&&tech.tracks;
  if(localRules&&combat.evading(defender)&&!tracks){
   combat.resetChain(slot);if(!fromEnemy){combo=0;syncHud()}
   cue(fromEnemy?'Sidestep evaded the attack. Counter now.':'Opponent sidestepped. Use a tracking technique.');
   return;
  }
  if(localRules&&(combat.distance()>frame.reach||((juggled||airTarget)&&!airAttack&&strike!=='super'&&!(strike==='technique'&&tech.lifts)&&(juggled||strike==='light')))){
   combat.resetChain(slot);
   if(!fromEnemy){combo=0;cue(juggled?'Jump to follow the launch.':airTarget&&strike==='light'?'Miss: opponent jumped.':'Out of reach. Step in before striking.');syncHud()}
   else cue('Opponent missed. Counter now.');
   return;
  }
  if(localRules&&strike==='super'){
   base+=signature.bonus;
   if(signature.style==='rush')combat.move(slot,(fromEnemy?-1:1)*Math.max(0,combat.distance()-12));
  }
  if(localRules&&strike==='technique'&&tech.style==='slide')combat.move(slot,(fromEnemy?-1:1)*Math.max(0,combat.distance()-11));
  const blocked=!juggled&&(fromEnemy?guarding:enemyGuard);
  const perfect=localRules&&blocked&&performance.now()-guardTime[defender]<=170;
  if(perfect)combat.earnCounter(defender);
  const breaker=localRules&&(strike==='super'&&signature.style==='breaker'||strike==='technique'&&tech.style==='crush');
  const guardBreak=localRules&&blocked&&!perfect&&combat.strain(defender,
   strike==='technique'?tech.pressure:breaker?55:strike==='super'?36:strike==='heavy'?32:16);
  if(localRules&&(!blocked||guardBreak))combat.interrupt(defender,guardBreak?530:strike==='light'?115:210,guardBreak);
  if(guardBreak)delete $(fromEnemy?'#player':'#enemy').dataset.guard;
  if(advanced.counter)base+=7;
  const launched=(advanced.launcher&&!airTarget||localRules&&strike==='technique'&&tech.lifts)&&!blocked&&!juggled;
  if(launched)combat.launch(defender);
  if(juggled&&airAttack&&!blocked)base+=4;
  if(localRules&&blocked)combat.resetChain(slot);
  const chain=localRules&&!blocked?combat.recordHit(slot,strike,launched,juggled&&airAttack):0;
  if(!fromEnemy){
   if(localRules)combo=chain;else if(strike==='light')combo++;
   if(airAttack&&unlocked.has('air'))base+=8;
   if(mode!=='training'){bestCombo=Math.max(bestCombo,combo);score+=Math.round(base*Math.max(1,combo));}
  }
  animate(fromEnemy?'#enemy':'#player','sba-attack');
  combat.impact(defender,blocked?'block':strike==='super'?'super':'hit');
  if(guardBreak)cue('Guard shattered. Punish the opening.');
  else if(perfect)cue('Perfect guard! Heavy now for a fast counter.');
  else if(blocked)cue(breaker?'Guard breaker landed through the block.':'Blocked. Chip damage only.');
  else if(launched)cue('Launched! Jump and strike to juggle.');
  else if(juggled&&airAttack)cue('Air follow-up · '+chain+' hits.');
  else if(!fromEnemy&&localRules&&strike==='light'&&chain===2)cue('2 hits. Heavy now to launch.');
  else cue(fromEnemy?'Opponent landed '+label.toLowerCase()+'.':label+' landed.');
  damage(base,!fromEnemy,perfect,breaker||guardBreak);
  if(guardBreak){if(fromEnemy)guarding=false;else enemyGuard=false;}
 };
 if(localRules){
  if(!combat.strike(slot,strike,resolve,frame,strike==='technique'?tech.style:strike))return;
  if(advanced.counter)combat.spendCounter(slot);
  if(fromEnemy)enemyGuard=false;else guarding=false;delete $(fromEnemy?'#enemy':'#player').dataset.guard;
  cue((fromEnemy?'Incoming: ':'')+label+(strike==='light'?'':' winding up.'));
  if(strike==='super'&&signature.style==='projectile')combat.later(()=>{if(combat.winding(slot))combat.bolt(slot,170);},frame.lead-170);
 }
 if(fromEnemy)enemyMeter-=cost;else meter-=cost;
 syncHud();
 if(!localRules){resolve();if(room&&!fromEnemy)void sendMove(kind);}
}
function trainingAI(){
 if(!running||mode!=='training')return;
 const drill=$<HTMLSelectElement>('#fightDummy').value;
 if(drill==='guard')action('guard',true);
 else if(drill==='react'){
  if(combat.distance()>26)action('move-left',true);
  else action('heavy',true);
 }
}
function enemyAI(){if(!running)return;if(mode!=='online'&&combat.distance()>20){
 const spec=signatureFor(enemy.key);
 if(enemyMeter>=spec.cost&&combat.distance()<=spec.reach&&Math.random()<(difficulty===3?.27:.12))action('burst',true);
 else action('move-left',true);
 return;
}
 const tech=techniqueFor(enemy.key);
 if(mode!=='online'&&enemyMeter>=tech.cost&&combat.distance()<=tech.reach&&Math.random()<(combat.evading(0)&&tech.tracks?.74:.18))return action('technique',true);
 const r=Math.random();if(hp<35&&enemyMeter>=40&&r>.38)return action('burst',true);if(r<.12)return action('jump',true);if(r<.24)return action('guard',true);if(r<.5)return action('light',true);if(r<.76)return action('heavy',true);return action(Math.random()>.5?'move-left':'move-right',true);}
function spawnHazard(){if(!running)return;const h=document.createElement('i');h.className='sba-hazard';h.style.left='-8%';$('#arena').append(h);(()=>{const epoch=matchEpoch;setTimeout(()=>{if(!disposed&&epoch===matchEpoch&&running){const p=$('#player').getBoundingClientRect(),r=h.getBoundingClientRect();if(r.right>p.left&&r.left<p.right&&r.bottom>p.top)damage(8,false);}h.remove()},2800)})();}
async function finish(won:boolean){if(!running)return;if(mode==='training'){reset();cue('Drill reset. No scores or XP saved.');return;}running=false;clearEffects(false);app.dataset.gameplayActive='false';cue(won?'Match won.':'Match lost. Start another round to retry.');clearInterval(timer);clearInterval(aiTimer);clearInterval(hazardTimer);const points=Math.max(180,score+(won?1000:280)+chapter*140+bestCombo*40);if(won){wins++;upgradePoints+=chapter%2===0?2:1;if(mode==='campaign'||mode==='boss')chapter=Math.min(18,chapter+1)}else combo=0;try{localStorage.setItem('sba-best',String(Math.max(points,readBest('sba-best'))));}catch{}$('#log').textContent=`${won?'VICTORY':'DEFEAT'} • ${points.toLocaleString()} SCORE`;toast(won?'SMOKE VICTORY':'ARENA DEFEAT');saveLocal();renderUpgrades();syncHud();if(user)await persist(points,won);}
async function persist(points:number,won:boolean){const epoch=matchEpoch;const status=await cloudGame.complete(points,mode,won?'won':'defeat',{chapter,wins,upgradePoints,unlocked:[...unlocked],fighter:player.key,bestCombo,arenaIndex});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await loadStats();}}
function saveLocal(){writeArcadeSave('rb-smoke-burst-arena',{chapter,wins,upgradePoints,unlocked:[...unlocked],fighter:player.key,bestCombo,arenaIndex})}
function restore(){try{const s=JSON.parse(localStorage.getItem('rb-smoke-burst-arena')||'{}');chapter=Math.max(1,bounded(s.chapter,1,18));wins=bounded(s.wins,0,100000000);upgradePoints=bounded(s.upgradePoints,0,100000000);unlocked=new Set<string>(Array.isArray(s.unlocked)?s.unlocked.filter((k:unknown)=>typeof k==='string'):[]);bestCombo=bounded(s.bestCombo,0,100000000);arenaIndex=bounded(s.arenaIndex,0,2);player=roster.find(f=>f.key===s.fighter)||fighterAt(0)}catch{}renderRoster();renderUpgrades();syncHud();}
async function loadStats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Fighter')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="sba-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('xp,current_level,best_score').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=String(Number(p?.xp||0));$('#chapter').textContent=String(chapter);$('#best').textContent=String(Math.max(Number(p?.best_score||0),readBest('sba-best')));}}
async function createRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data:r,error}=await supabase.from('game_rooms').insert({game_key:GAME_SLUG,room_code:code,host_user_id:user.id,room_name:`Smoke Arena ${code}`,mode:'ranked',status:'open',max_players:2,metadata:{arenaIndex}}).select().single();if(error||!r)return $('#roomState').textContent='Room creation failed.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'host',status:'active'});room={...r,role:'host'};mode='online';($('#mode') as HTMLSelectElement).value='online';($('#roomCode') as HTMLInputElement).value=code;$('#roomState').textContent=`ROOM ${code} READY`;subscribe();reset();}
async function joinRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=($('#roomCode') as HTMLInputElement).value.trim().toUpperCase();const {data:r}=await supabase.from('game_rooms').select('*').eq('room_code',code).eq('game_key',GAME_SLUG).maybeSingle();if(!r)return $('#roomState').textContent='Room not found.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'guest',status:'active'});room={...r,role:'guest'};mode='online';($('#mode') as HTMLSelectElement).value='online';$('#roomState').textContent=`JOINED ${code}`;subscribe();reset();}
function subscribe(){if(channel)void supabase.removeChannel(channel);channel=supabase.channel(`smoke-burst:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${room.id}`},(p:any)=>{if(p.new.user_id!==user?.id)action(p.new.move_data?.action||'light',true)}).subscribe(s=>$('#net').textContent=s==='SUBSCRIBED'?'REALTIME READY':'SYNCING');}
async function sendMove(kind:string){if(!room||!user)return;await supabase.from('game_moves').insert({room_id:room.id,game_key:GAME_SLUG,user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:Date.now(),move_data:{action:kind,score,hp,meter},turn:room.role,metadata:{fighter:player.key,arenaIndex}})}
async function boot(){restore();const {data:{user:u}}=await supabase.auth.getUser();user=u;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=p;$('#net').textContent='SIGNED IN'}await loadStats();}
const invite=createSmokeInvite($('.sba-wrap'),{
 identity:async()=>{const {data,error}=await supabase.auth.getUser();return error?null:data.user?.id??null;},
 fighter:()=>player.key,
 onOpen:()=>{
  if(running){cue('Finish the current round or end practice before opening an invite.');return false;}
  $('.sba-hero').hidden=true;$('.sba-grid').hidden=true;$('#smokeInviteEntry').hidden=true;return true;
 },
 onActive:active=>{const next=String(active);if(app.dataset.gameplayActive!==next)app.dataset.gameplayActive=next;},
 onClose:()=>{$('.sba-hero').hidden=false;$('.sba-grid').hidden=false;$('#smokeInviteEntry').hidden=false;if(!disposed)$('#openSmokeInvite').focus();}
});
$('#openSmokeInvite').onclick=()=>void invite.open();
const inviteQuery=new URLSearchParams(location.search);
if(inviteQuery.get('mode')==='invite')void invite.open(inviteQuery.get('code')??'');
bindFightButtons(app,action);
$('#exitTraining').onclick=()=>{if(!running||mode!=='training')return;running=false;matchEpoch++;clearEffects();clearInterval(timer);clearInterval(aiTimer);clearInterval(hazardTimer);app.dataset.gameplayActive='false';$('#fightTraining').hidden=true;cue('Training ended. Nothing was recorded.');};
$('#start').onclick=()=>{mode=($('#mode') as HTMLSelectElement).value;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);arenaIndex=Number(($('#arenaSelect') as HTMLSelectElement).value);reset();const stage=$('#fightStage');stage.focus({preventScroll:true});stage.scrollIntoView({block:'start',behavior:'instant'});};$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();window.addEventListener('keydown',e=>{if(!running||invite.isOpen()||ignoreFightShortcut(e))return;const p1:Record<string,string>={a:'move-left',d:'move-right',w:'jump',Shift:'dash',q:'sidestep',z:'backstep',e:'technique',s:'guard',f:'light',g:'heavy',h:'burst',ArrowLeft:'move-left',ArrowRight:'move-right',ArrowUp:'jump'};const p2:Record<string,string>={j:'move-left',l:'move-right',i:'jump',y:'dash',m:'sidestep',n:'backstep','.':'technique',k:'guard',u:'light',o:'heavy',p:'burst'};const act=mode==='local'?(p1[e.key]||p2[e.key]):p1[e.key];if(act){e.preventDefault();action(act,mode==='local'&&Boolean(p2[e.key]))}});window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;running=false;invite.hide();clearEffects();clearInterval(timer);clearInterval(aiTimer);clearInterval(hazardTimer);if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});void boot();
