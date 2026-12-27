import {supabase} from '../../core/supabase/client';
import {ROSTER,STARTERS,STAGES,species,stageFor,creatureLevel,masteryFor,masteryArts,evolutionPath,type Progress,type Unit,type VisualBeat} from './hero-evolution-engine';
import {artFor,techniqueFor,TECHNIQUE_SLOTS} from './hero-evolution-arts';
import {evolutionArt,evolutionWorld,formName,palette} from './hero-evolution-art';
import {choreographyFor,choreographedFx} from './hero-evolution-fx';
import './hero-evolution-online.css';

type Move='strike'|'guard'|'signature'|`move:${1|2|3|4}`|`art:${1|2|3}`|`master:${1|2|3}`|`swap:${0|1|2}`;
type Duel={
 ok:true;format?:'trained';ranked?:boolean;rating?:number;ratingChange?:number;tag?:string;code:string;seat:0|1;status:'waiting'|'playing'|'complete';rev:number;
 teams:[Unit[],Unit[]|null];active:[number,number];focus:[number,number];turn:0|1;joined:boolean;
 deadline:number|null;now:number;winner:-1|0|1|null;
 last:{actor:0|1;source?:string;target?:string;skipped?:boolean;move:string;label:string;at:number;events:{kind:string;target:0|1;damage:number}[]}|null
};
type Trade={ok:true;code:string;seat:0|1;status:'waiting'|'confirm'|'complete'|'cancelled';rev:number;
 joined:boolean;offered:string;requested:string;offeredXp:number;requestedXp:number|null;confirmed:[boolean,boolean];reason?:string};
type Mode='duel'|'trained'|'trade'|'ranked';
type Op='health'|'create'|'join'|'resume'|'state'|'move'|'leave'|'confirm'|'cancel'|'ladder';
type RpcArg={p_op:Op|`trained-${Op}`;p_code?:string|null;p_team?:string[];p_move?:Move;p_revision?:number;p_offer?:string;p_request?:string};
type RpcResult={data:unknown;error:unknown};
const RPC=supabase as unknown as {rpc(name:string,args:RpcArg):{abortSignal(signal:AbortSignal):PromiseLike<RpcResult>}};
const cleanCode=(v:string)=>v.trim().toUpperCase().replace(/[\s-]/g,'');
const validCode=(v:unknown):v is string=>typeof v==='string'&&/^[A-F0-9]{16}$/.test(v);
const int=(v:unknown,min=0,max=1e9):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const pair=(v:unknown,fn:(x:unknown)=>boolean)=>Array.isArray(v)&&v.length===2&&v.every(fn);
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const seat=(v:unknown):v is 0|1=>v===0||v===1;
function unit(v:unknown,trained=false):v is Unit{
 if(!v||typeof v!=='object')return false;
 const u=v as Partial<Unit>;
 return typeof u.id==='string'&&!!species(u.id)&&(trained?int(u.stage,0,4)&&int(u.level,1,100)&&u.stage===stageFor(u.level-1)&&(u.path===undefined||u.path==='guardian'&&u.stage>=2)&& (u.stage===4?Array.isArray(u.masterUsed)&&u.masterUsed.length<=3&&new Set(u.masterUsed).size===u.masterUsed.length&&u.masterUsed.every(t=>int(t,1,3)&&u.level!>=[91,95,100][t-1]!):u.masterUsed===undefined):u.stage===3&&u.level===undefined&&u.path===undefined&&u.masterUsed===undefined)&&int(u.hp,0,400)&&int(u.maxHp,1,400)&&u.hp<=u.maxHp&&int(u.attack,0,100)&&int(u.defense,0,100)&&int(u.speed,0,100)&&int(u.shield,0,100)&&typeof u.guard==='boolean'&&typeof u.stagger==='boolean'&&typeof u.megaUsed==='boolean'&&int(u.burn,0,4)&&int(u.mark,0,4)&&int(u.evade,0,1)&&int(u.echo,0,4);
}
const team=(v:unknown,trained:boolean)=>Array.isArray(v)&&(trained?v.length>=1&&v.length<=3:v.length===3)&&new Set(v.map(u=>u?.id)).size===v.length&&v.every(u=>unit(u,trained));
function duel(v:unknown):v is Duel{
 if(!v||typeof v!=='object')return false;const s=v as Partial<Duel>;
 if(s.ok!==true||!validCode(s.code)||!seat(s.seat)||!int(s.rev)||!seat(s.turn)||!['waiting','playing','complete'].includes(s.status??'')||
 typeof s.joined!=='boolean'||!Array.isArray(s.teams)||s.teams.length!==2||(s.format!==undefined&&s.format!=='trained')||!team(s.teams[0],s.format==='trained')||!(s.teams[1]===null||team(s.teams[1],s.format==='trained'))||
 !pair(s.active,x=>int(x,0,2))||!pair(s.focus,x=>int(x,0,6))||!int(s.now,0,1e15)||!(s.deadline===null||int(s.deadline,0,1e15))||
 !(s.winner===null||s.winner===-1||seat(s.winner)))return false;
 if(s.ranked===true&&(!int(s.rating,100,3000)||!int(s.ratingChange,-24,24)))return false;
 if(s.status==='playing'&&(!s.joined||!s.teams[1]||s.deadline===null))return false;
 if(s.active!.some((i,n)=>s.teams![n]!==null&&i>=s.teams![n]!.length))return false;
 if(s.last!==null){const l=s.last;if(!l||!seat(l.actor)||typeof l.label!=='string'||l.label.length>200||typeof l.move!=='string'||l.move.length>20||!int(l.at,0,1e15)||!Array.isArray(l.events)||l.events.length>5||!l.events.every(e=>seat(e.target)&&['hit','burn','echo'].includes(e.kind)&&int(e.damage,0,400)))return false;}
 return true;
}
function trade(v:unknown):v is Trade{
 if(!v||typeof v!=='object')return false;const s=v as Partial<Trade>;
 return s.ok===true&&validCode(s.code)&&seat(s.seat)&&int(s.rev)&&['waiting','confirm','complete','cancelled'].includes(s.status??'')&&typeof s.joined==='boolean'&&typeof s.offered==='string'&&!!species(s.offered)&&typeof s.requested==='string'&&!!species(s.requested)&&int(s.offeredXp,0,100000)&&(s.requestedXp===null||int(s.requestedXp,0,100000))&&pair(s.confirmed,x=>typeof x==='boolean');
}
type LadderEntry={tag:string;rating:number;wins:number;losses:number;draws:number};
const isLadderEntry=(x:unknown):x is LadderEntry=>{const r=x as LadderEntry;return !!r&&typeof r.tag==='string'&&/^Trainer-[A-F0-9]{12}$/.test(r.tag)&&int(r.rating,100,3000)&&int(r.wins)&&int(r.losses)&&int(r.draws);};
const labels:Record<string,string>={
 'sign-in':'Tap In with Rich ID to use online trainer features.',
 'unavailable':'Invite unavailable, full, or expired.',
 'active-room':'Finish or leave your existing session before joining another.',
 'rate-limit':'Too many recent invites. Try again in a few minutes.',
 'invalid-team':'Choose three distinct trainers for the practice roster.',
 'invalid-trained-team':'Sync your adventure and select one to three different owned creatures.',
 'wrong-format':'That invite uses a different battle format. Choose trained or practice mode to match your friend.',
 'active-other-mode':'You have an open battle in the other format. Return to that mode to finish or forfeit first.',
 'save-first':'Save your campaign to Rich ID cloud before entering this session.',
 'curve-mismatch':'Both trainers must update and sync their level progression before entering this session.',
 'ineligible':'Trade requires an owned spare creature; active party, bonded Guardian, starter, and duplicate creatures are excluded.',
 'save-changed':'A campaign save changed after confirmation. Review and confirm the trade again.'
};
const options=ROSTER.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} · ${s.element}</option>`).join('');
type Hooks={getProgress:()=>Progress;onEnter:(kind:Mode)=>void;onExit:()=>void;beforeTrade?:()=>Promise<boolean>;onTradeComplete?:()=>Promise<boolean>|boolean};
export function mountEvolutionOnline(host:HTMLElement,hooks:Hooks){
 let queued=false,ladder:LadderEntry[]=[],rankRating=1000,rankTag='';
 let mode:Mode|null=null,uid:string|null=null,snapshot:Duel|Trade|null=null,active=false,busy=false,connected=false,generation=0;
 let poll=0,clock=0,timer=0,fxTimer=0,abort:AbortController|null=null,anchor=0,serverTime=0,completedTrade='';
 let teamSelection:string[]=[...STARTERS],offered='',requested='',joinCode='',message='';
 host.innerHTML=`<div class="evo-online-entry"><button type="button" id="evoTrainedDuel">TRAINED CREATURE DUEL</button><button type="button" id="evoTrainerDuel">MEGA PRACTICE DUEL</button><button type="button" id="evoRankedDuel">RANKED ARENA</button><button type="button" id="evoTrainerTrade">CREATURE EXCHANGE</button><p>Challenge friends with your earned forms or enter equal-level practice. Ranked Arena has its own rating. No cash or Rich XP.</p></div><section class="eo-panel" hidden><header><div><small>EVOLUTION CHRONICLES / ONLINE</small><h3 id="eoTitle"></h3></div><button id="eoBack" type="button">BACK</button></header><p id="eoStatus" role="status"></p><div id="eoBody"></div><div id="eoActions"></div></section>`;
 const $=<T extends HTMLElement=HTMLElement>(q:string)=>host.querySelector<T>(q)!;
 const panel=$<HTMLElement>('.eo-panel');const status=$('#eoStatus');const body=$('#eoBody'),actions=$('#eoActions');
 const setStatus=(m:string)=>{message=m;status.textContent=m;};
 const remember=(code:string|null)=>{if(!uid||!mode)return;try{const k='rb-evo-online:'+mode+':'+uid;if(code)localStorage.setItem(k,code);else localStorage.removeItem(k);}catch{}};
 const stored=()=>{if(!uid||!mode)return '';try{return localStorage.getItem('rb-evo-online:'+mode+':'+uid)??'';}catch{return ''}};
 function stopPoll(){clearTimeout(poll);poll=0;}
 function stopClock(){clearInterval(clock);clock=0;}
 function setBusy(v:boolean){busy=v;host.querySelectorAll<HTMLButtonElement>('[data-eo-rpc]').forEach(b=>{b.disabled=v||!connected||b.dataset.disabled==='true';});}
 function tick(){
  const el=$('#eoCountdown');
  if(el&&mode!=='trade'&&snapshot&&duel(snapshot)&&snapshot.deadline!==null){
   const ms=snapshot.deadline-(serverTime+Math.max(0,performance.now()-anchor));el.textContent=Math.max(0,Math.ceil(ms/1000))+'s';
  }
 }
 function schedule(){stopPoll();if(active&&mode==='ranked'&&queued&&!snapshot){poll=Number(setTimeout(()=>void call('state'),1800));return;}if(active&&snapshot&&['waiting','playing','confirm'].includes(snapshot.status))poll=Number(setTimeout(()=>void call('state',snapshot!.code),snapshot.status==='playing'?850:1250));}
 function captureSelections(){
  joinCode=($<HTMLInputElement>('#eoCode')?.value??joinCode);
  if(mode!=='trade')teamSelection=teamSelection.map((s,i)=>$<HTMLSelectElement>('#eoTeam'+i)?.value??s);
  else{offered=$<HTMLSelectElement>('#eoOffer')?.value??offered;requested=$<HTMLSelectElement>('#eoRequest')?.value??requested;}
 }
 function setView(s:Duel|Trade){
  if(snapshot&&s.code===snapshot.code&&s.rev<snapshot.rev)return;
  if(duel(s)){anchor=performance.now();serverTime=s.now;}
  const change=!snapshot||snapshot.code!==s.code||snapshot.rev!==s.rev||snapshot.status!==s.status;
  snapshot=s;queued=false;connected=true;
  remember(['complete','cancelled'].includes(s.status)?null:s.code);
  if(change)render();
  else setBusy(busy);
  if(s.status==='complete'&&trade(s)&&completedTrade!==s.code){
   completedTrade=s.code;setStatus('Trade committed once. Restoring updated account save…');
   void Promise.resolve(hooks.onTradeComplete?.()).then(ok=>{if(active&&snapshot===s)setStatus(ok===false?'Trade complete on server. Restore the latest cloud save before further campaign play.':'Trade complete. Both account saves were updated.');}).catch(()=>{if(active&&snapshot===s)setStatus('Trade complete on server. Restore the latest cloud save before further campaign play.');});
  }
 }
 async function call(op:Op,code:string|null=null,extra:Partial<RpcArg>={}){
  if(!active||!uid||!mode||busy)return null;
  stopPoll();setBusy(true);const gen=generation;const controller=abort=new AbortController();timer=Number(setTimeout(()=>controller.abort(),7000));
  try{
   if((mode==='trained'||mode==='trade')&&['create','join','confirm'].includes(op)&&hooks.beforeTrade){const ok=await hooks.beforeTrade();if(gen!==generation)return null;if(!ok){setStatus('Restore or sync your cloud campaign save before this session.');return null;}}
   const {data,error}=await RPC.rpc(mode==='ranked'?'rb_evolution_ranked_v1':mode==='trade'?'rb_evolution_trade_v1':'rb_evolution_duel_v1',{p_op:mode==='trained'?('trained-'+op) as RpcArg['p_op']:op,p_code:code,...extra}).abortSignal(controller.signal);
   if(gen!==generation)return null;
   if(error)throw Error('online unavailable');
   const response=data&&typeof data==='object'?data as {ok?:boolean;ready?:boolean;reason?:string;queued?:boolean;ladder?:unknown;rating?:number;tag?:string}:{};
   if(mode==='ranked'&&response.ok){if(int(response.rating,100,3000))rankRating=response.rating;if(typeof response.tag==='string')rankTag=response.tag;if(Array.isArray(response.ladder)&&response.ladder.every(isLadderEntry)){ladder=response.ladder;connected=true;render();return response;}if(typeof response.queued==='boolean'){queued=response.queued;connected=true;render();setStatus(queued?'Finding a real opponent near your rating…':'Matchmaking cancelled.');return response;}}
   if(response.ok===true&&response.ready===true){connected=true;return response;}
   if(duel(data)||trade(data)){
    if(duel(data)&&((mode==='trained')!==(data.format==='trained')||(mode==='ranked')!==(data.ranked===true))){setStatus(labels['wrong-format']!);return null;}
    const oldRev=snapshot?.rev;setView(data);
    if(response.reason)setStatus(labels[response.reason]??'Unable to apply that request.');
    else if(op==='move'&&oldRev===data.rev)setStatus('That action was not accepted. Check your turn and focus.');
    else if(op==='confirm'&&oldRev===data.rev&&data.status==='confirm')setStatus('Waiting on the other trainer. Refresh your confirmation after the server updates.');
    return data;
   }
   if(op==='state'&&response.reason==='unavailable'){snapshot=null;queued=false;remember(null);render();}
   if(op!=='resume')setStatus(labels[response.reason??'']??'Online service unavailable.');
   return null;
  }catch{
   if(gen===generation){connected=false;setStatus(snapshot?'Connection interrupted. Recovering the saved server session…':'Online services are not available yet. Campaign and local play still work.');setBusy(true);}
   return null;
  }finally{if(gen===generation){clearTimeout(timer);abort=null;setBusy(false);schedule();}}
 }
 function renderLobby(){
  delete panel.dataset.duelState;
  const p=hooks.getProgress();
  if(mode==='trained'){
   const owned=ROSTER.filter(x=>Object.hasOwn(p.xp,x.id));
   const choices=owned.map(s=>'<option value="'+esc(s.id)+'">'+esc(formName(s.id,stageFor(p.xp[s.id]!),evolutionPath(p,s.id)))+' · Lv '+creatureLevel(p.xp[s.id]!)+' · '+STAGES[stageFor(p.xp[s.id]!)]+'</option>').join('');
   if(!owned.some(x=>x.id===teamSelection[0]))teamSelection=[p.party[0]??owned[0]?.id??'',p.party[1]??'',p.party[2]??''];
   body.innerHTML='<h4>Enter with your trained creatures</h4><p>Choose 1–3 cloud-saved creatures. Your earned levels, Guardian bonds and available Mastery abilities are locked into the match at entry. Private, unranked; no campaign XP or cash awards.</p><div class="eo-select-team">'+teamSelection.map((_,i)=>'<label>'+ (i===0?'Lead creature':'Reserve '+i)+'<select id="eoTeam'+i+'">'+(i?'<option value="">No reserve</option>':'')+choices+'</select></label>').join('')+'</div>';
   teamSelection.forEach((v,i)=>{const select=$<HTMLSelectElement>('#eoTeam'+i);select.value=owned.some(x=>x.id===v)?v:'';});
  }else if(mode==='duel'||mode==='ranked'){
   body.innerHTML=`<h4>${mode==='ranked'?'Assemble your ranked team':'Assemble your practice team'}</h4><p>All 60 species are available at the same Mega stage. Alternate 30-second turns using nine attacks, guard and reserve switches. No campaign rewards are awarded.</p><div class="eo-select-team">${teamSelection.map((s,i)=>`<label>Trainer ${i+1}<select id="eoTeam${i}">${options}</select></label>`).join('')}</div>`;
   teamSelection.forEach((s,i)=>$<HTMLSelectElement>('#eoTeam'+i).value=s);
  }else{
   const owned=ROSTER.filter(s=>Object.hasOwn(p.xp,s.id)&&!p.party.includes(s.id)&&!p.paths?.[s.id]&&!STARTERS.includes(s.id as typeof STARTERS[number]));
   const incoming=ROSTER.filter(s=>!Object.hasOwn(p.xp,s.id)&&!STARTERS.includes(s.id as typeof STARTERS[number]));
   if(!owned.some(s=>s.id===offered))offered=owned[0]?.id??'';if(!incoming.some(s=>s.id===requested))requested=incoming[0]?.id??'';
   body.innerHTML=`<h4>Exchange a spare recruit</h4><p>Only cloud-saved spare creatures qualify. Bonded Guardian partners cannot be traded. Both trainers review both monsters and explicitly confirm. A traded-away creature can only return through trade, not a stale save.</p><div class="eo-select-team"><label>Your offer<select id="eoOffer">${owned.map(s=>`<option value="${esc(s.id)}">${esc(s.name)} · ${p.xp[s.id]} evolution XP</option>`).join('')}</select></label><label>Wanted creature<select id="eoRequest">${incoming.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label></div>`;
   $<HTMLSelectElement>('#eoOffer').value=offered;$<HTMLSelectElement>('#eoRequest').value=requested;
  }
  if(mode==='ranked'){
   if(queued)body.querySelectorAll('select').forEach(x=>x.disabled=true);
   body.insertAdjacentHTML('afterbegin','<section class="eo-ranked-score"><small>COMPETITIVE RATING</small><b>'+rankRating+' RP</b><span>'+esc(rankTag||'New contender')+'</span></section>');
   body.insertAdjacentHTML('beforeend','<section class="eo-ladder"><h4>ARENA LEADERBOARD</h4>'+(ladder.length?ladder.map((r,i)=>'<div><b>#'+(i+1)+' '+esc(r.tag)+'</b><span>'+r.rating+' RP · '+r.wins+'W '+r.losses+'L '+r.draws+'D</span></div>').join(''):'<p>No completed rated matches yet.</p>')+'</section>');
   actions.innerHTML=queued?'<button id="eoQueueCancel" data-eo-rpc>CANCEL SEARCH</button>':'<button id="eoCreate" data-eo-rpc>FIND RANKED MATCH</button><button id="eoLadder" data-eo-rpc>REFRESH RANKINGS</button><button id="eoRetry">RECONNECT</button>';
   return;
  }
  actions.innerHTML=`<button id="eoCreate" data-eo-rpc data-disabled="${mode==='trade'&&(!offered||!requested)}">CREATE ${mode!=='trade'?'DUEL':'TRADE'}</button><label>Friend invite code<input id="eoCode" maxlength="19" autocomplete="off" placeholder="16-character code" value="${esc(joinCode)}"></label><button id="eoJoin" data-eo-rpc>JOIN ${mode!=='trade'?'DUEL':'TRADE'}</button><button id="eoRetry">RECONNECT</button>`;
 }
 function card(u:Unit,i:'ally'|'rival'){
  const s=species(u.id)!;
  return `<div class="evo-combatant ${i}" data-eo-side="${i}"><div class="evo-name"><b>${esc(formName(u.id,u.stage,u.path))}</b><small>${u.level?'LV '+u.level+' · ':''}${STAGES[u.stage]!.toUpperCase()} · ${s.element.toUpperCase()}${u.path?' · GUARDIAN':''}</small></div><div class="evo-health"><i style="width:${100*u.hp/u.maxHp}%;background:linear-gradient(90deg,${palette[s.element][1]},${palette[s.element][0]})"></i></div><small class="evo-values">${u.hp}/${u.maxHp} HP ${u.shield?'· SHIELD '+u.shield:''} ${u.burn?'· BURN '+u.burn:''} ${u.stagger?'· STAGGER':''} ${u.mark?'· MARK '+u.mark:''} ${u.echo?'· ECHO '+u.echo:''}</small><div class="evo-art">${evolutionArt(s,u.stage,'eo-'+i,u.path)}</div></div>`;
 }
 function renderDuel(s:Duel){
  panel.dataset.duelState=s.status;const previousScroll=body.querySelector('.eo-move-scroll')?.scrollTop??0;
  const own=s.teams[s.seat]!,enemy=s.teams[1-s.seat],u=own[s.active[s.seat]]!,f=enemy?.[s.active[1-s.seat]!]??null,spec=species(u.id)!;
  const can=s.status==='playing'&&s.turn===s.seat;
  function move(cmd:Move,name:string,cost:number,locked=false){const reason=s.status==='complete'?'MATCH ENDED':!can?'RIVAL TURN':locked?(cmd.startsWith('swap:')?'UNAVAILABLE':'SPENT'):s.focus[s.seat]<cost?'NEED '+cost+' FOCUS':'';return `<button data-eo-rpc data-eo-move="${cmd}" data-disabled="${!!reason}"><b>${esc(name)}</b><small>${reason|| (cost?cost+' focus':cmd==='guard'?'+2 focus':cmd==='strike'?'+1 focus':'switch')}</small></button>`;}
  body.innerHTML=`<div class="eo-battle-header"><b>${s.status==='waiting'?'AWAITING RIVAL':s.status==='complete'?(s.winner===-1?'DRAW':s.winner===s.seat?'VICTORY':'DEFEAT'):can?'YOUR TURN':'RIVAL TURN'}</b><span id="eoCountdown">${s.status==='playing'?'30s':''}</span></div><div class="evo-arena eo-arena"><div class="eo-world">${evolutionWorld(0)}</div><div class="evo-duel">${card(u,'ally')}<div class="evo-vs">VS</div>${f?card(f,'rival'):'<div class="eo-empty-rival">Awaiting trainer…</div>'}</div><div class="eo-fx" aria-hidden="true"></div><div class="evo-focus"><small>FOCUS</small>${Array.from({length:6},(_,i)=>`<i class="${i<s.focus[s.seat]?'lit':''}"></i>`).join('')}<b>${s.focus[s.seat]}/6</b><small>RIVAL ${s.focus[1-s.seat]}/6</small></div></div><p class="eo-event" aria-live="polite">${s.last?esc((s.last.actor===s.seat?'You · ':'Rival · ')+s.last.label):s.ranked?'Ranked match · normalized Mega roster':s.format==='trained'?'Trained duel · earned roster':'Practice mode • fixed Mega roster'}</p>${s.status!=='waiting'?`<div class="eo-move-scroll" tabindex="0" aria-label="Duel commands and party"><div class="evo-reserve eo-reserve">${own.map((x,i)=>move(('swap:'+i) as Move,formName(x.id,x.stage,x.path)+' · '+x.hp+' HP',0,i===s.active[s.seat]||x.hp===0)).join('')}</div><div class="eo-moves">${move('strike','Strike',0)}${move('guard','Guard',0)}${move('signature',spec.signature,3)}${TECHNIQUE_SLOTS.map(slot=>{const m=techniqueFor(spec,slot,u.path);return m.stage<=u.stage?move(('move:'+slot) as Move,m.shortName,m.cost):'';}).join('')}${([1,2,3] as const).map(t=>{const a=artFor(spec,t,u.path);return t<=u.stage?move(('art:'+t) as Move,a.name.split(' · ').at(-1)!,a.cost,t===3&&u.megaUsed):'';}).join('')}${s.format==='trained'?masteryArts(u.id,u.path).map(m=>{const cmd=('master:'+m.tier) as Move;return masteryFor(u,cmd)?move(cmd,m.name,3+m.tier,(u.masterUsed??[]).includes(m.tier)):'';}).join(''):''}</div></div>`:''}`;
  const scroll=body.querySelector('.eo-move-scroll');if(scroll)scroll.scrollTop=previousScroll;
  actions.innerHTML=mode==='ranked'?`<div class="eo-ranked-score"><b>${s.rating??rankRating} RP</b><span>${s.status==='complete'?'Rating change '+((s.ratingChange??0)>=0?'+':'')+(s.ratingChange??0):'Ranked match'}</span></div>${s.status==='complete'?'<button id="eoNew">RETURN TO RANKED ARENA</button>':'<button id="eoLeave" data-eo-rpc>LEAVE / FORFEIT</button>'}`:`<label>Invite code<input id="eoShareCode" readonly value="${s.code}"></label><button id="eoCopy" type="button">COPY INVITE</button>${s.status==='complete'?'<button id="eoNew">NEW DUEL</button>':'<button id="eoLeave" data-eo-rpc>LEAVE / FORFEIT</button>'}`;
  if(s.last&&s.last.move!=='leave'&&s.last.move!=='timeout'&&s.now-s.last.at<2000){
   const layer=body.querySelector('.eo-fx')!, last=s.last;
   const actor=last.actor===s.seat?'ally':'rival';
   const source=s.teams[last.actor]?.find(x=>x.id===last.source),opponent=s.teams[1-last.actor]?.find(x=>x.id===last.target);
   if(source&&opponent){
    const snapshot={ally:actor==='ally'?source:opponent,rival:actor==='rival'?source:opponent,focus:s.focus[s.seat]};
    const beat:VisualBeat={actor,command:last.move as Move,before:snapshot,after:snapshot,skipped:last.skipped===true,messages:[last.label]};
    const recipe=choreographyFor(beat),wrap=document.createElement('div');wrap.className='evo-beat eo-beat';wrap.dataset.effect=recipe.mega?'mega':recipe.motion;wrap.style.setProperty('--duration',recipe.duration+'ms');wrap.style.setProperty('--start','0ms');wrap.style.setProperty('--impact',recipe.impact+'ms');
    wrap.innerHTML=choreographedFx(recipe,actor);layer.append(wrap);
    for(const ev of last.events){const tag=document.createElement('b');tag.className='evo-damage';tag.dataset.target=ev.target===s.seat?'ally':'rival';tag.textContent='−'+ev.damage;wrap.append(tag);}
    const label=document.createElement('b');label.className='evo-beat-label';label.textContent=last.label;wrap.append(label);
    clearTimeout(fxTimer);fxTimer=Number(setTimeout(()=>layer.replaceChildren(),recipe.duration+80));
   }
  }
  tick();
 }
 function renderTrade(s:Trade){
  delete panel.dataset.duelState;
  const outgoing=species(s.seat===0?s.offered:s.requested)!,incoming=species(s.seat===0?s.requested:s.offered)!;
  const outgoingXp=s.seat===0?s.offeredXp:s.requestedXp,incomingXp=s.seat===0?s.requestedXp:s.offeredXp;
  const view=(creature:typeof outgoing,xp:number|null,id:string)=>xp===null?'<div class="eo-trade-pending">Stage revealed when partner joins</div>':evolutionArt(creature,stageFor(xp),id);
  const stage=(xp:number|null)=>xp===null?'Awaiting cloud save':STAGES[stageFor(xp)]+' · '+xp+' evolution XP';
  body.innerHTML=`<h4>${s.status==='waiting'?'Waiting for your friend':s.status==='complete'?'Exchange committed':s.status==='cancelled'?'Exchange cancelled':'Review this exchange'}</h4><div class="eo-trade-cards"><div>${view(outgoing,outgoingXp,'eo-out')}<small>YOU SEND</small><b>${esc(outgoingXp===null?outgoing.name:formName(outgoing.id,stageFor(outgoingXp)))}</b><small>${stage(outgoingXp)}</small></div><strong>⇄</strong><div>${view(incoming,incomingXp,'eo-in')}<small>YOU RECEIVE</small><b>${esc(incomingXp===null?incoming.name:formName(incoming.id,stageFor(incomingXp)))}</b><small>${stage(incomingXp)}</small></div></div><p>${s.confirmed[s.seat]?'You confirmed ✓':'You have not confirmed'} · ${s.confirmed[1-s.seat]?'Friend confirmed ✓':'Friend has not confirmed'}</p><p>No payments, cash-outs or ranked rewards. Campaign ownership is account-saved, not independently verified earn-history.</p>`;
  actions.innerHTML=`<label>Invite code<input id="eoShareCode" readonly value="${s.code}"></label><button id="eoCopy">COPY INVITE</button>${s.status==='confirm'?'<button id="eoConfirm" data-eo-rpc data-disabled="'+s.confirmed[s.seat]+'">CONFIRM EXACT EXCHANGE</button>':''}${['waiting','confirm'].includes(s.status)?'<button id="eoCancel" data-eo-rpc>CANCEL TRADE</button>':'<button id="eoNew">NEW EXCHANGE</button>'}`;
 }
 function render(){
  if(!active||!mode)return;
  if(snapshot&&duel(snapshot))renderDuel(snapshot);else if(snapshot&&trade(snapshot))renderTrade(snapshot);else {captureSelections();renderLobby();}
  if(snapshot){
   if(snapshot.status==='waiting')setStatus('Invite created. Share your code with a friend.');
   else if(snapshot.status==='playing')setStatus('Server connected • '+(duel(snapshot)&&snapshot.turn===snapshot.seat?'Your turn.':'Opponent’s turn.'));
   else if(snapshot.status==='confirm')setStatus('Review both creatures before confirming.');
   else if(snapshot.status==='cancelled')setStatus('Exchange cancelled. No creatures were transferred.');
   else if(duel(snapshot)&&mode==='ranked')setStatus('Ranked result saved once. Your new rating: '+(snapshot.rating??rankRating)+' RP.');
   else if(duel(snapshot))setStatus((snapshot.format==='trained'?'Trained duel':'Practice match')+' finished. No campaign rewards or rankings awarded.');
  }
  setBusy(busy);
 }
 function close(){
  generation++;active=false;queued=false;mode=null;uid=null;snapshot=null;busy=false;connected=false;stopPoll();stopClock();clearTimeout(timer);clearTimeout(fxTimer);abort?.abort();abort=null;panel.hidden=true;
  host.classList.remove('eo-open');hooks.onExit();
 }
 async function open(kind:Mode,code=''){
  if(active)close();
  active=true;queued=false;rankRating=1000;rankTag='';ladder=[];mode=kind;teamSelection=kind==='trained'?[hooks.getProgress().party[0]??'',hooks.getProgress().party[1]??'',hooks.getProgress().party[2]??'']:[...STARTERS];const gen=++generation;snapshot=null;connected=false;busy=false;joinCode=validCode(cleanCode(code))?cleanCode(code):'';
  body.replaceChildren();actions.replaceChildren();panel.hidden=false;host.classList.add('eo-open');$('#eoTitle').textContent=kind==='trained'?'TRAINED CREATURE BATTLE':kind==='duel'?'MEGA PRACTICE BATTLE':kind==='ranked'?'RANKED ARENA':'CREATURE EXCHANGE';hooks.onEnter(kind);render();setStatus('Verifying Rich ID…');setBusy(true);
  const verified=await supabase.auth.getUser().catch(()=>({data:{user:null},error:true}));if(gen!==generation)return;
  uid=!verified.error&&verified.data.user&&!verified.data.user.is_anonymous?verified.data.user.id:null;setBusy(false);
  if(!uid){setStatus(labels['sign-in']!);return;}
  clock=Number(setInterval(tick,200));
  if((kind==='trained'||kind==='trade')&&hooks.beforeTrade){
   setBusy(true);let ok=false;try{ok=await hooks.beforeTrade()}catch{}if(gen!==generation)return;setBusy(false);
   if(!ok){setStatus('Restore or sync your cloud campaign save before entering this session.');return;}
  }
  const health=await call('health');if(gen!==generation||!health)return;
  connected=true;
  const remembered=stored();if(validCode(remembered)){await call('state',remembered);if(gen!==generation||snapshot)return;}
  const recovered=await call('resume');if(gen!==generation||recovered)return;
  if(kind==='ranked'){await call('ladder');if(gen!==generation)return;render();setStatus('Choose three normalized Mega partners and search for a real opponent.');return;}
  render();setStatus('Create a private session or join with a friend’s invite code.');
 }
 host.addEventListener('click',event=>{
  const b=(event.target as HTMLElement).closest<HTMLButtonElement>('button');if(!b||b.disabled)return;
  const id=b.id;
  if(id==='evoRankedDuel'){void open('ranked');return;}if(id==='evoTrainedDuel'){void open('trained');return;}if(id==='evoTrainerDuel'){void open('duel');return;}if(id==='evoTrainerTrade'){void open('trade');return;}
  if(!active||!mode)return;
  if(id==='eoBack'){if(queued){void call('cancel').then(()=>{if(!snapshot&&!queued)close();});return;}close();return;}
  if(id==='eoQueueCancel'){void call('cancel');return;}if(id==='eoLadder'){void call('ladder');return;}
  if(id==='eoRetry'){captureSelections();if(snapshot)void call('state',snapshot.code);else void open(mode,joinCode);return;}
  if(id==='eoCreate'){captureSelections();const selected=teamSelection.filter(Boolean);if(mode!=='trade'&&(new Set(selected).size!==selected.length||selected.length<(mode==='trained'?1:3))){setStatus(labels[mode==='trained'?'invalid-trained-team':'invalid-team']!);return;}void call('create',null,mode!=='trade'?{p_team:selected}:{p_offer:offered,p_request:requested});return;}
  if(id==='eoJoin'){captureSelections();const c=cleanCode(joinCode);if(!validCode(c)){setStatus('Enter a valid 16-character invite code.');return;}const selected=teamSelection.filter(Boolean);if(mode!=='trade'&&(new Set(selected).size!==selected.length||selected.length<(mode==='trained'?1:3))){setStatus(labels[mode==='trained'?'invalid-trained-team':'invalid-team']!);return;}void call('join',c,mode!=='trade'?{p_team:selected}:{});return;}
  if(id==='eoCopy'&&snapshot){const code=snapshot.code;const url=new URL(location.pathname,location.origin);url.searchParams.set('evo-online',mode);url.searchParams.set('code',code);if(navigator.clipboard)void navigator.clipboard.writeText(url.toString()).then(()=>setStatus('Invite link copied.')).catch(()=>setStatus('Copy the invite code shown above.'));else setStatus('Copy the invite code shown above.');return;}
  if(id==='eoNew'){if(mode==='ranked'){snapshot=null;remember(null);render();void call('ladder');return;}void open(mode);return;}
  if(!snapshot)return;
  if(id==='eoLeave'){void call('leave',snapshot.code);return;}if(id==='eoCancel'){void call('cancel',snapshot.code);return;}
  if(id==='eoConfirm'&&trade(snapshot)){void call('confirm',snapshot.code,{p_revision:snapshot.rev});return;}
  if(b.dataset.eoMove&&duel(snapshot))void call('move',snapshot.code,{p_move:b.dataset.eoMove as Move,p_revision:snapshot.rev});
 });
 const sub=supabase.auth.onAuthStateChange((_event,session)=>{if(active&&uid&&session?.user.id!==uid){close();}});
 window.addEventListener('pagehide',()=>{if(active)close();},{once:true});
 const params=new URLSearchParams(location.search),invite=params.get('evo-online');
 if(invite==='duel'||invite==='trained'||invite==='trade')queueMicrotask(()=>void open(invite,params.get('code')??''));
 return {close,destroy:()=>{close();sub.data.subscription.unsubscribe();}};
}
