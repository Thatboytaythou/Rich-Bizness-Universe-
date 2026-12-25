import {bindFightButtons,createFighterCombat,ignoreFightShortcut,signatureFor,techniqueFor,STRIKES,type Strike} from './fighter-combat';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('hero-villain-showdown');let disposed=false,matchEpoch=0;
const bounded=(value:unknown,fallback:number,max=100000000)=>{const n=Number(value);return Number.isFinite(n)?Math.max(0,Math.min(max,Math.floor(n))):fallback;};
const readBest=(key:string)=>{try{return bounded(localStorage.getItem(key),0);}catch{return 0;}};
import { supabase } from '../../core/supabase/client';
import './hero-villain-showdown.css';
import './fighter-combat.css';
import './hero-villain-enhanced.css';
import {heroFigure,heroCity} from './hero-villain-art';

type Fighter={key:string;name:string;side:'hero'|'villain';hp:number;power:number;speed:number;energy:number;ultimate:string};
const GAME_ID='d92a4e2e-065d-4ec6-8df7-e03f37ae8da7';
const GAME_SLUG='hero-villain-showdown';
const GAME_OWNER='hero-villain-showdown-v5';
const POWERS:Record<string,{name:string;cost:number;lead:number;recovery:number;reach:number;damage:number;track:boolean;style:string}>={
 'gold-sentinel':{name:'Solar Wave',cost:26,lead:260,recovery:400,reach:64,damage:24,track:false,style:'solar'},
 'storm-heir':{name:'Thunder Lance',cost:22,lead:190,recovery:380,reach:76,damage:19,track:false,style:'storm'},
 'void-tyrant':{name:'Gravity Rupture',cost:30,lead:330,recovery:480,reach:42,damage:29,track:true,style:'void'},
 'smoke-wraith':{name:'Phantom Rush',cost:24,lead:220,recovery:420,reach:52,damage:23,track:false,style:'smoke'}
};
const flight:[boolean,boolean]=[false,false];let paused=false,stickTimer=0,stickAxis=0,stickPointer:number|null=null;
const roster:Fighter[]=[
 {key:'gold-sentinel',name:'GOLD SENTINEL',side:'hero',hp:128,power:13,speed:9,energy:120,ultimate:'Solar Dominion'},
 {key:'storm-heir',name:'STORM HEIR',side:'hero',hp:108,power:11,speed:14,energy:140,ultimate:'Skybreaker Nova'},
 {key:'void-tyrant',name:'VOID TYRANT',side:'villain',hp:136,power:15,speed:8,energy:110,ultimate:'Black Crown Collapse'},
 {key:'smoke-wraith',name:'SMOKE WRAITH',side:'villain',hp:102,power:10,speed:15,energy:150,ultimate:'Phantom Ruin'}
];
function fighterAt(index:number):Fighter{const f=roster[index];if(!f)throw Error('Invalid fighter roster index');return f;}
let player=fighterAt(0),enemy=fighterAt(2),mode='campaign',difficulty=2,chapter=1,wins=0,hp=100,ehp=100,energy=100,eenergy=100,combo=0,bestCombo=0,score=0,seconds=99,running=false,guard=false,eguard=false,timer=0,ai=0,hazard=0,user:any=null,profile:any=null,room:any=null,channel:any=null,started=Date.now(),upgradePoints=0,unlocked=new Set<string>();
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const app:HTMLElement=mount;
if(app.dataset.gameOwner&&app.dataset.gameOwner!==GAME_OWNER)throw new Error(`Duplicate game owner: ${app.dataset.gameOwner}`);
app.dataset.gameOwner=GAME_OWNER;
app.innerHTML=`<main class="hvs-shell"><div class="hvs-wrap"><header class="hvs-top"><a href="/hero-villain-showdown.html">← EVOLUTION RPG</a><div class="hvs-brand"><small>RICH BIZNESS ELITE GAME 09 / 28</small><h1>HERO VILLAIN SHOWDOWN</h1></div><span class="hvs-status" id="net">OFFLINE READY</span></header><section class="hvs-hero"><div><small class="hvs-kicker">TEAM CAMPAIGN • AERIAL COMBAT • CITY HAZARDS • LOCAL • REALTIME • OFFLINE</small><h2>CHOOSE<br>YOUR SIDE.</h2><p>Four original champions. Control the rooftop, fly over danger, unleash distinct powers and master close-range combos.</p></div><div class="hvs-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>CHAPTER</small><strong id="chapter">1</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article></div></section><section class="hvs-grid"><div class="hvs-stage rb-fight-stage" id="fightStage" tabindex="-1"><div class="hvs-hud"><div class="hvs-fighter"><strong id="pName"></strong><div class="hvs-bar"><i id="pHp"></i></div><div class="hvs-bar hvs-power"><i id="pEnergy"></i></div></div><div class="hvs-clock" id="clock">99</div><div class="hvs-fighter enemy"><strong id="eName"></strong><div class="hvs-bar"><i id="eHp"></i></div><div class="hvs-bar hvs-power"><i id="eEnergy"></i></div></div></div><div class="hvs-arena rb-fight-arena" id="arena">${heroCity()}<div class="hvs-district"><small>RICH CITY / SECTOR IX</small><b>SKYLINE ARENA</b></div><div id="heroWarning" class="hvs-warning" hidden></div><div class="hvs-player" id="player"><i class="hvs-aura"></i><i class="hvs-head"></i><i class="hvs-body"></i><i class="rb-fight-arm back" aria-hidden="true"></i><i class="rb-fight-arm front" aria-hidden="true"></i><i class="rb-fight-boot back" aria-hidden="true"></i><i class="rb-fight-boot front" aria-hidden="true"></i></div><div class="hvs-enemy" id="enemy"><i class="hvs-aura"></i><i class="hvs-head"></i><i class="hvs-body"></i><i class="rb-fight-arm back" aria-hidden="true"></i><i class="rb-fight-arm front" aria-hidden="true"></i><i class="rb-fight-boot back" aria-hidden="true"></i><i class="rb-fight-boot front" aria-hidden="true"></i></div></div><p id="fightCue" class="rb-fight-readout" role="status">Start a match to enter the arena.</p><p class="rb-fight-command"><strong id="signatureName"></strong><strong id="techniqueName"></strong><span id="fighterGuard"></span><span id="comboRoute">Light → Light → Heavy launches · Jump + light follows up</span></p><div class="hvs-stick-row"><div id="heroStick" class="hvs-stick" role="group" aria-label="Drag to move left or right"><i></i><span></span></div><div><small>MOBILITY</small><b>DRAG TO MOVE</b><span>Flight + dash + sidestep</span></div></div><div class="hvs-controls" role="group" aria-label="Fighter controls"><button class="hvs-btn" data-action="left">LEFT</button><button class="hvs-btn" data-action="right">RIGHT</button><button class="hvs-btn" data-action="jump">JUMP</button><button class="hvs-btn" data-action="dash">DASH</button><button class="hvs-btn" data-action="backstep">BACKSTEP</button><button class="hvs-btn" data-action="sidestep">SIDESTEP</button><button class="hvs-btn" data-action="technique">TECHNIQUE</button><button class="hvs-btn" data-action="light">LIGHT</button><button class="hvs-btn" data-action="heavy">HEAVY</button><button class="hvs-btn" data-action="guard">GUARD</button><button class="hvs-btn hvs-flight" data-action="flight" aria-pressed="false">FLIGHT</button><button class="hvs-btn hvs-power-button" data-action="power">POWER ART</button><button class="hvs-btn primary" data-action="ultimate">ULTIMATE</button></div><div class="rb-fight-training" id="fightTraining" hidden><label>Practice opponent <select id="fightDummy" class="hvs-select"><option value="idle">Stand still</option><option value="guard">Guard drill</option><option value="react">Sparring drill</option></select></label><button id="exitTraining" class="hvs-btn">END PRACTICE</button></div><div class="hvs-transport"><button id="heroPause" class="hvs-btn" disabled>PAUSE</button><button id="heroExit" class="hvs-btn" disabled>EXIT MATCH</button></div><p id="fightHelp" class="rb-fight-help">Get close for melee. Guard on the opponent’s gold flash. A/D move · W jump · Shift dash · Q sidestep · Z backstep · E technique · T fly · Y power art · F light · G heavy · H guard · R ultimate.<span hidden id="p2Keys"> Player two: Arrows move/jump · U fly · P power · O dash · M sidestep · N backstep · . technique · J light · K heavy · L guard · I ultimate.</span></p></div><aside class="hvs-side"><section class="hvs-card"><h3>SHOWDOWN COMMAND</h3><select class="hvs-select" id="mode"><option value="campaign">BRANCHING CAMPAIGN</option><option value="survival">SURVIVAL WAVES</option><option value="local">LOCAL VERSUS</option><option value="training">TRAINING LAB</option><option value="online">ONLINE ROOM (LEGACY)</option></select><select class="hvs-select" id="difficulty"><option value="1">ROOKIE AI</option><option value="2" selected>ELITE AI</option><option value="3">BOSS AI</option></select><button class="hvs-btn primary" id="start">START SHOWDOWN</button><p class="hvs-log" id="log">Choose your fighter and your side.</p></section><section class="hvs-card"><h3>CHARACTER ROSTER</h3><div class="hvs-roster" id="roster"></div></section><section class="hvs-card"><h3>POWER GRID</h3><div id="upgrades"></div></section><section class="hvs-card"><h3>REALTIME CITY</h3><input class="hvs-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="hvs-roster"><button class="hvs-btn primary" id="createRoom">CREATE</button><button class="hvs-btn" id="joinRoom">JOIN</button></div><p class="hvs-log" id="roomState">Tap In required for legacy rooms.</p></section><section class="hvs-card"><h3>ELITE LEADERBOARD</h3><div class="hvs-leaders" id="leaders"></div></section></aside></section><footer class="hvs-footer">HERO VILLAIN SHOWDOWN • SKYLINE EDITION • ORIGINAL CHARACTERS • CAMPAIGN SAVE • SUPABASE REALTIME</footer></div></main>`;
const $=<T extends HTMLElement>(s:string)=>app.querySelector<T>(s)!;const clamp=(n:number,a=0,b=100)=>Math.max(a,Math.min(b,n));
function toast(t:string){const e=document.createElement('div');e.className='hvs-toast';e.textContent=t;app.append(e);setTimeout(()=>e.remove(),1300)}
function renderRoster(){$('#roster').innerHTML=roster.map(f=>`<button class="hvs-btn ${player.key===f.key?'active':''}" data-fighter="${f.key}">${f.name}<br><small>${f.side.toUpperCase()}</small></button>`).join('');app.querySelectorAll<HTMLButtonElement>('[data-fighter]').forEach(b=>b.onclick=()=>{if(running)return;player=roster.find(f=>f.key===b.dataset.fighter)||fighterAt(0);enemy=roster.find(f=>f.side!==player.side)||fighterAt(2);renderRoster();sync();});}
function renderUpgrades(){const list:[string,string,number][]=[['armor','LEGEND ARMOR',2],['energy','POWER CAPACITY',2],['air','AERIAL MASTER',3],['ultimate','OMEGA FINISHER',5]];$('#upgrades').innerHTML=list.map(([k,n,c])=>`<div class="hvs-upgrade"><div><b>${n}</b><small>${unlocked.has(k)?'UNLOCKED':`${c} POINTS`}</small></div><button class="hvs-btn" data-upgrade="${k}" data-cost="${c}" ${unlocked.has(k)?'disabled':''}>${unlocked.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="hvs-log">Upgrade points: <b>${upgradePoints}</b></p>`;app.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach(b=>b.onclick=()=>{const c=Number(b.dataset.cost);if(upgradePoints<c)return toast('NOT ENOUGH POINTS');upgradePoints-=c;unlocked.add(b.dataset.upgrade!);saveLocal();renderUpgrades();});}
function sync(){const maxHp=player.hp+(unlocked.has('armor')?16:0),emax=enemy.hp+(mode==='survival'?chapter*10:0),maxE=player.energy+(unlocked.has('energy')?24:0);hp=clamp(hp,0,maxHp);ehp=clamp(ehp,0,emax);energy=clamp(energy,0,maxE);eenergy=clamp(eenergy,0,enemy.energy);$('#pName').textContent=player.name;$('#eName').textContent=enemy.name;const sig=signatureFor(player.key),title=player.ultimate+(mode==='online'?'':' · '+sig.label+' · '+sig.cost+' meter');if($('#signatureName').textContent!==title)$('#signatureName').textContent=title; const skill=techniqueFor(player.key), tech=skill.name+' · '+skill.role+' · '+skill.cost+' meter';if($('#techniqueName').textContent!==tech)$('#techniqueName').textContent=tech;
 const guardLine='Guard P1 '+combat.guardRoom(0)+'% · P2 '+combat.guardRoom(1)+'%';
 if($('#fighterGuard').textContent!==guardLine)$('#fighterGuard').textContent=guardLine;const pa=$('#player'),ea=$('#enemy');if(pa.dataset.fighterSkin!==player.key){pa.dataset.fighterSkin=player.key;pa.querySelector('.hvs-figure')?.remove();pa.insertAdjacentHTML('beforeend',heroFigure(player.key,'hvs-p'));}if(ea.dataset.fighterSkin!==enemy.key){ea.dataset.fighterSkin=enemy.key;ea.querySelector('.hvs-figure')?.remove();ea.insertAdjacentHTML('beforeend',heroFigure(enemy.key,'hvs-e'));}const power=POWERS[player.key]!;const powerButton=$<HTMLButtonElement>('[data-action=power]');powerButton.textContent=power.name+' '+power.cost;powerButton.disabled=energy<power.cost||!running||mode==='online';const flightButton=$<HTMLButtonElement>('[data-action=flight]');flightButton.setAttribute('aria-pressed',String(flight[0]));flightButton.textContent=flight[0]?'LAND':'FLIGHT';flightButton.disabled=!running||mode==='online'||(!flight[0]&&energy<8);$<HTMLButtonElement>('#heroPause').disabled=mode==='online'||(!running&&!paused);$<HTMLButtonElement>('#heroPause').textContent=paused?'RESUME':'PAUSE';$<HTMLButtonElement>('#heroExit').disabled=mode==='online'||(!running&&!paused);$('#pHp').style.width=`${hp/maxHp*100}%`;$('#eHp').style.width=`${ehp/emax*100}%`;$('#pEnergy').style.width=`${energy/maxE*100}%`;$('#eEnergy').style.width=`${eenergy/enemy.energy*100}%`;$('#clock').textContent=String(seconds);$('#chapter').textContent=String(chapter);$('#best').textContent=String(Math.max(score,readBest('hvs-best')));$('#wins').textContent=String(wins);}
const combat=createFighterCombat($('#arena'),[$('#player'),$('#enemy')]);
const guardTime:[number,number]=[0,0];
function cue(text:string){if($('#fightCue').textContent!==text)$('#fightCue').textContent=text}
function clearEffects(recenter=true){
 releaseStick();combat.reset(recenter);guardTime.fill(0);flight.fill(false);
 for(const id of ['#player','#enemy']){
  const el=$(id);delete el.dataset.guard;delete el.dataset.heroFlight;el.classList.remove('hvs-air','hvs-hit','hvs-attack');
 }
 $('#arena').querySelectorAll('.hvs-hazard,[data-hero-fx]').forEach(el=>el.remove());$('#heroWarning').hidden=true;
}
function reset(){if(disposed)return;matchEpoch++;paused=false;clearEffects();hp=player.hp+(unlocked.has('armor')?16:0);enemy=roster.find(f=>f.side!==player.side&&f.key!==enemy.key)||roster.find(f=>f.side!==player.side)!;ehp=enemy.hp+(mode==='survival'?chapter*10:0);energy=player.energy+(unlocked.has('energy')?24:0);eenergy=enemy.energy;combo=0;seconds=99;guard=eguard=false;running=true;app.dataset.gameplayActive='true';$('#p2Keys').hidden=mode!=='local';$('#comboRoute').hidden=mode==='online';app.querySelectorAll<HTMLElement>('[data-action=dash],[data-action=sidestep],[data-action=backstep],[data-action=technique],[data-action=flight],[data-action=power],#techniqueName,#fighterGuard').forEach(el=>{el.hidden=mode==='online';});
 $('#fightTraining').hidden=mode!=='training';
 cue(mode==='training'?'Training Lab: no XP, records, or timer. Try sidestepping a linear hit.':'Fight! Move into range or wait for a windup.');started=Date.now();score=0;if(mode!=='training')cloudGame.begin(user?.id);sync();startTimers();$('#log').textContent=`CHAPTER ${chapter} • ${mode.toUpperCase()} • ${player.side.toUpperCase()} PATH`;}
function stopTimers(){clearInterval(timer);clearInterval(ai);clearInterval(hazard);}
function startTimers(){stopTimers();timer=window.setInterval(()=>{if(!running)return;if(mode!=='training')seconds--;energy=clamp(energy+(flight[0]?-5:1),0,player.energy+24);eenergy=clamp(eenergy+(flight[1]?-5:1),0,enemy.energy);if(flight[0]&&energy===0)setFlight(0,false);if(flight[1]&&eenergy===0)setFlight(1,false);sync();if(seconds<=0)void finish(hp>=ehp)},1000);if(mode!=='local'&&mode!=='training'&&mode!=='online')ai=window.setInterval(enemyAI,Math.max(380,1020-difficulty*180));if(mode==='training')ai=window.setInterval(trainingAI,670);if(mode!=='local'&&mode!=='training'&&mode!=='online')hazard=window.setInterval(spawnHazard,3600);}
function setFlight(slot:0|1,active:boolean){flight[slot]=active;const el=$(slot?'#enemy':'#player');el.classList.toggle('hvs-air',active);if(active)el.dataset.heroFlight='true';else delete el.dataset.heroFlight;}
function move(n:number,toEnemy=false){combat.move(toEnemy?1:0,n*(flight[toEnemy?1:0]?1.3:1));if(mode==='online'&&room&&!toEnemy)void sendMove(n<0?'left':'right');}
function jump(toEnemy=false){const el=$(toEnemy?'#enemy':'#player');if(el.classList.contains('hvs-air'))return;el.classList.add('hvs-air');combat.later(()=>{if(!flight[toEnemy?1:0])el.classList.remove('hvs-air')},520);if(mode==='online'&&room&&!toEnemy)void sendMove('jump');}
function anim(sel:string,cls:string){const e=$(sel);e.classList.remove(cls);void e.offsetWidth;e.classList.add(cls);combat.later(()=>e.classList.remove(cls),300)}
function damage(base:number,toEnemy=true,perfect=false,breaker=false){const blocked=toEnemy?eguard:guard;const final=Math.max(1,Math.round(base*(blocked?(perfect?.12:breaker?.58:.28):1)*(Math.random()*.22+.9)));if(toEnemy)ehp-=final;else hp-=final;if(!blocked)anim(toEnemy?'#enemy':'#player','hvs-hit');sync();if(ehp<=0||hp<=0)void finish(ehp<=0);}
function heroPower(slot:0|1){
 const fromEnemy=slot===1, defender:0|1=fromEnemy?0:1, fighter=fromEnemy?enemy:player,p=POWERS[fighter.key]!;
 const actor=$(fromEnemy?'#enemy':'#player');
 if(mode==='online'||!running||!combat.ready(slot)||combat.airborne(slot)||(fromEnemy?eenergy:energy)<p.cost)return;
 const box=$('#arena').getBoundingClientRect(),start=actor.getBoundingClientRect();const target=$(fromEnemy?'#player':'#enemy');
 const fx=document.createElement('i');fx.dataset.heroFx=p.style;fx.className='hvs-power-fx';fx.style.left=(start.left+start.width/2-box.left)+'px';fx.style.top=(start.top+start.height*.4-box.top)+'px';fx.style.setProperty('--dir',fromEnemy?'-1':'1');
 const cast=()=>{
  if(!running||disposed)return;
  const airborne=$(fromEnemy?'#player':'#enemy').classList.contains('hvs-air'),ownAir=actor.classList.contains('hvs-air');
  if(combat.distance()>p.reach||(!p.track&&(combat.evading(defender)||airborne&&!ownAir))){combat.resetChain(slot);cue(p.name+' missed.');return;}
  if(p.style==='smoke')combat.move(slot,(fromEnemy?-1:1)*Math.max(0,combat.distance()-12));
  const blocked=fromEnemy?guard:eguard,perfect=blocked&&performance.now()-guardTime[defender]<=170;
  if(perfect)combat.earnCounter(defender);
  const breaker=blocked&&!perfect&&p.track&&combat.strain(defender,55);
  if(!blocked||breaker){combat.interrupt(defender,260,breaker);if(p.style==='void')combat.launch(defender);}
  combat.impact(defender,blocked?'block':'super');
  if(!fromEnemy&&mode!=='training')score+=p.damage*2;
  cue(p.name+(perfect?' perfectly guarded.':blocked?' blocked.':' landed!'));
  damage(p.damage,!fromEnemy,perfect,breaker);
  if(breaker){if(fromEnemy)guard=false;else eguard=false;delete target.dataset.guard;}
 };
 if(!combat.strike(slot,'technique',cast,p,'power-'+p.style))return;
 if(fromEnemy){eenergy-=p.cost;eguard=false;}else{energy-=p.cost;guard=false;}
 delete actor.dataset.guard;cue(p.name+' charging...');
 $('#arena').append(fx);combat.later(()=>{if(combat.winding(slot)){fx.dataset.heroPhase='release';const t=target.getBoundingClientRect();fx.style.setProperty('--travel',(t.left+t.width/2-start.left-start.width/2)+'px');}else fx.remove();},Math.max(0,p.lead-150));combat.later(()=>fx.remove(),p.lead+260);sync();
}
function action(kind:string,fromEnemy=false){
 if(!running)return;
 const slot=fromEnemy?1:0,defender=fromEnemy?0:1,localRules=mode!=='online';
 if(mode==='training'&&kind==='guard'&&fromEnemy&&$<HTMLSelectElement>('#fightDummy').value==='guard'&&eguard)return;
 if(localRules&&combat.airborne(slot))return;
 if(kind==='power'){if(localRules)heroPower(slot);return;}
 if(kind==='flight'){if(!localRules||!combat.ready(slot))return;if(flight[slot]){setFlight(slot,false);cue('Landed.');}else{if((fromEnemy?eenergy:energy)<8)return;if(fromEnemy)eenergy-=8;else energy-=8;setFlight(slot,true);cue('Flight engaged · 5 energy per second.');}sync();return;}
 if(kind==='sidestep'||kind==='backstep'){
  if(!localRules)return;
  const cost=kind==='sidestep'?10:5;
  if((fromEnemy?eenergy:energy)<cost){if(!fromEnemy)cue('Not enough meter to evade.');return}
  if(!combat.step(slot,kind))return;
  if(fromEnemy)eenergy-=cost;else energy-=cost;sync();
  if(!fromEnemy||mode==='local')cue(kind==='sidestep'?'Sidestep: slips linear strikes. Sweeps still track.':'Backstep: disengage and punish short-range misses.');
  return;
 }
 if(kind==='dash'){
  if(!localRules)return;
  if((fromEnemy?eenergy:energy)<8){if(!fromEnemy)cue('Dash needs 8 meter.');return}
  if(!combat.dash(slot))return;
  if(fromEnemy)eenergy-=8;else energy-=8;sync();
  cue(fromEnemy?'Opponent dashed in.':'Dash in! Follow with a strike.');return;
 }
 if(kind==='left'||kind==='right'||kind==='jump'){
  if(localRules&&!combat.ready(slot))return;
  if(kind==='jump')return jump(fromEnemy);
  return move(kind==='left'?-7:7,fromEnemy);
 }
 if(kind==='guard'){
  if(localRules&&!combat.guard(slot))return;
  const actor=$(fromEnemy?'#enemy':'#player');actor.dataset.guard='true';
  guardTime[slot]=performance.now();
  if(fromEnemy)eguard=true;else guard=true;
  if(!fromEnemy||mode==='local')cue(fromEnemy?'Player two is guarding.':'Guard up. Catch the hit, then strike back.');
  combat.later(()=>{delete actor.dataset.guard;if(fromEnemy)eguard=false;else guard=false;},520);
  return;
 }
 const strike:Strike|undefined=kind==='ultimate'?'super':kind==='technique'&&localRules?'technique':kind==='light'||kind==='heavy'?kind:undefined;
 if(!strike||(localRules&&!combat.ready(slot)))return;
 const a=fromEnemy?enemy:player,signature=signatureFor(a.key),tech=techniqueFor(a.key);
 const advanced=localRules?combat.route(slot,strike):{launcher:false,counter:false};
 const frame=strike==='super'&&localRules?signature:strike==='technique'?tech:advanced.counter?{lead:135,recovery:330,reach:30}:
  advanced.launcher?{lead:220,recovery:205,reach:STRIKES.heavy.reach}:STRIKES[strike];
 const cost=strike==='super'?(localRules?signature.cost:42):strike==='technique'?tech.cost:strike==='heavy'?12:0;
 if((fromEnemy?eenergy:energy)<cost){if(!fromEnemy)cue('Not enough meter. Use light attacks while it refills.');return}
 const label=strike==='super'?a.ultimate:strike==='technique'?tech.name:advanced.counter?'Counter strike':advanced.launcher?'Launcher':strike==='heavy'?'Heavy strike':'Light strike';
 const resolve=()=>{
  if(!running||disposed||(localRules&&combat.airborne(slot)))return;
  let base=strike==='technique'?tech.damage+a.power*.35:strike==='light'?7+a.power*.45:strike==='heavy'?14+a.power*.8:26+a.power+(!fromEnemy&&unlocked.has('ultimate')?18:0);
  const airAttack=$(fromEnemy?'#enemy':'#player').classList.contains('hvs-air');
  const juggled=localRules&&combat.airborne(defender);
  const airTarget=$(fromEnemy?'#player':'#enemy').classList.contains('hvs-air');
  const tracks=strike==='technique'&&tech.tracks;
  if(localRules&&combat.evading(defender)&&!tracks){
   combat.resetChain(slot);if(!fromEnemy){combo=0;sync()}
   cue(fromEnemy?'Sidestep evaded the attack. Counter now.':'Opponent sidestepped. Use a tracking technique.');
   return;
  }
  if(localRules&&(combat.distance()>frame.reach||((juggled||airTarget)&&!airAttack&&strike!=='super'&&!(strike==='technique'&&tech.lifts)&&(juggled||strike==='light')))){
   combat.resetChain(slot);
   if(!fromEnemy){combo=0;cue(juggled?'Jump to follow the launch.':airTarget&&strike==='light'?'Miss: opponent jumped.':'Out of reach. Step in before striking.');sync()}
   else cue('Opponent missed. Counter now.');
   return;
  }
  if(localRules&&strike==='super'){
   base+=signature.bonus;
   if(signature.style==='rush')combat.move(slot,(fromEnemy?-1:1)*Math.max(0,combat.distance()-12));
  }
  if(localRules&&strike==='technique'&&tech.style==='slide')combat.move(slot,(fromEnemy?-1:1)*Math.max(0,combat.distance()-11));
  const blocked=!juggled&&(fromEnemy?guard:eguard);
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
   if(airAttack&&unlocked.has('air'))base+=9;
   if(mode!=='training'){bestCombo=Math.max(bestCombo,combo);score+=Math.round(base*Math.max(1,combo));}
  }
  anim(fromEnemy?'#enemy':'#player','hvs-attack');
  combat.impact(defender,blocked?'block':strike==='super'?'super':'hit');
  if(guardBreak)cue('Guard shattered. Punish the opening.');
  else if(perfect)cue('Perfect guard! Heavy now for a fast counter.');
  else if(blocked)cue(breaker?'Guard breaker landed through the block.':'Blocked. Chip damage only.');
  else if(launched)cue('Launched! Jump and strike to juggle.');
  else if(juggled&&airAttack)cue('Air follow-up · '+chain+' hits.');
  else if(!fromEnemy&&localRules&&strike==='light'&&chain===2)cue('2 hits. Heavy now to launch.');
  else cue(fromEnemy?'Opponent landed '+label.toLowerCase()+'.':label+' landed.');
  damage(base,!fromEnemy,perfect,breaker||guardBreak);
  if(guardBreak){if(fromEnemy)guard=false;else eguard=false;}
 };
 if(localRules){
  if(!combat.strike(slot,strike,resolve,frame,strike==='technique'?tech.style:strike))return;
  if(advanced.counter)combat.spendCounter(slot);
  if(fromEnemy)eguard=false;else guard=false;delete $(fromEnemy?'#enemy':'#player').dataset.guard;
  cue((fromEnemy?'Incoming: ':'')+label+(strike==='light'?'':' winding up.'));
  if(strike==='super'&&signature.style==='projectile')combat.later(()=>{if(combat.winding(slot))combat.bolt(slot,170);},frame.lead-170);
 }
 if(fromEnemy)eenergy-=cost;else energy-=cost;
 sync();
 if(!localRules){resolve();if(room&&!fromEnemy)void sendMove(kind);}
}
function trainingAI(){
 if(!running||mode!=='training')return;
 const drill=$<HTMLSelectElement>('#fightDummy').value;
 if(drill==='guard')action('guard',true);
 else if(drill==='react'){
  if(combat.distance()>26)action('left',true);
  else action('heavy',true);
 }
}
function enemyAI(){if(!running)return;if(mode!=='online'&&combat.distance()>20){
 const power=POWERS[enemy.key]!;if(eenergy>=power.cost&&combat.distance()<=power.reach&&Math.random()<(difficulty===3?.2:.08))return action('power',true);
 const spec=signatureFor(enemy.key);
 if(eenergy>=spec.cost&&combat.distance()<=spec.reach&&Math.random()<(difficulty===3?.27:.12))action('ultimate',true);
 else action('left',true);
 return;
}
 const tech=techniqueFor(enemy.key);
 if(mode!=='online'&&eenergy>=tech.cost&&combat.distance()<=tech.reach&&Math.random()<(combat.evading(0)&&tech.tracks?.74:.18))return action('technique',true);
 const r=Math.random();if(hp<35&&eenergy>=42&&r>.4)return action('ultimate',true);if(r<.12)return action('jump',true);if(r<.25)return action('guard',true);if(r<.52)return action('light',true);if(r<.76)return action('heavy',true);return action(Math.random()>.5?'left':'right',true)}
function spawnHazard(){
 if(!running)return;const target=12+Math.random()*76,epoch=matchEpoch,arena=$('#arena'),warning=$('#heroWarning');
 warning.style.left=target+'%';warning.hidden=false;warning.textContent='INCOMING';cue('Rooftop strike incoming. Move or fly!');
 combat.later(()=>{if(!running||disposed||epoch!==matchEpoch)return;warning.hidden=true;const h=document.createElement('i');h.className='hvs-hazard';h.style.left=target+'%';arena.append(h);for(const slot of [0,1] as const){if(!running)break;const actor=$(slot?'#enemy':'#player'),pos=parseFloat(actor.style.left);if(Math.abs(pos-target)<10&&!actor.classList.contains('hvs-air')&&!combat.airborne(slot))damage(9,slot===1);}combat.later(()=>h.remove(),460);},950);
}
async function finish(won:boolean){if(!running)return;if(mode==='training'){reset();cue('Drill reset. No scores or XP saved.');return;}running=false;paused=false;clearEffects(false);app.dataset.gameplayActive='false';cue(won?'Match won.':'Match lost. Start another round to retry.');clearInterval(timer);clearInterval(ai);clearInterval(hazard);const points=Math.max(200,score+(won?1150:300)+chapter*150+bestCombo*45);if(won){wins++;upgradePoints+=chapter%2===0?2:1;if(mode==='campaign'||mode==='survival')chapter=Math.min(20,chapter+1)}else combo=0;try{localStorage.setItem('hvs-best',String(Math.max(points,readBest('hvs-best'))));}catch{}$('#log').textContent=`${won?'VICTORY':'DEFEAT'} • ${points.toLocaleString()} SCORE`;toast(won?'LEGEND VICTORY':'CITY DEFEAT');saveLocal();renderUpgrades();sync();if(user)await persist(points,won);}
async function persist(points:number,won:boolean){const epoch=matchEpoch;const status=await cloudGame.complete(points,mode,won?'won':'defeat',{chapter,wins,upgradePoints,unlocked:[...unlocked],fighter:player.key,bestCombo});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await loadStats();}}
function saveLocal(){writeArcadeSave('rb-hero-villain-showdown',{chapter,wins,upgradePoints,unlocked:[...unlocked],fighter:player.key,bestCombo})}
function restore(){try{const s=JSON.parse(localStorage.getItem('rb-hero-villain-showdown')||'{}');chapter=Math.max(1,bounded(s.chapter,1,20));wins=bounded(s.wins,0,100000000);upgradePoints=bounded(s.upgradePoints,0,100000000);unlocked=new Set<string>(Array.isArray(s.unlocked)?s.unlocked.filter((k:unknown)=>typeof k==='string'):[]);bestCombo=bounded(s.bestCombo,0,100000000);player=roster.find(f=>f.key===s.fighter)||fighterAt(0)}catch{}renderRoster();renderUpgrades();sync()}
async function loadStats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Fighter')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="hvs-log">First legend owns the board.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('xp,current_level,best_score').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=String(Number(p?.xp||0));$('#chapter').textContent=String(chapter);$('#best').textContent=String(Math.max(Number(p?.best_score||0),readBest('hvs-best')));}}
async function createRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data:r,error}=await supabase.from('game_rooms').insert({game_id:GAME_ID,game_key:GAME_SLUG,room_code:code,title:'Hero Villain Ranked City',host_user_id:user.id,status:'waiting',room_type:'ranked',max_players:2,metadata:{chapter}}).select().single();if(error||!r)return $('#roomState').textContent=error?.message||'Room creation failed.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'host',status:'active'});room={...r,role:'host'};mode='online';$<HTMLSelectElement>('#mode').value='online';$<HTMLInputElement>('#roomCode').value=code;$('#roomState').textContent=`ROOM ${code} READY`;subscribe();reset()}
async function joinRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const {data:r,error}=await supabase.from('game_rooms').select('*').eq('room_code',code).eq('game_key',GAME_SLUG).maybeSingle();if(error||!r)return $('#roomState').textContent='Room not found.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'guest',status:'active'});room={...r,role:'guest'};mode='online';$<HTMLSelectElement>('#mode').value='online';$('#roomState').textContent=`JOINED ${code}`;subscribe();reset()}
function subscribe(){if(channel)void supabase.removeChannel(channel);channel=supabase.channel(`hvs:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${room.id}`},(p:any)=>{if(p.new.user_id!==user?.id)action(p.new.move_data?.action||'light',true)}).subscribe(s=>$('#net').textContent=s==='SUBSCRIBED'?'REALTIME READY':'SYNCING')}
async function sendMove(kind:string){if(!room||!user)return;await supabase.from('game_moves').insert({room_id:room.id,game_key:GAME_SLUG,user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:Date.now(),move_data:{action:kind,score,hp,energy},turn:room.role,metadata:{fighter:player.key,side:player.side}})}
async function boot(){restore();const {data:{user:u}}=await supabase.auth.getUser();user=u;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=p;$('#net').textContent='SIGNED IN'}await loadStats()}
bindFightButtons(app,action);
const stick=$('#heroStick');
function releaseStick(){clearInterval(stickTimer);stickTimer=0;stickAxis=0;stickPointer=null;stick.style.setProperty('--stick-x','0px');}
function moveStick(){if(!running||mode==='online'||Math.abs(stickAxis)<.18)return;if(!combat.ready(0)||combat.airborne(0))return;move(stickAxis*3.5);}
function readStick(e:PointerEvent){const b=stick.getBoundingClientRect();stickAxis=clamp((e.clientX-b.left-b.width/2)/(b.width*.35),-1,1);stick.style.setProperty('--stick-x',Math.round(stickAxis*22)+'px');}
stick.addEventListener('pointerdown',e=>{if(!running||mode==='online'||stickPointer!==null)return;e.preventDefault();stickPointer=e.pointerId;stick.setPointerCapture(e.pointerId);readStick(e);moveStick();stickTimer=window.setInterval(moveStick,75);});
stick.addEventListener('pointermove',e=>{if(stickPointer===e.pointerId)readStick(e);});
for(const event of ['pointerup','pointercancel','lostpointercapture'] as const)stick.addEventListener(event,e=>{if(stickPointer===e.pointerId)releaseStick();});
window.addEventListener('blur',releaseStick);

$('#heroPause').onclick=()=>{if(mode==='online')return;if(running){running=false;paused=true;matchEpoch++;stopTimers();clearEffects(false);guard=eguard=false;app.dataset.gameplayActive='false';cue('Paused. Resume when ready.');}else if(paused){paused=false;running=true;app.dataset.gameplayActive='true';startTimers();cue('Battle resumed.');}sync();};
$('#heroExit').onclick=()=>{if(mode==='online'||(!running&&!paused))return;running=false;paused=false;matchEpoch++;stopTimers();clearEffects();guard=eguard=false;app.dataset.gameplayActive='false';$('#fightTraining').hidden=true;cue('Match exited. No score recorded.');sync();};
$('#exitTraining').onclick=()=>{if(!running||mode!=='training')return;running=false;matchEpoch++;clearEffects();clearInterval(timer);clearInterval(ai);clearInterval(hazard);app.dataset.gameplayActive='false';$('#fightTraining').hidden=true;cue('Training ended. Nothing was recorded.');sync();};
$('#start').onclick=()=>{mode=$<HTMLSelectElement>('#mode').value;difficulty=Number($<HTMLSelectElement>('#difficulty').value);if(mode==='online'&&!room){cue('Create or join a room before starting online play.');return;}if(mode!=='online'&&channel){void supabase.removeChannel(channel);channel=null;room=null;$('#roomState').textContent='Offline mode selected.';}reset();const stage=$('#fightStage');stage.focus({preventScroll:true});stage.scrollIntoView({block:'start',behavior:'instant'});};$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();window.addEventListener('keydown',e=>{if(!running||ignoreFightShortcut(e))return;const p1:Record<string,string>={a:'left',d:'right',w:'jump',Shift:'dash',q:'sidestep',z:'backstep',e:'technique',t:'flight',y:'power',f:'light',g:'heavy',h:'guard',r:'ultimate'};const p2:Record<string,string>={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',o:'dash',m:'sidestep',n:'backstep','.':'technique',u:'flight',p:'power',j:'light',k:'heavy',l:'guard',i:'ultimate'};const act=mode==='local'?(p1[e.key]||p2[e.key]):p1[e.key];if(act){e.preventDefault();action(act,mode==='local'&&Boolean(p2[e.key]))}});window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;running=false;clearEffects();clearInterval(timer);clearInterval(ai);clearInterval(hazard);if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});void boot();
