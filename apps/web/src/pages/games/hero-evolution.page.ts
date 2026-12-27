import {newBattleJournal,recoverBattle,type BattleOrigin,type BattleJournal} from './hero-evolution-recovery';
import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import {createEvolutionCloud,type EvolutionCloudStatus} from './hero-evolution-cloud';
import {syncEvolutionAccount} from './hero-evolution-cloud-api';
import {mountEvolutionOnline} from './hero-evolution-online';
import './hero-evolution-account.css';
import {ROSTER,STAGES,THRESHOLDS,CARDS,STARTERS,MONSTER_STARTERS,chooseStarter,starterProgress,readProgress,upgradeLevelCurve,species,stageFor,makeUnit,makePartnerUnit,creatureLevel,evolutionPath,canAwaken,awakenGuardian,createBattle,resolveTurn,rivalIntent,REALM_RULES,canAct,settle,advantage,masteryArts,masteryFor,masteryRole,type Progress,type Battle,type Unit,type Command,type EvolutionPath} from './hero-evolution-engine';
import {artFor,techniqueFor,TECHNIQUE_SLOTS,moveCount} from './hero-evolution-arts';
import {choreographyFor,choreographedFx,echoSprite} from './hero-evolution-fx';
import {evolutionArt,evolutionWorld,formName,palette} from './hero-evolution-art';
import './hero-evolution.css';
import {createMap,initialQuest,readExpedition,moveWorld,pathTo,currentSite,nextObjective,interact,eligible,completeEncounter,expeditionBattle,claimQuestXP,habitatTargets,habitatBattle,secretPoint,atSecret,secretTarget,realmRule,chooseLead,changePartySlot,removePartySlot,changeDeckSlot,removeDeckSlot,CHAPTERS,REALMS,type HuntRank,type Direction,type Encounter,type ExpeditionSave,type MapData,type QuestState} from './hero-expedition-engine';
import {expeditionArt} from './hero-expedition-art';
import './hero-expedition.css';
const root=document.querySelector<HTMLElement>('#app');if(!root)throw Error('Missing app');
const app=root;if(app.dataset.gameOwner)throw Error('Duplicate game owner');
app.dataset.gameOwner='hero-evolution-v1';
const localAccount=getAuthSnapshot().user?.id??'guest';
const verifiedAccount=()=>{const u=getAuthSnapshot().user;return u&&!u.is_anonymous?u.id:'guest';};
const account=verifiedAccount();
const key='rb-hero-evolution-v1:'+localAccount;
let progress:Progress=starterProgress(),needsStarter=true,starterReplay=false;
try{const stored=localStorage.getItem(key),raw=JSON.parse(stored||'null');if(raw?.version===1){progress=upgradeLevelCurve(readProgress(raw));needsStarter=false;if(raw.levelCurve!==2&&stored){const backup='rb-hero-level-curve-backup-v1:'+localAccount;if(!localStorage.getItem(backup))localStorage.setItem(backup,stored);localStorage.setItem(key,JSON.stringify(progress));}}}catch{}
const recommendedZone=(p:Progress)=>p.party.length===1?Math.min(p.zone,Math.floor((p.xp[p.party[0]!]??0)/2)):p.zone;
let pausePending=false;
let battle:Battle|null=null,phase:'lobby'|'battle'|'paused'|'result'|'adventure'='lobby',busy=false,epoch=0,settled=false,zone=recommendedZone(progress),slot=0,deckSlot=2,filter='all',query='',page=0,preview=0,focusId=STARTERS[0] as string;
const worldKey=key.replace('hero-evolution-v1','hero-expedition-v1');
const battleKey=key.replace('hero-evolution-v1','hero-battle-v1');
let journal:BattleJournal|null=null;
 let expedition:ExpeditionSave={version:1,records:{}};
 try{expedition=readExpedition(JSON.parse(localStorage.getItem(worldKey)||'null'),progress.zone);}catch{}
 let onlineActive=false,pageClosing=false,onlineMode:'duel'|'trained'|'trade'|'ranked'|null=null;
 let campSlotIndex=0,campDeckIndex=0;
 let scoutOpen=false;
 let worldMap:MapData|null=null,walkTimer=0,battleOrigin:BattleOrigin|null=null;
 let holdDelay=0,holdRepeat=0,holdPointer:number|null=null,heldButton:HTMLButtonElement|null=null,heldMoved=false;
 const $=<T extends HTMLElement=HTMLElement>(s:string)=>app.querySelector<T>(s)!;
const button=(s:string)=>$<HTMLButtonElement>(s);
const safe=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const realm=(z:number)=>['Dawn Citadel','Tidal Expanse','Ember Archives','Verdant Bastion','Astral Dominion'][Math.floor(z/4)]!;
const save=()=>{try{localStorage.setItem(key,JSON.stringify(progress));cloud.note();return true;}catch{$('#evoNotice').textContent='Device storage unavailable. Progress stays in this session.';return false;}};
function persistBattle(){if(!journal)return;try{localStorage.setItem(battleKey,JSON.stringify(journal));}catch{say('Battle recovery unavailable: device storage is full.');}}
function clearBattle(){journal=null;try{localStorage.removeItem(battleKey);}catch{}}
function say(text:string){$('#evoNotice').textContent=text;}
app.innerHTML=`<main class="evo-shell"><header class="evo-top"><a href="/gaming.html">‹ GAMING</a><div><small>RICH BIZNESS / GAME 09</small><h1>HERO VILLAIN SHOWDOWN</h1></div><a class="evo-legacy" href="/hero-villain-showdown.html?mode=skyline">ACTION ARENA ↗</a></header><section id="evoHeading" class="evo-heading"><div><small>EVOLUTION CHRONICLES</small><h2>YOUR CHRONICLE</h2></div><div class="evo-rank"><b id="evoCollection">3/60</b><small>RECRUITED</small></div></section>
<section id="evoJourneyHero" class="evo-journey-hero" hidden></section>
<section id="evoEntry" class="evo-entry" aria-label="Choose how to play" hidden><button id="expOpen" class="exp-open">CONTINUE ADVENTURE<small>Explore · recruit · evolve</small></button><button id="start">START BATTLE<small>Training · earn XP</small></button><label>CAMPAIGN REALM<select id="evoZone"></select></label><button id="evoScout" aria-expanded="false" class="evo-scout">SCOUT TRAINING RIVAL</button><button id="evoGrowthShortcut" class="evo-growth-shortcut">EVOLUTION PATH <span aria-hidden="true">›</span></button></section>
<section id="evoArena" class="evo-arena" data-phase="lobby"><div id="evoWorld"></div><div class="evo-arena-label"><span id="evoZoneName">DAWN CITADEL</span><b id="evoTurn">MISSION 01</b></div><div class="evo-duel">
<div class="evo-combatant" id="evoAlly"><div class="evo-name"><b id="evoAllyName"></b><small id="evoAllyStage"></small></div><div class="evo-health"><i id="evoAllyHP"></i></div><small id="evoAllyValues" class="evo-values"></small><div id="evoAllyArt" class="evo-art"></div></div>
<div class="evo-vs">VS</div>
<div class="evo-combatant rival" id="evoRival"><div class="evo-name"><b id="evoRivalName"></b><small id="evoRivalStage"></small></div><div class="evo-health"><i id="evoRivalHP"></i></div><small id="evoRivalValues" class="evo-values"></small><div id="evoRivalArt" class="evo-art"></div></div></div><div id="evoFx" aria-hidden="true"></div><div id="evoTransformation" class="evo-transformation" hidden></div><div id="evoArenaBanner" class="evo-banner">YOUR LEGEND BEGINS</div>
<div id="evoRivalIntent" class="evo-rival-intent" role="status" hidden></div><div id="evoFocus" class="evo-focus" aria-label="Focus energy"></div></section>
<p id="evoNotice" class="evo-notice" role="status">Build your party. Enter the realm to fight.</p>
<section id="expeditionPanel" class="exp-panel" hidden><header class="exp-header"><div><small>WORLD EXPEDITION</small><h2 id="expTitle"></h2></div><button id="expExit">RETURN</button></header><label class="exp-zone-label">TRAVEL TO REALM <select id="expZone"></select></label><div id="expObjective" class="exp-objective"><div><small>ACTIVE QUEST</small><b id="expNextObjective"></b><span id="expDistance"></span></div><button id="expTrack">TRACK</button></div><div id="expMap" class="exp-map"></div><div id="expPartner" class="exp-partner"></div><div class="exp-location"><b id="expLocation">Camp</b><span id="expHint">Walk to the quest guide.</span></div><div class="exp-controls"><div class="exp-pad" aria-label="Expedition movement"><button data-world-move="up" aria-label="Move up">▲</button><button data-world-move="left" aria-label="Move left">◀</button><button data-world-move="down" aria-label="Move down">▼</button><button data-world-move="right" aria-label="Move right">▶</button></div><button id="expInteract">INTERACT</button></div><section id="expSecret" class="exp-habitat" hidden></section><section id="expHabitat" class="exp-habitat" hidden></section><section id="expCamp" class="exp-camp" hidden></section><div id="expQuest" class="exp-quest"></div><p class="exp-tip">Tap a destination to walk there, or use the movement pad/arrow keys. Enter encounters by interacting.</p></section><div id="evoBattleControls" hidden><div id="evoReserve" class="evo-reserve" aria-label="Battle party"></div><div id="evoTactics" class="evo-tactics"></div><div class="evo-actions"><button data-command="strike">STRIKE<small>+1 Focus</small></button><button data-command="guard">GUARD<small>+2 Focus</small></button><button data-command="signature" id="evoSignature">SIGNATURE<small>3 Focus</small></button><button data-command="bind" class="evo-bind">RECRUIT<small>2 Focus · ≤35% HP</small></button></div><div class="evo-hand-label"><span id="evoMovesTitle">MOVE ARSENAL</span><small>EVOLVE TO UNLOCK</small></div><div class="evo-tier-arts" id="evoTierArts"></div><div class="evo-hand-label"><span>POWER HAND</span><small id="evoDraw"></small></div><div class="evo-card-deck" id="evoHand"></div><div class="evo-transport"><button id="rpgPause">PAUSE</button><button id="rpgExit">EXIT BATTLE</button></div></div>
<section class="evo-result" id="evoResult" hidden><h3 id="evoResultTitle"></h3><div id="evoRewards"></div><button id="evoContinue">RETURN TO PARTY</button></section>
<section id="evoLobby"><div id="evoCampaign"><section id="evoCloud" class="evo-cloud" aria-label="Account save"><div><small>RICH ID • ADVENTURE SAVE</small><p id="evoCloudStatus" role="status"></p></div><div class="evo-cloud-actions"><button id="evoCloudSync">SYNC</button><button id="evoCloudRestore" hidden>RESTORE RICH ID</button><button id="evoCloudBackup" hidden>DOWNLOAD DEVICE BACKUP</button></div></section><section id="evoStarter" class="evo-starter" hidden></section><details id="evoCampDetails" class="evo-camp-details"><summary><span>COMPANION SANCTUARY</span><small>Party · Evolution · moves · collection</small></summary><div id="evoJourneyContent"><section id="evoGrowth" class="evo-growth"></section>
<div class="evo-section-title"><h3>YOUR PARTY</h3><small>Select a slot, then assign an earned recruit</small></div><div id="evoParty" class="evo-party"></div><div class="evo-section-title"><h3>POWER DECK</h3><small>Equip 4–5 cards · three drawn into hand</small></div><div id="evoDeck" class="evo-deck"></div>
<div class="evo-section-title"><h3>THE CODEX</h3><small id="evoCodexCount">60 ORIGINAL RECRUITS • 300 FORMS + 9 GUARDIAN ALTERNATES</small></div><div class="evo-filters"><select id="evoFilter" aria-label="Filter recruits"><option value="all">All 60</option><option value="owned">Recruited</option><option value="Hero">Heroes</option><option value="Monster">Monsters</option></select><input id="evoSearch" placeholder="Search name or element" aria-label="Search recruits"><select id="evoPreviewStage" aria-label="Preview evolution stage">${STAGES.map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select></div><div id="evoCodex" class="evo-codex"></div><div class="evo-pages"><button id="evoPrev">‹ PREV</button><span id="evoPage"></span><button id="evoNext">NEXT ›</button></div><div id="evoDetail" class="evo-detail"></div></div></details></div><section id="evoOnline" aria-label="Trainer duels and trading"></section></section>
<footer>EVOLUTION CHRONICLES • Original heroes and monsters • Rich ID checkpoint sync • Non-cash adventure and trainer practice</footer></main>`;
// Keep the real arena and primary commands visible while browsing the arsenal.
const battleControls=$('#evoBattleControls'),scrollPanel=document.createElement('div');
scrollPanel.id='evoMoveScroll';scrollPanel.className='evo-move-scroll';scrollPanel.tabIndex=0;scrollPanel.setAttribute('aria-label','Battle moves, cards and party');
const handLabels=battleControls.querySelectorAll('.evo-hand-label');
scrollPanel.append(handLabels[0]!, $('#evoTierArts'),handLabels[1]!, $('#evoHand'),$('#evoReserve'),$('#evoTactics'));
battleControls.insertBefore(scrollPanel,battleControls.querySelector('.evo-transport'));
battleControls.querySelector('.evo-actions')!.insertAdjacentHTML('afterend','<div id="evoControlHint" class="evo-control-hint" role="status"></div><div id="evoFieldRule" class="evo-field-rule" hidden></div>');
// Put movement and interaction immediately under the map, before long growth panels.
$('#expMap').after($('.exp-location'),$('.exp-controls'));

$('#evoParty').insertAdjacentHTML('afterend','<div class="evo-loadout-tools"><button id="evoLead">SET SELECTED AS LEAD</button><button id="evoRemoveParty">REMOVE SELECTED</button></div>');
$('#evoDeck').insertAdjacentHTML('beforebegin','<div class="evo-loadout-tools"><button id="evoAddDeck">ADD FIFTH CARD</button><button id="evoRemoveDeck">REMOVE SELECTED CARD</button></div><p id="evoDeckSelection" class="evo-loadout-summary"></p>');
const earnedMoves=(id:string,xp:number,path?:EvolutionPath)=>stageFor(xp)===4?9+masteryArts(id,path).filter(a=>xp>=a.xp).length:moveCount(stageFor(xp));
function activeName(id:string,stage:number){return formName(id,stage,evolutionPath(progress,id));}
function growthArt(id:string,stage:number,uid:string){return evolutionArt(species(id)!,stage,uid,evolutionPath(progress,id));}
function branchPanel(id:string){
 if(!MONSTER_STARTERS.some(starter=>starter===id))return '';const stage=stageFor(progress.xp[id]??0);
 if(evolutionPath(progress,id))return '<div class="evo-branch-bond"><b>GUARDIAN PATH BONDED</b><small>Earned form and abilities stay with this partner. Bonded partners cannot be traded. Trained duels preserve this bond; Mega practice uses normalized stats.</small></div>';
 if(!canAwaken(progress,id))return '<div class="evo-branch-bond"><b>GUARDIAN EVOLUTION PATH</b><small>Reach Ultimate at level 37 to choose an armored alternative.</small></div>';
 const base=makePartnerUnit(progress,id),alt=makePartnerUnit(awakenGuardian(progress,id),id);
 return `<section class="evo-branch" data-branch-id="${id}"><h3>CHOOSE YOUR EVOLUTION</h3><p>Keep your original form or bond permanently with a defensive Guardian. Both paths keep earned XP and all moves.</p><div class="evo-branch-choices"><article>${evolutionArt(species(id)!,stage,'branchOriginal'+id)}<b>${safe(formName(id,stage))}</b><small>ORIGINAL • ATK ${base.attack} · DEF ${base.defense} · SPD ${base.speed}</small><small>HP ${base.maxHp}</small><span>Current form</span></article><article>${evolutionArt(species(id)!,stage,'branchGuardian'+id,'guardian')}<b>${safe(formName(id,stage,'guardian'))}</b><small>GUARDIAN • ATK ${alt.attack} · DEF ${alt.defense} · SPD ${alt.speed}</small><small>HP ${alt.maxHp} · shield and cleanse arts</small><button data-awaken="${id}">AWAKEN GUARDIAN</button></article></div><small>Guardian bonding is permanent; the creature cannot be traded. Trained duels use earned stats; practice stays normalized.</small></section>`;
}

function growthBar(id:string){
 const xp=progress.xp[id]??0,st=stageFor(xp),next=THRESHOLDS[st+1],level=creatureLevel(xp);
 const nextLevel=next===undefined?100:next+1,lower=THRESHOLDS[st]!+1;
 const pct=next===undefined?Math.min(100,100*(level-90)/10):Math.min(100,100*(level-lower)/(nextLevel-lower));
 return `<div class="evo-growth-meter"><span style="width:${pct}%"></span></div><small>${level===100?'LEVEL 100 · MASTERY COMPLETE':next===undefined?'LV '+level+' / 100 · '+masteryArts(id,evolutionPath(progress,id)).filter(a=>xp>=a.xp).length+'/3 mastery abilities':'LV '+level+' · '+(nextLevel-level)+' levels until '+STAGES[st+1]}</small>`;
}
function renderStarter(){
 const choosing=needsStarter||starterReplay;$('#evoStarter').hidden=!choosing;$('#evoEntry').hidden=choosing||phase!=='lobby'||onlineActive;$('#evoJourneyContent').hidden=choosing;$('#evoCampDetails').hidden=choosing;$('#evoJourneyHero').hidden=choosing||phase!=='lobby'||onlineActive;$('#evoOnline').hidden=choosing;
 if(!choosing)return;
 $('#evoStarter').innerHTML=`<small>CHAPTER ONE · YOUR FIRST COMPANION</small><h2>CHOOSE YOUR ROOKIE</h2><p>${starterReplay?'Start a new Rookie journey without deleting any previous creatures, XP or unlocked realms.':'One partner. Five evolution stages. Raise your creature through real battles, not a form selector.'}</p><div class="evo-starter-grid">${MONSTER_STARTERS.map((id,i)=>{const s=species(id)!;return `<button data-starter="${id}" ${starterReplay&&((progress.xp[id]??0)>0||cloud.blockedSpecies().includes(id))?'disabled':''}>${evolutionArt(s,0,'starter'+i)}<b>${formName(id,0)}</b><small>${s.element.toUpperCase()} · ${s.role.toUpperCase()}</small><span>${starterReplay&&cloud.blockedSpecies().includes(id)?'TRADED AWAY':starterReplay&&(progress.xp[id]??0)>0?'ALREADY TRAINED':'CHOOSE'}</span></button>`;}).join('')}</div><div class="evo-starter-path">ROOKIE → CHAMPION → ULTIMATE → MEGA → MASTERY MEGA</div><p>Every victory earns 2 evolution XP. Your first partner begins with four moves; more unlock as it grows.</p>${starterReplay?'<button id="evoCancelStarter">RETURN TO CURRENT PARTY</button>':''}`;
}
function masteryPanel(id:string){
 const xp=progress.xp[id]??0,path=evolutionPath(progress,id),arts=masteryArts(id,path);
 return `<section class="evo-mastery"><header><small>MASTERY MEGA · ${masteryRole(id,path)!.toUpperCase()} DISCIPLINE</small><h3>PARTNER MASTERY</h3><p>Unlock three additional powerful abilities at levels 91, 95 and 100. Original moves stay active; each mastery ability can be used once per battle.</p></header><div>${arts.map(a=>`<article data-mastery-tier="${a.tier}" data-earned="${xp>=a.xp}"><small>LV ${a.xp+1} · ${xp>=a.xp?'MASTERED':'LOCKED'}</small><b>${safe(a.name)}</b><span>${safe(a.description)}</span><i style="--mastery:${Math.min(100,100*xp/a.xp)}%"></i></article>`).join('')}</div></section>`;
}
function masteryRewards(before:Progress,after:Progress){return after.party.flatMap(id=>masteryArts(id,evolutionPath(after,id)).filter(a=>(before.xp[id]??0)<a.xp&&(after.xp[id]??0)>=a.xp).map(a=>`<p class="evo-evolved" data-mastery-earned="${a.tier}">✧ ${safe(activeName(id,stageFor(after.xp[id]!)))} mastered ${safe(a.name)}! ${safe(a.description)}.</p>`)).join('');}
function paintGrowth(){
 const id=progress.party[Math.min(slot,progress.party.length-1)]!,s=species(id)!,xp=progress.xp[id]??0,st=stageFor(xp);
 $('#evoGrowth').innerHTML=`<header><div><small>PARTNER EVOLUTION · ${progress.wins} BATTLE WINS</small><h2>${safe(activeName(id,st))}</h2><p>LV ${creatureLevel(xp)} · ${STAGES[st]} · ${earnedMoves(id,xp,evolutionPath(progress,id))} moves</p><p>HP ${makePartnerUnit(progress,id).maxHp} · ATK ${makePartnerUnit(progress,id).attack} · DEF ${makePartnerUnit(progress,id).defense}</p></div>${growthArt(id,st,'growthCurrent')}</header>${growthBar(id)}<div class="evo-growth-line">${STAGES.map((name,i)=>`<div data-earned="${i<=st}" data-current="${i===st}">${i<=st?growthArt(id,i,'growth'+i):'<div class="evo-locked-form">✦</div>'}<b>${name}</b><small>LV ${THRESHOLDS[i]!+1}–${THRESHOLDS[i+1]??100}</small></div>`).join('')}</div>${branchPanel(id)}${masteryPanel(id)}<button id="evoRaiseRookie" ${MONSTER_STARTERS.every(id=>(progress.xp[id]??0)>0||cloud.blockedSpecies().includes(id))?'hidden':''}>RAISE A NEW ROOKIE</button>`;
}
function clearTransformation(){const el=$('#evoTransformation');el.hidden=true;el.replaceChildren();delete $('#evoArena').dataset.transforming;}
function transformation(id:string,oldStage:number,newStage:number,oldPath:EvolutionPath|null|undefined=evolutionPath(progress,id),newPath:EvolutionPath|undefined=evolutionPath(progress,id)){
 const s=species(id)!;
 return `<article class="evo-transform-card" data-evolved-id="${id}" data-from="${oldStage}" data-to="${newStage}" style="--evolution-color:${palette[s.element][0]}"><small>EVOLUTION UNLOCKED</small><div class="evo-transform-forms"><div class="evo-transform-old">${evolutionArt(s,oldStage,'transformOld'+id,oldPath??undefined)}<b>${STAGES[oldStage]} · ${safe(formName(id,oldStage,oldPath??undefined))}</b></div><span class="evo-transform-arrow">➜</span><div class="evo-transform-new">${evolutionArt(s,newStage,'transformNew'+id,newPath)}<b>${STAGES[newStage]} · ${safe(formName(id,newStage,newPath))}</b></div></div><h3>${safe(formName(id,newStage,newPath))}</h3><p>${earnedMoves(id,progress.xp[id]??0,newPath)} moves unlocked · ${oldStage===newStage?'Guardian form bonded • defensive arts unlocked': 'Stats increased · Level '+creatureLevel(progress.xp[id]??0)}</p></article>`;
}
function paintUnit(u:Unit,side:'Ally'|'Rival'){
 const s=species(u.id)!;const art=$('#evo'+side+'Art');const artKey=u.id+':'+u.stage+':'+(u.path??'original');
 if(art.dataset.unit!==artKey){art.dataset.unit=artKey;art.innerHTML=evolutionArt(s,u.stage,'evo'+side,u.path);art.dataset.stage=String(u.stage);}
 $('#evo'+side+'Name').textContent=formName(u.id,u.stage,u.path);
 $('#evo'+side+'Stage').textContent=(u.level?'LV '+u.level+' · ':'')+STAGES[u.stage]+' · '+s.element.toUpperCase();
 const bar=$('#evo'+side+'HP');bar.style.width=(100*u.hp/u.maxHp)+'%';bar.style.background='linear-gradient(90deg,'+palette[s.element][1]+','+palette[s.element][0]+')';
 bar.dataset.hp=String(u.hp);art.dataset.echo=String(u.echo>0);art.dataset.burn=String(u.burn>0);if(u.echo>0&&!art.querySelector('.evo-echo-creature'))art.insertAdjacentHTML('beforeend',echoSprite(s.element));if(u.echo<=0)art.querySelector('.evo-echo-creature')?.remove();
 $('#evo'+side+'Values').textContent=u.hp+'/'+u.maxHp+' HP'+(u.shield?' · SHIELD '+u.shield:'')+(u.stagger?' · STAGGER':'')+(u.burn?' · BURN '+u.burn:'')+(u.mark?' · MARK '+u.mark:'')+(u.evade?' · EVADE':'')+(u.echo?' · ECHO '+u.echo:'');
}
function world(z:number){const el=$('#evoWorld'),wild=battleOrigin?.kind==='wild'&&z===0,scene=z+':'+(wild?'wild':'realm');if(el.dataset.zone!==scene){el.dataset.zone=scene;el.innerHTML=evolutionWorld(z,wild);}$('#evoZoneName').textContent=realm(z).toUpperCase()+' • '+String(z+1).padStart(2,'0');}
function focusMeter(value:number){$('#evoFocus').innerHTML='<small>FOCUS</small>'+Array.from({length:6},(_,i)=>`<i class="${i<value?'lit':''}"></i>`).join('')+'<b>'+value+'/6</b>';}
function setPhase(value:typeof phase){if(value!=='adventure')stopHold();if(value!=='battle'){pausePending=false;clearCombatMotion();delete $('#evoArena').dataset.combatBeat;$('#evoFx').replaceChildren();}phase=value;$('.evo-shell').dataset.evoPhase=value;$('#evoArena').dataset.phase=value;app.dataset.gameplayActive=String(value==='battle'||value==='adventure');$('#evoArena').hidden=value==='adventure'||value==='lobby'&&!scoutOpen;$('#evoJourneyHero').hidden=value!=='lobby'||needsStarter||starterReplay||onlineActive;$('#evoRivalIntent').hidden=value!=='battle';$('#evoEntry').hidden=value!=='lobby'||needsStarter||starterReplay||onlineActive;$('#evoFocus').hidden=value==='lobby';$('#evoHeading').hidden=value==='adventure'||value==='battle'||value==='paused';$('#expeditionPanel').hidden=value!=='adventure';$('#evoLobby').hidden=value!=='lobby';$('#evoBattleControls').hidden=value!=='battle'&&value!=='paused';$('#evoResult').hidden=value!=='result';button('#rpgPause').textContent=value==='paused'?'RESUME':'PAUSE';$('#evoArenaBanner').hidden=value==='battle'||value==='lobby';}
function commandReason(b:Battle,c:Command):string{
 if(phase==='paused')return 'PAUSED';if(busy)return 'RESOLVING';
 const a=b.ally[b.active]!,r=b.rival[b.enemy]!;
 if(b.outcome!=='playing')return 'BATTLE OVER';
 if(c==='bind'){if(cloud.blockedSpecies().includes(r.id))return 'TRADED AWAY';if(r.hp>r.maxHp*.35)return 'WEAKEN TO ≤35% HP';if(b.captured.includes(r.id))return 'ALREADY RECRUITED';if(b.focus<2)return 'NEED 2 FOCUS';}
 if(c==='signature'&&b.focus<3)return 'NEED 3 FOCUS';
 if(c.startsWith('move:')){const m=techniqueFor(species(a.id)!,Number(c.slice(5)) as typeof TECHNIQUE_SLOTS[number],a.path);if(a.stage<m.stage)return 'UNLOCK LV '+(THRESHOLDS[m.stage]!+1);if(b.focus<m.cost)return 'NEED '+m.cost+' FOCUS';}
 if(c.startsWith('art:')){const tier=Number(c.slice(4));if(a.stage<tier)return 'UNLOCK LV '+(THRESHOLDS[tier]!+1);if(tier===3&&a.megaUsed)return 'SPENT';if(b.focus<3+tier)return 'NEED '+(3+tier)+' FOCUS';}
 if(c.startsWith('master:')){const tier=Number(c.slice(7)),m=masteryArts(a.id,a.path).find(x=>x.tier===tier);if(!m||(a.level??1)-1<m.xp)return 'UNLOCK LV '+((m?.xp??100)+1);if((a.masterUsed??[]).includes(m.tier))return 'SPENT';if(b.focus<3+tier)return 'NEED '+(3+tier)+' FOCUS';}
 if(c.startsWith('card:')){const card=CARDS.find(x=>'card:'+x.id===c);if(card&&b.focus<card.cost)return 'NEED '+card.cost+' FOCUS';}
 if(c.startsWith('swap:')){const i=Number(c.slice(5));if(i===b.active)return 'ACTIVE';if(!b.ally[i]?.hp)return 'FAINTED';}
 return canAct(b,c)?'':'UNAVAILABLE';
}
function renderBattle(visual?:{ally:Unit;rival:Unit;roster?:Unit[];enemy?:number}){
 if(!battle)return;const b=battle,a=visual?.ally??b.ally[b.active]!,r=visual?.rival??b.rival[b.enemy]!;
 world(b.zone);paintUnit(a,'Ally');paintUnit(r,'Rival');$('#evoTurn').textContent='TURN '+String(b.turn).padStart(2,'0');focusMeter(b.focus);
 const intent=rivalIntent(b),hint=$('#evoRivalIntent');
 hint.hidden=phase!=='battle'||!intent;hint.dataset.intent=intent?.kind??'';hint.dataset.intentCommand=intent?.command??'';
 hint.textContent=busy?'RESOLVING TURN':intent?'RIVAL INTENT · '+intent.label:'';
 const field=$('#evoFieldRule');field.hidden=!b.realmRule;field.textContent=b.realmRule?REALM_RULES[b.realmRule].name+' · '+REALM_RULES[b.realmRule].hint:'';
 const signatureMastery=masteryFor(a,'signature');$('#evoSignature').dataset.mastered=String(!!signatureMastery);
 $('#evoSignature').innerHTML=safe(signatureMastery?.name??species(a.id)!.signature)+'<small>3 Focus'+(signatureMastery?' · MASTERED':'')+'</small>';button('#evoSignature').title=signatureMastery?.description??species(a.id)!.signature;
 $('#evoReserve').innerHTML=b.ally.map((u,i)=>`<button data-command="swap:${i}" class="${i===b.active?'active':''}" ${i===b.active||u.hp<=0?'disabled':''}><b>${safe(formName(u.id,u.stage,u.path))}</b><small>${u.hp}/${u.maxHp} HP</small></button>`).join('');
 $('#evoMovesTitle').textContent=STAGES[a.stage]+' · '+(a.stage===4?9+masteryArts(a.id,a.path).filter(x=>(a.level??1)-1>=x.xp).length:moveCount(a.stage))+' MOVES';
 const moves=TECHNIQUE_SLOTS.map(slot=>{const m=techniqueFor(species(a.id)!,slot,a.path),mastery=masteryFor(a,`move:${slot}`);return `<button data-command="move:${slot}" data-mastered="${!!mastery}" class="evo-tier-${m.stage}" title="${safe(mastery?.description??m.description)}"><small>${STAGES[m.stage]} · ${m.cost} FOCUS${mastery?' · MASTERED':''}</small><b>${safe(mastery?.name??m.shortName)}</b><span>${a.stage<m.stage?'LOCKED · LV '+(THRESHOLDS[m.stage]!+1):safe(mastery?.description??m.description)}</span></button>`;});
 $('#evoTierArts').innerHTML=moves.join('')+([1,2,3] as const).map(tier=>{const art=artFor(species(a.id)!,tier,a.path),unlocked=a.stage>=tier,mastery=masteryFor(a,`art:${tier}`);return `<button data-command="art:${tier}" data-mastered="${!!mastery}" class="evo-tier-${tier}" title="${safe(mastery?.description??art.description)}"><small>${STAGES[tier]} · ${art.cost} FOCUS${mastery?' · MASTERED':''}</small><b>${safe(mastery?.name??art.name.split(' · ')[1]!)}</b><span>${!unlocked?'LOCKED · LV '+(THRESHOLDS[tier]!+1):tier===3&&a.megaUsed?'SPENT THIS BATTLE':safe(mastery?.description??art.description)}</span></button>`;}).join('');
 if(a.stage===4)$('#evoTierArts').insertAdjacentHTML('beforeend',masteryArts(a.id,a.path).map(m=>{const earned=(a.level??1)-1>=m.xp,spent=(a.masterUsed??[]).includes(m.tier);return `<button data-command="master:${m.tier}" data-mastered="${earned}" class="evo-tier-4" title="${safe(m.description)}"><small>MASTERY · ${3+m.tier} FOCUS</small><b>${safe(m.name)}</b><span>${spent?'SPENT THIS BATTLE':earned?safe(m.description):'LOCKED · LV '+(m.xp+1)}</span></button>`;}).join(''));
 $('#evoDraw').textContent='DRAW '+b.pile.length+' · DISCARD '+b.discard.length;
 $('#evoHand').innerHTML=b.hand.map(id=>{const c=CARDS.find(x=>x.id===id)!;return `<button data-command="card:${id}" title="${safe(c.desc)}"><small>CARD · ${c.cost}</small><b>${safe(c.name)}</b><span>${safe(c.desc)}</span></button>`;}).join('');
 app.querySelectorAll<HTMLButtonElement>('[data-command]').forEach(el=>{
  const cmd=el.dataset.command as Command,reason=commandReason(b,cmd);
  el.disabled=!!reason;el.dataset.ready=String(!reason);
  if(!cmd.startsWith('swap:'))el.style.setProperty('--attack-element',palette[species(a.id)!.element][0]);
  const help=el.querySelector('small');if(help&&!cmd.startsWith('swap:')){help.dataset.original=help.dataset.original??help.textContent??'';help.textContent=reason||help.dataset.original;}
  el.setAttribute('aria-label',[(el.querySelector('b')?.textContent??el.childNodes[0]?.textContent??cmd).trim(),reason||help?.textContent||'Ready'].join(' · '));
 });
 const ready=Array.from(app.querySelectorAll<HTMLButtonElement>('#evoTierArts button')).filter(el=>el.dataset.ready==='true').length;
 $('#evoControlHint').textContent=busy?'Resolving turn…':phase==='paused'?'Battle paused. Resume to use moves.':ready+' techniques ready · '+b.focus+'/6 Focus · '+(r.hp<=r.maxHp*.35?'Recruit window open':'Recruit at ≤35% HP');
 const mult=advantage(species(a.id)!.element,species(r.id)!.element);
 const enemyMult=advantage(species(r.id)!.element,species(a.id)!.element);
 const matchup=(n:number)=>n>1?'STRONG':n<1?'RESISTED':'NEUTRAL',rivals=visual?.roster??b.rival,rivalIndex=visual?.enemy??b.enemy;
 $('#evoTactics').innerHTML=`<div><small>ELEMENT MATCHUP</small><b data-matchup="${matchup(mult)}">${species(a.id)!.element.toUpperCase()} → ${matchup(mult)} ×${mult.toFixed(2)}</b><span>Incoming ×${enemyMult.toFixed(2)} · ${a.speed>=r.speed?'Speed lead':'Rival speed lead'}</span></div><div><small>RIVAL PARTY · ${rivals.filter(u=>u.hp>0).length}/${rivals.length}</small><div class="evo-rival-line">${rivals.map((u,i)=>`<span data-rival-active="${i===rivalIndex}" data-rival-defeated="${u.hp<=0}">${safe(formName(u.id,u.stage,u.path))} <strong>${u.hp}/${u.maxHp}</strong></span>`).join('')}</div></div>`;
 $('#evoAlly').dataset.affinity=mult>1?'advantage':mult<1?'weak':'neutral';
}
function renderParty(){
 $('#evoCollection').textContent=Object.keys(progress.xp).length+'/60';
 $('#evoZone').innerHTML=Array.from({length:20},(_,i)=>`<option value="${i}" ${i>progress.zone?'disabled':''} ${i===zone?'selected':''}>Mission ${String(i+1).padStart(2,'0')} · ${realm(i)}${i>progress.zone?' 🔒':''}</option>`).join('');
 $('#evoParty').innerHTML=Array.from({length:3},(_,i)=>{const id=progress.party[i];if(!id)return `<button ${i>progress.party.length?'disabled':''} class="evo-empty-slot ${slot===i?'selected':''}" data-party-slot="${i}"><span>＋</span><b>EMPTY SLOT</b><small>Recruit to fill</small></button>`;const s=species(id)!,st=stageFor(progress.xp[id]??0);return `<button class="${slot===i?'selected':''}" data-party-slot="${i}">${growthArt(id,st,'party'+i)}<b>${safe(activeName(id,st))}</b><small>${STAGES[st]} · LV ${creatureLevel(progress.xp[id]!)} · ${progress.xp[id]} XP</small></button>`;}).join('');
 paintGrowth();
 button('#evoLead').disabled=slot===0||!progress.party[slot];
 button('#evoRemoveParty').disabled=!progress.party[slot]||progress.party.length<=1;
 button('#evoAddDeck').disabled=progress.deck.length>=5||!progress.cards.some(id=>!progress.deck.includes(id));
 button('#evoRemoveDeck').disabled=progress.deck.length<=4||deckSlot>=progress.deck.length;
 $('#evoDeckSelection').textContent=progress.deck.length+'/5 equipped · '+(deckSlot===progress.deck.length?'Choose an available card to add.':'Selected slot '+(deckSlot+1)+' · Choose an available card to replace.');
 $('#evoDeck').innerHTML=CARDS.map(c=>{const own=progress.cards.includes(c.id),equipped=progress.deck.includes(c.id);return `<button data-card-id="${c.id}" ${own?'':'disabled'} class="${equipped?'selected':''} ${equipped&&progress.deck[deckSlot]===c.id?'deck-slot':''}"><b>${safe(c.name)}</b><small>${own?(equipped?'EQUIPPED':'AVAILABLE'):'LOCKED'} · ${c.cost} focus</small></button>`;}).join('');
}
function renderCodex(){
 const list=ROSTER.filter(s=>(filter==='all'||filter==='owned'&&Object.hasOwn(progress.xp,s.id)||s.kind===filter)&&(!query||(s.name+' '+s.element+' '+s.role).toLowerCase().includes(query)||STAGES.some((_,i)=>(' '+formName(s.id,i,evolutionPath(progress,s.id)).toLowerCase()).includes(' '+query))));
 const count=Math.max(1,Math.ceil(list.length/9));page=Math.min(page,count-1);if(list.length&&!list.some(s=>s.id===focusId))focusId=list[0]!.id;
 $('#evoPage').textContent=(page+1)+' / '+count;
 button('#evoPrev').disabled=page===0;button('#evoNext').disabled=page>=count-1;
 $('#evoCodex').innerHTML=list.slice(page*9,page*9+9).map((s,i)=>{const owned=Object.hasOwn(progress.xp,s.id);return `<button class="evo-species ${owned?'owned':''}" data-species="${s.id}">${evolutionArt(s,preview,'codex'+i,owned?evolutionPath(progress,s.id):undefined)}<b>${safe(formName(s.id,preview,owned?evolutionPath(progress,s.id):undefined))}</b><small>${s.kind} · ${s.element}</small><span>${owned?'RECRUITED':'LOCKED'}</span></button>`;}).join('')||'<p>No matching recruits.</p>';
 renderDetail();
}
function renderDetail(){
 const s=species(focusId)??ROSTER[0]!,owned=Object.hasOwn(progress.xp,s.id),xp=progress.xp[s.id]??0,st=stageFor(xp),path=owned?evolutionPath(progress,s.id):undefined,u=owned?makePartnerUnit({...progress,xp:{...progress.xp,[s.id]:preview===st?xp:THRESHOLDS[preview]!}},s.id):makeUnit(s.id,preview);
 $('#evoDetail').innerHTML=`<div class="evo-detail-art">${evolutionArt(s,preview,'detail',path)}</div><div><small>${STAGES[preview]} PREVIEW · ${s.kind.toUpperCase()}</small><h3>${safe(formName(s.id,preview,path))}</h3><p>${s.element.toUpperCase()} · ${s.role} · ${safe(s.signature)}</p><p>HP ${u.maxHp} · ATK ${u.attack} · DEF ${u.defense} · SPD ${u.speed}</p><p>${owned?'Unlocked: '+STAGES[st]+' · '+xp+' XP':'Recruit through battle to use this character.'}</p><div class="evo-evolution-line">${STAGES.map((name,i)=>`<span class="${owned&&i<=st?'earned':''}">${name}<small>LV ${THRESHOLDS[i]!+1}–${THRESHOLDS[i+1]??100}</small><small>${safe(formName(s.id,i,path))}</small></span>`).join('')}</div><div class="evo-arts-guide"><p><b>${STAGES[preview]} arsenal: ${moveCount(preview)} moves</b></p><p><b>Rookie:</b> Strike · +1 Focus / ${safe(s.signature)} · 3 Focus</p>${TECHNIQUE_SLOTS.map(slot=>{const m=techniqueFor(s,slot,path);return `<p data-codex-move="${slot}"><b>${STAGES[m.stage]}:</b> ${safe(m.shortName)} · ${m.cost} Focus <small>${safe(m.description)}</small></p>`;}).join('')}${([1,2,3] as const).map(t=>{const a=artFor(s,t,path);return `<p><b>${STAGES[t]}:</b> ${safe(a.name.split(' · ')[1]!)} · ${a.cost} Focus <small>${safe(a.description)}</small></p>`;}).join('')}${masteryArts(s.id,path).map(m=>`<p data-codex-mastery="${m.tier}"><b>Mastery · Lv ${m.xp+1}:</b> ${safe(m.name)} · ${3+m.tier} Focus <small>${safe(m.description)} · ${owned&&xp>=m.xp?'EARNED':'LOCKED'}</small></p>`).join('')}</div><button id="evoAssign" ${!owned||progress.party.includes(s.id)?'disabled':''}>ASSIGN TO SLOT ${slot+1}</button></div>`;
}
const objectiveNames={quest:'Meet the Realm Guide',relic:'Recover the Ancient Relic',wild:'Challenge a Wild Creature',dungeon:'Conquer the Dungeon',boss:'Challenge the Realm Guardian'} as const;
function objectiveLabel(q:QuestState){const site=nextObjective(q);return !site?'Realm cleared':site==='quest'&&q.accepted?'Claim quest reward':objectiveNames[site as keyof typeof objectiveNames]??'Prepare your party';}
function renderJourneyHero(){
 const id=progress.party[0]!,s=species(id)!,xp=progress.xp[id]??0,st=stageFor(xp),q=expedition.records[zone]??initialQuest(createMap(zone)),done=[q.accepted,q.relic,q.wild,q.dungeon,q.boss,q.claimed].filter(Boolean).length;
 const backdrop=['dawn','tidal','ember','verdant','astral'][Math.floor(zone/4)]!;
 const hero=$('#evoJourneyHero');hero.style.setProperty('--partner-color',palette[s.element][0]);
 const stageTrack=STAGES.map((label,i)=>'<span data-stage-index="'+i+'" data-earned="'+(i<=st)+'" data-current="'+(i===st)+'" title="'+safe(label)+' · LV '+(THRESHOLDS[i]!+1)+'">'+['R','C','U','M','MM'][i]+'</span>').join('');
 hero.innerHTML='<img class="evo-journey-backdrop" src="/images/hero-evolution/arena-'+backdrop+'.webp" alt="" aria-hidden="true"><div class="evo-journey-copy"><small>CHAPTER '+String(zone+1).padStart(2,'0')+' · '+safe(CHAPTERS[zone]!)+'</small><strong class="evo-journey-title">'+safe(realm(zone))+'</strong><p>'+safe(objectiveLabel(q))+'</p><div class="evo-quest-pips" aria-label="'+done+' of 6 quest objectives completed">'+Array.from({length:6},(_,i)=>'<i data-done="'+(i<done)+'"></i>').join('')+'</div><small>'+done+'/6 OBJECTIVES · '+progress.wins+' WINS</small></div><div class="evo-journey-partner">'+growthArt(id,st,'journeyPartner')+'<div><b>'+safe(activeName(id,st))+'</b><small>LV '+creatureLevel(xp)+' · '+STAGES[st]+'</small>'+growthBar(id)+'<div class="evo-stage-track" aria-label="Evolution progress">'+stageTrack+'</div></div></div>';
}
function lobby(){
 const returning=phase!=='lobby';
 if(returning)scoutOpen=false;
 clearTransformation();stopWalk();battleOrigin=null;setPhase('lobby');delete $('#evoArena').dataset.effect;delete $('#evoArena').dataset.action;battle=null;busy=false;settled=false;world(zone);
 const matchup=createBattle(progress,zone);
 paintUnit(matchup.ally[matchup.active]!,'Ally');paintUnit(matchup.rival[matchup.enemy]!,'Rival');delete $('#evoAlly').dataset.affinity;$('#evoTurn').textContent='TRAINING PREVIEW';say('Choose Adventure to explore and recruit, or Start Battle for a training match.');renderParty();renderCodex();renderJourneyHero();renderStarter();button('#evoScout').setAttribute('aria-expanded',String(scoutOpen));button('#evoScout').textContent=scoutOpen?'HIDE TRAINING SCOUT':'SCOUT TRAINING RIVAL';if(needsStarter||starterReplay){$('#evoArena').hidden=true;$('#evoJourneyHero').hidden=true;$('#evoHeading').hidden=true;say('Choose your first Rookie creature to begin.');}paintCloud(cloud.status());if(!needsStarter&&cloud.status().phase==='pending')void cloud.sync();if(returning&&!needsStarter&&!starterReplay)$('#evoEntry').scrollIntoView({block:'start',behavior:'instant'});
}
function start(){
 if(phase!=='lobby'||onlineActive||needsStarter||starterReplay)return;epoch++;battleOrigin=null;battle=createBattle(progress,zone);journal=newBattleJournal(progress,expedition,zone,null);persistBattle();settled=false;busy=false;setPhase('battle');renderBattle();say('Choose your move. Elemental advantage and speed change each turn.');$('#evoArena').scrollIntoView({block:'start',behavior:'instant'});
}
function end(){
 if(!battle||settled)return;settled=true;
 setPhase('result');const b=battle,won=b.outcome==='won';
 const previous=progress,previousZone=progress.zone;const result=settle(progress,b,cloud.blockedSpecies());
 if(won){
  if(battleOrigin&&battleOrigin.kind!=='boss')result.progress.zone=progress.zone;
  progress=result.progress;save();
  if(battleOrigin){const map=createMap(battleOrigin.zone),q=expedition.records[map.zone]??initialQuest(map);expedition.records[map.zone]=completeEncounter(map,q,battleOrigin.kind,true);saveExpedition();}
 }
 clearBattle();
 button('#evoContinue').textContent=battleOrigin?'CONTINUE ADVENTURE':'RETURN TO SANCTUARY';
 $('#evoResultTitle').textContent=won?(battleOrigin?.kind==='wild'?'WILD ENCOUNTER WON':battleOrigin?.kind==='dungeon'?'DUNGEON CLEARED':'REALM CONQUERED'):'BATTLE LOST';
 $('#evoArenaBanner').textContent=won?'VICTORY':'DEFEAT';
 $('#evoRewards').innerHTML=won?`<p>+2 evolution XP for each party member.</p>${progress.zone>previousZone?`<p class="exp-reward" data-mission-unlocked="${progress.zone}">Mission ${String(progress.zone+1).padStart(2,'0')} unlocked.</p>`:''}${result.evolved.map(id=>`<p class="evo-evolved">✧ ${safe(species(id)!.name)} evolved to ${STAGES[stageFor(progress.xp[id]!)]}!</p>`).join('')}${result.recruited.map(id=>`<div class="evo-caught"><p>New partner: ${safe(formName(id,0))}</p><button data-add-recruit="${id}" ${progress.party.length>=3?'disabled':''}>ADD TO TEAM</button></div>`).join('')}${result.card?`<p>Card unlocked: ${safe(result.card)}</p>`:''}`:'<p>No progression was spent. Revise your party and cards, then retry.</p>';
 if(won&&battleOrigin){$('#evoRewards').insertAdjacentHTML('beforeend','<p class="exp-reward">Expedition '+(battleOrigin.kind==='boss'?'guardian defeated. Return to the guide for quest XP.':battleOrigin.kind+' cleared. Continue exploring the realm.')+'</p>');}
 if(won&&result.evolved.length){
  const id=result.evolved[0]!,u=makePartnerUnit(progress,id);paintUnit(u,'Ally');
  const el=$('#evoTransformation');el.innerHTML=transformation(id,stageFor(previous.xp[id]??0),u.stage);el.hidden=false;$('#evoArena').dataset.transforming='true';$('#evoArenaBanner').hidden=true;
  $('#evoRewards').insertAdjacentHTML('afterbegin',result.evolved.map(id=>`<p class="evo-evolved">${safe(activeName(id,stageFor(previous.xp[id]??0)))} → ${safe(activeName(id,stageFor(progress.xp[id]!)))}</p>`).join(''));
 }
 if(won)$('#evoRewards').insertAdjacentHTML('beforeend',masteryRewards(previous,progress));
 if(won)$('#evoRewards').insertAdjacentHTML('beforeend',result.evolved.filter(id=>canAwaken(progress,id)).map(branchPanel).join(''));
 say(b.messages.join(' '));
}
function clearCombatMotion(){for(const side of ['Ally','Rival'] as const){const el=$('#evo'+side);delete el.dataset.motion;el.style.removeProperty('--beat-duration');}}
function command(c:Command){
 if(phase!=='battle'||busy||!battle||!canAct(battle,c))return;
 if(c==='bind'&&cloud.blockedSpecies().includes(battle.rival[battle.enemy]!.id)){say('This traded creature can only return through another trade.');return;}
 const old=battle,next=resolveTurn(old,c);if(next===old)return;
 if(journal){journal.commands.push(c);persistBattle();}
 playResolvedTurn(old,next);
}
function playResolvedTurn(old:Battle,next:Battle,complete?:()=>void){
 // Rules return exact resolved actions in priority order, including counter
 // actions and automatic status ticks. Animate only real effects and update
 // HP at the contact frame, never at an arbitrary button press.
 busy=true;const current=++epoch;battle=next;
 const arena=$('#evoArena'),fx=$('#evoFx');
 clearCombatMotion();fx.replaceChildren();
 const beats=(next.visualBeats??[]).map(beat=>({beat,recipe:choreographyFor(beat)}));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const total=beats.reduce((sum,x)=>sum+x.recipe.duration,0),scale=reduced?.28:Math.min(1,1440/Math.max(1,total));
 renderBattle({ally:old.ally[old.active]!,rival:old.rival[old.enemy]!,roster:old.rival,enemy:old.enemy});
 $('#evoTurn').textContent='TURN '+String(old.turn).padStart(2,'0');focusMeter(old.focus);
 let start=0;
 const run=(delay:number,fn:()=>void)=>{if(delay===0){if(current===epoch)fn();}else window.setTimeout(()=>{if(current===epoch)fn();},delay);};
 for(const [index,{beat,recipe}] of beats.entries()){
  const duration=Math.max(30,Math.round(recipe.duration*scale)),impact=Math.max(12,Math.round(recipe.impact*scale));
  const group=document.createElement('div');group.className='evo-beat';group.dataset.actor=beat.actor;group.dataset.motion=recipe.motion;group.dataset.beat=String(index);group.dataset.target=recipe.target;
  group.dataset.effect=recipe.mega?'mega':beat.command==='bind'?'bind':beat.actor==='rival'?'enemy-hit':recipe.element;if(beat.command.startsWith('move:'))group.dataset.technique=beat.command.slice(5);
  group.style.setProperty('--start',start+'ms');group.style.setProperty('--duration',duration+'ms');group.style.setProperty('--impact',impact+'ms');group.style.setProperty('--beat-color',palette[recipe.element][0]);
  group.innerHTML=choreographedFx(recipe,beat.actor);
  const label=document.createElement('div');label.className='evo-beat-label';const category=document.createElement('small');category.textContent=beat.actor==='ally'?'Your party':'Rival';const title=document.createElement('b');title.textContent=recipe.name;label.append(category,title);group.append(label);
  for(const side of ['ally','rival'] as const){
   const before=beat.before[side],after=beat.after[side];if(before.id!==after.id)continue;
   const delta=after.hp-before.hp,shield=after.shield-before.shield;
   if(delta!==0&&!(beat.command==='bind'&&side==='rival')){
    const num=document.createElement('b');num.className='evo-damage'+(delta>0?' heal':'');num.dataset.target=side;num.textContent=(delta>0?'+':'−')+Math.abs(delta);group.append(num);
   }
   if((delta!==0||shield>0)&&beat.command!=='bind'){
    const ring=document.createElement('i');ring.className='ch-impact';ring.dataset.target=side;ring.dataset.kind=delta>0?'heal':delta<0?'hit':'shield';group.append(ring);
   }
  }
  fx.append(group);
  const actor=$('#evo'+(beat.actor==='ally'?'Ally':'Rival'));
  run(start,()=>{
   clearCombatMotion();actor.style.setProperty('--beat-duration',duration+'ms');actor.dataset.motion=recipe.motion;arena.dataset.combatBeat=String(index);
  });
  run(start+impact,()=>{
   for(const side of ['ally','rival'] as const){
    const el=$('#evo'+(side==='ally'?'Ally':'Rival'));const before=beat.before[side],after=beat.after[side];paintUnit(after,side==='ally'?'Ally':'Rival');
    if(side!==beat.actor&&before.id===after.id&&after.hp<before.hp&&beat.command!=='bind'){
     el.style.setProperty('--beat-duration',Math.max(30,duration-impact)+'ms');el.dataset.motion='recoil';
    }
   }
   focusMeter(beat.after.focus);say(beat.messages.join(' '));
  });
  start+=duration;
 }
 run(start+35,()=>{
  busy=false;fx.replaceChildren();clearCombatMotion();delete arena.dataset.combatBeat;
  say(next.messages.join(' '));if(complete)complete();else if(next.outcome!=='playing')end();else if(pausePending)pauseBattle();else renderBattle();
 });
}
app.addEventListener('click',e=>{
 const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button');if(!b||b.disabled)return;
 if(b.dataset.awaken&&['lobby','result','adventure'].includes(phase)&&!onlineActive){
   const id=b.dataset.awaken;if(!canAwaken(progress,id))return;
   if(b.dataset.confirm!=='yes'){b.dataset.confirm='yes';b.textContent='CONFIRM PERMANENT BOND';return;}
   const old=stageFor(progress.xp[id]!);progress=awakenGuardian(progress,id);save();
   if(phase==='result'){const u=makePartnerUnit(progress,id);paintUnit(u,'Ally');const el=$('#evoTransformation');el.innerHTML=transformation(id,old,old,null,'guardian');el.hidden=false;$('#evoArena').dataset.transforming='true';$('#evoArenaBanner').hidden=true;b.closest('.evo-branch')?.remove();}
   else if(phase==='adventure')paintAdventure();else lobby();
   say(activeName(id,old)+' has awakened. New Guardian arts are ready for your next battle.');return;
 }
 if(phase==='adventure'&&worldMap&&currentSite(worldMap,quest())==='camp'&&['campAssign','campRemove','campEquip','campUnequip'].includes(b.id)){
  let next=progress;
  if(b.id==='campAssign')next=changePartySlot(progress,Number($<HTMLSelectElement>('#campPartySlot').value),$<HTMLSelectElement>('#campReserveSelect').value,cloud.blockedSpecies());
  if(b.id==='campRemove')next=removePartySlot(progress,Number($<HTMLSelectElement>('#campPartySlot').value));
  if(b.id==='campEquip')next=changeDeckSlot(progress,Number($<HTMLSelectElement>('#campDeckSlot').value),$<HTMLSelectElement>('#campCardSelect').value);
  if(b.id==='campUnequip')next=removeDeckSlot(progress,Number($<HTMLSelectElement>('#campDeckSlot').value));
  if(next===progress){say('Choose a valid owned partner or unlocked card first.');return;}
  progress=next;slot=Math.min(slot,progress.party.length-1);save();paintAdventure();say('Field loadout saved. Your next encounter uses the updated party and cards.');return;
 }
 if(phase==='adventure'&&worldMap&&b.dataset.campLead){
  if(currentSite(worldMap,quest())!=='camp')return;const next=chooseLead(progress,b.dataset.campLead);if(next===progress)return;progress=next;slot=0;save();paintAdventure();say(activeName(progress.party[0]!,stageFor(progress.xp[progress.party[0]!]??0))+' now leads the party.');return;
 }
 if(phase==='adventure'&&worldMap&&b.id==='expSecretTrack'&&quest().claimed){const t=secretPoint(worldMap);stopHold();walkAdventure(t.x,t.y);return;}
 if(phase==='adventure'&&worldMap&&b.dataset.hunt){
  const rank=Number(b.dataset.hunt) as HuntRank;if(![1,2,3,4].includes(rank))return;
  const target=rank===4?secretTarget(progress,worldMap.zone,quest()):habitatTargets(progress,worldMap.zone,quest()).find(t=>t.rank===rank);if(!target||cloud.blockedSpecies().includes(target.id))return;
  const encounter=habitatBattle(progress,worldMap,quest(),rank);if(!encounter)return;
  stopWalk();beginExpeditionBattle(encounter,'wild',rank);return;
 }
 const c=b.dataset.command as Command|undefined;if(c){command(c);return;}
 if(phase==='lobby'){
  if(b.id==='evoRaiseRookie'&&!needsStarter){starterReplay=true;lobby();return;}
  if(b.id==='evoCancelStarter'&&starterReplay){starterReplay=false;lobby();return;}
  if(b.dataset.starter&&(needsStarter||starterReplay)){
   if(cloud.status().phase==='syncing'){say('Checking your existing account save. Try again in a moment.');return;}
   const id=b.dataset.starter;if(!MONSTER_STARTERS.some(x=>x===id)||starterReplay&&((progress.xp[id]??0)>0||cloud.blockedSpecies().includes(id)))return;
   if(needsStarter)progress=chooseStarter(id);else progress={...progress,xp:{...progress.xp,[id]:0},party:[id]};
   needsStarter=false;starterReplay=false;slot=0;zone=0;focusId=progress.party[0]!;save();lobby();say('Your Rookie is ready. Win battles to unlock its next form.');$('.evo-entry').scrollIntoView({block:'start',behavior:'instant'});return;
  }
  if(needsStarter||starterReplay)return;
  if(b.id==='evoLead'||b.id==='evoRemoveParty'){const next=b.id==='evoLead'?chooseLead(progress,progress.party[slot]??''):removePartySlot(progress,slot);if(next===progress)return;progress=next;slot=0;focusId=progress.party[0]!;save();lobby();say(b.id==='evoLead'?'Selected partner now leads your team.':'Partner moved to your reserve collection.');return;}
  if(b.id==='evoAddDeck'){deckSlot=progress.deck.length;renderParty();say('Select an available card to equip in the fifth slot.');return;}
  if(b.id==='evoRemoveDeck'){const next=removeDeckSlot(progress,deckSlot);if(next===progress)return;progress=next;deckSlot=Math.min(deckSlot,progress.deck.length-1);save();renderParty();say('Card removed from the deck, not your collection.');return;}
  if(b.dataset.partySlot!==undefined){slot=Number(b.dataset.partySlot);focusId=progress.party[slot]??progress.party[0]!;lobby();return;}
  if(b.dataset.species){focusId=b.dataset.species;renderDetail();return;}
  if(b.dataset.cardId){const id=b.dataset.cardId;if(!progress.cards.includes(id))return;if(progress.deck.includes(id)){deckSlot=progress.deck.indexOf(id);renderParty();say('Choose an available card to replace deck slot '+(deckSlot+1)+'.');return;}const next=changeDeckSlot(progress,deckSlot,id);if(next===progress)return;progress=next;save();renderParty();say('Power deck updated.');return;}
  if(b.id==='evoAssign'&&Object.hasOwn(progress.xp,focusId)&&!progress.party.includes(focusId)){const next=changePartySlot(progress,slot,focusId,cloud.blockedSpecies());if(next===progress)return;progress=next;save();lobby();say(species(focusId)!.name+' assigned.');}
 }
});
function saveExpedition(){try{localStorage.setItem(worldKey,JSON.stringify(expedition));cloud.note();}catch{say('Adventure progress is available in this session, but storage is unavailable.');}}
function stopWalk(){clearInterval(walkTimer);walkTimer=0;}
function stopHold(){clearTimeout(holdDelay);clearInterval(holdRepeat);holdDelay=holdRepeat=0;if(heldButton&&holdPointer!==null&&heldButton.hasPointerCapture?.(holdPointer))heldButton.releasePointerCapture(holdPointer);holdPointer=null;}

function quest():QuestState{if(!worldMap)throw Error('No realm');return expedition.records[worldMap.zone]??initialQuest(worldMap);}
const siteName={camp:'EXPEDITION CAMP',quest:'REALM GUIDE',relic:'ANCIENT RELIC',wild:'WILD ENCOUNTER',dungeon:'DUNGEON GATE',boss:'GUARDIAN PORTAL'};
function paintAdventure(){
 if(!worldMap)return;const map=worldMap,q=quest(),site=currentSite(map,q);
 const picked=species(progress.party[0]!)!,stage=stageFor(progress.xp[picked.id]??0),path=evolutionPath(progress,picked.id),mapKey=map.zone+':'+picked.id+':'+stage+(path?':'+path:'');
 if($('#expMap').dataset.partner!==mapKey){$('#expMap').innerHTML=expeditionArt(map,picked,stage,path);$('#expMap').dataset.partner=mapKey;}
 const partnerKey=mapKey+':'+progress.xp[picked.id]+':'+progress.party.length;if($('#expPartner').dataset.partner!==partnerKey){$('#expPartner').dataset.partner=partnerKey;$('#expPartner').innerHTML='<b>'+safe(activeName(picked.id,stage))+'</b><small>'+STAGES[stage]+' · LV '+creatureLevel(progress.xp[picked.id]??0)+' · '+earnedMoves(picked.id,progress.xp[picked.id]??0,path)+' moves · '+progress.party.length+'/3 partners</small>'+growthBar(picked.id)+(canAwaken(progress,picked.id)?branchPanel(picked.id):'');}
 const objective=nextObjective(q),target=objective?map.sites[objective]:null,route=target?pathTo(map,q,target):[];
 $('#expNextObjective').textContent=objectiveLabel(q);
 const nextRealm=!objective&&map.zone<progress.zone&&map.zone<19;
 $('#expDistance').textContent=target?(route.length?route.length+(route.length===1?' step':' steps')+' to objective':'You are at the objective'):nextRealm?'Chapter '+String(map.zone+2).padStart(2,'0')+' is unlocked':'Explore this realm or hunt rare creatures';
 button('#expTrack').textContent=nextRealm?'NEXT CHAPTER':'TRACK';
 button('#expTrack').disabled=target?route.length===0:!nextRealm;
 const mapEl=$('#expMap');
 mapEl.querySelectorAll('[data-world-x][data-route]').forEach(el=>el.removeAttribute('data-route'));
 let tx=q.x,ty=q.y;
 for(const d of route){if(d==='up')ty--;else if(d==='down')ty++;else if(d==='left')tx--;else tx++;mapEl.querySelector('[data-world-x="'+tx+'"][data-world-y="'+ty+'"]')?.setAttribute('data-route','true');}
 mapEl.querySelectorAll('[data-site-icon]').forEach(el=>el.setAttribute('data-objective',String(el.getAttribute('data-site-icon')===objective)));
 const player=$('#expeditionPlayer');player.setAttribute('transform','translate('+(q.x*50+25)+' '+(q.y*50+30)+')');player.dataset.x=String(q.x);player.dataset.y=String(q.y);
 for(const name of ['quest','relic','wild','dungeon','boss'] as const){
  const done=name==='quest'?q.claimed:q[name];const marker=app.querySelector('[data-site-icon="'+name+'"]');marker?.querySelectorAll('.exp-site-done').forEach(el=>el.setAttribute('visibility',done?'visible':'hidden'));marker?.setAttribute('data-cleared',String(done));
 }
 $('#expTitle').textContent=map.name+' · '+String(map.zone+1).padStart(2,'0')+' · '+CHAPTERS[map.zone];
 const secret=$('#expSecret'),point=secretPoint(map),inside=atSecret(map,q),secretCreature=secretTarget(progress,map.zone,q),secretSpecies=species(secretCreature.id)!;
 secret.hidden=!q.claimed;
 if(q.claimed){const steps=pathTo(map,q,point).length;secret.innerHTML=inside?'<header><small>SECRET SANCTUM · '+REALM_RULES[realmRule(map.zone)].name+'</small><h3>Hidden guardian encounter</h3><p>'+safe(REALM_RULES[realmRule(map.zone)].hint)+'</p></header><div class="exp-hunt-grid"><article>'+evolutionArt(secretSpecies,Math.min(4,Math.max(...progress.party.map(id=>stageFor(progress.xp[id]??0)))),'secret-hunt')+'<b>'+safe(secretSpecies.name)+'</b><span>'+secretSpecies.element.toUpperCase()+' · '+(secretCreature.owned?'RECRUITED':'UNDISCOVERED')+'</span><button data-hunt="4" '+(cloud.blockedSpecies().includes(secretCreature.id)?'disabled':'')+'>ENTER SANCTUM</button></article></div>':'<header><small>NEW SECRET TRAIL</small><h3>Hidden sanctum discovered</h3><p>'+steps+' steps from your current position. A rare guardian awaits off the main quest road.</p><button id="expSecretTrack">FOLLOW SECRET TRAIL</button></header>';}
 mapEl.querySelectorAll('[data-secret]').forEach(x=>x.removeAttribute('data-secret'));
 if(q.claimed)mapEl.querySelector('[data-world-x="'+point.x+'"][data-world-y="'+point.y+'"]')?.setAttribute('data-secret','true');
 const habitat=$('#expHabitat'),camp=$('#expCamp');
 habitat.hidden=site!=='wild';camp.hidden=site!=='camp';
 if(!habitat.hidden){
  const targets=habitatTargets(progress,map.zone,q),blocked=cloud.blockedSpecies();
  habitat.innerHTML=`<header><small>REGION BESTIARY · ${CHAPTERS[map.zone]}</small><h3>TRACK RARE PARTNERS</h3><p>Return as your quest advances to find three new encounters. Recruit deliberately before defeating the creature.</p></header><div class="exp-hunt-grid">${targets.map(t=>{const s=species(t.id)!,locked=!t.available||blocked.includes(t.id);return `<article>${evolutionArt(s,0,'hunt'+t.rank)}<small>${t.label.toUpperCase()}</small><b>${safe(formName(t.id,0))}</b><span>${s.element.toUpperCase()} · ${t.owned?'RECRUITED':'UNDISCOVERED'}</span><span>${['+1 starting Focus','Elite barrier','Barrier + spirit echo'][t.rank-1]}</span><button data-hunt="${t.rank}" ${locked?'disabled':''}>${blocked.includes(t.id)?'TRADED AWAY':t.available?'TRACK & BATTLE':t.condition}</button></article>`;}).join('')}</div>`;
 }
 if(!camp.hidden){
  const reserve=ROSTER.filter(s=>Object.hasOwn(progress.xp,s.id)&&!progress.party.includes(s.id)&&!cloud.blockedSpecies().includes(s.id));
  const available=CARDS.filter(c=>progress.cards.includes(c.id)&&!progress.deck.includes(c.id));
  campSlotIndex=Math.min(campSlotIndex,Math.min(2,progress.party.length));campDeckIndex=Math.min(campDeckIndex,Math.min(4,progress.deck.length));
  camp.innerHTML=`<header><small>FIELD CAMP · ${CHAPTERS[map.zone]}</small><h3>PREPARE YOUR TEAM</h3><p>Pick the lead, rotate trained recruits and build your power deck without leaving the expedition.</p></header><div class="exp-camp-grid">${progress.party.map(id=>{const s=species(id)!,u=makePartnerUnit(progress,id);return `<button data-camp-lead="${id}" ${id===progress.party[0]?'disabled':''}>${growthArt(id,u.stage,'camp'+id)}<b>${safe(activeName(id,u.stage))}</b><small>LV ${u.level} · ${s.element.toUpperCase()}</small><span>${id===progress.party[0]?'CURRENT LEAD':'SET AS LEAD'}</span></button>`;}).join('')}</div>
  <section class="exp-camp-loadout"><h4>FIELD RESERVES · ${reserve.length} AVAILABLE</h4><label>Party slot<select id="campPartySlot">${Array.from({length:Math.min(3,progress.party.length+1)},(_,i)=>`<option value="${i}" ${i===campSlotIndex?'selected':''}>${i+1} · ${progress.party[i]?safe(activeName(progress.party[i]!,stageFor(progress.xp[progress.party[i]!]??0))):'Empty slot'}</option>`).join('')}</select></label><label>Reserve partner<select id="campReserveSelect">${reserve.map(s=>`<option value="${s.id}">${safe(activeName(s.id,stageFor(progress.xp[s.id]!)))} · LV ${creatureLevel(progress.xp[s.id]!)} · ${s.element.toUpperCase()}</option>`).join('')||'<option value="">No spare partners yet</option>'}</select></label><div><button id="campAssign" ${reserve.length?'':'disabled'}>ASSIGN TO SLOT</button><button id="campRemove" ${progress.party.length>1&&campSlotIndex<progress.party.length?'':'disabled'}>MOVE TO RESERVE</button></div></section>
  <section class="exp-camp-loadout"><h4>POWER DECK · ${progress.deck.length}/5</h4><label>Deck slot<select id="campDeckSlot">${Array.from({length:Math.min(5,progress.deck.length+1)},(_,i)=>`<option value="${i}" ${i===campDeckIndex?'selected':''}>${i+1} · ${CARDS.find(c=>c.id===progress.deck[i])?.name??'Empty slot'}</option>`).join('')}</select></label><label>Unlocked card<select id="campCardSelect">${available.map(c=>`<option value="${c.id}">${c.name} · ${c.cost} Focus</option>`).join('')||'<option value="">All unlocked cards equipped</option>'}</select></label><div><button id="campEquip" ${available.length?'':'disabled'}>EQUIP CARD</button><button id="campUnequip" ${progress.deck.length>4&&campDeckIndex<progress.deck.length?'':'disabled'}>REMOVE CARD</button></div></section>${masteryPanel(picked.id)}`;
  $<HTMLSelectElement>('#campPartySlot').onchange=e=>{campSlotIndex=Number((e.target as HTMLSelectElement).value);button('#campRemove').disabled=progress.party.length<=1||campSlotIndex>=progress.party.length;};
  $<HTMLSelectElement>('#campDeckSlot').onchange=e=>{campDeckIndex=Number((e.target as HTMLSelectElement).value);button('#campUnequip').disabled=progress.deck.length<=4||campDeckIndex>=progress.deck.length;};

 }
 $('#expLocation').textContent=inside?'HIDDEN SANCTUM':site?siteName[site]:'WILDERNESS';
 $('#expHint').textContent=site==='quest'?(q.boss&&!q.claimed?'Claim your reward':q.accepted?'Your quest is active':'Accept the realm quest'):site==='relic'?(q.relic?'Relic secured':'Recover the relic'):site&&['wild','dungeon','boss'].includes(site)?(eligible(site,q)?'Ready to challenge':'Complete prior objectives or already cleared'):'Move toward the next objective.';
 button('#expInteract').disabled=!site;
 button('#expInteract').textContent=site==='camp'?'MANAGE TEAM':site==='quest'?(q.boss&&!q.claimed?'CLAIM QUEST XP':'TALK TO GUIDE'):site==='relic'?'COLLECT RELIC':site==='wild'?(q.wild?'SEARCH FOR WILD CREATURE':'ENTER WILD BATTLE'):site==='dungeon'?'ENTER DUNGEON':site==='boss'?'CHALLENGE GUARDIAN':'MOVE TO A LANDMARK';
 const tasks=[['Meet the guide',q.accepted],['Recover ancient relic',q.relic],['Defeat wild creature',q.wild],['Clear the dungeon',q.dungeon],['Defeat realm guardian',q.boss],['Return for quest XP',q.claimed]] as const;
 $('#expQuest').innerHTML='<h3>REALM QUEST</h3>'+tasks.map(([label,done])=>`<div data-task-complete="${done}"><b>${done?'✓':'○'}</b><span>${label}</span></div>`).join('');
}
function openAdventure(z=zone){
 stopHold();
 if(needsStarter||starterReplay)return;clearTransformation();stopWalk();epoch++;battle=null;busy=false;settled=false;battleOrigin=null;
 $('#evoQuestTransform')?.remove();const chosen=Math.max(0,Math.min(progress.zone,z));zone=chosen;worldMap=createMap(chosen);
 if(!expedition.records[chosen])expedition.records[chosen]=initialQuest(worldMap);
 setPhase('adventure');$('#evoFx').replaceChildren();
 $('#expZone').innerHTML=Array.from({length:20},(_,i)=>`<option value="${i}" ${i>progress.zone?'disabled':''} ${i===chosen?'selected':''}>${String(i+1).padStart(2,'0')} · ${REALMS[Math.floor(i/4)]}${i>progress.zone?' 🔒':''}</option>`).join('');
 paintAdventure();saveExpedition();say('Explore the realm. Speak to the guide to begin your quest.');$('#expeditionPanel').scrollIntoView({block:'start',behavior:'instant'});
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
 if(phase!=='adventure'||!worldMap)return;stopHold();stopWalk();const q=quest(),site=currentSite(worldMap,q);
 if(atSecret(worldMap,q)){say('Challenge the hidden sanctum guardian.');$('#expSecret').scrollIntoView({block:'start',behavior:'instant'});return;}
 if(site==='camp'){say('Your field camp is ready. Manage your party and cards.');$('#expCamp').scrollIntoView({block:'start',behavior:'instant'});return;}
 if(site==='wild'&&q.wild){say('Choose an available tracked creature to challenge.');$('#expHabitat').scrollIntoView({block:'start',behavior:'instant'});return;}
 const r=interact(worldMap,q);
 if(r.claim){const before=progress;const reward=claimQuestXP(progress,worldMap.zone);progress=reward.next;save();const mastered=masteryRewards(before,progress);if(reward.evolved.length||mastered){say(r.message+' '+reward.evolved.map(id=>species(id)!.name+' evolved!').join(' ')+(mastered?' New mastery enhancement unlocked.':''));$('#expQuest').insertAdjacentHTML('afterend','<section id="evoQuestTransform">'+reward.evolved.map(id=>transformation(id,stageFor(before.xp[id]??0),stageFor(progress.xp[id]!))).join('')+mastered+'<button id="evoQuestDone">CONTINUE EXPLORING</button></section>');button('#evoQuestDone').onclick=()=>$('#evoQuestTransform').remove();$('#evoQuestTransform').scrollIntoView({block:'center',behavior:'instant'});}else say(reward.already?'Quest reward already claimed.':r.message);}
 else say(r.message);
 if(r.state!==q){expedition.records[worldMap.zone]=r.state;paintAdventure();saveExpedition();}
 if(r.encounter)beginExpeditionBattle(expeditionBattle(progress,worldMap.zone,r.encounter),r.encounter);
}
function beginExpeditionBattle(encounter:Battle,kind:Encounter,rank?:HuntRank){
 if(!worldMap||phase!=='adventure')return;
 battleOrigin={zone:worldMap.zone,kind,...(rank===undefined?{}:{rank})};battle=encounter;journal=newBattleJournal(progress,expedition,worldMap.zone,battleOrigin);persistBattle();settled=false;busy=false;epoch++;setPhase('battle');renderBattle();say(battle.messages.join(' '));$('#evoArena').scrollIntoView({block:'start',behavior:'instant'});
}
button('#expOpen').onclick=()=>openAdventure();
button('#expTrack').onclick=()=>{if(phase!=='adventure'||!worldMap)return;const objective=nextObjective(quest());if(!objective){if(worldMap.zone<progress.zone&&worldMap.zone<19)openAdventure(worldMap.zone+1);return;}const t=worldMap.sites[objective];stopHold();walkAdventure(t.x,t.y);};
button('#evoGrowthShortcut').onclick=()=>{if(phase!=='lobby'||needsStarter||starterReplay||onlineActive)return;slot=0;paintGrowth();$<HTMLDetailsElement>('#evoCampDetails').open=true;$('#evoGrowth').scrollIntoView({block:'start',behavior:'instant'});};
button('#evoScout').onclick=()=>{if(phase!=='lobby'||needsStarter||starterReplay||onlineActive)return;scoutOpen=!scoutOpen;$('#evoArena').hidden=!scoutOpen;button('#evoScout').setAttribute('aria-expanded',String(scoutOpen));button('#evoScout').textContent=scoutOpen?'HIDE TRAINING SCOUT':'SCOUT TRAINING RIVAL';if(scoutOpen)$('#evoArena').scrollIntoView({block:'nearest'});};
button('#expExit').onclick=()=>{stopWalk();lobby();say('Returned to your party. Realm progress saved.');};
button('#expInteract').onclick=interactAdventure;
$<HTMLSelectElement>('#expZone').onchange=e=>openAdventure(Number((e.target as HTMLSelectElement).value));
app.querySelectorAll<HTMLButtonElement>('[data-world-move]').forEach(b=>{
 b.onpointerdown=e=>{if(phase!=='adventure'||!e.isPrimary||e.button!==0)return;stopHold();stopWalk();heldButton=b;heldMoved=false;holdPointer=e.pointerId;try{b.setPointerCapture(e.pointerId);}catch{};holdDelay=window.setTimeout(()=>{if(phase!=='adventure'||holdPointer!==e.pointerId)return;heldMoved=true;const repeat=()=>{if(phase!=='adventure'||!stepAdventure(b.dataset.worldMove as Direction))stopHold();};repeat();if(holdPointer!==null)holdRepeat=window.setInterval(repeat,160);},260);};
 b.onpointerup=()=>stopHold();b.onpointercancel=()=>{heldMoved=true;stopHold();};b.onlostpointercapture=()=>stopHold();
 b.onclick=()=>{if(heldButton===b&&heldMoved){heldMoved=false;return;}stopWalk();stepAdventure(b.dataset.worldMove as Direction);};
});
window.addEventListener('blur',stopHold);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopHold();});
$('#expMap').addEventListener('click',e=>{const tile=(e.target as Element).closest<SVGRectElement>('[data-world-x]');if(tile&&phase==='adventure'){stopHold();stopWalk();if(tile.dataset.walkable==='false'){say('That terrain blocks the path. Follow the marked trail.');return;}walkAdventure(Number(tile.dataset.worldX),Number(tile.dataset.worldY));}});
window.addEventListener('keydown',e=>{if(phase!=='adventure'||e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof Element&&e.target.closest('input,select,textarea')))return;const d:Record<string,Direction>={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'};if(d[e.key]){e.preventDefault();stopWalk();stepAdventure(d[e.key]!);}else if(e.key==='e'&&!e.repeat){e.preventDefault();interactAdventure();}});
button('#start').onclick=start;
function pauseBattle(){if(journal){journal.paused=true;persistBattle();}setPhase('paused');$('#evoArenaBanner').textContent='PAUSED';renderBattle();say('Paused. Resume to continue.');}
button('#rpgPause').onclick=()=>{
 if(phase==='battle'&&busy){pausePending=!pausePending;button('#rpgPause').textContent=pausePending?'PAUSE QUEUED · CANCEL':'PAUSE';if(journal){journal.paused=pausePending;persistBattle();}say(pausePending?'Pausing after the current resolved turn.':'Pause cancelled.');return;}
 if(phase==='battle')pauseBattle();else if(phase==='paused'){if(journal){journal.paused=false;persistBattle();}setPhase('battle');renderBattle();say('Battle resumed.');}
};
button('#rpgExit').onclick=()=>{if(phase!=='battle'&&phase!=='paused')return;epoch++;clearBattle();$('#evoFx').replaceChildren();if(battleOrigin){const z=battleOrigin.zone;openAdventure(z);say('Encounter abandoned. Nothing earned or spent.');}else{lobby();say('Battle abandoned. Nothing earned or spent.');}};
$('#evoRewards').addEventListener('click',e=>{const add=(e.target as Element).closest<HTMLButtonElement>('[data-add-recruit]');const id=add?.dataset.addRecruit;if(!add||!id||phase!=='result'||battle?.outcome!=='won'||!battle.captured.includes(id)||!Object.hasOwn(progress.xp,id)||progress.party.includes(id)||progress.party.length>=3)return;progress={...progress,party:[...progress.party,id]};save();add.textContent='ON YOUR TEAM';add.disabled=true;if(progress.party.length>=3)$('#evoRewards').querySelectorAll<HTMLButtonElement>('[data-add-recruit]').forEach(b=>b.disabled=true);say(formName(id,0)+' joined your active team.');});
button('#evoContinue').onclick=()=>{if(battleOrigin){const z=battleOrigin.zone;openAdventure(z);say('Returned to the realm. Explore your next objective.');}else{zone=recommendedZone(progress);lobby();say('Your legend continues.');}};
button('#evoPrev').onclick=()=>{page=Math.max(0,page-1);renderCodex();};button('#evoNext').onclick=()=>{page++;renderCodex();};
$<HTMLSelectElement>('#evoZone').onchange=e=>{zone=Math.min(progress.zone,Number((e.target as HTMLSelectElement).value));lobby();};
$<HTMLSelectElement>('#evoFilter').onchange=e=>{filter=(e.target as HTMLSelectElement).value;page=0;renderCodex();};
$<HTMLInputElement>('#evoSearch').oninput=e=>{query=(e.target as HTMLInputElement).value.trim().toLowerCase();page=0;renderCodex();};
$<HTMLSelectElement>('#evoPreviewStage').onchange=e=>{preview=Number((e.target as HTMLSelectElement).value);renderCodex();};
function paintCloud(status:EvolutionCloudStatus){
 $('#evoCloudStatus').textContent=status.reason;$('#evoCloud').dataset.state=status.phase;
 button('#evoCloudSync').hidden=account==='guest';button('#evoCloudSync').disabled=status.phase==='syncing';
 button('#evoCloudRestore').hidden=!status.canRestore||status.phase!=='conflict';button('#evoCloudBackup').hidden=!status.hasBackup;
}
const cloud=createEvolutionCloud({account,owner:verifiedAccount,storage:localStorage,current:()=>({progress,expedition}),canApply:()=>phase==='lobby'&&(!onlineActive||(onlineMode==='trade'||onlineMode==='trained')),canSave:()=>!needsStarter,
 apply:s=>{const migrated=upgradeLevelCurve(s.progress);let previous:string|null=null,previousWorld:string|null=null;try{
  previous=localStorage.getItem(key);previousWorld=localStorage.getItem(worldKey);
  localStorage.setItem(key,JSON.stringify(migrated));localStorage.setItem(worldKey,JSON.stringify(s.expedition));
 }catch{try{if(previous===null)localStorage.removeItem(key);else localStorage.setItem(key,previous);if(previousWorld===null)localStorage.removeItem(worldKey);else localStorage.setItem(worldKey,previousWorld);}catch{}return false;}
 progress=migrated;needsStarter=false;expedition=s.expedition;zone=recommendedZone(progress);if(onlineActive){renderParty();renderCodex();}else {clearBattle();lobby();}return true;},
 send:syncEvolutionAccount,changed:paintCloud});
button('#evoCloudSync').onclick=()=>void cloud.sync();
button('#evoCloudRestore').onclick=()=>{if(confirm('Restore your Rich ID cloud adventure? Your current device copy will be backed up.'))void cloud.restore();};
button('#evoCloudBackup').onclick=()=>{const raw=cloud.backup();if(!raw)return;const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='evolution-device-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const unsubscribe=subscribeAuth(s=>{if(s.ready&&((s.user?.id??'guest')!==localAccount||verifiedAccount()!==account)){epoch++;cloud.dispose();location.reload();}});
window.addEventListener('online',()=>{if(phase==='lobby')void cloud.sync();});
window.addEventListener('pagehide',()=>{pageClosing=true;epoch++;stopHold();stopWalk();cloud.dispose();unsubscribe();},{once:true});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
const online=mountEvolutionOnline($('#evoOnline'),{getProgress:()=>progress,onEnter:kind=>{
 onlineActive=true;onlineMode=kind;$('#evoJourneyHero').hidden=true;$('#evoEntry').hidden=true;$('#evoArena').hidden=true;$('#evoHeading').hidden=true;$('#evoCampaign').hidden=true;
 app.dataset.gameplayActive=String(kind!=='trade');$('#evoOnline').scrollIntoView({block:'start',behavior:'instant'});
},onExit:()=>{if(!onlineActive)return;onlineActive=false;onlineMode=null;if(pageClosing)return;$('#evoCampaign').hidden=false;lobby();restoreJournal();paintCloud(cloud.status());},
 beforeTrade:async()=>{await cloud.sync();return cloud.status().phase==='saved';},
 onTradeComplete:async()=>{await cloud.sync();return cloud.status().phase==='saved';}});
window.addEventListener('pagehide',()=>online.destroy(),{once:true});
function restoreJournal(){
 if(needsStarter||onlineActive)return false;
 let raw:unknown;try{raw=JSON.parse(localStorage.getItem(battleKey)||'null');}catch{return false;}
 if(!raw)return false;
 const resumed=recoverBattle(raw,progress,expedition,cloud.blockedSpecies());
 if(!resumed){clearBattle();say('An older battle could not be resumed; saved creature progress is safe.');return false;}
 journal=resumed.journal;battle=resumed.battle;battleOrigin=journal.origin;zone=journal.zone;busy=false;settled=false;if(battleOrigin)worldMap=createMap(battleOrigin.zone);epoch++;
 if(battle.outcome!=='playing'){end();return true;}
 setPhase(journal.paused?'paused':'battle');renderBattle();if(journal.paused)$('#evoArenaBanner').textContent='PAUSED';
 say('Battle recovered at turn '+battle.turn+'. '+(journal.paused?'Tap Resume to continue.':'Choose your next move.'));
 $('#evoArena').scrollIntoView({block:'start',behavior:'instant'});return true;
}
lobby();if(!new URLSearchParams(location.search).has('evo-online'))restoreJournal();paintCloud(cloud.status());void cloud.sync();
