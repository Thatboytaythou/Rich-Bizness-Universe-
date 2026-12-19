import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText,createArcadeLifecycle} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('vault-unlock'),lifecycle=createArcadeLifecycle();let disposed=false,matchEpoch=0;
const readNumber=(key:string)=>{try{const value=Number(localStorage.getItem(key));return Number.isFinite(value)?Math.max(0,value):0;}catch{return 0;}};
import { supabase } from '../../core/supabase/client';
import './vault-unlock.css';

const GAME_ID='36e0f033-9c78-4591-9058-f13295dce89c';
const GAME_OWNER='vault-unlock-v2';
const globalState=window as typeof window & {__RB_GAME_OWNERS__?:Record<string,string>};
globalState.__RB_GAME_OWNERS__??={};
if(globalState.__RB_GAME_OWNERS__['vault-unlock']&&globalState.__RB_GAME_OWNERS__['vault-unlock']!==GAME_OWNER){throw new Error('Duplicate Vault Unlock runtime owner blocked');}
globalState.__RB_GAME_OWNERS__['vault-unlock']=GAME_OWNER;

type Tool={key:string;name:string,cost:number,desc:string};
const tools:Tool[]=[{key:'scanner',name:'THERMAL SCANNER',cost:2,desc:'Highlights the next correct node. One use each round.'},{key:'jammer',name:'LASER JAMMER',cost:3,desc:'Stops laser alarm buildup for five seconds. One use each round.'},{key:'decoder',name:'QUANTUM DECODER',cost:4,desc:'Removes two false nodes. One use each round.'},{key:'ghost',name:'GHOST PROTOCOL',cost:6,desc:'Protects one mistake.'}];
let mode='campaign',difficulty=2,level=1,round=1,score=0,best=readNumber('vu-best'),xp=0,tokens=6,alarm=0,time=90,streak=0,pattern:number[]=[],input:number[]=[],disabled=new Set<number>(),running=false,timer=0,user:any=null,profile:any=null,room:any=null,channel:any=null,started=Date.now(),inventory=new Set<string>();
const RING_STOPS=8,JAMMER_SECONDS=5;
let ringStep=0,ringTarget=0,ringAngle=0,jamUntil=0,revealUntil=0,scanNode:number|undefined;
const roundTools=new Set<string>();
const now=()=>performance.now();
const ringAligned=()=>ringStep===ringTarget;
const jamRemaining=()=>Math.max(0,Math.ceil((jamUntil-now())/1000));
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Vault Unlock mount #app is missing');const app:HTMLElement=mount;
app.dataset.gameOwner=GAME_OWNER;
app.innerHTML=`<main class="vu-shell"><div class="vu-wrap"><header class="vu-top"><a href="/gaming">← GAMING</a><div class="vu-brand"><small>GAME 12 / 28</small><h1>VAULT UNLOCK</h1></div><span class="vu-status" id="net">OFFLINE READY</span></header><section class="vu-hero"><div><small class="vu-kicker">HEIST CAMPAIGN • PROCEDURAL VAULTS • AI SECURITY • LOCAL • REALTIME • OFFLINE</small><h2>CRACK<br>THE IMPOSSIBLE.</h2><p>Read the security sequence, key it in order and align the cipher ring before the alarm fills. Time your tools for tighter runs.</p></div><div class="vu-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article hidden style="display:none"><small>LEVEL</small><strong id="level">1</strong></article><article><small>BEST</small><strong id="best">0</strong></article><article><small>STREAK</small><strong id="streak">0</strong></article></div></section><section class="vu-grid"><div class="vu-stage" id="playfield" tabindex="-1"><div class="vu-hud"><article><small>ROUND</small><strong id="round">1/5</strong></article><article><small>TIME</small><strong id="time">90</strong></article><article><small>ALARM</small><strong id="alarm">0%</strong></article><article><small>TOKENS</small><strong id="tokens">6</strong></article><article><small>SCORE</small><strong id="score">0</strong></article></div><div class="vu-telemetry"><div><span>SECURITY SEQUENCE</span><strong id="sequence">Start a heist</strong></div><div><span>CIPHER RING</span><strong id="alignment">Waiting</strong></div><div><span>LASER ARRAY</span><strong id="laserState">Standby</strong></div></div><div class="vu-vault" id="vault"><div class="vu-laser" id="laser" aria-hidden="true"></div><div class="vu-door"><div class="vu-ring" id="ring" aria-hidden="true"></div><div class="vu-dial" id="dial">00</div></div><div class="vu-gridpad" id="grid" role="group" aria-label="Security keypad"></div></div><p class="vu-feedback" id="feedback" role="status">Watch the sequence, then dial the target and unlock.</p><div class="vu-controls"><button class="vu-btn" id="clear">CLEAR</button><button class="vu-btn" id="rotateL" aria-label="Rotate ring counterclockwise">RING ◀</button><button class="vu-btn" id="rotateR" aria-label="Rotate ring clockwise">RING ▶</button><button class="vu-btn primary" id="submit">UNLOCK</button><button class="vu-btn danger" id="abort">ABORT</button></div></div><aside class="vu-side"><section class="vu-card"><h3>HEIST COMMAND</h3><select class="vu-select" id="mode"><option value="campaign">CAMPAIGN</option><option value="survival">ENDLESS SECURITY</option><option value="local">LOCAL SCORE DUEL</option><option value="online">REALTIME CO-OP</option></select><select class="vu-select" id="difficulty"><option value="1">ROOKIE SECURITY</option><option value="2" selected>ELITE SECURITY</option><option value="3">BLACK VAULT AI</option></select><button class="vu-btn primary" id="start">START HEIST</button><p class="vu-log" id="log">Choose a security level and enter the vault.</p></section><section class="vu-card"><h3>HEIST TOOLS</h3><div class="vu-tools" id="tools"></div></section><section class="vu-card"><h3>REALTIME VAULT</h3><input class="vu-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="vu-tools"><button class="vu-btn primary" id="createRoom">CREATE</button><button class="vu-btn" id="joinRoom">JOIN</button></div><p class="vu-log" id="roomState">Tap In required for realtime co-op.</p></section><section class="vu-card"><h3>ELITE LEADERBOARD</h3><div class="vu-leaders" id="leaders"></div></section></aside></section><footer class="vu-footer">VAULT UNLOCK v1.1 • PROCEDURAL SECURITY • OFFLINE SAVE • SUPABASE REALTIME</footer></div></main>`;
const $=<T extends HTMLElement>(s:string)=>{const node=app.querySelector<T>(s);if(!node)throw new Error(`Vault Unlock missing ${s}`);return node;};
const $$=<T extends HTMLElement>(s:string)=>app.querySelectorAll<T>(s);
const clamp=(n:number,a=0,b=100)=>Math.max(a,Math.min(b,n));
function toast(t:string){const e=document.createElement('div');e.className='vu-toast';e.textContent=t;app.append(e);setTimeout(()=>e.remove(),1400)}
const write=(id:string,value:string)=>{const el=$(id);if(el.textContent!==value)el.textContent=value};
function makePattern(){
 const len=Math.min(8,3+Math.ceil(level/2)+difficulty);
 const picks=Array.from({length:16},(_,i)=>i);
 for(let i=0;i<len;i++){const j=i+Math.floor(Math.random()*(16-i));[picks[i],picks[j]]=[picks[j]!,picks[i]!]}
 pattern=picks.slice(0,len);input=[];disabled.clear();roundTools.clear();scanNode=undefined;jamUntil=0;
 ringStep=0;ringAngle=0;ringTarget=1+Math.floor(Math.random()*(RING_STOPS-1));
 revealUntil=now()+(8-difficulty)*1000;
 write('#feedback','Memorize the sequence, enter it in order, then align the ring.');
 renderGrid();renderTools();
}
const grid=$('#grid');
grid.innerHTML=Array.from({length:16},(_,i)=>`<button type="button" class="vu-node" data-node="${i}" aria-pressed="false">${i+1}</button>`).join('');
const nodes=[...grid.querySelectorAll<HTMLButtonElement>('[data-node]')];
function pick(n:number){
 if(!running||disabled.has(n))return;
 const previous=input.indexOf(n);
 if(previous>=0)input.splice(previous,1);
 else if(input.length<pattern.length)input.push(n);
 else return;
 revealUntil=0;
 if(scanNode===n)scanNode=undefined;
 renderGrid();sync();
 if(mode==='online'&&room)void sendState('input');
}
nodes.forEach((b,i)=>b.onclick=()=>pick(i));
function renderGrid(){
 nodes.forEach((b,i)=>{
  const active=input.includes(i),locked=disabled.has(i);
  b.disabled=!running||locked;
  b.classList.toggle('active',active);b.classList.toggle('locked',locked);
  b.classList.toggle('vu-hint',scanNode===i);
  b.setAttribute('aria-pressed',String(active));
 });
 write('#dial',String(input.length).padStart(2,'0'));
}
function turnRing(dir:number){
 if(!running)return;
 ringStep=(ringStep+dir+RING_STOPS)%RING_STOPS;ringAngle+=dir*45;
 sync();
}
function renderTools(){
 const buttons=$('#tools');
 if(!buttons.childElementCount){
  buttons.innerHTML=tools.map(t=>`<button type="button" class="vu-btn vu-tool" data-tool="${t.key}"><b>${t.name}</b><small>${t.desc}</small><small class="vu-tool-status"></small></button>`).join('');
  $$<HTMLButtonElement>('[data-tool]').forEach(b=>b.onclick=()=>useTool(b.dataset.tool!));
 }
 $$<HTMLButtonElement>('[data-tool]').forEach(b=>{
  const tool=tools.find(t=>t.key===b.dataset.tool)!;
  const owned=inventory.has(tool.key),spent=roundTools.has(tool.key);
  b.disabled=!running||spent||(owned&&tool.key==='ghost');
  b.classList.toggle('active',owned);
  b.querySelector('.vu-tool-status')!.textContent=spent?'USED THIS ROUND':owned?(tool.key==='ghost'?'ARMED':'READY'):`${tool.cost} TOKENS`;
 });
}
function useTool(key:string){
 if(!running||roundTools.has(key))return;
 const tool=tools.find(t=>t.key===key);if(!tool)return;
 const owned=inventory.has(key);
 if(key==='ghost'&&owned)return;
 if(!owned&&tokens<tool.cost)return toast('NOT ENOUGH TOKENS');
 if(key==='scanner'){
  const nextIndex=input.findIndex((n,i)=>n!==pattern[i]);
  const reveal=pattern[nextIndex<0?input.length:nextIndex];
  if(reveal===undefined)return;
  scanNode=reveal;write('#feedback',`Scanner: next correct key is ${reveal+1}.`);
 }
 if(key==='decoder'){
  const falseNodes=Array.from({length:16},(_,i)=>i).filter(i=>!pattern.includes(i)&&!disabled.has(i)).slice(0,2);
  if(!falseNodes.length)return;
  falseNodes.forEach(n=>disabled.add(n));
  input=input.filter(n=>!disabled.has(n));
  write('#feedback','Decoder took two false keys offline.');
 }
 if(key==='jammer'){
  jamUntil=now()+JAMMER_SECONDS*1000;
  write('#feedback','Lasers jammed. The round clock is still running.');
 }
 if(key==='ghost')write('#feedback','Ghost Protocol armed for your next mistake.');
 else roundTools.add(key);
 if(!owned){tokens-=tool.cost;inventory.add(key)}
 renderGrid();renderTools();sync();saveLocal();
}
function sync(){
 alarm=clamp(alarm);write('#xp',String(xp));write('#level',String(level));
 write('#best',String(Math.max(best,score)));write('#streak',String(streak));
 write('#round',`${Math.min(round,mode==='survival'?round:5)}/${mode==='survival'?'∞':5}`);
 write('#time',String(time));write('#alarm',`${Math.round(alarm)}%`);write('#tokens',String(tokens));write('#score',score.toLocaleString());
 const jam=running?jamRemaining():0,reveal=running&&now()<revealUntil;
 write('#sequence',reveal?pattern.map(n=>n+1).join(' · '):running?`${input.length}/${pattern.length} keys entered`:'Start a heist');
 write('#alignment',running?`${ringStep+1} / ${ringTarget+1}${ringAligned()?' · Aligned':''}`:'Waiting');
 write('#laserState',jam?`Jammed · ${jam}s`:running?'Scanning':'Standby');
 $('#vault').dataset.jammed=String(jam>0);$('#vault').dataset.aligned=String(running&&ringAligned());
 const ring=$('#ring'),transform=`rotate(${ringAngle}deg)`;
 if(ring.style.transform!==transform)ring.style.transform=transform;
}
function showPlayfield(){const stage=$('#playfield');stage.focus({preventScroll:true});stage.scrollIntoView({block:'start',behavior:'instant'});}
function start(){if(disposed||running)return;matchEpoch++;cloudGame.begin(user?.id);mode=($('#mode') as HTMLSelectElement).value;difficulty=Number(($('#difficulty') as HTMLSelectElement).value);level=Math.max(1,level);round=1;score=0;alarm=0;time=90-difficulty*8;running=true;app.dataset.gameplayActive='true';started=Date.now();makePattern();clearInterval(timer);timer=window.setInterval(()=>{time=Math.max(0,time-1);if(!jamRemaining())alarm+=difficulty*.75;if(time<=0||alarm>=100)void finish(false);sync()},1000);$('#log').textContent=`VAULT ${level} • ${mode.toUpperCase()} • PATTERN ${pattern.length}`;sync();showPlayfield();}
function submit(){if(!running)return;
 if(input.length!==pattern.length){write('#feedback',`Enter all ${pattern.length} keys before unlocking.`);return}
 if(!ringAligned()){write('#feedback',`Align the ring to stop ${ringTarget+1} before unlocking.`);return}
 revealUntil=0;scanNode=undefined;const correct=input.length===pattern.length&&input.every((n,i)=>n===pattern[i]);if(correct){const gain=Math.round(1000+level*280+time*18+(100-alarm)*12);score+=gain;streak++;tokens+=round%2===0?2:1;round++;toast('LOCK BREACHED');if(mode!=='survival'&&round>5)return void finish(true);if(mode==='survival'&&round%5===0)level++;time=Math.max(30,90-difficulty*8-level*2);alarm=Math.max(0,alarm-22);makePattern();showPlayfield();}else{const ghost=inventory.has('ghost');if(ghost)inventory.delete('ghost');else{alarm+=18+difficulty*7;streak=0}input=[];write('#feedback',ghost?'Ghost Protocol absorbed the mistake. Re-enter the sequence.':'Wrong sequence. The alarm rose; try the sequence again.');revealUntil=now()+2500;renderGrid();renderTools();}sync();if(mode==='online'&&room)void sendState('submit');}
async function finish(won:boolean){if(!running)return;running=false;app.dataset.gameplayActive='false';clearInterval(timer);const points=Math.max(100,score+(won?level*800:level*180));best=Math.max(best,points);try{localStorage.setItem('vu-best',String(best));}catch{}if(won){level++;xp+=220;tokens+=3}else xp+=70;$('#log').textContent=`${won?'VAULT CLEARED':'HEIST FAILED'} • ${points.toLocaleString()} SCORE`;saveLocal();renderGrid();renderTools();sync();toast(won?'ELITE HEIST COMPLETE':'SECURITY LOCKDOWN');if(user)await persist(points,won);}
function saveLocal(){writeArcadeSave('rb-vault-unlock',{level,best,xp,tokens,streak,inventory:[...inventory]})}
function restore(){try{const s=JSON.parse(localStorage.getItem('rb-vault-unlock')||'{}');level=Number(s.level||1);best=Number(s.best||best);xp=Number(s.xp||0);tokens=Number(s.tokens??6);streak=Number(s.streak||0);inventory=new Set(s.inventory||[])}catch{}renderGrid();renderTools();sync();}
async function persist(points:number,won:boolean){const epoch=matchEpoch;const state=await cloudGame.complete(points,mode,won?'won':'defeat',{level,best,xp,tokens,streak,inventory:[...inventory]});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=state==='synced'?' • CLOUD SAVED':state==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(state==='synced')await loadStats();}}
async function loadStats(){const {data}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug','vault-unlock').order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Vault Runner')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="vu-log">First elite score is waiting.</p>';}
async function createRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data:r}=await supabase.from('game_rooms').insert({game_key:'vault-unlock',room_code:code,created_by:user.id,status:'active',max_players:2,metadata:{mode:'coop'}}).select().single();if(!r)return;await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'host',status:'active'});room={...r,role:'host'};($('#roomCode') as HTMLInputElement).value=code;$('#roomState').textContent=`VAULT ${code} OPEN`;subscribe();}
async function joinRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=($('#roomCode') as HTMLInputElement).value.trim().toUpperCase();const {data:r}=await supabase.from('game_rooms').select('*').eq('room_code',code).eq('game_key','vault-unlock').maybeSingle();if(!r)return $('#roomState').textContent='Room not found.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'guest',status:'active'});room={...r,role:'guest'};mode='online';($('#mode') as HTMLSelectElement).value='online';$('#roomState').textContent=`JOINED ${code}`;subscribe();}
function subscribe(){if(channel)void supabase.removeChannel(channel);channel=supabase.channel(`vault:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${room.id}`},(p:any)=>{if(p.new.user_id===user?.id)return;const s=p.new.move_data||{};if(Array.isArray(s.input)&&s.input.length<=8&&s.input.every((n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<16)){input=s.input;alarm=Number(s.alarm||alarm);score=Number(s.score||score);renderGrid();sync();}}).subscribe(s=>$('#net').textContent=s==='SUBSCRIBED'?'REALTIME READY':'SYNCING');}
async function sendState(action:string){if(!room||!user)return;await supabase.from('game_moves').insert({room_id:room.id,game_key:'vault-unlock',user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:Date.now(),move_data:{action,input,alarm,score,round},turn:room.role,metadata:{level}})}
async function boot(){restore();const {data:{user:u}}=await supabase.auth.getUser();user=u;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();profile=p;$('#net').textContent='SIGNED IN'}await loadStats();}
$('#start').onclick=start;$('#submit').onclick=submit;function clearInput(){if(!running)return;input=[];renderGrid();sync()}
$('#clear').onclick=clearInput;$('#rotateL').onclick=()=>turnRing(-1);$('#rotateR').onclick=()=>turnRing(1);$('#abort').onclick=()=>{
 if(disposed||!running)return;
 // Exiting voluntarily must not settle a defeat, post a score or issue XP.
 running=false;app.dataset.gameplayActive='false';clearInterval(timer);matchEpoch++;
 input=[];score=0;renderGrid();renderTools();sync();$('#log').textContent='Run ended. No score submitted.';
};$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();window.addEventListener('keydown',e=>{
 if(!running||e.repeat||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey)return;
 if(e.target instanceof Element&&e.target.closest('button,input,select,textarea,a,[contenteditable]'))return;
 if(/^[1-9]$/.test(e.key))pick(Number(e.key)-1);
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();turnRing(e.key==='ArrowLeft'?-1:1)}
 else if(e.key==='Enter')submit();
 else if(e.key==='Escape')clearInput();
});window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;running=false;clearInterval(timer);if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});void boot();
