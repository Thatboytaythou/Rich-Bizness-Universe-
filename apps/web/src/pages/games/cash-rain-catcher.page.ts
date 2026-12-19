import {createArcadeScene,paintCashRooftop,cashRooftopSprites} from './arcade-scene';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
const cloudGame=createArcadePersistence('cash-rain-catcher');
import {createArcadeLifecycle,escapeGameText} from './arcade-lifecycle';
const arcade=createArcadeLifecycle();let connectionRevision=0;
import { supabase } from '../../core/supabase/client';
import './cash-rain-catcher.css';

type Drop={x:number;y:number;speed:number;type:'cash'|'gold'|'hazard'|'shield'|'magnet'};
const GAME_ID='4e45fcfd-f886-4047-a257-4e6f5e64339a';
const SAVE='rb-cash-rain-v1';
const app=document.querySelector<HTMLElement>('#app')!;
app.innerHTML=`<main class="crc-shell"><div class="crc-wrap"><header class="crc-top"><a href="/gaming.html">← GAMING HQ</a><div class="crc-brand"><small>ELITE ARCADE 03 / 04</small><h1>CASH RAIN CATCHER</h1></div><span class="crc-status" id="net">OFFLINE READY</span></header><section class="crc-hero"><div><small class="crc-kicker">MOVE • CATCH • DODGE • BOOST • REALTIME</small><h2>OWN THE <br>CASH STORM.</h2><p>Control the collector, chain precision catches, dodge debt hazards, activate shield and magnet power-ups, survive escalating storm phases, and build a ranked Rich XP career.</p></div><div class="crc-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>BEST</small><strong id="best">0</strong></article></div></section><section class="crc-grid"><div class="crc-stage"><div class="crc-hud"><div><small>SCORE</small><b id="score">0</b></div><div><small>COMBO</small><b id="combo">x1</b></div><div><small>SHIELD</small><b id="shield">0</b></div><div><small>TIME</small><b id="time">60</b></div></div><div class="crc-stagebar"><span>MONEY ROAD / ROOFTOP</span><button class="crc-btn primary" id="start">START STORM</button></div><canvas id="storm" width="1280" height="800" aria-label="Cash Rain Catcher playfield" aria-describedby="crc-instructions"></canvas><p class="crc-instructions" id="crc-instructions">Drag on the stage to move. Catch cash and gold; avoid red hazards.</p><div class="crc-controls"><button class="crc-btn" data-move="-1">LEFT</button><button class="crc-btn" data-move="1">RIGHT</button><button class="crc-btn primary" id="dash">SMOKE DASH</button><button class="crc-btn gold" id="magnet">MAGNET</button><button class="crc-btn" id="armor">SHIELD</button></div></div><aside class="crc-side"><section class="crc-card"><h3>STORM COMMAND</h3><select class="crc-select" id="mode"><option value="career">CASH STORM CAREER</option><option value="endless">ENDLESS MONSOON</option><option value="local">LOCAL SCORE DUEL</option><option value="online">REALTIME RANKED</option></select><select class="crc-select" id="difficulty"><option value="1">ROOKIE RAIN</option><option value="2" selected>ELITE STORM</option><option value="3">BOSS MONSOON</option></select><p class="crc-log" id="log">Choose your mode and difficulty here, then start above the stage.</p></section><section class="crc-card"><h3>STORM PRESSURE</h3><div class="crc-meter"><i id="pressure"></i></div></section><section class="crc-card"><h3>REALTIME ROOM</h3><input class="crc-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="crc-row"><button class="crc-btn primary" id="createRoom">CREATE</button><button class="crc-btn" id="joinRoom">JOIN</button></div><p class="crc-log" id="roomState">Tap In required for ranked storms.</p></section><section class="crc-card"><h3>CASH LEADERS</h3><div class="crc-list" id="leaders"></div></section></aside></section><footer class="crc-footer">CASH RAIN CATCHER v1.0 • GAMING + PROFILE SYNC</footer></div></main>`;
const $=<T extends HTMLElement>(q:string)=>document.querySelector<T>(q)!;
const canvas=$<HTMLCanvasElement>('#storm'),ctx=canvas.getContext('2d',{alpha:false})!;
const scene=createArcadeScene(canvas,ctx,paintCashRooftop,2.5),sprites=cashRooftopSprites();
const pointerMoves=new Map<number,number>();
let dragId:number|null=null,nextX:number|null=null,dragLeft=0,dragWidth=0,lastHud=0;
const clampX=(value:number)=>Math.max(70,Math.min(1210,value));

let user:any=null,channel:any=null,running=false,score=0,combo=1,best=0,xp=0,level=1,wins=0,time=60,shield=0,magnet=0,dash=0,x=640,difficulty=2,spawn=0,last=0;
const drops:Drop[]=[];const keys=new Set<string>();
function sync(){$('#score').textContent=String(score);$('#combo').textContent=`x${combo}`;$('#shield').textContent=String(shield);$('#time').textContent=String(Math.ceil(time));$('#xp').textContent=String(xp);$('#level').textContent=String(level);$('#wins').textContent=String(wins);$('#best').textContent=String(Math.max(best,score));($('#pressure') as HTMLElement).style.transform=`scaleX(${Math.max(0,Math.min(1,(60-time)/60))})`}
function addDrop(){const r=Math.random();const type:Drop['type']=r<.58?'cash':r<.7?'gold':r<.84?'hazard':r<.92?'shield':'magnet';drops.push({x:40+Math.random()*1200,y:-30,speed:210+difficulty*55+Math.random()*120,type})}
function startGame(){if(arcade.disposed)return;arcade.clearFrame();resetInput();last=performance.now();running=true;app.dataset.gameplayActive='true';score=0;combo=1;time=($('#mode') as HTMLSelectElement).value==='endless'?9999:60;shield=0;magnet=0;dash=0;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);drops.length=0;spawn=0;x=640;lastHud=0;sync();$('#log').textContent='Storm active. Catch value and avoid debt hazards.';cloudGame.begin(user?.id);arcade.frame(loop)}
function catchDrop(d:Drop){if(d.type==='hazard'){if(shield)shield--;else{score=Math.max(0,score-400);combo=1}return}if(d.type==='shield'){shield+=2;return}if(d.type==='magnet'){magnet=7;return}combo=Math.min(20,combo+1);score+=(d.type==='gold'?220:80)*combo}
function update(dt:number){time-=dt;spawn-=dt;if(spawn<=0){addDrop();spawn=Math.max(.09,.42-difficulty*.06-(60-Math.min(60,time))*.004)}const speed=420*(dash>0?1.8:1);let left=keys.has('arrowleft')||keys.has('a'),right=keys.has('arrowright')||keys.has('d');for(const direction of pointerMoves.values()){if(direction<0)left=true;else right=true;}x+=(Number(right)-Number(left))*speed*dt;x=clampX(x);dash=Math.max(0,dash-dt);magnet=Math.max(0,magnet-dt);for(let i=drops.length-1;i>=0;i--){const d=drops[i];if(!d)continue;if(magnet>0&&d.type!=='hazard')d.x+=(x-d.x)*Math.min(1,dt*3);d.y+=d.speed*dt;if(Math.abs(d.x-x)<85&&d.y>650&&d.y<760){catchDrop(d);drops.splice(i,1)}else if(d.y>840){if(d.type==='cash'||d.type==='gold')combo=1;drops.splice(i,1)}}if(time<=0)void finish()}
function draw(activeFrameTime?:number){
 const {width:w,height:h}=scene.box;if(!w||!h)return;
 scene.draw(activeFrameTime);ctx.save();ctx.scale(w/1280,h/800);
 for(const d of drops){
  const size=d.type==='cash'?74:d.type==='hazard'?78:68;
  ctx.drawImage(sprites[d.type],d.x-size/2,d.y-size/2,size,size*(d.type==='cash'?.75:1));
 }
 if(magnet>0){ctx.strokeStyle='#dda5ffa6';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,717,112,33,0,0,Math.PI*2);ctx.stroke();}
 ctx.drawImage(sprites.catcher,x-92,665,184,84);
 if(shield){ctx.strokeStyle='#78ddff';ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,723,87,Math.PI,Math.PI*2);ctx.stroke();}
 ctx.restore();
}
function loop(t:number){
 if(!running)return;
 const dt=Math.max(0,Math.min(.034,(t-last)/1000||0));last=t;
 if(nextX!==null){x=nextX;nextX=null;}
 update(dt);draw(running?t:undefined);
 if(running){if(t-lastHud>=80){sync();lastHud=t;}arcade.frame(loop);}
}
async function finish(){if(!running)return;running=false;resetInput();app.dataset.gameplayActive='false';best=Math.max(best,score);if(score>2500*difficulty)wins++;const gain=Math.max(60,Math.round(score/15));xp+=gain;level=1+Math.floor(xp/1200);writeArcadeSave(SAVE,{best,xp,level,wins});sync();$('#log').textContent=`Storm complete • +${gain} XP`;const cloud=await cloudGame.complete(score,$<HTMLSelectElement>('#mode').value,'completed',readArcadeSave(SAVE));if(!arcade.disposed){$('#log').textContent+=cloud==='synced'?' • CLOUD SAVED':cloud==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(cloud==='synced')void leaders();}}
async function leaders(){const {data}=await supabase.from('game_scores').select('score,display_name,username').eq('game_id',GAME_ID).order('score',{ascending:false}).limit(5);$('#leaders').innerHTML=(data||[]).map((r:any,i)=>`<div class="crc-item"><b>#${i+1} ${escapeGameText(r.display_name||'COLLECTOR')}</b><span>${r.score}</span></div>`).join('')||'<p class="crc-log">No ranked storms yet.</p>'}
async function connect(code:string){if(!user)return;const revision=++connectionRevision;const previous=channel;channel=null;if(previous)await supabase.removeChannel(previous).catch(()=>undefined);if(arcade.disposed||revision!==connectionRevision)return;channel=supabase.channel(`cash-rain:${code}`,{config:{presence:{key:user.id}}}).on('broadcast',{event:'score'},({payload})=>{if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`RIVAL ${payload.score}`}).subscribe(async (s:string)=>{if(!arcade.disposed&&revision===connectionRevision&&s==='SUBSCRIBED'){await channel.track({score});if(arcade.disposed||revision!==connectionRevision)return;$('#roomState').textContent=`ROOM ${code} LIVE`}})}
$('#start').onclick=startGame;
function resetInput(){dragId=null;nextX=null;pointerMoves.clear();keys.clear();}
function measureTrack(){const r=canvas.getBoundingClientRect();dragLeft=r.left;dragWidth=r.width;}
function steer(clientX:number){if(dragWidth>0)nextX=clampX((clientX-dragLeft)/dragWidth*1280);}
const onResize=()=>{measureTrack();if(scene.resize()&&!running)draw();};
const resizeObserver=new ResizeObserver(onResize);resizeObserver.observe(canvas);
canvas.onpointerdown=e=>{
 if(!running||dragId!==null||e.button!==0)return;
 measureTrack();dragId=e.pointerId;canvas.setPointerCapture(e.pointerId);steer(e.clientX);
};
canvas.onpointermove=e=>{
 if(!running)return;
 if(dragId===e.pointerId){steer(e.clientX);return;}
 if(dragId===null&&e.pointerType==='mouse'){if(e.movementX)steer(e.clientX);}
};
function endDrag(e:PointerEvent){if(dragId===e.pointerId)dragId=null;}
canvas.onpointerup=endDrag;canvas.onpointercancel=e=>{if(dragId===e.pointerId)nextX=null;endDrag(e);};canvas.onlostpointercapture=endDrag;
window.addEventListener('scroll',measureTrack,{passive:true});
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(b=>{
 const direction=Number(b.dataset.move);
 const release=(e:PointerEvent)=>pointerMoves.delete(e.pointerId);
 b.onpointerdown=e=>{if(running&&e.button===0){b.setPointerCapture(e.pointerId);pointerMoves.set(e.pointerId,direction);x=clampX(x+direction*34);}};
 b.onpointerup=release;b.onpointercancel=release;b.onlostpointercapture=release;
 b.onclick=e=>{if(running&&e.detail===0)x=clampX(x+direction*62);};
});
$('#dash').onclick=()=>{if(running)dash=1.2;};
$('#magnet').onclick=()=>{if(running)magnet=7;};
$('#armor').onclick=()=>{if(running){shield++;sync();}};
const moveKeys=new Set(['arrowleft','arrowright','a','d']);
addEventListener('keydown',e=>{
 if(!running||!moveKeys.has(e.key.toLowerCase())||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable]'))return;
 if(e.key.startsWith('Arrow'))e.preventDefault();
 keys.add(e.key.toLowerCase());
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();});
$('#createRoom').onclick=()=>connect(Math.random().toString(36).slice(2,8).toUpperCase());$('#joinRoom').onclick=()=>connect(($('#roomCode') as HTMLInputElement).value.trim().toUpperCase());arcade.repeat(()=>{if(channel&&running)void channel.send({type:'broadcast',event:'score',payload:{score}})},1200);supabase.auth.getUser().then(({data})=>{user=data.user;if(user)$('#net').textContent='CLOUD ONLINE'});const saved=readArcadeSave(SAVE);best=Number(saved.best)||0;xp=Number(saved.xp)||0;level=Number(saved.level)||1;wins=Number(saved.wins)||0;sync();void leaders();onResize();
window.addEventListener('pagehide',()=>{running=false;resetInput();resizeObserver.disconnect();window.removeEventListener('scroll',measureTrack);connectionRevision++;arcade.dispose();const previous=channel;channel=null;if(previous)void supabase.removeChannel(previous);},{once:true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
