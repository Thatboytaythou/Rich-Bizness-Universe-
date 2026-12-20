import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import { supabase } from '../../core/supabase/client';
import './smoke-room-cards.css';

type Card={r:string;s:string;v:number};
const GAME_ID='a7a3507e-cd4e-49e6-87cd-4b76a5c24290';
const GAME='smoke-room-cards';
const SAVE='rb-smoke-room-cards';
const cloudGame=createArcadePersistence(GAME);
let disposed=false,matchEpoch=0,roundLevel='elite';
const suits=['♠','♥','♦','♣'];
const ranks=[['A',11],['2',2],['3',3],['4',4],['5',5],['6',6],['7',7],['8',8],['9',9],['10',10],['J',10],['Q',10],['K',10]] as const;
const root=document.querySelector<HTMLElement>('#app');
if(!root)throw new Error('Missing #app mount');
if(root.dataset.gameOwner===GAME)throw new Error(`Duplicate ${GAME} runtime mount blocked`);
root.dataset.gameOwner=GAME;
let deck:Card[]=[],player:Card[]=[],dealer:Card[]=[],mode='solo',roundOver=true,hideDealer=true,streak=0,user:any=null,profile:any=null,room:any=null,channel:any=null;
const $=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;
const shuffle=(cards:Card[])=>{for(let i=cards.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[cards[i],cards[j]]=[cards[j]!,cards[i]!]}return cards};
const newDeck=()=>shuffle(suits.flatMap(s=>ranks.map(([r,v])=>({r,s,v}))));
const total=(hand:Card[])=>{let n=hand.reduce((a,c)=>a+c.v,0),aces=hand.filter(c=>c.r==='A').length;while(n>21&&aces--){n-=10}return n};
const suitNames:Record<string,string>={'♠':'spades','♥':'hearts','♦':'diamonds','♣':'clubs'};
function paintHand(id:string,hand:Card[],conceal=false){
  const rail=$(id);
  while(rail.children.length>hand.length)rail.lastElementChild!.remove();
  hand.forEach((c,i)=>{
    const hidden=conceal&&i===1,key=hidden?'back':c.r+c.s;
    const item=rail.children[i] as HTMLElement|undefined;
    if(item?.dataset.card===key)return;
    const face=document.createElement('div');
    face.dataset.card=key;
    face.className='src-playing-card'+(hidden?' back':c.s==='♥'||c.s==='♦'?' red':'');
    face.setAttribute('role','img');
    face.setAttribute('aria-label',hidden?'Face-down card':c.r+' of '+suitNames[c.s]);
    if(hidden)face.innerHTML='<span aria-hidden="true" class="src-monogram">RB</span>';
    else face.innerHTML=`<span aria-hidden="true" class="src-corner">${c.r}<i>${c.s}</i></span><span aria-hidden="true" class="src-pip">${c.s}</span><span aria-hidden="true" class="src-corner bottom">${c.r}<i>${c.s}</i></span>`;
    if(item)item.replaceWith(face);else rail.append(face);
  });
  rail.toggleAttribute('data-empty',!hand.length);
}
root.innerHTML=`
<main class="src-shell"><div class="src-wrap">
  <header class="src-top">
    <a href="/gaming" aria-label="Back to Gaming">←</a>
    <div><small class="src-kicker">RICH BIZNESS · ARCADE 02</small><h1>Smoke Room Cards</h1></div>
    <span id="net" class="src-status">OFFLINE READY</span>
  </header>
  <div class="src-layout">
    <section class="src-table" aria-label="Card table">
      <header class="src-table-top"><span><b>♠</b> THE EMERALD TABLE</span><small>Virtual points · No wagers</small></header>
      <div class="src-felt">
        <section class="src-seat" aria-labelledby="dealerTitle">
          <div class="src-seat-label"><h2 id="dealerTitle">House <span id="dealerLabel">· Dealer</span></h2><output id="dealerScore" aria-label="Dealer total">—</output></div>
          <div id="dealerHand" class="src-hand"></div>
        </section>
        <div class="src-result" id="result" data-tone="ready" role="status" aria-atomic="true">
          <div><strong id="roundTitle">Ready to deal</strong><p id="log">Get as close to 21 as you can without going over.</p></div>
          <div class="src-round-points" id="roundPoints" hidden><b id="pot">0</b><small>PTS</small></div>
        </div>
        <section class="src-seat" aria-labelledby="playerLabel">
          <div class="src-seat-label"><h2 id="playerLabel">You · Player</h2><output id="playerScore" aria-label="Player total">0</output></div>
          <div id="playerHand" class="src-hand"></div>
        </section>
      </div>
      <div class="src-actions">
        <button id="deal" class="src-btn primary">Deal cards</button>
        <button id="hit" class="src-btn primary" disabled hidden>Hit</button>
        <button id="stand" class="src-btn" disabled hidden>Stand</button>
        <button id="double" class="src-btn" disabled hidden title="Draw exactly one card, then end your turn. No wager.">Double</button>
      </div>
      <p class="src-sync" id="sync" aria-live="polite"></p>
    </section>
    <aside class="src-side">
      <div class="src-stats" aria-label="Table stats">
        <article hidden><small>Rich XP</small><strong id="xp">0</strong></article>
        <article><small>Best score</small><strong id="best">0</strong></article>
        <article><small>Wins</small><strong id="wins">0</strong></article>
        <article><small>Streak</small><strong id="streak">0</strong></article>
      </div>
      <section class="src-card">
        <h2>Table settings</h2>
        <div class="src-modes" aria-label="Play mode"><button class="src-btn active" data-mode="solo" aria-pressed="true">Solo</button><button class="src-btn" data-mode="local" aria-pressed="false">Local</button><button class="src-btn" data-mode="online" aria-pressed="false">Online</button></div>
        <label class="src-field" for="difficulty">House difficulty</label>
        <select id="difficulty" class="src-select"><option value="rookie">Rookie</option><option value="elite" selected>Elite</option><option value="boss">Boss</option></select>
        <p id="modeHint" class="src-log">Play against the house. No sign-in required.</p>
      </section>
      <section class="src-card" id="onlineTable" hidden>
        <h2>Online table</h2><label class="src-field" for="roomCode">Room code</label>
        <input id="roomCode" class="src-input" maxlength="8" placeholder="Enter code" autocomplete="off" autocapitalize="characters">
        <div class="src-controls"><button id="createRoom" class="src-btn primary">Create</button><button id="joinRoom" class="src-btn">Join</button><button id="leaveRoom" class="src-btn">Leave</button></div>
        <p id="roomState" class="src-log" aria-live="polite">Tap In required for realtime play.</p><p id="roomRound" class="src-log" aria-live="polite" hidden></p>
      </section>
      <section class="src-card"><h2>Leaderboard</h2><div id="leaders" class="src-board"></div></section>
    </aside>
  </div>
</div></main>`;
function notice(title:string,message:string,tone='ready',points?:number){
  $('#roundTitle').textContent=title;
  $('#log').textContent=message;
  $('#result').dataset.tone=tone;
  $('#roundPoints').hidden=points===undefined;
  $('#pot').textContent=points?.toLocaleString()??'0';
}
function render(){
  const active=!roundOver;
  root!.dataset.gameplayActive=String(active);
  paintHand('#playerHand',player);
  paintHand('#dealerHand',dealer,hideDealer);
  $('#playerScore').textContent=String(total(player));
  $('#dealerScore').textContent=!dealer.length?'—':hideDealer?'?':String(total(dealer));
  $('#streak').textContent=String(streak);
  const deal=$<HTMLButtonElement>('#deal');
  deal.hidden=deal.disabled=active;
  deal.textContent=player.length?'Next hand':'Deal cards';
  for(const key of ['hit','stand','double']){
    const button=$<HTMLButtonElement>('#'+key);
    button.hidden=!active;
    button.disabled=!active||(key==='double'&&player.length!==2);
  }
  $<HTMLSelectElement>('#difficulty').disabled=active;
  root!.querySelectorAll<HTMLButtonElement>('[data-mode],#createRoom,#joinRoom,#leaveRoom').forEach(b=>b.disabled=active);
}
function focusAction(selector:string){if(document.activeElement instanceof HTMLButtonElement&&document.activeElement.disabled)$(selector).focus({preventScroll:true});}
function start(){
  if(disposed||!roundOver)return;
  matchEpoch++;deck=newDeck();cloudGame.begin(user?.id);
  roundLevel=$<HTMLSelectElement>('#difficulty').value;
  player=[deck.pop()!,deck.pop()!];dealer=[deck.pop()!,deck.pop()!];roundOver=false;hideDealer=true;
  $('#sync').textContent='';
  if(total(player)===21){void finishRound('natural');return;}
  notice('Your move','Hit for another card, or stand to play the house.','active');
  render();
  focusAction('#hit');
}
function draw(double=false){
  if(disposed||roundOver||(double&&player.length!==2))return;
  const next=deck.pop();
  if(!next){void finishRound();return;}
  player.push(next);
  const score=total(player);
  if(score>=21){void finishRound(score>21?'bust':'twenty-one');return;}
  if(double){void stand();return;}
  notice('Your move','You drew '+next.r+' of '+suitNames[next.s]+'. Hit or stand.','active');
  render();
}
async function stand(){
  if(disposed||roundOver)return;
  const stop=roundLevel==='rookie'?16:roundLevel==='boss'?18:17;
  while(total(dealer)<stop){const next=deck.pop();if(!next)break;dealer.push(next);}
  await finishRound();
}
async function finishRound(reason?:'natural'|'bust'|'twenty-one'){
  if(disposed||roundOver)return;
  roundOver=true;hideDealer=false;
  const p=total(player),d=total(dealer);
  let result='push',score=400;
  if(p>21){result='loss';score=100}
  else if(d>21||p>d){result='win';score=1000+Math.max(0,21-p)*50+streak*100;streak++}
  else if(p<d){result='loss';score=100;streak=0}
  const title=reason==='bust'?'You busted':result==='push'?'Push · Tie':result==='win'?(reason==='natural'?'Blackjack!':'You win'):'House wins';
  const summary=`You ${p} · House ${d}${d>21?' (bust)':''}`;
  notice(title,summary,result,score);
  writeArcadeSave(SAVE,{streak,mode});
  render();focusAction('#deal');
  if(mode==='online'&&room)void broadcast({type:'result',player,dealer,result,score,streak}).catch(()=>{ /* Round still saves without realtime. */ });
  await syncResult(result,score);
}
async function syncResult(result:string,score:number){
  const epoch=matchEpoch;
  const state=await cloudGame.complete(score,mode,result,{streak,mode});
  if(!disposed&&epoch===matchEpoch){
    $('#sync').textContent=state==='synced'?'Cloud saved':state==='unconfirmed'?'Cloud save unconfirmed':'Local play';
    if(state==='synced')await stats();
  }
}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="src-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();$('#best').textContent=Number(p?.best_score||0).toLocaleString();$('#wins').textContent=Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0).toLocaleString()}}
async function createRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=Math.random().toString(36).slice(2,8).toUpperCase();const {data:r,error}=await supabase.from('game_rooms').insert({room_code:code,game_key:GAME,host_user_id:user.id,status:'active',game_state:{}}).select().single();if(error||!r)return $('#roomState').textContent=error?.message??'Room unavailable';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'host',status:'active'});room=r;($<HTMLInputElement>('#roomCode')).value=code;$('#roomState').textContent=`TABLE ${code} OPEN`;subscribe()}
async function joinRoom(){if(!user)return $('#roomState').textContent='Tap In required.';const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();const {data:r}=await supabase.from('game_rooms').select('*').eq('room_code',code).eq('game_key',GAME).maybeSingle();if(!r)return $('#roomState').textContent='Table not found.';await supabase.from('game_room_members').insert({room_id:r.id,user_id:user.id,username:profile?.username,display_name:profile?.display_name,role:'player',status:'active'});room=r;$('#roomState').textContent=`JOINED TABLE ${code}`;subscribe()}
function validHand(raw:unknown):raw is Card[]{return Array.isArray(raw)&&raw.length<=52&&raw.every(c=>c&&suits.includes(c.s)&&ranks.some(([r,v])=>c.r===r&&c.v===v));}
function subscribe(){
  if(channel)void supabase.removeChannel(channel);
  const currentRoom=room.id;
  $('#roomRound').hidden=true;
  channel=supabase.channel(`${GAME}:${currentRoom}`).on('broadcast',{event:'state'},({payload}:any)=>{
    if(disposed||room?.id!==currentRoom||payload?.user===user?.id||payload?.type!=='result')return;
    if(!validHand(payload.player)||!validHand(payload.dealer))return;
    const shared=$('#roomRound');
    shared.textContent=`Shared round · Player ${total(payload.player)} · House ${total(payload.dealer)}`;
    shared.hidden=false;
  }).subscribe(s=>{
    if(!disposed&&room?.id===currentRoom)$('#net').textContent=s==='SUBSCRIBED'?'REALTIME LIVE':s;
  });
}
async function broadcast(payload:any){if(channel)await channel.send({type:'broadcast',event:'state',payload:{...payload,user:user?.id}})}
function leave(){if(channel)void supabase.removeChannel(channel);channel=null;room=null;$('#roomRound').hidden=true;$('#roomState').textContent='Left realtime table.';$('#net').textContent='OFFLINE READY'}
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>{
  if(!roundOver)return;
  mode=b.dataset.mode!;
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(x=>{
    x.classList.toggle('active',x===b);
    x.setAttribute('aria-pressed',String(x===b));
  });
  $('#onlineTable').hidden=mode!=='online';
  $('#modeHint').textContent=mode==='local'?'Pass this device to take turns playing the house.':mode==='online'?'Join a table to share completed rounds.':'Play against the house. No sign-in required.';
  if(mode!=='online'&&room)leave();
});
$('#deal').onclick=start;
$('#hit').onclick=()=>draw();
$('#stand').onclick=()=>void stand();
$('#double').onclick=()=>draw(true);
$('#createRoom').onclick=()=>void createRoom();
$('#joinRoom').onclick=()=>void joinRoom();
$('#leaveRoom').onclick=leave;
const savedStreak=Number(readArcadeSave(SAVE).streak??0);
streak=Number.isSafeInteger(savedStreak)&&savedStreak>=0?savedStreak:0;
render();
(async()=>{
 const {data:{session}}=await supabase.auth.getSession();
 if(disposed)return;
 user=session?.user||null;
 if(user){
   const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();
   if(disposed)return;
   profile=p;
   $('#playerLabel').textContent=`${p?.display_name||p?.username||'You'} · Player`;
 }
 await stats();
})();
window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
