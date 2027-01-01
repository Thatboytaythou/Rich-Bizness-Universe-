import {CourtDuel,bounded,moveToward,separate,distance,courtCamera,rivalStyleFor,RIVALS,rivalAttackTarget,rivalDefenseTarget,streetWinner,careerTier,type RivalStyle} from './rich-court-duel';
import {createArcadeScene} from './arcade-scene';
import {paintMoneyRoadCourt,courtSprites} from './rich-court-art';
import {GREEN_RADIUS,SHOT_FLIGHT_MS,shotTarget,shotPower,courtReleaseOffsetMs,judgeCourtShot} from './rich-court-shot';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
const cloudGame=createArcadePersistence('rich-court-king');
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
const arcade=createArcadeLifecycle();let connectionRevision=0;
import { supabase } from '../../core/supabase/client';
import {enterGameRoom,exitGameRoom} from './room-gateway';
import {trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {bindArcadeThumbstick} from './arcade-thumbstick';
import './rich-court-king.css';

type Rival={x:number;y:number;speed:number;steal:number};
const GAME_ID='d38276c8-27d5-459b-bc15-a715f6ff30d5',SAVE='rb-rck-v1';
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="rck-shell"><div class="rck-wrap"><header class="rck-top"><a href="/gaming.html">← GAMING HQ</a><div class="rck-brand"><small>ELITE SPORTS 01 / 04</small><h1>RICH COURT KING</h1></div><span class="rck-status" id="net">OFFLINE COURT READY</span></header><section class="rck-hero"><div><small class="rck-kicker">1V1 • STREETBALL • CAREER • SHOOTAROUND</small><h2>FULL COURT <br>TAKEOVER.</h2><p>Drive the lane, cross up the defender, lock down a rival and finish at the rim. Own each possession.</p></div><div class="rck-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>CAREER WINS</small><strong id="wins">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article></div></section><section class="rck-grid"><div class="rck-stage"><div class="rck-hud"><div class="rck-hud-box"><b id="playerName">COURT KING</b><div class="rck-bar"><i id="stamina"></i></div><small id="staminaText">100 STAMINA</small></div><div class="rck-score"><span id="pScore">0</span>–<span id="rScore">0</span></div><div class="rck-hud-box"><b id="clock">02:00</b><small id="meterText">SHOT METER READY</small></div></div><div class="rck-stagebar"><span id="possession">YOUR BALL · 24</span><div class="rck-stage-actions"><button class="rck-btn" id="pause" disabled>PAUSE</button><button class="rck-btn" id="exit" disabled>EXIT</button><button class="rck-btn primary" id="start">TIP OFF</button></div></div><canvas id="court" width="1280" height="720" aria-label="Rich Court King basketball court"></canvas><div class="rck-shot-readout" id="shotReadout" data-timing="ready"><div id="shotTrack" class="rck-shot-track" aria-hidden="true"><i id="zone"></i><i id="meter"></i></div><p id="shotFeedback" aria-live="polite">Hold Shoot, then let go in the green zone.</p><small id="shotDetail">The marker shows where you released.</small></div><div class="rck-event" id="courtEvent">FIRST TO THE CROWN</div><div class="rck-tools"><span id="courtMatchup">FULL COURT TAKEOVER</span><button type="button" id="cameraMode" aria-pressed="false">CAM · ACTION</button></div><div class="rck-energy"><span id="rivalStyleLabel">STREET DRIVER</span><button type="button" id="takeover" disabled><i id="heatFill"></i><b id="heatText">TAKEOVER 0%</b></button></div><div class="rck-controls" data-direction-mode="stick"><div class="rck-stick" id="moveStick" role="group" aria-label="Drag to move" data-active="false"><i data-stick-knob aria-hidden="true"></i><span aria-hidden="true">MOVE</span></div><button class="rck-btn" data-act="left">LEFT</button><button class="rck-btn" data-act="up">UP</button><button class="rck-btn" data-act="down">DOWN</button><button class="rck-btn" data-act="right">RIGHT</button><button class="rck-btn" data-act="dash">CROSSOVER</button><button class="rck-btn" data-act="defend">GUARD / STEAL</button><button class="rck-btn dunk" data-act="dunk">DUNK</button><button class="rck-btn" data-act="layup">LAYUP</button><button class="rck-btn" data-act="counter">STEPBACK</button><button class="rck-btn" data-act="fake">PUMP FAKE</button><button class="rck-btn" data-act="spin">SPIN DRIVE</button><button class="rck-btn primary" data-act="shoot" aria-describedby="shotFeedback">HOLD SHOOT</button><button type="button" class="rck-move-toggle" id="moveMode" aria-pressed="false">Use arrow buttons</button></div></div><aside class="rck-side"><section class="rck-card"><h3>COURT COMMAND</h3><select class="rck-select" id="mode"><option value="career">CAREER CAMPAIGN</option><option value="survival">KING OF THE COURT</option><option value="street11">STREET 11 · WIN BY TWO</option><option value="practice">SHOOTAROUND TRAINING</option><option value="online">FRIEND SCORE RELAY · UNRANKED</option></select><select class="rck-select" id="difficulty"><option value="1">ROOKIE RIVAL</option><option value="2" selected>ELITE RIVAL</option><option value="3">BOSS RIVAL</option></select><select class="rck-select" id="rivalStyle" aria-label="Rival play style"><option value="auto">CAREER RIVAL ROTATION</option><option value="driver">STREET DRIVER</option><option value="sniper">ARC SNIPER</option><option value="lockdown">LOCKDOWN ACE</option></select><div id="careerDivision" class="rck-career"></div><p class="rck-log" id="log">Pick a mode and difficulty, then tap Tip Off above the court.</p></section><section class="rck-card"><h3>CAREER MISSIONS</h3><div id="missions"></div></section><section class="rck-card"><h3>SIGNATURE UPGRADES</h3><div id="upgrades"></div></section><section class="rck-card"><h3>SCORE RELAY ROOM</h3><input class="rck-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="rck-row"><button class="rck-btn primary" id="createRoom">CREATE</button><button class="rck-btn" id="joinRoom">JOIN</button><button class="rck-btn" id="leaveRoom" disabled>LEAVE</button></div><p class="rck-log" id="roomState" role="status">Tap In for a private, unranked score relay. Each player faces an AI rival; no relay rewards.</p></section><section class="rck-card"><h3>COURT LEADERBOARD</h3><div id="leaders"></div></section></aside></section><footer class="rck-footer">RICH COURT KING · FULL COURT TAKEOVER • ORIGINAL SPORTS RUNTIME • GAMING + SPORTS + PROFILE SYNC</footer></div></main>`;
const $=<T extends HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#court'),ctx=canvas.getContext('2d',{alpha:false})!;
const scene=createArcadeScene(canvas,ctx,paintMoneyRoadCourt,2.5),sprites=courtSprites();
// High-resolution cached world for the action camera. Crop from original
// artwork, not the already downsampled display canvas.
const cameraArt=document.createElement('canvas');cameraArt.width=1280;cameraArt.height=720;paintMoneyRoadCourt(cameraArt.getContext('2d',{alpha:false})!,1280,720);
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const meter=$('#meter'),zone=$('#zone'),track=$('#shotTrack'),feedback=$('#shotFeedback'),detail=$('#shotDetail'),readout=$('#shotReadout'),meterText=$('#meterText');
zone.style.width=`${GREEN_RADIUS*2}%`;
const shotButton=$<HTMLButtonElement>('[data-act="shoot"]');
const releaseLabels={green:'Green release',early:'Early release',late:'Late release'} as const;
type CourtTiming=keyof typeof releaseLabels;
const moveButtons=new Map<number,string>(),defendButtons=new Set<number>();
let hold:{source:number|'keyboard';at:number;target:number}|null=null;
let flight:{started:number;x:number;y:number;pts:number;made:boolean;timing:CourtTiming;side:"player"|"rival";dunk?:boolean;layup?:boolean}|null=null;
const duel=new CourtDuel();let paused=false,pauseAt=0,pose=0,fxUntil=0,fxText="";let legacy:Record<string,unknown>={};let matchCoins=0,careerBlocks=0,careerLayups=0;let wideCamera=false,cam={zoom:1,x:0,y:0},blockFlash=0;let rivalStyle:RivalStyle='driver',spinUntil=0,spinFrom={x:0,y:0},spinTo={x:0,y:0},fakeUntil=0;let streetTitles=0,careerTakeovers=0;const practice=()=>mode==="practice";
let releaseTarget:number|null=null;
let lastHud=0,lastPower=0,cued=false;

let user:any=null,profile:any=null,room:any=null,channel:any=null,running=false,last=0,timeLeft=120,mode='career',difficulty=2,pScore=0,rScore=0,best=0,xp=0,level=1,wins=0,career=1,stamina=100,combo=0,coins=0,keys=new Set<string>();
const GAME_SLUG='rich-court-king',RELAY_CONTRACT='court-score-relay-v1',RELAY_TTL=6500;
type RelayPresence={room:string;contract:string;session:string;sequence:number;score:number};
let roomBusy=false,relayConnected=false,relayChecking=false,memberIds=new Set<string>(),membersAt=0,peerId='',peerSession='',peerSequence=0,peerSeenAt=0,peerScore=0,relaySequence=0,relaySession='',roundPeer='';
function relayReady(){const now=Date.now();return Boolean(user&&room&&channel&&relayConnected&&memberIds.has(user.id)&&peerId&&memberIds.has(peerId)&&now-membersAt<RELAY_TTL&&now-peerSeenAt<RELAY_TTL);}
function relayControls(){$<HTMLButtonElement>('#createRoom').disabled=roomBusy||!!room||running;$<HTMLButtonElement>('#joinRoom').disabled=roomBusy||!!room||running;$<HTMLButtonElement>('#leaveRoom').disabled=roomBusy||!room;}
function relayStatus(){const ready=relayReady();app.dataset.courtRelayReady=String(ready);if(room)$('#roomState').textContent=ready?`ROOM ${room.room_code} • FRIEND READY · ${peerScore} PTS • UNRANKED`:`ROOM ${room.room_code} • WAITING FOR VERIFIED FRIEND`;if(running&&mode==='online'&&(!ready||peerId!==roundPeer))stopCourt('FRIEND CONNECTION LOST · RELAY ABANDONED · NO REWARD');}
const stick=bindArcadeThumbstick($('#moveStick'),()=>running&&!paused);
const movementControls=$('.rck-controls'),moveMode=$<HTMLButtonElement>('#moveMode');
moveMode.onclick=()=>{
 const buttons=movementControls.dataset.directionMode==='stick';
 stick.reset();moveButtons.clear();
 movementControls.dataset.directionMode=buttons?'buttons':'stick';
 moveMode.setAttribute('aria-pressed',String(buttons));
 moveMode.textContent=buttons?'Use thumbstick':'Use arrow buttons';
};
const player={x:370,y:390,r:24,speed:250},rival:Rival={x:780,y:390,speed:155,steal:.2};
const upgrades=new Set<string>();
function toast(t:string){const e=document.createElement('div');e.textContent=t;Object.assign(e.style,{position:'fixed',left:'50%',bottom:'28px',transform:'translateX(-50%)',padding:'12px 18px',borderRadius:'999px',background:'#f7c948',color:'#061006',fontWeight:'900',zIndex:'99'});document.body.append(e);setTimeout(()=>e.remove(),1200)}
function save(){writeArcadeSave(SAVE,{...legacy,best,xp,level,wins,career,coins,careerBlocks,careerLayups,streetTitles,careerTakeovers,upgrades:[...upgrades]})}
function load(){try{legacy=readArcadeSave(SAVE);const s=legacy as any;best=s.best||0;xp=s.xp||0;level=s.level||1;wins=s.wins||0;career=s.career||1;coins=s.coins||0;careerBlocks=s.careerBlocks||0;careerLayups=s.careerLayups||0;streetTitles=s.streetTitles||0;careerTakeovers=s.careerTakeovers||0;(s.upgrades||[]).forEach((x:string)=>upgrades.add(x))}catch{}renderSide();syncHud()}
function missions(){return[{t:'Score 10 points',v:pScore,g:10},{t:'Build a 3-shot streak',v:combo,g:3},{t:'Steal the ball twice',v:duel.stolen,g:2},{t:'Finish at the rim',v:duel.dunks+duel.layups,g:1},{t:'Block a rival shot',v:duel.blocks,g:1},{t:'Activate Crown Takeover',v:duel.activations,g:1},{t:'Win the matchup',v:running?0:pScore>rScore?1:0,g:1}]}
function renderSide(){const c=careerTier(career);$('#careerDivision').textContent=`${c.title} · DIV ${c.division} · ROUND ${c.round}/5 · STREET TITLES ${streetTitles}`;$('#missions').innerHTML=missions().map(m=>`<div class="rck-up"><div><b>${m.t}</b><small>${Math.min(m.v,m.g)} / ${m.g}</small></div><span>${m.v>=m.g?'✓':'ACTIVE'}</span></div>`).join('');const list=[['handle','ELITE HANDLES',450],['range','LOGO RANGE',600],['clamp','LOCKDOWN CLAMP',700],['crown','CROWN FINISHER',900]] as const;$('#upgrades').innerHTML=list.map(([k,n,c])=>`<div class="rck-up"><div><b>${n}</b><small>${upgrades.has(k)?'EQUIPPED':`${c} COINS`}</small></div><button class="rck-btn" data-up="${k}" data-cost="${c}" ${upgrades.has(k)?'disabled':''}>${upgrades.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="rck-log">Court Coins: <b>${coins}</b></p>`;document.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(b=>b.onclick=()=>{const c=Number(b.dataset.cost);if(coins<c)return toast('MORE COURT COINS NEEDED');coins-=c;upgrades.add(b.dataset.up!);save();renderSide()})}
// Position telemetry follows the same frame as the rendered player; the heavier HUD remains throttled.
function syncCourtPositions(){
 const values={courtX:Math.round(player.x),courtY:Math.round(player.y),courtRivalX:Math.round(rival.x),courtRivalY:Math.round(rival.y)};
 for(const key of Object.keys(values) as (keyof typeof values)[]){const value=String(values[key]);if(app.dataset[key]!==value)app.dataset[key]=value;}
}
function syncHud(){$('#pScore').textContent=String(pScore);$('#rScore').textContent=String(rScore);$('#xp').textContent=String(xp);$('#level').textContent=String(level);$('#wins').textContent=String(wins);$('#best').textContent=String(best);$('#stamina').style.width=`${stamina}%`;$('#staminaText').textContent=`${Math.round(stamina)} STAMINA`;$('#possession').textContent=!running?'COURT READY':practice()?'SHOOTAROUND · NO REWARDS':(duel.side==='player'?'YOUR BALL':'RIVAL BALL')+' · '+Math.ceil(duel.clock);
 app.dataset.courtSide=duel.side;syncCourtPositions();app.dataset.courtSteals=String(duel.stolen);app.dataset.courtDunks=String(duel.dunks);app.dataset.courtTime=String(timeLeft);app.dataset.courtBlocks=String(duel.blocks);app.dataset.courtLayups=String(duel.layups);app.dataset.courtStepbacks=String(duel.stepbacks);app.dataset.courtFlight=flight?.side??'none';app.dataset.courtRivalStyle=rivalStyle;app.dataset.courtFakes=String(duel.fakes);app.dataset.courtSpins=String(duel.spins);app.dataset.courtHeat=String(duel.heat);app.dataset.courtTakeover=String(duel.takeover);$('#heatFill').style.width=(!running?0:duel.takeover>0?duel.takeover/8*100:duel.heat)+'%';$('#heatText').textContent=!running?'TAKEOVER READY TO EARN':duel.takeover>0?'TAKEOVER '+Math.ceil(duel.takeover)+'s':'TAKEOVER '+Math.floor(duel.heat)+'%';($<HTMLButtonElement>('#takeover')).disabled=!running||paused||practice()||duel.heat<100||duel.takeover>0;$('#rivalStyleLabel').textContent=RIVALS[rivalStyle].name+(mode==='street11'?' · 11 WIN BY 2':'');$('#courtMatchup').textContent=`BLOCKS ${duel.blocks} · STEALS ${duel.stolen} · FINISHES ${duel.dunks+duel.layups}`;const counter=$('[data-act=counter]');counter.textContent=duel.side==='rival'&&!practice()?'BLOCK':'STEPBACK';
 $('#courtEvent').textContent=duel.last;
 $('#clock').textContent=`${Math.floor(timeLeft/60).toString().padStart(2,'0')}:${Math.floor(timeLeft%60).toString().padStart(2,'0')}`}
function start(){if(arcade.disposed)return;if(running&&!practice())return;const selected=$<HTMLSelectElement>('#mode').value;if(selected==='online'&&!relayReady()){const msg='Create or join a private room and wait for a verified friend before starting the unranked score relay.';$('#log').textContent=msg;$('#roomState').textContent=msg;return;}roundPeer=selected==='online'?peerId:'';duel.reset();matchCoins=0;cam={zoom:1,x:0,y:0};blockFlash=0;spinUntil=0;fakeUntil=0;paused=false;$('#pause').textContent='PAUSE';($<HTMLButtonElement>('#pause')).disabled=false;($<HTMLButtonElement>('#exit')).disabled=false;arcade.clearFrame();resetInput();flight=null;lastPower=0;releaseTarget=null;last=performance.now();lastHud=0;setShotPhase('ready');setFeedback('Hold Shoot, then let go in the green zone.','The marker shows where you released.');mode=($('#mode') as HTMLSelectElement).value;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);rivalStyle=rivalStyleFor($<HTMLSelectElement>('#rivalStyle').value,difficulty,career);running=true;($<HTMLButtonElement>('#start')).disabled=!practice();$('#mode').toggleAttribute('disabled',true);$('#difficulty').toggleAttribute('disabled',true);$('#rivalStyle').toggleAttribute('disabled',true);app.classList.add('rck-playing');app.dataset.gameplayActive='true';timeLeft=mode==='survival'||mode==='street11'?180:120;pScore=rScore=combo=0;stamina=100;player.x=370;player.y=390;rival.x=780;rival.y=390;rival.speed=(130+difficulty*35)*RIVALS[rivalStyle].pace;rival.steal=.1+difficulty*.08;$('#log').textContent=mode==='online'?'UNRANKED FRIEND RELAY • Face your AI opponent and compare scores. No career rewards.':`CAREER ${career} • ${mode.toUpperCase()} • Create space and release inside the green window.`;syncHud();updateMeter(last);if(!practice()&&mode!=='online')cloudGame.begin(user?.id);relayControls();arcade.frame(loop)}
const hoopDistance=()=>Math.hypot(1040-player.x,360-player.y);
function setFeedback(message:string,hint?:string){
 if(feedback.textContent!==message)feedback.textContent=message;
 if(hint!==undefined&&detail.textContent!==hint)detail.textContent=hint;
}
function setShotPhase(phase:CourtTiming|'ready'|'charging'){
 readout.dataset.timing=phase;shotButton.dataset.phase=phase;
}
function eventTime(e:Event){const now=performance.now();return e.timeStamp>0&&e.timeStamp<=now?e.timeStamp:now;}
function beginShot(source:number|'keyboard',at:number){
 if(!running||paused||hold||flight||performance.now()<spinUntil||stamina<12||(!practice()&&duel.side!=='player'))return false;
 hold={source,at,target:shotTarget(hoopDistance(),upgrades.has('range'))};
 lastPower=0;releaseTarget=null;setShotPhase('charging');
 setFeedback('Let go in the green zone.','One motion. Release before the meter tops out.');updateMeter(at);return true;
}
function releaseShot(source:number|'keyboard',at:number){
 if(!hold||hold.source!==source||!running)return;
 const heldMs=at-hold.at,power=shotPower(heldMs),target=hold.target;hold=null;lastPower=power;releaseTarget=target;
 const distance=hoopDistance(),contested=Math.hypot(player.x-rival.x,player.y-rival.y)<95;
 const {timing,chance}=judgeCourtShot(power,target,contested,upgrades.has('handle')||duel.takeover>0);
 flight={started:performance.now(),x:player.x+20,y:player.y+15,pts:distance>420?3:2,made:Math.random()<chance,timing,side:'player'};
 const timingHint=timing==='green'?'Inside the green window.':`Aim about ${courtReleaseOffsetMs(heldMs,target)} ms ${timing==='early'?'later':'earlier'} next time.`;
 setShotPhase(timing);setFeedback(releaseLabels[timing]+' · In the air',timingHint+(contested?' Defender close.':' Open shot.'));
 stamina=Math.max(0,stamina-12);updateMeter(at);syncHud();
}
function settleShot(){
 if(!flight)return;const {made,pts,timing,side,dunk,layup}=flight;flight=null;
 if(side==='rival'){if(made)rScore+=pts;else duel.stops++;duel.swap('player',made?'RIVAL SCORED · YOUR BALL':'DEFENSIVE STOP · YOUR BALL');player.x=370;player.y=390;rival.x=780;rival.y=390;setShotPhase('ready');lastPower=0;releaseTarget=null;setFeedback(made?'Rival scored · Your possession':'Defensive stop · Your possession','Drive or shoot on your next possession.');updateMeter(performance.now());syncHud();if(mode==='street11'&&streetWinner(pScore,rScore))void finish();return;}
 if(made){pScore+=pts;combo++;if(!practice())matchCoins+=40*pts+combo*8;if(dunk)duel.dunks++;if(layup)duel.layups++;if(!practice())duel.gain(pts*12+(timing==='green'?8:0)+(dunk?12:0));}else combo=0;
 if(!practice()){duel.swap('rival',made?'BUCKET · GET BACK ON DEFENSE':'REBOUND · GET BACK');rival.x=780;rival.y=390;player.x=600;player.y=390;fxText=dunk?'CROWN SLAM':layup&&made?'SOFT TOUCH':made?'BUCKET':'REBOUND';fxUntil=performance.now()+650;}
 setFeedback((dunk?'Crown slam':layup?'Layup':releaseLabels[timing])+(made?` · +${pts} points`:' · Miss'));
 renderSide();syncHud();updateMeter(performance.now());if(mode==='street11'&&streetWinner(pScore,rScore))void finish();
}
function cancelShot(source?:number|'keyboard'){
 if(!hold||(source!==undefined&&hold.source!==source))return;
 hold=null;lastPower=0;releaseTarget=null;setShotPhase('ready');setFeedback('Shot canceled. Hold Shoot to try again.','No shot taken.');updateMeter(performance.now());
}
function updateMeter(t:number){
 const target=hold?.target??releaseTarget??shotTarget(hoopDistance(),upgrades.has('range')),power=hold?shotPower(t-hold.at):lastPower;
 const left=`${Math.min(99,power)}%`,windowStart=`${target-GREEN_RADIUS}%`;
 if(zone.style.left!==windowStart)zone.style.left=windowStart;
 if(meter.style.left!==left)meter.style.left=left;
 const green=Boolean(hold)&&Math.abs(power-target)<=GREEN_RADIUS;
 if(green!==cued){cued=green;track.dataset.green=String(green);}
 const text=!running?'COURT READY':green?'RELEASE NOW':hold?(power>target+GREEN_RADIUS?'PAST GREEN':'KEEP HOLDING'):flight?'SHOT IN THE AIR':!practice()&&duel.side==='rival'?'GUARD / STEAL':'SHOT METER READY';
 if(meterText.textContent!==text)meterText.textContent=text;
}
function movement(){
 let left=keys.has('arrowleft')||keys.has('a'),right=keys.has('arrowright')||keys.has('d'),up=keys.has('arrowup')||keys.has('w'),down=keys.has('arrowdown')||keys.has('s');
 for(const k of moveButtons.values()){if(k==='left')left=true;if(k==='right')right=true;if(k==='up')up=true;if(k==='down')down=true;}
 const stickVector=stick.read();
 return (left||right||up||down)?{dx:Number(right)-Number(left),dy:Number(down)-Number(up)}:stickVector;
}
function dash(){if(!running||paused||flight||hold||performance.now()<spinUntil||stamina<18||(!practice()&&!duel.crossover()))return;stamina-=18;const boost=upgrades.has('handle')?155:115;const {dx,dy}=movement();const l=Math.hypot(dx,dy)||1;player.x+=((dx||dy)?dx/l:1)*boost;player.y+=dy/l*boost;bounded(player);fxText='CROSSOVER';fxUntil=performance.now()+500;syncHud();}
function guard(){return keys.has('e')||defendButtons.size>0;}
function steal(){if(!running||paused||practice()||flight)return;if(duel.steal(distance(player,rival),true,upgrades.has('clamp'))){fxText='STEAL';fxUntil=performance.now()+650;stamina=Math.max(0,stamina-8);renderSide();}syncHud();}
function dunk(){if(!running||paused||hold||flight||performance.now()<spinUntil||practice()||!duel.canDunk(hoopDistance(),distance(player,rival),upgrades.has('crown'),stamina)){if(running&&!paused){duel.last='DRIVE TO THE RIM · CREATE SPACE';syncHud();}return;}stamina-=22;duel.last='CROWN SLAM';flight={started:performance.now(),x:player.x,y:player.y,pts:2,made:true,timing:'green',side:'player',dunk:true};setShotPhase('green');setFeedback('Crown slam · In the air','Two points · Finish at the rim');syncHud();}
function layup(){const chance=duel.layupChance(hoopDistance(),distance(player,rival),stamina,upgrades.has('handle'));if(!running||paused||practice()||flight||hold||performance.now()<spinUntil||!chance){if(running&&!paused){duel.last='LAYUP · DRIVE CLOSER';syncHud();}return;}stamina-=10;duel.last='SOFT TOUCH LAYUP';flight={started:performance.now(),x:player.x,y:player.y,pts:2,made:Math.random()<chance,timing:'green',side:'player',layup:true};setShotPhase('green');setFeedback('Layup · In the air','Close-range finish · Defender contest affects accuracy');syncHud();}
function counter(){
 if(!running||paused||practice())return;
 if(duel.side==='player'){if(flight||hold||stamina<12||!duel.stepback())return;const dx=player.x-rival.x,dy=player.y-rival.y,gap=Math.hypot(dx,dy)||1;player.x+=dx/gap*135;player.y+=dy/gap*135;bounded(player);stamina-=12;fxText='STEPBACK';fxUntil=performance.now()+650;syncHud();return;}
 if(stamina<12||!flight||flight.side!=='rival'){duel.last='BLOCK WHEN RIVAL SHOOTS';syncHud();return;}
 stamina-=12;blockFlash=performance.now()+400;
 if(duel.block(distance(player,rival),performance.now()-flight.started,upgrades.has('clamp'))){flight=null;fxText='CHASEDOWN BLOCK';fxUntil=performance.now()+850;lastPower=0;releaseTarget=null;setShotPhase('ready');setFeedback('Chasedown block · Your possession','Timed contest intercepted the actual shot.');renderSide();updateMeter(performance.now());}
 syncHud();
}
function fake(){if(!running||paused||practice()||flight||hold||stamina<6||duel.side!=='player'||performance.now()<spinUntil)return;const before=duel.fakes;if(duel.pumpFake(distance(player,rival))){fxText='DEFENDER BITES';fxUntil=performance.now()+650;}if(duel.fakes>before){fakeUntil=performance.now()+400;stamina-=6;}syncHud();}
function spin(){if(!running||paused||practice()||flight||hold||stamina<16||performance.now()<spinUntil||!duel.spin())return;stamina-=16;spinFrom={x:player.x,y:player.y};const side=player.y>=rival.y?1:-1;spinTo={x:player.x+145,y:player.y+side*100};bounded(spinTo);spinUntil=performance.now()+280;fxText='SPIN DRIVE';fxUntil=performance.now()+650;syncHud();}
function takeover(){if(!running||paused||practice()||!duel.activate())return;stamina=Math.min(100,stamina+25);fxText='CROWN TAKEOVER';fxUntil=performance.now()+1100;syncHud();}
function update(dt:number,elapsed:number){
 if(!practice()){timeLeft-=elapsed;if(timeLeft<=0){timeLeft=0;return void finish();}}
 const {dx,dy}=movement(),speed=player.speed*(guard()?.78:1)*(duel.takeover>0?1.28:1);
 if(performance.now()<spinUntil){const q=1-(spinUntil-performance.now())/280;const eased=q*q*(3-2*q);player.x=spinFrom.x+(spinTo.x-spinFrom.x)*eased;player.y=spinFrom.y+(spinTo.y-spinFrom.y)*eased;pose+=dt*24;}else if(spinUntil){player.x=spinTo.x;player.y=spinTo.y;spinUntil=0;}else if(dx||dy){const l=Math.max(1,Math.hypot(dx,dy));player.x+=dx/l*speed*dt;player.y+=dy/l*speed*dt;stamina=Math.max(0,stamina-4*dt);pose+=dt*13;}
 else{stamina=Math.min(100,stamina+12*dt);pose+=dt*3;}
 bounded(player);
 if(practice())return;
 if(duel.tick(elapsed,!!flight)){cancelShot();duel.swap(duel.side==='player'?'rival':'player','SHOT CLOCK · TURNOVER');rival.x=780;rival.y=390;player.x=600;player.y=390;return;}
 if(flight)return;
 const gap=distance(player,rival);
 if(duel.side==='player'){
  const target=rivalDefenseTarget(rivalStyle,player);
  if(duel.freeze===0)moveToward(rival,target,rival.speed*dt*(duel.protection>0?.34:1));separate(player,rival);
  if(duel.protection===0&&gap<64&&!hold){duel.rivalWindup+=dt;if(duel.rivalWindup>(1.35-difficulty*.18)/RIVALS[rivalStyle].steal){duel.swap('rival','POKED AWAY · DEFEND');cancelShot();}}else duel.rivalWindup=0;
 }else{
  const target=rivalAttackTarget(rivalStyle,duel.elapsed);
  const blocked=gap<105&&guard();
  moveToward(rival,target,rival.speed*dt*(blocked?.22:1));separate(rival,player);
  if(rival.x<RIVALS[rivalStyle].shootX||duel.clock<3){duel.rivalWindup+=dt;if(duel.rivalWindup>.7){const contested=distance(player,rival);flight={started:performance.now(),x:rival.x,y:rival.y,pts:rivalStyle==='sniper'&&rival.x>620||rival.x>660?3:2,made:Math.random()<Math.max(.05,Math.min(.98,duel.rivalAim(contested,guard(),difficulty)+RIVALS[rivalStyle].rangeBonus)),timing:'green',side:'rival'};duel.last=contested<110?'CONTESTED SHOT':'RIVAL SHOOTS';duel.rivalWindup=0;}}else duel.rivalWindup=0;
 }
}
function drawCourt(t=performance.now(),sampleFrame=false){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(sampleFrame?t:undefined);
 const target=courtCamera(player,rival,duel.side==='player'?1040:240,wideCamera||!running||practice());
 const ease=reduceMotion.matches||!sampleFrame?1:.18;
 cam.zoom+=(target.zoom-cam.zoom)*ease;cam.x+=(target.x-cam.x)*ease;cam.y+=(target.y-cam.y)*ease;
 const z=Math.max(1,cam.zoom),cw=1280/z,ch=720/z,cx=Math.max(0,Math.min(1280-cw,cam.x)),cy=Math.max(0,Math.min(720-ch,cam.y));
 canvas.dataset.cameraZoom=z.toFixed(2);
 if(z>1.005)ctx.drawImage(cameraArt,cx,cy,cw,ch,0,0,w,h);
 ctx.save();ctx.scale(w/1280,h/720);ctx.scale(z,z);ctx.translate(-cx,-cy);ctx.translate(0,92);ctx.scale(1,.86);
 const f=flight,p=f?Math.min(1,Math.max(0,(t-f.started)/SHOT_FLIGHT_MS)):0;
 const playerShift=reduceMotion.matches?0:hold?Math.min(7,Math.max(0,(t-hold.at)/24)):f&&p<.62?-Math.sin(p/.62*Math.PI)*13:0;
 const advance=f?.side==='player'&&(f.dunk||f.layup)?Math.sin(p*Math.PI*.5):0;
 const actorX=player.x+(1040-player.x)*advance*.78,actorY=player.y+(360-player.y)*advance-(f?.dunk?Math.sin(p*Math.PI)*36:0);
 if(!reduceMotion.matches&&t<spinUntil){const q=Math.max(0,Math.min(1,(t-spinUntil+280)/280));ctx.save();ctx.globalAlpha=.22;for(let i=1;i<=3;i++){const k=Math.max(0,q-i*.12);sprites.actor(ctx,spinFrom.x+(spinTo.x-spinFrom.x)*k,spinFrom.y+(spinTo.y-spinFrom.y)*k,pose-i,true,'run',false);}ctx.restore();ctx.save();ctx.strokeStyle='#e3b7ff';ctx.lineWidth=4;ctx.globalAlpha=.75;ctx.beginPath();ctx.ellipse(actorX,actorY,48,29,0,q*6.28,q*6.28+4);ctx.stroke();ctx.restore();}
 sprites.actor(ctx,actorX,actorY+playerShift-(t<blockFlash?Math.sin((blockFlash-t)/400*Math.PI)*22:0),pose,true,t<blockFlash?'shoot':guard()?'guard':f?.side==='player'?'shoot':hold||t<fakeUntil?'set':'run',f?.dunk===true);
 sprites.actor(ctx,rival.x,rival.y,duel.elapsed*11,false,f?.side==='rival'||duel.freeze>0?'shoot':duel.side==='player'?'guard':'run',false,RIVALS[rivalStyle].color);
 if(f){
  const rim=f.side==='player'?1040:240;const rimX=f.made?rim:rim+(f.timing==='early'?-32:30);
  const rimY=f.made?360:377;
  const x=f.x+(rimX-f.x)*p,y=f.y+(rimY-f.y)*p-(reduceMotion.matches?0:Math.sin(p*Math.PI)*(f.dunk?170:110));
  if(!reduceMotion.matches){ctx.save();ctx.strokeStyle=f.made?'#fff0a9':'#f7ab5d';ctx.lineWidth=f.dunk?9:5;ctx.globalAlpha=.5;ctx.beginPath();for(let i=0;i<7;i++){const k=Math.max(0,p-i*.025),tx=f.x+(rimX-f.x)*k,ty=f.y+(rimY-f.y)*k-Math.sin(k*Math.PI)*(f.dunk?170:110);if(i===0)ctx.moveTo(tx,ty);else ctx.lineTo(tx,ty);}ctx.stroke();ctx.restore();}
  ctx.drawImage(sprites.ball,x-16,y-16,32,32);
  if(!reduceMotion.matches&&f.dunk&&p>.72){const q=(p-.72)/.28;ctx.save();ctx.globalAlpha=1-q*.65;ctx.strokeStyle='#ffe9a4';ctx.lineWidth=3;for(let i=0;i<10;i++){const a=i*Math.PI/5;ctx.beginPath();ctx.moveTo(rim+Math.cos(a)*24,360+Math.sin(a)*18);ctx.lineTo(rim+Math.cos(a)*(38+q*33),360+Math.sin(a)*(28+q*24));ctx.stroke();}ctx.restore();}
  if(!reduceMotion.matches&&f.made&&f.timing==='green'&&p>.82){
   ctx.globalAlpha=Math.min(1,(p-.82)*5);ctx.strokeStyle='#70f9be';ctx.lineWidth=2;
   ctx.beginPath();ctx.ellipse(rim,360,14+24*p,7+9*p,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
  }
 }else{const owner=practice()||duel.side==='player'?player:rival;const bounce=reduceMotion.matches?0:Math.abs(Math.sin(pose))*29;ctx.drawImage(sprites.ball,owner.x+20,owner.y+(owner===player&&t<fakeUntil?-53:10-bounce),27,27);}
 for(const [p,isPlayer] of [[{x:actorX,y:actorY},true],[rival,false]] as const){ctx.strokeStyle=isPlayer?'#a6ffcb':'#ffa089';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(p.x,p.y+29,35,12,0,0,Math.PI*2);ctx.stroke();ctx.font='900 18px system-ui';ctx.fillStyle=isPlayer?'#ddffdb':'#ffd3c7';ctx.textAlign='center';ctx.strokeStyle='#111e22';ctx.lineWidth=4;ctx.strokeText(isPlayer?'YOU':'RIVAL',p.x,p.y-76);ctx.fillText(isPlayer?'YOU':'RIVAL',p.x,p.y-76);}
 if(duel.takeover>0){ctx.save();ctx.strokeStyle='#f9d47a';ctx.lineWidth=4;ctx.globalAlpha=.65;ctx.beginPath();ctx.ellipse(actorX,actorY+25,46+Math.sin(t/80)*4,16,0,0,Math.PI*2);ctx.stroke();if(!reduceMotion.matches){ctx.strokeStyle='#fff2a5';ctx.lineWidth=2;for(let i=0;i<8;i++){const a=i*Math.PI/4+t/290,r=44+Math.sin(t/110+i)*10;ctx.beginPath();ctx.moveTo(actorX+Math.cos(a)*r,actorY+Math.sin(a)*r*.56);ctx.lineTo(actorX+Math.cos(a)*(r+12),actorY+Math.sin(a)*(r+12)*.56);ctx.stroke();}}ctx.restore();}
 if(!reduceMotion.matches&&t<blockFlash){const q=1-(blockFlash-t)/400;ctx.save();ctx.globalAlpha=1-q;ctx.strokeStyle='#b6fff1';ctx.lineWidth=4;for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(player.x+Math.cos(a)*24,player.y-20+Math.sin(a)*20);ctx.lineTo(player.x+Math.cos(a)*(45+80*q),player.y-20+Math.sin(a)*(35+60*q));ctx.stroke();}ctx.restore();}
 if(t<fxUntil){ctx.globalAlpha=Math.min(1,(fxUntil-t)/300);ctx.font='900 38px system-ui';ctx.fillStyle='#f7d788';ctx.textAlign='center';ctx.strokeStyle='#10191b';ctx.lineWidth=6;ctx.strokeText(fxText,cx+cw/2,(cy+ch*.13-92)/.86);ctx.fillText(fxText,cx+cw/2,(cy+ch*.13-92)/.86);ctx.globalAlpha=1;}
 ctx.restore();
 // Compact tactical radar makes off-screen court positions legible.
 if(z>1.015){const mw=74,mh=43,mx=w-mw-8,my=8;ctx.save();ctx.fillStyle='#07171de0';ctx.fillRect(mx,my,mw,mh);ctx.strokeStyle='#e2c98d';ctx.lineWidth=.8;ctx.strokeRect(mx,my,mw,mh);ctx.beginPath();ctx.moveTo(mx+mw/2,my);ctx.lineTo(mx+mw/2,my+mh);ctx.stroke();for(const [p,color] of [[player,'#6affb4'],[rival,'#ff967f']] as const){ctx.fillStyle=color;ctx.beginPath();ctx.arc(mx+p.x/1280*mw,my+p.y/720*mh,3,0,Math.PI*2);ctx.fill();}ctx.strokeStyle='#ffffff55';ctx.strokeRect(mx+cx/1280*mw,my+cy/720*mh,cw/1280*mw,ch/720*mh);ctx.restore();}
}
function loop(t:number){
 if(!running||paused)return;if(mode==='online'&&(!relayReady()||roundPeer!==peerId)){stopCourt('FRIEND CONNECTION LOST · RELAY ABANDONED · NO REWARD');return;}const elapsed=Math.max(0,(t-last)/1000||0),dt=Math.min(.035,elapsed);last=t;
 update(dt,elapsed);if(flight&&t-flight.started>=SHOT_FLIGHT_MS)settleShot();syncCourtPositions();
 if(running){updateMeter(t);if(t-lastHud>=100){syncHud();lastHud=t;}arcade.frame(loop);}
 drawCourt(t,running);
}
async function finish(){if(!running)return;running=false;paused=false;app.classList.remove('rck-playing');($<HTMLButtonElement>('#start')).disabled=false;$('#mode').removeAttribute('disabled');$('#difficulty').removeAttribute('disabled');$('#rivalStyle').removeAttribute('disabled');($<HTMLButtonElement>('#pause')).disabled=true;($<HTMLButtonElement>('#exit')).disabled=true;resetInput();flight=null;updateMeter(performance.now());app.dataset.gameplayActive='false';relayControls();if(mode==='online'){duel.last='UNRANKED RELAY COMPLETE · NO CAREER REWARD';$('#log').textContent=`YOUR AI COURT SCORE ${pScore} · Friend last received score ${peerScore} · No verified winner, XP or career rewards.`;syncHud();return;}coins+=matchCoins;careerBlocks+=duel.blocks;careerLayups+=duel.layups;careerTakeovers+=duel.activations;const won=pScore>rScore;const final=pScore*650+combo*180+(won?3500:500)+career*220;best=Math.max(best,final);if(won){wins++;if(mode==='career')career++;if(mode==='street11')streetTitles++;coins+=600}else coins+=120;const earned=Math.max(75,Math.floor(final/55));xp+=earned;level=1+Math.floor(xp/1200);save();renderSide();syncHud();duel.last=`${won?'COURT WON':'MATCH ENDED'} · ${pScore}-${rScore} · +${matchCoins+(won?600:120)} COINS`;syncHud();$('#log').textContent=`${won?'COURT WON':'MATCH ENDED'} • ${pScore}-${rScore} • +${earned} XP`;const cloud=await cloudGame.complete(final,mode,won?'won':'completed',readArcadeSave(SAVE));if(!arcade.disposed){$('#log').textContent+=cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(cloud==='synced')void loadLeaders();}}
async function auth(){const {data:{user:u}}=await supabase.auth.getUser();user=u;if(!u)return;const {data}=await supabase.from('profiles').select('username,display_name').eq('id',u.id).maybeSingle();profile=data;$('#playerName').textContent=String(data?.display_name||data?.username||'COURT KING').toUpperCase();$('#net').textContent='SIGNED IN · ROOM AVAILABLE';loadLeaders()}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(6);$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<div class="rck-player"><span>${i+1}. ${escapeGameText(x.display_name||x.username||'PLAYER')}</span><b>${Number(x.score).toLocaleString()}</b></div>`).join('')||'<p class="rck-log">Be the first Court Legend.</p>'}
async function openRelay(op:'create'|'join'){
 if(!user){toast('TAP IN REQUIRED');return;}if(roomBusy||room||running||arcade.disposed)return;
 const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(op==='join'&&!/^[A-Z0-9]{4,8}$/.test(code)){toast('ENTER A VALID ROOM CODE');return;}
 roomBusy=true;relayControls();const revision=++connectionRevision;
 try{const raw=await enterGameRoom(GAME_SLUG,op,op==='create'?{max_players:2,room_type:'private',metadata:{contract:RELAY_CONTRACT}}:{room_code:code,metadata:{contract:RELAY_CONTRACT}});
  if(arcade.disposed||revision!==connectionRevision)return;
  if(typeof raw.id!=='string'||typeof raw.room_code!=='string'||typeof raw.host_user_id!=='string'||raw.game_key!==GAME_SLUG||raw.max_players!==2||raw.room_type!=='private'||raw.metadata?.contract!==RELAY_CONTRACT||!['waiting','open','active'].includes(raw.status)){if(typeof raw.id==='string')await exitGameRoom(GAME_SLUG,raw.id);throw Error('Room unavailable');}
  room=raw;$<HTMLInputElement>('#roomCode').value=room.room_code;$<HTMLSelectElement>('#mode').value='online';relaySession=crypto.randomUUID();relaySequence=0;peerId=peerSession='';peerSequence=peerSeenAt=peerScore=membersAt=0;memberIds.clear();relayConnected=false;
  const own=trackGameRealtimeChannel(supabase.channel('rck-relay:'+room.id,{config:{presence:{key:user.id}}}));channel=own;
  own.on('presence',{event:'sync'},()=>{if(arcade.disposed||revision!==connectionRevision||!relayConnected)return;readPeer(own.presenceState());relayStatus();}).subscribe(status=>{
   if(arcade.disposed||revision!==connectionRevision)return;
   if(status==='SUBSCRIBED'){relayConnected=true;void refreshRelay();arcade.repeat(()=>void refreshRelay(),1500);}
   else{relayConnected=false;peerSeenAt=membersAt=0;memberIds.clear();arcade.clearRepeat();relayStatus();}
  });relayStatus();
 }catch{$('#roomState').textContent='ROOM UNAVAILABLE · CREATE OR JOIN AGAIN';}
 finally{if(!arcade.disposed&&revision===connectionRevision){roomBusy=false;relayControls();}}
}
function readPeer(state:Record<string,unknown[]>){
 const other=[...memberIds].find(id=>id!==user?.id)??'';
 if(!other){peerId=peerSession='';peerSequence=peerSeenAt=peerScore=0;return;}
 const entries=(state[other]??[]).filter((v):v is RelayPresence=>{const p=v as Partial<RelayPresence>;return Boolean(p&&p.room===room?.id&&p.contract===RELAY_CONTRACT&&typeof p.session==='string'&&p.session.length===36&&Number.isSafeInteger(p.sequence)&&p.sequence!>0&&Number.isSafeInteger(p.score)&&p.score!>=0&&p.score!<=1000);});
 const p=entries.sort((a,b)=>b.sequence-a.sequence)[0];
 if(!p){peerId=peerSession='';peerSequence=peerSeenAt=peerScore=0;return;}
 if(peerId!==other||peerSession!==p.session||p.sequence>peerSequence){peerId=other;peerSession=p.session;peerSequence=p.sequence;peerSeenAt=Date.now();peerScore=p.score;}
}
async function refreshRelay(){
 if(relayChecking||!room||!user||!channel||!relayConnected||arcade.disposed)return;relayChecking=true;
 const own=channel,r=room,revision=connectionRevision,owner=user.id;
 try{const {data,error}=await supabase.from('game_room_members').select('user_id,role,status').eq('room_id',r.id).in('status',['active','ready']).in('role',['host','player']);
  if(arcade.disposed||revision!==connectionRevision||!relayConnected||own!==channel)return;
  if(error||!data)throw Error('Membership unavailable');
  memberIds=new Set(data.map(m=>m.user_id).filter((id):id is string=>typeof id==='string'));membersAt=Date.now();if(!memberIds.has(owner)||memberIds.size!==2){if(!memberIds.has(owner)||memberIds.size>2)throw Error('Membership mismatch');}
  readPeer(own.presenceState());
  const reply=await own.track({room:r.id,contract:RELAY_CONTRACT,session:relaySession,sequence:++relaySequence,score:mode==='online'?Math.min(1000,Math.max(0,pScore)):0});
  if(arcade.disposed||revision!==connectionRevision||own!==channel)return;if(reply!=='ok')throw Error('Presence unavailable');
 }catch{if(revision===connectionRevision){memberIds.clear();membersAt=peerSeenAt=0;}}
 finally{if(!arcade.disposed&&revision===connectionRevision){relayChecking=false;relayStatus();}}
}
async function leaveRelay(){
 if(!room||roomBusy)return;roomBusy=true;relayControls();if(running&&mode==='online')stopCourt('RELAY ABANDONED · NO MATCH REWARD');const r=room,own=channel;connectionRevision++;arcade.clearRepeat();relayConnected=false;relayChecking=false;memberIds.clear();membersAt=peerSeenAt=0;peerId='';channel=null;app.dataset.courtRelayReady='false';try{if(own)await releaseGameRealtimeChannel(own);}catch{}
 try{await exitGameRoom(GAME_SLUG,r.id);room=null;$('#roomState').textContent='ROOM LEFT · NO RELAY REWARDS';}catch{$('#roomState').textContent='COULD NOT CONFIRM LEAVE · RETRY LEAVE';}
 finally{roomBusy=false;relayControls();}
}
function stopCourt(reason:string){if(!running)return;running=false;paused=false;arcade.clearFrame();resetInput();flight=null;app.dataset.gameplayActive='false';app.classList.remove('rck-playing');$<HTMLButtonElement>('#start').disabled=false;$('#mode').removeAttribute('disabled');$('#difficulty').removeAttribute('disabled');$('#rivalStyle').removeAttribute('disabled');$<HTMLButtonElement>('#pause').disabled=true;$<HTMLButtonElement>('#exit').disabled=true;$('#pause').textContent='PAUSE';duel.last=reason;$('#log').textContent=reason;updateMeter(performance.now());syncHud();drawCourt();relayControls();}
function resetInput(){stick.reset();keys.clear();moveButtons.clear();defendButtons.clear();cancelShot();}
const editable=(target:EventTarget|null)=>target instanceof HTMLElement&&Boolean(target.closest('input,select,textarea,[contenteditable]'));
const keyMoves=new Set(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s','e']);
window.addEventListener('keydown',e=>{
 if(!running||paused||editable(e.target)||e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(keyMoves.has(k)){if(k.startsWith('arrow'))e.preventDefault();keys.add(k);}
 if(e.code==='Space'&&!(e.target instanceof HTMLElement&&e.target.closest('button:not([data-act="shoot"]),a'))){e.preventDefault();if(!e.repeat)beginShot('keyboard',eventTime(e));}
 if(k==='shift'&&!e.repeat)dash();if(k==='e'&&!e.repeat)steal();if(k==='f'&&!e.repeat)dunk();if(k==='q'&&!e.repeat)layup();if(k==='r'&&!e.repeat)counter();if(k==='v'&&!e.repeat)fake();if(k==='c'&&!e.repeat)spin();if(k==='t'&&!e.repeat)takeover();
});
window.addEventListener('keyup',e=>{
 keys.delete(e.key.toLowerCase());
 if(e.code==='Space'&&hold?.source==='keyboard'){e.preventDefault();if(editable(e.target))cancelShot('keyboard');else releaseShot('keyboard',eventTime(e));}
});
document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(b=>{
 const a=b.dataset.act!;
 if(a==='dash'){b.onclick=dash;return;}if(a==='dunk'){b.onclick=dunk;return;}if(a==='layup'){b.onclick=layup;return;}if(a==='counter'){b.onclick=counter;return;}if(a==='fake'){b.onclick=fake;return;}if(a==='spin'){b.onclick=spin;return;}
 b.onpointerdown=e=>{
  if(!running||paused||e.button!==0)return;
  if(a==='shoot'){if(!beginShot(e.pointerId,eventTime(e)))return;}
  else if(a==='defend'){defendButtons.add(e.pointerId);steal();}
  else moveButtons.set(e.pointerId,a);
  b.setPointerCapture(e.pointerId);
 };
 const cancel=(e:PointerEvent)=>{moveButtons.delete(e.pointerId);defendButtons.delete(e.pointerId);cancelShot(e.pointerId);};
 b.onpointerup=e=>{if(a==='shoot')releaseShot(e.pointerId,eventTime(e));moveButtons.delete(e.pointerId);defendButtons.delete(e.pointerId);};
 b.onpointercancel=cancel;b.onlostpointercapture=cancel;
});
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();if(running&&!paused)$('#pause').click();}});
const onResize=()=>{if(scene.resize())drawCourt();};
const resizeObserver=new ResizeObserver(onResize);resizeObserver.observe(canvas);
$('#takeover').onclick=takeover;$('#cameraMode').onclick=()=>{wideCamera=!wideCamera;$('#cameraMode').setAttribute('aria-pressed',String(wideCamera));$('#cameraMode').textContent=wideCamera?'CAM · FULL':'CAM · ACTION';if(!running||paused)drawCourt();};$('#start').onclick=start;$('#pause').onclick=()=>{if(!running)return;if(paused){if(mode==='online'&&(!relayReady()||roundPeer!==peerId)){stopCourt('FRIEND CONNECTION LOST · RELAY ABANDONED · NO REWARD');return;}paused=false;last=performance.now();if(flight)flight.started+=last-pauseAt;if(spinUntil)spinUntil+=last-pauseAt;if(fakeUntil>pauseAt)fakeUntil+=last-pauseAt;app.dataset.gameplayActive='true';$('#pause').textContent='PAUSE';arcade.frame(loop);}else{paused=true;pauseAt=performance.now();resetInput();arcade.clearFrame();app.dataset.gameplayActive='false';syncHud();$('#pause').textContent='RESUME';}};$('#exit').onclick=()=>stopCourt('MATCH ABANDONED · NO MATCH REWARD');$('#createRoom').onclick=()=>void openRelay('create');$('#joinRoom').onclick=()=>void openRelay('join');$('#leaveRoom').onclick=()=>void leaveRelay();relayControls();load();void auth();onResize();updateMeter(performance.now());
window.addEventListener('pagehide',()=>{running=false;resetInput();resizeObserver.disconnect();connectionRevision++;arcade.dispose();try{if(!practice()&&mode!=='online')save();}catch{}const previous=channel;channel=null;if(previous)void releaseGameRealtimeChannel(previous);},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
