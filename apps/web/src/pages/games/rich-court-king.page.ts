import {createArcadeScene} from './arcade-scene';
import {paintMoneyRoadCourt,courtSprites} from './rich-court-art';
import {GREEN_RADIUS,SHOT_FLIGHT_MS,shotTarget,shotPower,courtReleaseOffsetMs,judgeCourtShot} from './rich-court-shot';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
const cloudGame=createArcadePersistence('rich-court-king');
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
const arcade=createArcadeLifecycle();let connectionRevision=0;
import { supabase } from '../../core/supabase/client';
import {bindArcadeThumbstick} from './arcade-thumbstick';
import './rich-court-king.css';

type Rival={x:number;y:number;speed:number;steal:number};
const GAME_ID='d38276c8-27d5-459b-bc15-a715f6ff30d5',SAVE='rb-rck-v1';
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="rck-shell"><div class="rck-wrap"><header class="rck-top"><a href="/gaming.html">← GAMING HQ</a><div class="rck-brand"><small>ELITE SPORTS 01 / 04</small><h1>RICH COURT KING</h1></div><span class="rck-status" id="net">OFFLINE COURT READY</span></header><section class="rck-hero"><div><small class="rck-kicker">CAREER • SHOT CREATION • DEFENSE • LOCAL • REALTIME • OFFLINE</small><h2>OWN THE <br>COURT.</h2><p>Control your player, create space, time green-release jumpers, defend elite rivals, build stamina, unlock signature moves, climb ranked leaderboards, and synchronize every game with Gaming, Sports, Profile, XP and tournaments.</p></div><div class="rck-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>CAREER WINS</small><strong id="wins">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article></div></section><section class="rck-grid"><div class="rck-stage"><div class="rck-hud"><div class="rck-hud-box"><b id="playerName">COURT KING</b><div class="rck-bar"><i id="stamina"></i></div><small id="staminaText">100 STAMINA</small></div><div class="rck-score"><span id="pScore">0</span>–<span id="rScore">0</span></div><div class="rck-hud-box"><b id="clock">02:00</b><small id="meterText">SHOT METER READY</small></div></div><div class="rck-stagebar"><span>MONEY ROAD / SKYLINE COURT</span><button class="rck-btn primary" id="start">TIP OFF</button></div><canvas id="court" width="1280" height="720" aria-label="Rich Court King basketball court"></canvas><div class="rck-shot-readout" id="shotReadout" data-timing="ready"><div id="shotTrack" class="rck-shot-track" aria-hidden="true"><i id="zone"></i><i id="meter"></i></div><p id="shotFeedback" aria-live="polite">Hold Shoot, then let go in the green zone.</p><small id="shotDetail">The marker shows where you released.</small></div><div class="rck-controls" data-direction-mode="stick"><div class="rck-stick" id="moveStick" role="group" aria-label="Drag to move" data-active="false"><i data-stick-knob aria-hidden="true"></i><span aria-hidden="true">MOVE</span></div><button class="rck-btn" data-act="left">LEFT</button><button class="rck-btn" data-act="up">UP</button><button class="rck-btn" data-act="down">DOWN</button><button class="rck-btn" data-act="right">RIGHT</button><button class="rck-btn" data-act="dash">CROSSOVER</button><button class="rck-btn" data-act="defend">DEFEND</button><button class="rck-btn primary" data-act="shoot" aria-describedby="shotFeedback">HOLD SHOOT</button><button type="button" class="rck-move-toggle" id="moveMode" aria-pressed="false">Use arrow buttons</button></div></div><aside class="rck-side"><section class="rck-card"><h3>COURT COMMAND</h3><select class="rck-select" id="mode"><option value="career">CAREER CAMPAIGN</option><option value="survival">KING OF THE COURT</option><option value="local">LOCAL VERSUS</option><option value="online">REALTIME RANKED</option></select><select class="rck-select" id="difficulty"><option value="1">ROOKIE RIVAL</option><option value="2" selected>ELITE RIVAL</option><option value="3">BOSS RIVAL</option></select><p class="rck-log" id="log">Pick a mode and difficulty, then tap Tip Off above the court.</p></section><section class="rck-card"><h3>CAREER MISSIONS</h3><div id="missions"></div></section><section class="rck-card"><h3>SIGNATURE UPGRADES</h3><div id="upgrades"></div></section><section class="rck-card"><h3>REALTIME ARENA</h3><input class="rck-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="rck-row"><button class="rck-btn primary" id="createRoom">CREATE</button><button class="rck-btn" id="joinRoom">JOIN</button></div><p class="rck-log" id="roomState">Tap In required for ranked rooms.</p></section><section class="rck-card"><h3>COURT LEADERBOARD</h3><div id="leaders"></div></section></aside></section><footer class="rck-footer">RICH COURT KING v1.0 • ORIGINAL SPORTS RUNTIME • GAMING + SPORTS + PROFILE SYNC</footer></div></main>`;
const $=<T extends HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#court'),ctx=canvas.getContext('2d',{alpha:false})!;
const scene=createArcadeScene(canvas,ctx,paintMoneyRoadCourt,2.5),sprites=courtSprites();
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const meter=$('#meter'),zone=$('#zone'),track=$('#shotTrack'),feedback=$('#shotFeedback'),detail=$('#shotDetail'),readout=$('#shotReadout'),meterText=$('#meterText');
zone.style.width=`${GREEN_RADIUS*2}%`;
const shotButton=$<HTMLButtonElement>('[data-act="shoot"]');
const releaseLabels={green:'Green release',early:'Early release',late:'Late release'} as const;
type CourtTiming=keyof typeof releaseLabels;
const moveButtons=new Map<number,string>(),defendButtons=new Set<number>();
let hold:{source:number|'keyboard';at:number;target:number}|null=null;
let flight:{started:number;x:number;y:number;pts:number;made:boolean;timing:CourtTiming}|null=null;
let releaseTarget:number|null=null;
let lastHud=0,lastPower=0,cued=false;

let user:any=null,profile:any=null,room:any=null,channel:any=null,running=false,last=0,timeLeft=120,mode='career',difficulty=2,pScore=0,rScore=0,best=0,xp=0,level=1,wins=0,career=1,stamina=100,combo=0,coins=0,keys=new Set<string>();
const stick=bindArcadeThumbstick($('#moveStick'),()=>running);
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
function save(){writeArcadeSave(SAVE,{best,xp,level,wins,career,coins,upgrades:[...upgrades]})}
function load(){try{const s=readArcadeSave(SAVE) as any;best=s.best||0;xp=s.xp||0;level=s.level||1;wins=s.wins||0;career=s.career||1;coins=s.coins||0;(s.upgrades||[]).forEach((x:string)=>upgrades.add(x))}catch{}renderSide();syncHud()}
function missions(){return[{t:'Score 5 baskets',v:pScore,g:10},{t:'Build a 3-shot streak',v:combo,g:3},{t:'Win the matchup',v:running?0:pScore>rScore?1:0,g:1}]}
function renderSide(){$('#missions').innerHTML=missions().map(m=>`<div class="rck-up"><div><b>${m.t}</b><small>${Math.min(m.v,m.g)} / ${m.g}</small></div><span>${m.v>=m.g?'✓':'ACTIVE'}</span></div>`).join('');const list=[['handle','ELITE HANDLES',450],['range','LOGO RANGE',600],['clamp','LOCKDOWN CLAMP',700],['crown','CROWN FINISHER',900]] as const;$('#upgrades').innerHTML=list.map(([k,n,c])=>`<div class="rck-up"><div><b>${n}</b><small>${upgrades.has(k)?'EQUIPPED':`${c} COINS`}</small></div><button class="rck-btn" data-up="${k}" data-cost="${c}" ${upgrades.has(k)?'disabled':''}>${upgrades.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="rck-log">Court Coins: <b>${coins}</b></p>`;document.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(b=>b.onclick=()=>{const c=Number(b.dataset.cost);if(coins<c)return toast('MORE COURT COINS NEEDED');coins-=c;upgrades.add(b.dataset.up!);save();renderSide()})}
function syncHud(){$('#pScore').textContent=String(pScore);$('#rScore').textContent=String(rScore);$('#xp').textContent=String(xp);$('#level').textContent=String(level);$('#wins').textContent=String(wins);$('#best').textContent=String(best);$('#stamina').style.width=`${stamina}%`;$('#staminaText').textContent=`${Math.round(stamina)} STAMINA`;$('#clock').textContent=`${Math.floor(timeLeft/60).toString().padStart(2,'0')}:${Math.floor(timeLeft%60).toString().padStart(2,'0')}`}
function start(){if(arcade.disposed)return;arcade.clearFrame();resetInput();flight=null;lastPower=0;releaseTarget=null;last=performance.now();lastHud=0;setShotPhase('ready');setFeedback('Hold Shoot, then let go in the green zone.','The marker shows where you released.');mode=($('#mode') as HTMLSelectElement).value;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);running=true;app.dataset.gameplayActive='true';timeLeft=mode==='survival'?180:120;pScore=rScore=combo=0;stamina=100;player.x=370;player.y=390;rival.x=780;rival.y=390;rival.speed=130+difficulty*35;rival.steal=.1+difficulty*.08;$('#log').textContent=`CAREER ${career} • ${mode.toUpperCase()} • Create space and release inside the green window.`;syncHud();updateMeter(last);cloudGame.begin(user?.id);arcade.frame(loop)}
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
 if(!running||hold||flight||stamina<12)return false;
 hold={source,at,target:shotTarget(hoopDistance(),upgrades.has('range'))};
 lastPower=0;releaseTarget=null;setShotPhase('charging');
 setFeedback('Let go in the green zone.','One motion. Release before the meter tops out.');updateMeter(at);return true;
}
function releaseShot(source:number|'keyboard',at:number){
 if(!hold||hold.source!==source||!running)return;
 const heldMs=at-hold.at,power=shotPower(heldMs),target=hold.target;hold=null;lastPower=power;releaseTarget=target;
 const distance=hoopDistance(),contested=Math.hypot(player.x-rival.x,player.y-rival.y)<95;
 const {timing,chance}=judgeCourtShot(power,target,contested,upgrades.has('handle'));
 flight={started:performance.now(),x:player.x+20,y:player.y+15,pts:distance>420?3:2,made:Math.random()<chance,timing};
 const timingHint=timing==='green'?'Inside the green window.':`Aim about ${courtReleaseOffsetMs(heldMs,target)} ms ${timing==='early'?'later':'earlier'} next time.`;
 setShotPhase(timing);setFeedback(releaseLabels[timing]+' · In the air',timingHint+(contested?' Defender close.':' Open shot.'));
 stamina=Math.max(0,stamina-12);updateMeter(at);syncHud();
}
function settleShot(){
 if(!flight)return;const {made,pts,timing}=flight;flight=null;
 if(made){pScore+=pts;combo++;coins+=40*pts+combo*8;}else combo=0;
 setFeedback(releaseLabels[timing]+(made?` · +${pts} points`:' · Miss'));
 renderSide();syncHud();updateMeter(performance.now());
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
 const text=green?'RELEASE NOW':hold?(power>target+GREEN_RADIUS?'PAST GREEN':'KEEP HOLDING'):flight?'SHOT IN THE AIR':'SHOT METER READY';
 if(meterText.textContent!==text)meterText.textContent=text;
}
function movement(){
 let left=keys.has('arrowleft')||keys.has('a'),right=keys.has('arrowright')||keys.has('d'),up=keys.has('arrowup')||keys.has('w'),down=keys.has('arrowdown')||keys.has('s');
 for(const k of moveButtons.values()){if(k==='left')left=true;if(k==='right')right=true;if(k==='up')up=true;if(k==='down')down=true;}
 const stickVector=stick.read();
 return (left||right||up||down)?{dx:Number(right)-Number(left),dy:Number(down)-Number(up)}:stickVector;
}
function dash(){if(!running||stamina<18)return;stamina-=18;const boost=upgrades.has('handle')?130:90;const {dx,dy}=movement();player.x+=dx*boost;player.y+=dy*boost;toast('CROSSOVER')}
function update(dt:number){
 timeLeft-=dt;if(timeLeft<=0){timeLeft=0;return void finish();}
 const {dx,dy}=movement();
 if(dx||dy){const l=Math.max(1,Math.hypot(dx,dy));player.x+=dx/l*player.speed*dt;player.y+=dy/l*player.speed*dt;stamina=Math.max(0,stamina-7*dt);}
 else stamina=Math.min(100,stamina+10*dt);
 player.x=Math.max(80,Math.min(1160,player.x));player.y=Math.max(110,Math.min(610,player.y));
 const d=Math.hypot(player.x-rival.x,player.y-rival.y);rival.x+=(player.x-rival.x)/Math.max(d,1)*rival.speed*dt;rival.y+=(player.y-rival.y)/Math.max(d,1)*rival.speed*dt;
 if(Math.random()<dt*(.18+difficulty*.08)){const defense=keys.has('e')||defendButtons.size>0||upgrades.has('clamp');const make=Math.random()>.48-difficulty*.08-(defense?.18:0);if(make)rScore+=Math.random()>.6?3:2;}
}
function drawCourt(t=performance.now(),sampleFrame=false){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(sampleFrame?t:undefined);ctx.save();ctx.scale(w/1280,h/720);ctx.translate(0,92);ctx.scale(1,.86);
 const f=flight,p=f?Math.min(1,Math.max(0,(t-f.started)/SHOT_FLIGHT_MS)):0;
 const playerShift=reduceMotion.matches?0:hold?Math.min(7,Math.max(0,(t-hold.at)/24)):f&&p<.62?-Math.sin(p/.62*Math.PI)*13:0;
 ctx.drawImage(sprites.player,player.x-40,player.y-43+playerShift,80,80);
 ctx.drawImage(sprites.rival,rival.x-40,rival.y-43,80,80);
 if(f){
  const rimX=f.made?1040:f.timing==='early'?1008:1070;
  const rimY=f.made?360:377;
  const x=f.x+(rimX-f.x)*p,y=f.y+(rimY-f.y)*p-(reduceMotion.matches?0:Math.sin(p*Math.PI)*110);
  ctx.drawImage(sprites.ball,x-16,y-16,32,32);
  if(!reduceMotion.matches&&f.made&&f.timing==='green'&&p>.82){
   ctx.globalAlpha=Math.min(1,(p-.82)*5);ctx.strokeStyle='#70f9be';ctx.lineWidth=2;
   ctx.beginPath();ctx.ellipse(1040,360,14+24*p,7+9*p,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;
  }
 }else ctx.drawImage(sprites.ball,player.x+16,player.y+5+playerShift,27,27);
 ctx.restore();
}
function loop(t:number){
 if(!running)return;const dt=Math.max(0,Math.min(.035,(t-last)/1000||0));last=t;
 update(dt);if(flight&&t-flight.started>=SHOT_FLIGHT_MS)settleShot();
 if(running){if(hold||flight)updateMeter(t);if(t-lastHud>=100){syncHud();lastHud=t;}arcade.frame(loop);}
 drawCourt(t,running);
}
async function finish(){if(!running)return;running=false;resetInput();settleShot();updateMeter(performance.now());app.dataset.gameplayActive='false';const won=pScore>rScore;const final=pScore*650+combo*180+(won?3500:500)+career*220;best=Math.max(best,final);if(won){wins++;career++;coins+=600}else coins+=120;const earned=Math.max(75,Math.floor(final/55));xp+=earned;level=1+Math.floor(xp/1200);save();renderSide();syncHud();$('#log').textContent=`${won?'COURT WON':'MATCH ENDED'} • ${pScore}-${rScore} • +${earned} XP`;const cloud=await cloudGame.complete(final,mode,won?'won':'completed',readArcadeSave(SAVE));if(!arcade.disposed){$('#log').textContent+=cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(cloud==='synced')void loadLeaders();}}
async function auth(){const {data:{user:u}}=await supabase.auth.getUser();user=u;if(!u)return;const {data}=await supabase.from('profiles').select('username,display_name').eq('id',u.id).maybeSingle();profile=data;$('#playerName').textContent=String(data?.display_name||data?.username||'COURT KING').toUpperCase();$('#net').textContent='ONLINE RANKED READY';loadLeaders()}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(6);$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<div class="rck-player"><span>${i+1}. ${escapeGameText(x.display_name||x.username||'PLAYER')}</span><b>${Number(x.score).toLocaleString()}</b></div>`).join('')||'<p class="rck-log">Be the first Court Legend.</p>'}
async function createRoom(){if(!user)return toast('TAP IN REQUIRED');const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data,error}=await supabase.from('game_rooms').insert({game_id:GAME_ID,room_code:code,host_user_id:user.id,status:'waiting',max_players:2,room_type:'realtime_sports',metadata:{difficulty}}).select().single();if(error)return toast('ROOM UNAVAILABLE');room=data;($('#roomCode') as HTMLInputElement).value=code;connectRoom()}
async function joinRoom(){if(!user)return toast('TAP IN REQUIRED');const code=($('#roomCode') as HTMLInputElement).value.trim().toUpperCase();const {data}=await supabase.from('game_rooms').select('*').eq('game_id',GAME_ID).eq('room_code',code).maybeSingle();if(!data)return toast('ROOM NOT FOUND');room=data;connectRoom()}
async function connectRoom(){const revision=++connectionRevision;arcade.clearRepeat();const previous=channel;channel=null;if(previous)await supabase.removeChannel(previous).catch(()=>undefined);if(arcade.disposed||revision!==connectionRevision)return;channel=supabase.channel(`rck-${room.room_code}`,{config:{broadcast:{self:false},presence:{key:user.id}}}).on('broadcast',{event:'score'},({payload})=>{if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`ROOM ${room.room_code} • Rival ${payload?.score||0} pts`}).subscribe(async (status:string)=>{if(!arcade.disposed&&revision===connectionRevision&&status==='SUBSCRIBED'){await channel.track({name:profile?.display_name||profile?.username||'Player'});if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`ROOM ${room.room_code} • RANKED CONNECTED`;arcade.repeat(()=>channel.send({type:'broadcast',event:'score',payload:{id:user.id,score:pScore}}),700)}})}
function resetInput(){stick.reset();keys.clear();moveButtons.clear();defendButtons.clear();cancelShot();}
const editable=(target:EventTarget|null)=>target instanceof HTMLElement&&Boolean(target.closest('input,select,textarea,[contenteditable]'));
const keyMoves=new Set(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s','e']);
window.addEventListener('keydown',e=>{
 if(!running||editable(e.target)||e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.key.toLowerCase();
 if(keyMoves.has(k)){if(k.startsWith('arrow'))e.preventDefault();keys.add(k);}
 if(e.code==='Space'&&!(e.target instanceof HTMLElement&&e.target.closest('button:not([data-act="shoot"]),a'))){e.preventDefault();if(!e.repeat)beginShot('keyboard',eventTime(e));}
 if(k==='shift'&&!e.repeat)dash();
});
window.addEventListener('keyup',e=>{
 keys.delete(e.key.toLowerCase());
 if(e.code==='Space'&&hold?.source==='keyboard'){e.preventDefault();if(editable(e.target))cancelShot('keyboard');else releaseShot('keyboard',eventTime(e));}
});
document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(b=>{
 const a=b.dataset.act!;
 if(a==='dash'){b.onclick=dash;return;}
 b.onpointerdown=e=>{
  if(!running||e.button!==0)return;
  if(a==='shoot'){if(!beginShot(e.pointerId,eventTime(e)))return;}
  else if(a==='defend')defendButtons.add(e.pointerId);
  else moveButtons.set(e.pointerId,a);
  b.setPointerCapture(e.pointerId);
 };
 const cancel=(e:PointerEvent)=>{moveButtons.delete(e.pointerId);defendButtons.delete(e.pointerId);cancelShot(e.pointerId);};
 b.onpointerup=e=>{if(a==='shoot')releaseShot(e.pointerId,eventTime(e));moveButtons.delete(e.pointerId);defendButtons.delete(e.pointerId);};
 b.onpointercancel=cancel;b.onlostpointercapture=cancel;
});
window.addEventListener('blur',resetInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();});
const onResize=()=>{if(scene.resize())drawCourt();};
const resizeObserver=new ResizeObserver(onResize);resizeObserver.observe(canvas);
$('#start').onclick=start;$('#createRoom').onclick=createRoom;$('#joinRoom').onclick=joinRoom;load();void auth();onResize();updateMeter(performance.now());
window.addEventListener('pagehide',()=>{running=false;resetInput();resizeObserver.disconnect();connectionRevision++;arcade.dispose();try{save();}catch{}const previous=channel;channel=null;if(previous)void supabase.removeChannel(previous);},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
