import {createArcadeScene} from '../games/arcade-scene';
import {paintPortalTunnel,portalDashSprites} from './portal-dash-art';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from '../games/arcade-persistence';
const cloudGame=createArcadePersistence('portal-dash');
import {createArcadeLifecycle,escapeGameText} from '../games/arcade-lifecycle';
const arcade=createArcadeLifecycle();let connectionRevision=0;
import { supabase } from '../../core/supabase/client';
import './portal-dash.css';

type Gate={x:number;y:number;r:number};
type Hazard={x:number;y:number;vx:number;vy:number;r:number;kind:'void'|'laser'};
const GAME_ID='14a071ea-a48f-44cf-a69d-c521bab0a101',SAVE='rb-portal-dash-v1';
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="pd-shell"><div class="pd-wrap"><header class="pd-top"><a href="/gaming.html">← GAMING HQ</a><div class="pd-brand"><small>ELITE ARCADE 04 / 04</small><h1>PORTAL DASH</h1></div><span class="pd-status" id="net">OFFLINE DIMENSION READY</span></header><section class="pd-hero"><div><small class="pd-kicker">PHASE • DASH • CHAIN • SURVIVE • RACE • REALTIME</small><h2>BEND <br>SPACE.</h2><p>Control a phase runner through collapsing dimensions, chain portals at full speed, dodge void mines and laser walls, break boss gates, and climb the ranked dimensional circuit.</p><a class="pd-btn primary pd-switchback" href="/arcade/portal-dash-switchback.html">Play 3D Switchback</a><p class="pd-switchback-note">Solo survival. Branching routes. Separate device best.</p></div><div class="pd-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article></div></section><section class="pd-grid"><div class="pd-stage"><div class="pd-hud"><div class="pd-hud-box"><b id="runnerHud">PHASE RUNNER</b><small id="energyHud">ENERGY 100</small></div><div class="pd-gate" id="gateHud">GATE 1 / 12</div><div class="pd-hud-box"><b id="scoreHud">SCORE 0</b><small id="comboHud">CHAIN 1×</small></div></div><div class="pd-stagebar"><span>DIMENSION CIRCUIT</span><button class="pd-btn primary" id="start">START RUN</button></div><div class="pd-canvas-wrap"><canvas id="arena" width="1280" height="800" aria-label="Portal Dash tunnel" aria-describedby="pd-guide"></canvas></div><p class="pd-guide" id="pd-guide">Swipe anywhere on the tunnel to steer. Follow the green gates; dodge pink mines and orange lasers.</p><div class="pd-controls"><button class="pd-btn" data-act="left">LEFT</button><button class="pd-btn" data-act="right">RIGHT</button><button class="pd-btn" data-act="up">UP</button><button class="pd-btn" data-act="down">DOWN</button><button class="pd-btn primary" data-act="dash">PHASE DASH</button><button class="pd-btn gold" data-act="burst">CROWN BURST</button></div></div><aside class="pd-side"><section class="pd-card"><h3>DIMENSION COMMAND</h3><select class="pd-select" id="mode"><option value="campaign">12-GATE CAMPAIGN</option><option value="endless">ENDLESS COLLAPSE</option><option value="local">LOCAL SCORE RACE</option><option value="online">REALTIME RANKED</option></select><select class="pd-select" id="difficulty"><option value="1">ROOKIE RIFT</option><option value="2" selected>ELITE RIFT</option><option value="3">VOID ARCHITECT</option></select><p class="pd-log" id="log">Pick a mode and difficulty, then start above the tunnel.</p></section><section class="pd-card"><h3>PHASE ENGINE</h3><div class="pd-meter"><i id="energyBar"></i></div><p class="pd-log">Move freely, hit the glowing gate, and chain portals before the timer collapses. Dash passes through hazards but consumes energy.</p></section><section class="pd-card"><h3>RUNNER UPGRADES</h3><div class="pd-list" id="upgrades"></div></section><section class="pd-card"><h3>REALTIME CIRCUIT</h3><input class="pd-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="pd-row"><button class="pd-btn primary" id="createRoom">CREATE</button><button class="pd-btn" id="joinRoom">JOIN</button></div><p class="pd-log" id="roomState">Tap In required for ranked races.</p></section><section class="pd-card"><h3>PORTAL LEADERS</h3><div class="pd-list" id="leaders"></div></section></aside></section><footer class="pd-footer">PORTAL DASH v1.0 • ORIGINAL DIMENSIONAL ARCADE RUNTIME • GAMING + META + PROFILE SYNC</footer></div></main>`;
const $=<T extends HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#arena'),ctx=canvas.getContext('2d',{alpha:false})!;
const scene=createArcadeScene(canvas,ctx,paintPortalTunnel,2.5),sprites=portalDashSprites();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
type Move='left'|'right'|'up'|'down';
const pointers=new Map<number,Move>();
let gesture:{id:number;x:number;y:number;px:number;py:number;w:number;h:number;dx:number;dy:number;active:boolean;applied:boolean}|null=null;
let lastHud=0;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));

let user:any=null,channel:any=null,running=false,mode='campaign',difficulty=2,last=0,elapsed=0,score=0,best=0,xp=0,level=1,wins=0,tokens=0,gateIndex=1,combo=1,energy=100,lives=3,timeLeft=75,dashTime=0,burstCooldown=0;
const player={x:180,y:400,vx:0,vy:0,r:22};
let gate:Gate={x:1030,y:400,r:54};
let hazards:Hazard[]=[];
const keys=new Set<string>(),unlocked=new Set<string>();
const upgrades=[['core','QUANTUM CORE',6],['shield','VOID SHIELD',8],['chain','CHAIN MEMORY',9],['crown','CROWN BURST+',12]] as const;
const toast=(t:string)=>{const e=document.createElement('div');e.className='pd-toast';e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),1200)};
function save(){writeArcadeSave(SAVE,{best,xp,level,wins,tokens,unlocked:[...unlocked]})}
function load(){try{const s=readArcadeSave(SAVE) as any;best=s.best||0;xp=s.xp||0;level=s.level||1;wins=s.wins||0;tokens=s.tokens||0;(s.unlocked||[]).forEach((x:string)=>unlocked.add(x))}catch{}renderUpgrades();syncHud()}
function renderUpgrades(){$('#upgrades').innerHTML=upgrades.map(([k,n,c])=>`<div class="pd-item"><div><b>${n}</b><small>${unlocked.has(k)?'EQUIPPED':`${c} PORTAL TOKENS`}</small></div><button class="pd-btn" data-up="${k}" data-cost="${c}" ${unlocked.has(k)?'disabled':''}>${unlocked.has(k)?'✓':'UNLOCK'}</button></div>`).join('')+`<p class="pd-log">Portal tokens: <b>${tokens}</b></p>`;document.querySelectorAll<HTMLButtonElement>('[data-up]').forEach(b=>b.onclick=()=>{const c=Number(b.dataset.cost);if(tokens<c)return toast('MORE PORTAL TOKENS NEEDED');tokens-=c;unlocked.add(b.dataset.up!);save();renderUpgrades()})}
function syncHud(){$('#xp').textContent=String(xp);$('#level').textContent=String(level);$('#wins').textContent=String(wins);$('#best').textContent=String(Math.max(best,score));$('#gateHud').textContent=`GATE ${gateIndex} / ${mode==='endless'?'∞':'12'}`;$('#scoreHud').textContent=`SCORE ${score}`;$('#comboHud').textContent=`CHAIN ${combo}× • ${lives} LIFE`;$('#energyHud').textContent=`ENERGY ${Math.round(energy)} • ${Math.ceil(timeLeft)}S`;($('#energyBar') as HTMLElement).style.transform=`scaleX(${energy/100})`}
function spawnGate(){gate={x:720+Math.random()*430,y:120+Math.random()*560,r:42+Math.random()*18};const count=3+difficulty*2+Math.min(6,Math.floor(gateIndex/2));hazards=Array.from({length:count},(_,i)=>({x:360+Math.random()*780,y:90+Math.random()*620,vx:(Math.random()-.5)*(70+difficulty*35),vy:(Math.random()-.5)*(70+difficulty*35),r:18+Math.random()*22,kind:i%3===0?'laser':'void'}));}
function start(){if(arcade.disposed)return;arcade.clearFrame();resetInput();last=performance.now();lastHud=0;dashTime=0;burstCooldown=0;elapsed=0;mode=($('#mode') as HTMLSelectElement).value;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);running=true;app.dataset.gameplayActive='true';score=0;gateIndex=1;combo=1;energy=100;lives=3;timeLeft=mode==='endless'?999:75-difficulty*5;player.x=180;player.y=400;player.vx=0;player.vy=0;spawnGate();syncHud();$('#log').textContent=`${mode.toUpperCase()} • Chain portals, preserve energy, outrun the collapse.`;cloudGame.begin(user?.id);arcade.frame(loop)}
function dash(){if(!running||energy<18)return toast('ENERGY LOW');energy-=18;dashTime=unlocked.has('core')?.42:.3;const mag=560+(unlocked.has('core')?100:0),len=Math.hypot(player.vx,player.vy);player.vx=len>.01?player.vx/len*mag:mag;player.vy=len>.01?player.vy/len*mag:0;toast('PHASE DASH')}
function burst(){if(!running||burstCooldown>0||energy<55)return;energy-=55;burstCooldown=unlocked.has('crown')?5:8;hazards=[];score+=700*combo;combo=Math.min(20,combo+2);toast('CROWN BURST');syncHud()}
function hitGate(){gateIndex++;combo=Math.min(20,combo+1+(unlocked.has('chain')?1:0));const award=300*combo+Math.round(timeLeft*8);score+=award;tokens+=gateIndex%3===0?2:1;energy=Math.min(100,energy+24);timeLeft+=6;toast(gateIndex%4===0?'BOSS GATE BROKEN':'PORTAL CHAINED');if(mode!=='endless'&&gateIndex>12){void finish(true);return}spawnGate();syncHud();if(channel)void channel.send({type:'broadcast',event:'score',payload:{score,gateIndex}})}
function collide(){if(dashTime>0)return;for(const h of hazards){if(Math.hypot(player.x-h.x,player.y-h.y)<player.r+h.r){lives--;combo=1;energy=Math.max(0,energy-22);player.x=160;player.y=400;toast(unlocked.has('shield')?'VOID SHIELD ABSORBED IMPACT':'DIMENSION HIT');if(unlocked.has('shield'))lives++;if(lives<=0){void finish(false);return}break}}}
function movement(dt:number){
 let dx=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a'));
 let dy=Number(keys.has('arrowdown')||keys.has('s'))-Number(keys.has('arrowup')||keys.has('w'));
 for(const d of pointers.values()){
  if(d==='right')dx=Math.max(dx,1);if(d==='left')dx=Math.min(dx,-1);
  if(d==='up')dy=Math.min(dy,-1);if(d==='down')dy=Math.max(dy,1);
 }
 if(dashTime<=0&&gesture?.active){
  const g=gesture;g.applied=true;const tx=clamp(g.px+g.dx/g.w*1280,35,1245),ty=clamp(g.py+g.dy/g.h*800,45,755);
  const sx=tx-player.x,sy=ty-player.y,dist=Math.hypot(sx,sy),step=Math.min(dist,920*dt);
  if(dist>0){player.x+=sx*step/dist;player.y+=sy*step/dist;}
  player.vx=dist>2?sx/dist*260:0;player.vy=dist>2?sy/dist*260:0;
 }else{
  const accel=dashTime>0?0:700;
  player.vx=(player.vx+dx*accel*dt)*(1-dt*3);player.vy=(player.vy+dy*accel*dt)*(1-dt*3);
  player.x+=player.vx*dt;player.y+=player.vy*dt;
 }
 player.x=clamp(player.x,35,1245);player.y=clamp(player.y,45,755);
}
function update(dt:number){
 elapsed+=dt;timeLeft-=dt;dashTime=Math.max(0,dashTime-dt);burstCooldown=Math.max(0,burstCooldown-dt);
 energy=Math.min(100,energy+dt*(unlocked.has('core')?10:7));movement(dt);
 for(const h of hazards){
  h.x+=h.vx*dt;h.y+=h.vy*dt;
  if(h.x<60||h.x>1220)h.vx*=-1;if(h.y<70||h.y>730)h.vy*=-1;
 }
 if(Math.hypot(player.x-gate.x,player.y-gate.y)<player.r+gate.r)hitGate();
 if(running)collide();if(running&&timeLeft<=0)void finish(false);
}
function draw(activeFrameTime?:number){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(activeFrameTime);ctx.save();ctx.scale(w/1280,h/800);
 if(dashTime>0&&!reduced.matches){
  ctx.strokeStyle='#c08eff65';ctx.lineWidth=2;ctx.beginPath();
  for(let i=0;i<9;i++){
   const y=32+i*87,x=((i*173-elapsed*870)%1460+1460)%1460;
   ctx.moveTo(x,y);ctx.lineTo(x+111,y+13*(i-4));
  }
  ctx.stroke();
 }
 const gateSize=gate.r*2.48;
 ctx.drawImage(gateIndex%3===0?sprites.crown:sprites.gate,gate.x-gateSize/2,gate.y-gateSize/2,gateSize,gateSize);
 for(const h of hazards){
  const size=h.r*2.52;
  ctx.drawImage(h.kind==='laser'?sprites.laser:sprites.mine,h.x-size/2,h.y-size/2,size,size);
 }
 ctx.drawImage(dashTime>0?sprites.dash:sprites.ship,player.x-40,player.y-26,80,52);
 ctx.restore();
}
function loop(t:number){
 if(!running)return;
 const dt=Math.max(0,Math.min(.034,(t-last)/1000||0));last=t;update(dt);draw(running?t:undefined);
 if(running){if(t-lastHud>=80){syncHud();lastHud=t;}arcade.frame(loop);}
}
async function finish(won:boolean){if(!running)return;running=false;resetInput();app.dataset.gameplayActive='false';const final=Math.max(0,score+(won?2200:300)+gateIndex*180);best=Math.max(best,final);if(won)wins++;const gain=Math.max(80,Math.round(final/15));xp+=gain;level=1+Math.floor(xp/1200);save();renderUpgrades();syncHud();$('#log').textContent=won?`DIMENSION CONQUERED • +${gain} XP`:`RUN COMPLETE • +${gain} XP`;const cloud=await cloudGame.complete(final,mode,won?'won':'completed',readArcadeSave(SAVE));if(!arcade.disposed){$('#log').textContent+=cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(cloud==='synced')void loadLeaders();}}
async function auth(){const {data}=await supabase.auth.getUser();user=data.user;if(user){$('#net').textContent='CLOUD CIRCUIT ONLINE';$('#roomState').textContent='Ranked portal rooms ready.'}}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(5);$('#leaders').innerHTML=(data||[]).map((r:any,i)=>`<div class="pd-item"><b>#${i+1} ${escapeGameText(r.display_name||'RUNNER')}</b><span>${r.score}</span></div>`).join('')||'<p class="pd-log">No ranked runs yet.</p>'}
async function connect(code:string){if(!user)return toast('TAP IN REQUIRED');const revision=++connectionRevision;const previous=channel;channel=null;if(previous)await supabase.removeChannel(previous).catch(()=>undefined);if(arcade.disposed||revision!==connectionRevision)return;channel=supabase.channel(`portal-dash:${code}`,{config:{presence:{key:user.id}}}).on('broadcast',{event:'score'},({payload})=>{if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`RIVAL ${payload.score} • GATE ${payload.gateIndex}`}).subscribe(async (s:string)=>{if(!arcade.disposed&&revision===connectionRevision&&s==='SUBSCRIBED'){await channel.track({user_id:user.id,score,gateIndex});if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`ROOM ${code} LIVE`;$('#net').textContent='REALTIME RACE'}})}
$('#start').onclick=start;
function resetInput(){keys.clear();pointers.clear();if(gesture?.active&&dashTime<=0){player.vx=0;player.vy=0;}gesture=null;}
const directions=new Set(['left','right','up','down']);
document.querySelectorAll<HTMLButtonElement>('[data-act]').forEach(b=>{
 const action=b.dataset.act!;
 if(action==='dash'||action==='burst'){b.onclick=action==='dash'?dash:burst;return;}
 function nudge(){if(!running||dashTime>0)return;const n=90;if(action==='left')player.vx-=n;if(action==='right')player.vx+=n;if(action==='up')player.vy-=n;if(action==='down')player.vy+=n;}
 b.onpointerdown=e=>{if(!running||e.button!==0||!directions.has(action))return;b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,action as Move);nudge();};
 const release=(e:PointerEvent)=>pointers.delete(e.pointerId);
 b.onpointerup=release;b.onpointercancel=release;b.onlostpointercapture=release;
 b.onclick=e=>{if(e.detail===0)nudge();};
});
const moveKeys=new Set(['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s']);
window.addEventListener('keydown',e=>{
 if(!running||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))return;
 const k=e.key.toLowerCase();
 if(moveKeys.has(k)){if(k.startsWith('arrow'))e.preventDefault();keys.add(k);}
 else if(!e.repeat&&k==='e')burst();
 else if(!e.repeat&&e.code==='Space'&&!(e.target instanceof HTMLElement&&e.target.closest('button,a'))){e.preventDefault();dash();}
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
canvas.onpointerdown=e=>{
 if(!running||gesture||e.button!==0)return;
 const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,px:player.x,py:player.y,w:r.width,h:r.height,dx:0,dy:0,active:false,applied:false};
 canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
 if(!gesture||gesture.id!==e.pointerId)return;
 const g=gesture;g.dx=e.clientX-g.x;g.dy=e.clientY-g.y;
 if(!g.active&&Math.hypot(g.dx,g.dy)>=5)g.active=true;
};
function endGesture(e:PointerEvent){if(gesture?.id!==e.pointerId)return;if(gesture.active&&dashTime<=0){player.vx=0;player.vy=0;}gesture=null;}
canvas.onpointerup=e=>{
 const g=gesture;if(g?.id!==e.pointerId)return;
 const flick=g.active&&!g.applied&&dashTime<=0;
 endGesture(e);
 if(flick){const dx=g.dx/g.w*1280,dy=g.dy/g.h*800,coeff=Math.min(4,265/Math.hypot(dx,dy));player.vx=dx*coeff;player.vy=dy*coeff;}
};
canvas.onpointercancel=endGesture;canvas.onlostpointercapture=endGesture;
window.addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();});
const onResize=()=>{if(scene.resize()){gesture=null;draw();}};
const resizeObserver=new ResizeObserver(onResize);resizeObserver.observe(canvas);
$('#createRoom').onclick=()=>{const c=Math.random().toString(36).slice(2,8).toUpperCase();($('#roomCode') as HTMLInputElement).value=c;connect(c)};$('#joinRoom').onclick=()=>connect(($('#roomCode') as HTMLInputElement).value.trim().toUpperCase());void auth();void loadLeaders();load();onResize();
window.addEventListener('pagehide',()=>{running=false;resetInput();resizeObserver.disconnect();connectionRevision++;arcade.dispose();const previous=channel;channel=null;if(previous)void supabase.removeChannel(previous);},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
