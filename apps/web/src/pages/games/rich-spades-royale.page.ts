import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import {mountSpadesInvite} from './spades-invite-table';
import {legalSpadesCards,trickWinner,contractResult,chooseSpadesCard,suitName,cardName,championshipWinner,championshipSave,type ChampionshipSave,type ChampionshipGoal,type Suit,type Card,type Play,type Difficulty} from './spades-solo-rules';
const cloudGame=createArcadePersistence('rich-spades-royale');let disposed=false,matchEpoch=0;
import { supabase } from '../../core/supabase/client';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import './rich-spades-royale.css';

const GAME_ID='677a0e40-4b15-4d1f-8f5a-cc7be5a73c05';
const GAME='rich-spades-royale';
const suits:Suit[]=['♠','♥','♦','♣'];
const ranks=[['2',2],['3',3],['4',4],['5',5],['6',6],['7',7],['8',8],['9',9],['10',10],['J',11],['Q',12],['K',13],['A',14]] as const;
const root=document.querySelector<HTMLElement>('#app')!;
const $=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
let hands:[Card[],Card[],Card[],Card[]]=[[],[],[],[]], trick:Play[]=[],lastTrick:Play[]=[],lastWinner:number|null=null, lead:Suit|null=null, turn=0, dealer=0, handNo=1, bids:[number,number,number,number]=[0,0,0,0], tricks:[number,number,number,number]=[0,0,0,0], teamScore:[number,number]=[0,0], bags:[number,number]=[0,0], bidding=true, roundOver=false, spadesBroken=false, mode='solo', difficulty='elite', started=Date.now(), user:any=null, inviteActive=false;
const soloNames=['YOU','WEST','PARTNER','EAST'];
let championship:ChampionshipSave|null=null,revealedSeat:number|null=null,bidSeat=0,playerDisplay='YOU';
const seriesKey='rb-spades-championship-v1';
const isHuman=(s:number)=>s<(championship?.humans??1);
const privateTable=()=>!!championship&&championship.humans>1;
const seatName=(s:number)=>championship?(isHuman(s)?'PLAYER '+(s+1):'CPU '+(s+1)):soloNames[s]!;
const homeTeam=(i:number)=>championship?(i===0?'EMERALD TEAM':'GOLD TEAM'):(i===0?'YOUR TEAM':'RIVAL TEAM');
const shuffled=()=>{const d=suits.flatMap(s=>ranks.map(([r,v])=>({s,r,v})));for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j]!,d[i]!]}return d};
const sortHand=(h:Card[])=>h.sort((a,b)=>suits.indexOf(a.s)-suits.indexOf(b.s)||a.v-b.v);
const cardHtml=(c:Card,playable=false,i=0)=>`<button type="button" class="rsr-cardface ${c.s==='♥'||c.s==='♦'?'red':''}" data-card="${i}" data-suit="${suitName[c.s]}" aria-label="${cardName(c)}" ${playable?'':'disabled'}><span class="rsr-rank">${c.r}</span><span class="rsr-suit">${c.s}</span><small>${c.r}${c.s}</small></button>`;
root.innerHTML=`<main class="rsr-shell"><div class="rsr-wrap"><header class="rsr-top"><a href="/gaming.html">←</a><div class="rsr-brand"><small>RICH BIZNESS ELITE GAME 26 / 28</small><h1>RICH SPADES ROYALE</h1></div><span id="net" class="rsr-status">OFFLINE READY</span></header><section class="rsr-hero"><div><small class="rsr-kicker">SOLO • CHAMPIONSHIP • INVITE TABLE</small><h2>RUN THE SUIT.</h2><p>Play Solo, compete in a local championship, or invite one friend to a private, unranked table. Bid your contract, follow suit, and watch the bags.</p></div><div class="rsr-stats"><article hidden style="display:none"><small>RICH XP</small><strong id="xp">0</strong></article><article><small>BEST SCORE</small><strong id="best">0</strong></article><article><small>WINS</small><strong id="wins">0</strong></article><article><small>TEAM SCORE</small><strong id="teamScore">0</strong></article></div></section><section class="rsr-layout" id="spadesSolo"><section class="rsr-table" aria-label="Spades table">
<div id="champHUD" class="rsr-champ-hud" hidden><div><strong>♛ CHAMPIONSHIP</strong><small id="champGoal"></small></div><div class="rsr-champ-bars"><span><i id="champBar0"></i></span><span><i id="champBar1"></i></span></div><p id="champStatus"></p></div><div class="rsr-tabletop"><div class="rsr-teamstrip"><div><small id="team0name">YOUR TEAM</small><strong id="teamScoreLive">0</strong><span id="contract0">Contract —</span></div><div class="rsr-tablemark">♠<small>ROYALE</small></div><div><small id="team1name">RIVAL TEAM</small><strong id="rivalScore">0</strong><span id="contract1">Contract —</span></div></div>
<div class="rsr-seat north" data-seat="2"><h3>NORTH • PARTNER</h3><div id="hand2" class="rsr-hand"></div><small id="seat2info"></small></div>
<div class="rsr-seat west" data-seat="1"><h3>WEST • RIVAL</h3><div id="hand1" class="rsr-hand"></div><small id="seat1info"></small></div>
<div class="rsr-seat east" data-seat="3"><h3>EAST • RIVAL</h3><div id="hand3" class="rsr-hand"></div><small id="seat3info"></small></div>
<div class="rsr-scorebar"><span class="rsr-pill">HAND <b id="handNo">1</b></span><span class="rsr-pill">TRICKS <b id="tricks">0-0</b></span><span class="rsr-pill">BAGS <b id="bags">0-0</b></span></div>
<div class="rsr-center"><span id="suitRule">SPADES UNBROKEN</span><div id="trick" class="rsr-trick"></div><span id="lastWinner"></span></div></div>
<div class="rsr-south" data-seat="0"><div class="rsr-player-row"><h3 id="playerName">YOU • SOUTH</h3><span id="seat0info"></span></div><div id="spadesCurtain" class="rsr-curtain" hidden><strong id="curtainText"></strong><small>Private cards stay concealed until the next player is ready.</small><button id="revealHand" class="rsr-btn primary">REVEAL MY HAND</button></div><div id="hand0" class="rsr-hand"></div><p id="turnLabel" class="rsr-turn" role="status">Choose your bid.</p><div id="bidPanel" class="rsr-bid"></div><p id="log" class="rsr-log">New royal table ready.</p><div id="handSummary" class="rsr-summary" hidden></div><button id="nextHand" class="rsr-btn primary" hidden>DEAL NEXT HAND</button></div></section><aside class="rsr-side"><section class="rsr-card"><h3>PLAY MODE</h3><div class="rsr-grid"><button class="rsr-btn active" data-mode="solo">SOLO</button><button class="rsr-btn" type="button" data-mode="online">INVITE TABLE</button><button id="newGame" class="rsr-btn primary">NEW HAND</button></div><select id="difficulty" class="rsr-select" style="width:100%;margin-top:8px"><option value="rookie">ROOKIE TABLE</option><option value="elite" selected>ELITE TABLE</option><option value="boss">CROWN TABLE</option></select></section><section class="rsr-card rsr-champ-setup"><h3>♛ ROYALE CHAMPIONSHIP</h3><p>Race to the target score across real hands. One device, up to four friends or AI rivals. Local only, no account XP.</p><div class="rsr-champ-options"><label>Human players<select id="champHumans" class="rsr-select"><option value="1">1 + 3 AI</option><option value="2">2 + 2 AI</option><option value="3">3 + 1 AI</option><option value="4">4 friends</option></select></label><label>Score target<select id="champTarget" class="rsr-select"><option value="100">100 • Sprint</option><option value="250">250 • Royale</option><option value="500" selected>500 • Championship</option></select></label></div><button id="champStart" class="rsr-btn primary">START CHAMPIONSHIP</button><button id="champResume" class="rsr-btn" hidden>RESUME SAVED MATCH</button><div id="champHistory" class="rsr-champ-history" hidden></div></section><section class="rsr-card"><h3>ELITE LEADERBOARD</h3><div id="leaders" class="rsr-board"></div></section></aside></section><div id="spadesInviteHost" hidden></div><footer class="rsr-footer">RICH SPADES ROYALE • NIL • BAGS • SOLO SCORES + UNRANKED INVITE PLAY</footer></div></main>`;
function legalCards(seat:number){return legalSpadesCards(hands[seat]??[],lead,spadesBroken)}
function render(){
 if(inviteActive)return;root.dataset.gameplayActive=String(!bidding&&!roundOver);
 const handSeat=privateTable()?(bidding?bidSeat:turn):0;
 const canReveal=privateTable()&&!roundOver&&isHuman(handSeat)&&(bidding||trick.length<4);
 const showHand=!privateTable()||canReveal&&revealedSeat===handSeat;
 const active=!bidding&&!roundOver&&isHuman(turn)&&trick.length<4&&showHand;
 $('#playerName').textContent=championship?(roundOver?'HAND RESULTS':seatName(handSeat)+' • '+homeTeam(handSeat%2)):playerDisplay+' • SOUTH';
 $('#spadesCurtain').hidden=!privateTable()||roundOver||showHand;
 $('#curtainText').textContent=canReveal?'Pass to '+seatName(handSeat):'Waiting for the next turn…';
 $<HTMLButtonElement>('#revealHand').hidden=!canReveal;
 $<HTMLButtonElement>('#revealHand').disabled=!canReveal;
 $('#hand0').hidden=privateTable()&&!showHand;
 for(let s=0;s<4;s++){const el=$<HTMLElement>('#hand'+s);
  if(s===0){const legal=new Set(legalCards(handSeat));el.innerHTML=showHand?hands[handSeat]!.map((c,i)=>cardHtml(c,active&&legal.has(c),i)).join(''):''}
  else {el.innerHTML='<div class="rsr-deck" aria-hidden="true">♠</div><span class="rsr-count">'+hands[s]?.length+' cards</span>';const title=root.querySelector('[data-seat="'+s+'"] h3');if(title)title.textContent=championship?seatName(s)+' • '+(s%2?'GOLD':'EMERALD'):s===2?'NORTH • PARTNER':s===1?'WEST • RIVAL':'EAST • RIVAL'}
  const displaySeat=s===0?handSeat:s;
  $('#seat'+s+'info').textContent=bidding?(championship&&bids[displaySeat]!>=0?'Bid '+bids[displaySeat]:'Bid pending'):'Bid '+bids[displaySeat]+' · '+tricks[displaySeat]+' won';
  root.querySelector('[data-seat="'+s+'"]')?.classList.toggle('rsr-current',!bidding&&!roundOver&&turn===displaySeat&&trick.length<4);
 }
 const showing=trick.length?trick:lastTrick;
 $('#trick').innerHTML=[2,1,3,0].map(seat=>{const p=showing.find(x=>x.seat===seat),label=seatName(seat);return p?'<div class="rsr-played rsr-pos'+seat+(p.card.s==='♥'||p.card.s==='♦'?' red':'')+'"><small>'+label+'</small><b>'+p.card.r+p.card.s+'</b></div>':'<div class="rsr-empty rsr-pos'+seat+'">'+label+'</div>'}).join('');
 $('#handNo').textContent=String(roundOver?Math.max(1,handNo-1):handNo);$('#tricks').textContent=(tricks[0]+tricks[2])+'-'+(tricks[1]+tricks[3]);$('#bags').textContent=bags.join('-');$('#teamScore').textContent=String(teamScore[0]);$('#teamScoreLive').textContent=String(teamScore[0]);$('#rivalScore').textContent=String(teamScore[1]);$('#team0name').textContent=homeTeam(0);$('#team1name').textContent=homeTeam(1);
 $('#contract0').textContent=bidding?'Contract —':(tricks[0]+tricks[2])+' / '+(bids[0]+bids[2])+' tricks';$('#contract1').textContent=bidding?'Contract —':(tricks[1]+tricks[3])+' / '+(bids[1]+bids[3])+' tricks';
 $('#suitRule').textContent=lead?'FOLLOW '+suitName[lead].toUpperCase():spadesBroken?'SPADES BROKEN':'SPADES UNBROKEN';
 $('#lastWinner').textContent=lastWinner===null?'':seatName(lastWinner)+' won last trick';
 $('#turnLabel').textContent=bidding?(championship?seatName(bidSeat)+' · choose your bid.':'Choose your bid.'):roundOver?'Hand complete.':trick.length===4?'Resolving trick…':isHuman(turn)?((championship?seatName(turn):'Your')+' turn · '+(lead?'follow '+suitName[lead]+' if held.':spadesBroken?'lead any suit.':'spades are unbroken.')):(seatName(turn)+"'S TURN");
 $('#bidPanel').hidden=privateTable()&&bidding&&!showHand;
 document.querySelectorAll<HTMLButtonElement>('[data-bid]').forEach(b=>b.disabled=bidding&&!showHand);
 const winner=championship?championshipWinner(teamScore,championship.goal):null;
 $<HTMLButtonElement>('#nextHand').hidden=!roundOver||winner!==null;
 $<HTMLButtonElement>('#newGame').disabled=!!championship;$<HTMLSelectElement>('#difficulty').disabled=!!championship;$<HTMLButtonElement>('#champStart').disabled=!!championship&&!roundOver;
 $('#champHUD').hidden=!championship;$('#champHistory').hidden=!championship;root.querySelector('[data-mode="solo"]')?.classList.toggle('active',!championship);
 if(championship){
  $('#champGoal').textContent='FIRST TO '+championship.goal+' · '+championship.humans+' HUMAN'+(championship.humans===1?'':'S');
  [0,1].forEach(i=>$('#champBar'+i).style.width=Math.max(0,Math.min(100,teamScore[i]!/championship!.goal*100))+'%');
  $('#champStatus').textContent=winner!==null?homeTeam(winner)+' WINS THE CHAMPIONSHIP!':Math.max(...teamScore)>=championship.goal?'TIED AT TARGET · OVERTIME':'EMERALD '+teamScore[0]+' / '+championship.goal+' · GOLD '+teamScore[1]+' / '+championship.goal;
  $('#champHistory').innerHTML='<h4>HAND HISTORY</h4>'+(championship.history.length?championship.history.map(r=>'<div><span>HAND '+r.hand+'</span><b>'+r.deltas[0]+' / '+r.deltas[1]+'</b><small>Score '+r.scores.join(' / ')+'</small></div>').join(''):'<p>Complete a hand to begin your record.</p>');
  $('#champStatus').classList.toggle('rsr-winner',winner!==null);
 }
 document.querySelectorAll<HTMLButtonElement>('[data-card]').forEach(b=>b.onclick=()=>{if(showHand)void playCard(handSeat,Number(b.dataset.card))});
 saveLocal();
}
function deal(){if(disposed)return;matchEpoch++;if(!championship)cloudGame.begin(user?.id);const d=shuffled();hands=[[],[],[],[]];for(const [i,c] of d.entries())hands[i%4]?.push(c);hands.forEach(sortHand);trick=[];lastTrick=[];lastWinner=null;lead=null;turn=(dealer+1)%4;$('#handSummary').hidden=true;bids=[0,0,0,0];bidSeat=0;revealedSeat=null;if(championship)bids=bids.map((_,i)=>isHuman(i)?-1:aiBid(hands[i]!,i)) as typeof bids;tricks=[0,0,0,0];bidding=true;roundOver=false;spadesBroken=false;started=Date.now();buildBidPanel();render();$('#log').textContent='Bid your contract. Nil pays big but carries risk.'}
function buildBidPanel(){
 const p=$('#bidPanel');p.innerHTML=[0,1,2,3,4,5,6,7,8,9,10,11,12,13].map(n=>'<button class="rsr-btn" data-bid="'+n+'">'+(n===0?'NIL':n)+'</button>').join('');
 document.querySelectorAll<HTMLButtonElement>('[data-bid]').forEach(b=>b.onclick=()=>{
  if(!bidding||inviteActive||privateTable()&&revealedSeat!==bidSeat)return;
  bids[bidSeat]=Number(b.dataset.bid);
  if(championship&&bidSeat+1<championship.humans){bidSeat++;revealedSeat=null;render();return}
  if(!championship)for(let s=1;s<4;s++)bids[s]=aiBid(hands[s]??[],s);
  bidding=false;revealedSeat=null;turn=(dealer+1)%4;$('#log').textContent='Contract locked. Win tricks with your partner.';
  $('#bidPanel').innerHTML='<div class="rsr-log">'+bids.map((n,i)=>seatName(i)+' '+n).join(' • ')+'</div>';render();void advanceAI();
 });
}
function aiBid(h:Card[],seat:number){const high=h.filter(c=>c.v>=12).length,sp=h.filter(c=>c.s==='♠').length;let bid=Math.max(1,Math.min(8,Math.round(high*.75+sp*.35)));if(difficulty==='rookie')bid=Math.max(1,bid-1);if(difficulty==='boss')bid=Math.min(10,bid+1);if(seat===2&&bid===1&&Math.random()<.18)return 0;return bid}
async function resolveTrick(epoch:number){
 await new Promise(r=>setTimeout(r,420));
 if(disposed||inviteActive||epoch!==matchEpoch||trick.length!==4)return;
 const win=trickWinner(trick);if(!win)return;
 tricks[win.seat]=(tricks[win.seat]??0)+1;lastTrick=[...trick];lastWinner=win.seat;turn=win.seat;trick=[];lead=null;$('#log').textContent=seatName(win.seat)+' won the trick with '+cardName(win.card)+'.';render();
 if(hands.every(h=>h.length===0))await scoreHand();else await advanceAI();
}
async function playCard(seat:number,index:number){
 if(disposed||inviteActive||bidding||roundOver||trick.length>=4||seat!==turn||privateTable()&&isHuman(seat)&&revealedSeat!==seat)return;
 const epoch=matchEpoch,hand=hands[seat],c=hand?.[index];if(!hand||!c||!legalCards(seat).includes(c))return;
 hand.splice(index,1);if(!lead)lead=c.s;if(c.s==='♠')spadesBroken=true;trick.push({seat,card:c});revealedSeat=null;turn=(turn+1)%4;render();
 if(trick.length===4)await resolveTrick(epoch);else await advanceAI();
}
async function advanceAI(){
 if(disposed||inviteActive||bidding||roundOver||isHuman(turn)||trick.length===4)return;
 const epoch=matchEpoch,seat=turn;await new Promise(r=>setTimeout(r,260));
 if(disposed||inviteActive||epoch!==matchEpoch||seat!==turn||roundOver)return;
 const chosen=chooseSpadesCard(legalCards(turn),trick,turn,bids,tricks,difficulty as Difficulty);
 if(!chosen)return;const idx=hands[turn]?.indexOf(chosen)??-1;if(idx>=0)await playCard(turn,idx);
}
async function scoreHand(){
 if(disposed||roundOver)return;roundOver=true;
 const results=[0,1].map(team=>contractResult(bids,tricks,bags[team]!,team));
 for(const team of [0,1] as const){bags[team]=results[team]!.bags;teamScore[team]+=results[team]!.delta}
 const win=teamScore[0]>teamScore[1],score=Math.max(100,1000+teamScore[0]*5-teamScore[1]*2);
 $('#log').textContent=results[0]!.delta>results[1]!.delta?homeTeam(0)+' TOOK THE HAND.':results[0]!.delta===results[1]!.delta?'HAND TIED.':homeTeam(1)+' TOOK THE HAND.';
 $('#handSummary').innerHTML=results.map((r,i)=>'<div><strong>'+homeTeam(i)+'</strong><small>'+r.tricks+'/'+r.contract+' tricks · '+(r.made?'Contract made':'Contract set')+'</small><small>Nil '+(r.nil>=0?'+':'')+r.nil+' · bags +'+r.extra+' · penalty −'+r.penalty+'</small><b>'+(r.delta>=0?'+':'')+r.delta+'</b></div>').join('');
 $('#handSummary').hidden=false;if(championship)championship.history=[...championship.history,{hand:handNo,deltas:[results[0]!.delta,results[1]!.delta] as [number,number],scores:[...teamScore] as [number,number]}].slice(-10);dealer=(dealer+1)%4;handNo++;render();
 if(!championship)await syncResult(win?'win':'loss',score);
}
function saveLocal(){
 if(championship){championship={...championship,scores:[...teamScore],bags:[...bags],handNo,dealer,difficulty:difficulty as Difficulty};writeArcadeSave(seriesKey,championship);}
 else writeArcadeSave('rb-rich-spades-royale',{teamScore,bags,handNo,difficulty,mode});
 const saved=championshipSave(readArcadeSave(seriesKey));$('#champResume').hidden=!saved||!!championship;$('#champStart').textContent=saved?'NEW CHAMPIONSHIP • RESET RECORD':'START CHAMPIONSHIP';
}
function loadSolo(){
 const saved=readArcadeSave('rb-rich-spades-royale');const pair=(v:unknown):[number,number]=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)?[v[0],v[1]]:[0,0];
 teamScore=pair(saved.teamScore);bags=pair(saved.bags);handNo=Math.max(1,Math.floor(Number(saved.handNo)||1));dealer=(handNo-1)%4;
 difficulty=typeof saved.difficulty==='string'&&['rookie','elite','boss'].includes(saved.difficulty)?saved.difficulty:'elite';
 $<HTMLSelectElement>('#difficulty').value=difficulty;bags=[Math.max(0,bags[0]),Math.max(0,bags[1])];
}
function enterChampionship(saved?:ChampionshipSave){
 const goal=Number($<HTMLSelectElement>('#champTarget').value) as ChampionshipGoal,humans=Number($<HTMLSelectElement>('#champHumans').value);
 championship=saved??{goal,humans,scores:[0,0],bags:[0,0],handNo:1,dealer:0,difficulty:difficulty as Difficulty,history:[]};
 teamScore=[...championship.scores];bags=[...championship.bags];dealer=championship.dealer;handNo=championship.handNo;difficulty=championship.difficulty;
 $<HTMLSelectElement>('#difficulty').value=difficulty;$<HTMLSelectElement>('#champTarget').value=String(championship.goal);$<HTMLSelectElement>('#champHumans').value=String(championship.humans);
 if(championshipWinner(teamScore,championship.goal)!==null){matchEpoch++;hands=[[],[],[],[]];trick=[];lastTrick=[];lastWinner=null;lead=null;turn=0;tricks=[0,0,0,0];bids=[0,0,0,0];bidding=false;roundOver=true;$('#bidPanel').replaceChildren();$('#handSummary').hidden=true;$('#log').textContent='Saved championship results.';render();return}
 deal();
}

async function syncResult(result:string,score:number){const epoch=matchEpoch;const state=await cloudGame.complete(score,mode,result,{teamScore,bags,handNo,difficulty,mode});if(!disposed&&epoch===matchEpoch){$('#log').textContent+=state==='synced'?' • CLOUD SAVED':state==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';if(state==='synced')await stats();}}
async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Player')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="rsr-log">No ranked scores yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();$('#best').textContent=Number(p?.best_score||0).toLocaleString();$('#wins').textContent=Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0).toLocaleString()}}
const solo=$('#spadesSolo');
const invite = mountSpadesInvite({
 host:$('#spadesInviteHost'),account:()=>!disposed&&getAuthSnapshot().user?.id===user?.id?user?.id??null:null,
 request:(p_action,p_code,p_value,p_revision,signal)=>supabase.rpc('rb_spades_invite_v1',{p_action,p_code,p_value,p_revision}).abortSignal(signal),
 onPlaying:playing=>{if(inviteActive)root.dataset.gameplayActive=String(playing);},
 onReady:ready=>{$('#net').textContent=ready?'INVITE TABLE':'INVITES OFFLINE';},
 onExit:()=>{
  invite.close();inviteActive=false;solo.hidden=false;$('#net').textContent='OFFLINE READY';
  const url=new URL(location.href);url.searchParams.delete('mode');history.replaceState({},'',url);
  render();if(!bidding&&!roundOver){if(trick.length===4)void resolveTrick(matchEpoch);else void advanceAI()}document.querySelector<HTMLButtonElement>('[data-mode="online"]')?.focus();
 }
});
function openInvite(){
 matchEpoch++;inviteActive=true;solo.hidden=true;root.dataset.gameplayActive='false';$('#net').textContent='INVITE TABLE';
 const url=new URL(location.href);url.searchParams.set('mode','invite');history.replaceState({},'',url);
 invite.open();
}
document.querySelector<HTMLButtonElement>('[data-mode="online"]')!.onclick=openInvite;
document.querySelector<HTMLButtonElement>('[data-mode="solo"]')!.onclick=()=>{if(championship){championship=null;loadSolo()}deal()};
$('#champStart').onclick=()=>{if(!championship||roundOver)enterChampionship()};
$('#champResume').onclick=()=>{const saved=championshipSave(readArcadeSave(seriesKey));if(saved)enterChampionship(saved)};
$('#revealHand').onclick=()=>{const s=bidding?bidSeat:turn;if(!roundOver&&isHuman(s)&&(bidding||trick.length<4)){revealedSeat=s;render()}};

$('#newGame').onclick=deal;$('#nextHand').onclick=deal;
$<HTMLSelectElement>('#difficulty').onchange=e=>{if(championship){(e.target as HTMLSelectElement).value=difficulty;return}difficulty=(e.target as HTMLSelectElement).value;deal()};
(async()=>{loadSolo();const {data:{session}}=await supabase.auth.getSession();user=session?.user||null;if(disposed)return;
// Identity is resolved. A slow leaderboard must not delay the board or reset an active round.
deal();
if(new URLSearchParams(location.search).get('mode')==='invite')openInvite();
if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();if(disposed)return;playerDisplay=String(p?.display_name||p?.username||'YOU');if(!championship)$('#playerName').textContent=playerDisplay+' • SOUTH'}if(!disposed)await stats()})();
const disposeSpades=()=>{if(disposed)return;disposed=true;matchEpoch++;invite.close();};
(window as Window&{__rbPageCleanup?:()=>void}).__rbPageCleanup=disposeSpades;
window.addEventListener('pagehide',disposeSpades,{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});