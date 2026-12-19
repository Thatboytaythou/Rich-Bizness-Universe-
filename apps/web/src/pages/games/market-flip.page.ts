import {enterGameRoom} from './room-gateway';
import {arenaLight} from './arcade-cinematic';
import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('market-flip');let disposed=false,matchEpoch=0,roomRevision=0,roomBusy=false;const lifetime=new AbortController();
import { supabase } from '../../core/supabase/client';
import './market-flip.css';

type Asset={key:string;name:string;sector:string;base:number;vol:number;trend:number;price:number;history:number[]};
const GAME_ID='50e0fe54-a6c2-40c6-ba09-20ee45771241';
const GAME_SLUG='market-flip';
const runtime=window as typeof window & {__RB_GAME_OWNER__?:string};
if(runtime.__RB_GAME_OWNER__&&runtime.__RB_GAME_OWNER__!==GAME_SLUG){throw new Error(`Duplicate game runtime owner: ${runtime.__RB_GAME_OWNER__}`)}
runtime.__RB_GAME_OWNER__=GAME_SLUG;
const assets:[Asset,...Asset[]]=[
 {key:'smoke',name:'SMOKE TECH',sector:'TECH',base:120,vol:.09,trend:.012,price:120,history:[]},
 {key:'gold',name:'RICH GOLD',sector:'COMMODITY',base:88,vol:.055,trend:.008,price:88,history:[]},
 {key:'beats',name:'BIZ BEATS',sector:'MEDIA',base:64,vol:.13,trend:.018,price:64,history:[]},
 {key:'meta',name:'META LAND',sector:'VIRTUAL',base:150,vol:.16,trend:.01,price:150,history:[]},
 {key:'sport',name:'ARENA SHARES',sector:'SPORTS',base:73,vol:.1,trend:.006,price:73,history:[]},
 {key:'store',name:'RICH RETAIL',sector:'COMMERCE',base:102,vol:.07,trend:.009,price:102,history:[]}
];
let selected=assets[0],cash=10000,day=1,score=0,streak=0,best=0,mode='campaign',difficulty=2,running=false,tick=0,marketTimer=0,user:any=null,profile:any=null,room:any=null,channel:any=null,started=Date.now();
let holdings:Record<string,{qty:number;avg:number}>={},unlocked=new Set<string>(),intel=0;
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Market Flip mount #app not found');const app:HTMLElement=mount;
app.dataset.gameOwner=GAME_SLUG;
app.innerHTML=`<main class="mf-shell"><div class="mf-wrap"><header class="mf-top"><a href="/gaming">← GAMING</a><div class="mf-brand"><small>GAME 11 / 28</small><h1>MARKET FLIP</h1></div><span class="mf-status" id="net">OFFLINE READY</span></header><section class="mf-card mf-launch" aria-labelledby="mfLaunchTitle"><div class="mf-launch-title"><h2 id="mfLaunchTitle">Market Command</h2><p id="mfLaunchStatus" role="status">Choose a mode and start trading.</p></div><div class="mf-launch-controls"><label>Mode<select class="mf-select" id="mode"><option value="campaign">30-DAY CAMPAIGN</option><option value="survival">MARKET SURVIVAL</option><option value="local">LOCAL CAPITAL DUEL</option><option value="online">ONLINE RANKED</option></select></label><label>Difficulty<select class="mf-select" id="difficulty"><option value="1">ROOKIE RIVALS</option><option value="2" selected>ELITE RIVALS</option><option value="3">BOSS MARKET</option></select></label><button type="button" class="mf-btn primary" id="start">START MARKET</button></div></section><section class="mf-hero"><div><small class="mf-kicker">LIVE PRICE ENGINE • AI RIVALS • PORTFOLIO CONTROL • REALTIME • OFFLINE</small><h2>BUY LOW.<br>RULE HIGH.</h2><p>Advanced controllable market strategy with six volatile sectors, trend cycles, breaking events, leverage risk, portfolio upgrades, AI rivals, realtime score rooms and persistent Rich XP.</p></div><div class="mf-stats"><article><small>NET WORTH</small><strong id="worth">$10,000</strong></article><article><small>DAY</small><strong id="day">1</strong></article><article><small>SCORE</small><strong id="score">0</strong></article><article><small>STREAK</small><strong id="streak">0</strong></article></div></section><section class="mf-grid"><section class="mf-market" id="mfPlayfield" aria-label="Market trading board" tabindex="-1"><div class="mf-tape" id="tape"></div><div class="mf-chart"><canvas id="chart"></canvas><div class="mf-overlay"><div><small id="sector">TECH</small><strong id="symbol">SMOKE TECH</strong></div><strong id="price">$120.00</strong></div></div><p class="mf-log mf-signal" id="trendSignal" hidden></p><div class="mf-order"><button class="mf-btn" id="buy1">BUY 1</button><button class="mf-btn" id="buy5">BUY 5</button><button class="mf-btn danger" id="sell1">SELL 1</button><button class="mf-btn danger" id="sellAll">SELL ALL</button><button class="mf-btn primary" id="next">NEXT DAY</button></div><p class="mf-log" id="log">Build your portfolio and beat the market.</p></section><aside class="mf-side"><section class="mf-card"><h3>PORTFOLIO</h3><div class="mf-portfolio" id="portfolio"></div></section><section class="mf-card"><h3>TRADER UPGRADES</h3><div id="upgrades"></div><p class="mf-log">Intel points: <b id="intel">0</b></p></section><section class="mf-card"><h3>REALTIME EXCHANGE</h3><input class="mf-input" id="roomCode" maxlength="8" placeholder="ROOM CODE"/><div class="mf-order"><button class="mf-btn primary" id="createRoom">CREATE</button><button class="mf-btn" id="joinRoom">JOIN</button></div><p class="mf-log" id="roomState">Tap In required for ranked rooms.</p></section><section class="mf-card"><h3>ELITE LEADERBOARD</h3><div class="mf-leaders" id="leaders"></div></section></aside></section></div></main>`;
const $=<T extends HTMLElement>(s:string)=>app.querySelector<T>(s)!;
const $$=<T extends Element>(s:string)=>app.querySelectorAll<T>(s);
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const money=(n:number)=>currency.format(n);
const toast=(t:string)=>{const e=document.createElement('div');e.className='mf-toast';e.textContent=t;app.append(e);setTimeout(()=>e.remove(),1350)};
function worth(){return cash+assets.reduce((n,a)=>n+(holdings[a.key]?.qty||0)*a.price,0)}
function renderTape(){ $('#tape').innerHTML=assets.map(a=>{const old=a.history.at(-2)||a.price;const pct=(a.price-old)/old*100;return `<button class="mf-ticker ${a===selected?'active':''}" data-asset="${a.key}"><b>${a.name}</b><small>${money(a.price)} <span class="${pct>=0?'up':'down'}">${pct>=0?'+':''}${pct.toFixed(1)}%</span></small></button>`}).join('');$$<HTMLButtonElement>('[data-asset]').forEach(b=>b.onclick=()=>{selected=assets.find(a=>a.key===b.dataset.asset)||assets[0];render()})}
function renderPortfolio(){const rows=assets.flatMap(a=>{const h=holdings[a.key];if(!h?.qty)return [];const p=(a.price-h.avg)*h.qty;return `<div class="mf-holding"><span><b>${a.name}</b><small>${h.qty} @ ${money(h.avg)}</small></span><strong>${money(a.price*h.qty)}</strong><b class="${p>=0?'up':'down'}">${p>=0?'+':''}${money(p)}</b></div>`});$('#portfolio').innerHTML=rows.join('')||'<p class="mf-log">No positions. Choose an asset and buy.</p>'}
function renderUpgrades(){const list:[string,string,number,string][]=[['scanner','TREND SCANNER',2,'Shows the selected asset’s next trend before market surprises.'],['fees','ZERO-FEE DESK',3,'Removes trading fees.'],['hedge','RISK HEDGE',4,'Credits back 25% of price drops on shares you hold.'],['insider','ELITE SIGNAL',6,'Adds a small growth boost to the asset you select.']];$('#upgrades').innerHTML=list.map(([k,n,c,desc])=>`<div class="mf-row"><span><b>${n}</b><small>${unlocked.has(k)?'UNLOCKED':`${c} INTEL`}</small><small>${desc}</small></span><button class="mf-btn" data-upgrade="${k}" data-cost="${c}" ${unlocked.has(k)?'disabled':''}>${unlocked.has(k)?'✓':'UNLOCK'}</button></div>`).join('');$('#intel').textContent=String(intel);$$<HTMLButtonElement>('[data-upgrade]').forEach(b=>b.onclick=()=>{const c=Number(b.dataset.cost);if(intel<c)return toast('MORE INTEL REQUIRED');intel-=c;unlocked.add(b.dataset.upgrade!);save();renderUpgrades();renderSignal()})}
function draw(){if(disposed)return;const canvas=$<HTMLCanvasElement>('#chart'),ctx=canvas.getContext('2d'),r=canvas.getBoundingClientRect();if(!ctx||r.width<1||r.height<1)return;const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(900000/Math.max(1,r.width*r.height)));const w=Math.max(1,Math.floor(r.width*dpr)),hpx=Math.max(1,Math.floor(r.height*dpr));if(canvas.width!==w||canvas.height!==hpx){canvas.width=w;canvas.height=hpx;}ctx.shadowBlur=0;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);ctx.fillStyle='#071a16';ctx.fillRect(0,0,r.width,r.height);arenaLight(ctx,r.width,r.height,'rgba(72,175,140,.18)');ctx.strokeStyle='rgba(255,255,255,.08)';ctx.lineWidth=1;for(let i=1;i<6;i++){ctx.beginPath();ctx.moveTo(0,r.height*i/6);ctx.lineTo(r.width,r.height*i/6);ctx.stroke()}const h=selected.history.slice(-60);if(h.length<2)return;const min=Math.min(...h)*.96,max=Math.max(...h)*1.04;ctx.beginPath();h.forEach((v,i)=>{const x=i/(h.length-1)*r.width,y=r.height-(v-min)/(max-min||1)*r.height;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});const grad=ctx.createLinearGradient(0,0,r.width,0);grad.addColorStop(0,'#31ff63');grad.addColorStop(1,'#f7c948');ctx.strokeStyle=grad;ctx.lineWidth=4;ctx.shadowColor='#31ff63';ctx.shadowBlur=16;ctx.stroke()}
function drift(a:Asset,i:number,at:number){
 const cycle=Math.sin((at+i*3)/7)*a.vol*.45;
 return a.trend+cycle+(unlocked.has('insider')&&a===selected?.006:0);
}
function renderSignal(){
 const el=$('#trendSignal');el.hidden=!unlocked.has('scanner');
 if(el.hidden)return;
 const bias=drift(selected,assets.indexOf(selected),tick+1);
 const label=bias>.005?'UPWARD':bias<-.005?'DOWNWARD':'NEUTRAL';
 el.textContent=`Trend Scanner · ${selected.name}: ${label} bias. Random moves and breaking news can reverse it.`;
}
function render(){renderSignal();renderTape();renderPortfolio();$('#symbol').textContent=selected.name;$('#sector').textContent=selected.sector;$('#price').textContent=`$${selected.price.toFixed(2)}`;$('#worth').textContent=money(worth());$('#day').textContent=String(day);$('#score').textContent=Math.round(score).toLocaleString();$('#streak').textContent=String(streak);queueDraw()}
function evolve(){
 tick++;
 const news=Math.random()<.18?{asset:assets[Math.floor(Math.random()*assets.length)]??assets[0],amount:(Math.random()>.48?1:-1)*(.08+Math.random()*.16)}:null;
 let absorbed=0;
 assets.forEach((a,i)=>{
  const oldPrice=a.price,shock=(Math.random()-.5)*a.vol*(difficulty*.75);
  const raw=oldPrice*(1+drift(a,i,tick)+shock)*(news?.asset===a?1+news.amount:1);
  const qty=holdings[a.key]?.qty??0;
  a.price=Math.max(4,raw);
  if(unlocked.has('hedge')&&qty>0)absorbed+=qty*Math.max(0,oldPrice-a.price)*.25;
  a.history.push(a.price);if(a.history.length>100)a.history.shift();
 });
 if(absorbed>0)cash+=absorbed;
 if(news||absorbed>0){
  const headline=news?`BREAKING: ${news.asset.name} ${news.amount>0?'SURGES':'SELLS OFF'}.`:'';
  $('#log').textContent=[headline,absorbed>0?`Risk Hedge absorbed ${money(absorbed)} in losses.`:''].filter(Boolean).join(' ');
 }
 score=Math.max(score,worth()-10000+day*80);
}
function publishMarketTick(){render();if(mode==='online'&&room)void sendState()}
function trade(qty:number){if(disposed||!running)return toast('START THE MARKET');if(!Number.isSafeInteger(qty)||!qty)return;const fee=unlocked.has('fees')?0:Math.max(2,(qty<0?Math.min(holdings[selected.key]?.qty??0,-qty):qty)*selected.price*.005);const h=holdings[selected.key]||{qty:0,avg:0};if(qty>0){const cost=selected.price*qty+fee;if(cost>cash)return toast('NOT ENOUGH CASH');h.avg=(h.avg*h.qty+selected.price*qty)/(h.qty+qty);h.qty+=qty;cash-=cost}else{const sell=Math.min(h.qty,Math.abs(qty));if(!sell)return toast('NO POSITION');const pnl=(selected.price-h.avg)*sell;cash+=selected.price*sell-fee;h.qty-=sell;streak=pnl>0?streak+1:0;if(pnl>0){intel+=pnl>500?2:1;score+=pnl*2}}holdings[selected.key]=h;save();render();renderUpgrades()}
function syncStart(){
 const button=$<HTMLButtonElement>('#start');
 button.disabled=running;button.textContent=running?'MARKET OPEN':'START MARKET';
 $<HTMLSelectElement>('#mode').disabled=running;
 $<HTMLSelectElement>('#difficulty').disabled=running;
 $('#mfLaunchStatus').textContent=running?'Market is open. Use the trading board below.':'Choose a mode and start trading.';
 for(const id of ['#buy1','#buy5','#sell1','#sellAll','#next'])$<HTMLButtonElement>(id).disabled=!running;
}
function start(){if(disposed||running)return;matchEpoch++;mode=$<HTMLSelectElement>('#mode').value;difficulty=Math.max(1,Math.min(3,Number($<HTMLSelectElement>('#difficulty').value)||2));running=true;app.dataset.gameplayActive='true';started=Date.now();cloudGame.begin(user?.id);$('#log').textContent=`${mode.toUpperCase()} OPEN • OUTPERFORM THE RIVALS`;clearInterval(marketTimer);marketTimer=window.setInterval(()=>{if(running&&!disposed&&!document.hidden){evolve();publishMarketTick()}},1700-difficulty*220);syncStart();render();const board=$('#mfPlayfield');board.focus({preventScroll:true});board.scrollIntoView({block:'start',behavior:'instant'});}
async function nextDay(){if(!running)return;day++;for(let i=0;i<3+difficulty;i++)evolve();publishMarketTick();if(day>30&&mode==='campaign')await finish();save()}
async function finish(){if(!running||disposed)return;running=false;app.dataset.gameplayActive='false';clearInterval(marketTimer);syncStart();const net=worth(),won=net>=16000+difficulty*3500,points=Math.max(250,Math.round(net-7000+score));best=Math.max(best,points);$('#log').textContent=`${won?'MARKET DOMINATED':'MARKET CLOSED'} • ${money(net)} NET WORTH`;toast(won?'EMPIRE PROFITS':'REGROUP AND REBUILD');save();await persist(points,won)}
function checkpoint(){return {cash,day,score,streak,best,holdings,unlocked:[...unlocked],intel,prices:Object.fromEntries(assets.map(a=>[a.key,a.price]))};}
async function persist(points:number,won:boolean){const epoch=matchEpoch;const status=await cloudGame.complete(points,mode,won?'won':'completed',checkpoint());if(!disposed&&epoch===matchEpoch){$('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(status==='synced')await loadLeaders();}}
function save(){writeArcadeSave('rb-market-flip',checkpoint());}
function restore(){const raw=readArcadeSave('rb-market-flip');const number=(v:unknown,f:number,min=0,max=1e9)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;cash=number(raw.cash,10000);day=Math.floor(number(raw.day,1,1,100000));score=number(raw.score,0);streak=Math.floor(number(raw.streak,0));best=number(raw.best,0);intel=number(raw.intel,0);unlocked=new Set(Array.isArray(raw.unlocked)?raw.unlocked.filter((v):v is string=>typeof v==='string'&&['scanner','fees','hedge','insider'].includes(v)):[]);const saved=raw.holdings&&typeof raw.holdings==='object'&&!Array.isArray(raw.holdings)?raw.holdings as Record<string,unknown>:{};const prices=raw.prices&&typeof raw.prices==='object'&&!Array.isArray(raw.prices)?raw.prices as Record<string,unknown>:{};holdings={};for(const asset of assets){const entry=saved[asset.key];if(entry&&typeof entry==='object'&&!Array.isArray(entry)){const h=entry as Record<string,unknown>;holdings[asset.key]={qty:Math.floor(number(h.qty,0)),avg:number(h.avg,0)};}asset.price=number(prices[asset.key],asset.base,4);asset.history=Array.from({length:30},(_,i)=>asset.price*(.9+i/300+Math.sin(i/4)*.03));}renderUpgrades();render();}
async function loadLeaders(){const {data}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);if(disposed)return;$('#leaders').innerHTML=(data||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Trader')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="mf-log">First elite trader sets the board.</p>'}
async function enterRoom(action:'create'|'join'){if(!user)return $('#roomState').textContent='Tap In required.';if(disposed||roomBusy)return;roomBusy=true;const own=++roomRevision;
 try{const {data,error}=await supabase.auth.getSession();if(error||data.session?.user.id!==user.id)throw Error('Rich ID session changed');const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const verified=await enterGameRoom(GAME_SLUG,action,action==='create'?{max_players:2,room_type:'score_race',game_state:{type:'market-flip'}}:{room_code:code},lifetime.signal);if(disposed||own!==roomRevision)return;room={...verified,role:verified.host_user_id===user.id?'host':'guest'};$<HTMLInputElement>('#roomCode').value=verified.room_code;mode='online';$<HTMLSelectElement>('#mode').value='online';$('#roomState').textContent='ROOM '+verified.room_code+' · SCORE RACE';subscribe();}catch(e){if(!disposed&&own===roomRevision)$('#roomState').textContent=e instanceof Error?e.message:'Room unavailable';}finally{roomBusy=false;}}
function createRoom(){return enterRoom('create')}
function joinRoom(){return enterRoom('join')}
function subscribe(){if(channel)void supabase.removeChannel(channel);channel=supabase.channel(`market-flip:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:`room_id=eq.${room.id}`},(p:any)=>{if(p.new.user_id===user?.id)return;const rival=p.new.move_data||{};$('#roomState').textContent=`RIVAL ${money(Number(rival.worth||0))} • DAY ${rival.day||1}`}).subscribe(s=>$('#net').textContent=s==='SUBSCRIBED'?'REALTIME READY':'SYNCING')}
async function sendState(){if(!room||!user)return;await supabase.from('game_moves').insert({room_id:room.id,game_key:GAME_SLUG,user_id:user.id,username:profile?.username,display_name:profile?.display_name,move_number:Date.now(),move_data:{worth:worth(),day,score},turn:room.role,metadata:{mode}})}
async function boot(){restore();syncStart();const {data:{user:u}}=await supabase.auth.getUser();if(disposed)return;user=u;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();if(disposed)return;profile=p;$('#net').textContent='SIGNED IN'}await loadLeaders();}
let drawFrame=0;
function queueDraw(){
 if(disposed||drawFrame)return;
 drawFrame=requestAnimationFrame(()=>{drawFrame=0;draw();});
}
const sizeObserver=new ResizeObserver(queueDraw);
sizeObserver.observe($('#chart'));
window.addEventListener('resize',queueDraw,{signal:lifetime.signal});
$('#buy1').onclick=()=>trade(1);$('#buy5').onclick=()=>trade(5);$('#sell1').onclick=()=>trade(-1);$('#sellAll').onclick=()=>trade(-(holdings[selected.key]?.qty||0));$('#next').onclick=()=>void nextDay();$('#start').onclick=start;$('#createRoom').onclick=()=>void createRoom();$('#joinRoom').onclick=()=>void joinRoom();window.addEventListener('keydown',e=>{const map:Record<string,()=>void>={b:()=>trade(1),B:()=>trade(5),s:()=>trade(-1),n:()=>void nextDay(),ArrowRight:()=>{selected=assets[(assets.indexOf(selected)+1)%assets.length]??assets[0];render()},ArrowLeft:()=>{selected=assets[(assets.indexOf(selected)-1+assets.length)%assets.length]??assets[0];render()}};const action=map[e.key];if(!disposed&&action&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement)){e.preventDefault();action()}});window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;roomRevision++;lifetime.abort();sizeObserver.disconnect();cancelAnimationFrame(drawFrame);running=false;clearInterval(marketTimer);save();if(channel)void supabase.removeChannel(channel);if(runtime.__RB_GAME_OWNER__===GAME_SLUG)delete runtime.__RB_GAME_OWNER__},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});void boot();