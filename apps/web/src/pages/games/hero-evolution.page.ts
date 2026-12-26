import {getAuthSnapshot} from '../../core/auth/auth-store';
import {ROSTER,STAGES,THRESHOLDS,CARDS,STARTERS,starterProgress,readProgress,species,stageFor,makeUnit,createBattle,resolveTurn,canAct,settle,advantage,type Progress,type Battle,type Unit,type Command} from './hero-evolution-engine';
import {artFor,techniqueFor,TECHNIQUE_SLOTS,moveCount} from './hero-evolution-arts';
import {elementalFx,echoSprite} from './hero-evolution-fx';
import {evolutionArt,evolutionWorld,palette} from './hero-evolution-art';
import './hero-evolution.css';
import {createMap,initialQuest,readExpedition,moveWorld,pathTo,currentSite,interact,eligible,completeEncounter,expeditionBattle,claimQuestXP,REALMS,type Direction,type Encounter,type ExpeditionSave,type MapData,type QuestState} from './hero-expedition-engine';
import {expeditionArt} from './hero-expedition-art';
import './hero-expedition.css';
const root=document.querySelector<HTMLElement>('#app');if(!root)throw Error('Missing app');
const app=root;if(app.dataset.gameOwner)throw Error('Duplicate game owner');
app.dataset.gameOwner='hero-evolution-v1';
const key='rb-hero-evolution-v1:'+(getAuthSnapshot().user?.id??'guest');
let progress:Progress=starterProgress();try{progress=readProgress(JSON.parse(localStorage.getItem(key)||'null'));}catch{}
let battle:Battle|null=null,phase:'lobby'|'battle'|'paused'|'result'|'adventure'='lobby',busy=false,epoch=0,settled=false,zone=progress.zone,slot=0,deckSlot=2,filter='all',query='',page=0,preview=0,focusId=STARTERS[0] as string;
const worldKey=key.replace('hero-evolution-v1','hero-expedition-v1');
 let expedition:ExpeditionSave={version:1,records:{}};
 try{expedition=readExpedition(JSON.parse(localStorage.getItem(worldKey)||'null'),progress.zone);}catch{}
 let worldMap:MapData|null=null,walkTimer=0,battleOrigin:{zone:number;kind:Encounter}|null=null;
 const $=<T extends HTMLElement=HTMLElement>(s:string)=>app.querySelector<T>(s)!;
const button=(s:string)=>$<HTMLButtonElement>(s);
const safe=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const realm=(z:number)=>['Dawn Citadel','Tidal Expanse','Ember Archives','Verdant Bastion','Astral Dominion'][Math.floor(z/4)]!;
const save=()=>{try{localStorage.setItem(key,JSON.stringify(progress));return true;}catch{$('#evoNotice').textContent='Device storage unavailable. Progress stays in this session.';return false;}};
function say(text:string){$('#evoNotice').textContent=text;}
app.innerHTML=`<main class="evo-shell"><header class="evo-top"><a href="/gaming.html">‹ GAMING</a><div><small>RICH BIZNESS / GAME 09</small><h1>HERO VILLAIN SHOWDOWN</h1></div><a class="evo-legacy" href="/hero-villain-showdown.html?mode=skyline">ACTION ARENA ↗</a></header><section id="evoHeading" class="evo-heading"><div><small>EVOLUTION CHRONICLES</small><h2>CONQUER THE REALMS.</h2></div><div class="evo-rank"><b id="evoCollection">3/60</b><small>RECRUITED</small></div></section>
<section id="evoArena" class="evo-arena" data-phase="lobby"><div id="evoWorld"></div><div class="evo-arena-label"><span id="evoZoneName">DAWN CITADEL</span><b id="evoTurn">MISSION 01</b></div><div class="evo-duel">
<div class="evo-combatant" id="evoAlly"><div class="evo-name"><b id="evoAllyName"></b><small id="evoAllyStage"></small></div><div class="evo-health"><i id="evoAllyHP"></i></div><small id="evoAllyValues" class="evo-values"></small><div id="evoAllyArt" class="evo-art"></div></div>
<div class="evo-vs">VS</div>
<div class="evo-combatant rival" id="evoRival"><div class="evo-name"><b id="evoRivalName"></b><small id="evoRivalStage"></small></div><div class="evo-health"><i id="evoRivalHP"></i></div><small id="evoRivalValues" class="evo-values"></small><div id="evoRivalArt" class="evo-art"></div></div></div><div id="evoFx" aria-hidden="true"></div><div id="evoArenaBanner" class="evo-banner">YOUR LEGEND BEGINS</div>
<div id="evoFocus" class="evo-focus" aria-label="Focus energy"></div></section>
<p id="evoNotice" class="evo-notice" role="status">Build your party. Enter the realm to fight.</p>
<section id="expeditionPanel" class="exp-panel" hidden><header class="exp-header"><div><small>WORLD EXPEDITION</small><h2 id="expTitle"></h2></div><button id="expExit">RETURN</button></header><label class="exp-zone-label">TRAVEL TO REALM <select id="expZone"></select></label><div id="expMap" class="exp-map"></div><div class="exp-location"><b id="expLocation">Camp</b><span id="expHint">Walk to the quest guide.</span></div><div class="exp-controls"><div class="exp-pad" aria-label="Expedition movement"><button data-world-move="up" aria-label="Move up">▲</button><button data-world-move="left" aria-label="Move left">◀</button><button data-world-move="down" aria-label="Move down">▼</button><button data-world-move="right" aria-label="Move right">▶</button></div><button id="expInteract">INTERACT</button></div><div id="expQuest" class="exp-quest"></div><p class="exp-tip">Tap a destination to walk there, or use the movement pad/arrow keys. Enter encounters by interacting.</p></section><div id="evoBattleControls" hidden><div id="evoReserve" class="evo-reserve" aria-label="Battle party"></div><div class="evo-actions"><button data-command="strike">STRIKE<small>+1 Focus</small></button><button data-command="guard">GUARD<small>+2 Focus</small></button><button data-command="signature" id="evoSignature">SIGNATURE<small>3 Focus</small></button><button data-command="bind" class="evo-bind">RECRUIT<small>≤35% HP</small></button></div><div class="evo-hand-label"><span id="evoMovesTitle">MOVE ARSENAL</span><small>EVOLVE TO UNLOCK</small></div><div class="evo-tier-arts" id="evoTierArts"></div><div class="evo-hand-label"><span>POWER HAND</span><small id="evoDraw"></small></div><div class="evo-card-deck" id="evoHand"></div><div class="evo-transport"><button id="rpgPause">PAUSE</button><button id="rpgExit">EXIT BATTLE</button></div></div>
<section class="evo-result" id="evoResult" hidden><h3 id="evoResultTitle"></h3><div id="evoRewards"></div><button id="evoContinue">RETURN TO PARTY</button></section>
<section id="evoLobby"><div class="evo-entry"><label>CAMPAIGN REALM<select id="evoZone"></select></label><button id="start">ENTER BATTLE</button><button id="expOpen" class="exp-open">EXPLORE THE REALM <span>✦</span></button></div>
<div class="evo-section-title"><h3>YOUR PARTY</h3><small>Pick a slot, then choose an owned recruit</small></div><div id="evoParty" class="evo-party"></div><div class="evo-section-title"><h3>POWER DECK</h3><small>Equip 4–5 cards · three drawn into hand</small></div><div id="evoDeck" class="evo-deck"></div>
<div class="evo-section-title"><h3>THE CODEX</h3><small id="evoCodexCount">60 ORIGINAL RECRUITS • 240 FORMS</small></div><div class="evo-filters"><select id="evoFilter" aria-label="Filter recruits"><option value="all">All 60</option><option value="owned">Recruited</option><option value="Hero">Heroes</option><option value="Monster">Monsters</option></select><input id="evoSearch" placeholder="Search name or element" aria-label="Search recruits"><select id="evoPreviewStage" aria-label="Preview evolution stage">${STAGES.map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select></div><div id="evoCodex" class="evo-codex"></div><div class="evo-pages"><button id="evoPrev">‹ PREV</button><span id="evoPage"></span><button id="evoNext">NEXT ›</button></div><div id="evoDetail" class="evo-detail"></div></section>
<footer>EVOLUTION CHRONICLES • Original heroes and monsters • Local account-scoped progression • No cash or ranked rewards</footer></main>`;
function paintUnit(u:Unit,side:'Ally'|'Rival'){
 const s=species(u.id)!;const art=$('#evo'+side+'Art');const artKey=u.id+':'+u.stage;
 if(art.dataset.unit!==artKey){art.dataset.unit=artKey;art.innerHTML=evolutionArt(s,u.stage,'evo'+side);art.dataset.stage=String(u.stage);}
 $('#evo'+side+'Name').textContent=s.name;
 $('#evo'+side+'Stage').textContent=STAGES[u.stage]+' · '+s.element.toUpperCase();
 const bar=$('#evo'+side+'HP');bar.style.width=(100*u.hp/u.maxHp)+'%';bar.style.background='linear-gradient(90deg,'+palette[s.element][1]+','+palette[s.element][0]+')';
 bar.dataset.hp=String(u.hp);art.dataset.echo=String(u.echo>0);art.dataset.burn=String(u.burn>0);if(u.echo>0&&!art.querySelector('.evo-echo-creature'))art.insertAdjacentHTML('beforeend',echoSprite(s.element));if(u.echo<=0)art.querySelector('.evo-echo-creature')?.remove();
 $('#evo'+side+'Values').textContent=u.hp+'/'+u.maxHp+' HP'+(u.shield?' · SHIELD '+u.shield:'')+(u.stagger?' · STAGGER':'')+(u.burn?' · BURN '+u.burn:'')+(u.mark?' · MARK '+u.mark:'')+(u.evade?' · EVADE':'')+(u.echo?' · ECHO '+u.echo:'');
}
function world(z:number){const el=$('#evoWorld');if(el.dataset.zone!==String(z)){el.dataset.zone=String(z);el.innerHTML=evolutionWorld(z);}$('#evoZoneName').textContent=realm(z).toUpperCase()+' • '+String(z+1).padStart(2,'0');}
function focusMeter(value:number){$('#evoFocus').innerHTML='<small>FOCUS</small>'+Array.from({length:6},(_,i)=>`<i class="${i<value?'lit':''}"></i>`).join('')+'<b>'+value+'/6</b>';}
function setPhase(value:typeof phase){phase=value;$('#evoArena').dataset.phase=value;app.dataset.gameplayActive=String(value==='battle'||value==='adventure');$('#evoArena').hidden=value==='adventure';$('#evoHeading').hidden=value==='adventure';$('#expeditionPanel').hidden=value!=='adventure';$('#evoLobby').hidden=value!=='lobby';$('#evoBattleControls').hidden=value!=='battle'&&value!=='paused';$('#evoResult').hidden=value!=='result';button('#rpgPause').textContent=value==='paused'?'RESUME':'PAUSE';$('#evoArenaBanner').hidden=value==='battle';}
function renderBattle(visual?:{ally:Unit;rival:Unit}){
 if(!battle)return;const b=battle,a=visual?.ally??b.ally[b.active]!,r=visual?.rival??b.rival[b.enemy]!;
 world(b.zone);paintUnit(a,'Ally');paintUnit(r,'Rival');$('#evoTurn').textContent='TURN '+String(b.turn).padStart(2,'0');focusMeter(b.focus);
 $('#evoSignature').innerHTML=safe(species(a.id)!.signature)+'<small>3 Focus</small>';
 $('#evoReserve').innerHTML=b.ally.map((u,i)=>`<button data-command="swap:${i}" class="${i===b.active?'active':''}" ${i===b.active||u.hp<=0?'disabled':''}><b>${safe(species(u.id)!.name)}</b><small>${u.hp}/${u.maxHp} HP</small></button>`).join('');
 $('#evoMovesTitle').textContent=STAGES[a.stage]+' · '+moveCount(a.stage)+' MOVES';
 const moves=TECHNIQUE_SLOTS.map(slot=>{const m=techniqueFor(species(a.id)!,slot);return `<button data-command="move:${slot}" class="evo-tier-${m.stage}" title="${safe(m.description)}"><small>${STAGES[m.stage]} · ${m.cost} FOCUS</small><b>${safe(m.shortName)}</b><span>${a.stage<m.stage?'LOCKED · '+THRESHOLDS[m.stage]+' XP':safe(m.description)}</span></button>`;});
 $('#evoTierArts').innerHTML=moves.join('')+([1,2,3] as const).map(tier=>{const art=artFor(species(a.id)!,tier),unlocked=a.stage>=tier;return `<button data-command="art:${tier}" class="evo-tier-${tier}" title="${safe(art.description)}"><small>${STAGES[tier]} · ${art.cost} FOCUS</small><b>${safe(art.name.split(' · ')[1]!)}</b><span>${!unlocked?'LOCKED · '+THRESHOLDS[tier]+' XP':tier===3&&a.megaUsed?'SPENT THIS BATTLE':safe(art.description)}</span></button>`;}).join('');
 $('#evoDraw').textContent='DRAW '+b.pile.length+' · DISCARD '+b.discard.length;
 $('#evoHand').innerHTML=b.hand.map(id=>{const c=CARDS.find(x=>x.id===id)!;return `<button data-command="card:${id}" title="${safe(c.desc)}"><small>CARD · ${c.cost}</small><b>${safe(c.name)}</b><span>${safe(c.desc)}</span></button>`;}).join('');
 app.querySelectorAll<HTMLButtonElement>('[data-command]').forEach(el=>el.disabled=busy||phase!=='battle'||!canAct(b,el.dataset.command as Command));
 const mult=advantage(species(a.id)!.element,species(r.id)!.element);
 $('#evoAlly').dataset.affinity=mult>1?'advantage':mult<1?'weak':'neutral';
}
function renderParty(){
 $('#evoCollection').textContent=Object.keys(progress.xp).length+'/60';
 $('#evoZone').innerHTML=Array.from({length:20},(_,i)=>`<option value="${i}" ${i>progress.zone?'disabled':''} ${i===zone?'selected':''}>Mission ${String(i+1).padStart(2,'0')} · ${realm(i)}${i>progress.zone?' 🔒':''}</option>`).join('');
 $('#evoParty').innerHTML=progress.party.map((id,i)=>{const s=species(id)!,st=stageFor(progress.xp[id]??0);return `<button class="${slot===i?'selected':''}" data-party-slot="${i}">${evolutionArt(s,st,'party'+i)}<b>${safe(s.name)}</b><small>${STAGES[st]} · ${progress.xp[id]} XP</small></button>`;}).join('');
 $('#evoDeck').innerHTML=CARDS.map(c=>{const own=progress.cards.includes(c.id),equipped=progress.deck.includes(c.id);return `<button data-card-id="${c.id}" ${own?'':'disabled'} class="${equipped?'selected':''} ${equipped&&progress.deck[deckSlot]===c.id?'deck-slot':''}"><b>${safe(c.name)}</b><small>${own?(equipped?'EQUIPPED':'AVAILABLE'):'LOCKED'} · ${c.cost} focus</small></button>`;}).join('');
}
function renderCodex(){
 const list=ROSTER.filter(s=>(filter==='all'||filter==='owned'&&Object.hasOwn(progress.xp,s.id)||s.kind===filter)&&(!query||(s.name+' '+s.element+' '+s.role).toLowerCase().includes(query)));
 const count=Math.max(1,Math.ceil(list.length/9));page=Math.min(page,count-1);if(list.length&&!list.some(s=>s.id===focusId))focusId=list[0]!.id;
 $('#evoPage').textContent=(page+1)+' / '+count;
 button('#evoPrev').disabled=page===0;button('#evoNext').disabled=page>=count-1;
 $('#evoCodex').innerHTML=list.slice(page*9,page*9+9).map((s,i)=>{const owned=Object.hasOwn(progress.xp,s.id);return `<button class="evo-species ${owned?'owned':''}" data-species="${s.id}">${evolutionArt(s,preview,'codex'+i)}<b>${safe(s.name)}</b><small>${s.kind} · ${s.element}</small><span>${owned?'RECRUITED':'LOCKED'}</span></button>`;}).join('')||'<p>No matching recruits.</p>';
 renderDetail();
}
function renderDetail(){
 const s=species(focusId)??ROSTER[0]!,owned=Object.hasOwn(progress.xp,s.id),xp=progress.xp[s.id]??0,st=stageFor(xp),u=makeUnit(s.id,preview);
 $('#evoDetail').innerHTML=`<div class="evo-detail-art">${evolutionArt(s,preview,'detail')}</div><div><small>${STAGES[preview]} PREVIEW · ${s.kind.toUpperCase()}</small><h3>${safe(s.name)}</h3><p>${s.element.toUpperCase()} · ${s.role} · ${safe(s.signature)}</p><p>HP ${u.maxHp} · ATK ${u.attack} · DEF ${u.defense} · SPD ${u.speed}</p><p>${owned?'Unlocked: '+STAGES[st]+' · '+xp+' XP':'Recruit through battle to use this character.'}</p><div class="evo-evolution-line">${STAGES.map((name,i)=>`<span class="${owned&&i<=st?'earned':''}">${name}<small>${THRESHOLDS[i]} XP</small></span>`).join('')}</div><div class="evo-arts-guide"><p><b>${STAGES[preview]} arsenal: ${moveCount(preview)} moves</b></p><p><b>Rookie:</b> Strike · +1 Focus / ${safe(s.signature)} · 3 Focus</p>${TECHNIQUE_SLOTS.map(slot=>{const m=techniqueFor(s,slot);return `<p data-codex-move="${slot}"><b>${STAGES[m.stage]}:</b> ${safe(m.shortName)} · ${m.cost} Focus <small>${safe(m.description)}</small></p>`;}).join('')}${([1,2,3] as const).map(t=>{const a=artFor(s,t);return `<p><b>${STAGES[t]}:</b> ${safe(a.name.split(' · ')[1]!)} · ${a.cost} Focus <small>${safe(a.description)}</small></p>`;}).join('')}</div><button id="evoAssign" ${!owned||progress.party.includes(s.id)?'disabled':''}>ASSIGN TO SLOT ${slot+1}</button></div>`;
}
function lobby(){
 stopWalk();battleOrigin=null;setPhase('lobby');delete $('#evoArena').dataset.effect;delete $('#evoArena').dataset.action;battle=null;busy=false;settled=false;$('#evoArenaBanner').textContent='CHOOSE YOUR DESTINY';world(zone);
 const a=progress.party[slot]??progress.party[0]!,r=ROSTER[(zone*3+3)%60]!;
 paintUnit(makeUnit(a,stageFor(progress.xp[a]??0)),'Ally');paintUnit(makeUnit(r.id,Math.min(3,Math.floor(zone/6))),'Rival');$('#evoTurn').textContent='MISSION '+String(zone+1).padStart(2,'0');focusMeter(3);renderParty();renderCodex();
}
function start(){
 if(phase!=='lobby')return;epoch++;battleOrigin=null;battle=createBattle(progress,zone);settled=false;busy=false;setPhase('battle');renderBattle();say('Choose your move. Elemental advantage and speed change each turn.');$('#evoArena').scrollIntoView({block:'start',behavior:'instant'});
}
function end(){
 if(!battle||settled)return;settled=true;
 setPhase('result');const b=battle,won=b.outcome==='won';
 const result=settle(progress,b);
 if(won){
  if(battleOrigin&&battleOrigin.kind!=='boss')result.progress.zone=progress.zone;
  progress=result.progress;save();
  if(battleOrigin){const map=createMap(battleOrigin.zone),q=expedition.records[map.zone]??initialQuest(map);expedition.records[map.zone]=completeEncounter(map,q,battleOrigin.kind,true);saveExpedition();}
 }
 $('#evoResultTitle').textContent=won?'REALM CONQUERED':'BATTLE LOST';
 $('#evoArenaBanner').textContent=won?'VICTORY':'DEFEAT';
 $('#evoRewards').innerHTML=won?`<p>+2 evolution XP for each party member. Mission unlocked.</p>${result.evolved.map(id=>`<p class="evo-evolved">✧ ${safe(species(id)!.name)} evolved to ${STAGES[stageFor(progress.xp[id]!)]}!</p>`).join('')}${result.recruited.map(id=>`<p>New recruit: ${safe(species(id)!.name)}</p>`).join('')}${result.card?`<p>Card unlocked: ${safe(result.card)}</p>`:''}`:'<p>No progression was spent. Revise your party and cards, then retry.</p>';
 if(won&&battleOrigin){$('#evoRewards').insertAdjacentHTML('beforeend','<p class="exp-reward">Expedition '+(battleOrigin.kind==='boss'?'guardian defeated. Return to the guide for quest XP.':battleOrigin.kind+' cleared. Continue exploring the realm.')+'</p>');}
 if(won&&result.evolved.length){const id=result.evolved[0]!,u=makeUnit(id,stageFor(progress.xp[id]!));paintUnit(u,'Ally');$('#evoArena').dataset.effect='evolve';}
 say(b.messages.join(' '));
}
function command(c:Command){
 if(phase!=='battle'||busy||!battle||!canAct(battle,c))return;
 busy=true;const current=++epoch,old=battle;const next=resolveTurn(old,c);battle=next;
 const arena=$('#evoArena');delete arena.dataset.action;void arena.offsetWidth;arena.dataset.action=c==='strike'?'strike':c==='guard'?'guard':c==='bind'?'bind':c.startsWith('swap:')?'swap':'cast';
 renderBattle({ally:next.ally[c.startsWith('swap:')?next.active:old.active]!,rival:next.rival[old.enemy]!});
 const fx=$('#evoFx');fx.replaceChildren();
 for(const [side,before,after] of [['ally',old.ally[old.active]!,next.ally[old.active]!],['rival',old.rival[old.enemy]!,next.rival[old.enemy]!]] as const){
  const damage=before.hp-after.hp;if(damage>0&&!(side==='rival'&&c==='bind')){const num=document.createElement('b');num.className='evo-damage';num.dataset.target=side;num.textContent='−'+damage;fx.append(num);}
  if(damage<0){const num=document.createElement('b');num.className='evo-damage heal';num.dataset.target=side;num.textContent='+'+(-damage);fx.append(num);}
 }
 if(next.effect!=='none'){
 const flare=document.createElement('i');flare.className='evo-flare';flare.dataset.effect=next.effect;flare.dataset.target=next.target;flare.style.setProperty('--fx',next.effect==='mega'?palette[species(old.ally[old.active]!.id)!.element][0]:next.effect in palette?palette[next.effect as keyof typeof palette][0]:'#ecdd9d');const element=next.effect in palette?next.effect as keyof typeof palette:species(old.ally[old.active]!.id)!.element;
 flare.innerHTML=elementalFx(element,next.effect==='mega',next.target);if(c.startsWith('move:')){flare.dataset.technique=c.slice(5);arena.dataset.action=c==='move:1'?'strike':'cast';}fx.append(flare);}
 if(old.ally[old.active]!.hp>next.ally[old.active]!.hp){const counter=document.createElement('i');counter.className='evo-flare evo-rival-fx';counter.dataset.effect='enemy-hit';counter.dataset.target='ally';counter.innerHTML=elementalFx(species(old.rival[old.enemy]!.id)!.element,false,'ally');fx.prepend(counter);}
 say(next.messages.join(' '));const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 setTimeout(()=>{if(current!==epoch)return;busy=false;fx.replaceChildren();delete arena.dataset.action;if(next.outcome!=='playing')end();else renderBattle();},reduced?100:390);
}
app.addEventListener('click',e=>{
 const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button');if(!b||b.disabled)return;
 const c=b.dataset.command as Command|undefined;if(c){command(c);return;}
 if(phase==='lobby'){
  if(b.dataset.partySlot!==undefined){slot=Number(b.dataset.partySlot);focusId=progress.party[slot]!;lobby();return;}
  if(b.dataset.species){focusId=b.dataset.species;renderDetail();return;}
  if(b.dataset.cardId){const id=b.dataset.cardId;if(!progress.cards.includes(id))return;if(progress.deck.includes(id)){deckSlot=progress.deck.indexOf(id);renderParty();say('Choose an available card to replace deck slot '+(deckSlot+1)+'.');return;}progress.deck=progress.deck.map((c,i)=>i===deckSlot?id:c);save();renderParty();say('Power deck updated.');return;}
  if(b.id==='evoAssign'&&Object.hasOwn(progress.xp,focusId)&&!progress.party.includes(focusId)){progress.party[slot]=focusId;save();lobby();say(species(focusId)!.name+' assigned.');}
 }
});
function saveExpedition(){try{localStorage.setItem(worldKey,JSON.stringify(expedition));}catch{say('Adventure progress is available in this session, but storage is unavailable.');}}
function stopWalk(){clearInterval(walkTimer);walkTimer=0;}
function quest():QuestState{if(!worldMap)throw Error('No realm');return expedition.records[worldMap.zone]??initialQuest(worldMap);}
const siteName={camp:'EXPEDITION CAMP',quest:'REALM GUIDE',relic:'ANCIENT RELIC',wild:'WILD ENCOUNTER',dungeon:'DUNGEON GATE',boss:'GUARDIAN PORTAL'};
function paintAdventure(){
 if(!worldMap)return;const map=worldMap,q=quest(),site=currentSite(map,q);
 const player=$('#expeditionPlayer');player.setAttribute('transform','translate('+(q.x*50+25)+' '+(q.y*50+30)+')');player.dataset.x=String(q.x);player.dataset.y=String(q.y);
 for(const name of ['quest','relic','wild','dungeon','boss'] as const){
  const done=name==='quest'?q.claimed:q[name];const marker=app.querySelector('[data-site-icon="'+name+'"]');marker?.querySelectorAll('.exp-site-done').forEach(el=>el.setAttribute('visibility',done?'visible':'hidden'));marker?.setAttribute('data-cleared',String(done));
 }
 $('#expTitle').textContent=map.name+' · '+String(map.zone+1).padStart(2,'0');
 $('#expLocation').textContent=site?siteName[site]:'WILDERNESS';
 $('#expHint').textContent=site==='quest'?(q.boss&&!q.claimed?'Claim your reward':q.accepted?'Your quest is active':'Accept the realm quest'):site==='relic'?(q.relic?'Relic secured':'Recover the relic'):site&&['wild','dungeon','boss'].includes(site)?(eligible(site,q)?'Ready to challenge':'Complete prior objectives or already cleared'):'Move toward the next objective.';
 button('#expInteract').disabled=!site||site==='camp';
 button('#expInteract').textContent=site==='quest'?(q.boss&&!q.claimed?'CLAIM QUEST XP':'TALK TO GUIDE'):site==='relic'?'COLLECT RELIC':site==='wild'?'ENTER WILD BATTLE':site==='dungeon'?'ENTER DUNGEON':site==='boss'?'CHALLENGE GUARDIAN':'INTERACT';
 const tasks=[['Meet the guide',q.accepted],['Recover ancient relic',q.relic],['Defeat wild creature',q.wild],['Clear the dungeon',q.dungeon],['Defeat realm guardian',q.boss],['Return for quest XP',q.claimed]] as const;
 $('#expQuest').innerHTML='<h3>REALM QUEST</h3>'+tasks.map(([label,done])=>`<div data-task-complete="${done}"><b>${done?'✓':'○'}</b><span>${label}</span></div>`).join('');
}
function openAdventure(z=zone){
 stopWalk();epoch++;battle=null;busy=false;settled=false;battleOrigin=null;
 const chosen=Math.max(0,Math.min(progress.zone,z));zone=chosen;worldMap=createMap(chosen);
 if(!expedition.records[chosen])expedition.records[chosen]=initialQuest(worldMap);
 setPhase('adventure');$('#evoFx').replaceChildren();
 $('#expZone').innerHTML=Array.from({length:20},(_,i)=>`<option value="${i}" ${i>progress.zone?'disabled':''} ${i===chosen?'selected':''}>${String(i+1).padStart(2,'0')} · ${REALMS[Math.floor(i/4)]}${i>progress.zone?' 🔒':''}</option>`).join('');
 const picked=species(progress.party[0]!)!;$('#expMap').innerHTML=expeditionArt(worldMap,picked,stageFor(progress.xp[picked.id]??0));paintAdventure();saveExpedition();say('Explore the realm. Speak to the guide to begin your quest.');$('#expeditionPanel').scrollIntoView({block:'start',behavior:'instant'});
}
function stepAdventure(d:Direction){
 if(phase!=='adventure'||!worldMap)return false;const old=quest(),next=moveWorld(worldMap,old,d);
 if(next===old){say('That terrain blocks the path.');return false;}
 expedition.records[worldMap.zone]=next;paintAdventure();saveExpedition();return true;
}
function walkAdventure(x:number,y:number){
 if(phase!=='adventure'||!worldMap)return;stopWalk();const path=pathTo(worldMap,quest(),{x,y});
 if(!path.length){say('That destination is blocked or already reached.');return;}let i=0;
 const next=()=>{if(phase!=='adventure'||i>=path.length||!stepAdventure(path[i++]!))stopWalk();};next();if(i<path.length)walkTimer=window.setInterval(next,140);
}
function interactAdventure(){
 if(phase!=='adventure'||!worldMap)return;stopWalk();const q=quest(),r=interact(worldMap,q);
 if(r.claim){const reward=claimQuestXP(progress,worldMap.zone);progress=reward.next;save();if(reward.evolved.length)say(r.message+' '+reward.evolved.map(id=>species(id)!.name+' evolved!').join(' '));else say(reward.already?'Quest reward already claimed.':r.message);}
 else say(r.message);
 if(r.state!==q){expedition.records[worldMap.zone]=r.state;paintAdventure();saveExpedition();}
 if(r.encounter){battleOrigin={zone:worldMap.zone,kind:r.encounter};battle=expeditionBattle(progress,worldMap.zone,r.encounter);settled=false;busy=false;epoch++;setPhase('battle');renderBattle();say(battle.messages.join(' '));$('#evoArena').scrollIntoView({block:'start',behavior:'instant'});}
}
button('#expOpen').onclick=()=>openAdventure();
button('#expExit').onclick=()=>{stopWalk();lobby();say('Returned to your party. Realm progress saved.');};
button('#expInteract').onclick=interactAdventure;
$<HTMLSelectElement>('#expZone').onchange=e=>openAdventure(Number((e.target as HTMLSelectElement).value));
app.querySelectorAll<HTMLButtonElement>('[data-world-move]').forEach(b=>b.onclick=()=>{stopWalk();stepAdventure(b.dataset.worldMove as Direction);});
$('#expMap').addEventListener('click',e=>{const tile=(e.target as Element).closest<SVGRectElement>('[data-world-x]');if(tile)walkAdventure(Number(tile.dataset.worldX),Number(tile.dataset.worldY));});
window.addEventListener('keydown',e=>{if(phase!=='adventure'||e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof Element&&e.target.closest('input,select,textarea')))return;const d:Record<string,Direction>={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};if(d[e.key]){e.preventDefault();stopWalk();stepAdventure(d[e.key]!);}else if(e.key==='e'&&!e.repeat){e.preventDefault();interactAdventure();}});
button('#start').onclick=start;
button('#rpgPause').onclick=()=>{if(busy)return;if(phase==='battle'){setPhase('paused');$('#evoArenaBanner').textContent='PAUSED';renderBattle();say('Paused. Resume to continue.');}else if(phase==='paused'){setPhase('battle');renderBattle();say('Battle resumed.');}};
button('#rpgExit').onclick=()=>{if(phase!=='battle'&&phase!=='paused')return;epoch++;$('#evoFx').replaceChildren();if(battleOrigin){const z=battleOrigin.zone;openAdventure(z);say('Encounter abandoned. Nothing earned or spent.');}else{lobby();say('Battle abandoned. Nothing earned or spent.');}};
button('#evoContinue').onclick=()=>{if(battleOrigin){const z=battleOrigin.zone;openAdventure(z);say('Returned to the realm. Explore your next objective.');}else{zone=progress.zone;lobby();say('Your legend continues.');}};
button('#evoPrev').onclick=()=>{page=Math.max(0,page-1);renderCodex();};button('#evoNext').onclick=()=>{page++;renderCodex();};
$<HTMLSelectElement>('#evoZone').onchange=e=>{zone=Math.min(progress.zone,Number((e.target as HTMLSelectElement).value));lobby();};
$<HTMLSelectElement>('#evoFilter').onchange=e=>{filter=(e.target as HTMLSelectElement).value;page=0;renderCodex();};
$<HTMLInputElement>('#evoSearch').oninput=e=>{query=(e.target as HTMLInputElement).value.trim().toLowerCase();page=0;renderCodex();};
$<HTMLSelectElement>('#evoPreviewStage').onchange=e=>{preview=Number((e.target as HTMLSelectElement).value);renderCodex();};
window.addEventListener('pagehide',()=>{epoch++;stopWalk();},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
lobby();
