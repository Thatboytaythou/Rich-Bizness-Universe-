import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import { supabase } from '../../core/supabase/client';
import {createGameRoom,joinGameRoom,leaveGameRoom} from './game-runtime-client';
import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import './smoke-room-cards.css';

type Card={r:string;s:string;v:number};
const GAME_ID='a7a3507e-cd4e-49e6-87cd-4b76a5c24290';
const GAME='smoke-room-cards',ROOM_TYPE='smoke_cards_share',CONTRACT='smoke-cards-share-v1';
const SAVE='rb-smoke-room-cards';
const cloudGame=createArcadePersistence(GAME);
let disposed=false,matchEpoch=0,roundLevel='elite';
const suits=['♠','♥','♦','♣'];
const ranks=[['A',11],['2',2],['3',3],['4',4],['5',5],['6',6],['7',7],['8',8],['9',9],['10',10],['J',10],['Q',10],['K',10]] as const;
const root=document.querySelector<HTMLElement>('#app');
if(!root)throw new Error('Missing #app mount');
if(root.dataset.gameOwner===GAME)throw new Error(`Duplicate ${GAME} runtime mount blocked`);
root.dataset.gameOwner=GAME;
let deck:Card[]=[],player:Card[]=[],dealer:Card[]=[],mode='solo',roundOver=true,hideDealer=true,streak=0,user:any=null,profile:any=null,room:any=null,channel:any=null,roomBusy=false,roomReady=false,revision=0,poll=0,refreshing=false;
const members=new Set<string>();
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
  root!.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.disabled=active||roomBusy);
  for(const key of ['#createRoom','#joinRoom'])$<HTMLButtonElement>(key).disabled=active||roomBusy||!!room;
  $<HTMLButtonElement>('#leaveRoom').disabled=active||roomBusy||!room;
  root!.dataset.smokeTableReady=String(tableReady());
}
function focusAction(selector:string){if(document.activeElement instanceof HTMLButtonElement&&document.activeElement.disabled)$(selector).focus({preventScroll:true});}
function start(){
  if(disposed||!roundOver)return;
  if(mode==='online'&&!tableReady()){notice('Table not ready','Join a verified online table first, or choose Solo.');return;}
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
  if(mode==='online'&&tableReady())void broadcast({type:'result',player,dealer,result,score,streak}).catch(()=>{ /* Round still saves without realtime. */ });
  await syncResult(result,score);
}
async function syncResult(result:string,score:number){
  const epoch=matchEpoch;
  const state=await cloudGame.complete(score,mode==='online'?'solo':mode,result,{streak,mode});
  if(!disposed&&epoch===matchEpoch){
    $('#sync').textContent=state==='synced'?'Cloud saved':state==='unconfirmed'?'Cloud save unconfirmed':'Local play';
    if(state==='synced')await stats();
  }
}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="src-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();$('#best').textContent=Number(p?.best_score||0).toLocaleString();$('#wins').textContent=Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0).toLocaleString()}}
function tableReady(){return !!room&&!!channel&&roomReady&&!!user&&getAuthSnapshot().user?.id===user.id;}
function unavailable(message:string){roomReady=false;members.clear();$('#roomRound').hidden=true;$('#roomState').textContent=message;$('#net').textContent=user?'SIGNED IN':'OFFLINE READY';render();}
async function detach(message='Left realtime table.'){revision++;clearInterval(poll);poll=0;refreshing=false;const previous=channel;channel=null;room=null;unavailable(message);if(previous)await supabase.removeChannel(previous).catch(()=>undefined);}
async function enter(op:'create'|'join'){
 if(!roundOver||roomBusy||room)return;if(!user||getAuthSnapshot().user?.id!==user.id){$('#roomState').textContent='Tap In required.';return;}
 const owner=user.id,attempt=++revision;roomBusy=true;render();$('#roomState').textContent='Checking table admission…';
 try{const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(op==='join'&&!/^[A-Z0-9]{4,8}$/.test(code)){unavailable('Enter a valid table code.');return;}
 const result=op==='create'?await createGameRoom(GAME,{maxPlayers:8,roomType:ROOM_TYPE,metadata:{contract:CONTRACT}}):await joinGameRoom(GAME,code,{metadata:{contract:CONTRACT}});
 if(disposed||attempt!==revision||getAuthSnapshot().user?.id!==owner)return;
 room=result.room;$<HTMLInputElement>('#roomCode').value=String(room.room_code);
 if(room.room_type!==ROOM_TYPE||room.max_players!==8||room.metadata?.contract!==CONTRACT){unavailable('Older table version. Leave this table and create a fresh invitation.');return;}
 $('#roomState').textContent='TABLE '+room.room_code+' · ADMITTED · CONNECTING';subscribe();
 }catch{if(!disposed&&attempt===revision)unavailable(op==='join'?'Could not join table. Check the code and availability.':'Could not create table. Try again.');}
 finally{if(!disposed){roomBusy=false;render();}}
}
function validHand(raw:unknown):raw is Card[]{return Array.isArray(raw)&&raw.length<=52&&raw.every(c=>c&&suits.includes(c.s)&&ranks.some(([r,v])=>c.r===r&&c.v===v));}
async function refreshMembers(rev:number,conn:any){
 if(refreshing||disposed||rev!==revision||channel!==conn||!room)return;refreshing=true;const rid=room.id,owner=user?.id;
 try{const [rows,current]=await Promise.all([supabase.from('game_room_members').select('user_id,role,status').eq('room_id',rid).in('status',['active','ready']),supabase.from('game_rooms').select('id,status,max_players,room_type,metadata').eq('id',rid).maybeSingle()]);
 if(disposed||rev!==revision||channel!==conn)return;
 if(rows.error||current.error||!current.data||(typeof current.data.status!=='string'||!['open','waiting','active'].includes(current.data.status))||current.data.max_players!==8||current.data.room_type!==ROOM_TYPE||(current.data.metadata as any)?.contract!==CONTRACT||getAuthSnapshot().user?.id!==owner){unavailable('Table membership unavailable. Leave and rejoin.');return;}
 const ids=new Set<string>((rows.data??[]).filter(m=>m.role==='host'||m.role==='player').map(m=>m.user_id).filter((id):id is string=>typeof id==='string')),present=Object.keys(conn.presenceState());
 if(ids.size>8||!ids.has(owner)||!present.includes(owner)){unavailable('Waiting for verified table membership…');return;}
 members.clear();for(const id of ids)if(id!==owner&&present.includes(id))members.add(id);
 if(!members.size)$('#roomRound').hidden=true;
 roomReady=true;$('#roomState').textContent='TABLE '+room.room_code+' · ADMITTED · SHARE HOUSE ROUNDS'+(members.size?' · '+members.size+' GUEST(S)':' · WAITING FOR GUESTS');$('#net').textContent='TABLE READY';render();
 }catch{if(rev===revision)unavailable('Table verification interrupted. Retrying…');}finally{if(rev===revision)refreshing=false;}
}
function subscribe(){
 const rev=++revision,currentRoom=room.id,conn=supabase.channel(`${GAME}:${currentRoom}`,{config:{broadcast:{self:false},presence:{key:user.id}}});channel=conn;$('#roomRound').hidden=true;
 conn.on('presence',{event:'sync'},()=>{if(disposed||rev!==revision||channel!==conn)return;const present=Object.keys(conn.presenceState());for(const id of members)if(!present.includes(id))members.delete(id);if(!members.size)$('#roomRound').hidden=true;if(!present.includes(user?.id))unavailable('Waiting for verified table membership…');void refreshMembers(rev,conn);}).on('broadcast',{event:'state'},({payload}:any)=>{
    if(disposed||rev!==revision||!tableReady()||typeof payload?.user!=='string'||!members.has(payload.user)||!Object.prototype.hasOwnProperty.call(conn.presenceState(),payload.user)||payload.type!=='result')return;
    if(!validHand(payload.player)||!validHand(payload.dealer))return;
    const shared=$('#roomRound');shared.textContent=`Unverified shared house round · Player ${total(payload.player)} · House ${total(payload.dealer)}`;shared.hidden=false;
 }).subscribe(async status=>{if(disposed||rev!==revision||channel!==conn)return;if(status==='SUBSCRIBED'){try{await conn.track({ready:true});if(rev===revision){await refreshMembers(rev,conn);clearInterval(poll);poll=window.setInterval(()=>void refreshMembers(rev,conn),1000);}}catch{if(rev===revision)unavailable('Realtime unavailable. Leave and retry.');}}else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){clearInterval(poll);unavailable('Realtime disconnected. Leave and rejoin.');}});
}
async function broadcast(payload:any){if(tableReady())await channel.send({type:'broadcast',event:'state',payload:{...payload,user:user.id}})}
async function leave(){if(!room||roomBusy||!roundOver)return false;roomBusy=true;render();try{await leaveGameRoom(GAME);if(!disposed)await detach();return true;}catch{if(!disposed)unavailable('Could not confirm leave. Retry.');return false;}finally{if(!disposed){roomBusy=false;render();}}}
root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=async()=>{
  if(!roundOver||roomBusy)return;
  const next=b.dataset.mode!;
  if(next!=='online'&&room&&!await leave())return;
  if(disposed)return;
  mode=next;
  root!.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(x=>{
    x.classList.toggle('active',x===b);
    x.setAttribute('aria-pressed',String(x===b));
  });
  $('#onlineTable').hidden=mode!=='online';
  $('#modeHint').textContent=mode==='local'?'Pass this device to take turns playing the house.':mode==='online'?'Join a table to share independent completed house rounds. No wagers or head-to-head result.':'Play against the house. No sign-in required.';
  render();
});
$('#deal').onclick=start;
$('#hit').onclick=()=>draw();
$('#stand').onclick=()=>void stand();
$('#double').onclick=()=>draw(true);
$('#createRoom').onclick=()=>void enter('create');
$('#joinRoom').onclick=()=>void enter('join');
$('#leaveRoom').onclick=()=>void leave();
const savedStreak=Number(readArcadeSave(SAVE).streak??0);
streak=Number.isSafeInteger(savedStreak)&&savedStreak>=0?savedStreak:0;
render();
(async()=>{
 const {data:{session}}=await supabase.auth.getSession();
 if(disposed)return;
 user=session?.user&&getAuthSnapshot().user?.id===session.user.id?session.user:null;
 if(user){
   const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();
   if(disposed)return;
   profile=p;$('#net').textContent='SIGNED IN';
   $('#playerLabel').textContent=`${p?.display_name||p?.username||'You'} · Player`;
 }
 await stats();
})();
const unsubscribe=subscribeAuth(snapshot=>{if(snapshot.ready&&user&&snapshot.user?.id!==user.id){user=null;void detach('Tap In required.')}});
window.addEventListener('pagehide',()=>{disposed=true;matchEpoch++;revision++;unsubscribe();clearInterval(poll);if(channel)void supabase.removeChannel(channel);channel=null;},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
