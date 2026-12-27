import {createArcadePersistence,readArcadeSave,writeArcadeSave} from './arcade-persistence';
import {escapeGameText} from './arcade-lifecycle';
import {accountGameSaveKey,createGameRoom,joinGameRoom,leaveGameRoom,trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {getAuthSnapshot,initializeAuth,subscribeAuth} from '../../core/auth/auth-store';
import {supabase} from '../../core/supabase/client';
import type {Json as DatabaseJson} from '../../core/supabase/database.types';
import {BUILDINGS,RESEARCH,UNIT_RULES,WIDTH,SIZE,CAPITAL,newEmpire,decodeEmpire,applyAction,economy,forecast,terrain,objective,controlled,countType,armyStrength,adjacent,armyPath,type Construct,type State,type Action,type Mode,type Tactic,type Research,type Unit} from './empire-builder-engine';
import {districtArt} from './empire-builder-art';
import {createLivingCity,cityEvents} from './empire-builder-scene';
import './empire-builder.css';
import {openEmpireFrontiers} from './empire-frontiers-ui';
const GAME_SLUG='empire-builder',SAVE='rb-empire-builder-v2',LEGACY='rb-empire-builder';
const cloudGame=createArcadePersistence(GAME_SLUG);
let disposed=false,epoch=0,owner:string|null=null,ready=false;let frontiers:ReturnType<typeof openEmpireFrontiers>|null=null;
let state=newEmpire(),saved:State|null=null,active=false,selected=CAPITAL,tab:'district'|'army'|'research'|'trade'='district',tactic:Tactic='assault';
let message='Select a campaign and establish your capital.',busy=false,roomBusy=false,legacyRecovered=false;
type PracticeRoom={id:string;code:string;host:string;revision:number;moveNumber:number;seen:Set<string>;polling:boolean;tail:Promise<void>};
let room:PracticeRoom|null=null,channel:ReturnType<typeof supabase.channel>|null=null,pollTimer:number|undefined;
const mount=document.querySelector<HTMLElement>('#app');if(!mount)throw new Error('Empire Builder mount not found');const app:HTMLElement=mount;
const ownerKey='richBiznessGameOwner';if(app.dataset[ownerKey]&&app.dataset[ownerKey]!==GAME_SLUG)throw new Error('Game mount already owned');app.dataset[ownerKey]=GAME_SLUG;
app.innerHTML=`<main class="eb-shell"><div class="eb-wrap">
<header class="eb-top"><a href="/gaming" aria-label="Back to Gaming">‹ <span>GAMING</span></a><div class="eb-brand"><small>RICH BIZNESS • 10 / 28</small><h1>EMPIRE BUILDER</h1></div><span class="eb-status" id="net">CONNECTING</span></header>
<section class="eb-overview"><div><span class="eb-kicker">THE IMPERIAL AGE</span><strong id="chapter">Founders’ Dawn</strong><p id="objective"></p></div><div class="eb-turn"><small>TURN</small><strong id="turn">1</strong><span id="orders">3 orders</span></div></section>
<section class="eb-resources" aria-label="Resource balance"><article><span class="eb-resource-icon gold">◆</span><small>GOLD</small><strong id="gold">900</strong><em id="goldDelta"></em></article><article><span class="eb-resource-icon food">✦</span><small>FOOD</small><strong id="food">500</strong><em id="foodDelta"></em></article><article><span class="eb-resource-icon ore">⬡</span><small>ORE</small><strong id="ore">320</strong><em id="oreDelta"></em></article><article><span class="eb-resource-icon power">ϟ</span><small>ENERGY</small><strong id="power">100</strong><em id="powerDelta"></em></article></section>
<div class="eb-game"><section class="eb-map" aria-label="Empire map"><div class="eb-maphead"><div><small>LIVING BATTLEFIELD</small><b id="territory"></b></div><div class="eb-key"><i class="eb-own"></i> You <i class="eb-rival"></i> Rival <button id="zoom" aria-pressed="false" aria-label="Enlarge map">ZOOM</button></div></div><div id="mapScroll" class="eb-board-scroll"><div class="eb-board" id="board"></div></div><div class="eb-mapfoot"><div class="eb-dominance"><i id="dominance"></i><i id="enemyDominance"></i></div><p id="status"></p></div></section>
<section class="eb-command" aria-label="Empire command"><div class="eb-commandhead"><div><small id="sector">DISTRICT 21</small><h2 id="districtName">Citadel</h2></div><div id="districtLevel"></div></div><div class="eb-command-tabs" role="group" aria-label="Command type"><button data-tab="district" aria-pressed="true">DISTRICT</button><button data-tab="army" aria-pressed="false">ARMY</button><button data-tab="research" aria-pressed="false">RESEARCH</button><button data-tab="trade" aria-pressed="false">TRADE</button></div><div id="commandBody"></div><div class="eb-actionbar"><button id="pause" class="eb-btn">PAUSE</button><button id="endTurn" class="eb-btn primary">END TURN <span>›</span></button></div><p class="eb-log" id="log" role="status"></p></section></div>
<section class="eb-launch" id="launch"><div class="eb-launchbox"><small class="eb-kicker">YOUR EMPIRE AWAITS</small><h2 id="launchTitle">Establish a dynasty</h2><p id="launchCopy">Build a connected territory, develop technologies and lead a strategic conquest.</p><div class="eb-frontier-preview" id="frontiersPreview"><img src="/images/games/empire-frontiers/hq.webp" alt="Original Emerald Citadel model"><div><small class="eb-kicker">NEW LIVE STRATEGY</small><b>Imperial Frontiers</b><span>192 districts, 3 civilizations, independent armies, real-time battles and an active economy.</span></div></div><div class="eb-launchfields"><label>GAME MODE<select id="mode"><option value="frontiers">Frontiers • real-time strategy</option><option value="campaign">Classic • 3 chapters</option><option value="skirmish">AI conquest</option><option value="local">Local challenge • static rival</option><option value="online">Shared war room • practice</option></select></label><label>RIVAL DIFFICULTY<select id="difficulty"><option value="1">Rookie</option><option value="2" selected>Elite</option><option value="3">Imperial</option></select></label></div><div class="eb-launchactions"><button class="eb-btn primary" id="resume" hidden>RESUME EMPIRE</button><button class="eb-btn primary" id="start" disabled>START EMPIRE</button><button class="eb-btn" id="newConfirm" hidden>CONFIRM NEW EMPIRE</button></div><p id="recoverNotice"></p></div></section>
<section class="eb-intel"><details><summary>WAR COUNCIL <span id="army"></span></summary><div id="history"></div></details><details id="roomPanel"><summary>ONLINE WAR ROOM <span>PRIVATE PRACTICE</span></summary><p>Shared unranked empire. Host validates orders; invited player can send commands. Competitive matchmaking and server-validated battles require the next upgrade.</p><input id="roomCode" maxlength="12" placeholder="ENTER ROOM CODE" aria-label="Room code"/><div class="eb-roomactions"><button id="createRoom" class="eb-btn">CREATE ROOM</button><button id="joinRoom" class="eb-btn">JOIN ROOM</button><button id="leaveRoom" class="eb-btn" hidden>LEAVE ROOM</button></div><p id="roomState">Tap In required for online empires.</p></details><details><summary>STRATEGY LEADERBOARD <span id="best">0</span></summary><div class="eb-list" id="leaders">Loading rankings…</div></details></section><footer class="eb-footer"><span>SCORE <b id="score">0</b></span><span>EMPIRE BUILDER • IMPERIAL AGE</span><span hidden id="xp">0</span></footer></div></main>`;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>app.querySelector<T>(s)!;
$('.eb-game').insertBefore($('#launch'),$('.eb-command'));
const money=(n:number)=>n.toLocaleString('en-US');
const alive=()=>!disposed;
const guestKey=SAVE+':guest';
const saveKey=()=>owner?accountGameSaveKey(SAVE,owner):guestKey;
const bestKey=()=>owner?accountGameSaveKey('eb-best-v2',owner):'eb-best-v2:guest';
function readBest(){try{return Math.max(0,Number(localStorage.getItem(bestKey())??(owner?0:localStorage.getItem('eb-best'))) ||0);}catch{return 0;}}
function restore(){
 saved=decodeEmpire(readArcadeSave(saveKey()));
 legacyRecovered=false;
 if(!saved&&!owner){saved=decodeEmpire(readArcadeSave(LEGACY));legacyRecovered=!!saved;}
 if(saved&&saved.mode==='online')saved=null;
 state=saved?structuredClone(saved):newEmpire();selected=state.capital;
 active=false;message=saved?'Your empire is ready to resume.':'Select a campaign and establish your capital.';
}
function save(){if(state.mode==='online')return; if(!writeArcadeSave(saveKey(),state))message+=' • Device storage unavailable';saved=structuredClone(state);}
function showMode(){
 app.dataset.gameplayActive=String(active&&state.phase==='active');$('#launch').hidden=active&&state.phase==='active';$('.eb-command').hidden=!active||state.phase!=='active';
 $('#launchTitle').textContent=state.phase==='won'?'Empire victorious':state.phase==='lost'?'Empire fallen':saved?.phase==='active'?'Return to your empire':'Establish a dynasty';
 $('#launchCopy').textContent=state.phase==='won'?'Your conquest is complete. Start another dynasty to improve your score.':state.phase==='lost'?'Your capital or supplies fell. Rebuild a stronger economy and army.':saved?.phase==='active'?'Your districts, army, research and orders are saved. Resume exactly where you left off.':'Build a connected territory, develop technologies and lead a strategic conquest.';
 $('#resume').hidden=!!room||!(saved?.phase==='active');const isFrontier=$<HTMLSelectElement>('#mode').value==='frontiers';$('.eb-game').dataset.frontiers=String(isFrontier&&!active);$('#frontiersPreview').hidden=!isFrontier;$('#start').textContent=isFrontier?'PLAY FRONTIERS':saved?.phase==='active'?'NEW EMPIRE':'START EMPIRE';$('#resume').textContent='RESUME CLASSIC';
 $('#start').toggleAttribute('disabled',!ready||roomBusy||!!room&&owner!==room.host);$('#recoverNotice').textContent=legacyRecovered?'Original save recovered. Your old save remains untouched.':owner?'Rich ID • account-specific device saves':'Guest • saved on this device';
 $('#pause').toggleAttribute('disabled',!active);$('#endTurn').toggleAttribute('disabled',!active||state.phase!=='active'||busy||roomBusy);
}
function buildBoard(){
 const b=$('#board');b.innerHTML=Array.from({length:SIZE},(_,i)=>`<button class="eb-tile" data-tile="${i}" aria-label="District ${i+1}"></button>`).join('')+'<canvas id="ebLivingCity" aria-hidden="true"></canvas>';
}
function renderBoard(){
 for(const node of $('#board').querySelectorAll<HTMLButtonElement>('[data-tile]')){
 const i=Number(node.dataset.tile),t=state.board[i]!;const frontier=t.owner==='neutral'&&adjacent(i).some(j=>state.board[j]?.owner==='player');
 const signature=[t.type,t.level,t.owner].join(':');
 if(node.dataset.art!==signature){node.innerHTML=districtArt(t,i)+`<span class="eb-cell-level">${t.level?'L'+t.level:''}</span>`;node.dataset.art=signature;}
 node.dataset.owner=t.owner;node.dataset.building=t.type;node.dataset.army=String(i===state.armyPosition&&state.army>0);node.dataset.level=String(t.level);node.classList.toggle('selected',selected===i);node.classList.toggle('frontier',frontier);
 node.setAttribute('aria-pressed',String(selected===i));node.setAttribute('aria-label',`District ${i+1}, ${terrain(i)}, ${t.owner}, ${t.type==='empty'?'undeveloped':BUILDINGS[t.type].name+', level '+t.level}`);
 }
}
const actionBtn=(action:string,label:string,desc:string,disabled=false,extra='')=>`<button class="eb-order" data-order="${action}" ${disabled?'disabled':''} ${extra}><b>${label}</b><small>${desc}</small></button>`;
function renderCommands(){
 const t=state.board[selected]!,can=active&&state.phase==='active'&&state.actions>0&&!busy&&!roomBusy;
 const name=t.type==='empty'?'Undeveloped '+terrain(selected):BUILDINGS[t.type].name;
 $('#sector').textContent=`DISTRICT ${String(selected+1).padStart(2,'0')} • ${terrain(selected).toUpperCase()} • ${t.owner.toUpperCase()}${selected===state.armyPosition&&state.army?' • ARMY HERE':''}`;$('#districtName').textContent=name;$('#districtLevel').textContent=t.level?'LEVEL '+t.level:'OPEN LAND';
 for(const b of app.querySelectorAll<HTMLButtonElement>('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
 let body='';
 if(tab==='district'){
 if(t.owner==='enemy'){
  const f=forecast(state,selected,tactic)!;
  body=`<div class="eb-forecast"><div><small>YOUR FORCE</small><strong>${f.strength}</strong></div><span>VS</span><div><small>DEFENCE</small><strong>${f.defense}</strong></div></div><div class="eb-tactics" role="group" aria-label="Attack tactic">${(['assault','flank','siege'] as const).map(x=>`<button data-tactic="${x}" aria-pressed="${x===tactic}">${x.toUpperCase()}</button>`).join('')}</div><p class="eb-advice">${!f.eligible?'Connect your territory; flank from two sides or recruit siege engines.':f.win?'Forecast: Victory • lose '+f.losses+' units':'Forecast: Repelled • recruit more soldiers or change tactics'}</p>`+actionBtn('attack','CONQUER DISTRICT',f.cost+' food • '+f.losses+' projected losses',!can||!f.eligible||state.food<f.cost||!state.army,'id="attack"');
 }else if(t.type==='empty'){
  const connected=state.legacy||t.owner==='player'||adjacent(selected).some(i=>state.board[i]?.owner==='player');
  body=`<p class="eb-advice">${connected?'Choose construction. Each building changes production or military options.':'Build on a highlighted border district; territory must be connected.'}</p><div id="builds" class="eb-cardgrid">${(Object.keys(BUILDINGS).filter(b=>b!=='hq') as Construct[]).map(b=>{const d=BUILDINGS[b];return actionBtn('build:'+b,d.name,d.cost+' gold'+(d.ore?' · '+d.ore+' ore':'')+' • '+d.desc,!can||!connected||state.gold<d.cost||state.ore<d.ore,`data-build="${b}"`);}).join('')}</div>`;
 }else{body=`<div class="eb-selected-art">${districtArt(t,selected)}<div><b>${BUILDINGS[t.type].desc}</b><p>${t.level>=5?'Fully developed district.':'Upgrade to increase income, production or military defence.'}</p></div></div>`+actionBtn('upgrade','UPGRADE DISTRICT',t.level>=5?'MAX LEVEL':120*t.level+' gold · '+35*t.level+' ore',!can||t.level>=5||state.gold<120*t.level||state.ore<35*t.level,'id="upgrade"')+actionBtn('march','MARCH ARMY HERE',selected===state.armyPosition?'Army stationed here':armyPath(state,selected).length>1?'Move '+(armyPath(state,selected).length-1)+' districts • 1 order':'No friendly route',!can||selected===state.armyPosition||!state.army||armyPath(state,selected).length<2, 'id="march"');}
 }else if(tab==='army'){
  body=`<div class="eb-army-summary"><strong>${state.army} troops</strong><small>District ${state.armyPosition+1} • Combat strength ${armyStrength(state)} • Upkeep ${economy(state).upkeep} food/turn</small></div><div class="eb-cardgrid">${(Object.keys(UNIT_RULES) as Unit[]).map(u=>{const r=UNIT_RULES[u];const req=!countType(state,'barracks')?'Barracks required':u==='cavalry'&&(!state.research.includes('cavalry')||!countType(state,'outpost'))?'Mounted Corps + Stronghold':u==='siege'&&(!state.research.includes('metallurgy')||!countType(state,'forge'))?'Steelworks + Foundry':'';return actionBtn('recruit:'+u,r.name+' · '+state.units[u],req||r.gold+' gold · '+r.food+' food'+(r.ore?' · '+r.ore+' ore':'')+' • +'+(u==='infantry'?2:1)+' unit'+(u==='infantry'?'s':''),!can||!!req||state.gold<r.gold||state.food<r.food||state.ore<r.ore);}).join('')}</div>`;
 }else if(tab==='research'){
  body=`<p class="eb-advice">Academy generates research energy. Technologies alter production, defence and combat.</p><div class="eb-cardgrid eb-tech">${(Object.keys(RESEARCH) as Research[]).map(k=>{const r=RESEARCH[k],done=state.research.includes(k),locked=!r.requires.every(x=>state.research.includes(x));return actionBtn('research:'+k,(done?'✓ ':'')+r.name,done?r.desc:!countType(state,'lab')?'Build Academy':locked?'Requires '+r.requires.map(x=>RESEARCH[x].name).join(' + '):r.cost+' energy • '+r.desc,!can||done||locked||!countType(state,'lab')||state.power<r.cost);}).join('')}</div>`;
 }else{
  const available=countType(state,'market')>0;body=`<p class="eb-advice">${available?'Exchange surplus supplies for gold.':'Construct a Trade Port to send caravans.'}</p><div class="eb-cardgrid">${actionBtn('trade:food','FOOD CARAVAN','60 food → 100 gold',!can||!available||state.food<60)}${actionBtn('trade:ore','ORE CARAVAN','60 ore → 145 gold',!can||!available||state.ore<60)}</div>`;
 }
 $('#commandBody').innerHTML=body;
}
function render(){
 renderBoard();const e=economy(state);for(const k of ['gold','food','ore','power'] as const){$('#'+k).textContent=money(state[k]);const d=$('#'+k+'Delta');d.textContent=(e[k]>=0?'+':'')+money(e[k])+'/turn';d.classList.toggle('negative',e[k]<0);}
 $('#turn').textContent=String(state.turn);$('#orders').textContent=state.actions+' orders';$('#army').textContent=state.army+' troops';$('#score').textContent=money(state.score);$('#best').textContent=money(Math.max(state.score,readBest()));
 const own=controlled(state,'player'),enemy=controlled(state,'enemy');$('#territory').textContent=own+' / '+SIZE+' districts';$('#dominance').style.width=(own/SIZE*100)+'%';$('#enemyDominance').style.width=(enemy/SIZE*100)+'%';$('#status').textContent=`${own} yours · ${enemy} rival · ${SIZE-own-enemy} frontier`;
 const obj=objective(state);$('#chapter').textContent=obj.name;$('#objective').textContent=state.legacy?'Recovered campaign • control 12 districts and eliminate the rival.':obj.detail;
 $('#log').textContent=message;$('#history').innerHTML=state.history.map(x=>'<p>'+escapeGameText(x)+'</p>').join('');
 renderCommands();showMode();scene.update(state,active&&state.phase==='active');
}
function finish(){
 active=false;const points=Math.max(300,state.score+(state.phase==='won'?2500:600)+state.turn*120);if(state.mode!=='online'){try{localStorage.setItem(bestKey(),String(Math.max(points,readBest())))}catch{}}
 message=(state.phase==='won'?'EMPIRE VICTORY':'EMPIRE COLLAPSED')+' • '+money(points)+' SCORE';
 const token=epoch;render();if(owner&&state.mode!=='online')void cloudGame.complete(points,state.mode,state.phase==='won'?'won':'defeat',state).then(r=>{if(alive()&&epoch===token){message+=' • '+(r==='synced'?'CLOUD SAVED':r==='unconfirmed'?'CLOUD UNCONFIRMED':'LOCAL ONLY');render();void loadStats();}});
}
function resolve(a:Action){
 const previous=state;const result=applyAction(state,a);
 if(!result.ok){message=result.message;render();return false;}
 state=result.state;message=result.message;save();render();
 if(state.phase!=='active')finish();scene.play(cityEvents(previous,state,a));return true;
}
function command(a:Action){
 if(!active||busy||roomBusy)return;
 if(state.mode==='online'&&!room){message='No active room. Reconnect or start a local empire.';render();return;}
 if(state.mode==='online'&&room){if(owner===room.host){if(resolve(a)){room.revision++;void publishRoom();}}else void requestRoom(a);return;}
 resolve(a);
}
function begin(){
 if($<HTMLSelectElement>('#mode').value==='frontiers'){if(room){message='Leave your practice room before entering Frontiers.';render();return;}active=false;scene.update(state,false);$('.eb-shell').hidden=true;frontiers=openEmpireFrontiers(app,owner,Number($<HTMLSelectElement>('#difficulty').value) as 1|2|3,()=>{frontiers=null;$('.eb-shell').hidden=false;if(!disposed){restore();render();}});return;}
 if(room&&owner!==room.host){message='The host begins the shared practice empire.';render();return;}
 const mode=$<HTMLSelectElement>('#mode').value as Mode,difficulty=Number($<HTMLSelectElement>('#difficulty').value) as 1|2|3;
 if(room&&mode!=='online'){message='Leave your room before starting a local empire.';render();return;}
 if(mode==='online'&&!room){$<HTMLDetailsElement>('#roomPanel').open=true;message='Create or join a private practice room first.';render();$('#roomPanel').scrollIntoView({block:'nearest'});return;}
 epoch++;state=newEmpire(mode,difficulty);active=true;selected=CAPITAL;tab='district';message='Capital founded. Build your frontier.';legacyRecovered=false;
 if(mode!=='online'){save();cloudGame.begin(owner);}
 else if(room){room.revision++;void publishRoom();}
 render();
}
function resume(){if(!saved||saved.phase!=='active')return;epoch++;state=structuredClone(saved);active=true;message='Empire resumed. Continue your orders.';cloudGame.begin(owner);render();}
function decodeOrder(value:string):Action|null{
 const [kind,arg]=value.split(':');
 if(kind==='build'&&arg&&Object.hasOwn(BUILDINGS,arg)&&arg!=='hq')return {type:'build',tile:selected,building:arg as Construct};
 if(kind==='research'&&arg&&Object.hasOwn(RESEARCH,arg))return {type:'research',skill:arg as Research};
 if(kind==='recruit'&&arg&&Object.hasOwn(UNIT_RULES,arg))return {type:'recruit',unit:arg as Unit};
 if(kind==='trade'&&(arg==='food'||arg==='ore'))return {type:'trade',kind:arg};
 if(kind==='upgrade')return {type:'upgrade',tile:selected};
 if(kind==='march')return {type:'march',tile:selected};
 if(kind==='attack')return {type:'attack',tile:selected,tactic};
 return null;
}
async function loadStats(){
 const token=epoch;try{const {data,error}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);if(!alive()||token!==epoch)return;$('#leaders').innerHTML=error?'<p>Ranking temporarily unavailable.</p>':(data||[]).map((x,i)=>'<article><b>#'+(i+1)+'</b><span>'+escapeGameText(x.display_name||x.username||'Rich Strategist')+'</span><strong>'+money(Number(x.score||0))+'</strong></article>').join('')||'<p>No ranked empires yet.</p>';}catch{if(alive()&&token===epoch)$('#leaders').textContent='Ranking temporarily unavailable.';}
}
function setRoomState(s:string){$('#roomState').textContent=s;}
async function detachRoom(){const old=channel;channel=null;room=null;busy=false;roomBusy=false;if(pollTimer!==undefined){clearInterval(pollTimer);pollTimer=undefined;}$('#leaveRoom').hidden=true;if(old)await releaseGameRealtimeChannel(old).catch(()=>{});}
function validRemoteAction(a:unknown):a is Action{
 if(!a||typeof a!=='object')return false;const r=a as Record<string,unknown>;
 if(r.type==='turn')return true;
 if(r.type==='research')return typeof r.skill==='string'&&Object.hasOwn(RESEARCH,r.skill);
 if(r.type==='recruit')return typeof r.unit==='string'&&Object.hasOwn(UNIT_RULES,r.unit);
 if(r.type==='trade')return r.kind==='food'||r.kind==='ore';
 if(!Number.isInteger(r.tile)||Number(r.tile)<0||Number(r.tile)>=SIZE)return false;
 if(r.type==='build')return typeof r.building==='string'&&r.building!=='hq'&&Object.hasOwn(BUILDINGS,r.building);
 return r.type==='upgrade'||r.type==='march'||(r.type==='attack'&&['assault','flank','siege'].includes(String(r.tactic)));
}
function applyRoomFrame(raw:unknown){const f=raw as {revision?:unknown;state?:unknown};if(!room||!Number.isSafeInteger(f?.revision)||Number(f.revision)<=room.revision)return;const next=decodeEmpire(f.state);if(!next||next.mode!=='online')return;const previous=state;room.revision=Number(f.revision);state=next;active=state.phase==='active';busy=false;message='Shared practice updated.';render();scene.play(cityEvents(previous,state));}
async function writeRoom(r:PracticeRoom,data:Record<string,unknown>,seat:'host'|'guest'){
 const uid=owner;if(!uid||room!==r)throw Error('Room changed');
 const seq=++r.moveNumber;if(seq>2147483647)throw Error('Room order limit');
 const write=r.tail.then(async()=>{if(room!==r||owner!==uid)throw Error('Room changed');const {error}=await supabase.from('game_moves').insert({room_id:r.id,game_key:GAME_SLUG,user_id:uid,move_number:seq,move_data:JSON.parse(JSON.stringify(data)) as DatabaseJson,turn:seat,metadata:{contract:'empire-v2-practice'}});if(error)throw error;});
 r.tail=write.catch(()=>{});await write;
}
async function publishRoom(){
 const r=room;if(!r||owner!==r.host)return;
 try{await writeRoom(r,{action:'empire-frame',revision:r.revision,state:structuredClone(state)},'host');if(room===r)setRoomState('Room '+r.code+' • order synchronized');}catch{if(room===r)setRoomState('Room sync failed. Retry the room connection.');}
}
async function requestRoom(a:Action){
 const r=room;if(!r||!owner)return;busy=true;message='Order sent to host…';render();
 try{await writeRoom(r,{action:'empire-order',revision:r.revision,order:a},'guest');}catch{if(room===r){message='Order not delivered.';busy=false;render();}}
 window.setTimeout(()=>{if(alive()&&room===r&&busy){busy=false;message='Awaiting host. Retry or leave the room.';render();}},3500);
}
async function pollRoom(r:PracticeRoom){
 if(!alive()||room!==r||r.polling||!owner)return;r.polling=true;
 try{
  const {data,error}=await supabase.from('game_moves').select('move_data,move_number,user_id').eq('room_id',r.id).neq('user_id',owner).order('created_at',{ascending:false}).limit(24);
  if(error||room!==r)return;
  for(const row of (data??[]).reverse()){
   if(typeof row.user_id!=='string')continue;const key=row.user_id+':'+row.move_number;if(r.seen.has(key))continue;r.seen.add(key);if(r.seen.size>96)r.seen.delete(r.seen.values().next().value!);
   const d=row.move_data as Record<string,unknown>;if(!d||typeof d!=='object')continue;
   if(row.user_id===r.host&&d.action==='empire-frame')applyRoomFrame(d);
   else if(owner===r.host&&active&&d.action==='empire-order'&&d.revision===r.revision&&validRemoteAction(d.order)){
    const {data:member}=await supabase.from('game_room_members').select('user_id,role,status').eq('room_id',r.id).eq('user_id',row.user_id).maybeSingle();
    if(room!==r||!member||member.status!=='active'||member.role==='spectator'||d.revision!==r.revision)continue;
    if(resolve(d.order)){r.revision++;await publishRoom();}
   }
  }
 }catch{if(room===r)setRoomState('Room connection interrupted. Retrying.');}finally{r.polling=false;}
}
async function connectRoom(create:boolean){
 if(!owner){setRoomState('Tap In required.');return;}if(roomBusy||room)return;if(active){setRoomState('Pause your current campaign before opening a shared room.');return;}
 const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(!create&&!/^[A-Z0-9]{4,12}$/.test(code)){setRoomState('Enter a valid room code.');return;}
 roomBusy=true;const token=epoch;showMode();
 try{const result=create?await createGameRoom(GAME_SLUG,{roomType:'private',maxPlayers:2,metadata:{contract:'empire-v2-practice'}}):await joinGameRoom(GAME_SLUG,code,{metadata:{contract:'empire-v2-practice'}});
 if(!alive()||token!==epoch)return;const value=result.room;if(typeof value.id!=='string'||typeof value.room_code!=='string'||typeof value.host_user_id!=='string')throw Error('Invalid room');
 const r:PracticeRoom=room={id:value.id,code:value.room_code,host:value.host_user_id,revision:0,moveNumber:0,seen:new Set(),polling:false,tail:Promise.resolve()};$<HTMLInputElement>('#roomCode').value=r.code;$<HTMLSelectElement>('#mode').value='online';$('#leaveRoom').hidden=false;
 state=newEmpire('online');active=false;message='Shared private practice • '+(owner===r.host?'start the empire as host.':'waiting for host.');render();
 // Use bounded integer move numbers, rather than the legacy Date.now() integer overflow.
 const {data:ownRows,error:ownError}=await supabase.from('game_moves').select('move_data,move_number').eq('room_id',r.id).eq('user_id',owner).order('move_number',{ascending:false}).limit(24);
 if(ownError||room!==r)throw Error('Room history unavailable');
 r.moveNumber=Math.max(0,...(ownRows??[]).map(x=>Number(x.move_number)||0));
 if(owner===r.host){for(const row of ownRows??[]){const d=row.move_data as Record<string,unknown>;if(d?.action==='empire-frame'){applyRoomFrame(d);break;}}}
 channel=trackGameRealtimeChannel(supabase.channel('empire:'+r.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'game_moves',filter:'room_id=eq.'+r.id},()=>void pollRoom(r)).subscribe(s=>{if(room===r&&s==='SUBSCRIBED')setRoomState('Room '+r.code+' • connected');}));
 await pollRoom(r);if(room!==r)return;
 pollTimer=window.setInterval(()=>void pollRoom(r),850);setRoomState('Room '+r.code+' • private practice ready');
 }catch{setRoomState('Unable to connect to room. Check connection and code.');await detachRoom();}
 finally{if(alive()&&token===epoch){roomBusy=false;render();}}
}
async function exitRoom(){if(!room||roomBusy)return;roomBusy=true;try{await leaveGameRoom(GAME_SLUG);await detachRoom();restore();setRoomState('Left the practice room. Your campaign is unchanged.');}catch{setRoomState('Leave not confirmed. Retry.');}finally{roomBusy=false;render();}}
app.addEventListener('click',e=>{
 const target=(e.target as Element|null)?.closest<HTMLButtonElement>('button');if(!target||target.disabled)return;
 if(target.dataset.tile){selected=Number(target.dataset.tile);tab='district';render();return;}
 if(target.dataset.tab){tab=target.dataset.tab as typeof tab;renderCommands();return;}
 if(target.dataset.tactic){tactic=target.dataset.tactic as Tactic;renderCommands();return;}
 if(target.dataset.order){const a=decodeOrder(target.dataset.order);if(a)command(a);return;}
 switch(target.id){
 case 'zoom':{const z=target.getAttribute('aria-pressed')!=='true';target.setAttribute('aria-pressed',String(z));target.textContent=z?'FIT':'ZOOM';$('#mapScroll').classList.toggle('zoomed',z);if(z)$('#board [data-tile="'+selected+'"]').scrollIntoView({block:'nearest',inline:'center'});break;}
 case 'start':if(saved?.phase==='active'&&!['online','frontiers'].includes($<HTMLSelectElement>('#mode').value)){$('#newConfirm').hidden=false;message='Confirm replacing the active device slot. Original legacy data remains untouched.';$('#recoverNotice').textContent=message;}else begin();break;
 case 'newConfirm':$('#newConfirm').hidden=true;begin();break;
 case 'resume':if(room){message='Leave your shared room before resuming this campaign.';render();}else resume();break;
 case 'pause':if(state.mode==='online'&&room){void exitRoom();break;}active=false;save();message='Paused. Resume from this exact turn.';render();break;
 case 'endTurn':command({type:'turn'});break;
 case 'createRoom':void connectRoom(true);break;case 'joinRoom':void connectRoom(false);break;case 'leaveRoom':void exitRoom();break;
 }
});
window.addEventListener('keydown',e=>{if(e.repeat||!active||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLButtonElement)return;
 if(e.key==='Enter'){e.preventDefault();command({type:'turn'});}if(e.key==='u')command({type:'upgrade',tile:selected});if(e.key==='a')command({type:'attack',tile:selected,tactic});});
$('#mode').addEventListener('change',()=>showMode());
buildBoard();const scene=createLivingCity($<HTMLCanvasElement>('#ebLivingCity'),$('#board'));render();
const stop=subscribeAuth(s=>{if(!s.ready||disposed)return;const id=s.user?.id??null;if(!ready||owner!==id){frontiers?.close();epoch++;owner=id;ready=true;void detachRoom();restore();$('#net').textContent=owner?'RICH ID':'OFFLINE READY';setRoomState(owner?'Create or join a private practice room.':'Tap In required for online empires.');render();void loadStats();}});
void initializeAuth().then(s=>{if(!ready&&!disposed){ready=true;owner=s.ready?s.user?.id??null:null;restore();$('#net').textContent=owner?'RICH ID':'OFFLINE READY';render();void loadStats();}}).catch(()=>{if(!ready&&!disposed){ready=true;restore();render();}});
window.addEventListener('pagehide',()=>{disposed=true;epoch++;stop();active=false;frontiers?.close();scene.destroy();void detachRoom();},{once:true});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
