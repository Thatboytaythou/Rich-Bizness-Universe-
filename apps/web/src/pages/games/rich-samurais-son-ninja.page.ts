import {WALL_PUSH,wallIntent,reverseLaunch} from './samurai-breakout';
import {familyForm,finishImpact,stageVisible} from './samurai-stage-three';
import {clashes,detectClash,response as clashResponse} from './samurai-clashes';
import {createRankingPanel} from './samurai-ranking-panel';
import {mountCompetitive} from './samurai-competitive';
import {shareSamurai,takeSamuraiInvite,showSamuraiShareResult,rememberSamuraiInviteForSignIn} from './samurai-share';
import {MatchReplayCapture,saveReplay,type ReplayArgs} from './samurai-match-replay';
import {createReplayPanel} from './samurai-replay-panel';
import {RECOVERY_KEY,decodeSavedMatch,encodeSavedMatch,savedSeatMatches,type SavedMatch} from './samurai-pixel-recovery';
import {ultimateCastMotion,remoteUltimateElapsed,fighterUltimate} from './samurai-fighter-ultimate';
import {samePixelLink,nextPixelLink,fencePixelLink,stalePixelLink,PIXEL_HEARTBEAT_MS,type PixelLink} from './samurai-pixel-link';
import {freshFinisher,confirmFinisher,finisherWire,type FinisherWire} from './samurai-cinematic-finisher';
import {canEvolve,havocEvolutions,HAVOC_EVOLVE_COST,HAVOC_EVOLVE_DURATION} from './samurai-evolution';
import {startBackstep,confirmBackstep,backstepReady,returnStep,type Backstep} from './samurai-footwork-counter';
import {freshTide,soak,react,tideWire,type TideWire} from './samurai-tide';
import {advancePuppets,createPuppets,puppetTier,puppetWire,puppetViews,type PuppetSquad,type PuppetWire} from './samurai-puppets';
import {isKickAction} from './samurai-action-motion';
import {strikeTempo} from './samurai-tempo';
import {impactHeight,physicalHit,type PhysicalContact,type PhysicalHit} from './samurai-fight-fx';
import {learnedCast} from './samurai-cast-choreography';
import {skillProfile,skillZone,zoneHits,motionPush,motionDuration,type SkillMotion} from './samurai-skill-motion';
import {arsenalArt,steamContact,castArt,advance as advanceArt,specs as artSpecs,type Strike} from './samurai-strikes';
import {forgeWireId,forgeWireProfile,isForgeWireId,FORGE_VARIATIONS} from './samurai-forge-wire';
import {directionalArts,directionalArt,isDirectionalArt,type DirectionalArt,type DirectionalImpact} from './samurai-directional-arts';
import {paintFighterPortrait} from './samurai-pixel-fighter';
import {attachLegacyGraph,paintLegacyMilestone} from './samurai-legacy-visual';
import {fighterArt} from './samurai-fighter-art';
import {familyMoves,familyMoveFor,familyCanChain,isFamilyMove,familyRoute,type FamilyMove,type FamilyLink} from './samurai-family-combat';
import {newFusionConfirm,fusionContact,fusionInterrupted,fusionReady,fusionFinisher,type FusionConfirm,type FusionBranch} from './samurai-fusion-finisher';
import {FUSION_SCHOOLS,FUSION_ACTIONS,fusionPlan,fusionUnlocked,fusionAction} from './samurai-fusions';
import {activeSkill,unlockedActiveSkill,freshSkillClock,skillReadyAt,chargeSkillClock,skillCooldowns,SKILL_CAST_ACTIONS,skillActionSlot,nextLearnedSkill} from './samurai-active-skills';
import {newAdaptiveMemory,observeRival,nextAdaptiveRound,chooseAdaptiveRead,stylePressure} from './samurai-adaptive-rival';
import {freshRivalMemory,rememberOpener,readRepeatedOpener,ADAPT_TELL,ADAPT_GUARD,havocRivalPhase,havocRivalFollow,rivalAirBridge,havocRivalPressure,RIVAL_ESCAPE_COMBO,RIVAL_AURA_COOLDOWN,RIVAL_FLANK_COOLDOWN,type OpenerLane} from './samurai-havoc-rival';
import {havocTechniques,havocUltimates,HAVOC_ULTIMATE_COST,HAVOC_ULTIMATE_COOLDOWN,havocAwakenings,HAVOC_AWAKEN_COST,HAVOC_AWAKEN_DURATION,HAVOC_AWAKEN_COOLDOWN} from './samurai-havoc-techniques';
import {ASCENDANT_SKILL_POINTS,ASCENDANT_START_AURA,ASCENDANT_ROUND_SECONDS,ASCENDANT_MAX_ROUNDS,freshAscendantSeries,scoreAscendantRound,ECLIPSE_DAMAGE,ECLIPSE_RANGE,beginEclipse,eclipseContact,type EclipseSurge} from './samurai-ascendant';
import {chooseMasterRead, revealMasterFeint, masterRecovery, MASTER_RIVAL_DIFFICULTY, masterComboLink, auraBreakDecision, AURA_BREAK_COST, RIVAL_LAUNCH_BREAK_MS, rivalSweepStep, RIVAL_SWEEP_STEP_MS, RIVAL_SWEEP_TELL_MS, RIVAL_SWEEP_COOLDOWN_MS, type MasterIntent} from './samurai-rival-tactics';
import {freshHavocGates,gateAt,gateLine,havocBounds,hitHavocGate,gateFromKnockback,recordHavocFloorImpact,strikeHavocTerrain,havocTerrainPace,terrainStatus,terrainWire,terrainFromWire,type TerrainWire,type GateDir} from './samurai-havoc-gates';
import {dashStep,type StageImpact} from './samurai-fight-fx';
import {createFightAudio} from './samurai-fight-audio';
import {powerContact} from './samurai-power-contact';
import {GUARD_HOLD_MS, GUARD_COUNTER_MS, GUARD_COUNTER_DAMAGE, GUARD_AURA, isPerfectGuard, takeGuardCounter} from './samurai-perfect-guard';
import { neutralTouchStick, readTouchStick } from './samurai-touch-stick';
import {createArcadePersistence} from './arcade-persistence';
import {createRenderBudget} from './samurai-render-budget';
import {castMark,castHeight,castPulseBeat} from './samurai-elemental-cast';
import {arenaPowerFrame,arenaRemoteAge,createArenaCadence,type ArenaPowerFrame} from './samurai-arena-presentation';
import {escapeGameText,createArcadeLifecycle} from './arcade-lifecycle';
const cloudGame=createArcadePersistence('rich-samurais-son-ninja'),lifecycle=createArcadeLifecycle();let disposed=false,matchEpoch=0;
const readNumber=(key:string)=>{try{const value=Number(localStorage.getItem(key));return Number.isFinite(value)?Math.max(0,value):0;}catch{return 0;}};
import { supabase } from '../../core/supabase/client';
import {ARENA_W,ARENA_H,FLOOR,pixelStage} from './samurai-pixel-stage';
import type {FighterView,CastMotion} from './samurai-pixel-fighter';
import {styles,palettes,forms,appearances,skinTones,starter,challenger,stylePresets,elementalPresets,familyFighterRoles,readRoster,writeRoster,saveFighter,type FighterProfile,type TrialPerk,type Appearance,type SkinTone} from './samurai-pixel-roster';
import {chaosWave} from './samurai-chaos';
import {rushCourse,RUSH_BEST,freshRush,countRush,recordRushSplit,bestRush,rushTime} from './samurai-boss-rush';
import {relics,freshRelics,canClaimRelic,claimRelic,relicStats,type Relic} from './samurai-relics';
import {bossRoster,bossForWave,bossBeat,bossContact,type BossId,type BossBeat} from './samurai-bosses';
import {disciplines,freshAffinity,earnAffinity,spendAffinity,spellPlan,abilityName,skillForecast,disciplineTip,stagesToEarn,type Discipline,type SpellPulse,type DisciplineFx} from './samurai-disciplines';
import {skillTrees,skillDescription,treeCanBuy,treeComplete,treeCount,treeNeeds} from './samurai-skill-trees';
import {BATTLES_PER_POINT,CAREER_SCHOOLS,careerSchool,careerPoints,careerCanSelect,readCareer,saveCareer,completeCareerBattle,learnCareerSkill,equipCareerSkill} from './samurai-career';
import {createCareerCloud,type CareerAction,type CareerReply} from './samurai-career-cloud';
import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import {captureGameIdentity,assertGameIdentity,createGameRoom,joinGameRoom,leaveGameRoom,trackGameRealtimeChannel,releaseGameRealtimeChannel} from './game-runtime-client';
import {loadAccountSchool,saveAccountSchool} from './samurai-account-loadouts';
import {readSchoolLoadout,saveSchoolLoadout,validSchoolLoadout,type SchoolLoadout,type LoadoutMode} from './samurai-loadouts';
import {readArcadePad,type PadState} from './samurai-arcade-pad';
import {PIXEL_ACTIONS,encodePixel,receivePixel,incompatiblePixel,PIXEL_FIGHTERS,isPixelFighter,PIXEL_SCHOOLS,validPixelBuild,type PixelBuild,type PixelSchool,type PixelFx,type PixelFighterId,type PixelHint,type PixelAction,type PixelInput,type NetFrame} from './samurai-pixel-net';
import type {PixelTransport} from './samurai-pixel-transport';
import './rich-samurais-son-ninja.css';

type Mode='solo'|'local'|'online'|'training'|'chaos'|'rush'|'ascendant'|'match';
const GAME_ID='9a4f1eaf-9447-479a-879f-de1a7f84252c';
const GAME_SLUG='rich-samurais-son-ninja';
const GAME_OWNER='rich-samurais-son-ninja-v2';
const mount=document.querySelector<HTMLElement>('#app');
if(!mount)throw new Error('Missing #app mount');const root:HTMLElement=mount;
if(root.dataset.gameOwner===GAME_OWNER)throw new Error('Duplicate Rich Samurai runtime mount blocked');
if(root.dataset.gameOwner&&root.dataset.gameOwner!==GAME_OWNER)throw new Error(`Game owner conflict: ${root.dataset.gameOwner}`);
root.dataset.gameOwner=GAME_OWNER;
let havocPaused=false,battleAspect=0;
let mode:Mode='solo',difficulty=2,user:any=null,profile:any=null,room:any=null,channel:any=null;
const CLASSIC_CONTRACT='samurai-classic-unranked-v1';
let classicRevision=0,classicBusy=false,classicConnected=false,classicSubscribed=false,classicChecking=false,classicPeer='',classicVerifiedAt=0,classicRound='',classicSequence=0,classicRemoteSequence=0,classicRemoteStart=false;
const classicActions=['quick','heavy','special','guard'] as const;
const HAVOC_LIFE_BARS=3;
let havocReserve:[number,number]=[0,0];
let p1=100,p2=100,energy1=0,energy2=0,score=0,combo=0,bestCombo=0,round=1,active=false,timer=90,clock:number|undefined,guard1=false,guard2=false;
root.innerHTML=`<main class="rs-shell"><div class="rs-wrap"><header class="rs-top"><a href="/gaming" aria-label="Back to Gaming">←</a><div class="rs-brand"><small>RICH BIZNESS · ARCADE 05</small><h1>Rich Samurai’s Son Ninja</h1></div><div class="rs-head-tools"><span id="net" class="rs-status">OFFLINE READY</span><button class="rs-btn" id="replayOpen">Replays</button><button class="rs-btn" id="shareGame">Share game</button><button class="rs-btn rs-guide-launch" id="samuraiGuideOpen" aria-haspopup="dialog" aria-controls="samuraiGuide">Guide</button></div></header><p class="rs-log" id="samuraiShareStatus" role="status"></p><input id="samuraiShareManual" readonly hidden aria-label="Link to share">
<dialog id="samuraiGuide" class="rs-game-guide" aria-labelledby="samuraiGuideTitle">
 <div class="rs-guide-top"><div><small>RICH SAMURAI’S SON NINJA</small><h2 id="samuraiGuideTitle">Controls, powers &amp; modes</h2></div><button class="rs-btn" id="samuraiGuideClose" autofocus>Close</button></div>
 <p id="samuraiGuideNotice" class="rs-guide-note" role="status" hidden>Finish this fight before changing builds or modes.</p>
 <label class="rs-guide-sound"><input type="checkbox" id="fightSound"> Combat sound effects</label>
 <section class="rs-guide-block" aria-labelledby="samuraiGuidePowers"><h3 id="samuraiGuidePowers">Powers &amp; skill trees</h3><p>Pick a school to open its ten skills in Training. Practice doesn’t use ranked score or XP.</p>
 <div class="rs-guide-grid">${Object.entries(disciplines).map(([id,school])=>`<button class="rs-btn" data-guide-school="${id}"><strong>${school.label}</strong><small>${school.spell}</small></button>`).join('')}</div></section>
 <section class="rs-guide-block" aria-labelledby="samuraiGuideModes"><h3 id="samuraiGuideModes">Fight modes</h3>
 <div class="rs-guide-grid">
  <button class="rs-btn" data-guide-mode="solo"><strong>Solo</strong><small>Pixel Arena · Master adds feints and counters</small></button>
  <button class="rs-btn" data-guide-mode="local"><strong>Same-device Versus</strong><small>Two players · classic Aura</small></button>
  <button class="rs-btn" data-guide-mode="training"><strong>Training</strong><small>Practice skills and boss attacks</small></button>
  <button class="rs-btn" data-guide-mode="chaos"><strong>Chaos Run</strong><small>Endless waves · earn points</small></button>
  <button class="rs-btn" data-guide-mode="ascendant"><strong>Ascendant Duel</strong><small>Best of three · two minutes per round</small></button>
  <button class="rs-btn" data-guide-mode="rush"><strong>Boss Rush</strong><small>Three bosses · start with two points</small></button>
  <button class="rs-btn" data-guide-mode="match"><strong>Private Pixel Match</strong><small>Real-time invite · choose a fighter</small></button>
  <button class="rs-btn" data-guide-mode="online"><strong>Classic Online Dojo</strong><small>Button duels · room code</small></button>
 </div></section>
 <section class="rs-guide-block" aria-labelledby="samuraiGuideControls"><h3 id="samuraiGuideControls">Controls</h3>
 <p><strong>Phone:</strong> Stick left/right moves, up or up-diagonal jumps, down crouches. Keep steering during air strikes while your other thumb attacks. Heavy kicks still commit to the move.</p>
 <p><strong>PC:</strong> A/D move, W jump, S crouch, Shift dash. J/K high attacks, U/O low attacks, L guard, I cast, G flight.</p>
 <p><strong>Controller:</strong> Left stick or D-pad moves. L1 guard, L2 dash, R1 cast, R2 flight. Face buttons match the attack deck.</p>
 <p><strong>Perfect Guard:</strong> In Solo or the Guard drill, tap Guard just before a high hit, or crouch and Guard against a low hit. Strike back while the rival is open.</p>
 <p><strong>Rising Reversal:</strong> In Ascendant Duel, Perfect Guard or Master Dive practice, time a Perfect Guard, then tap the glowing High Kick. Your fighter steps in and launches the rival. Follow with High Strike, then choose Skyfall or Crosswind. An early block won’t open the reversal.</p>
 <button class="rs-btn" id="guideGuardDrill" data-guide-drill="guard">Open Perfect Guard drill</button>
 <p><strong>Blade Clash:</strong> In Ascendant Duel or the Blade Clash drill, meet the rival’s grounded Blade Strike with your own. On the gold cue, tap Guard for a counter opening or Dash to backstep. Backstep needs room and uses your normal dash cooldown.</p>
 <button class="rs-btn" id="guideClashDrill" data-guide-drill="clash">Open Blade Clash drill</button>
 <p><strong>Aura Break:</strong> In Master Solo, tap Guard while the rival has you in the air. Costs 24 Aura and works once per round.</p>
 <p><strong>Fighter styles:</strong> Pick Flash Fist, Iron Orbit or Comet Step directly in Fighter Forge. Havoc: after Slip Cut, tap High Strike for Flash Return; after Iron Break, tap Low Kick for Orbit Slam. Comet Step: Low Strike → High Kick (Comet Rise) → Air Strike → High Kick (Comet Crash). Flash Fist: land High Strike, then tap Low Kick for Slip Cut, a quick hit that steps you out. Iron Orbit: with 30 Aura, hold toward the rival and tap High Kick for Iron Break. It cracks a standing high guard but a crouching rival can duck it. Bare Hands in Havoc: after a Perfect Guard, use High Strike for Mirror Palm or Low Strike for Anchor Palm. Both open their own follow-up. Bare Hands: land High Strike, then High Strike → High Kick for Twin Palm → Comet Heel. Or land Low Strike, then High Kick → High Strike for Spring Kick → Air Strike. In Havoc and combo practice, finish that air route with Skyfall or Crosswind. Style moves are for Solo, Ascendant and combo practice. In Havoc, Moon Blade turns a Perfect Guard into Crescent Reversal: tap High Strike, then High Strike again in the air to open Skyfall or Crosswind.</p>
 <p><strong>Rift martial arts:</strong> In elemental advanced fights or private matches, hold Down + High Strike for Dragon Upper (launch into Air Strike), Down + High Kick for Cyclone Heel (knockdown), or Away + Low Strike for Fade Palm (retreat and low counter). A guarded or missed hit cannot launch a combo.</p>
 <p><strong>Quick follow-ups:</strong> You can tap the next attack just before a combo hit connects. The button lights when that tap is held, and the attack only comes out if the hit lands clean.</p>
 <p><strong>Phantom Rush:</strong> Land three clean melee hits to charge Rush. Hold toward the rival and tap Dash to spend it on an opening slash. If it connects, tap Low Strike then High Kick as the buttons light up. Blocks and misses stop the string. Available in Solo, Ascendant and combo practice.</p>
 <p><strong>Combo routes:</strong> A clean Dash Strike lights Low Strike and gives that follow-up a short step. From the low hit, choose knockdown, launch into the air chain, or the equipped Power if you have enough Aura. You can practice all three routes in Hit Accuracy.</p>
 <p><strong>Falling Fang:</strong> Jump or fly, then tap the glowing Low Kick. Aim left or right with the stick before you strike. Landing near a grounded rival beats crouch but loses to high guard. Chain Low Strike on a clean landing; a miss leaves you open.</p>
 <p><strong>Havoc Arena:</strong> In Solo, pick Havoc or tap Play Havoc Arena. Start with a charged power, jump and Dash once before landing, then use Low Strike to open a launcher, linked power or technique. A clean linked technique can open a follow-up; a blocked one cannot. Each school has an Ultimate (Y / View, 80 Aura): use it from neutral or a confirmed Low Strike. Awaken (B / Menu, 60 Aura) transforms you for six seconds with a school-specific combat bonus. Tap Guard then Dash to spend 18 Aura on a short Guard Slip; evade a nearby strike to open a counter. Repeat the same high or low opener three times and the rival may show a matching guard. Switch lanes or interrupt during the tell. Throw (T / R3) beats a grounded guard at close range, but misses airborne rivals and leaves you open if you miss. Faster movement and rival reads only apply here. Hold toward a side gate and kick it twice to open that flank. A clean finisher can shatter a gate if it sends the rival into it. Private match: select a saved Forge fighter or create a custom appearance and equip it before entering the arena. Your local fighter name stays on your device.</p>
 <p><strong>Vault Strike:</strong> In Boss Solo, miss a neutral High Strike just outside reach. Jump when the rival steps in for the sweep, then tap High Strike when it reads Vault Strike. On a clean landing, Low Kick chases into Rift Sweep, or High Kick launches with Rift Lift. Follow the launch with High Strike.</p>
 <p><strong>Moon Breaker:</strong> Land High Strike → Low Strike. Tap the glowing Low Kick to knock the rival down and create space, or choose High Kick to launch instead. Available in Ascendant Duel and the Skyfall and Hit Accuracy drills.</p>
 <p><strong>Crosswind Chase:</strong> After a clean Crosswind, hold toward the rival and tap Dash while it glows. Tap High Strike during the burst for Chase Strike. The chase uses your normal dash cooldown. Leave it alone if you wanted the space.</p>
 <p><strong>Stage III</strong> Match Ashton with Fire, Jadah with Water, Avia with Air or Reagan with Summoner. Master ten arts, awaken and evolve. Build 80 Aura and land every Ultimate hit before Stage II ends. In Training, use Fill Aura between steps. A block or miss breaks the sequence.</p>
 <p><strong>Awakening Stage II:</strong> Master all ten arts, awaken for 60 Aura, then press Awaken again after the initial surge (30 Aura). A second form changes movement, armor, strikes or elemental contact for 7.2 seconds. Each school has its own evolution.</p>
 <p><strong>Precision footwork:</strong> Hold away and dash as a nearby grounded strike starts. If it actually misses because you retreated, the High Strike button becomes Return Strike for a short window. This is real distance-based evasion, not invulnerability.</p>
 <p><strong>Tide reactions:</strong> Land a clean Low Kick or Water art to mark the rival for three seconds. Land a different elemental art before the ring expires for bonus damage and a school-specific effect. Guards, misses, burns and autonomous puppets cannot trigger the reaction. One reaction per mark, with a three-second recovery.</p>
 <p><strong>Air finishers:</strong> Low Strike → High Kick → High Strike. On the finisher cue, hit High Kick for Skyfall (slam) or Low Kick for Crosswind (push away and recover faster). Available in the Skyfall drill and Ascendant Duel.</p>
 <button class="rs-btn" id="guideComboDrill" data-guide-drill="combo">Open Skyfall combo drill</button>
 <p><strong>Dash Strike:</strong> Hold toward the rival, tap Dash, then hit the glowing High Strike button during the burst. Works in Ascendant Duel and the Skyfall and Hit Accuracy drills.</p>
 <p><strong>Fusion finishers:</strong> Master all ten skills, open Skills → Elemental Fusion, and land every pulse cleanly. The kick buttons light for one second: High Kick launches with Sky Break; Low Kick knocks down with Ground Break. The manual follow-up costs no extra Aura, but guard, evasion, interruption or expiry can stop it.</p>
 <p><strong>Arcane Link:</strong> In Ascendant Duel or the Skyfall and Hit Accuracy drills, equip a school. Land a clean Low Strike, then tap the glowing power button before the link closes.</p>
 <p><strong>Strike spacing:</strong> Hold the stick toward the rival while pressing High or Low Strike to step into the hit. Neutral strikes stay in place. Lows still miss airborne rivals.</p>
 <p><strong>Hit Accuracy:</strong> Test highs, lows, and powers against a standing, crouching, airborne, or guarding dummy.</p>
 <p><strong>Steam clash</strong> Choose Fire in Hit Accuracy, select Ice Wall as the dummy stance and use Fireball from several steps away. The wall stops the shot. Get past the wall to land a hit.</p>
 <p><strong>Clash practice</strong> In Hit Accuracy, choose a matchup under Dummy stance. Learn and cast either listed attack from midrange. Your partner answers with the other. Ice Wall stays standing. The other pairs cancel both attacks on contact.</p>
 <button class="rs-btn" id="guideAccuracyDrill" data-guide-drill="accuracy">Open Hit Accuracy drill</button>
 <p><strong>Sky Chase:</strong> In Havoc and elemental practice/challenges, launch your opponent, hold toward them and tap Dash (14 Aura). High Strike follows them in the air; High Kick slams down, Low Kick sends them away.</p>
 <p><strong>Phantom Sweep:</strong> After a clean High Strike, hold toward the rival and press Low Kick. A sliding low sweep only confirms from the landed attack. <strong>Impact Escape:</strong> When you are caught in a grounded combo, hold away and press Dash (32 Aura). It breaks the follow-up and moves you out; it does not deal damage.</p>
 <p><strong>Master Dive:</strong> From Round 2 of Ascendant Duel, the Master can leap, then dive at the spot he aimed for. Read the leap first. For Perfect Guard, tap Guard when the Master snaps his leg straight just above the floor. You can also jump clear or backdash. If he misses, he’s open for a counter.</p>
 <button class="rs-btn" id="guideDiveDrill" data-guide-drill="dive">Practice against Master Dive</button></section>
</dialog>
<section class="rs-layout"><section class="rs-arena" id="arena"><div class="rs-dojo-banner"><div><span>RICH BIZNESS FIGHT CLUB</span><strong>Enter the Rift</strong><small>Choose your combat. Master your element.</small></div><span class="rs-dojo-badge">08 CLASSES<br>80 ARTS</span></div>
<div class="rs-battle-head" id="havocBattleHead" hidden><div><small id="battleSub">RICH BIZNESS · UNRANKED</small><strong id="battleName">HAVOC ARENA</strong></div><div class="rs-battle-tools" id="battleTools"><button class="rs-btn" id="skillDeckOpen" aria-controls="skillDeck" aria-expanded="false" aria-label="All skills and elemental fusions" hidden>All arts</button><button class="rs-btn" id="havocPause" aria-label="Pause fight">Ⅱ Pause</button></div></div>
<div class="rs-hud">
 <div><b id="playerName">Rich Ninja</b><small id="p1School" class="rs-school-label" hidden></small><div class="rs-life" role="meter" aria-label="Rich Ninja health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><span id="p1Life"></span></div><small class="rs-life-reserve" id="p1Reserve" hidden></small><div class="rs-energy"><span id="aura1"></span></div></div>
 <strong id="timer" class="rs-timer">90</strong>
 <div><b id="enemyName">Shadow Rival</b><small id="p2School" class="rs-school-label" hidden></small><div class="rs-life enemy" role="meter" aria-label="Rival health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><span id="p2Life"></span></div><small class="rs-life-reserve" id="p2Reserve" hidden></small><div class="rs-energy enemy"><span id="aura2"></span></div></div>
</div>
<div class="rs-stage"><canvas id="fightCanvas" width="${ARENA_W}" height="${ARENA_H}" aria-label="Pixel dojo fighters"></canvas><div id="mapTitle" class="rs-scene-title">EMBER GATE · NIGHT DOJO</div><span id="seriesScore" class="rs-series" hidden></span><div id="bossMark" class="rs-boss-mark" aria-hidden="true" hidden></div><div id="roundRead" class="rs-round-read" hidden></div><div id="fusionRoute" class="rs-fusion-route" aria-hidden="true" hidden></div></div>
<div class="rs-feedback"><strong id="fightCue" role="status">Ready for the dojo</strong><span class="rs-fight-meters">COMBO <b id="combo">0</b><small id="playerRushMeter" hidden></small></span></div>
<div id="battleHint" class="rs-battle-hint" hidden></div>
<section id="relicPick" class="rs-relic-pick" aria-labelledby="relicTitle" hidden><h2 id="relicTitle">Boss clear · choose one relic</h2><p class="rs-log">The next wave waits for your choice. Relics are for this run only.</p>
<div class="rs-relic-grid">${Object.entries(relics).map(([id,relic])=>`<button class="rs-btn" data-relic="${id}"><strong>${relic.name}</strong><small>${relic.detail}</small></button>`).join('')}</div></section>
<p id="rushSummary" class="rs-relic-summary" hidden></p><p id="relicSummary" class="rs-relic-summary" hidden></p>
<div class="rs-combat-deck" id="havocCombatDeck"><div class="rs-input-deck">
 <div class="rs-thumb"><div class="rs-stick" id="stick" aria-label="Touch joystick. Left or right to move, up to jump, down to crouch. Double-tap either side of the stick to dash in offline fights."><span aria-hidden="true">↑</span><b aria-hidden="true">↓</b><em aria-hidden="true">‹</em><strong aria-hidden="true">›</strong><i aria-hidden="true"></i></div><small id="stickMotion" aria-hidden="true">2× EDGE TO DASH</small></div>
<div class="rs-controls rs-face" aria-label="Four attack buttons">
 <button class="rs-btn" data-action="quick" data-height="high"><span>High strike</span><kbd>J · △</kbd></button>
 <button class="rs-btn" data-action="heavy" data-height="high"><span>High kick</span><kbd>K · ○</kbd></button>
 <button class="rs-btn" data-action="low-strike" data-height="low"><span>Low strike</span><kbd>U · □</kbd></button>
 <button class="rs-btn" data-action="low-kick" data-height="low"><span>Low kick</span><kbd>O · ×</kbd></button>
</div>
</div>
<div class="rs-controls rs-utility" aria-label="Defense and abilities"><button class="rs-btn" data-action="dash" hidden><span id="dashLabel">Dash</span> <kbd>Shift · L2</kbd></button><button class="rs-btn" data-action="guard">Guard <kbd>L · L1</kbd></button><button class="rs-btn special" data-action="special"><span id="powerCastLabel">Aura</span> <small id="powerMeter" hidden></small><kbd>I · R1</kbd></button><button class="rs-btn rs-technique" data-action="technique" hidden><span id="techniqueName">Technique</span><small id="techniqueMeter"></small><kbd>P · L3</kbd></button><button class="rs-btn flight" data-action="flight">Flight <kbd>G · R2</kbd></button><button class="rs-btn rs-throw" data-action="throw" hidden>Throw <kbd>T · R3</kbd></button></div>
<div class="rs-havoc-super"><button class="rs-btn rs-ultimate" data-action="ultimate" hidden><span id="ultimateName">Ultimate</span><small id="ultimateMeter"></small><kbd>Y · View</kbd></button><button class="rs-btn rs-ultimate rs-awaken" data-action="awaken" hidden><span id="awakeName">Awaken</span><small id="awakeMeter"></small><kbd>B · Menu</kbd></button></div>
<div class="rs-quick-arts" id="quickArts" aria-label="Direct battle arts and fusion controls" hidden>
 <button class="rs-btn rs-art-cycle" id="quickArtCycle" type="button" aria-label="Cycle equipped active art"><strong>↻</strong><small>Art</small></button>
 <button class="rs-btn rs-art-cast" id="quickArtCast" type="button"><strong id="quickArtName">Next art</strong><small id="quickArtMeter">Learn a skill</small></button>
 <button class="rs-btn rs-fusion-cycle" id="quickFusionCycle" type="button" aria-label="Cycle fusion element"><strong>↻</strong><small>Mix</small></button>
 <button class="rs-btn rs-fusion-cast" id="quickFusionCast" type="button"><strong id="quickFusionName">Fusion</strong><small id="quickFusionMeter">Master all 10</small></button>
 <button class="rs-btn rs-art-advance" id="quickLearnEquip" type="button" hidden><strong id="quickLearnName">Learn &amp; equip</strong><small id="quickLearnCost"></small></button>
</div></div>
<section class="rs-live-skills" id="skillDeck" aria-label="Active elemental skills" hidden><div class="rs-live-skill-head"><div><strong id="skillDeckTitle">Elemental Arsenal</strong><small id="skillDeckSubtitle">Tap to cast now · 650 ms shared recovery</small></div><button class="rs-btn" id="skillDeckClose" aria-label="Close skill arsenal">✕</button></div><div class="rs-fusion-switch"><button class="rs-btn" id="skillDeckArts" aria-pressed="true">Active Arts</button><button class="rs-btn" id="skillDeckFusion" aria-pressed="false">Elemental Fusion</button><button class="rs-btn" id="skillDeckTree" aria-pressed="false" hidden>Skill Tree</button></div><section id="careerTree" class="rs-career-tree" hidden><div id="careerTreeSchools" class="rs-career-schools"></div><p id="careerTreeStatus"></p><div class="rs-legacy-milestone"><strong data-legacy-milestone-label></strong><div id="careerMilestoneMeter" role="meter" aria-label="Battles toward next skill point" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0">${Array.from({length:10},()=>'<i></i>').join('')}</div></div><div id="careerTreeNodes" class="rs-career-nodes"><button class="rs-btn" type="button" data-career-node="0"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="1"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="2"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="3"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="4"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="5"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="6"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="7"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="8"><b></b><strong></strong><small></small></button><button class="rs-btn" type="button" data-career-node="9"><b></b><strong></strong><small></small></button></div></section><div class="rs-live-skill-grid" id="skillDeckGrid">${SKILL_CAST_ACTIONS.map((action,i)=>`<button class="rs-btn" data-live-skill="${i-1}" data-cast="${action}" type="button"><strong></strong><small></small><span></span></button>`).join('')}</div><div class="rs-live-skill-grid rs-fusion-grid" id="fusionGrid" hidden>${FUSION_SCHOOLS.map((school,i)=>`<button class="rs-btn" data-fusion-school="${school}" data-cast="${FUSION_ACTIONS[i]}" type="button"><strong></strong><small></small><span></span></button>`).join('')}</div></section>
<div class="rs-battle-menu" id="havocBattleMenu" role="dialog" aria-modal="true" aria-labelledby="havocBattleTitle" hidden>
 <div class="rs-battle-menu-card"><small id="battleMenuLabel">HAVOC ARENA · RIFT DOJO</small><h2 id="havocBattleTitle">Paused</h2><p id="havocBattleNote">Your fight is frozen.</p><button type="button" class="rs-btn" id="replayRoundOpen" hidden>Watch round replay</button><p id="replayNotice" role="status" class="rs-log"></p>
 <button class="rs-btn primary" id="havocResume">Resume fight</button><button class="rs-btn" id="havocRematch">Restart fight</button><button class="rs-btn" id="battleSetup">Powers & controls</button><button class="rs-btn" id="battleSetupBack" hidden>Back to battle menu</button><button class="rs-btn" id="battleChangeBuild" hidden>End match &amp; change powers</button><div id="battleSetupFields" hidden></div><button class="rs-btn" id="havocExit">Exit to dojo</button></div>
</div>
<div class="rs-grid rs-run" id="dojoActions"><button id="start" class="rs-btn">Classic fight</button><button id="reset" class="rs-btn">Reset</button><button id="quickAscendant" class="rs-btn rs-ascendant">Ascendant Duel</button><button id="quickHavoc" class="rs-btn rs-havoc"><strong>Play Havoc Arena</strong><small>Full combat · triple life bars · 150s rounds</small></button><button id="quickResume" class="rs-btn rs-private" hidden><strong>Resume online fight</strong><small>Recover your verified seat</small></button><button id="quickPrivate" class="rs-btn rs-private"><strong>Private Elemental Duel</strong><small>Phone / PC · choose fighter &amp; school</small></button><button id="havocLoadout" class="rs-btn" aria-controls="disciplineLab">Set Havoc powers</button></div>
<details id="disciplineBranch" class="rs-discipline-branch" hidden><summary id="disciplinePoints">Skill tree</summary><div class="rs-tree-progress" id="soloTreeProgress" role="meter" aria-label="Learned elemental skills" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0"><i></i></div><p class="rs-tree-guide">◆ Learned · ◇ Available · ▪ Locked. Select an art to see its move, requirements and stats.</p><div class="rs-discipline-grid">${Array.from({length:10},(_,i)=>`<button class="rs-btn" data-skill="${i}"><span class="rs-node-badge"></span><strong></strong><small></small><span class="rs-node-art"></span></button>`).join('')}</div>
<div class="rs-grid"><label id="havocTrialControl" hidden class="rs-career-trial"><input type="checkbox" id="havocTrial"> Free training loadout (no career points)</label><div id="careerProgress" class="rs-career-progress" hidden></div><div id="careerCloudTools" class="rs-career-cloud" hidden><p id="careerCloudStatus" role="status"></p><button id="careerSync" class="rs-btn" type="button">Sync Rich ID career</button></div><button id="masterHavocSkills" class="rs-btn" hidden>Master all 10</button></div><label for="activeSkillSlot">Equip an unlocked active skill (Technique / P)</label><select id="activeSkillSlot"></select><p class="rs-log" id="activeSkillInfo"></p><div id="soloLoadoutSave" hidden><button class="rs-btn" id="saveSoloLoadout" type="button">Save school loadout</button><button type="button" class="rs-btn" id="bringToPrivate">Take powers to Private Match</button><p class="rs-log" id="soloLoadoutStatus" role="status">Save this school’s setup on this device.</p><div id="soloAccountTools" hidden><div class="rs-grid"><button class="rs-btn" type="button" id="soloAccountSave">Save to Rich ID</button><button class="rs-btn" type="button" id="soloAccountLoad">Load Rich ID build</button></div><p class="rs-log" id="soloAccountStatus" role="status">Account copies follow your Rich ID across devices. Loading replaces only the current draft.</p></div></div><div class="rs-skill-inspector" id="skillInspector" hidden><strong id="skillTitle"></strong><p id="skillRequirement"></p><ul id="skillDelta"></ul><div class="rs-grid"><button id="learnSkill" class="rs-btn primary">Learn skill</button><button id="equipInspectedSkill" class="rs-btn">Equip this art</button></div><button id="skillBackToTree" class="rs-btn">Back to skills ↑</button></div></details>
<p id="log" class="rs-log">A/D move · W jump · S crouch · Shift dash. Land hits to charge Aura.</p>
</section><aside class="rs-side">
<section class="rs-card rs-mode-card"><h2>Battle selection</h2><div class="rs-mode-tiles" aria-label="Choose battle mode"><button type="button" class="rs-btn" data-dojo-mode="solo"><strong>Solo</strong><small>Pixel arena</small></button><button type="button" class="rs-btn" data-dojo-mode="match"><strong>Duel</strong><small>Invite a friend</small></button><button type="button" class="rs-btn" data-dojo-mode="chaos"><strong>Chaos</strong><small>Endless waves</small></button><button type="button" class="rs-btn" data-dojo-mode="training"><strong>Training</strong><small>Try every art</small></button></div><label for="mode">All battle modes</label><select id="mode"><option value="solo">Solo · Pixel Arena</option><option value="local">Same-device Versus · Pixel Arena</option><option value="training">Training · Practice Lab</option><option value="chaos">Chaos Run · Endless rivals</option><option value="ascendant">Ascendant Duel · best of three</option><option value="rush">Boss Rush · Three-boss time trial</option><option value="match">Private Pixel Match · Unranked</option><option value="online">Classic online dojo · button duels</option></select><div id="difficultyFields"><label for="difficulty">Solo difficulty</label><select id="difficulty"><option value="1">Rookie</option><option value="2" selected>Elite</option><option value="3">Boss</option><option value="4">Master · Rival Tactics</option><option value="5">Havoc Arena · Unranked</option></select></div>
<details class="rs-control-help"><summary>PC and controller layout</summary><p class="rs-log">PC: A/D move, W jump, S crouch, Shift dash. J/K high strike and kick; U/O low strike and kick. L guard, I Aura, G Flight.</p><p class="rs-log">Standard-mapped controller: left stick or D-pad to move, L1 guard, L2 dash, R1 Aura, R2 Flight. Face buttons follow the deck. In elemental battles, hold L1 and tap L3 to cycle learned techniques; L3 casts. Hold L1 + R1 to cycle fusion partners, L1 + R2 to cast. On the battle deck, ↻ Art cycles your equipped technique; the next art button casts the following learned move immediately. ↻ Mix chooses a fusion partner; tap the named fusion to cast it directly. PC: C opens the full arsenal, F opens fusion, number keys cast, [ / ] cycles. Press a controller button once to wake it.</p><p class="rs-log" id="padStatus">Controller not detected.</p></details><p id="modeHint" class="rs-log">Fight a rival who can move, close distance, and defend.</p><p id="chaosRecord" class="rs-log" hidden></p></section>
<section class="rs-card" id="rosterCard"><h2>Fighter Forge</h2>
<label for="fighterA">Player one</label><select id="fighterA"></select>
<label for="fighterB">Player two / CPU</label><select id="fighterB"></select>
<div class="rs-fighter-portraits" id="fighterPortraits"><figure><canvas id="fighterPortraitA" width="108" height="72" aria-label="Player one character preview"></canvas><figcaption id="fighterPortraitNameA"></figcaption></figure><figure><canvas id="fighterPortraitB" width="108" height="72" aria-label="Rival character preview"></canvas><figcaption id="fighterPortraitNameB"></figcaption></figure><div id="familyLegacyPick" class="rs-family-legacy" aria-label="Family Legacy fighters"><div class="rs-family-title"><strong>Family Legacy</strong><small>Choose your fighter</small></div><div class="rs-family-grid">${["element:fire","element:water","element:air","element:summoner"].map(id=>{const f=elementalPresets.find(p=>p.id===id)!;return `<button class="rs-btn" type="button" data-family-fighter="${id}" aria-pressed="false"><canvas width="108" height="72" aria-hidden="true"></canvas><strong>${f.name}</strong><small>${familyFighterRoles[id as keyof typeof familyFighterRoles]}</small></button>`;}).join("")}</div></div></div><p id="styleInfo" class="rs-log"></p>
<details><summary>Create or edit a fighter</summary>
<label for="editFighter">Fighter slot</label><select id="editFighter"></select>
<label for="fighterName">Fighter name</label><input id="fighterName" maxlength="24" placeholder="Your fighter’s name">
<label for="fightStyle">Fighting style</label><select id="fightStyle">${Object.entries(styles).map(([id,v])=>`<option value="${id}">${v.label}</option>`).join('')}</select>
<label for="fightPalette">Pixel colors</label><select id="fightPalette">${Object.keys(palettes).map(v=>`<option value="${v}">${v}</option>`).join('')}</select>
<label for="fightAppearance">Original outfit / silhouette</label><select id="fightAppearance"><option value="">Style default</option>${[starter,challenger,...stylePresets,...elementalPresets].map(v=>`<option value="${v.id}">${v.name}</option>`).join('')}</select>
<label for="fightSkinTone">Skin tone</label><select id="fightSkinTone"><option value="">Character default</option>${Object.keys(skinTones).map(v=>`<option value="${v}">${v}</option>`).join('')}</select>
<label for="fightForm">Fantasy gear</label><select id="fightForm">${forms.map(v=>`<option>${v}</option>`).join('')}</select>
<figure class="rs-forge-portrait"><canvas id="forgePortrait" width="108" height="72" aria-label="Custom fighter preview"></canvas><figcaption id="forgePortraitDetail"></figcaption></figure><div class="rs-grid"><button id="saveFighter" class="rs-btn primary">Save fighter</button><button id="removeFighter" class="rs-btn" disabled>Remove</button></div><p id="forgeStatus" class="rs-log" role="status">96 editable fighter slots on this device.</p>
</details></section>
<section class="rs-card" id="disciplineLab" hidden><h2>Elemental Disciplines</h2>
<label for="discipline">Choose before you fight</label><select id="discipline"><option value="none">Classic Aura</option>${Object.entries(disciplines).map(([key,value])=>`<option value="${key}">${value.label} · ${value.spell}</option>`).join('')}</select>
<div id="soloSchoolStrip" class="rs-school-strip" aria-label="Choose elemental school"></div><p id="disciplineTips" class="rs-log"></p>
<div class="rs-grid"><button class="rs-btn" id="fillAura" hidden>Refill practice Aura</button><button class="rs-btn" id="resetSkills" hidden>Clear practice tree</button></div>
</section>
<section class="rs-card" id="practiceLab" hidden><h2>Training skill tree</h2><label class="rs-check"><input type="checkbox" id="godMode"> God Mode (no damage)</label><label class="rs-check"><input type="checkbox" id="sparring" checked> Sparring rival</label>
<label for="bossDrill">Boss drill</label><select id="bossDrill"><option value="none">Standard sparring</option><option value="guard">Perfect Guard drill · high / low</option><option value="clash">Blade Clash drill · timing and counter</option><option value="combo">Skyfall combo drill · stationary rival</option><option value="accuracy">Hit Accuracy drill · choose a stance</option><option value="dive">Master Dive drill · guard or evade</option>${Object.entries(bossRoster).map(([id,rival])=>`<option value="${id}">${rival.name}</option>`).join('')}</select>
<div id="accuracyControls" hidden><label for="accuracyPose">Dummy stance</label><select id="accuracyPose"><option value="stand">Standing</option><option value="duck">Crouching</option><option value="air">Airborne</option><option value="high">High guard</option><option value="low">Low guard</option><option value="ice-wall">Ice Wall vs Fireball</option><option value="surge">Thunderbolt × Ice Wall</option><option value="gale">Fireball × Air Blade</option><option value="ground">Thunderbolt × Vine Whip</option><option value="eclipse">Lumen Return × Long Shadow</option></select></div>
<p class="rs-log">Boss drills use Chaos attack patterns. The Guard drill alternates readable threats. Neither records score or XP.</p>
<div class="rs-skill-tree" aria-label="Choose a training branch"><button class="rs-btn" data-perk="none" aria-pressed="true">Base</button><button class="rs-btn" data-perk="burst" aria-pressed="false">Burst dash</button><button class="rs-btn" data-perk="flight" aria-pressed="false">Long flight</button><button class="rs-btn" data-perk="focus" aria-pressed="false">Aura focus</button></div><p class="rs-log" id="practiceHint">Training does not save scores or award XP.</p></section>
<section class="rs-card rs-private-lobby" id="pixelMatch" hidden><header class="rs-lobby-head"><span class="rs-lobby-eyebrow">RIFT NETWORK · UNRANKED</span><h2>Private match</h2><p>Phone or PC · real-time invite combat</p><div id="pixelLobbyState" class="rs-lobby-state" role="status">01 · Choose your fighter</div></header><div class="rs-lobby-part"><h3><span>01</span> Fighter &amp; style</h3><label for="pixelFighter">Choose your fighter</label><select id="pixelFighter"></select><figure class="rs-forge-portrait"><canvas id="pixelPortrait" width="108" height="72" aria-label="Private match character preview"></canvas><figcaption id="pixelPortraitDetail"></figcaption></figure><p id="pixelFighterDetail" class="rs-log"></p><div id="pixelRosterStrip" class="rs-roster-strip" aria-label="Fighter portraits"></div><details id="pixelForgePanel" class="rs-match-forge"><summary>Custom Fighter Forge · <span id="pixelForgeCount"></span></summary><div class="rs-forge-private-head"><strong>Build your private duel fighter</strong><small>Save locally or equip now. Your personal fighter name remains on this device.</small></div><label for="pixelSavedFighter">My saved Forge fighters</label><select id="pixelSavedFighter"><option value="">Choose a saved fighter</option></select><div class="rs-match-forge-fields"><label>Outfit<select id="pixelForgeAppearance">${[starter,challenger,...stylePresets,...elementalPresets].map(f=>`<option value="${f.id}">${f.name}</option>`).join('')}</select></label><label>Fighting style<select id="pixelForgeStyle">${Object.entries(styles).map(([id,v])=>`<option value="${id}">${v.label}</option>`).join('')}</select></label><label>Color palette<select id="pixelForgePalette">${Object.keys(palettes).map(v=>`<option value="${v}">${v}</option>`).join('')}</select></label><label>Gear<select id="pixelForgeForm">${forms.map(v=>`<option>${v}</option>`).join('')}</select></label><label>Skin tone<select id="pixelForgeSkin"><option value="">Outfit default</option>${Object.keys(skinTones).map(v=>`<option value="${v}">${v}</option>`).join('')}</select></label><label>Local fighter name<input id="pixelForgeName" maxlength="24" placeholder="Custom Fighter"></label></div><figure class="rs-forge-portrait"><canvas id="pixelForgePortrait" width="108" height="72" aria-label="Custom private fighter preview"></canvas><figcaption id="pixelForgeDescription"></figcaption></figure><div class="rs-grid"><button class="rs-btn primary" id="pixelForgeUse">Equip for duel</button><button class="rs-btn" id="pixelForgeSave">Save a local copy</button></div><p class="rs-log" id="pixelForgeStatus" role="status">Match appearance and style are synchronized; no ranked score or XP.</p></details></div><div class="rs-lobby-part"><h3><span>02</span> Elemental loadout</h3><label for="pixelSchool">Elemental school</label><select id="pixelSchool"><option value="none">Classic Aura</option>${Object.entries(disciplines).map(([kind,d])=>`<option value="${kind}">${d.label} · ${d.spell}</option>`).join('')}</select><div id="pixelSchoolStrip" class="rs-school-strip" aria-label="Choose private elemental school"></div><details id="pixelSkillTree" hidden><summary id="pixelSkillCount">Skills · 0/10</summary><div class="rs-tree-progress" id="pixelTreeProgress" role="meter" aria-label="Private match learned skills" aria-valuemin="0" aria-valuemax="10" aria-valuenow="0"><i></i></div><p class="rs-log" id="pixelSchoolDetail"></p><p class="rs-tree-guide">Learn individual arts or master all ten. Both players can prepare freely.</p><div class="rs-grid"><button id="pixelAllSkills" class="rs-btn">Master all 10</button><button id="pixelClearSkills" class="rs-btn">Reset tree</button></div><label for="pixelSkillSlot">Equip active skill (Technique / P)</label><select id="pixelSkillSlot"></select><p class="rs-log" id="pixelSkillInfo"></p><div class="rs-grid"><button class="rs-btn" id="copyHavocLoadout" type="button" disabled>Use Havoc build</button><button class="rs-btn" id="savePrivateLoadout" type="button">Save school loadout</button></div><p class="rs-log" id="privateLoadoutStatus" role="status">Save this school’s setup on this device.</p><div id="privateAccountTools" hidden><div class="rs-grid"><button class="rs-btn" type="button" id="privateAccountSave">Save to Rich ID</button><button class="rs-btn" type="button" id="privateAccountLoad">Load Rich ID build</button></div><p class="rs-log" id="privateAccountStatus" role="status">Account copies follow your Rich ID across devices. Loading replaces only the current draft.</p></div><div id="pixelNodes" class="rs-discipline-grid">${Array.from({length:10},(_,i)=>`<button type="button" class="rs-btn" data-pixel-node="${i}"><span class="rs-node-badge"></span><strong></strong><small></small><span class="rs-node-art"></span></button>`).join('')}</div></details></div><div class="rs-lobby-part rs-lobby-invite"><h3><span>03</span> Invite &amp; fight</h3><label for="pixelCode">Invite code</label><input id="pixelCode" maxlength="12" placeholder="12-character code" autocomplete="off" autocapitalize="characters"><div class="rs-grid"><button id="pixelFind" type="button" class="rs-btn primary">Find public opponent</button><button id="pixelResumeSaved" type="button" class="rs-btn" hidden>Resume saved fight</button><button id="pixelDiscardSaved" type="button" class="rs-btn" hidden>Discard saved fight</button><button id="pixelCreate" type="button" class="rs-btn">Create invite</button><button id="pixelJoin" type="button" class="rs-btn">Join invite</button><a id="pixelTapIn" class="rs-btn" href="/tap-in.html?next=%2Frich-samurais-son-ninja.html">Tap In to join</a><button id="pixelCopy" class="rs-btn" disabled>Copy code</button><button id="pixelShareInvite" type="button" class="rs-btn" hidden disabled>Share private invite</button><button id="pixelReconnect" type="button" class="rs-btn" hidden>Reconnect seat</button><button id="pixelLeave" class="rs-btn" disabled>Leave match</button></div><input id="pixelShareManual" readonly hidden aria-label="Private invite link"><p class="rs-log" id="pixelStatus" role="status" aria-live="polite">Choose from 13 fighters or your own Forge creation, eight schools and ten skills per school. High Strike → forward + Low Kick: Phantom Sweep. Back + Dash during a ground combo: Impact Escape (32 Aura). Low Strike → High Kick → forward + Dash: Sky Chase (14 Aura). No ranked score, XP, or payouts.</p><div id="pixelStartSlot"></div><div class="rs-grid"><button class="rs-btn" id="pixelRankOpen">Rankings &amp; history</button><button class="rs-btn" id="pixelReplayOpen">Watch match replays</button></div><p id="replayLobbyNotice" class="rs-log" role="status"></p><button class="rs-btn" id="pixelSpar" type="button">Practice this fighter &amp; powers now</button><p class="rs-log">Fight a CPU rival with this exact setup without waiting for an invite.</p></div></section>
<section class="rs-card" id="onlineDojo" hidden><h2>Classic online dojo</h2><p class="rs-log">Unranked four-button duels with one invited friend. No account rewards. For enhanced online combat, choose Duel.</p><label for="roomCode">Room code</label><input id="roomCode" maxlength="8" placeholder="Enter code" autocomplete="off"><div class="rs-grid"><button id="create" class="rs-btn primary">Create</button><button id="join" class="rs-btn">Join</button><button id="classicLeave" class="rs-btn" disabled>Leave</button></div><p id="roomState" role="status" class="rs-log">Tap In required for the classic online dojo.</p></section>
<section class="rs-card" id="samuraiScores"><h2>Scores</h2><div class="rs-stats"><span hidden>XP <b id="xp">0</b></span><span>Best <b id="best">0</b></span><span>Wins <b id="wins">0</b></span></div><div id="leaders" class="rs-board"></div></section>
</aside></section></div></main>`;
// The arena reuses static nodes (including nodes moved into the combat
// cockpit). Avoid repeated tree walks; invalidate cached items if replaced.
const arenaNodes=new Map<string,HTMLElement>();
const $=<T extends HTMLElement>(s:string):T=>{
 if(!s.startsWith('#')||!/^[#][\w-]+$/.test(s))return root.querySelector<T>(s)!;
 const cached=arenaNodes.get(s);if(cached&&root.contains(cached))return cached as T;
 const found=root.querySelector<T>(s)!;if(found)arenaNodes.set(s,found);else arenaNodes.delete(s);return found;
};
const showHidden=(el:HTMLElement,hidden:boolean)=>{if(el.hidden!==hidden)el.hidden=hidden;};
const putAttr=(el:Element,name:string,value:string)=>{if(el.getAttribute(name)!==value)el.setAttribute(name,value);};
const putData=(el:HTMLElement,key:string,value:string)=>{if(el.dataset[key]!==value)el.dataset[key]=value;};
const putText=(el:HTMLElement,value:string)=>{if(el.textContent!==value)el.textContent=value;};
const putToggle=(el:Element,name:string,value:boolean)=>{if(el.hasAttribute(name)!==value)el.toggleAttribute(name,value);};
function paint(){
 for(const [i,hp,energy] of [[1,p1,energy1],[2,p2,energy2]] as const){
  const life=$('#p'+i+'Life'),amount=String(Math.max(0,hp));
  if(life.style.width!==amount+'%'){life.style.width=amount+'%';life.parentElement?.setAttribute('aria-valuenow',amount)}
  const aura=$('#aura'+i),auraWidth=energy+'%';if(aura.style.width!==auraWidth)aura.style.width=auraWidth;
  const reserve=$('#p'+i+'Reserve'),stocks=havocSolo()&&active?havocReserve[i-1]!:0;
  showHidden(reserve,!havocSolo()||!active);
  const label=Math.round(totalHealth((i-1) as 0|1))+'/300 HP · '+stocks+' reserve '+(stocks===1?'bar':'bars')+(i===2&&havocSolo()&&active&&stocks<2?(stocks===1?' · FOCUS':' · FINAL STAND'):'');
  if(reserve.textContent!==label)reserve.textContent=label;
  putData(reserve,'stocks',String(stocks));const total=Math.max(0,totalHealth((i-1) as 0|1))/3+'%';if(reserve.style.getPropertyValue('--total-life')!==total)reserve.style.setProperty('--total-life',total);
  if(havocSolo()&&active&&life.parentElement)putAttr(life.parentElement,'aria-valuetext',Math.max(0,hp)+ ' health, '+label);
  else life.parentElement?.removeAttribute('aria-valuetext');
 }
 if(mode==='match')renderMatchCombo();else{putText($('#combo'),String(combo));putToggle($('#combo').parentElement!,'data-live-combo',false);}putText($('#timer'),mode==='training'?'∞':mode==='chaos'?'W'+wave:mode==='rush'?wave+'/'+rushCourse.length:String(timer));
}
// Each Havoc combatant has three continuous health bars. Crossing a bar
// never clears input, cooldowns, positions, active pulses or a confirmed combo.
// Excess damage carries forward instead of being discarded at the boundary.
function resetHavocHealth(){havocReserve=havocSolo()?[HAVOC_LIFE_BARS-1,HAVOC_LIFE_BARS-1]:[0,0];combatContacts.length=0;resetRivalPressure();}
function laterHavocRival(){return havocSolo()&&havocRivalPhase(havocReserve[1])>0;}
function totalHealth(side:0|1){return Math.max(0,side===0?p1:p2)+(havocSolo()?havocReserve[side]*100:0);}
function havocDamage(side:0|1,amount:number){
 const before=side===0?p1:p2;let next=before-amount,broken=0;
 if(havocSolo()){
  while(next<=0&&havocReserve[side]>0){havocReserve[side]--;next+=100;broken++;}
  const f=fighters[side];if(amount>0){
   combatContacts.push({x:f.x,y:FLOOR_FOR_FX-f.y-32,start:tick,damage:Math.min(amount,Math.max(0,before+(havocReserve[side]+broken)*100)),broken,side});
   if(combatContacts.length>8)combatContacts.shift();
   if(broken){
    // A bar break grants BOTH fighters their own resource for the next phase.
    // It does not erase a hit, interrupt a combo or increase health.
    if(side===0){energy1=Math.min(100,energy1+32*broken);auraBreakUsed=false;}
    else {energy2=Math.min(100,energy2+32*broken);rivalBreakTokens=Math.min(2,rivalBreakTokens+broken);}
    effect(f.x,FLOOR_FOR_FX-f.y-20,1.9,'wave',-f.face,null);
   }
  }
 }
 if(side===0)p1=Math.max(0,next);else p2=Math.max(0,next);
}
function damage(base:number,guard:boolean){return Math.max(1,Math.round(base*(guard?.38:1)*(0.85+Math.random()*.3)))}
function classicAction(who:1|2,kind:string,remote=false){if(disposed||!active||!['quick','heavy','special','guard'].includes(kind)||mode==='online'&&!classicReady())return;let atk=kind==='quick'?7:kind==='heavy'?13:kind==='special'?22:0;if(kind==='guard'){if(who===1)guard1=true;else guard2=true;$('#log').textContent=`${who===1?'Rich Ninja':'Rival'} enters guard stance.`;if(mode==='online'&&!remote)void sendMove(kind);return}if(kind==='special'){const e=who===1?energy1:energy2;if(e<60){$('#log').textContent='Build 60 aura energy first.';return}if(who===1)energy1=0;else energy2=0}if(who===1){p2-=mode==='online'?Math.max(1,Math.round(atk*(guard2?.38:1))):damage(atk,guard2);energy1=Math.min(100,energy1+14);combo++;bestCombo=Math.max(bestCombo,combo);score+=atk*combo;guard2=false;classicPose(1,kind,2)}else{p1-=mode==='online'?Math.max(1,Math.round(atk*(guard1?.38:1))):damage(atk,guard1);energy2=Math.min(100,energy2+14);combo=0;guard1=false;classicPose(2,kind,1)}paint();$('#log').textContent=`${who===1?'Rich Ninja':'Shadow Rival'} used ${kind.toUpperCase()}.`;if(mode==='online'&&room&&!remote)void sendMove(kind);if(p1<=0||p2<=0)void finish(p2<=0?'win':'loss')}
type Move='quick'|'heavy'|'low-strike'|'low-kick'|'special';
const moves={
 quick:{name:'High strike',height:'high',damage:7,reach:32,wind:82,recover:215},
 heavy:{name:'High kick',height:'high',damage:13,reach:43,wind:218,recover:402},
 'low-strike':{name:'Low strike',height:'low',damage:6,reach:27,wind:103,recover:195},
 'low-kick':{name:'Sweep kick',height:'low',damage:10,reach:38,wind:181,recover:430},
 special:{name:'Aura',height:'any',damage:22,reach:92,wind:250,recover:560}
} as const;
const waveMode=()=>mode==='chaos'||mode==='rush';
const ascendant=()=>mode==='ascendant';
const HAVOC_DIFFICULTY=5;
const havocSolo=()=>mode==='solo'&&difficulty===HAVOC_DIFFICULTY;
const cockpitMode=()=>mode!=='online'&&mode!=='match';
const advancedPowers=()=>havocSolo()||mode==='training'||ascendant()||waveMode();
const HAVOC_ROUND_SECONDS=150;
const seriesMode=()=>ascendant()||havocSolo();
const battleModeName=()=>mode==='match'?'PRIVATE DUEL':havocSolo()?'HAVOC ARENA':mode==='training'?'PRACTICE LAB':mode==='chaos'?'CHAOS RUN':mode==='rush'?'BOSS RUSH':ascendant()?'ASCENDANT DUEL':mode==='local'?'LOCAL VERSUS':'PIXEL ARENA';
let havocGates=freshHavocGates(),remoteTerrain:TerrainWire|undefined;
const reactiveTerrain=()=>havocSolo()||mode==='match'||mode==='training'&&advancedPowers();
function keepInsideHavoc(f:Body){
 if(!havocSolo())return;
 const [lo,hi]=havocBounds(havocGates,ARENA_W);f.x=clamp(f.x,lo,hi);
}
function strikeHavocGate(dir:GateDir,strength:1|2){
 const result=hitHavocGate(havocGates,dir,strength,tick);
 if(!result)return null;
 effect(gateLine(dir,ARENA_W),FLOOR-20,result==='broken'?1.8:1.05,'wave',-dir,'wave',undefined,undefined,result==='broken'?'shatter':'fracture');
 roundRead(result==='broken'?'Gate shattered · flank open':'Gate cracked','counter');
 rivalReadUntil=tick+900;
 if(result==='broken'&&!reduced.matches)impactHold=Math.max(impactHold,42);
 return result;
}
function gateAim(f:Body):GateDir|undefined{
 const axis=localAxis(),dir=axis<-.45?-1:axis>.45?1:0;
 if(!dir||!gateAt(havocGates,dir).integrity||f.y!==0||Math.abs(gateLine(dir,ARENA_W)-f.x)>37)return;
 // A rival between the fighter and the wall takes priority over a scenery kick.
 // Otherwise advancing high kicks near a gate could silently hit the gate instead.
 const rival=fighters[1],gap=(rival.x-f.x)*dir;
 if(gap>=0&&gap<=moves.heavy.reach*styles[f.profile.style].reach+26&&Math.abs(rival.y-f.y)<=22)return;
 return dir;
}
let duelSeries=freshAscendantSeries(),roundBreak=false;
function paintSeries(){
 const board=$('#seriesScore');
 board.hidden=!seriesMode();
 if(!seriesMode())return;
 board.textContent='R'+duelSeries.round+'/'+ASCENDANT_MAX_ROUNDS+' · '+duelSeries.player+'–'+duelSeries.rival;
 board.setAttribute('aria-label','Round '+duelSeries.round+' of '+ASCENDANT_MAX_ROUNDS+'. You '+duelSeries.player+', rival '+duelSeries.rival+'.');
}
const depthCombat=()=>advancedPowers()||mode==='match';
const fastMelee=()=>havocSolo()||mode==='match'||mode==='training';
const isArcadeCombat=()=>mode==='match'||mode==='solo'||mode==='local'||mode==='training'||ascendant()||waveMode();
type ChainLink=Move|FamilyLink|'palm-open'|'palm-double'|'palm-low'|'vault-impact'|'technique-ground'|'flash-link'|'flash-return-link'|'orbit-link'|'chase-ready'|'chase-strike'|'rush-low'|'rush-finish'|'launch'|'air-chase'|'skyfall'|'air-close'|'air-rift'|'family-air-extended'|'elbow-link'|'moon-link'|'dash-link'|'fang-link';
const canChain=(from:ChainLink|null,to:Move,player=true)=>familyCanChain(from,to)||(from==='quick'||from==='flash-link'||from==='dash-link'||from==='fang-link')&&(to==='low-strike'||to==='heavy')
 ||from==='palm-open'&&(to==='quick'||to==='low-strike')
 ||from==='palm-double'&&(to==='heavy'||to==='low-strike')
 ||from==='palm-low'&&to==='heavy'
 ||(from==='vault-impact'||from==='technique-ground')&&(to==='heavy'||to==='low-kick')
 ||from==='flash-link'&&to==='low-kick'
 ||from==='flash-return-link'&&to==='quick'||from==='orbit-link'&&to==='low-kick'
 ||from==='chase-strike'&&to==='quick'||from==='rush-low'&&to==='low-strike'||from==='rush-finish'&&to==='heavy'
 ||(from==='low-strike'||from==='moon-link')&&(to==='low-kick'||to==='heavy'||to==='quick'&&(player||mode==='match')&&depthCombat())
 ||from==='elbow-link'&&(to==='heavy'||to==='low-kick')||(from==='air-close'||from==='air-rift'||from==='family-air-extended')&&(to==='heavy'||to==='low-kick')||(from==='air-close'||from==='family-air')&&to==='low-strike'&&(player||mode==='match')&&depthCombat()||from==='launch'&&to==='quick'||from==='air-chase'&&to==='quick'||from==='quick'&&to==='low-kick'&&(player||mode==='match')&&depthCombat()&&(combatAxis(player?0:1)*fighters[player?0:1].face>.4||(fighters[player?0:1].phantomUntil??0)>tick)||from==='skyfall'&&(to==='heavy'||to==='low-kick'||to==='quick'&&(player||mode==='match')&&depthCombat());
const isMove=(v:string):v is Move=>Object.hasOwn(moves,v);
const havocStyleMoves={
 'rift-elbow':{name:'Rift Elbow',height:'high',damage:9,reach:34,wind:88,recover:235},
 'air-volley':{name:'Rift Volley',height:'high',damage:8,reach:48,wind:74,recover:240},
 'sky-rift':{name:'Sky Rift Elbow',height:'high',damage:10,reach:44,wind:84,recover:260},
 'sky-chase-strike':{name:'Sky Chase Strike',height:'high',damage:10,reach:48,wind:78,recover:205},
 'phantom-sweep':{name:'Phantom Sweep',height:'low',damage:12,reach:37,wind:143,recover:390},
 'flash-return':{name:'Flash Return',height:'high',damage:12,reach:31,wind:100,recover:330},
 'orbit-slam':{name:'Orbit Slam',height:'low',damage:18,reach:44,wind:138,recover:440},
 'comet-rise':{name:'Comet Rise',height:'high',damage:14,reach:43,wind:124,recover:370},
 'comet-crash':{name:'Comet Crash',height:'high',damage:18,reach:49,wind:96,recover:460},
} as const;
type HavocStyleMove=keyof typeof havocStyleMoves;
const isHavocStyleMove=(variant:string):variant is HavocStyleMove=>Object.hasOwn(havocStyleMoves,variant);
type PendingStrike={returnStrike?:true;familyRift?:boolean;kind:Move;after:number;since:number;airborne:boolean;gateAim?:GateDir;buffered?:Move;bufferedSweep?:boolean;bufferedPower?:string;stepSweep?:boolean;opener?:OpenerLane|undefined;variant:'normal'|HavocStyleMove|DirectionalArt|FamilyMove|'rift-throw'|PalmCounter|'twin-palm'|'comet-heel'|'spring-kick'|'crescent'|'rift-lift'|'rift-sweep'|'vault-cut'|'flash-cut'|'iron-break'|'chase-strike'|'rush-entry'|'rush-low'|'rush-finish'|'guard-launch'|'falling-fang'|'moon-link'|'moon-breaker'|'launcher'|'air-follow'|'skyfall'|'crosswind'|'dash-strike'};
type Body={backstep?:Backstep;x:number;y:number;vy:number;face:number;pose:string;busy:number;stun:number;guard:number;guardLow:boolean;crouch:boolean;dash:number;airUntil:number;nextFlight:number;profile:FighterProfile;pending:PendingStrike|null;queue:Move|null;confirmedPower?:{action:string;at:number;until:number};slide:number;slideUntil:number;dashCurve:boolean;chainFrom:ChainLink|null;chainAt:number;chainUntil:number;openUntil:number;visualContact?:FighterView['contact'];visualCast?:CastMotion;airDashed?:boolean;phantomUntil?:number;nextImpactEscape?:number;matchCounterUntil?:number};
const body=(x:number,face:number,profile=face>0?starter:challenger):Body=>({x,y:0,vy:0,face,pose:'idle',busy:0,stun:0,guard:0,guardLow:false,crouch:false,dash:0,airUntil:0,nextFlight:0,profile,pending:null,queue:null,slide:0,slideUntil:0,dashCurve:false,chainFrom:null,chainAt:0,chainUntil:0,openUntil:0});
let fighters=[body(120,1),body(264,-1)] as [Body,Body];
let tick=0,last=0,nextAI=0,comboEnd=0,impactHold=0;
function finisherHold(variant:PendingStrike['variant']){
 return isFamilyMove(variant)?familyMoves[variant].hold:isDirectionalArt(variant)?directionalArts[variant].hold:variant==='phantom-sweep'?42:variant==='flash-return'?42:variant==='orbit-slam'?56:variant==='comet-crash'?60:variant==='rift-throw'?55:variant==='comet-heel'?46:variant==='rift-sweep'?48:variant==='rush-finish'?52:variant==='moon-breaker'?44:variant==='skyfall'?36:0;
}
let rivalBeat=0,rivalReadUntil=0,perfectCounterUntil=0;
const guardDrill=()=>mode==='training'&&$<HTMLSelectElement>('#bossDrill').value==='guard';
const clashDrill=()=>mode==='training'&&$<HTMLSelectElement>('#bossDrill').value==='clash';
const bladeMode=()=>ascendant()||clashDrill();
const comboDrill=()=>mode==='training'&&$<HTMLSelectElement>('#bossDrill').value==='combo';
const accuracyDrill=()=>mode==='training'&&$<HTMLSelectElement>('#bossDrill').value==='accuracy';
const skyfallMode=()=>havocSolo()||ascendant()||comboDrill()||accuracyDrill();
const arcaneMode=skyfallMode;
const signatureMode=()=>mode==='match'||mode==='solo'||skyfallMode();
const IRON_BREAK_COST=30;
const EARLY_STRIKE_BUFFER_MS=150;
const palmCounters={
 'mirror-palm':{name:'Mirror Palm',height:'high',damage:11,reach:34,wind:90,recover:230,link:'palm-open',cue:'Mirror Palm · High Strike for Twin Palm'},
 'anchor-palm':{name:'Anchor Palm',height:'low',damage:10,reach:33,wind:104,recover:240,link:'palm-low',cue:'Anchor Palm · High Kick for Spring Kick'},
} as const;
type PalmCounter=keyof typeof palmCounters;
const isPalmCounter=(variant:string):variant is PalmCounter=>Object.hasOwn(palmCounters,variant);
function predictionFor(p:PendingStrike,f:Body=fighters[0]):ChainLink|null{
 const g=f===fighters[0]?fighters[1]:fighters[0];
 if(havocSolo()&&f===fighters[0]&&p.variant==='normal'&&p.kind==='heavy'&&f.y<2&&g.y<2){
  const dir=f.face<0?-1:1,[lo,hi]=havocBounds(havocGates,ARENA_W);
  if(wallIntent(dir<0?g.x-lo:hi-g.x,gateAt(havocGates,dir).integrity))return 'launch';
 }
 if(isFamilyMove(p.variant))return familyMoves[p.variant].next;
 if(isPalmCounter(p.variant))return palmCounters[p.variant].link;
 if(p.variant==='normal'&&bareGrounded(f,g)){
  if(p.kind==='quick')return 'palm-open';if(p.kind==='low-strike')return 'palm-low';
 }
 if(p.variant==='normal'&&p.kind==='quick'&&flashGrounded(f,g))return 'flash-link';
 switch(p.variant){
  case 'flash-cut':return (havocSolo()||mode==='match')?'flash-return-link':null;
  case 'iron-break':return (havocSolo()||mode==='match')?'orbit-link':null;
  case 'comet-rise':case 'dragon-upper':return 'launch';
  case 'fade-palm':return 'low-strike';
  case 'rift-elbow':return 'elbow-link';
  case 'air-volley':return 'air-close';
  case 'sky-rift':return p.familyRift?'family-air-extended':'air-rift';
  case 'rush-entry':return 'rush-low';
  case 'rush-low':return 'rush-finish';
  case 'twin-palm':return 'palm-double';
  case 'spring-kick':case 'crescent':case 'guard-launch':case 'launcher':return 'launch';
  case 'sky-chase-strike':case 'air-follow':return airFinishMode()?'skyfall':'quick';
  case 'falling-fang':return 'fang-link';
  case 'dash-strike':return 'dash-link';
  case 'moon-link':return 'moon-link';
  case 'normal':return p.kind==='quick'||p.kind==='low-strike'?p.kind:null;
  default:return null;
 }
}
function acceptsEarlyStrike(f:Body,p:PendingStrike,kind:Move){
 return (mode==='match'||mode==='solo'||mode==='training'||ascendant())&&!p.buffered&&!p.bufferedPower&&
  (p.variant==='falling-fang'?f.y<=19:p.after-tick<=EARLY_STRIKE_BUFFER_MS)&&canChain(predictionFor(p,f),kind,f===fighters[0]);
}
const playerRushMode=()=>mode==='solo'||mode==='match'||skyfallMode();
let rushCharge=0,matchRushCharge:[number,number]=[0,0];
const diveDrill=()=>mode==='training'&&$<HTMLSelectElement>('#bossDrill').value==='dive';
const reversalMode=()=>ascendant()||guardDrill()||diveDrill();
const airFinishMode=()=>depthCombat()||skyfallMode()||reversalMode();
const perfectGuardMode=()=>mode==='solo'||ascendant()||guardDrill()||clashDrill()||diveDrill();
let rivalDiveAt=0;
let rivalPlan:{move:Move|'dive'|'dash';at:number;intent?:MasterIntent;since?:number;stepSweep?:boolean}|null=null;
let adaptMemory=freshRivalMemory(),adaptiveBrain=newAdaptiveMemory();
let rivalPowerAt=0,rivalFlankAt=0,rivalFlankUntil=0,rivalFlankDirection=0,rivalBreakTokens=0;
function resetRivalPressure(){rivalPowerAt=rivalFlankAt=rivalFlankUntil=rivalFlankDirection=rivalBreakTokens=0;}
let adaptGuard:{lane:OpenerLane;at:number;ends:number;raised:boolean}|null=null;
let playerWhiffUntil=0,rivalLaunchUntil=0,rivalSweepReady=0,vaultUntil=0,auraBreakUsed=false;
const masterRival=()=>havocSolo()||ascendant()||mode==='solo'&&difficulty===MASTER_RIVAL_DIFFICULTY;
const BLADE_SYNC=84,BLADE_READY=150,BLADE_END=490;
let bladeBind:{ready:number;expires:number;shown:boolean}|null=null;
function beginBladeBind(a:Body,b:Body){
 if(!bladeMode()||eclipse||pulses.length||a.y>1||b.y>1||a.crouch||b.crouch||tick<phaseUntil||tick<parryUntil||tick<braceUntil)return;
 const ap=a.pending,bp=b.pending;
 if(ap?.kind!=='quick'||bp?.kind!=='quick'||ap.variant!=='normal'||bp.variant!=='normal'||
  tick<Math.min(ap.after,bp.after)||Math.abs(ap.after-bp.after)>BLADE_SYNC||a.stun>tick||b.stun>tick)return;
 const dx=b.x-a.x;
 if(dx*a.face<=0||dx*b.face>=0||Math.abs(dx)>moves.quick.reach*Math.min(styles[a.profile.style].reach,styles[b.profile.style].reach))return;
 bladeBind={ready:tick+BLADE_READY,expires:tick+BLADE_END,shown:false};
 rivalPlan=null;rivalReadUntil=0;perfectCounterUntil=0;
 for(const f of [a,b]){
  f.pending=null;f.queue=null;f.slideUntil=0;f.chainFrom=null;f.chainUntil=0;f.guard=0;f.openUntil=0;
  f.busy=bladeBind.expires;f.pose='blade-bind';
 }
 combo=0;paint();roundRead('Blade clash · wait for gold','blade-wait');cue('Blades locked');
 effect((a.x+b.x)/2,FLOOR_FOR_FX-26,1.05,'perfect',a.face,'clash');
}
function releaseBladeBind(won:boolean){
 const [a,b]=fighters;bladeBind=null;rivalReadUntil=tick+(won?460:610);
 a.busy=tick;b.busy=won?rivalReadUntil:tick;
 a.pose='guard';b.pose=won?'hit':'guard';
 if(won){
  b.stun=rivalReadUntil;b.openUntil=rivalReadUntil;perfectCounterUntil=rivalReadUntil;nextAI=rivalReadUntil+150;
  roundRead('Parry won · strike back','punish');cue('Blade parry · counter now');
  effect((a.x+b.x)/2,FLOOR_FOR_FX-26,1.26,'counter',a.face,'perfect');
 }else{
  a.busy=tick+180;nextAI=tick+610;
  roundRead('Parry missed · rival takes initiative','rival-punish');cue('Rival broke the bind');
  command(1,'low-kick');
 }
}
function retreatBladeBind(){
 const [a,b]=fighters;
 if(a.dash>tick){cue('Dash is still recovering · try Guard');return;}
 const dir=Math.sign(a.x-b.x)||-a.face;
 const wanted=styles[a.profile.style].dash;
 const distance=Math.abs(clamp(a.x+dir*wanted,16,ARENA_W-16)-a.x);
 if(distance<14){cue('No room to backstep · try Guard');return;}
 bladeBind=null;
 a.pose='dash';a.busy=tick+145;a.dash=tick+670;
 a.slide=dir*distance/.12;a.slideUntil=tick+120;a.dashCurve=true;
 b.pose='guard';b.busy=tick+145;
 nextAI=tick+380;rivalReadUntil=tick+450;
 roundRead('Backstep · reset your spacing','blade-retreat');cue('Blade backstep · no damage');
 fightAudio.play('dash');
}
function updateBladeBind(){
 if(!bladeBind)return false;
 if(tick>=bladeBind.expires){releaseBladeBind(false);return false;}
 if(tick>=bladeBind.ready&&!bladeBind.shown){
  bladeBind.shown=true;roundRead('Guard to parry · Dash to retreat','blade-ready');
 }
 return true;
}
function roundRead(label='',state=''){
 const el=$('#roundRead');
 if(el.textContent!==label)el.textContent=label;
 if(el.dataset.read!==state)el.dataset.read=state;
 el.hidden=!label;
}
type BossState={id:BossId,max:number,pattern:number,next:number,opening:number,second:boolean,
 tell:{beat:BossBeat,at:number,x:number,face:number}|null};
let boss:BossState|null=null;
function chooseBoss(id:BossId|null,max=100){
 boss=id?{id,max,pattern:0,next:tick+650,opening:0,second:false,tell:null}:null;
 $('#bossMark').hidden=true;roundRead();
 if(id)$('#enemyName').textContent=bossRoster[id].name;
}
function canPunishBoss(){return !!boss&&tick<boss.opening;}
function useBossOpening(){
 if(!canPunishBoss()||!boss)return 0;
 boss.opening=0;energy1=Math.min(100,energy1+12);roundRead('Counter landed · +12 Aura','counter');
 return 6;
}
function bossPace(a:Body,b:Body){
 if(!boss)return 0;
 const gap=a.x-b.x;
 if(boss.opening&&tick>=boss.opening){boss.opening=0;roundRead();}
 if(boss.tell){
  if(tick<boss.tell.at)return 0;
  const {beat,x,face}=boss.tell;
  boss.tell=null;$('#bossMark').hidden=true;b.pose=beat.move==='sweep'?'low-kick':beat.move==='cleave'?'heavy':'special';
  b.busy=tick+beat.open;
  let contact=bossContact(beat,beat.move==='mark'?x:b.x,face,{x:a.x,y:a.y,crouch:a.crouch,guard:a.guard>tick,guardLow:a.guardLow});
  if(contact==='hit'&&(tick<phaseUntil||tick<parryUntil)){
   if(tick<parryUntil){parryUntil=0;
    if(parryPower>0){
     pulses.push({delay:0,at:tick+40,damage:parryPower,reach:72,target:'near',push:14,stun:180,hitHeal:0,x:a.x,face:a.face,kind:'light',burnCount:0,burnDamage:0,castName:parryCounterName});
     pulses.sort((p,q)=>p.at-q.at);parryPower=0;
    }
   }else if(dodgeAura){energy1=Math.min(100,energy1+dodgeAura);dodgeAura=0;}
   contact='evade';
  }
  boss.next=tick+beat.open+(boss.second?250:370);
  if(contact==='evade'){
   boss.opening=tick+beat.open;roundRead('Boss open · counter now','punish');cue(beat.name+' evaded');
   if(beat.move==='mark')effect(x,FLOOR_FOR_FX,1.35,'wave');
   paint();
  }else{
   boss.opening=0;
   const guarded=contact==='guard'||tick<braceUntil;
   const god=mode==='training'&&$<HTMLInputElement>('#godMode').checked;
   if(!god)p1=Math.max(0,p1-(guarded?Math.ceil(beat.damage*.35):beat.damage));
   combo=0;
   if(!god&&!guarded){
    a.pending=null;a.queue=null;a.chainFrom=null;a.chainUntil=0;a.slideUntil=0;a.stun=tick+225;a.pose='hit';
    a.x=clamp(a.x+face*12,16,ARENA_W-16);
   }
   effect(beat.move==='mark'?x:a.x,FLOOR_FOR_FX-a.y,1.35,guarded?'guard':'strike');
   roundRead();cue(god?'God Mode · no damage':guarded?'Boss attack guarded':beat.name+' hit');paint();
   if(p1<=0)void finish('loss');
  }
  return 0;
 }
 if(tick<boss.next||b.stun>tick||b.busy>tick)return 0;
 if(boss.opening)boss.opening=0;
 if(Math.abs(gap)>96)return Math.sign(gap)*(boss.second?.83:.7);
 const second=p2<=boss.max*.5;
 if(second&&!boss.second){boss.second=true;boss.pattern=0;}
 const beat=bossBeat(boss.id,boss.pattern++,boss.second);
 b.face=gap>=0?1:-1;
 boss.tell={beat,at:tick+beat.read,x:a.x,face:b.face};
 b.pose='wind';b.busy=tick+beat.read;
 const mark=$('#bossMark');
 if(beat.move==='mark'){
  mark.style.left=100*(a.x-beat.range)/ARENA_W+'%';mark.style.width=200*beat.range/ARENA_W+'%';mark.hidden=false;
 }
 roundRead((boss.second?'Phase II · ':'')+beat.tell,'boss-'+beat.move);
 return 0;
}
let ascendantPhase=false,eclipse:EclipseSurge|null=null;
function clearEclipse(){
 eclipse=null;ascendantPhase=false;
 const mark=$('#bossMark');mark.hidden=true;delete mark.dataset.eclipse;
}
function runEclipse(a:Body,b:Body){
 if(!ascendant())return false;
 const phase=beginEclipse(p2,ascendantPhase,tick,b.x);
 if(phase){
  ascendantPhase=true;eclipse=phase;rivalPlan=null;
  b.pending=null;b.queue=null;b.chainFrom=null;b.chainUntil=0;b.slideUntil=0;b.busy=phase.due;b.pose='wind';
  rivalLaunchUntil=0;
  $('#mapTitle').textContent='ECLIPSE GATE · FINAL PHASE';
  const mark=$('#bossMark');mark.dataset.eclipse='true';mark.hidden=false;
  mark.style.left=100*(phase.x-ECLIPSE_RANGE)/ARENA_W+'%';mark.style.width=200*ECLIPSE_RANGE/ARENA_W+'%';
  fightAudio.play('warning');roundRead('Eclipse Surge · jump, retreat, or low guard','eclipse');cue('Phase II · Eclipse Surge');return true;
 }
 if(!eclipse)return false;
 const result=eclipseContact(eclipse,tick,a.x,a.y,(a.guard>tick&&a.guardLow)||tick<braceUntil);
 if(result==='pending')return true;
 const center=eclipse.x;eclipse=null;
 const mark=$('#bossMark');mark.hidden=true;delete mark.dataset.eclipse;
 effect(center,FLOOR_FOR_FX,1.9,'wave',b.face);
 b.busy=tick+290;b.openUntil=tick+375;nextAI=Math.max(nextAI,tick+420);
 if(result==='escaped'||tick<phaseUntil){
  rivalReadUntil=tick+375;roundRead('Surge missed · counter now','punish');cue('Eclipse Surge evaded');return true;
 }
 const guarded=result==='guarded'||tick<parryUntil;
 if(tick<parryUntil)parryUntil=0;
 p1=Math.max(0,p1-(guarded?4:ECLIPSE_DAMAGE));combo=0;
 if(!guarded){a.pending=null;a.queue=null;a.chainFrom=null;a.chainUntil=0;a.slideUntil=0;a.stun=tick+215;a.pose='hit';}
 roundRead();cue(guarded?'Eclipse Surge guarded':'Eclipse Surge hit');paint();if(!p1)void finish('loss');
 return true;
}
const CHAOS_BEST='rb-samurai-chaos-best-wave';
let wave=1,waveSeed=0,nextWaveAt=0,waveStats=chaosWave(1,0);
let rush=freshRush(),rushStarted=false,rushHudAt=0;
const rushPrep=()=>mode==='rush'&&!active&&!rushStarted;
function resetRushBuild(){
 rush=freshRush();rushStarted=false;rushHudAt=0;
 affinity=freshAffinity();affinity.points=2;
}
function paintRush(result?:'win'|'loss'){
 const el=$('#rushSummary');el.hidden=mode!=='rush';
 if(mode!=='rush')return;
 const saved=readNumber(RUSH_BEST),record=saved?' · Best '+rushTime(saved):'';
 const splits=rush.splits.length?' · Splits '+rush.splits.map(rushTime).join(' / '):'';
 el.textContent=result?'Boss Rush '+(result==='win'?'clear':'ended')+' · '+rushTime(rush.elapsed)+splits+record:
  !active?'Three bosses · same health and build between fights'+record:
  'Rush '+wave+'/'+rushCourse.length+' · '+rushTime(rush.elapsed)+record;
}
let relicRun=freshRelics(),dashDelay=670,paceBoost=1,waveAura=0,hitAura=0;
let pendingRelic=0,relicFrameAsleep=false;
function updateRelics(){
 const next=relicStats(relicRun);dashDelay=next.dashDelay;paceBoost=next.speed;waveAura=next.waveAura;hitAura=next.hitAura;
 const panel=$('#relicPick'),inReward=waveMode()&&pendingRelic>0;
 panel.hidden=!inReward;
 $('#arena').toggleAttribute('data-reward',inReward);
 if(inReward)root.querySelectorAll<HTMLButtonElement>('[data-relic]').forEach(b=>{
  const kind=b.dataset.relic as Relic;
  b.disabled=!canClaimRelic(relicRun,pendingRelic,kind);
  const line=b.querySelector('small')!;
  line.textContent=kind==='heal'?`Restore ${Math.min(28,100-p1)} health now.`:relics[kind].detail+' '+relicRun[kind]+'/2';
 });
 const summary=$('#relicSummary');
 summary.hidden=!waveMode()||!relicRun.stride&&!relicRun.channel;
 summary.textContent=[relicRun.stride?'Flashstep '+relicRun.stride+'/2':'',relicRun.channel?'Spirit Battery '+relicRun.channel+'/2':''].filter(Boolean).join(' · ');
}
function chooseRelic(kind:Relic){
 if(!active||!waveMode()||!pendingRelic)return;
 const result=claimRelic(relicRun,pendingRelic,kind);
 if(!result)return;
 relicRun=result.next;pendingRelic=0;
 p1=Math.min(100,p1+result.heal);
 const resume=relicFrameAsleep;
 relicFrameAsleep=false;nextWaveAt=Math.max(nextWaveAt,tick+170);
 updateRelics();cue(relics[kind].name+' earned');paint();
 if(resume){last=0;lifecycle.frame(frame);}
}
let equippedSkill=-1,soloSkillClock=freshSkillClock(),soloFusionAt=0;
let fusionSerial=0,fusionConfirms:[FusionConfirm|null,FusionConfirm|null]=[null,null];
let discipline:Discipline|'none'='none', affinity=freshAffinity(), selectedSkill=0,powerCost=0,nextPowerRead=0, nextSpell=0, nextUltimate=0, braceUntil=0, parryUntil=0, phaseUntil=0, parryPower=0, dodgeAura=0;
type TimedPulse=SpellPulse&{puppet?:true;arsenal?:{lane:'low'|'high'|'any';lift:number;owner:0|1;pulse?:number|undefined;contactY?:number|undefined};artSlot?:number|undefined;fusion?:{id:number;index:number};laneOverride?:'high'|'low';finisher?:FusionBranch;finisherHit?:boolean;at:number;x:number;face:number;kind:Discipline;burnCount:number;burnDamage:number;castName:string;linked?:boolean;techLink?:boolean;ultimate?:boolean};
let phaseName='Night Slip',parryName='Dawn Guard',parryCounterName='Solar Reversal';
let pulses:TimedPulse[]=[],disciplineFx:DisciplineFx[]=[];
let puppetSquads:PuppetSquad[]=[],remotePuppets:PuppetWire[]=[];
let tides=[freshTide(),freshTide()] as const,remoteTides:TideWire[]=[];
let cinematicFinishers=[freshFinisher(),freshFinisher()] as const,remoteFinishers:FinisherWire[]=[];
function tidePower(side:0|1,evt:TimedPulse,g:Body,clean:boolean){
 // Burns, autonomous summons and composite fusion routes are not stand-alone
 // Tide catalysts. Fusion and its one-time finisher already own their damage
 // and contact contracts, so neither should leave nor consume a Tide mark.
 if(evt.puppet||evt.fusion||evt.finisherHit||evt.target==='burn'||evt.damage<=0)return null;
 return react(tides[side],evt.kind,tick,g.x,g.y,evt.castName,clean);
}
function applyTide(side:0|1,r:ReturnType<typeof react>,g:Body){
 if(!r)return;
 g.stun=Math.max(g.stun,tick+r.stun);
 if(r.lift){
  g.airUntil=0;g.y=Math.max(3,g.y);g.vy=Math.max(g.vy,r.lift);
  // A confirmed melee-to-art cancel already earned a follow-up. Lift both
  // fighters into its real aerial route rather than leave a ground-only prompt.
  const f=fighters[side];if(f.chainFrom==='technique-ground'&&tick<f.chainUntil&&f.stun<=tick&&Math.abs(f.x-g.x)<=55){
   f.airUntil=0;f.y=Math.max(3,f.y);f.vy=135;f.chainFrom='launch';f.chainAt=tick+32;f.chainUntil=tick+(mode==='match'?265:220);g.stun=Math.max(g.stun,tick+340);
  }
 }
 if(r.heal){if(side===0)p1=Math.min(100,p1+r.heal);else p2=Math.min(100,p2+r.heal);}
 if(r.refund){if(side===0)energy1=Math.min(100,energy1+r.refund);else energy2=Math.min(100,energy2+r.refund);}
}

function summonWait(side:0|1,school:Discipline,slot:number){
 const tier=school==='necromancer'?puppetTier(slot):0;if(!tier)return 0;
 if(mode==='match'&&pixel?.seat==='guest')return remotePuppets.find(p=>p[0]===side&&p[1]>=tier)?.[2]??0;
 const s=puppetSquads.find(p=>p.side===side&&p.count>=tier);
 return s?Math.ceil(Math.max(0,s.until-tick)/100):0;
}
function summonAllowed(side:0|1,school:Discipline,slot:number){
 const tier=school==='necromancer'?puppetTier(slot):0;
 if(!tier)return true;
 if(puppetSquads.some(p=>p.side===side&&p.until>tick&&p.count>=tier)){cue('Puppets are still active');return false;}
 return true;
}
function summonPuppets(side:0|1,school:Discipline,slot:number){
 const count=school==='necromancer'?puppetTier(slot):0;if(!count)return;
 const f=fighters[side];
 puppetSquads=puppetSquads.filter(p=>p.side!==side);
 puppetSquads.push(createPuppets(side,count,tick,f.x,f.face<0?-1:1));
}
function advanceSummons(dt:number){
 const before=puppetSquads.length;puppetSquads=puppetSquads.filter(s=>{
  const f=fighters[s.side],g=fighters[s.side===0?1:0];
  return advancePuppets(s,tick,dt,f,g,(p,damage)=>{
   const evt:TimedPulse={puppet:true,delay:0,at:tick,x:g.x,face:p.face,kind:'necromancer',target:'spot',reach:0,damage,push:2,stun:80,hitHeal:0,burnCount:0,burnDamage:0,castName:'Puppet blade',arsenal:{lane:'low',lift:0,owner:s.side,contactY:g.y+10}};
   if(mode==='match')queueMatchPulse(s.side,evt);else{pulses.push(evt);pulses.sort((a,b)=>a.at-b.at);}
  });
 });
 if(before!==puppetSquads.length)updatePracticeReset();
}

let artProbeVersion=0,lastArtProbeVersion=-1,lastArtProbeCount=-1;
type ActiveArsenal={checkedAt?:number;strike:Strike;school:Discipline;slot:number;side:0|1;name:string;linked:boolean;heal:number};
let arsenal:ActiveArsenal[]=[];
type LearnedMotion={geometry:SkillMotion;side:0|1;at:number;plan:ReturnType<typeof activeSkill>;spent:number;linked:boolean};
let learnedMotions:LearnedMotion[]=[];
function startLearnedMotion(side:0|1,school:Discipline,slot:number,f:Body,g:Body,plan:ReturnType<typeof activeSkill>,linked:boolean){
 if(slot<0||!skillProfile(school,slot))return false;
 const face=f.face,mark=f.x+face*Math.min(mode==='match'?110:95,Math.abs(g.x-f.x));
 const geometry:SkillMotion={school,slot,origin:{x:f.x,y:f.y},mark,face,firstDelay:linked?Math.min(plan.pulses[0]?.delay??0,195):plan.pulses[0]?.delay??0,linked};
 learnedMotions.push({geometry,side,at:tick,plan,spent:0,linked});
 f.visualCast=learnedCast(school,slot,tick,f.busy,linked);
 powerFx(school,f.x,FLOOR-f.y,face,false,slot===9,{slot,span:Math.round(Math.abs(mark-f.x)),delay:geometry.firstDelay,resolved:false,owner:side,linked});
 return true;
}
function advanceLearnedMotions(){
 for(const a of learnedMotions){
  const f=fighters[a.side],g=fighters[a.side===0?1:0],age=tick-a.at,geo=a.geometry;
  for(const [i,pulse] of a.plan.pulses.entries()){
   if(a.spent&(1<<i))continue;
   const z=skillZone(geo,pulse,i,age,f);if(!z||!zoneHits(z,g))continue;
   a.spent|=1<<i;
   if(mode==="training"&&a.side===1)continue;
   const linked=a.linked&&i===0;
   const push=motionPush(z,pulse,f,g),direction=geo.face;
   const evt:TimedPulse={...pulse,at:tick,x:g.x,face:direction,kind:geo.school,burnCount:0,burnDamage:0,castName:a.plan.name,artSlot:geo.slot,linked,techLink:linked,ultimate:geo.slot===9,arsenal:{lane:z.lane,lift:i===a.plan.pulses.length-1?z.lift:0,owner:a.side,pulse:i,contactY:clamp(z.y,g.y+5,g.y+(g.crouch?18:34))},push:push*direction};
   if(mode==='match')queueMatchPulse(a.side,evt);else {pulses.push(evt);pulses.sort((x,y)=>x.at-y.at);}
  }
  if(a.linked&&age>geo.firstDelay+(skillProfile(geo.school,geo.slot)?.window??0)&&!(a.spent&1)){
   a.linked=false;if(mode==='match')matchComboContact(a.side,false);else {combo=0;comboEnd=0;}
  }
 }
 learnedMotions=learnedMotions.filter(a=>tick-a.at<motionDuration(a.geometry.school,a.geometry.slot,a.plan));
}

function startArsenal(side:0|1,school:Discipline,slot:number,f:Body,g:Body,tech:ReturnType<typeof activeSkill>,linked:boolean){
 if(side===0&&accuracyDrill()){
  const answer=clashResponse(school,slot,$<HTMLSelectElement>('#accuracyPose').value);
  if(answer)startArsenal(1,answer[0],answer[1],g,f,activeSkill(answer[0],1023,answer[1]),false);
 }
 const name=arsenalArt(school,slot);
 if(!name)return startLearnedMotion(side,school,slot,f,g,tech,linked);
 const strike=castArt(name,tick,f,g);
 f.visualCast=learnedCast(school,slot,tick,f.busy,linked);
 arsenal.push({strike,school,slot,side,name:tech.name,linked,heal:tech.pulses[0]?.hitHeal??0});
 // The same coordinates and timing drive the visual and collision on both seats.
 powerFx(school,strike.x,FLOOR-strike.y,strike.d,false,false,{slot,span:Math.round(Math.abs(strike.mark-strike.x)),delay:0,resolved:false,owner:side});
 return true;
}
function advanceArsenal(dt:number){
 if(arsenal.length+learnedMotions.length>=2){
  const shots=[...arsenal,...learnedMotions];
  const removed=new Set<ActiveArsenal|LearnedMotion>();
  for(const a of shots)for(const b of shots){
   if(removed.has(a)||removed.has(b)||a.side===b.side)continue;
   const hit=detectClash(a,b,tick,dt,fighters);
   if(!hit)continue;
   const rule=clashes[hit.key];
   removed.add(a);if(!rule.keep)removed.add(b);
   powerFx(rule.first[0],hit.x,FLOOR-hit.y,hit.dir,false,false,{slot:rule.first[1],span:0,delay:0,resolved:true,owner:a.side,pulse:0,clash:hit.key});
   cue(rule.name+' · '+(rule.keep?'Wall held':'Both attacks cancelled'));
  }
  if(removed.size){arsenal=arsenal.filter(a=>!removed.has(a));learnedMotions=learnedMotions.filter(a=>!removed.has(a));}
 }
 advanceLearnedMotions();
 for(let i=arsenal.length-1;i>=0;i--){
  const ball=arsenal[i]!;
  if(ball.strike.name!=='Fireball')continue;
  let first:ReturnType<typeof steamContact>=null;
  for(const wall of arsenal){
   if(wall.side===ball.side||wall.strike.name!=='Ice Wall')continue;
   const contact=steamContact(ball.strike,wall.strike,tick,fighters[wall.side],ball.checkedAt);
   if(contact&&(!first||contact.at<first.at))first=contact;
  }
  ball.checkedAt=tick;
  if(!first)continue;
  arsenal.splice(i,1);
  powerFx('fire',first.x,FLOOR-first.y,ball.strike.d,false,false,{slot:ball.slot,span:0,delay:0,resolved:true,owner:ball.side,pulse:0,steam:true});
  cue('Steam clash · Ice Wall stopped Fireball');
 }
 for(const a of arsenal){
  const f=fighters[a.side],g=fighters[a.side===0?1:0];
  advanceArt(a.strike,tick,f,g,g.crouch,(damage,push,lift,stun,low,pulse)=>{
   if(mode==="training"&&a.side===1)return; // Practice wall is defensive only.
   const lane=low?'low':a.strike.name==='Thunder Strike'||a.strike.name==='Thunderstorm'?'any':'high';
   const face=a.strike.hits[pulse]?.face??a.strike.d;
   const evt:TimedPulse={delay:0,damage,reach:0,target:'near',push:push*face,stun,hitHeal:a.heal,at:tick,x:g.x,face,kind:a.school,burnCount:0,burnDamage:0,castName:a.name,artSlot:a.slot,linked:a.linked,techLink:a.linked,arsenal:{lane,lift,owner:a.side,pulse,contactY:a.strike.hits[pulse]?.y}};
   a.linked=false;
   if(mode==='match')queueMatchPulse(a.side,evt);else {pulses.push(evt);pulses.sort((x,y)=>x.at-y.at);}
  });
  f.x=clamp(f.x,16,ARENA_W-16);g.x=clamp(g.x,16,ARENA_W-16);
 }
 arsenal=arsenal.filter(a=>tick-a.strike.at<artSpecs[a.strike.name][2]);
 if(mode==='training'&&!arsenal.length&&!learnedMotions.length&&!pulses.length)updatePracticeReset();
}
function contactFor(evt:TimedPulse,f:Body,g:Body){
 return evt.arsenal?{origin:g.x,directed:false,lane:evt.arsenal.lane,miss:null}:powerContact(evt,f,g);
}
function arsenalLift(evt:TimedPulse,g:Body){if(evt.arsenal?.lift){g.airUntil=0;g.y=Math.max(3,g.y);g.vy=Math.max(g.vy,evt.arsenal.lift);}}
function resolveArtVisual(evt:TimedPulse){return evt.artSlot===undefined?undefined:{slot:evt.artSlot,span:0,delay:0,resolved:true,owner:evt.arsenal?.owner,pulse:evt.arsenal?.pulse};}
function powerImpactY(evt:TimedPulse,target:Body,hit:boolean,lane:string,caster:Body){
 if(hit&&evt.arsenal?.contactY!==undefined)return clamp(FLOOR-evt.arsenal.contactY+20,0,ARENA_H);
 return (evt.artSlot===undefined?FLOOR_FOR_FX:FLOOR)-(hit?target.y:lane==='low'?0:caster.y);
}
function expireArt(f:DisciplineFx){const name=f.art&&f.art.owner!==undefined&&!f.art.resolved?arsenalArt(f.kind,f.art.slot):undefined;return tick-f.at>(name?artSpecs[name][2]:f.art?.owner!==undefined&&!f.art.resolved&&f.art.slot>=0?motionDuration(f.kind,f.art.slot,activeSkill(f.kind,1023,f.art.slot)):620);}

let awakeUntil=0,nextAwake=0,nextSpirit=0,awakeStage=0,awakeStarted=0;
const awakenedSchool=():Discipline|null=>active&&advancedPowers()&&discipline!=='none'&&tick<awakeUntil?discipline:null;
const evolutionFor=(f:Body)=>{
 if(mode==='match'){const m=matchPowers[f===fighters[0]?0:1];return active&&m.school!=='none'&&m.awakeStage===2&&tick<m.awakeUntil?havocEvolutions[m.school]:null;}
 const school=awakenedSchool();return school&&f===fighters[0]&&awakeStage===2?havocEvolutions[school]:null;
};
const awakeningFor=(f:Body)=>{
 const evolved=evolutionFor(f);if(evolved)return evolved;
 if(mode==='match'){const side=f===fighters[0]?0:1,m=matchPowers[side];return active&&m.school!=='none'&&tick<m.awakeUntil?havocAwakenings[m.school]:null;}
 const school=awakenedSchool();return school&&f===fighters[0]?havocAwakenings[school]:null;
};

const canDiscipline=()=>havocSolo()||mode==='training'||ascendant()||waveMode();
const buildPrep=()=>rushPrep()||(ascendant()||havocSolo())&&!active;
const HAVOC_SKILL_POINTS=10; // Free training only. Career starts with zero.
const careerOwner=()=>getAuthSnapshot().user?.id??'guest';
const replayPanel=createReplayPanel(root,careerOwner);
const rankingPanel=createRankingPanel($('#pixelMatch'),careerOwner);
const competitive=mountCompetitive(root,()=>mode==='match'&&pixel&&!active?{id:pixel.id,owner:pixel.ownerId,seat:pixel.seat,fighter:pixelProfile(pixelPick).appearance??pixelProfile(pixelPick).id,school:pixelBuild.school,source:matchSource}:null,careerOwner,()=>replayPanel.open(),showing=>{root.dataset.gameplayActive=String(active||showing);if(!showing)pixelControls();});
let replayCapture:MatchReplayCapture|null=null,replayForce=false;
function archiveFight(){
 const capture=replayCapture;replayCapture=null;
 if(!capture)return;
 const replay=capture.finish();if(!replay)return;
 $('#replayNotice').textContent=$('#replayLobbyNotice').textContent='Saving round replay…';
 void saveReplay(capture.scope,replay).then(()=>{if(capture.scope===careerOwner()){ $('#replayNotice').textContent=$('#replayLobbyNotice').textContent=replay.partial?'Partial fight saved on this device.':'Fight replay saved on this device.';replayPanel.refresh();}}).catch(()=>{$('#replayNotice').textContent=$('#replayLobbyNotice').textContent='Replay storage unavailable.';});
}
$('#replayOpen').onclick=()=>{if(!active||roundBreak)replayPanel.open();};
$('#replayRoundOpen').onclick=()=>replayPanel.open();
$('#pixelReplayOpen').onclick=()=>{if(!active)replayPanel.open();};
$('#pixelRankOpen').onclick=()=>{if(!active){$<HTMLDetailsElement>('#havocStandings details').open=true;$('#havocStandings').scrollIntoView({block:'start'});}};

let havocTrial=false,careerRoundOwner:string|null=null,careerRoundSchool:Discipline|null=null,careerRoundFinished=false,careerNotice='';
const careerMode=()=>havocSolo()&&!havocTrial;
const careerScopeValid=()=>!careerMode()||!active||careerRoundOwner===careerOwner();
let cachedCareerOwner='',cachedCareer=readCareer(localStorage,'guest');
const careerCloud=createCareerCloud(localStorage,careerOwner,async (owner,event)=>{
 const scope=captureGameIdentity(owner),auth=await supabase.auth.getSession();assertGameIdentity(scope);
 if(auth.error||auth.data.session?.user.id!==owner)throw Error('Rich ID changed or session unavailable');
 const {data,error}=await supabase.rpc('rb_samurai_career_sync',{p_owner:owner,p_action:event?.action??'read',p_school:event?.school??null,p_node:event?.node??null,p_event_id:event?.id??null}).abortSignal(scope.controller.signal);
 assertGameIdentity(scope);if(error)throw error;return data as unknown as CareerReply;
},()=>{
 if(disposed)return;
 cachedCareerOwner='';if(careerMode()){
  const c=careerNow();
  if(active&&discipline!=='none'&&!careerCanSelect(c,discipline)){careerRoundFinished=true;careerRoundOwner=null;stopOfflineBattle();setHavocScreen(false);cue('Career synced · active school changed');}
  syncCareer();updateDiscipline();lastLiveSkillStamp='';lastQuickArtStamp='';
 }else if(mode==='match'){lastPixelBuildPaint='';paintPixelBuild();}
});
const accountCareer=(id:string)=>id==='guest'?readCareer(localStorage,id):careerCloud.snapshot(id);
function requestCareerSync(){if(careerOwner()!=='guest'&&(careerMode()||mode==='match'))void careerCloud.sync();}
function careerCloudLabel(){
 const s=careerCloud.status();
 return s.phase==='local'?s.reason:s.phase==='saved'?'Rich ID career synced':s.phase==='syncing'?'Syncing Rich ID career…':s.pending?s.pending+' career action'+(s.pending===1?'':'s')+' waiting to sync':s.reason||'Career sync pending';
}
function careerNow(){const owner=careerOwner();if(cachedCareerOwner!==owner){cachedCareerOwner=owner;cachedCareer=accountCareer(owner);}return cachedCareer;}
function refreshCareer(){cachedCareerOwner=careerOwner();cachedCareer=accountCareer(cachedCareerOwner);return cachedCareer;}
function writeCareer(owner:string,c:ReturnType<typeof readCareer>,action:CareerAction,school:Discipline,node:number|null){
 if(owner!==careerOwner())return false;
 const ok=owner==='guest'?saveCareer(localStorage,owner,c):careerCloud.enqueue(owner,action,school,node);
 if(!ok){refreshCareer();return false;}
 cachedCareerOwner=owner;cachedCareer=owner==='guest'?c:careerCloud.snapshot(owner);return true;
}
function syncCareer(){
 if(!careerMode()||discipline==='none')return;
 const c=careerNow();
 if(!careerCanSelect(c,discipline)){discipline=c.focus!;$<HTMLSelectElement>('#discipline').value=discipline;}
 const school=careerSchool(c,discipline);
 affinity.skills=school.skills;affinity.points=careerPoints(c,discipline);equippedSkill=school.slot;
}
function persistCareerEquip(){
 if(!careerMode()||discipline==='none'||!careerScopeValid())return false;
 const c=refreshCareer();return equipCareerSkill(c,discipline,equippedSkill)&&writeCareer(careerOwner(),c,'equip',discipline,equippedSkill);
}
function spendActiveSkill(index:number){
 if(!careerMode())return spendAffinity(affinity,index,mode==='training');
 if(discipline==='none'||!careerScopeValid())return false;
 const owner=careerOwner(),c=refreshCareer();
 if(!learnCareerSkill(c,discipline,index)||!writeCareer(owner,c,'learn',discipline,index)){cue('Skill save unavailable');return false;}
 syncCareer();return true;
}
function beginCareerBattle(){careerRoundFinished=false;careerRoundOwner=careerMode()?careerOwner():null;careerRoundSchool=careerMode()&&discipline!=='none'?discipline:null;careerNotice='';}
function endCareerBattle(){
 if(careerRoundFinished||!careerRoundOwner||!careerRoundSchool||careerRoundOwner!==careerOwner())return;
 careerRoundFinished=true;
 if(totalHealth(1)>=300){careerNotice='Land at least one hit to earn battle credit';return;}
 const c=refreshCareer(),school=careerRoundSchool,before=careerPoints(c,school);
 if(!completeCareerBattle(c,school))return;
 if(!writeCareer(careerRoundOwner,c,'battle',school,null)){careerNotice='Career save unavailable';return;}
 syncCareer();
 const data=careerSchool(c,school),earned=careerPoints(c,school)>before;
 careerNotice=earned?'Skill point earned · learn in the arena':data.battles%10+'/10 battles toward next point';
}
function careerStatus(){
 if(!careerMode()||discipline==='none')return '';
 const c=careerNow(),entry=careerSchool(c,discipline),count=treeCount(entry.skills),next=entry.battles>=100?0:10-entry.battles%10;
 return count===10?'MASTERED · choose your next school':entry.battles+' completed battles · '+careerPoints(c,discipline)+' skill points · '+(next?next+' battles to next point':'Spend your earned points');
}
function paintCareerTree(){
 const panel=$('#careerProgress');panel.hidden=!careerMode()||discipline==='none';
 $('#careerCloudTools').hidden=!careerMode()||careerOwner()==='guest';$('#careerCloudStatus').textContent=careerCloudLabel();$<HTMLButtonElement>('#careerSync').disabled=careerCloud.status().phase==='syncing';
 $('#havocTrialControl').hidden=!havocSolo();$<HTMLInputElement>('#havocTrial').disabled=active;
 if(panel.hidden)return;
 panel.textContent=careerStatus();
 const c=careerNow(),select=$<HTMLSelectElement>('#discipline');
 for(const option of Array.from(select.options))if(option.value!=='none')option.disabled=!careerCanSelect(c,option.value as Discipline);
 root.querySelectorAll<HTMLButtonElement>('#soloSchoolStrip [data-school-choice]').forEach(b=>{if(b.dataset.schoolChoice!=='none')b.disabled=active||!careerCanSelect(c,b.dataset.schoolChoice as Discipline);});
}

const soloLoadoutMode=():LoadoutMode|null=>havocSolo()?'havoc':ascendant()?'ascendant':null;
// Keep school edits in memory until the player explicitly saves them.
// Each mode has its own budget; an intentional empty draft is still a draft.
const schoolDrafts=new Map<string,SchoolLoadout>();
const schoolDraftKey=(mode:LoadoutMode,school:Discipline)=>mode+':'+school;
function rememberSchoolDraft(mode:LoadoutMode,school:Discipline,value:SchoolLoadout){
 if(validSchoolLoadout(mode,value))schoolDrafts.set(schoolDraftKey(mode,school),{skills:value.skills,slot:value.slot});
}
function currentSchoolDraft(mode:LoadoutMode,school:Discipline){
 return schoolDrafts.get(schoolDraftKey(mode,school))??readSchoolLoadout(localStorage,mode,school);
}
// Availability, caption, and click all resolve the same earned or legacy build.
function availableHavocLoadout(school:Discipline):{build:SchoolLoadout;earned:boolean}|null{
 const earned=careerSchool(careerNow(),school);
 if(earned.skills)return {build:{skills:earned.skills,slot:earned.slot},earned:true};
 const saved=currentSchoolDraft('havoc',school);
 return saved?{build:saved,earned:false}:null;
}
function loadoutStatus(mode:LoadoutMode,school:Discipline,value:SchoolLoadout){
 const saved=readSchoolLoadout(localStorage,mode,school);
 return saved&&saved.skills===value.skills&&saved.slot===value.slot?'Saved '+disciplines[school].label+' setup on this device.':
  saved||value.skills!==0||value.slot!==-1?'Edited · save this school to keep it after reload.':'Save this school’s setup on this device.';
}
function rememberSoloLoadout(){
 const key=soloLoadoutMode();
 if(key&&discipline!=='none'&&!active&&!careerMode())rememberSchoolDraft(key,discipline,{skills:affinity.skills,slot:equippedSkill});
}
function restoreSoloLoadout(){
 const key=soloLoadoutMode();if(!key||discipline==='none'||active)return;
 if(careerMode()){syncCareer();return;}
 const saved=currentSchoolDraft(key,discipline)??{skills:0,slot:-1};
 affinity.skills=saved.skills;affinity.points=(key==='havoc'?HAVOC_SKILL_POINTS:ASCENDANT_SKILL_POINTS)-treeCount(saved.skills);equippedSkill=saved.slot;
 $('#soloLoadoutStatus').textContent=loadoutStatus(key,discipline,saved);
}
function privateLoadout(school:PixelBuild['school']):PixelBuild{
 if(school==='none')return {school,skills:0,slot:-1};
 const saved=currentSchoolDraft('private',school)??{skills:0,slot:-1};
 $('#privateLoadoutStatus').textContent=loadoutStatus('private',school,saved);
 return {school,...saved};
}
function rememberPrivateLoadout(){
 if(!active&&pixelBuild.school!=='none')rememberSchoolDraft('private',pixelBuild.school,pixelBuild);
}
const accountBusy={solo:false,private:false},accountStamp={solo:'',private:''};
const accountHint='Account copies follow your Rich ID across devices. Loading replaces only the current draft.';
function paintAccountTools(kind:'solo'|'private'){
 const owner=getAuthSnapshot().user?.id,choice=accountSelection(kind);
 const stamp=String(owner??'')+':'+String(choice?.mode??'')+':'+String(choice?.school??'');
 if(accountStamp[kind]!==stamp){accountStamp[kind]=stamp;$('#'+kind+'AccountStatus').textContent=accountHint;}
 $('#'+kind+'AccountTools').hidden=!owner;
 $<HTMLButtonElement>('#'+kind+'AccountSave').disabled=accountBusy[kind]||(kind==='solo'?artSelectionLocked():active);
 $<HTMLButtonElement>('#'+kind+'AccountLoad').disabled=accountBusy[kind]||active;
}
function accountSelection(kind:'solo'|'private'):{mode:LoadoutMode;school:Discipline;value:SchoolLoadout}|null{
 if(kind==='private')return mode==='match'&&pixelBuild.school!=='none'?{mode:'private',school:pixelBuild.school,value:{skills:pixelBuild.skills,slot:pixelBuild.slot}}:null;
 const key=soloLoadoutMode();return key&&discipline!=='none'?{mode:key,school:discipline,value:{skills:affinity.skills,slot:equippedSkill}}:null;
}
async function accountAction(kind:'solo'|'private',action:'save'|'load'){
 const start=accountSelection(kind),owner=getAuthSnapshot().user?.id;
 if(!owner||!start||accountBusy[kind]||(action==='load'?active:kind==='solo'?artSelectionLocked():active))return;
 const status=$('#'+kind+'AccountStatus');
 accountBusy[kind]=true;paintAccountTools(kind);status.textContent=action==='save'?'Saving to Rich ID…':'Loading Rich ID build…';
 const stillSame=()=>!disposed&&getAuthSnapshot().user?.id===owner&&accountSelection(kind)?.mode===start.mode&&accountSelection(kind)?.school===start.school;
 try{
  const result=action==='save'?await saveAccountSchool(start.mode,start.school,start.value):await loadAccountSchool(start.mode,start.school);
  if(!stillSame())return;
  if(action==='save'){status.textContent='Saved '+disciplines[start.school].label+' to Rich ID. Use Load Rich ID build on your other device.';return;}
  const current=accountSelection(kind)!;
  if(active||current.value.skills!==start.value.skills||current.value.slot!==start.value.slot){status.textContent='Your draft changed while loading. No changes made; load again when ready.';return;}
  if(!result){status.textContent='No Rich ID build saved for this school yet.';return;}
  rememberSchoolDraft(start.mode,start.school,result);
  if(kind==='private'){pixelBuild={school:start.school,...result};paintPixelBuild();}
  else if(careerMode()){syncCareer();if(result.slot===-1||treeComplete(affinity.skills,result.slot)){equippedSkill=result.slot;persistCareerEquip();}updateDiscipline();status.textContent='Loaded earned equipment only. Career points sync separately with Rich ID.';return;}
  else{restoreSoloLoadout();updateDiscipline();}
  status.textContent='Loaded '+disciplines[start.school].label+' from Rich ID. Device save unchanged.';
 }catch{if(stillSame())status.textContent='Rich ID loadout unavailable. Your current draft and device save are unchanged.';}
 finally{accountBusy[kind]=false;if(!disposed){paintAccountTools(kind);if(!stillSame())status.textContent=accountHint;}}
}
let privateLoadoutInitialized=false;
function initializePrivateLoadout(){
 if(privateLoadoutInitialized)return;
 privateLoadoutInitialized=true;
 if(pixelBuild.school!=='none'&&currentSchoolDraft('private',pixelBuild.school))pixelBuild=privateLoadout(pixelBuild.school);
}
function switchPrivateSchool(school:PixelBuild['school']){
 initializePrivateLoadout();rememberPrivateLoadout();pixelBuild=privateLoadout(school);
}
function resetHavocBuild(){equippedSkill=-1;affinity=freshAffinity();affinity.points=havocTrial?HAVOC_SKILL_POINTS:0;selectedSkill=0;}
function resetAscendantBuild(){equippedSkill=-1;affinity=freshAffinity();affinity.points=ASCENDANT_SKILL_POINTS;selectedSkill=0;}
const powerMeter=$('#powerMeter'), techniqueMeter=$('#techniqueMeter');
const techniqueButton=$<HTMLButtonElement>('[data-action=technique]');
const throwButton=$<HTMLButtonElement>('[data-action=throw]');
const ultimateButton=$<HTMLButtonElement>('[data-action=ultimate]');
const ultimateMeter=$('#ultimateMeter');
const awakeButton=$<HTMLButtonElement>('[data-action=awaken]'),awakeMeter=$('#awakeMeter');
const resetPractice=$<HTMLButtonElement>('#resetSkills');
function updatePracticeReset(){resetPractice.disabled=(mode!=='training'&&active)||!affinity.skills||pulses.length>0||arsenal.length>0||learnedMotions.length>0||puppetSquads.length>0;}
function renderPowerReadiness(){
 if(active&&advancedPowers()&&discipline!=='none'){
  const ultimateUnlocked=!careerMode()||treeCount(affinity.skills)===10,awakeUnlocked=!careerMode()||treeCount(affinity.skills)>=5;
  const remain=Math.max(0,Math.ceil((nextUltimate-tick)/100)/10);
  const label=!ultimateUnlocked?'Master 10 arts':remain?remain.toFixed(1)+'s':energy1>=HAVOC_ULTIMATE_COST?'Ready · 80 Aura':energy1+'/80 Aura';
  const meter=evolutionFor(fighters[0])&&familyForm(fighters[0].profile.id,discipline)?'III · '+label:label;
  if(ultimateMeter.textContent!==meter)ultimateMeter.textContent=meter;
  putToggle(ultimateButton,'data-ready',ultimateUnlocked&&!remain&&energy1>=HAVOC_ULTIMATE_COST);if(ultimateButton.disabled===ultimateUnlocked)ultimateButton.disabled=!ultimateUnlocked;
  const awake=awakenedSchool(),left=Math.max(0,Math.ceil((nextAwake-tick)/100)/10),time=Math.max(0,Math.ceil((awakeUntil-tick)/100)/10);
  const evolveReady=canEvolve(affinity.skills,tick,awakeStarted,awakeUntil,awakeStage);
  const awakening=!awakeUnlocked?'Learn 5 arts':awake?(awakeStage===2?'Stage II · '+time.toFixed(1)+'s':evolveReady?'Evolve · '+Math.floor(energy1)+'/30 Aura':'Active · '+time.toFixed(1)+'s'):left?left.toFixed(1)+'s':energy1>=HAVOC_AWAKEN_COST?'Ready · 60 Aura':energy1+'/60 Aura';
  const awakeTitle=awake&&(awakeStage===2||evolveReady)?havocEvolutions[discipline]:havocAwakenings[discipline];
  if($('#awakeName').textContent!==awakeTitle.name)$('#awakeName').textContent=awakeTitle.name;
  if(awakeButton.title!==awakeTitle.tip)awakeButton.title=awakeTitle.tip;
  if(awakeMeter.textContent!==awakening)awakeMeter.textContent=awakening;
  putToggle(awakeButton,'data-ready',awakeUnlocked&&(evolveReady&&energy1>=HAVOC_EVOLVE_COST||!awake&&!left&&energy1>=HAVOC_AWAKEN_COST));if(awakeButton.disabled===awakeUnlocked)awakeButton.disabled=!awakeUnlocked;
  putToggle(awakeButton,'data-awake',!!awake);
 }
 if(active&&advancedPowers()&&discipline!=='none'){
  const cost=selectedTechnique(discipline).cost,left=Math.max(Math.ceil(Math.max(0,skillReadyAt(soloSkillClock,equippedSkill)-tick)/100),summonWait(0,discipline,equippedSkill))/10;
  const status=left>0?left.toFixed(1)+'s':energy1>=cost?'Ready · '+cost+' Aura':energy1+'/'+cost+' Aura';
  if(techniqueMeter.textContent!==status)techniqueMeter.textContent=status;
 }

 if(!powerCost||!active){powerMeter.hidden=true;return;}
 powerMeter.hidden=false;
 const remain=Math.max(0,Math.ceil((nextSpell-tick)/100)/10);
 const label=remain>0?remain.toFixed(1)+'s':energy1>=powerCost?'Ready':energy1+'/'+powerCost+' Aura';
 if(powerMeter.textContent!==label)powerMeter.textContent=label;
}
function selectedTechnique(kind:Discipline){return activeSkill(kind,affinity.skills,equippedSkill);}
function fillSkillSlot(id:string,info:string,school:Discipline,mask:number,slot:number,locked:boolean){
 const el=$<HTMLSelectElement>('#'+id),stamp=school+':'+mask;
 if(el.dataset.options!==stamp){
  el.replaceChildren(new Option('Standard · '+havocTechniques[school].name,'-1'));
  skillTrees[school].forEach((node,i)=>{if(treeComplete(mask,i))el.add(new Option(node.name,String(i)));});
  el.dataset.options=stamp;
 }
 el.value=String(unlockedActiveSkill(school,mask,slot)?slot:-1);el.disabled=locked;
 const tech=activeSkill(school,mask,Number(el.value));
 const damage=tech.pulses.reduce((sum,p)=>sum+p.damage,0),stats=damage?' · '+damage+' potential damage / '+tech.pulses.length+' hits':' · Defensive / movement';
 const label=tech.name+' · '+tech.cost+' Aura · '+(tech.cooldown/1000).toFixed(1)+'s cooldown'+stats+'. '+tech.tip;
 if($('#'+info).textContent!==label)$('#'+info).textContent=label;
}
function artSelectionLocked(){return active&&mode!=='training'&&!(havocPaused&&havocSolo());}
function canLearnSkill(index:number){
 return careerScopeValid()&&(ascendant()?!active:havocSolo()||mode==='training'||active||buildPrep())&&canDiscipline()&&discipline!=='none'&&treeCanBuy(affinity.skills,index)&&(mode==='training'||affinity.points>0);
}
const schoolMarks={none:'✦',earth:'◆',water:'≈',air:'〰',fire:'▲',light:'☀',dark:'◐',necromancer:'◇',summoner:'✧'} as const;
function paintSchoolStrip(id:string,selectId:string){
 const strip=$('#'+id),select=$<HTMLSelectElement>('#'+selectId);
 if(!strip.childElementCount){
  for(const option of Array.from(select.options)){
   const b=document.createElement('button');b.type='button';b.className='rs-btn';b.dataset.schoolChoice=option.value;
   const mark=document.createElement('span');mark.textContent=schoolMarks[option.value as keyof typeof schoolMarks]??'✦';mark.setAttribute('aria-hidden','true');
   const label=document.createElement('strong');label.textContent=option.textContent?.split(' · ')[0]??option.value;b.append(mark,label);
   b.onclick=()=>{if(select.disabled||select.value===option.value)return;select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));};
   strip.append(b);
  }
 }
 for(const b of Array.from(strip.querySelectorAll('button'))){b.disabled=select.disabled;b.setAttribute('aria-pressed',String(b.dataset.schoolChoice===select.value));}
}
function paintTreeProgress(id:string,mask:number){
 const el=$('#'+id),count=treeCount(mask);el.setAttribute('aria-valuenow',String(count));el.style.setProperty('--tree-progress',count*10+'%');
}
function paintNode(button:HTMLElement,index:number,learned:boolean,ready:boolean,name:string,cost:number,tip:string){
 button.querySelector('.rs-node-badge')!.textContent=(learned?'◆ LEARNED':ready?'◇ AVAILABLE':'▪ LOCKED')+' / '+String(index+1).padStart(2,'0');
 button.querySelector('.rs-node-art')!.textContent=name+' · '+cost+' Aura';
 button.title=tip;
}
function renderSkillInspector(){
 const panel=$('#skillInspector');
 if(!canDiscipline()||discipline==='none'){panel.hidden=true;return;}
 const forecast=skillForecast(discipline,affinity,selectedSkill);
 const skill=skillTrees[discipline][selectedSkill];
 if(!forecast||!skill){panel.hidden=true;return;}
 panel.hidden=false;$('#skillTitle').textContent=skill.name;
 const next=stagesToEarn.find(w=>w>=wave&&!(affinity.milestones&(1<<stagesToEarn.indexOf(w))));
 $('#skillRequirement').textContent=forecast.learned?'Learned':
  forecast.missing.length?'Requires '+forecast.missing.join(', '):
  ascendant()&&active?'Build locked until the fight ends.':
  !active&&!buildPrep()?'Start a fight to learn skills.':
  mode==='training'?'Free in Training':
  careerMode()?(affinity.points?'Earned point · learn this art':careerStatus()):
  affinity.points?'Costs 1 run skill point':
  ascendant()?'No points left. Reset your build between fights.':
  mode==='rush'?'Next points: clear the current boss':
  next?'Next point: clear wave '+next:'No skill points available';
 const list=$('#skillDelta');list.replaceChildren();
 const move=activeSkill(discipline,1023,selectedSkill),activeLine=document.createElement('li');
 activeLine.textContent='Active move: '+move.tip+' '+move.cost+' Aura; '+(move.cooldown/1000).toFixed(1)+'s cooldown.';
 list.append(activeLine);
 if(skill.capstoneText){const li=document.createElement('li');li.textContent=skill.capstoneText;list.append(li);}
 for(const stat of forecast.stats){
  const li=document.createElement('li');
  const suffix=stat.unit?' '+stat.unit:'';
  li.textContent=stat.label+': '+stat.from+' → '+stat.to+suffix;list.append(li);
 }
 const learn=$<HTMLButtonElement>('#learnSkill');
 learn.disabled=!canLearnSkill(selectedSkill);
 learn.textContent=forecast.learned?'Learned':forecast.missing.length?'Unlock prerequisite first':learn.disabled?'Not available yet':mode==='training'?'Try this skill':'Learn for 1 point';
 const equip=$<HTMLButtonElement>('#equipInspectedSkill');equip.disabled=!forecast.learned||artSelectionLocked()||equippedSkill===selectedSkill;equip.textContent=equippedSkill===selectedSkill?'Equipped':forecast.learned?'Equip this art':'Learn to equip';
}
function updateDiscipline(){
 const allowed=canDiscipline(),kit=allowed&&discipline!=='none'?disciplines[discipline]:null;
 $('#disciplineLab').hidden=!allowed;
 $('#havocLoadout').hidden=mode!=='solo'||active;
 $('#disciplineBranch').hidden=!kit;
 $('#masterHavocSkills').hidden=!kit||!(havocSolo()&&havocTrial&&!active||mode==='training');
 $<HTMLButtonElement>('#masterHavocSkills').disabled=affinity.skills===1023;
 $('#soloLoadoutSave').hidden=!kit||!soloLoadoutMode()||artSelectionLocked();
 $('#bringToPrivate').hidden=active;paintAccountTools('solo');
 if(kit&&discipline!=='none'){
  if(!unlockedActiveSkill(discipline,affinity.skills,equippedSkill))equippedSkill=-1;
  fillSkillSlot('activeSkillSlot','activeSkillInfo',discipline,affinity.skills,equippedSkill,artSelectionLocked());
  const key=soloLoadoutMode();if(key&&!artSelectionLocked())$('#soloLoadoutStatus').textContent=loadoutStatus(key,discipline,{skills:affinity.skills,slot:equippedSkill});
 }
 $<HTMLSelectElement>('#discipline').disabled=active;
 $<HTMLButtonElement>('#fillAura').hidden=mode!=='training'||!kit;
 $<HTMLButtonElement>('#fillAura').disabled=!active;
 $<HTMLButtonElement>('#resetSkills').hidden=(mode!=='training'&&!ascendant()&&!havocSolo())||!kit;
 $('#resetSkills').textContent=havocSolo()?'Reset Havoc tree':ascendant()?'Reset duel build':'Clear practice tree';
 updatePracticeReset();
 const technique=advancedPowers()&&discipline!=='none'?selectedTechnique(discipline):null;
 techniqueButton.hidden=!technique||!active;
 throwButton.hidden=!advancedPowers()||!active;
 const ultimate=advancedPowers()&&discipline!=='none'?havocUltimates[discipline]:null;
 ultimateButton.disabled=careerMode()&&treeCount(affinity.skills)<10;ultimateButton.hidden=!active||!ultimate;$('#ultimateName').textContent=ultimate?.name??'Ultimate';ultimateButton.title=ultimate?.tip??'';
 const awakening=advancedPowers()&&discipline!=='none'?havocAwakenings[discipline]:null;
 awakeButton.disabled=careerMode()&&treeCount(affinity.skills)<5;awakeButton.hidden=!active||!awakening;$('#awakeName').textContent=awakening?.name??'Awaken';awakeButton.title=awakening?.tip??'';
 $('#techniqueName').textContent=technique?.name??'Technique';
 techniqueButton.title=technique?.tip??'';
 $('#powerCastLabel').textContent=kit&&discipline!=='none'?abilityName(discipline,affinity):'Aura';
 $('#disciplineTips').textContent=kit&&discipline!=='none'?disciplineTip(discipline)+(advancedPowers()?' · '+(havocSolo()&&!active?'Earn one skill point per ten completed rounds with a real hit. Learn five arts to awaken; master ten for Ultimate and fusions. ':'')+(technique?technique.name+' (P / L3, '+technique.cost+' Aura): '+technique.tip:'')+(ultimate?' · Ultimate: '+ultimate.name+' (80 Aura). '+ultimate.tip:'')+(awakening?' · Awaken: '+awakening.name+' (60 Aura, six seconds). '+awakening.tip:''):''):'Classic Aura keeps the standard attacks. Choose a school for a different playstyle.';
 powerCost=kit&&discipline!=='none'?spellPlan(discipline,affinity).cost:0;renderPowerReadiness();
 $('#disciplinePoints').textContent=(kit?.label??'Power')+' skills · '+treeCount(affinity.skills)+'/10'+(mode==='training'?' · practice':' · '+affinity.points+' available');
 paintTreeProgress('soloTreeProgress',affinity.skills);
 if(kit)$('#disciplineBranch').dataset.element=discipline;
 const tree=discipline==='none'?null:skillTrees[discipline];
 root.querySelectorAll<HTMLButtonElement>('#disciplineBranch [data-skill]').forEach((button,i)=>{
  const skill=tree?.[i];if(!skill)return;
  const bought=treeComplete(affinity.skills,i),ready=treeCanBuy(affinity.skills,i),needs=treeNeeds[i]!.filter(n=>!treeComplete(affinity.skills,n)).map(n=>tree?.[n]?.name);
  const name=button.querySelector('strong')!,desc=button.querySelector('small')!;
  name.textContent=skill.name;
  const art=activeSkill(discipline as Discipline,1023,i);
  desc.textContent=needs.length?'Requires '+needs.join(' + '):skillDescription(skill);
  paintNode(button,i,bought,ready,art.name,art.cost,art.tip);
  button.dataset.state=bought?'learned':ready?'available':'locked';
  button.disabled=!tree;
  button.setAttribute('aria-pressed',String(i===selectedSkill));
 });
 if(!careerMode())for(const op of Array.from($<HTMLSelectElement>('#discipline').options))op.disabled=false;
 paintSchoolStrip('soloSchoolStrip','discipline');renderSkillInspector();paintCareerTree();

}
function resetDiscipline(){
 awakeUntil=nextAwake=nextSpirit=awakeStage=awakeStarted=0;
 puppetSquads=[];remotePuppets=[];cinematicFinishers=[freshFinisher(),freshFinisher()];remoteFinishers=[];remoteTerrain=undefined;tides=[freshTide(),freshTide()];remoteTides=[];soloSkillClock=freshSkillClock();soloFusionAt=0;fusionConfirms=[null,null];nextSpell=nextUltimate=braceUntil=parryUntil=phaseUntil=parryPower=dodgeAura=nextPowerRead=0;pulses=[];disciplineFx=[];arsenal=[];learnedMotions=[];
}
function powerFx(kind:Discipline,x:number,y:number,face:number,impact=false,ultimate=false,art?:import("./samurai-attack-fx").ArtVisual){
 if(art?.clash&&art.owner!==undefined){
  const rule=clashes[art.clash];
  disciplineFx=disciplineFx.filter(f=>{
   if(!f.art||f.art.owner===undefined||f.art.resolved)return true;
   const same=f.art.owner===art.owner;
   if(!same&&rule.keep)return true;
   const pair=same?rule.first:rule.second;
   return f.kind!==pair[0]||f.art.slot!==pair[1];
  });
 }
 if(art?.resolved&&art.owner!==undefined){
  const name=arsenalArt(kind,art.slot);
  if(art.pulse!==undefined){
   for(const f of disciplineFx)if(f.kind===kind&&f.art?.slot===art.slot&&f.art.owner===art.owner&&!f.art.resolved)f.art.spent=(f.art.spent??0)|(1<<art.pulse);
  }

  if(name&&['Fireball','Fire Wheel','Air Blade','Vine Whip','Thunderbolt','Ice Kick'].includes(name))
   disciplineFx=disciplineFx.filter(f=>!(f.kind===kind&&f.art?.slot===art.slot&&f.art.owner===art.owner&&!f.art.resolved));
 }
 disciplineFx.push({kind,x,y,at:tick,face,impact,ultimate,art});
 if(disciplineFx.length>12)disciplineFx.shift();artProbeVersion++;
 if(mode==='match'&&pixel?.seat==='host'&&active){matchFx.push({stamp:++matchFxSerial,kind,x:Math.round(clamp(x,0,ARENA_W)),y:Math.round(clamp(y,0,ARENA_H)),face:face<0?-1:1,impact,ultimate,art,at:tick});if(matchFx.length>3)matchFx.shift();}
}
function castVisual(slot:number,pulses:readonly SpellPulse[],f:Body,g:Body,linked:boolean):import('./samurai-attack-fx').ArtVisual{
 const first=pulses[0];return {slot,span:first&&first.target!=='spot'?Math.round(clamp((g.x-f.x)*f.face,10,Math.min(130,first.reach))):0,delay:first?Math.min(linked?195:800,first.delay):450,resolved:false};
}
// Clean grounded melee confirms can cancel recovery into a chosen elemental art.
 // A power-origin link, stun, whiff, pending strike or expired window cannot
 // create another free cancel. The same rule is used by the authoritative host.
 const meleePowerLinks=new Set<ChainLink>(['quick','low-strike','moon-link','elbow-link','palm-open','palm-double','palm-low','flash-link','dash-link','fang-link','rush-low','rush-finish','family-fire','family-water','family-spirit']);
 function meleePowerWindow(f:Body){
  return active&&!f.pending&&f.stun<=tick&&f.y<=8&&tick<=f.chainUntil&&f.chainFrom!==null&&meleePowerLinks.has(f.chainFrom);
 }
 // One explicit melee-to-art input may be prepared during a committed strike.
 // It is not a cast until an actual clean hit opens the existing cancel window.
 function bufferPowerIntent(side:0|1,kind:string):boolean{
  const f=fighters[side],p=f.pending;
  if(!p||f.stun>tick||mode!=='match'&&(side!==0||!advancedPowers()))return false;
  const state=mode==='match'?matchPowers[side]:null,school=state?.school??discipline,mask=state?.skills??affinity.skills;
  if(school==='none')return false;
  const catalyst=fusionAction(kind),direct=skillActionSlot(kind);
  if(!catalyst&&direct===null&&!['special','technique','ultimate','awaken'].includes(kind))return false;
  const slot=kind==='technique'?(state?.slot??equippedSkill):direct;
  if(slot!==null&&slot!==-1&&!unlockedActiveSkill(school,mask,slot))return false;
  if(catalyst&&(!fusionUnlocked(mask)||!fusionPlan(school,catalyst)))return false;
  if(mode!=='match'&&careerMode()&&(kind==='ultimate'&&treeCount(mask)!==10||kind==='awaken'&&treeCount(mask)<5))return false;
  const predicts=predictionFor(p,f);
  if(p.buffered||p.bufferedPower)return true;
  if(p.gateAim||p.kind==='special'||f.y>8||!predicts||!meleePowerLinks.has(predicts)||(p.after-tick>240&&p.variant!=='falling-fang')){
   if(side===0)cue('Power follows a clean grounded strike');return true;
  }
  // Snapshot the exact selected art, even if the player cycles the loadout
  // before impact. Only one strike OR one art owns this input slot.
  p.bufferedPower=kind==='technique'?SKILL_CAST_ACTIONS[slot!+1]!:kind;
  if(side===0){paintBufferedStrike(f);cue('Power queued · clean hit to link');}
  return true;
 }
 function clearPowerBuffer(f:Body){
  if(f.pending)delete f.pending.bufferedPower;
  delete f.confirmedPower;
 }
 function releaseConfirmedPower(side:0|1){
  const f=fighters[side],queued=f.confirmedPower;if(!queued)return;
  if(!active||roundBreak||nextWaveAt||f.stun>tick||f.pending||tick>queued.until||!meleePowerWindow(f)){delete f.confirmedPower;return;}
  if(tick<queued.at)return;
  delete f.confirmedPower;
  // All aura, skill, cooldown, support, and range rules still live in the
  // canonical commands; the buffer cannot bypass them or execute twice.
  command(side,queued.action);
 }
 function arcaneWindow(f:Body){
  return advancedPowers()&&discipline!=='none'&&meleePowerWindow(f);
 }
function arcaneReady(f:Body){return arcaneWindow(f)&&powerCost>0&&energy1>=powerCost&&tick>=nextSpell;}
const arcaneButton=$('#powerCastLabel').parentElement!;
function techniqueWindow(f:Body){
 return advancedPowers()&&discipline!=='none'&&meleePowerWindow(f);
}
function techniqueReady(f:Body){
 return active&&discipline!=='none'&&techniqueWindow(f)&&!summonWait(0,discipline,equippedSkill)&&tick>=skillReadyAt(soloSkillClock,equippedSkill)&&energy1>=selectedTechnique(discipline).cost;
}
function paintArcaneReady(updateHint=true){
 if(mode==='match')return;
 const ready=active&&arcaneReady(fighters[0]);
 const technique=techniqueReady(fighters[0]),linked=active&&discipline!=='none'&&meleePowerWindow(fighters[0]);
 putToggle(arcaneButton,'data-power-link',ready);putToggle(techniqueButton,'data-power-link',technique);
 putToggle(ultimateButton,'data-power-link',linked&&tick>=nextUltimate&&energy1>=HAVOC_ULTIMATE_COST);
 putToggle(awakeButton,'data-power-link',linked&&tick>=nextAwake&&tick>=awakeUntil&&energy1>=HAVOC_AWAKEN_COST&&fighters[0].y<2);
 if(techniqueButton.hasAttribute('data-arcane-ready')!==technique)putToggle(techniqueButton,'data-arcane-ready',technique);
 if(updateHint)updateBattleHint();
 putToggle(arcaneButton,'data-arcane-ready',ready);
}
function animateCast(f:Body,school:Discipline,beats:readonly {delay:number;school?:Discipline}[],end=f.busy){
 f.visualCast={at:tick,end,beats:(beats.length?beats:[{delay:0}]).map(p=>({at:tick+Math.max(0,p.delay),school:p.school??school})).sort((a,b)=>a.at-b.at)};
}
function castDiscipline(kind:Discipline,linked=false){
 const f=fighters[0],g=fighters[1],plan=spellPlan(kind,affinity),castName=abilityName(kind,affinity);
 if(tick<nextSpell){cue('Power recovering');return;}
 if(energy1<plan.cost){cue('Build '+plan.cost+' Aura for '+castName);return;}
 energy1-=plan.cost;nextSpell=tick+plan.cooldown;
 f.busy=tick+plan.recovery;f.pose='special';f.face=g.x>=f.x?1:-1;animateCast(f,kind,plan.pulses);
 if(plan.step){f.slide=plan.step*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;}
 if(plan.lift){f.airUntil=tick+plan.lift;f.y=Math.max(f.y,19);f.vy=0;}
 if(plan.heal)p1=Math.min(100,p1+plan.heal);
 if(plan.brace)braceUntil=tick+plan.brace;
 if(plan.parry){parryUntil=tick+plan.parry;parryPower=plan.parryPower;parryName='Dawn Guard';parryCounterName='Solar Reversal';}
 if(plan.phase){phaseUntil=tick+plan.phase;dodgeAura=plan.dodgeAura;phaseName='Night Slip';}
 const target=castMark('special',f.x,g.x);
 plan.pulses.forEach((pulse,i)=>pulses.push({...pulse,at:tick+pulse.delay,x:pulse.target==='spot'?target:f.x,face:f.face,kind,burnCount:plan.burnCount,burnDamage:plan.burnDamage,castName,linked:linked&&i===0}));
 pulses.sort((a,b)=>a.at-b.at);
 powerFx(kind,kind==='necromancer'?target:f.x,FLOOR_FOR_FX-f.y,f.face);
 fightAudio.play(linked?'counter':'cast');cue(linked?'Arcane Link · '+castName:castName);paintArcaneReady();updatePracticeReset();renderPowerReadiness();paint();
}
function castHavocTechnique(kind:Discipline,slot=equippedSkill){
 if(slot!==-1&&!unlockedActiveSkill(kind,affinity.skills,slot)){cue('Learn this skill first');return false;}
 const f=fighters[0],g=fighters[1],tech=activeSkill(kind,affinity.skills,slot);
 if(f.pending){cue('Finish the current move first');return false;}
 if(!summonAllowed(0,kind,slot))return false;
 if(skillReadyAt(soloSkillClock,slot)>tick){cue(tech.name+' recovering');return false;}
 if(energy1<tech.cost){cue('Build '+tech.cost+' Aura for '+tech.name);return false;}
 const linked=techniqueWindow(f);
 if(f.busy>tick&&!linked){cue('Finish the current move first');return false;}
 energy1-=tech.cost;chargeSkillClock(soloSkillClock,slot,tick,tech.cooldown);equippedSkill=slot;persistCareerEquip();$<HTMLSelectElement>('#activeSkillSlot').value=String(slot);$('#techniqueName').textContent=tech.name;techniqueButton.title=tech.tip;
 f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;
 f.busy=tick+230;f.pose='special';f.face=g.x>=f.x?1:-1;animateCast(f,kind,tech.pulses.map((p,i)=>({delay:castPulseBeat('technique',kind,p,i,linked).delay})));
 if(tech.step&&!arsenalArt(kind,slot)){f.slide=(linked&&kind==='air'?-12:tech.step)*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;}
 if(tech.lift&&!arsenalArt(kind,slot)){f.airUntil=tick+tech.lift;f.y=castHeight('technique',f.y);f.vy=0;}
 if(tech.heal)p1=Math.min(100,p1+tech.heal);
 if(tech.brace)braceUntil=Math.max(braceUntil,tick+tech.brace);
 if(tech.phase){phaseUntil=tick+tech.phase;dodgeAura=0;phaseName=tech.name;}
 if(tech.parry){parryUntil=tick+tech.parry;parryPower=12;parryName=tech.name;parryCounterName=tech.name;}
 const mark=castMark('technique',f.x,g.x);
 summonPuppets(0,kind,slot);
 const actualArt=startArsenal(0,kind,slot,f,g,tech,linked);
 if(!actualArt)tech.pulses.forEach((pulse,i)=>{
  const beat=castPulseBeat('technique',kind,pulse,i,linked),techLink=beat.techniqueLink;
  pulses.push({...pulse,reach:beat.reach,at:tick+beat.delay,
   x:pulse.target==='spot'?mark:f.x,face:f.face,kind,burnCount:0,burnDamage:0,castName:tech.name,artSlot:slot,linked:techLink,techLink,ultimate:slot===9});
 });
 pulses.sort((a,b)=>a.at-b.at);
 if(!actualArt)powerFx(kind,kind==='necromancer'?mark:f.x,FLOOR-(tech.pulses[0]?.target==='ground'||tech.pulses[0]?.target==='spot'?0:f.y),f.face,false,slot===9,castVisual(slot,tech.pulses,f,g,linked));
 fightAudio.play('cast');cue(linked?tech.name+' · technique link':tech.name);paintArcaneReady();renderPowerReadiness();paint();return true;
}
function castAwakening(kind:Discipline){
 if(careerMode()&&treeCount(affinity.skills)<5){cue('Learn five arts to awaken');return;}
 const f=fighters[0],form=havocAwakenings[kind];
 if(tick<awakeUntil){
  if(!canEvolve(affinity.skills,tick,awakeStarted,awakeUntil,awakeStage)){cue(form.name+' active · master ten arts for Stage II');return;}
  if(energy1<HAVOC_EVOLVE_COST||f.pending||f.stun>tick||f.busy>tick&&!meleePowerWindow(f)||f.y>=2){cue('Stage II needs 30 Aura and grounded readiness');return;}
  energy1-=HAVOC_EVOLVE_COST;awakeStage=2;awakeUntil=tick+HAVOC_EVOLVE_DURATION;nextAwake=tick+HAVOC_AWAKEN_COOLDOWN;
  f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;f.busy=tick+220;f.pose='special';animateCast(f,kind,[{delay:90}]);
  if(kind==='necromancer'&&!puppetSquads.some(q=>q.side===0&&q.until>tick))summonPuppets(0,kind,1);
  powerFx(kind,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);fightAudio.play('cast');cue(havocEvolutions[kind].name+' · Stage II');renderPowerReadiness();paint();return;
 }
 if(tick<nextAwake){cue(form.name+' recovering');return;}
 if(energy1<HAVOC_AWAKEN_COST){cue('Build 60 Aura for '+form.name);return;}
 if(f.pending||f.busy>tick&&!meleePowerWindow(f)||f.y>=2){cue('Awaken while grounded and ready');return;}
 energy1-=HAVOC_AWAKEN_COST;awakeStage=1;awakeStarted=tick;awakeUntil=tick+HAVOC_AWAKEN_DURATION;nextAwake=tick+HAVOC_AWAKEN_COOLDOWN;nextSpirit=0;
 f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;dashStrikeUntil=0;
 f.busy=tick+220;f.pose='special';animateCast(f,kind,[{delay:90}]);powerFx(kind,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);
 fightAudio.play('cast');cue(form.name+' · Awakened');renderPowerReadiness();paint();
}
function castHavocUltimate(kind:Discipline){
 if(careerMode()&&treeCount(affinity.skills)<10){cue('Master ten arts to unlock Ultimate');return;}
 const f=fighters[0],g=fighters[1],ult=havocUltimates[kind];
 if(tick<nextUltimate){cue(ult.name+' recovering');return;}
 if(energy1<HAVOC_ULTIMATE_COST){cue('Build 80 Aura for '+ult.name);return;}
 const linked=techniqueWindow(f);
 if(f.pending||f.busy>tick&&!linked){cue('Finish the current move first');return;}
 energy1-=HAVOC_ULTIMATE_COST;nextUltimate=tick+HAVOC_ULTIMATE_COOLDOWN;
 f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;f.face=g.x>=f.x?1:-1;
 f.busy=tick+ult.recovery;f.pose='special';f.visualCast=ultimateCastMotion(f.profile,kind,tick,f.busy);
 if(ult.step){f.slide=ult.step*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;}
 if(ult.lift){f.airUntil=tick+ult.lift;f.y=castHeight('ultimate',f.y);f.vy=0;}
 if(ult.heal)p1=Math.min(100,p1+ult.heal);
 if(ult.brace)braceUntil=Math.max(braceUntil,tick+ult.brace);
 if(ult.parry){parryUntil=tick+ult.parry;parryPower=12;parryName=ult.name;parryCounterName=ult.name;}
 if(ult.phase){phaseUntil=tick+ult.phase;dodgeAura=0;phaseName=ult.name;}
 const mark=castMark('ultimate',f.x,g.x);
 for(const pulse of ult.pulses)pulses.push({...pulse,at:tick+pulse.delay,x:pulse.target==='spot'?mark:f.x,
  face:f.face,kind,burnCount:0,burnDamage:0,castName:ult.name,linked,ultimate:true});
 pulses.sort((a,b)=>a.at-b.at);
 powerFx(kind,kind==='necromancer'?mark:f.x,FLOOR_FOR_FX-f.y,f.face,false,true);
 fightAudio.play('cast');cue(ult.name+' · Ultimate');paintArcaneReady();renderPowerReadiness();paint();
}
function resolvePowers(){
 while(pulses.length&&pulses[0]!.at<=tick){
  const evt=pulses.shift()!;
  const f=fighters[0],g=fighters[1];
  const contact=contactFor(evt,f,g);
  const hit=contact.miss===null;
  const guarded=hit&&(!!boss?.tell||g.guard>tick&&(contact.lane==='any'||g.guardLow===(contact.lane==='low')))&&evt.target!=='burn';
  if(evt.puppet){if(hit)effect(g.x,FLOOR-g.y-10,.7,guarded?'guard':'strike',evt.face,null);}
  else powerFx(evt.kind,hit?(evt.arsenal?evt.x:g.x):contact.origin+(contact.directed?evt.reach*evt.face*.65:0),
   powerImpactY(evt,g,hit,contact.lane,f),evt.face,hit&&!guarded,evt.ultimate??false,resolveArtVisual(evt));
  if(contact.miss){recordFusionHit(0,evt,false);if(evt.linked){combo=0;comboEnd=0;paint();}cue(evt.castName+' missed · '+contact.miss);continue;}
  if(guarded)effect(g.x,FLOOR_FOR_FX-g.y,.9,'guard',evt.face,null);
  const ready=recordFusionHit(0,evt,!guarded);
  const bonus=!guarded&&evt.target!=='burn'?useBossOpening():0;
  const reaction=tidePower(0,evt,g,!guarded),evo=!guarded&&!evt.puppet&&evt.target!=='burn'&&evt.kind===discipline?evolutionFor(f):null;
  const beforeHealth=totalHealth(1);
  havocDamage(1,guarded?Math.ceil(evt.damage/3):evt.damage+bonus+(reaction?.bonus??0)+(evo?.powerDamage??0));
  const dealt=beforeHealth-totalHealth(1);
  const signatureContact=confirmFinisher(cinematicFinishers[0],{kind:evt.kind,castName:evt.castName,ultimate:evt.ultimate??false,target:evt.target,side:0,x:g.x,y:g.y,face:evt.face,damage:dealt,now:tick,clean:!guarded&&!evt.puppet});
  if(reactiveTerrain()&&!guarded&&!evt.puppet&&evt.target!=='burn'&&dealt>0&&(evt.ultimate||evt.finisherHit))strikeHavocTerrain(havocGates,ARENA_W,g.x,tick,2);
  if(evt.target!=='burn'&&evt.damage>0)g.visualContact={at:tick,kind:guarded?(g.guardLow?'guard-low':'guard'):g.y>2?'air':contact.lane==='low'?'low':'high',power:Math.min(1,evt.damage/18)};
  if(!guarded&&evt.target!=='burn'){
   delete g.backstep;g.stun=Math.max(g.stun,tick+evt.stun);g.pending=null;g.queue=null;g.chainFrom=null;g.chainUntil=0;g.phantomUntil=0;g.slideUntil=0;g.pose='hit';
   const priorX=g.x;
   g.x=clamp(g.x+evt.push*evt.face,16,ARENA_W-16);arsenalLift(evt,g);
   if(havocSolo()&&evt.push>0){
    const gateDir=gateFromKnockback(havocGates,ARENA_W,priorX,g.x);
    if(gateDir)strikeHavocGate(gateDir,evt.ultimate||evt.finisherHit||evt.push>=22?2:1);
    keepInsideHavoc(g);
   }
   if(evt.hitHeal)p1=Math.min(100,p1+evt.hitHeal);
   if(evt.finisher){
    applyFusionImpact(g,evt.finisher);
    if(havocSolo()&&evt.finisher==='ground')recordHavocFloorImpact(havocGates,g.x,tick,1.5);
   }
   if(evt.finisherHit){combo++;comboEnd=tick+1150;bestCombo=Math.max(bestCombo,combo);}
   if(evt.burnCount){
    for(let i=1;i<=evt.burnCount;i++)pulses.push({...evt,at:tick+i*240,target:'burn',damage:evt.burnDamage,burnCount:0,hitHeal:0,linked:false});
    pulses.sort((a,b)=>a.at-b.at);
   }
  }
  if(evt.linked&&!evt.fusion){
   if(guarded){combo=0;comboEnd=0;}
   else if(combo>0&&tick<comboEnd){combo++;comboEnd=tick+1150;bestCombo=Math.max(bestCombo,combo);}
  }
  let follow='';
  if(evt.techLink&&!guarded&&p2>0&&f.pose==='special'&&f.stun<=tick&&Math.abs(f.x-g.x)<=55){
   f.busy=tick;f.slideUntil=tick;f.chainAt=tick+32;
   if(evt.kind==='air'){
    f.airUntil=0;f.vy=135;g.y=Math.max(8,f.y-10);g.vy=145;
    f.chainFrom='launch';f.chainUntil=tick+200;g.stun=Math.max(g.stun,tick+340);
    follow=evt.castName+' · High Strike for Air Strike';
   }else if(f.y<2&&g.y<2){
    f.chainFrom='technique-ground';f.chainUntil=tick+305;g.stun=Math.max(g.stun,tick+380);
    follow=evt.castName+' · High Kick: Rift Lift / Low Kick: Rift Sweep';
   }
  }
  if(evt.ultimate&&hit&&!guarded){
   effect(g.x,FLOOR_FOR_FX-g.y,evt.finisher?2.05:1.7,'aura',evt.face,'heavy');
   if(!reduced.matches)impactHold=Math.max(impactHold,evt.finisher?48:32);
  }else if(evt.target!=='burn')fightAudio.play(guarded?'guard':evt.linked?'counter':'aura');
  if(evo){g.stun=Math.max(g.stun,tick+evt.stun+evo.powerStagger);if(evo.powerHeal)p1=Math.min(100,p1+evo.powerHeal);}
  applyTide(0,reaction,g);
  let thirdTitle:string|undefined;
   if(signatureContact&&cinematicFinishers[0].hits===havocUltimates[evt.kind].pulses.length){thirdTitle=finishImpact(cinematicFinishers[0],f.profile,g,evt.face,tick,!!evo);keepInsideHavoc(g);}
  cue(thirdTitle?'Stage III · '+thirdTitle:guarded?'Power blocked':reaction?reaction.name+' · +'+reaction.bonus+' damage'+(ready?' · Fusion confirmed':''):ready?'Fusion confirmed · High Kick: Sky Break / Low Kick: Ground Break':evt.target==='burn'?'Ember burn':follow|| (evt.ultimate?evt.castName+' hit':evt.techLink?evt.castName+' link · '+combo+' hits':evt.linked?'Arcane Link hit · '+combo+' hits':evt.castName+' hit'));
  paint();
  if(p2<=0){if(finisherWire(cinematicFinishers,tick).length)frameDraw();pulses=[];if(waveMode())nextChaosWave();else void finish('win');return;}
 }
}
type Impact=StageImpact;
let effects:Impact[]=[];
const combatContacts:import('./samurai-pixel-stage').CombatContact[]=[];
function effect(x:number,y:number,power:number,kind:Impact['kind'],face=1,sound:Parameters<typeof fightAudio.play>[0]|null=kind,art?:DirectionalImpact,physical?:PhysicalHit,burst?:Impact['burst']){
 effects.push({x,y,start:tick,power,kind,face,...(burst?{burst}:{}),...(art?{art}:{}),...(physical?{physical}:{})});if(effects.length>8)effects.shift();
 if(sound&&mode!=='match')fightAudio.play(sound);
}
function recordLine(){const n=readNumber(CHAOS_BEST);$('#chaosRecord').textContent=n?'Best here: wave '+n.toLocaleString():'Endless waves. Your record stays on this device.';}
function loadWave(initial=false){
 const stage=mode==='rush'?rushCourse[wave-1]:null;
 waveStats=chaosWave(stage?wave*5:wave,waveSeed);
 if(stage)waveStats={...waveStats,health:stage.health,stage:stage.arena,stageIndex:stage.stageIndex};
 resetDiscipline();
 if(initial)fighters[0].x=120;
 else{fighters[0].x=110;fighters[0].y=0;fighters[0].vy=0;fighters[0].pending=null;fighters[0].stun=0;fighters[0].busy=tick+210;fighters[0].airUntil=0;}
 fighters[1]=body(257,-1,waveStats.profile);
 p2=waveStats.health;energy2=0;energy1=Math.min(100,energy1+waveAura);nextWaveAt=0;nextAI=tick+Math.max(540,waveStats.recovery);
 $('#enemyName').textContent=waveStats.profile.name;
 chooseBoss(stage?.boss??bossForWave(wave),p2);
 $('#mapTitle').textContent=waveStats.stage+' · '+(stage?'BOSS RUSH':waveStats.boss?'BOSS WAVE':'CHAOS RUN');
 canvas.dataset.wave=String(wave);
 cue(stage?'Boss '+wave+' · '+bossRoster[stage.boss].name:waveStats.boss?'Boss wave '+wave:'Wave '+wave+' · '+waveStats.profile.name);
 paint();paintRush();
}
function nextChaosWave(){
 if(nextWaveAt)return;
 const isRush=mode==='rush';
 if(isRush){
  if(!recordRushSplit(rush,wave))return;
  if(wave===rushCourse.length){void finish('win');return;}
 }
 const bossClear=!!boss;chooseBoss(null);
 nextWaveAt=tick+640;effect(fighters[1].x,FLOOR_FOR_FX,1.4,'wave');fighters[1].pose='hit';
 const heal=Math.min(isRush?12:waveStats.heal,100-p1);p1+=heal;combo=0;
 const learned=discipline!=='none'&&(isRush||earnAffinity(affinity,wave));
 if(learned){if(isRush)affinity.points+=2;updateDiscipline();}
 if(bossClear){
  pendingRelic=isRush?wave*5:wave;held.clear();releaseStick();updateRelics();
 }
 cue((isRush?'Boss ':'Wave ')+wave+' clear'+(heal?' · +'+heal+' health':'')+(learned?(isRush?' · +2 skill points':' · +1 skill point'):'')+(bossClear?' · choose a relic':''));
 paint();
}
const FLOOR_FOR_FX=129;

const held=new Set<string>();
const canvas=$<HTMLCanvasElement>('#fightCanvas');
const draw=pixelStage(canvas),renderBudget=createRenderBudget(),arenaCadence=createArenaCadence();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const inputLife=new AbortController();
const {signal}=inputLife;
let stickId:number|null=null,stickX=0,stickDown=false,stickIntent=neutralTouchStick.intent,stickJumpUntil=0;
const TOUCH_JUMP_BUFFER_MS=145;
const STICK_TAP_MAX=145,STICK_DOUBLE_WINDOW=290;
let stickTapAt=0,stickTapDir=0,lastEdgeTap:{at:number;dir:number}|null=null;
const padButtons=[[3,'quick'],[1,'heavy'],[2,'low-strike'],[0,'low-kick'],[4,'guard'],[5,'special'],[10,'technique'],[11,'throw'],[8,'ultimate'],[9,'awaken'],[6,'dash'],[7,'flight'],[12,'jump']] as const;
let padCount=-1;
const pads:[PadState|null,PadState|null]=[null,null];
function pollPads(){
  if(guide.open){pads[0]=pads[1]=null;return;}
  let current:(Gamepad|null)[]=[];
  try{if(navigator.getGamepads)current=Array.from(navigator.getGamepads()).filter(p=>p?.connected&&p.mapping==='standard');}catch{}
  const count=mode==='local'?Math.min(2,current.length):Math.min(1,current.length);
  if(padCount!==count){padCount=count;$('#padStatus').textContent=count===0?'Controller not detected.':count===1?'Standard controller connected.':'Two standard controllers connected.';}
  for(const side of [0,1] as const){
   const prev=pads[side],raw=side<count?current[side]:null;
   const next=raw?readArcadePad(raw):null;pads[side]=next;
   if(!next||!prev||next.index!==prev.index)continue;
   if(next.up&&!prev.up&&!(next.buttons&(1<<12)))command(side,'jump');
   const modifier=side===0&&!!(next.buttons&(1<<4))&&!$('#skillDeckOpen').hidden;
   const chordEdge=modifier&&(next.buttons&~prev.buttons&((1<<10)|(1<<5)|(1<<7)));
   // Consuming a simultaneous modifier chord must not start Guard first:
   // its recovery would otherwise reject the advertised fusion trigger.
   for(const [button,action] of padButtons){
    const flag=1<<button;if(!(next.buttons&flag)||(prev.buttons&flag))continue;
    if(button===4&&chordEdge)continue;
    if(button===10&&modifier)command(side,'skill-next');
    else if(button===5&&modifier)cycleFusionChoice();
    else if(button===7&&modifier)castSelectedFusion();
    else command(side,action);
   }
  }
}
let pixelAttempt:AbortController|null=null,pixelAction:'create'|'join'|'seat'|'matchmake'|null=null;
let pixel:PixelTransport|null=null,pixelBusy=false,pixelEpoch=0,peerReady=false,pixelSequence=0,remoteSequence=-1,lastPeer=0,lastNet=0,netAccumulator=0;
let incompatiblePeer=false,queueUpdating=false,matchSource:'private'|'public'='private';
let savedRecovery:SavedMatch|null=null;try{savedRecovery=decodeSavedMatch(sessionStorage.getItem(RECOVERY_KEY));if(!savedRecovery)sessionStorage.removeItem(RECOVERY_KEY);}catch{}
function clearSavedRecovery(){savedRecovery=null;try{sessionStorage.removeItem(RECOVERY_KEY);}catch{}refreshSavedRecovery();}
function refreshSavedRecovery(){const hidden=!savedRecovery||!!pixel||pixelBusy||queueUpdating||active;for(const id of ['quickResume','pixelResumeSaved','pixelDiscardSaved'])showHidden($('#'+id),hidden);}
async function discardSavedMatch(){
 if(!savedRecovery||pixel||pixelBusy||queueUpdating||active)return;
 const saved=savedRecovery;
 if(saved.source==='public'){
  queueUpdating=true;pixelControls();
  try{const {leavePixelMatchmaking}=await import('./samurai-pixel-transport');await leavePixelMatchmaking(saved.code);}
  catch{clearSavedRecovery();pixelText('Saved fight discarded locally; the public assignment may still need to be released.');return;}
  finally{queueUpdating=false;pixelControls();}
 }
 clearSavedRecovery();pixelText('Saved fight discarded. Choose your next duel.');
}
let hostLink=nextPixelLink(),guestLink:PixelLink|null=null,hostSynced=false,hostPaused=true,guestMayChangeRun=true,localAway=false;
type PixelConnectionDetail='connected'|'peer-wait'|'reconnecting'|'disconnected';
let connectionKind:PixelConnectionDetail='peer-wait';
let guestRematch=false,peerRematch=false,readyBuildStamp='',sendTicket=0;
const matchBuildStamp=()=>pixelPick+':'+pixelBuild.school+':'+pixelBuild.skills+':'+pixelBuild.slot;
function clearMatchInputs(){
 netAxis=0;netDown=false;netActions=[];localNetActions=[];netAccumulator=0;held.clear();pads[0]=pads[1]=null;releaseStick();
 fighters.forEach(f=>{clearPowerBuffer(f);if(f.pending){delete f.pending.buffered;delete f.pending.bufferedSweep;}f.queue=null;f.phantomUntil=0;});
}
function pauseMatchFence(force=false){
 if(pixel?.seat==='host'&&(hostSynced||force)){hostLink=fencePixelLink(hostLink);hostSynced=false;remoteSequence=-1;}
 if(pixel?.seat==='guest'){hostPaused=true;guestMayChangeRun=true;}
 lastPeer=0;clearMatchInputs();
}
function matchInputReady(now=performance.now()){
 if(!pixel||!peerReady||incompatiblePeer||localAway||!lastPeer||now-lastPeer>=PIXEL_HEARTBEAT_MS)return false;
 return pixel.seat==='host'?hostSynced:!!guestLink&&!hostPaused;
}
function resetMatchLink(){
 hostLink=nextPixelLink();guestLink=null;hostSynced=false;hostPaused=true;guestMayChangeRun=true;
 localAway=document.hidden;guestRematch=peerRematch=false;readyBuildStamp='';sendTicket++;remoteSequence=-1;lastPeer=0;lastNet=0;netWriting=false;
}

let netAxis=0,netDown=false,netActions:PixelInput[]=[],localNetActions:PixelInput[]=[],netWriting=false;
let pixelPick:PixelFighterId='original',peerPick:PixelFighterId|null=null,pixelPickChosen=false;
 let pixelBuild:PixelBuild={school:'fire',skills:1023,slot:-1},peerBuild:PixelBuild={school:'none',skills:0,slot:-1};
 type MatchPower=PixelBuild&{nextFusion:number;fusionPartner:number;nextSpell:number;skillClock:ReturnType<typeof freshSkillClock>;nextUltimate:number;nextAwake:number;awakeUntil:number;awakeStage:number;awakeStarted:number;braceUntil:number;parryUntil:number;phaseUntil:number;parryPower:number;dodgeAura:number;nextSpirit:number;pulses:TimedPulse[]};
 const freshMatchPower=(b:PixelBuild):MatchPower=>({...b,nextFusion:0,fusionPartner:-1,nextSpell:0,skillClock:freshSkillClock(),nextUltimate:0,nextAwake:0,awakeUntil:0,awakeStage:0,awakeStarted:0,braceUntil:0,parryUntil:0,phaseUntil:0,parryPower:0,dodgeAura:0,nextSpirit:0,pulses:[]});
 let matchPowers:[MatchPower,MatchPower]=[freshMatchPower(pixelBuild),freshMatchPower(peerBuild)];
 let matchFx:(PixelFx&{at:number})[]=[],matchFxSerial=0,remoteFxStamp=0;
 const MATCH_ROUND_SECONDS=150;
 function matchPlan(b:PixelBuild){return b.school==='none'?null:spellPlan(b.school,{skills:b.skills,points:0,milestones:0});}
 let lastPixelBuildPaint='';
 function paintPixelBuild(){
  const shared=pixelBuild.school==='none'?null:availableHavocLoadout(pixelBuild.school);
  const stamp=pixelBuild.school+':'+pixelBuild.skills+':'+pixelBuild.slot+':'+active+':'+careerOwner()+':'+(shared?shared.build.skills+':'+shared.build.slot+':'+shared.earned:'none');if(stamp===lastPixelBuildPaint)return;lastPixelBuildPaint=stamp;
  const select=$<HTMLSelectElement>('#pixelSchool');select.value=pixelBuild.school;select.disabled=active;paintSchoolStrip('pixelSchoolStrip','pixelSchool');
  $('#pixelSkillTree').hidden=pixelBuild.school==='none';if(pixelBuild.school==='none')return;
  const school=pixelBuild.school,kit=disciplines[school],plan=matchPlan(pixelBuild)!;
  fillSkillSlot('pixelSkillSlot','pixelSkillInfo',school,pixelBuild.skills,pixelBuild.slot,active);
  if(!active)$('#privateLoadoutStatus').textContent=loadoutStatus('private',school,pixelBuild);
  $('#pixelSkillCount').textContent=kit.label+' · '+treeCount(pixelBuild.skills)+'/10 skills';
  paintTreeProgress('pixelTreeProgress',pixelBuild.skills);$('#pixelSkillTree').dataset.element=school;
  $('#pixelSchoolDetail').textContent=abilityName(school,{skills:pixelBuild.skills,points:0,milestones:0})+' · '+plan.cost+' Aura. '+kit.summary+' Master ten nodes to unlock seven elemental fusion recipes in battle.';
  for(const b of root.querySelectorAll<HTMLButtonElement>('[data-pixel-node]')){
   const i=Number(b.dataset.pixelNode),learned=treeComplete(pixelBuild.skills,i),ready=treeCanBuy(pixelBuild.skills,i),node=skillTrees[school][i]!;
   b.querySelector('strong')!.textContent=(i===9?'CAPSTONE · ':'')+node.name;
   const needs=treeNeeds[i]!.filter(n=>!treeComplete(pixelBuild.skills,n)).map(n=>skillTrees[school][n]!.name);
   const art=activeSkill(school,1023,i);
   b.querySelector('small')!.textContent=needs.length?'Requires '+needs.join(' + '):skillDescription(node);
   paintNode(b,i,learned,ready,art.name,art.cost,art.tip);
   b.dataset.state=learned?'learned':ready?'available':'locked';b.disabled=active||!learned&&!ready;b.setAttribute('aria-pressed',String(learned));
  }
  $<HTMLButtonElement>('#savePrivateLoadout').disabled=active;paintAccountTools('private');
  const copy=$<HTMLButtonElement>('#copyHavocLoadout');copy.disabled=active||!shared;copy.textContent=shared?.earned?'Use earned Havoc build':'Use Havoc build';copy.title=shared?'Equip this loadout for the private duel':'Learn or save a Havoc build first';
  $<HTMLButtonElement>('#pixelAllSkills').disabled=active||pixelBuild.skills===1023;$<HTMLButtonElement>('#pixelClearSkills').disabled=active||pixelBuild.skills===0;
 }
 type MatchCast='special'|'technique'|'ultimate'|'awaken';
function matchHeal(side:0|1,amount:number){if(side===0)p1=Math.min(100,p1+amount);else p2=Math.min(100,p2+amount);}
function matchDamage(side:0|1,amount:number){if(side===0)p1=Math.max(0,p1-amount);else p2=Math.max(0,p2-amount);}
function matchAuraGain(side:0|1,amount:number){if(side===0)energy1=Math.min(100,energy1+amount);else energy2=Math.min(100,energy2+amount);}
function queueMatchPulse(side:0|1,pulse:TimedPulse){
 const queue=matchPowers[side].pulses;if(queue.length>=18)return;queue.push(pulse);queue.sort((a,b)=>a.at-b.at);
}
function castMatchPower(side:0|1,action:MatchCast,slotOverride?:number){
 const m=matchPowers[side],f=fighters[side],g=fighters[side===0?1:0];
 if(!active||m.school==='none'||f.stun>tick||f.pending)return;
 const school=m.school,slot=slotOverride??m.slot;if(action==='technique'&&slot!==-1&&!unlockedActiveSkill(school,m.skills,slot)){cue('Learn this skill first');return;}
 const linked=meleePowerWindow(f);
 const plan=spellPlan(school,{skills:m.skills,points:0,milestones:0}),tech=activeSkill(school,m.skills,slot),ult=havocUltimates[school],form=havocAwakenings[school];
 if(action==='awaken'){
  if(tick<m.awakeUntil){
   if(!canEvolve(m.skills,tick,m.awakeStarted,m.awakeUntil,m.awakeStage)||fighterAura(f)<HAVOC_EVOLVE_COST||f.busy>tick&&!linked||f.y>=2){cue('Stage II needs mastery, 30 Aura and grounded readiness');return;}
   spendFighterAura(f,HAVOC_EVOLVE_COST);m.awakeStage=2;m.awakeUntil=tick+HAVOC_EVOLVE_DURATION;m.nextAwake=tick+HAVOC_AWAKEN_COOLDOWN;
   f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;f.busy=tick+220;f.pose='special';animateCast(f,school,[{delay:90}]);
   if(school==='necromancer'&&!puppetSquads.some(q=>q.side===side&&q.until>tick))summonPuppets(side,school,1);
   powerFx(school,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);cue(havocEvolutions[school].name+' · Stage II');paint();return;
  }
  if(tick<m.nextAwake||f.busy>tick&&!linked||f.y>=2||fighterAura(f)<HAVOC_AWAKEN_COST){cue(form.name+' · needs 60 Aura and grounded readiness');return;}
  spendFighterAura(f,HAVOC_AWAKEN_COST);m.awakeStage=1;m.awakeStarted=tick;m.awakeUntil=tick+HAVOC_AWAKEN_DURATION;m.nextAwake=tick+HAVOC_AWAKEN_COOLDOWN;m.nextSpirit=0;
  f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;f.busy=tick+220;f.pose='special';animateCast(f,school,[{delay:90}]);
  powerFx(school,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);cue(form.name+' · Awakened');paint();return;
 }
 const signature=action==='special',ultimate=action==='ultimate',showcase=ultimate||action==='technique'&&slot===9;
 const selected=signature?plan:ultimate?ult:tech;
 const name=signature?abilityName(school,{skills:m.skills,points:0,milestones:0}):ultimate?ult.name:tech.name;
 const cost=signature?plan.cost:ultimate?HAVOC_ULTIMATE_COST:tech.cost;
 const next=signature?m.nextSpell:ultimate?m.nextUltimate:skillReadyAt(m.skillClock,slot);
 if(!signature&&!ultimate&&!summonAllowed(side,school,slot))return;
 if(tick<next||fighterAura(f)<cost||f.busy>tick&&!linked){cue(name+' · charge '+cost+' Aura and recover');return;}
 spendFighterAura(f,cost);
 if(signature)m.nextSpell=tick+plan.cooldown;else if(ultimate)m.nextUltimate=tick+HAVOC_ULTIMATE_COOLDOWN;else {chargeSkillClock(m.skillClock,slot,tick,tech.cooldown);m.slot=slot;}
 f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;f.phantomUntil=0;f.face=g.x>=f.x?1:-1;
 f.busy=tick+(signature?plan.recovery:ultimate?ult.recovery:230);f.pose='special';if(ultimate)f.visualCast=ultimateCastMotion(f.profile,school,tick,f.busy);else animateCast(f,school,selected.pulses.map((p,i)=>({delay:castPulseBeat(action,school,p,i,linked).delay})));
 if(selected.step&&(signature||ultimate||!arsenalArt(school,slot))){f.slide=(linked&&school==='air'&&!signature&&!ultimate?-12:selected.step)*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;}
 if(selected.lift&&(signature||ultimate||!arsenalArt(school,slot))){f.airUntil=tick+selected.lift;f.y=castHeight(action,f.y);f.vy=0;}
 if(selected.heal)matchHeal(side,selected.heal);
 if(selected.brace)m.braceUntil=Math.max(m.braceUntil,tick+selected.brace);
 if(selected.parry){m.parryUntil=tick+selected.parry;m.parryPower=signature?plan.parryPower:12;}
 if(selected.phase){m.phaseUntil=tick+selected.phase;m.dodgeAura=signature?plan.dodgeAura:0;}
 const mark=castMark(action,f.x,g.x);
 if(!signature&&!ultimate)summonPuppets(side,school,slot);
 const actualArt=!signature&&!ultimate&&startArsenal(side,school,slot,f,g,tech,linked);
 if(!actualArt)selected.pulses.forEach((pulse,i)=>{const beat=castPulseBeat(action,school,pulse,i,linked);queueMatchPulse(side,{...pulse,reach:beat.reach,
  at:tick+beat.delay,x:pulse.target==='spot'?mark:f.x,face:f.face,kind:school,
  burnCount:signature?plan.burnCount:0,burnDamage:signature?plan.burnDamage:0,castName:name,artSlot:!signature&&!ultimate?slot:undefined,linked:linked&&i===0,techLink:beat.techniqueLink,ultimate:showcase});});
 if(!actualArt)powerFx(school,school==='necromancer'?mark:f.x,!signature&&!ultimate?FLOOR-(selected.pulses[0]?.target==='ground'||selected.pulses[0]?.target==='spot'?0:f.y):FLOOR_FOR_FX-f.y,f.face,false,showcase,!signature&&!ultimate?castVisual(slot,selected.pulses,f,g,linked):undefined);cue(name+(ultimate?' · Ultimate':linked?' · Link':''));paint();
}
function castFusion(side:0|1,catalyst:Discipline){
 const online=mode==='match',state=online?matchPowers[side]:null,school=state?.school??discipline,mask=state?.skills??affinity.skills;
 if(!active||school==='none'||!online&&(side!==0||!advancedPowers()))return;
 if(!fusionUnlocked(mask)){cue('Master all 10 skills to unlock elemental fusion');return;}
 const plan=fusionPlan(school,catalyst);if(!plan)return;
 const f=fighters[side],g=fighters[side===0?1:0],clock=state?.skillClock??soloSkillClock;
 if(f.stun>tick||f.pending)return;
 const linked=meleePowerWindow(f);
 if(tick<(state?.nextFusion??soloFusionAt)||tick<clock.global){cue(plan.name+' recovering');return;}
 if(fighterAura(f)<plan.cost){cue('Build '+plan.cost+' Aura for '+plan.name);return;}
 if(f.busy>tick&&!linked){cue('Finish the current move first');return;}
 spendFighterAura(f,plan.cost);clock.global=tick+650;
 if(state){state.nextFusion=tick+plan.cooldown;state.fusionPartner=FUSION_SCHOOLS.indexOf(catalyst);}else soloFusionAt=tick+plan.cooldown;
 f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;f.phantomUntil=0;f.face=g.x>=f.x?1:-1;
 f.busy=tick+plan.recovery;f.pose='fusion-cast';animateCast(f,school,plan.pulses.map(p=>({delay:p.delay,school:p.kind})));
 if(plan.step){f.slide=plan.step*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;}
 if(plan.lift){f.airUntil=tick+plan.lift;f.y=Math.max(f.y,19);f.vy=0;}
 if(plan.heal){if(state)matchHeal(side,plan.heal);else p1=Math.min(100,p1+plan.heal);}
 if(plan.brace){if(state)state.braceUntil=Math.max(state.braceUntil,tick+plan.brace);else braceUntil=Math.max(braceUntil,tick+plan.brace);}
 if(plan.parry){if(state){state.parryUntil=tick+plan.parry;state.parryPower=12;}else{parryUntil=tick+plan.parry;parryPower=12;parryName=plan.name;parryCounterName=plan.name;}}
 if(plan.phase){if(state){state.phaseUntil=tick+plan.phase;state.dodgeAura=0;}else{phaseUntil=tick+plan.phase;dodgeAura=0;phaseName=plan.name;}}
 const mark=clamp(g.x,f.x-108,f.x+108),id=++fusionSerial;
 fusionConfirms[side]=newFusionConfirm(id,plan,school,catalyst,side===0?p1:p2);
 plan.pulses.forEach((pulse,i)=>{
  const evt:TimedPulse={...pulse,at:tick+pulse.delay,x:pulse.target==='spot'?mark:f.x,face:f.face,burnCount:0,burnDamage:0,castName:plan.name,linked:linked&&i===0,ultimate:i===plan.pulses.length-1,fusion:{id,index:i}};
  if(state)queueMatchPulse(side,evt);else pulses.push(evt);
 });
 if(!state)pulses.sort((a,b)=>a.at-b.at);
 // Render both elements at startup; actual contact events render their own
 // element's impact. Damage is still resolved by ordinary lane/range rules.
 powerFx(school,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);
 powerFx(catalyst,catalyst==='necromancer'?mark:f.x+f.face*12,FLOOR_FOR_FX-f.y,f.face,false,true);
 if(!state){fightAudio.play('cast');paintArcaneReady();renderPowerReadiness();}
 cue(plan.name+' · Fusion');paint();
}
function refreshFusion(side:0|1){
 const f=fighters[side],hp=side===0?p1:p2;
 const state=fusionConfirms[side];
 fusionConfirms[side]=fusionInterrupted(state,hp,f.stun>tick||!!f.pending,tick);
 return fusionConfirms[side];
}
function fusionFinisherReady(side:0|1){
 return active&&!roundBreak&&!nextWaveAt&&fusionReady(refreshFusion(side),tick);
}
function recordFusionHit(side:0|1,evt:TimedPulse,clean:boolean){
 if(!evt.fusion)return false;
 const before=refreshFusion(side);if(!before||before.id!==evt.fusion.id)return false;
 const state=fusionContact(before,evt.fusion.id,evt.fusion.index,clean,tick);fusionConfirms[side]=state;
 if(clean&&state&&mode!=='match'&&side===0){combo=Math.max(0,combo)+1;comboEnd=tick+1400;bestCombo=Math.max(bestCombo,combo);}
 if(!fusionReady(state,tick))return false;
 const f=fighters[side];f.busy=tick;f.queue=null;f.chainUntil=0;f.chainFrom=null;
 return true;
}
function applyFusionImpact(target:Body,branch:FusionBranch){
 target.airUntil=0;
 if(branch==='sky'){
  target.y=Math.max(target.y,10);target.vy=142;target.stun=Math.max(target.stun,tick+420);target.pose='hit';
 }else{
  target.y=0;target.vy=0;target.stun=Math.max(target.stun,tick+480);target.pose='knockdown';
 }
}
function castFusionFinisher(side:0|1,branch:FusionBranch){
 if(!fusionFinisherReady(side))return false;
 const confirmed=fusionConfirms[side]!,f=fighters[side],g=fighters[side===0?1:0],online=mode==='match';
 // A confirm is a single-use opportunity, not a free repeat or automatic hit.
 fusionConfirms[side]=null;
 const plan=fusionFinisher(confirmed,branch);
 f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;f.phantomUntil=0;f.face=g.x>=f.x?1:-1;
 f.busy=tick+plan.recovery;f.pose=branch==='sky'?'fusion-sky':'fusion-ground';
 f.slide=plan.step*f.face/.13;f.slideUntil=tick+130;f.dashCurve=false;
 if(branch==='ground'&&f.y>0){f.airUntil=0;f.vy=-110;}
 for(const [i,pulse] of plan.pulses.entries()){
  const evt:TimedPulse={...pulse,at:tick+pulse.delay,x:f.x,face:f.face,burnCount:0,burnDamage:0,castName:plan.name,finisherHit:true,ultimate:i===plan.pulses.length-1};
  if(online)queueMatchPulse(side,evt);else pulses.push(evt);
 }
 if(!online)pulses.sort((a,b)=>a.at-b.at);
 powerFx(confirmed.primary,f.x,FLOOR_FOR_FX-f.y,f.face,false,true);
 powerFx(confirmed.catalyst,f.x+f.face*16,FLOOR_FOR_FX-f.y,f.face,false,true);
 if(!online)fightAudio.play('cast');
 cue(plan.name+' · Finisher');paint();paintComboRoute();return true;
}
function matchAvoid(defender:0|1,attacker:Body,target:Body){
 const m=matchPowers[defender];if(m.school==='none')return false;
 const school=m.school;
 if(tick<m.phaseUntil){if(m.dodgeAura){matchAuraGain(defender,m.dodgeAura);m.dodgeAura=0;}powerFx(school,target.x,FLOOR_FOR_FX-target.y,target.face,true);cue('Phased through the attack');paint();return true;}
 if(tick<m.parryUntil){
  m.parryUntil=0;powerFx(school,target.x,FLOOR_FOR_FX-target.y,target.face,true);cue('Elemental parry');
  if(m.parryPower){queueMatchPulse(defender,{delay:40,damage:m.parryPower,reach:72,target:'near',push:14,stun:180,hitHeal:0,at:tick+40,x:target.x,face:Math.sign(attacker.x-target.x)||target.face,kind:school,burnCount:0,burnDamage:0,castName:'Elemental reversal'});m.parryPower=0;}
  return true;
 }
 return false;
}
function resolveMatchPowers(){
 // Due events are processed individually by the authoritative host, not guest packets.
 for(const side of [0,1] as const){
  const m=matchPowers[side],other=side===0?1:0,f=fighters[side],g=fighters[other],d=matchPowers[other];
  while(active&&m.pulses.length&&m.pulses[0]!.at<=tick){
   const evt=m.pulses.shift()!,contact=contactFor(evt,f,g),hit=contact.miss===null;
   if(hit&&evt.target!=='burn'&&matchAvoid(other,f,g)){if(evt.arsenal&&!evt.puppet)powerFx(evt.kind,g.x,powerImpactY(evt,g,true,contact.lane,f),evt.face,false,false,resolveArtVisual(evt));if(!evt.puppet)matchComboContact(side,false);recordFusionHit(side,evt,false);continue;}
   const guarded=hit&&evt.target!=='burn'&&(tick<d.braceUntil||g.guard>tick&&(contact.lane==='any'||g.guardLow===(contact.lane==='low')));
   if(evt.puppet){if(hit)effect(g.x,FLOOR-g.y-10,.7,guarded?'guard':'strike',evt.face,null);}
  else powerFx(evt.kind,hit?(evt.arsenal?evt.x:g.x):contact.origin+(contact.directed?evt.reach*evt.face*.65:0),powerImpactY(evt,g,hit,contact.lane,f),evt.face,hit&&!guarded,evt.ultimate??false,resolveArtVisual(evt));
   if(!hit){if(evt.target!=='burn')matchComboContact(side,false);recordFusionHit(side,evt,false);cue(evt.castName+' missed · '+contact.miss);continue;}
   const ready=recordFusionHit(side,evt,!guarded);
   const reaction=tidePower(side,evt,g,!guarded),evo=!guarded&&!evt.puppet&&evt.target!=='burn'&&evt.kind===m.school?evolutionFor(f):null;
   const damage=guarded?(awakeningFor(g)?.zeroChip?0:Math.ceil(evt.damage/3)):evt.damage+(reaction?.bonus??0)+(evo?.powerDamage??0);
   const beforeHealth=totalHealth(other);matchDamage(other,damage);const dealt=beforeHealth-totalHealth(other);
   const signatureContact=confirmFinisher(cinematicFinishers[side],{kind:evt.kind,castName:evt.castName,ultimate:evt.ultimate??false,target:evt.target,side,x:g.x,y:g.y,face:evt.face,damage:dealt,now:tick,clean:!guarded&&!evt.puppet});
   if(!guarded&&!evt.puppet&&evt.target!=='burn'&&dealt>0&&(evt.ultimate||evt.finisherHit))strikeHavocTerrain(havocGates,ARENA_W,g.x,tick,2);
   if(evt.target!=='burn'&&!evt.puppet)matchComboContact(side,!guarded&&damage>0);
   g.visualContact={at:tick,kind:guarded?(g.guardLow?'guard-low':'guard'):contact.lane==='low'?'low':g.y>2?'air':'high',power:Math.min(1,evt.damage/18)};
   if(!guarded&&evt.target!=='burn'){
    delete g.backstep;g.matchCounterUntil=0;g.stun=Math.max(g.stun,tick+evt.stun);g.pending=null;g.queue=null;g.phantomUntil=0;g.chainFrom=null;g.chainUntil=0;g.slideUntil=0;g.pose='hit';
    g.x=clamp(g.x+evt.push*evt.face,16,ARENA_W-16);arsenalLift(evt,g);
    if(evt.hitHeal)matchHeal(side,evt.hitHeal);
    if(evt.finisher)applyFusionImpact(g,evt.finisher);
    for(let i=1;i<=evt.burnCount;i++)queueMatchPulse(side,{...evt,at:tick+i*240,target:'burn',damage:evt.burnDamage,burnCount:0,hitHeal:0,linked:false,techLink:false});
    if(evt.techLink&&f.pose==='special'&&f.stun<=tick&&Math.abs(f.x-g.x)<=55){
     f.busy=tick;f.slideUntil=tick;f.chainAt=tick+32;
     if(evt.kind==='air'){f.airUntil=0;f.vy=135;g.y=Math.max(8,f.y-10);g.vy=145;f.chainFrom='launch';f.chainUntil=tick+200;g.stun=Math.max(g.stun,tick+340);}
     else if(f.y<2&&g.y<2){f.chainFrom='technique-ground';f.chainUntil=tick+305;g.stun=Math.max(g.stun,tick+380);}
    }
   }
   if(evo){g.stun=Math.max(g.stun,tick+evt.stun+evo.powerStagger);if(evo.powerHeal)matchHeal(side,evo.powerHeal);}
   applyTide(side,reaction,g);
   let thirdTitle:string|undefined;
   if(signatureContact&&cinematicFinishers[side].hits===havocUltimates[evt.kind].pulses.length){thirdTitle=finishImpact(cinematicFinishers[side],f.profile,g,evt.face,tick,!!evo);}
   effect(g.x,FLOOR_FOR_FX-g.y,evt.finisher?2.05:evt.ultimate?1.65:.9,guarded?'guard':'aura',evt.face,null);cue(thirdTitle?'Stage III · '+thirdTitle:guarded?'Power blocked':reaction?reaction.name+' · +'+reaction.bonus+' damage'+(ready?' · Fusion confirmed':''):ready?'Fusion confirmed · High Kick: Sky Break / Low Kick: Ground Break':evt.castName+' hit');paint();
   if(p1<=0||p2<=0){if(finisherWire(cinematicFinishers,tick).length)frameDraw();for(const state of matchPowers)state.pulses=[];void finish(p2<=0?'win':'loss');return;}
  }
 }
}
function matchCooldowns(m:MatchPower):NetFrame['actors'][number]['cd']{return [m.nextSpell,skillReadyAt(m.skillClock,m.slot),m.nextUltimate,m.nextAwake,m.awakeUntil].map(n=>Math.ceil(Math.max(0,n-tick)/100)) as NetFrame['actors'][number]['cd'];}
function closeSkillDeck(){const deck=$('#skillDeck');deck.hidden=true;$('#skillDeckOpen').setAttribute('aria-expanded','false');}
let lastQuickArtStamp='',lastLiveSkillStamp='',skillDeckKind:'arts'|'fusion'|'tree'='arts',fusionCursor:Discipline|null=null;
function localFusionSchool(){
 return mode==='match'?(pixel?.seat==='guest'?remoteVisual?.[1]?.school:matchPowers[0].school)??'none':discipline;
}
function fusionChoices(school:Discipline){return FUSION_SCHOOLS.filter(x=>x!==school);}
function cycleFusionChoice(){
 const school=localFusionSchool();if(school==='none')return;
 const choices=fusionChoices(school),current=fusionCursor&&fusionCursor!==school?fusionCursor:choices[0]!,i=choices.indexOf(current);fusionCursor=choices[(i+1)%choices.length]!;
 cue('Fusion selected · '+fusionPlan(school,fusionCursor)!.name);lastLiveSkillStamp='';
}
function castSelectedFusion(){
 const school=localFusionSchool();if(school==='none')return;
 const catalyst=fusionCursor&&fusionCursor!==school?fusionCursor:fusionChoices(school)[0]!;
 command(0,FUSION_ACTIONS[FUSION_SCHOOLS.indexOf(catalyst)]!);
}
function paintQuickArts(available:boolean,school:Discipline|'none',mask:number,slot:number,cd:readonly number[],aura:number,fusionWait:number){
 const rail=$('#quickArts');showHidden(rail,!available||school==='none');
 if(rail.hidden){lastQuickArtStamp='';return;}
 const key=school as Discipline,choices=fusionChoices(key);
 const catalyst=fusionCursor&&fusionCursor!==key?fusionCursor:choices[0]!;
 const next=nextLearnedSkill(mask,slot,1),nextArt=activeSkill(key,mask,next),known=next!==slot,wait=cd[next+1]??0;
 const fusion=fusionPlan(key,catalyst)!,master=fusionUnlocked(mask);
 const learnIndex=mode!=='match'&&active&&!master?treeNeeds.findIndex((_,i)=>canLearnSkill(i)):-1;
 const learnAvailable=learnIndex>=0;
 const link=localPowerLink();
 const stamp=[key,mask,slot,next,wait,Math.floor(aura),catalyst,fusionWait,learnIndex,mode,mode==='match'?0:affinity.points,link].join(':');if(stamp===lastQuickArtStamp)return;lastQuickArtStamp=stamp;
 const cycle=$<HTMLButtonElement>('#quickArtCycle'),cast=$<HTMLButtonElement>('#quickArtCast'),mix=$<HTMLButtonElement>('#quickFusionCycle'),fuse=$<HTMLButtonElement>('#quickFusionCast');
 cycle.disabled=!known;cast.disabled=!known||wait>0||aura<nextArt.cost;cast.dataset.cast=SKILL_CAST_ACTIONS[next+1]!;cast.title=nextArt.tip;
 $('#quickArtName').textContent=known?nextArt.name:'Extra art';
 $('#quickArtMeter').textContent=!known?'Learn a skill':wait?(wait/10).toFixed(1)+'s':aura>=nextArt.cost?(link?'LINK · ':'')+nextArt.cost+' Aura':Math.floor(aura)+'/'+nextArt.cost;
 cast.setAttribute('aria-label',known?'Cast '+nextArt.name+', '+$('#quickArtMeter').textContent:'No other art learned');
 cast.toggleAttribute('data-ready',!cast.disabled);cast.toggleAttribute('data-power-link',link&&!cast.disabled);
 mix.disabled=!master;mix.setAttribute('aria-label','Cycle fusion partner, currently '+disciplines[catalyst].label);
 fuse.disabled=!master||fusionWait>0||aura<fusion.cost;fuse.title=fusion.tip;
 $('#quickFusionName').textContent=master?fusion.name:'Elemental fusion';
 $('#quickFusionMeter').textContent=!master?'Learn 10/10':fusionWait?(fusionWait/10).toFixed(1)+'s':aura>=fusion.cost?(link?'LINK · ':'')+fusion.cost+' Aura':Math.floor(aura)+'/'+fusion.cost;
 fuse.setAttribute('aria-label',master?'Cast '+fusion.name+', '+$('#quickFusionMeter').textContent:'Master all ten skills to unlock fusion');
 fuse.toggleAttribute('data-ready',!fuse.disabled);fuse.toggleAttribute('data-power-link',link&&!fuse.disabled);
 // Fusion's otherwise locked slot becomes a live advancement action. No extra
 // HUD row or new point source; unranked Havoc uses its ten-point budget,
 // while competitive Ascendant and private match builds remain fixed.
 const learn=$<HTMLButtonElement>('#quickLearnEquip');learn.hidden=!learnAvailable;learn.disabled=!learnAvailable;
 fuse.hidden=learnAvailable;
 if(learnAvailable){
  const art=activeSkill(key,1023,learnIndex);
  learn.dataset.skillIndex=String(learnIndex);$('#quickLearnName').textContent='Learn · '+art.name;
  $('#quickLearnCost').textContent=mode==='training'?'Free practice':affinity.points+' pt · spend 1';
  learn.setAttribute('aria-label','Learn and equip '+art.name+(mode==='training'?' for free':' for one available skill point'));
  learn.title=art.tip;learn.setAttribute('data-ready','');
 }
}
// Same command and cooldown path as the existing keyboard, controller and
// full arsenal. Touch activation is on pointer contact, including two thumbs.
function bindQuickArt(id:string,run:()=>void){
 const button=$<HTMLButtonElement>('#'+id);let lastTouch=-Infinity;
 const fire=()=>{if(active&&!havocPaused&&!roundBreak&&!nextWaveAt&&!button.disabled&&!$('#quickArts').hidden){closeSkillDeck();run();}};
 button.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||!active)return;e.preventDefault();lastTouch=performance.now();fire();},{signal});
 // A browser can synthesize a detail=0 click after touch; one tap
 // must never unlock two different nodes as the rail changes immediately.
 button.onclick=()=>{if(performance.now()-lastTouch>650)fire();};
}
bindQuickArt('quickArtCycle',()=>command(0,'skill-next'));
bindQuickArt('quickArtCast',()=>{const action=$('#quickArtCast').dataset.cast;if(action)command(0,action);});
bindQuickArt('quickFusionCycle',cycleFusionChoice);
bindQuickArt('quickFusionCast',castSelectedFusion);
bindQuickArt('quickLearnEquip',()=>{
 const index=Number($('#quickLearnEquip').dataset.skillIndex);
 if(mode==='match'||discipline==='none'||!canLearnSkill(index)||!spendActiveSkill(index))return;
 selectedSkill=equippedSkill=index;persistCareerEquip();updateDiscipline();
 cue('Learned & equipped · '+selectedTechnique(discipline).name);lastQuickArtStamp='';frameDraw();
});
const legacyGraph=attachLegacyGraph($('#careerTreeNodes'));
function readArenaPowers():ArenaPowerFrame{
 return arenaPowerFrame({match:mode==='match',guest:pixel?.seat==='guest',active,now:tick,
  solo:{school:discipline,skills:affinity.skills,slot:equippedSkill},host:matchPowers[0],
  guestBuild:pixelBuild,remote:remoteVisual?.[1],soloClock:soloSkillClock,hostClock:matchPowers[0].skillClock,guestClock:matchPowers[1].skillClock,
  soloFusion:soloFusionAt,hostFusion:matchPowers[0].nextFusion,guestFusion:matchPowers[1].nextFusion,aura:[energy1,energy2],summonWait});
}
function paintSkillDeck(frame=readArenaPowers()){
 const {school,mask,slot,cd,aura,fusionWait}=frame;
 const available=frame.active&&root.hasAttribute('data-havoc-screen')&&school!=='none'&&(mode==='match'||advancedPowers())&&!havocPaused&&!roundBreak&&!nextWaveAt;
 const toggle=$<HTMLButtonElement>('#skillDeckOpen'),deck=$('#skillDeck');showHidden(toggle,!available);const deckLabel=careerMode()?'Arts / Tree':'All arts';if(toggle.textContent!==deckLabel)toggle.textContent=deckLabel;
 if(!available){paintQuickArts(false,'none',0,-1,[],0,0);if(!deck.hidden)closeSkillDeck();return;}
 paintQuickArts(available,school,mask,slot,cd,aura,fusionWait);
 if(deck.hidden)return;
 const stamp=skillDeckKind==='tree'?school+':'+mask+':'+slot+':'+affinity.points+':'+careerCloudLabel()+':tree':school+':'+mask+':'+slot+':'+affinity.points+':'+Math.floor(aura)+':'+cd.join(',')+':'+fusionWait+':'+skillDeckKind+':'+fusionCursor;
 if(stamp===lastLiveSkillStamp)return;lastLiveSkillStamp=stamp;
 $('#skillDeckTree').hidden=!careerMode();
 $('#careerTree').hidden=skillDeckKind!=='tree';
 $('#skillDeckTree').setAttribute('aria-pressed',String(skillDeckKind==='tree'));
 if(skillDeckKind==='tree'&&careerMode()){
  $('#skillDeckTitle').textContent=disciplines[school].label+' · Skill Tree';$('#skillDeckSubtitle').textContent='Learn or equip · 1–0 on keyboard';
  $('#skillDeckGrid').hidden=$('#fusionGrid').hidden=true;$('#skillDeckArts').setAttribute('aria-pressed','false');$('#skillDeckFusion').setAttribute('aria-pressed','false');
  const c=careerNow();$('#careerTreeStatus').textContent=careerStatus()+' · '+careerCloudLabel();$('#careerTree').dataset.element=school;paintLegacyMilestone($('#careerMilestoneMeter'),careerSchool(c,school).battles,careerPoints(c,school));
  const schools=$('#careerTreeSchools');schools.replaceChildren(...CAREER_SCHOOLS.map(key=>{const el=document.createElement('span');el.dataset.school=key;el.toggleAttribute('data-current',key===school);el.textContent=schoolMarks[key]+' '+disciplines[key].label+' '+treeCount(careerSchool(c,key).skills)+'/10';el.title=disciplines[key].label;return el;}));
  root.querySelectorAll<HTMLButtonElement>('[data-career-node]').forEach(button=>{const i=Number(button.dataset.careerNode),learned=treeComplete(mask,i),eligible=canLearnSkill(i);button.dataset.state=learned?'learned':eligible?'available':'locked';button.querySelector('b')!.textContent=schoolMarks[school]+' '+(i+1);button.querySelector('strong')!.textContent=skillTrees[school][i]!.name;button.querySelector('small')!.textContent=learned?(i===slot?'Equipped':'Learned · tap to equip'):eligible?'Learn · 1 point':treeNeeds[i]!.filter(n=>!treeComplete(mask,n)).map(n=>skillTrees[school][n]!.name).join(' + ')||'Earn a battle point';button.disabled=(!eligible&&!learned)||!careerScopeValid();button.setAttribute('aria-pressed',String(learned&&i===slot));});legacyGraph.paint(mask);return;
 }
 $('#skillDeckTitle').textContent=disciplines[school].label+(skillDeckKind==='fusion'?' Fusion Arts':' Arsenal')+' · '+treeCount(mask)+'/10 learned';
 $('#skillDeckSubtitle').textContent=skillDeckKind==='fusion'?(fusionUnlocked(mask)?'Seven recipes · clean chain → Kick finisher · shared cooldown':'Master all ten primary skills to unlock fusions'):'Tap to cast now · 650 ms shared recovery';
 $('#skillDeckGrid').hidden=skillDeckKind!=='arts';$('#fusionGrid').hidden=skillDeckKind!=='fusion';
 $('#skillDeckArts').setAttribute('aria-pressed',String(skillDeckKind==='arts'));$('#skillDeckFusion').setAttribute('aria-pressed',String(skillDeckKind==='fusion'));
 if(skillDeckKind==='fusion'){
  const choices=fusionChoices(school);
  for(const button of root.querySelectorAll<HTMLButtonElement>('[data-fusion-school]')){
   const catalyst=button.dataset.fusionSchool as Discipline,plan=fusionPlan(school,catalyst);button.hidden=!plan;if(!plan)continue;
   const known=fusionUnlocked(mask),wait=fusionWait;
   button.querySelector('strong')!.textContent=plan.name;
   button.querySelector('small')!.textContent=disciplines[school].label+' + '+disciplines[catalyst].label+' · '+plan.cost+' Aura · '+(known?(wait?(wait/10).toFixed(1)+'s':aura>=plan.cost?'Ready':'Need Aura'):'Locked')+' · '+plan.tip;
   button.querySelector('span')!.textContent=String(choices.indexOf(catalyst)+1);
   button.disabled=!known||wait>0||aura<plan.cost;button.dataset.learned=String(known);button.dataset.equipped=String(catalyst===fusionCursor);
  }return;
 }
 for(const button of root.querySelectorAll<HTMLButtonElement>('[data-live-skill]')){
  const i=Number(button.dataset.liveSkill),known=i===-1||unlockedActiveSkill(school,mask,i),tech=activeSkill(school,1023,i),wait=cd[i+1]??0;
  const text=known?tech.cost+' Aura · '+(wait?(wait/10).toFixed(1)+'s':aura>=tech.cost?'Ready':'Need Aura'):'Locked · learn in tree';
  button.querySelector('strong')!.textContent=tech.name;button.querySelector('small')!.textContent=text;button.querySelector('span')!.textContent=i===-1?'Base':String((i+1)%10);
  button.disabled=!known||wait>0||aura<tech.cost;button.dataset.equipped=String(i===slot);button.dataset.learned=String(known);
 }
}
function openSkillDeck(kind:'arts'|'fusion'|'tree'='arts'){skillDeckKind=kind;const deck=$('#skillDeck');if($('#skillDeckOpen').hidden)return;deck.hidden=false;lastLiveSkillStamp='';$('#skillDeckOpen').setAttribute('aria-expanded','true');paintSkillDeck();}
$('#skillDeckOpen').onclick=()=>{if($('#skillDeck').hidden)openSkillDeck();else closeSkillDeck();};
$('#skillDeckClose').onclick=()=>closeSkillDeck();
$('#skillDeckArts').onclick=()=>{skillDeckKind='arts';lastLiveSkillStamp='';paintSkillDeck();};
$('#skillDeckTree').onclick=()=>{if($('#skillDeck').hidden||!careerMode()||!careerScopeValid())return;skillDeckKind='tree';lastLiveSkillStamp='';paintSkillDeck();};
 root.querySelectorAll<HTMLButtonElement>('[data-career-node]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.careerNode);if(!careerMode()||discipline==='none'||!active||havocPaused||roundBreak||$('#skillDeck').hidden||skillDeckKind!=='tree'||!careerScopeValid()||b.disabled)return;if(!treeComplete(affinity.skills,i)&&!spendActiveSkill(i))return;selectedSkill=equippedSkill=i;persistCareerEquip();updateDiscipline();lastLiveSkillStamp='';paintSkillDeck();cue('Equipped '+selectedTechnique(discipline).name);});
 $('#skillDeckFusion').onclick=()=>{skillDeckKind='fusion';lastLiveSkillStamp='';paintSkillDeck();};
root.querySelectorAll<HTMLButtonElement>('[data-fusion-school]').forEach(button=>button.onclick=()=>{if(button.disabled)return;fusionCursor=button.dataset.fusionSchool as Discipline;closeSkillDeck();command(0,button.dataset.cast!);});
root.querySelectorAll<HTMLButtonElement>('[data-live-skill]').forEach(button=>button.onclick=()=>{if(button.disabled)return;closeSkillDeck();command(0,button.dataset.cast!);});
// UI-only cache; the live combat engine still builds its cast plan normally.
let arenaPlanKey='',arenaPlanCost=0;
function arenaMatchPlan(school:Discipline,mask:number){
 const key=school+':'+mask;
 if(key!==arenaPlanKey){arenaPlanKey=key;arenaPlanCost=spellPlan(school,{skills:mask,points:0,milestones:0}).cost;}
 return {cost:arenaPlanCost};
}
 function paintMatchPowers(frame=readArenaPowers()){
  for(const i of [0,1] as const){const el=$('#p'+(i+1)+'School'),state=pixel?.seat==='guest'?remoteVisual?.[i]:matchPowers[i],key=state?.school;const show=mode==='match'&&active&&key&&key!=='none';showHidden(el,!show);if(show){const name=disciplines[key as Discipline].label;if(el.textContent!==name)el.textContent=name;}}
  if(mode!=='match')return;
  const {side,school,mask,slot,aura}=frame,a=side===1?remoteVisual?.[1]:null,m=matchPowers[side],b={school,skills:mask,slot},cd=a?.cd??matchCooldowns(m);
  const show=active&&school!=='none';if(ultimateButton.disabled)ultimateButton.disabled=false;if(awakeButton.disabled)awakeButton.disabled=false;showHidden(throwButton,!active);for(const button of [techniqueButton,ultimateButton,awakeButton])showHidden(button,!show);
  if(!show){[arcaneButton,techniqueButton,ultimateButton,awakeButton].forEach(b=>b.removeAttribute('data-power-link'));powerMeter.hidden=true;if($('#powerCastLabel').textContent!=='Aura')$('#powerCastLabel').textContent='Aura';arcaneButton.removeAttribute('data-arcane-ready');return;}
  const key=school as Discipline,plan=arenaMatchPlan(key,b.skills),tech=activeSkill(key,b.skills,b.slot),ult=havocUltimates[key],form=havocAwakenings[key];
  const put=(id:string,label:string)=>{const el=$('#'+id);if(el.textContent!==label)el.textContent=label;};
  const evolved=side===1?a?.evolved===true:m.awakeStage===2&&tick<m.awakeUntil;
  const evolveReady=side===1?!!cd[4]&&!evolved&&cd[4]<=54&&b.skills===1023:canEvolve(b.skills,tick,m.awakeStarted,m.awakeUntil,m.awakeStage);
  put('powerCastLabel',abilityName(key,{skills:b.skills,points:0,milestones:0}));put('techniqueName',tech.name);put('ultimateName',evolved&&familyForm(fighters[side].profile.id,key)?'III · '+ult.name:ult.name);put('awakeName',evolved||evolveReady?havocEvolutions[key].name:form.name);
  powerMeter.hidden=false;
  const techniqueWait=Math.max(cd[1],frame.cd[b.slot+1]??0);
  const label=(wait:number,cost:number)=>wait?(wait/10).toFixed(1)+'s':aura>=cost?'Ready · '+cost+' Aura':Math.round(aura)+'/'+cost+' Aura';
  put('powerMeter',label(cd[0],plan.cost));put('techniqueMeter',label(techniqueWait,tech.cost));put('ultimateMeter',label(cd[2],HAVOC_ULTIMATE_COST));put('awakeMeter',evolved?'Stage II · '+(cd[4]/10).toFixed(1)+'s':evolveReady?'Evolve · '+Math.floor(aura)+'/30 Aura':cd[4]?'Active · '+(cd[4]/10).toFixed(1)+'s':label(cd[3],HAVOC_AWAKEN_COST));
  putToggle(arcaneButton,'data-arcane-ready',!cd[0]&&aura>=plan.cost);putToggle(techniqueButton,'data-arcane-ready',!techniqueWait&&aura>=tech.cost);putToggle(ultimateButton,'data-ready',!cd[2]&&aura>=HAVOC_ULTIMATE_COST);putToggle(awakeButton,'data-ready',evolveReady&&aura>=HAVOC_EVOLVE_COST||!cd[3]&&aura>=HAVOC_AWAKEN_COST);putToggle(awakeButton,'data-awake',!!cd[4]);
  const linked=localPowerLink();
  putToggle(arcaneButton,'data-power-link',linked&&!cd[0]&&aura>=plan.cost);
  putToggle(techniqueButton,'data-power-link',linked&&!techniqueWait&&aura>=tech.cost);
  putToggle(ultimateButton,'data-power-link',linked&&!cd[2]&&aura>=HAVOC_ULTIMATE_COST);
  putToggle(awakeButton,'data-power-link',linked&&!cd[3]&&!cd[4]&&aura>=HAVOC_AWAKEN_COST&&(a?.y??fighters[side].y)<2);
 }

let remoteVisual:NetFrame['actors']|null=null,remoteContact=[-1,-1];
let remoteFrom:[{x:number;y:number},{x:number;y:number}]|null=null,remoteAt=0;
function smoothRemote(i:0|1,now:number){const a=remoteVisual?.[i],from=remoteFrom?.[i];if(!a||!from)return a??fighters[i];const t=clamp((now-remoteAt)/50,0,1);return {x:from.x+(a.x-from.x)*t,y:from.y+(a.y-from.y)*t};}
const pixelRoster=[starter,challenger,...stylePresets,...elementalPresets];
const pixelProfile=(id:PixelFighterId)=>forgeWireProfile(id)??pixelRoster.find(f=>f.id===id)??starter;
let pixelForgeAlias='',lastSavedForgeStamp='';
const forgeFieldIds=['pixelForgeAppearance','pixelForgeStyle','pixelForgePalette','pixelForgeForm','pixelForgeSkin','pixelForgeName','pixelSavedFighter','pixelForgeUse','pixelForgeSave'] as const;
function refreshPixelSaved(){
 const select=$<HTMLSelectElement>('#pixelSavedFighter'),stamp=JSON.stringify(roster.map(f=>[f.id,f.name,forgeWireId(f)]));
 if(stamp!==lastSavedForgeStamp){const chosen=select.value;select.replaceChildren(new Option('Choose a saved fighter',''));for(const f of roster)if(forgeWireId(f))select.add(new Option(f.name+' · '+styles[f.style].label,f.id));select.value=chosen;if(select.selectedIndex===-1)select.value='';lastSavedForgeStamp=stamp;}
 $('#pixelForgeCount').textContent=roster.length+'/96 saved · '+FORGE_VARIATIONS.toLocaleString()+' looks';
}
function privateForgeDraft():FighterProfile{
 const appearance=$<HTMLSelectElement>('#pixelForgeAppearance').value as Appearance,skinTone=$<HTMLSelectElement>('#pixelForgeSkin').value as SkinTone;
 return {id:'private-preview',name:$<HTMLInputElement>('#pixelForgeName').value.trim()||'Custom Fighter',appearance,style:$<HTMLSelectElement>('#pixelForgeStyle').value as FighterProfile['style'],palette:$<HTMLSelectElement>('#pixelForgePalette').value as FighterProfile['palette'],form:$<HTMLSelectElement>('#pixelForgeForm').value as FighterProfile['form'],...(skinTone?{skinTone}:{})};
}
function previewPrivateForge(){
 const profile=privateForgeDraft();paintFighterPortrait($<HTMLCanvasElement>('#pixelForgePortrait'),profile);
 $('#pixelForgeDescription').textContent=fighterArt(profile).title+' · '+styles[profile.style].label+' · '+profile.form;
}
function loadPrivateForge(profile:FighterProfile,name=''){
 const recipe=forgeWireId(profile),decoded=recipe&&forgeWireProfile(recipe);if(!decoded)return;
 for(const [id,value] of [['pixelForgeAppearance',decoded.appearance!],['pixelForgeStyle',decoded.style],['pixelForgePalette',decoded.palette],['pixelForgeForm',decoded.form],['pixelForgeSkin',decoded.skinTone??''],['pixelForgeName',name]] as const)$<HTMLInputElement|HTMLSelectElement>('#'+id).value=value;
 previewPrivateForge();
}
function equipPrivateForge(profile:FighterProfile,alias:string){
 if(active)return;
 const key=forgeWireId(profile);if(!key){$('#pixelForgeStatus').textContent='Choose a valid outfit, style and gear.';return;}
 pixelPick=key;pixelPickChosen=true;pixelForgeAlias=alias.trim().slice(0,24);paintPixelPick();paintPixelBuild();
 if(pixel?.seat==='host')setMatchRoster(pixelPick,peerPick??'rival');
 $('#pixelForgeStatus').textContent='Equipped for your next duel · '+styles[profile.style].label+' · '+profile.form+'.';
}

function setMatchRoster(a:PixelFighterId,b:PixelFighterId){
 const left=pixelProfile(a),right=pixelProfile(b);
 fighters[0].profile=left;fighters[1].profile=a===b&&!isForgeWireId(a)?{...right,palette:right.palette==='rose'?'shadow':'rose'}:right;
 if($('#playerName').textContent!==left.name||$('#enemyName').textContent!==right.name)paintFighterNames(fighters[0].profile,fighters[1].profile);
}
function paintPixelPick(){
 const select=$<HTMLSelectElement>('#pixelFighter');
 if(!select.options.length)for(const f of pixelRoster)select.add(new Option(f.name+' · '+styles[f.style].label,f.id));
 const oldCustom=select.querySelector('option[data-forge-choice]');oldCustom?.remove();
 if(isForgeWireId(pixelPick)){const f=pixelProfile(pixelPick),option=new Option((pixelForgeAlias||f.name)+' · Custom Forge',pixelPick);option.dataset.forgeChoice='true';select.add(option);}
 select.value=pixelPick;refreshPixelSaved();
 const strip=$('#pixelRosterStrip');
 if(!strip.childElementCount)for(const member of pixelRoster){
  const b=document.createElement('button');b.type='button';b.className='rs-btn';b.dataset.fighterPick=member.id;
  const portrait=document.createElement('canvas');portrait.width=72;portrait.height=58;portrait.setAttribute('aria-hidden','true');paintFighterPortrait(portrait,member);
  const name=document.createElement('strong');name.textContent=member.name;b.append(portrait,name);
  b.onclick=()=>{if(select.disabled||select.value===member.id)return;select.value=member.id;select.dispatchEvent(new Event('change',{bubbles:true}));};strip.append(b);
 }
 for(const b of Array.from(strip.querySelectorAll('button'))){b.disabled=active;b.setAttribute('aria-pressed',String(b.dataset.fighterPick===pixelPick));}
 const f=pixelProfile(pixelPick);
 const descriptions={balanced:'Balanced reach and recovery. High Strike → forward + Low Kick: Phantom Sweep.',flash:'Fast, short reach. High Strike → Low Kick → High Strike: Slip Cut and Flash Return.',sentinel:'Long reach, slower startup. Forward + High Kick (30 Aura) → Low Kick: Iron Break and Orbit Slam.',comet:'High jumps and long dashes. Low Strike → High Kick → High Strike → High Kick: Comet Rise and Crash.'};
 $('#pixelFighterDetail').textContent=(isForgeWireId(pixelPick)&&pixelForgeAlias?pixelForgeAlias:f.name)+' · '+(f.form==='bare hands'?'Bare Hands · High Strike → High Strike → High Kick (Twin Palm → Comet Heel). Low Strike → High Kick → High Strike for an aerial combo.':descriptions[f.style])+(familyRoute[f.id]?' · '+familyRoute[f.id]:'');
 paintFighterPortrait($<HTMLCanvasElement>('#pixelPortrait'),f);$('#pixelPortraitDetail').textContent=fighterArt(f).title;
}
function returnStrikeReady(f:Body,g:Body){
 return active&&depthCombat()&&!roundBreak&&!bladeBind&&backstepReady(f.backstep,tick,Math.abs(f.x-g.x),f.y<2&&g.y<2&&f.vy<=0&&g.vy<=0,!f.pending&&f.stun<=tick&&(f.busy<=tick||f.pose==='dash'));
}
function startReturnStrike(f:Body,g:Body){
 const distance=Math.abs(g.x-f.x),dir=Math.sign(g.x-f.x)||f.face;
 if(f.backstep)f.backstep.ready=0;
 f.face=dir;f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;
 const wind=106,step=returnStep(distance);
 f.slide=dir*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 f.pending={kind:'quick',since:tick,after:tick+wind,airborne:false,variant:'chase-strike',returnStrike:true};
 f.busy=tick+wind+250;f.pose='wind';cue('Return Strike · closing');fightAudio.play('dash');
}
function matchHint(f:Body):PixelHint{
 if(!active||mode!=='match')return 'none';
 const g=f===fighters[0]?fighters[1]:fighters[0];
 if(impactEscapeWindow(f,g)&&fighterAura(f)>=IMPACT_ESCAPE_COST&&(f.nextImpactEscape??0)<=tick)return 'escape';
 if(skyChaseReady(f,g))return f.profile.id==='element:air'?'gale-chase':'chase';
 if(f.stun>tick)return 'none';
 if(returnStrikeReady(f,g))return 'chase-strike';
 if(fusionFinisherReady(f===fighters[0]?0:1))return 'fusion';
 if(!f.pending&&f.profile.id==='element:water'&&familyChoice(f,g,'low-strike',null,f===fighters[0]?0:1)==='tide-riposte')return 'tide-ready';
 if(tick<=f.chainUntil){
  if((f.chainFrom==='family-air'||f.chainFrom==='family-air-extended')&&f.y>=1&&g.y>=1)return 'family-air';
  if(f.chainFrom==='family-fire'||f.chainFrom==='family-water'||f.chainFrom==='family-spirit')return f.chainFrom;
  if(f.chainFrom==='launch'&&f.profile.id==='element:air'&&f.y>=1&&g.y>=1)return 'gale-ready';
  if((f.chainFrom==='air-chase'||f.chainFrom==='launch')&&f.y>0&&g.y>0)return 'launch';
  if(f.chainFrom==='skyfall'&&f.y>=1&&g.y>=1)return cometStyle(f)?'crash':'air';
  if((f.chainFrom==='air-close'||f.chainFrom==='air-rift')&&f.y>=1&&g.y>=1)return cometStyle(f)?'end-crash':'end-air';
  if(f.chainFrom==='elbow-link')return 'elbow';
  if(crosswindChaseReady(f))return 'crosswind-chase';
  if(f.chainFrom==='chase-strike')return 'chase-strike';
  if(f.chainFrom==='rush-low')return 'rush-low';
  if(f.chainFrom==='rush-finish')return 'rush-finish';
  if(f.chainFrom==='flash-link')return 'slip';
  if(f.chainFrom==='flash-return-link')return 'return';
  if(f.chainFrom==='orbit-link')return 'orbit';
  if(f.chainFrom==='technique-ground')return 'rift';
  if(f.chainFrom==='low-strike')return cometStyle(f)?'rise':'low';
  if(f.chainFrom==='palm-open')return 'palm';if(f.chainFrom==='palm-double')return 'heel';if(f.chainFrom==='palm-low')return 'spring';
  if(f.chainFrom==='quick')return 'sweep';
 }
 if(f.busy<=tick&&!f.pending){
  const side=f===fighters[0]?0:1;
  if(familyChoice(f,g,'quick',null,side)==='ember-draw')return 'ember-ready';
  if(familyChoice(f,g,'heavy',null,side)==='spirit-clash')return 'spirit-ready';
 }
 if(playerRushReady(f))return 'rush-ready';
 if(ironBreakReady(f,g))return 'iron';
 return 'none';
}
const arenaMoveNames:Record<string,string>={...Object.fromEntries(Object.entries(familyMoves).map(([id,move])=>[id,move.name])),'twin-palm':'Twin Palm','comet-heel':'Comet Heel','spring-kick':'Spring Kick','dragon-upper':'Dragon Upper','cyclone-heel':'Cyclone Heel','fade-palm':'Fade Palm','phantom-sweep':'Phantom Sweep','sky-chase-strike':'Sky Chase Strike','chase-strike':'Chase Strike','rift-elbow':'Rift Elbow','air-volley':'Rift Volley','rush-entry':'Phantom Slash','rush-low':'Phantom Low','rush-finish':'Phantom Kick','flash-cut':'Slip Cut','flash-return':'Flash Return','iron-break':'Iron Break','orbit-slam':'Orbit Slam','comet-rise':'Comet Rise','comet-crash':'Comet Crash','skyfall':'Skyfall','crosswind':'Crosswind','launcher':'Rising Kick','quick':'High Strike','heavy':'High Kick','fusion-cast':'Elemental Fusion','fusion-sky':'Sky Break','fusion-ground':'Ground Break','low-strike':'Low Strike','low-kick':'Low Kick','special':'Aura'};
function localMatchHint():PixelHint{return pixel?.seat==='guest'?remoteVisual?.[1].hint??'none':matchHint(fighters[0]);}
function localAirExtend(){return mode==='match'&&pixel?.seat==='guest'?remoteVisual?.[1].airExtend===true:airRiftReady(fighters[0],fighters[1]);}
 const powerMatchHints=new Set<PixelHint>(['low','rise','elbow','sweep','slip','palm','heel','spring','family-fire','family-water','family-spirit','rush-low','rush-finish']);
 function localPowerLink(){
  if(!active||havocPaused||roundBreak||nextWaveAt)return false;
  if(mode!=='match')return discipline!=='none'&&techniqueWindow(fighters[0]);
  if(pixel?.seat!=='guest')return matchPowers[0].school!=='none'&&meleePowerWindow(fighters[0]);
  const a=remoteVisual?.[1];return !!a&&a.school!=='none'&&a.y<=8&&a.wind===''&&powerMatchHints.has(a.hint);
 }
const matchHintLabels:Record<PixelHint,string>={'gale-ready':'High Strike · Gale Rush','gale-chase':'High Strike · Gale Rush / Forward + Dash · Sky Chase (14 Aura)','family-fire':'Low Strike · Flame Cleave','family-water':'High Strike · Undertow Lift','family-air':'High Kick · Typhoon Drop / Low Kick · Crosswind','family-spirit':'High Strike · Astral Echo','tide-ready':'Perfect Guard · Low Strike for Tide Riposte','ember-ready':'Forward + High Strike · Ember Draw','spirit-ready':'Back + High Kick · Spirit Clash (18 Aura)','crosswind-chase':'Forward + Dash · Crosswind Chase','chase-strike':'High Strike · Chase Strike','rush-ready':'Forward + Dash · Phantom Rush','rush-low':'Low Strike · Phantom Low','rush-finish':'High Kick · Phantom Kick',none:'',fusion:'Fusion confirmed · High Kick: Sky Break / Low Kick: Ground Break',escape:'Hold away + Dash · Impact Escape (32 Aura)',chase:'High Strike · Air Strike / Toward + Dash · Sky Chase (14 Aura)',sweep:'Forward + Low Kick · Phantom Sweep',slip:'Low Kick · Slip Cut',return:'High Strike · Flash Return',orbit:'Low Kick · Orbit Slam',rise:'High Strike · Rift Elbow / High Kick · Comet Rise / Low Kick · sweep',crash:'High Strike · Rift Volley / High Kick · Comet Crash / Low Kick · Crosswind',elbow:'High Kick · Launch / Low Kick · Rift Sweep','end-air':'High Kick · Skyfall / Low Kick · Crosswind','end-crash':'High Kick · Comet Crash / Low Kick · Crosswind',launch:'High Strike · air follow-up',air:'High Strike · Rift Volley / High Kick · Skyfall / Low Kick · Crosswind',low:'High Strike · Rift Elbow / High Kick · launch / Low Kick · sweep',iron:'Forward + High Kick · Iron Break (30 Aura)',rift:'High Kick · Rift Lift / Low Kick · Rift Sweep',palm:'High Strike · Twin Palm / Low Strike · mix-up',heel:'High Kick · Comet Heel',spring:'High Kick · Spring Kick'};
function matchActor(f:Body):NetFrame['actors'][number]{
 const p=f.pending,c=f.visualContact,side=f===fighters[0]?0:1,b=active?matchPowers[side]:side===0?pixelBuild:peerBuild;
 const wind=p?(p.variant==='sky-rift'?'rift-elbow':p.variant==='normal'?p.kind:p.variant):'',hint=matchHint(f);
 return {x:Math.round(f.x*10)/10,y:Math.round(f.y*10)/10,face:f.face as 1|-1,pose:f.pose,
  fighter:f.profile.id as PixelFighterId,hint,...(stageVisible(cinematicFinishers[side],tick)?{stage3:true as const}:{}),...(active&&matchPowers[side].awakeStage===2&&tick<matchPowers[side].awakeUntil?{evolved:true as const}:{}),...(hint==='chase-strike'&&returnStrikeReady(f,fighters[side===0?1:0])?{backstep:true as const}:{}),...(['end-air','end-crash','family-air'].includes(hint)&&airRiftReady(f,fighters[side===0?1:0])?{airExtend:true as const}:{}),combo:currentMatchCombo(side),rush:active?matchRushCharge[side]:0,school:b.school,skills:b.skills,slot:b.slot,fp:active?matchPowers[side].fusionPartner:-1,fc:active?Math.ceil(Math.max(0,Math.max(matchPowers[side].nextFusion,matchPowers[side].skillClock.global)-tick)/100):0,sc:active?skillCooldowns(matchPowers[side].skillClock,tick):Array(11).fill(0),cd:active?matchCooldowns(matchPowers[side]):[0,0,0,0,0],wind,progress:p?Math.round(clamp((tick-p.since)/Math.max(1,p.after-p.since),0,1)*100)/100:0,
  reverse:f.pose==='dash'&&f.slide*f.face<0,contact:c&&tick-c.at<240?{stamp:Math.round(c.at),kind:c.kind,power:c.power,...(c.physical?{physical:c.physical}:{})}:null};
}
const fixedStep=1000/60;
// Budget for a displayed confirmation, human input and an ordered peer round trip.
// Both seats get the same timing; hit checks, aura costs and cancel rules are unchanged.
const MATCH_CONFIRM_MS=390,MATCH_CHASE_MS=680,MATCH_CHASE_STRIKE_MS=450;
function pixelText(value:string){if($('#pixelStatus').textContent!==value)$('#pixelStatus').textContent=value;}
function pixelControls(){
 competitive.update();if(mode!=='match')return;
 $('#pixelLobbyState').textContent=pixelBusy?'03 · Connecting…':incompatiblePeer?'03 · Game version mismatch':peerReady?'03 · Both players connected':pixel?'03 · Waiting for opponent':'01–02 · Prepare your fighter & arts';
 $<HTMLButtonElement>('#pixelCopy').disabled=!pixel||pixelBusy||matchSource!=='private';
 const shareInvite=$<HTMLButtonElement>('#pixelShareInvite'),canShare=!!pixel&&pixel.seat==='host'&&matchSource==='private'&&!pixelBusy&&!active;
 shareInvite.hidden=!canShare;shareInvite.disabled=!canShare;
 if(!canShare){const field=$<HTMLInputElement>('#pixelShareManual');field.value='';field.hidden=true;}


 const ready=!active&&matchInputReady()&&peerPick!==null&&pixel?.seat==='host'&&(!matchFinished||peerRematch);
 const startButton=$<HTMLButtonElement>('#start'),readyGuest=!active&&matchFinished&&pixel?.seat==='guest'&&matchInputReady();startButton.disabled=competitive.open()||!(ready||readyGuest);
 if(!active)startButton.textContent=ready?(matchFinished?'Start rematch':'Start fight'):readyGuest?(guestRematch?'Cancel ready':'Ready for rematch'):pixel?.seat==='guest'?'Waiting for host to start':pixelBusy?'Connecting…':matchFinished?'Waiting for rival to ready':'Waiting for opponent';
 const retry=$<HTMLButtonElement>('#pixelReconnect');retry.hidden=!(pixel&&connectionKind==='disconnected');retry.disabled=pixelBusy;retry.textContent=pixelBusy&&pixelAction==='seat'?'Reconnecting…':'Reconnect seat';
 const find=$<HTMLButtonElement>('#pixelFind');find.disabled=pixelBusy||queueUpdating||!!pixel||active;putText(find,queueUpdating?'Updating queue…':pixelBusy&&pixelAction==='matchmake'?'Searching…':'Find public opponent');
 refreshSavedRecovery();
 $('#pixelCreate').textContent=pixelBusy&&pixelAction==='create'?'Creating invite…':'Create invite';
 $('#pixelJoin').textContent=pixelBusy&&pixelAction==='join'?'Joining invite…':'Join invite';
 $('#pixelLeave').textContent=pixelBusy?'Cancel connection':'Leave match';
 $<HTMLButtonElement>('#pixelSpar').disabled=active||pixelBusy||Boolean(pixel);
 $<HTMLButtonElement>('#reset').disabled=true;$<HTMLSelectElement>('#pixelFighter').disabled=active;for(const b of root.querySelectorAll<HTMLButtonElement>('[data-fighter-pick]'))b.disabled=active;for(const id of forgeFieldIds)$<HTMLButtonElement|HTMLSelectElement|HTMLInputElement>('#'+id).disabled=active;paintPixelBuild();
 for(const id of ['pixelCreate','pixelJoin'])$<HTMLButtonElement>('#'+id).disabled=pixelBusy||Boolean(pixel);
 $<HTMLButtonElement>('#pixelLeave').disabled=!pixel&&!pixelBusy;
}
function peerStatus(ok:boolean,detail?:typeof connectionKind){
 const wasReady=peerReady;peerReady=ok;connectionKind=detail??(ok?'connected':'peer-wait');
 if(!ok){
  if(wasReady||hostSynced)pauseMatchFence(true);
  if(!active){peerPick=null;peerRematch=false;}
  if(pixel?.seat==='guest')guestMayChangeRun=true;
 }else if(!wasReady){lastPeer=0;clearMatchInputs();}
 pixelText(ok?(active?'Re-syncing round…':pixel?.seat==='guest'?'Connected. The host starts the fight.':'Both players connected.'):connectionKind==='disconnected'?'Connection lost. Reconnect your existing seat.':'Waiting for the other player.');
 pixelControls();
}
function receiveMatch(bytes:Uint8Array,sender:string){
 if(mode!=='match'||!pixel||!peerReady)return;
 const packet=receivePixel(bytes,sender,pixel.seat,pixel.id,-1);
 if(!packet){
  if(incompatiblePixel(bytes,sender,pixel.seat,pixel.id)){
   incompatiblePeer=true;peerPick=null;clearMatchInputs();
   pixelText('Game version mismatch. Both players must refresh to the same Havoc build before fighting.');pixelControls();
  }return;
 }
 if(!packet.link)return;
 if(packet.type==='input'){
  if(!samePixelLink(packet.link,hostLink)||packet.seq<=remoteSequence)return;
  remoteSequence=packet.seq;lastPeer=performance.now();incompatiblePeer=false;
  if(!active){peerPick=packet.fighter;peerBuild=packet.build;peerRematch=packet.rematch===true;setMatchRoster(pixelPick,peerPick);}
  if(packet.link[3]===1){if(hostSynced)pauseMatchFence();pixelText('Rival is away. Round paused.');pixelControls();return;}
  if(!hostSynced){
   // First fresh acknowledgement after a fence is always neutral. Any
   // queued commands from the old connection or round can never hit twice.
   hostSynced=true;clearMatchInputs();pixelText(active?'Connection restored. Round resumed.':'Both players connected.');pixelControls();return;
  }
  if(!active){pixelControls();return;}
  if(!matchInputReady())return;
  netAxis=packet.axis;netDown=packet.crouch;
  for(const action of packet.actions)if(netActions.length<2&&!netActions.some(x=>x.action===action.action))netActions.push(action);
  return;
 }
 const wasLive=active,wasHostPaused=hostPaused;
 const priorLink=guestLink,changedRun=!!priorLink&&packet.link[0]!==priorLink[0],changedRound=!!priorLink&&(changedRun||packet.link[1]!==priorLink[1]);
 if(changedRun&&!guestMayChangeRun)return;
 if(priorLink&&!changedRun&&(stalePixelLink(packet.link,priorLink)||packet.seq<=remoteSequence))return;
 if(changedRun){remoteSequence=-1;matchFinished=false;if(active){active=false;root.dataset.gameplayActive='false';setHavocScreen(false);cue('Host restarted · previous round ended');}}
 const changedFence=!samePixelLink(packet.link,priorLink);
 guestLink=packet.link;remoteSequence=packet.seq;lastPeer=performance.now();incompatiblePeer=false;guestMayChangeRun=false;
 hostPaused=packet.link[3]===1;
 if(changedFence||hostPaused)clearMatchInputs();
 if(changedRound){guestRematch=false;readyBuildStamp='';if(packet.frame.phase==='live')active=false;}
 if(hostPaused)pixelText('Re-syncing round…');else pixelText(packet.frame.phase==='live'?'Connected · live fight':packet.frame.phase==='done'?'Fight finished. Ready for rematch.':'Connected. The host starts the fight.');
 const v=packet.frame;
 const previous=remoteVisual;
 if(v.phase==='live'&&!active){
  // Host locks the actual appearance and loadout at the round boundary.
  if(pixelPick!==v.actors[1].fighter){pixelForgeAlias='';pixelPick=v.actors[1].fighter;paintPixelPick();}
  pixelBuild={school:v.actors[1].school,skills:v.actors[1].skills,slot:v.actors[1].slot};
  remoteContact=[-1,-1];remoteFxStamp=0;tick=0;effects=[];disciplineFx=[];matchEpoch++;localNetActions=[];for(const f of fighters){f.visualContact=undefined;delete f.visualCast;}}
 setMatchRoster(v.actors[0].fighter,v.actors[1].fighter);
 const receivedAt=performance.now();
 remoteFrom=([0,1] as const).map(i=>{
  const a=v.actors[i],old=previous?.[i];
  return !old||v.phase!=='live'||!active||Math.abs(a.x-old.x)>80?{x:a.x,y:a.y}:smoothRemote(i as 0|1,receivedAt);
 }) as typeof remoteFrom;
 remoteAt=receivedAt;remoteVisual=v.actors;remotePuppets=v.phase==='live'?(v.puppets??[]):[];remoteTides=v.phase==='live'?(v.tides??[]):[];remoteFinishers=v.phase==='live'?(v.finishers??[]):[];remoteTerrain=v.phase==='live'?v.terrain:undefined;
 for(const side of [0,1] as const){
  const a=v.actors[side],f=fighters[side];f.x=a.x;f.y=a.y;f.face=a.face;f.pose=a.pose;
  if(a.pose==='special'&&a.school!=='none'){
   const school=a.school as Discipline,age=remoteUltimateElapsed(a.cd[2],school);
   if(age!==null){
    const start=tick-age;
    if(!f.visualCast?.ultimate||Math.abs(start-f.visualCast.at)>350)f.visualCast=ultimateCastMotion(f.profile,school,start,start+havocUltimates[school].recovery);
   }
  }else if(f.visualCast?.ultimate)delete f.visualCast;

  if(a.contact&&a.contact.stamp!==remoteContact[side]){
   remoteContact[side]=a.contact.stamp;f.visualContact={at:tick,kind:a.contact.kind,power:a.contact.power,...(a.contact.physical?{physical:a.contact.physical}:{})};
   if(v.phase==='live'){
    const attack=v.actors[side===0?1:0].pose,art=isDirectionalArt(attack)&&!a.contact.kind.startsWith('guard')?directionalArts[attack].impact:undefined;
    const ph=a.contact.physical;
    effect(ph?.[0]??f.x,ph?.[1]??FLOOR_FOR_FX-f.y-(a.contact.kind==='low'||a.contact.kind==='guard-low'?9:23),Math.max(.7,a.contact.power*1.5),a.contact.kind.startsWith('guard')?'guard':ph?.[3].endsWith('kick')?'heavy':art==='heel'?'heavy':art?'counter':'strike',ph?.[2]??-f.face,null,art,ph?.[3]);
   }
  }
 }

 for(const fx of v.fx){
  if(fx.art?.owner!==undefined&&!fx.art.resolved&&fx.art.spent!==undefined){
   for(const local of disciplineFx)if(local.kind===fx.kind&&local.art?.owner===fx.art.owner&&local.art.slot===fx.art.slot&&!local.art.resolved){const bits=(local.art.spent??0)|fx.art.spent;if(bits!==local.art.spent){local.art.spent=bits;artProbeVersion++;}}
  }
  if(fx.stamp>remoteFxStamp){
  remoteFxStamp=fx.stamp;
  const art=fx.art;if(art?.owner!==undefined&&!art.resolved&&art.slot>=0&&fighters[art.owner].pose==='special')
   fighters[art.owner].visualCast=learnedCast(fx.kind,art.slot,tick,tick+230,art.linked??false);
  powerFx(fx.kind,fx.x,fx.y,fx.face,fx.impact,fx.ultimate,fx.art);
 }}
 p1=v.p1;p2=v.p2;energy1=v.a1;energy2=v.a2;timer=v.remaining;
 if(v.phase==='live'&&!active){active=true;root.dataset.gameplayActive='true';setHavocScreen(true);cue('Fight!');}
 if(v.phase==='live'&&active&&previous){
  const me=v.actors[1],old=previous[1],rival=v.actors[0];

  const newFusion=me.school!=='none'&&me.fp>=0&&me.fc>=50&&me.fc>old.fc+5?fusionPlan(me.school,FUSION_SCHOOLS[me.fp]!):null;
  const rivalFusion=rival.school!=='none'&&rival.fp>=0&&rival.fc>=50&&rival.fc>previous[0].fc+5?fusionPlan(rival.school,FUSION_SCHOOLS[rival.fp]!):null;
  if(me.hint==='tide-ready'&&old.hint!=='tide-ready')cue('Perfect guard · Tide Riposte');
  else if(me.hint==='chase-strike'&&old.hint!=='chase-strike')cue('Crosswind Chase');
  else if(me.hint==='fusion'&&old.hint!=='fusion')cue('Fusion confirmed · High Kick: Sky Break / Low Kick: Ground Break');
  else if(newFusion)cue(newFusion.name+' · Fusion');
  else if(rivalFusion)cue('Rival · '+rivalFusion.name);
  else if(me.pose!==old.pose||me.wind!==old.wind){
   if(me.pose==='wind'&&arenaMoveNames[me.wind])cue(arenaMoveNames[me.wind]+' · startup');
   else if(arenaMoveNames[me.pose])cue(arenaMoveNames[me.pose]+(rival.contact?' · contact':''));
   else if(me.pose==='knockdown')cue('Knocked down · recover');
   else if(me.pose==='hit')cue('Rival hit');
   else if(me.pose==='guard'||me.pose==='guard-low')cue(me.pose==='guard-low'?'Low guard':'High guard');
  }
 }
 if(v.phase==='done'&&!matchFinished){rankingPanel.show({id:pixel.id,owner:pixel.ownerId,hp:[clamp(p1,0,100),clamp(p2,0,100)],run:packet.link[0],round:packet.link[1]});if(replayCapture){replayForce=true;frameDraw();replayForce=false;archiveFight();}matchFinished=true;guestRematch=false;readyBuildStamp='';localNetActions=[];held.clear();releaseStick();active=false;root.dataset.gameplayActive='false';setHavocScreen(false);cue(p1===p2?'Draw':p1>p2?'You lost':'You won');}
 if(v.phase==='live'){if(changedRound||!wasLive)rankingPanel.clear();matchFinished=false;}
 // The existing lifecycle RAF already presents each authoritative snapshot.
 // Do not repaint an entire arena and hidden lobby from every network packet.
 if(v.phase!=='live'||!wasLive||changedFence||changedRound||wasHostPaused!==hostPaused){
  paint();frameDraw();pixelControls();
 }else{
  // The guest receives health and the matching combo opportunity in the
  // same authoritative frame. Publish both HUD values before the next RAF
  // so a fast follow-up cannot see an unrelated or stale attack label.
  paint();paintComboRoute();const power=readArenaPowers();paintMatchPowers(power);paintSkillDeck(power);
 }
}
// Capture the actual host simulation after input fencing, not a rounded
// guest snapshot. All absolute deadlines remain on the saved simulation clock.
type HostRecovery={
 active:boolean;finished:boolean;link:PixelLink;seq:number;tick:number;p1:number;p2:number;energy1:number;energy2:number;timer:number;
 fighters:typeof fighters;powers:typeof matchPowers;peerPick:PixelFighterId;peerBuild:PixelBuild;terrain:typeof havocGates;
 tides:typeof tides;finishers:typeof cinematicFinishers;puppets:typeof puppetSquads;arsenal:typeof arsenal;learned:typeof learnedMotions;
 fusion:typeof fusionConfirms;fusionSerial:number;effects:typeof effects;elementFx:typeof disciplineFx;matchFx:typeof matchFx;matchFxSerial:number;combos:typeof matchCombos;rush:typeof matchRushCharge;
};
function saveMatchRecovery(){
 if(mode!=='match'||!pixel||disposed)return;
 if(pixel.seat==='host')pauseMatchFence(true);else clearMatchInputs();
 localAway=true;sendPixel(performance.now(),true);
 const host:HostRecovery|null=pixel.seat==='host'?{active,finished:matchFinished,link:hostLink,seq:pixelSequence,tick,p1,p2,energy1,energy2,timer,fighters,powers:matchPowers,peerPick:peerPick??'rival',peerBuild,terrain:havocGates,tides,finishers:cinematicFinishers,puppets:puppetSquads,arsenal,learned:learnedMotions,fusion:fusionConfirms,fusionSerial,effects,elementFx:disciplineFx,matchFx,matchFxSerial,combos:matchCombos,rush:matchRushCharge}:null;
 const saved:SavedMatch={version:1,at:Date.now(),owner:pixel.ownerId,id:pixel.id,code:pixel.code,seat:pixel.seat,source:matchSource,pick:pixelPick,build:pixelBuild,host:host as unknown as Record<string,unknown>|null};
 try{const raw=encodeSavedMatch(saved);if(raw){sessionStorage.setItem(RECOVERY_KEY,raw);savedRecovery=saved;}else sessionStorage.removeItem(RECOVERY_KEY);}catch{}
}
function restoreHostRecovery(saved:SavedMatch){
 const s=saved.host as unknown as HostRecovery;
 hostLink=fencePixelLink(s.link);pixelSequence=s.seq;hostSynced=false;remoteSequence=-1;lastPeer=0;lastNet=0;netAccumulator=0;
 tick=s.tick;last=0;p1=s.p1;p2=s.p2;energy1=s.energy1;energy2=s.energy2;timer=s.timer;active=s.active;matchFinished=s.finished;
 fighters=s.fighters;matchPowers=s.powers;peerPick=s.peerPick;peerBuild=s.peerBuild;havocGates=s.terrain;tides=s.tides;cinematicFinishers=s.finishers;puppetSquads=s.puppets;arsenal=s.arsenal;learnedMotions=s.learned;
 fusionConfirms=s.fusion;fusionSerial=s.fusionSerial;effects=s.effects;disciplineFx=s.elementFx;matchFx=s.matchFx;matchFxSerial=s.matchFxSerial;matchCombos=s.combos;matchRushCharge=s.rush;
 setMatchRoster(pixelPick,peerPick);clearMatchInputs();matchEpoch++;artProbeVersion++;
 root.dataset.gameplayActive=String(active);setHavocScreen(active);if(matchFinished&&pixel)rankingPanel.show({id:pixel.id,owner:pixel.ownerId,hp:[clamp(p1,0,100),clamp(p2,0,100)],run:hostLink[0],round:hostLink[1]});
 $<HTMLSelectElement>('#mode').disabled=active;$<HTMLSelectElement>('#difficulty').disabled=active;
 if(active)$('#start').textContent='Fight in progress';
 paint();frameDraw();
}
async function resumeSavedMatch(){
 if(!savedRecovery||pixelBusy||queueUpdating||pixel||active)return;
 const saved=savedRecovery,select=$<HTMLSelectElement>('#mode');
 if(mode!=='match'){select.value='match';select.dispatchEvent(new Event('change',{bubbles:true}));}
 await enterPixel('seat',saved);
}
function closePixel(preserveRecovery=false){
 competitive.reset(); replayCapture=null;replayPanel.close();rankingPanel.reset();const shareField=$<HTMLInputElement>('#pixelShareManual');shareField.value='';shareField.hidden=true;
 const wasSearching=pixelAction==='matchmake',oldSource=matchSource;
 if(!preserveRecovery)clearSavedRecovery();
 pixelEpoch++;pixelAttempt?.abort();pixelAttempt=null;pixelAction=null;const rt=pixel;pixel=null;pixelBusy=false;peerReady=false;incompatiblePeer=false;peerPick=null;remoteVisual=null;remoteFrom=null;remoteContact=[-1,-1];
 netAxis=0;netDown=false;netActions=[];localNetActions=[];lastPeer=lastNet=0;netAccumulator=0;resetMatchLink();matchFinished=false;connectionKind='peer-wait';
 if(mode==='match'){active=false;resetMatchCombos();renderMatchCombo();root.dataset.gameplayActive='false';setHavocScreen(false);lifecycle.clearFrame();clearInterval(clock);$<HTMLSelectElement>('#mode').disabled=false;$<HTMLSelectElement>('#difficulty').disabled=false;pixelText('Match closed.');pixelControls();}
 if(rt)void rt.close().catch(()=>{});
 if(!preserveRecovery&&((wasSearching&&!rt)||(rt&&oldSource==='public'))){
  queueUpdating=true;pixelControls();
  void import('./samurai-pixel-transport').then(async m=>{
   if(rt){await m.leavePixelMatchmaking(rt.code);if(!pixel)pixelText('Public match left. You can find another opponent.');}
   else {const result=await m.cancelPixelMatchmaking();if(result.matched===true&&typeof result.code==='string')await m.leavePixelMatchmaking(result.code);if(!pixel)pixelText('Matchmaking cancelled.');}
  }).catch(()=>{if(!pixel)pixelText(rt?'Match closed locally. Find again to recover the assigned public seat.':'Could not confirm cancellation; the search expires shortly.');}).finally(()=>{queueUpdating=false;if(!disposed)pixelControls();});
 }
 refreshSavedRecovery();
}
async function enterPixel(action:'create'|'join'|'matchmake'|'seat',saved?:SavedMatch){
 if(mode!=='match'||pixelBusy||queueUpdating||pixel||disposed)return;
 const code=saved?.code??$<HTMLInputElement>('#pixelCode').value.replace(/[\s-]/g,'').toUpperCase();
 if(action==='join'&&!/^[A-F0-9]{12}$/.test(code)){pixelText('Enter the 12-character invite code.');return;}
 if(!saved&&savedRecovery){
  const same=action==='join'&&code===savedRecovery.code||action==='matchmake'&&savedRecovery.source==='public'||action==='create'&&savedRecovery.source==='private'&&savedRecovery.seat==='host';
  if(same){await enterPixel('seat',savedRecovery);return;}
  pixelText('Resume or discard your saved fight before joining another match.');refreshSavedRecovery();return;
 }
 pixelBusy=true;pixelAction=action;const own=++pixelEpoch,attempt=new AbortController();pixelAttempt=attempt;pixelControls();pixelText(action==='matchmake'?'Searching for a public opponent…':action==='seat'?'Recovering your verified seat…':'Opening private arena…');
 let deadline:ReturnType<typeof setTimeout>|undefined;
 try{
  const connect=(async()=>{
   const {openPixelTransport}=await import('./samurai-pixel-transport');
   if(attempt.signal.aborted)throw Error('Invite cancelled.');
   const rt=await openPixelTransport(action,code,(data,seat)=>{if(own===pixelEpoch&&!attempt.signal.aborted)receiveMatch(data,seat);},(ok,detail)=>{if(own===pixelEpoch&&!attempt.signal.aborted)peerStatus(ok,detail);},attempt.signal,message=>{if(own===pixelEpoch&&!attempt.signal.aborted)pixelText(message);});
   if(attempt.signal.aborted){void rt.close();throw Error('Invite cancelled.');}
   return rt;
  })();
  const timeout=new Promise<never>((_,reject)=>{deadline=setTimeout(()=>{attempt.abort();reject(Error('Connection timed out. Try again or open the game in Safari or Chrome.'));},action==='matchmake'?90000:20000);});
  const rt=await Promise.race([connect,timeout]);
  if(disposed||own!==pixelEpoch||mode!=='match'){void rt.close();return;}
  if(saved&&!savedSeatMatches(saved,rt)){void rt.close();clearSavedRecovery();throw Error('Saved fight does not belong to this verified seat.');}
  pixel=rt;matchSource=saved?.source??rt.source;pixelSequence=0;resetMatchLink();matchFinished=false;peerPick=null;remoteVisual=null;remoteFrom=null;remoteContact=[-1,-1];
  if(saved){pixelPick=saved.pick;pixelBuild=saved.build;pixelPickChosen=true;}
  else if(!pixelPickChosen&&rt.seat==='guest')pixelPick='rival';
  paintPixelPick();lastPixelBuildPaint='';paintPixelBuild();
  if(saved&&rt.seat==='host')restoreHostRecovery(saved);
  else{fighters=[body(120,1),body(264,-1)];if(rt.seat==='host')setMatchRoster(pixelPick,'rival');held.clear();releaseStick();paint();frameDraw();}
  clearSavedRecovery();
  $<HTMLInputElement>('#pixelCode').value=rt.code;
  peerStatus(peerReady,connectionKind);
  lifecycle.frame(frame);
 }catch(error){if(own===pixelEpoch)pixelText(error instanceof Error?error.message:'Private match could not open.');}
 finally{clearTimeout(deadline);if(own===pixelEpoch){pixelAttempt=null;pixelAction=null;pixelBusy=false;pixelControls();}}
}
async function reconnectPixel(){
 if(mode!=='match'||!pixel||pixelBusy||disposed)return;
 const old=pixel,own=++pixelEpoch,attempt=new AbortController();
 pauseMatchFence(true);peerReady=false;connectionKind='reconnecting';pixelBusy=true;pixelAction='seat';pixelAttempt=attempt;pixelControls();pixelText('Recovering your existing seat…');
 let deadline:ReturnType<typeof setTimeout>|undefined,ready=false,detail:PixelConnectionDetail='peer-wait',installed=false;
 try{
  await old.close().catch(()=>{});
  const {openPixelTransport}=await import('./samurai-pixel-transport');
  const transport=openPixelTransport('seat',old.code,(data,seat)=>{if(installed&&own===pixelEpoch&&!attempt.signal.aborted)receiveMatch(data,seat);},(ok,d)=>{ready=ok;detail=d??(ok?'connected':'peer-wait');if(installed&&own===pixelEpoch&&!attempt.signal.aborted)peerStatus(ok,detail);},attempt.signal,message=>{if(own===pixelEpoch&&!attempt.signal.aborted)pixelText(message);}).then(rt=>{if(attempt.signal.aborted||own!==pixelEpoch){void rt.close();throw Error('Reconnect cancelled.');}return rt;});
  const timeout=new Promise<never>((_,reject)=>{deadline=setTimeout(()=>{attempt.abort();reject(Error('Reconnect timed out. Try again.'));},20000);});
  const rt=await Promise.race([transport,timeout]);
  if(disposed||own!==pixelEpoch||mode!=='match'||rt.id!==old.id||rt.seat!==old.seat||rt.ownerId!==old.ownerId){void rt.close();throw Error('Could not recover the original match seat.');}
  pixel=rt;installed=true;netWriting=false;sendTicket++;lastNet=0;peerStatus(ready,detail);lifecycle.frame(frame);
 }catch(e){if(own===pixelEpoch){connectionKind='disconnected';pixelText(e instanceof Error?e.message:'Seat reconnect failed. Try again.');}}
 finally{clearTimeout(deadline);if(own===pixelEpoch){pixelAttempt=null;pixelAction=null;pixelBusy=false;pixelControls();}}
}
let matchFinished=false;
let matchCombos:[{hits:number;until:number},{hits:number;until:number}]=[{hits:0,until:0},{hits:0,until:0}];
function resetMatchCombos(){matchCombos=[{hits:0,until:0},{hits:0,until:0}];matchRushCharge=[0,0];}
function currentMatchCombo(side:0|1){const c=matchCombos[side];return active&&c.until>tick?c.hits:0;}
function matchComboContact(side:0|1,clean:boolean){
 const state=matchCombos[side],other=matchCombos[side===0?1:0];
 if(!clean){state.hits=0;state.until=0;return;}
 state.hits=Math.min(99,currentMatchCombo(side)+1);state.until=tick+1150;other.hits=0;other.until=0;
}
function renderMatchCombo(){
 if(mode!=='match')return;
 const side=pixel?.seat==='guest'?1:0,count=active?(side===1?remoteVisual?.[1]?.combo??0:currentMatchCombo(0)):0;
 const el=$('#combo'),text=String(count);if(el.textContent!==text)el.textContent=text;
 putToggle(el.parentElement!,'data-live-combo',count>1);
}
function sendPixel(now:number,force=false){
 if(!peerReady||!pixel||(!force&&now-lastNet<50))return;
 if(netWriting&&now-lastNet<PIXEL_HEARTBEAT_MS)return;
 if(netWriting){netWriting=false;sendTicket++;}
 const rt=pixel;lastNet=now;
 const inputReady=matchInputReady(now);
 if(rt.seat==='guest'&&guestRematch&&readyBuildStamp!==matchBuildStamp())guestRematch=false;
 const val=rt.seat==='guest'?{type:'input' as const,...(guestLink?{link:[guestLink[0],guestLink[1],guestLink[2],localAway||!lastPeer||now-lastPeer>=PIXEL_HEARTBEAT_MS?1:0] as PixelLink}:{}),...(guestRematch&&!active?{rematch:true as const}:{}),fighter:pixelPick,build:pixelBuild,axis:inputReady&&active?localAxis():0,crouch:inputReady&&active&&crouching(0),actions:inputReady&&active?localNetActions.splice(0,2):[]}:
  {type:'frame' as const,link:[hostLink[0],hostLink[1],hostLink[2],inputReady?0:1] as PixelLink,...(peerRematch&&!active?{rematch:true as const}:{}),frame:{actors:fighters.map(matchActor) as NetFrame['actors'],p1:clamp(p1,0,100),p2:clamp(p2,0,100),a1:energy1,a2:energy2,remaining:Math.max(0,timer),...(active&&puppetSquads.length?{puppets:puppetWire(puppetSquads,tick)}:{}),...(active&&tides.some(t=>t.until>tick||t.burst&&tick-t.burst.at<520)?{tides:tideWire(tides,tick)}:{}),...(active?{terrain:terrainWire(havocGates,tick)}:{}),...(active&&cinematicFinishers.some(f=>f.hits>0&&tick-f.at<960)?{finishers:finisherWire(cinematicFinishers,tick)}:{}),fx:matchFx.filter(x=>tick-x.at<400).map(({at,...fx})=>fx),phase:active?'live' as const:matchFinished?'done' as const:'ready' as const}};
 netWriting=true;const ticket=++sendTicket;
 void rt.send(encodePixel(rt.id,++pixelSequence,val),val.type==='input').catch(()=>{if(pixel===rt&&ticket===sendTicket){pauseMatchFence();pixelText('Connection interrupted. Recovering round…');}}).finally(()=>{if(pixel===rt&&ticket===sendTicket){netWriting=false;if(rt.seat==='guest'&&active&&localNetActions.length&&matchInputReady())sendPixel(performance.now(),true);}});
}
function localAxis(){
 const arrows=mode!=='local';
 const left=held.has('a')||arrows&&held.has('arrowleft'), right=held.has('d')||arrows&&held.has('arrowright');
 return clamp(Number(right)-Number(left)+stickX+(pads[0]?.x??0),-1,1);
}
let commandAxis:number|null=null,commandCrouch:boolean|null=null;
function combatAxis(side:0|1){return side===0?localAxis():commandAxis!==null?commandAxis:mode==='match'?netAxis:clamp(Number(held.has('arrowright'))-Number(held.has('arrowleft'))+(pads[1]?.x??0),-1,1);}
function crouching(side:0|1){
 return mode==='match'&&pixel?.seat==='host'&&side===1?(commandCrouch??netDown):side===0?(stickDown||held.has('s')||mode!=='local'&&held.has('arrowdown')||Boolean(pads[0]?.down)):(held.has('arrowdown')||Boolean(pads[1]?.down));
}
let roster=readRoster(),perk:TrialPerk='none';
function options(select:HTMLSelectElement,entries:readonly FighterProfile[],selected:string,newLabel?:string){
 select.replaceChildren();
 if(newLabel)select.add(new Option(newLabel,''));
 for(const f of entries)select.add(new Option(f.name,f.id));
 select.value=selected;
 if(select.selectedIndex===-1)select.selectedIndex=0;
}
let privatePracticeFighter:FighterProfile|null=null;
const finder=(id:string)=>[...(privatePracticeFighter?[privatePracticeFighter]:[]),starter,challenger,...stylePresets,...elementalPresets,...roster].find(f=>f.id===id);
function paintFighterNames(a:FighterProfile,b:FighterProfile){
 $('#playerName').textContent=a.name;$('#enemyName').textContent=b.id==='rival'&&mode==='local'?'Player Two':b.name;
}
function updateNames(){
 const a=finder($<HTMLSelectElement>('#fighterA').value)??starter,b=finder($<HTMLSelectElement>('#fighterB').value)??challenger;
 $('#styleInfo').textContent=`${a.name} · ${styles[a.style].label}: ${styles[a.style].detail}.`+(familyRoute[a.id]?' '+familyRoute[a.id]+' (Havoc, Training and private matches).':'');
 paintFighterPortrait($<HTMLCanvasElement>('#fighterPortraitA'),a);paintFighterPortrait($<HTMLCanvasElement>('#fighterPortraitB'),b,-1);
 $('#fighterPortraitNameA').textContent=a.name;$('#fighterPortraitNameB').textContent=b.name;
 for(const b of root.querySelectorAll<HTMLButtonElement>('[data-family-fighter]')){b.setAttribute('aria-pressed',String(b.dataset.familyFighter===a.id));b.disabled=mode==='match'||mode==='online'||active&&mode!=='training';}
 if(active||mode==='online'||mode==='match')return;
 paintFighterNames(a,b);
 fighters=[body(120,1,a),body(264,-1,b)];frameDraw();
}
function updateRoster(){
 const a=$<HTMLSelectElement>('#fighterA'),b=$<HTMLSelectElement>('#fighterB'),edit=$<HTMLSelectElement>('#editFighter');
 options(a,[starter,challenger,...stylePresets,...elementalPresets,...roster,...(privatePracticeFighter?[privatePracticeFighter]:[])],a.value||starter.id);
 options(b,[challenger,starter,...stylePresets,...elementalPresets,...roster],b.value||challenger.id);
 options(edit,roster,edit.value,'New fighter');
 updateNames();refreshPixelSaved();
}
function previewForge(){
 const appearance=$<HTMLSelectElement>('#fightAppearance').value as Appearance,skinTone=$<HTMLSelectElement>('#fightSkinTone').value as SkinTone;
 const profile:FighterProfile={id:'preview',name:$<HTMLInputElement>('#fighterName').value||'Custom Fighter',style:$<HTMLSelectElement>('#fightStyle').value as FighterProfile['style'],palette:$<HTMLSelectElement>('#fightPalette').value as FighterProfile['palette'],form:$<HTMLSelectElement>('#fightForm').value as FighterProfile['form'],...(appearance&&appearances.includes(appearance)?{appearance}:{}),...(skinTone&&Object.hasOwn(skinTones,skinTone)?{skinTone}:{})};
 paintFighterPortrait($<HTMLCanvasElement>('#forgePortrait'),profile);$('#forgePortraitDetail').textContent=fighterArt(profile).title+' · '+styles[profile.style].label;
}
function editing(){
 const edit=$<HTMLSelectElement>('#editFighter'),f=roster.find(x=>x.id===edit.value);
 $<HTMLInputElement>('#fighterName').value=f?.name??'';
 $<HTMLSelectElement>('#fightStyle').value=f?.style??'balanced';$<HTMLSelectElement>('#fightPalette').value=f?.palette??'mint';
 $<HTMLSelectElement>('#fightForm').value=f?.form??forms[0];
 $<HTMLSelectElement>('#fightAppearance').value=f?.appearance??'';$<HTMLSelectElement>('#fightSkinTone').value=f?.skinTone??'';
 $<HTMLButtonElement>('#removeFighter').disabled=!f;previewForge();
}

const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
const cue=(message:string)=>{if($('#fightCue').textContent!==message)$('#fightCue').textContent=message;};
const renderViews:[FighterView,FighterView]=[{x:0,y:0,face:1,pose:'idle'},{x:0,y:0,face:-1,pose:'idle'}];
let dashStrikeUntil=0;
let slipUntil=0,nextSlip=0,nextImpactEscape=0;
const SKY_CHASE_COST=14,IMPACT_ESCAPE_COST=32,IMPACT_ESCAPE_COOLDOWN=3600;
function airRiftReady(f:Body,g:Body){
 return active&&depthCombat()&&!roundBreak&&!bladeBind&&!f.pending&&f.stun<=tick&&g.stun>tick&&
  (f.chainFrom==='air-close'||f.chainFrom==='family-air')&&tick<=f.chainUntil&&f.y>=1&&g.y>=1&&Math.abs(f.y-g.y)<=22&&Math.abs(f.x-g.x)<=Math.min(58,44*styles[f.profile.style].reach+16);
}
function skyChaseReady(f:Body,g:Body){
 return active&&depthCombat()&&!roundBreak&&!bladeBind&&f.chainFrom==='launch'&&tick<=f.chainUntil&&f.y>=1&&g.y>=1&&Math.abs(f.x-g.x)<=72&&f.stun<=tick&&!f.airDashed&&!f.pending&&fighterAura(f)>=SKY_CHASE_COST;
}
function impactEscapeWindow(f:Body,g:Body){
 return active&&depthCombat()&&!roundBreak&&!bladeBind&&f.stun>tick&&f.pose==='hit'&&f.y<2&&g.y<8&&Math.abs(f.x-g.x)<=52&&
  !!g.chainFrom&&tick<=g.chainUntil;
}
function startSkyChase(f:Body,g:Body){
 const direction=Math.sign(g.x-f.x)||f.face;
 const travel=clamp(Math.abs(g.x-f.x)-18,0,36);
 spendFighterAura(f,SKY_CHASE_COST);f.airDashed=true;f.guard=0;f.airUntil=0;f.face=direction;
 f.vy=Math.max(f.vy,g.vy);f.pose='dash';f.busy=tick+120;
 f.slide=direction*travel/.12;f.slideUntil=tick+120;f.dashCurve=true;
 f.queue=null;f.chainFrom='air-chase';f.chainAt=tick+80;f.chainUntil=tick+265;
 effect(f.x,FLOOR_FOR_FX-f.y,1.15,'wave',direction,'dash');
 cue('Sky Chase · High Strike to pursue');paintComboRoute();paintDashStrikeReady();paint();
}
function fighterAura(f:Body){return f===fighters[0]?energy1:energy2;}
function spendFighterAura(f:Body,cost:number){if(f===fighters[0])energy1-=cost;else energy2-=cost;}
function startImpactEscape(f:Body,g:Body){
 if((f.nextImpactEscape??0)>tick){cue('Impact Escape recovering');return;}
 if(fighterAura(f)<IMPACT_ESCAPE_COST){cue('Impact Escape needs 32 Aura');return;}
 const direction=Math.sign(g.x-f.x)||f.face;
 spendFighterAura(f,IMPACT_ESCAPE_COST);f.nextImpactEscape=tick+IMPACT_ESCAPE_COOLDOWN;if(f===fighters[0])nextImpactEscape=f.nextImpactEscape;
 f.stun=0;f.busy=tick+155;f.pending=null;f.queue=null;f.guard=0;f.chainFrom=null;f.chainUntil=0;f.pose='dash';
 f.face=direction;f.slide=-direction*26/.12;f.slideUntil=tick+120;f.dashCurve=true;f.dash=tick+540;
 g.pending=null;g.queue=null;g.chainFrom=null;g.chainUntil=0;g.slideUntil=0;g.busy=Math.max(g.busy,tick+200);
 nextAI=Math.max(nextAI,tick+360);rivalLaunchUntil=0;
 effect(f.x,FLOOR_FOR_FX-f.y,1.45,'perfect',-direction,'break');
 cue('Impact Escape · 32 Aura spent');roundRead('Ground combo escaped','counter');paintComboRoute();paintDashStrikeReady();paint();
}
const SLIP_COST=18,SLIP_WINDOW=165,SLIP_RECHARGE=1700;
function slipAvailable(f:Body){return active&&havocSolo()&&!roundBreak&&!bladeBind&&f.y<2&&f.stun<=tick&&f.guard>tick&&!f.pending;}
function startGuardSlip(f:Body,g:Body){
 if(nextSlip>tick){cue('Guard Slip recovering');return;}
 if(energy1<SLIP_COST){cue('Guard Slip needs 18 Aura');return;}
 nextSlip=tick+SLIP_RECHARGE;slipUntil=tick+SLIP_WINDOW;energy1-=SLIP_COST;
 f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;dashStrikeUntil=0;
 perfectCounterUntil=0;f.face=g.x>=f.x?1:-1;f.slide=-f.face*12/.12;f.slideUntil=tick+120;f.dashCurve=true;
 f.busy=tick+230;f.pose='dash';
 fightAudio.play('dash');cue('Guard Slip · evade');paint();
}
function finishGuardSlip(player:Body,rival:Body){
 slipUntil=0;player.busy=tick+32;player.slideUntil=tick;
 rival.stun=Math.max(rival.stun,tick+300);rival.busy=Math.max(rival.busy,tick+340);
 rival.slideUntil=0;rival.queue=null;rival.chainFrom=null;rival.chainUntil=0;rival.guard=0;
 perfectCounterUntil=rival.openUntil=tick+340;rivalReadUntil=rival.openUntil;nextAI=Math.max(nextAI,rival.openUntil+170);
 effect(player.x,FLOOR_FOR_FX-player.y,1,'perfect',player.face);
 roundRead(palmCounterReady(player,rival)?'Slip counter · choose high or low palm':crescentReady(player,rival)?'Slip counter · High Strike for Crescent Reversal':'Slip counter · strike now','punish');
 cue('Guard Slip · counter open');paint();
}
const dashStrikeButton=root.querySelector<HTMLButtonElement>('[data-action=quick]')!;
function dashStrikeReady(f:Body){
 return dashStrikeUntil>tick&&f.pose==='dash'&&f.y===0&&f.stun<=tick;
}
function paintDashStrikeReady(){
 if(mode==='match'){
  const h=localMatchHint();
  const label=h==='escape'?'Back + Dash':(h==='chase'||h==='gale-chase')?'Sky Chase · 14':h==='crosswind-chase'?'Crosswind Chase':h==='rush-ready'?'Phantom Rush':'Dash';if($('#dashLabel').textContent!==label)$('#dashLabel').textContent=label;
  putToggle(rushDash,'data-impact-escape',h==='escape');putToggle(rushDash,'data-sky-chase',h==='chase'||h==='gale-chase');putToggle(rushDash,'data-guard-slip',false);putToggle(dashStrikeButton,'data-dash-strike',false);putToggle(rushDash,'data-crosswind-chase',h==='crosswind-chase');putToggle(rushDash,'data-player-rush',h==='rush-ready');
  return;
 }
 const ready=active&&dashStrikeReady(fighters[0]);
 const slip=slipAvailable(fighters[0]),dash=$('#dashLabel');
 const escape=impactEscapeWindow(fighters[0],fighters[1]),sky=skyChaseReady(fighters[0],fighters[1]);
 const label=escape?(nextImpactEscape>tick?'Escape cooling':energy1<IMPACT_ESCAPE_COST?'Escape · 32':'Back + Dash'):sky?'Sky Chase · 14':slip?(nextSlip>tick?'Slip cooling':energy1<SLIP_COST?'Slip · 18 Aura':'Guard Slip'):'Dash';
 if(dash.textContent!==label)dash.textContent=label;
 putToggle(rushDash,'data-guard-slip',slip&&nextSlip<=tick&&energy1>=SLIP_COST);
 putToggle(rushDash,'data-sky-chase',sky);putToggle(rushDash,'data-impact-escape',escape&&nextImpactEscape<=tick&&energy1>=IMPACT_ESCAPE_COST);
 putToggle(dashStrikeButton,'data-dash-strike',ready);
}
const moonButton=root.querySelector<HTMLButtonElement>('[data-action=low-kick]')!;
const bridgeButton=root.querySelector<HTMLButtonElement>('[data-action=low-strike]')!;
const launchButton=root.querySelector<HTMLButtonElement>('[data-action=heavy]')!;
const routeRead=$('#fusionRoute'),rushMeter=$('#playerRushMeter');
function neutralArtLabels(f:Body,enabled:boolean,down:boolean,axis:number){
 const grounded=enabled&&f.y<2;
 const upper=grounded&&down,fade=grounded&&!down&&axis*f.face<-.45;
 return {upper,fade,hint:upper?'Down + Strike · Dragon Upper / Down + Kick · Cyclone Heel':fade?'Away + Low Strike · Fade Palm':''};
}
const faceLabels=[dashStrikeButton,bridgeButton,launchButton,moonButton].map(b=>b.querySelector('span')!);
const readyLabels=['High strike','Low strike','High kick','Low kick'];
function paintAttackLabels(high:string,low:string,kick:string,sweep:string){
 if(readyLabels[0]!==high){readyLabels[0]=high;faceLabels[0]!.textContent=high;}
 if(readyLabels[1]!==low){readyLabels[1]=low;faceLabels[1]!.textContent=low;}
 if(readyLabels[2]!==kick){readyLabels[2]=kick;faceLabels[2]!.textContent=kick;}
 if(readyLabels[3]!==sweep){readyLabels[3]=sweep;faceLabels[3]!.textContent=sweep;}
}
const rushDash=root.querySelector<HTMLButtonElement>('[data-action=dash]')!;
function crosswindChaseReady(f:Body){
 return active&&!roundBreak&&!bladeBind&&f.stun<=tick&&f.chainFrom==='chase-ready'&&tick<=f.chainUntil&&f.dash<=tick&&!f.pending;
}
function playerRushReady(f:Body){return active&&!roundBreak&&!bladeBind&&!nextWaveAt&&playerRushMode()&&(mode==='match'?matchRushCharge[f===fighters[0]?0:1]:rushCharge)===3&&f.y===0&&f.vy<=0&&f.stun<=tick&&!f.pending&&f.dash<=tick;}
let lastComboRoute='',lastBuffered:HTMLElement|null=null;
function paintBufferedStrike(f:Body){
 const queued=active&&!roundBreak&&f.stun<=tick?(f.pending?.buffered??f.pending?.bufferedPower??f.confirmedPower?.action??(f.chainFrom&&tick<=f.chainUntil?f.queue:null)):null;
 const selector=queued?(fusionAction(queued)?'#quickFusionCast':skillActionSlot(queued)!==null?'[data-action=technique]':'[data-action='+queued+']'):null;
 const button=selector?root.querySelector<HTMLElement>(selector):null;
 if(button===lastBuffered)return;
 lastBuffered?.removeAttribute('data-buffered-strike');
 lastBuffered=button;
 button?.setAttribute('data-buffered-strike','');
}
function fallingFangReady(f:Body){
 return (mode==='solo'||skyfallMode())&&f.y>=12&&f.stun<=tick&&f.busy<=tick&&!f.pending&&
  !((f.chainFrom==='skyfall'||f.chainFrom==='air-close'||f.chainFrom==='air-rift'||f.chainFrom==='family-air'||f.chainFrom==='family-air-extended')&&tick<=f.chainUntil&&fighters[1].y>1);
}
function vaultStrikeReady(f:Body,g:Body){
 return active&&!roundBreak&&!bladeBind&&mode==='solo'&&difficulty===3&&tick<vaultUntil&&tick<g.openUntil&&
  f.y>=9&&f.airUntil<=tick&&g.y<2&&Math.abs(f.x-g.x)<=51&&f.stun<=tick&&f.busy<=tick&&!f.pending;
}
function palmCounterReady(f:Body,g:Body){
 return active&&!roundBreak&&!bladeBind&&havocSolo()&&bareGrounded(f,g)&&
  perfectCounterUntil>tick&&g.openUntil>tick&&f.stun<=tick&&!f.pending&&Math.abs(f.x-g.x)<=46;
}
function crescentReady(f:Body,g:Body){
 return active&&!roundBreak&&!bladeBind&&havocSolo()&&f.profile.style==='balanced'&&f.profile.form!=='bare hands'&&
  perfectCounterUntil>tick&&g.openUntil>tick&&f.stun<=tick&&!f.pending&&f.y===0&&g.y<2&&Math.abs(f.x-g.x)<=47;
}
function reversalReady(f:Body,g:Body){
 return active&&!roundBreak&&reversalMode()&&perfectCounterUntil>tick&&g.openUntil>tick&&
  f.stun<=tick&&!f.pending&&f.y<2&&g.y<2;
}
function bareGrounded(f:Body,g:Body){
 return signatureMode()&&f.profile.form==='bare hands'&&f.y<2&&g.y<2&&f.vy<=0&&g.vy<=0;
}
function flashGrounded(f:Body,g:Body){
 return signatureMode()&&f.profile.style==='flash'&&!bareGrounded(f,g)&&f.y<2&&g.y<2;
}
function cometStyle(f:Body){return (havocSolo()||mode==='match')&&f.profile.style==='comet'&&f.profile.form!=='bare hands';}
function ironBreakReady(f:Body,g:Body){
 const toward=Math.sign(g.x-f.x)||f.face;
 return active&&!roundBreak&&!bladeBind&&signatureMode()&&f.profile.style==='sentinel'&&f.profile.form!=='bare hands'&&fighterAura(f)>=IRON_BREAK_COST&&
  f.y===0&&f.vy<=0&&f.stun<=tick&&f.busy<=tick&&!f.pending&&combatAxis(f===fighters[0]?0:1)*toward>.45&&!crouching(f===fighters[0]?0:1);
}
function familyChoice(f:Body,g:Body,kind:Move,link:ChainLink|null,side:0|1=0){
 if(mode!=='match'&&(side!==0||!(havocSolo()||mode==='training')))return null;
 return familyMoveFor(f.profile.id,kind,{
  link:link==='family-air-extended'?'family-air':link,ground:f.y<2&&g.y<2&&f.vy<=0&&g.vy<=0,air:f.y>=1&&g.y>=1,
  counter:(mode==='match'?(f.matchCounterUntil??0):perfectCounterUntil)>tick&&g.openUntil>tick&&Math.abs(f.x-g.x)<=47,
  crouch:crouching(side),axis:combatAxis(side)*(Math.sign(g.x-f.x)||f.face),aura:fighterAura(f),
 });
}
function paintComboRoute(){
 if(mode==='match'){
  if(pixel?.seat!=='guest')paintBufferedStrike(fighters[0]);else{lastBuffered?.removeAttribute('data-buffered-strike');lastBuffered=null;}
  const hint=localMatchHint(),charge=active?(pixel?.seat==='guest'?remoteVisual?.[1]?.rush??0:matchRushCharge[0]):0;
  const chargeLabel=charge===3?(hint==='rush-ready'?'RUSH READY':'RUSH CHARGED'):'RUSH '+charge+'/3';rushMeter.hidden=!active;if(rushMeter.textContent!==chargeLabel)rushMeter.textContent=chargeLabel;
  const mine=fighters[pixel?.seat==='guest'?1:0],aviaLaunch=hint==='gale-ready'||hint==='gale-chase';
  const returnOpen=hint==='chase-strike'&&(pixel?.seat==='guest'?remoteVisual?.[1].backstep===true:returnStrikeReady(mine,fighters[1]));
  const extend=localAirExtend(),art=neutralArtLabels(mine,active&&hint==='none',crouching(0),localAxis()),route=(returnOpen?'High Strike · Return Strike':matchHintLabels[hint]||art.hint)+(extend?' / Low Strike · Sky Rift Elbow':'');
  putToggle(launchButton,'data-fusion-finisher',hint==='fusion');putToggle(moonButton,'data-fusion-finisher',hint==='fusion');
  paintAttackLabels(returnOpen?'Return Strike':hint==='ember-ready'?'Ember Draw':hint==='family-water'?'Undertow Lift':hint==='family-spirit'?'Astral Echo':aviaLaunch?'Gale Rush':hint==='chase-strike'?'Chase Strike':hint==='return'?'Flash Return':hint==='palm'?'Twin Palm':hint==='launch'||hint==='chase'?'Air Strike':hint==='air'||hint==='crash'?'Rift Volley':hint==='low'||hint==='rise'?'Rift Elbow':art.upper?'Dragon Upper':'High strike',extend?'Sky Rift Elbow':hint==='family-fire'?'Flame Cleave':hint==='tide-ready'?'Tide Riposte':hint==='rush-low'?'Phantom Low':art.fade?'Fade Palm':'Low strike',hint==='family-air'?'Typhoon Drop':hint==='spirit-ready'?'Spirit Clash':hint==='rush-finish'?'Phantom Kick':hint==='fusion'?'Sky Break':hint==='rise'?'Comet Rise':hint==='crash'||hint==='end-crash'?'Comet Crash':hint==='heel'?'Comet Heel':hint==='spring'?'Spring Kick':hint==='iron'?'Iron Break':hint==='air'||hint==='end-air'?'Skyfall':hint==='elbow'?'Launch':hint==='rift'?'Rift Lift':art.upper?'Cyclone Heel':'High kick',hint==='family-air'?'Crosswind':hint==='fusion'?'Ground Break':hint==='slip'?'Slip Cut':hint==='orbit'?'Orbit Slam':hint==='sweep'?'Phantom Sweep':['air','crash','end-air','end-crash'].includes(hint)?'Crosswind':hint==='rift'||hint==='elbow'?'Rift Sweep':'Low kick');
  putToggle(dashStrikeButton,'data-fusion-link',['return','launch','chase','palm','air','crash','low','rise','chase-strike','family-water','family-spirit','ember-ready','gale-ready','gale-chase'].includes(hint));
  putToggle(launchButton,'data-fusion-link',['fusion','rise','crash','iron','air','low','rift','heel','spring','elbow','end-air','end-crash','rush-finish','family-air','spirit-ready'].includes(hint));
  putToggle(moonButton,'data-fusion-link',['fusion','slip','orbit','sweep','air','low','rift','elbow','crash','end-air','end-crash','family-air'].includes(hint));
  putToggle(dashStrikeButton,'data-stance-art',art.upper);putToggle(launchButton,'data-stance-art',art.upper);putToggle(bridgeButton,'data-stance-art',art.fade);
  putToggle(bridgeButton,'data-fusion-link',extend||['rush-low','tide-ready','family-fire'].includes(hint));launchButton.removeAttribute('data-guard-reversal');moonButton.removeAttribute('data-moon-breaker');moonButton.removeAttribute('data-falling-fang');
  if(lastComboRoute!==route){routeRead.textContent=route;routeRead.hidden=!route;lastComboRoute=route;}return;
 }
 const [f,g]=fighters;paintBufferedStrike(f);const returnOpen=returnStrikeReady(f,g);
 const fusion=fusionFinisherReady(0);
 putToggle(launchButton,'data-fusion-finisher',fusion);putToggle(moonButton,'data-fusion-finisher',fusion);
 const linked=active&&tick<=f.chainUntil&&f.stun<=tick;
 const grounded=f.y<2&&g.y<2&&f.vy<=0&&g.vy<=0;
 const bridge=linked&&grounded&&(f.chainFrom==='dash-link'||f.chainFrom==='fang-link');
 const moon=linked&&grounded&&f.chainFrom==='moon-link';
 const launch=linked&&f.chainFrom==='launch'&&f.y>0&&g.y>0&&airFinishMode();
 const pursuit=linked&&f.chainFrom==='air-chase'&&f.y>0&&g.y>0;
 const phantom=linked&&grounded&&advancedPowers()&&f.chainFrom==='quick'&&localAxis()*f.face>.4;
 const air=linked&&(f.chainFrom==='skyfall'||f.chainFrom==='air-close'||f.chainFrom==='air-rift')&&f.y>1&&g.y>1;
 const extend=airRiftReady(f,g);
 const volley=air&&f.chainFrom==='skyfall'&&depthCombat();
 const elbowOpen=linked&&grounded&&depthCombat()&&(f.chainFrom==='low-strike'||f.chainFrom==='moon-link');
 const elbowFinish=linked&&grounded&&f.chainFrom==='elbow-link';
 const power=arcaneReady(f);
 const slip=linked&&f.chainFrom==='flash-link'&&flashGrounded(f,g),iron=ironBreakReady(f,g);
 const flashReturn=linked&&grounded&&f.chainFrom==='flash-return-link',orbit=linked&&grounded&&f.chainFrom==='orbit-link';
 const cometRise=linked&&grounded&&cometStyle(f)&&(f.chainFrom==='low-strike'||f.chainFrom==='moon-link');
 const cometCrash=air&&cometStyle(f);
 const palm=linked&&grounded&&f.chainFrom==='palm-open';
 const heel=linked&&grounded&&f.chainFrom==='palm-double';
 const spring=linked&&grounded&&f.chainFrom==='palm-low';
 const dive=active&&!roundBreak&&fallingFangReady(f);
 const palmGuard=palmCounterReady(f,g),crescent=crescentReady(f,g),reversal=reversalReady(f,g),vault=vaultStrikeReady(f,g);
 const rift=linked&&grounded&&(f.chainFrom==='vault-impact'||f.chainFrom==='technique-ground');
 const lowRush=linked&&f.chainFrom==='rush-low',finishRush=linked&&f.chainFrom==='rush-finish';
 const rush=playerRushReady(f),chase=crosswindChaseReady(f),chaseHit=linked&&f.chainFrom==='chase-strike';
 const art=neutralArtLabels(f,active&&depthCombat()&&!linked&&!fusion&&!palmGuard&&!crescent&&!reversal&&!iron&&!vault&&!dashStrikeReady(f)&&f.stun<=tick&&f.busy<=tick,crouching(0),localAxis());
 putToggle(dashStrikeButton,'data-stance-art',art.upper);putToggle(launchButton,'data-stance-art',art.upper);putToggle(bridgeButton,'data-stance-art',art.fade);
 if(rushDash.hasAttribute('data-crosswind-chase')!==chase)putToggle(rushDash,'data-crosswind-chase',chase);
 if(rushDash.hasAttribute('data-player-rush')!==rush)putToggle(rushDash,'data-player-rush',rush);
 const rushText=rushCharge===3?(rush?'RUSH READY':'RUSH CHARGED'):'RUSH '+rushCharge+'/3';
 rushMeter.hidden=!playerRushMode();if(rushMeter.textContent!==rushText)rushMeter.textContent=rushText;
 const route=fusion?'Fusion confirmed · High Kick: Sky Break / Low Kick: Ground Break':pursuit?'High Strike · Sky Chase Strike':phantom?'Forward + Low Kick · Phantom Sweep':flashReturn?'High Strike · Flash Return':orbit?'Low Kick · Orbit Slam':elbowOpen?'High Strike · Rift Elbow / High Kick · '+(cometRise?'Comet Rise':'launch')+' / Low Kick · '+(moon?'Moon Breaker':'sweep')+(power?' / Power · Arcane Link':''):elbowFinish?'High Kick · launch / Low Kick · Rift Sweep'+(power?' / Power · Arcane Link':''):volley?'High Strike · Rift Volley / High Kick · '+(cometCrash?'Comet Crash':'Skyfall')+' / Low Kick · Crosswind':cometRise?'High Kick · Comet Rise':cometCrash?'High Kick · Comet Crash / Low Kick · Crosswind':palmGuard?'High Strike · Mirror Palm / Low Strike · Anchor Palm':palm?'High Strike · Twin Palm / Low Strike · mix up':heel?'High Kick · Comet Heel / Low Strike · mix up':spring?'High Kick · Spring Kick':crescent?'High Strike · Crescent Reversal':rift?'High Kick · Rift Lift / Low Kick · Rift Sweep':vault?'High Strike · Vault Strike':slip?'Low Kick · Slip Cut':iron?'High Kick · Iron Break':chaseHit?'High Strike · chase hit':chase?'Forward + Dash · chase':lowRush?'Low Strike · keep the rush going':finishRush?'High Kick · finish the rush':reversal?'High Kick · Rising Reversal':bridge?(f.chainFrom==='fang-link'?'Low Strike · follow up':'Low Strike · step in'):moon?(power?'Low Kick · High Kick · Power':'Low Kick · High Kick'):
  launch?(skyChaseReady(f,g)?'High Strike · air follow-up / Forward + Dash · Sky Chase':'High Strike · air follow-up'):air?'High Kick · slam / Low Kick · send away':dive?'Low Kick · Falling Fang':art.hint;
 const next=f.pending?.buffered?predictionFor(f.pending):null;
 const familyOptions=(!fusion&&active&&f.stun<=tick&&!f.pending&&(f.busy<=tick||linked||perfectCounterUntil>tick))?(['quick','low-strike','heavy','low-kick'] as const).map(kind=>kind==='quick'&&dashStrikeReady(f)?null:familyChoice(f,g,kind,linked?f.chainFrom:null)):[null,null,null,null];
 const familyName=(index:number)=>familyOptions[index]?familyMoves[familyOptions[index]!].name:null;
 const familyHint=familyOptions.some(Boolean)?familyOptions.map((choice,i)=>choice?['High Strike','Low Strike','High Kick','Low Kick'][i]+' · '+familyMoves[choice].name:null).filter(Boolean).join(' / ')+(linked&&(f.chainFrom==='family-air'||f.chainFrom==='family-air-extended')?' / Low Kick · Crosswind':''):(linked&&(f.chainFrom==='family-air'||f.chainFrom==='family-air-extended')?'Low Kick · Crosswind':'');
 const familyRouteLabel=(returnOpen?'High Strike · Return Strike':familyHint||route)+(extend?' / Low Strike · Sky Rift Elbow':'');
 paintAttackLabels(
  returnOpen?'Return Strike':familyName(0)??(mode==='online'?'Quick':pursuit?'Sky Chase Strike':flashReturn?'Flash Return':palmGuard?'Mirror Palm':palm?'Twin Palm':crescent?'Crescent Reversal':vault?'Vault Strike':chaseHit?'Chase Strike':active&&dashStrikeReady(f)?'Dash Strike':launch?'Air Strike':volley?'Rift Volley':elbowOpen?'Rift Elbow':art.upper?'Dragon Upper':bladeMode()?'Blade Strike':'High strike'),
  extend?'Sky Rift Elbow':familyName(1)??(palmGuard?'Anchor Palm':lowRush||next==='rush-low'?'Phantom Low':art.fade?'Fade Palm':'Low strike'),
  familyName(2)??(mode==='online'?'Heavy':fusion?'Sky Break':cometRise?'Comet Rise':cometCrash?'Comet Crash':heel?'Comet Heel':spring?'Spring Kick':rift?'Rift Lift':iron?'Iron Break':reversal?'Rising Reversal':finishRush||next==='rush-finish'?'Phantom Kick':air?'Skyfall':moon||elbowFinish?'Launch':art.upper?'Cyclone Heel':'High kick'),
  familyName(3)??(fusion?'Ground Break':phantom?'Phantom Sweep':orbit?'Orbit Slam':rift||elbowFinish?'Rift Sweep':air||linked&&(f.chainFrom==='family-air'||f.chainFrom==='family-air-extended')?'Crosswind':moon?'Moon Breaker':dive?'Falling Fang':slip?'Slip Cut':'Low kick'),
 );
 // Flags are independent of text: identical labels can have different readiness.
 const routeChanged=familyRouteLabel!==lastComboRoute;lastComboRoute=familyRouteLabel;
 putToggle(bridgeButton,'data-fusion-link',extend||bridge||lowRush||palmGuard||Boolean(familyOptions[1]));
 putToggle(dashStrikeButton,'data-fusion-link',returnOpen||pursuit||flashReturn||launch||chaseHit||vault||crescent||palm||palmGuard||volley||elbowOpen||Boolean(familyOptions[0]));
 putToggle(launchButton,'data-fusion-link',fusion||cometRise||rift||moon||air||reversal||finishRush||iron||heel||spring||elbowFinish||elbowOpen||Boolean(familyOptions[2]));
 putToggle(launchButton,'data-guard-reversal',reversal);
 putToggle(moonButton,'data-moon-breaker',moon);
 putToggle(moonButton,'data-fusion-link',fusion||phantom||orbit||rift||air||slip||elbowFinish||elbowOpen);
 putToggle(moonButton,'data-falling-fang',dive);
 if(routeChanged)putText(routeRead,familyRouteLabel);showHidden(routeRead,!familyRouteLabel);
}
function frameDraw(raster=true){
 const now=performance.now(),power=readArenaPowers();
 renderMatchCombo();
 paintArcaneReady(false);paintDashStrikeReady();paintComboRoute();paintMatchPowers(power);paintSkillDeck(power);updateBattleHint();
 while(effects[0]&&tick-effects[0].start>420)effects.shift();
 while(combatContacts[0]&&tick-combatContacts[0].start>750)combatContacts.shift();
 if(disciplineFx.some(expireArt))disciplineFx=disciplineFx.filter(f=>!expireArt(f));
 if(lastArtProbeVersion!==artProbeVersion||lastArtProbeCount!==disciplineFx.length){
  lastArtProbeVersion=artProbeVersion;lastArtProbeCount=disciplineFx.length;
  putData(canvas,'artContacts',JSON.stringify(disciplineFx.filter(f=>f.art?.resolved&&f.art.pulse!==undefined).map(f=>[f.kind,f.art!.slot,f.art!.pulse,Math.round(f.x),Math.round(f.y-20),f.face,f.impact])));
  putData(canvas,'artSpent',JSON.stringify(disciplineFx.filter(f=>f.art&&!f.art.resolved&&f.art.spent!==undefined).map(f=>[f.kind,f.art!.slot,f.art!.spent])));
  putData(canvas,'artFx',disciplineFx.filter(f=>f.art).map(f=>f.kind+':'+f.art!.slot+':'+(f.art!.resolved?'resolve':'cast')).join(','));
 }
 const arcade=isArcadeCombat(),still=reduced.matches;
 for(const i of [0,1] as const){
  const f=fighters[i],v=renderViews[i],p=f.pending;
  const feint=arcade&&i===1&&masterRival()&&rivalPlan?.intent==='feint'?rivalPlan:null;
  const tell=arcade&&i===1?boss?.tell:null;
  v.x=f.x;v.y=f.y;v.face=f.face;v.profile=f.profile;v.articulated=arcade;v.awakened=mode==='match'?(pixel?.seat==='guest'?(remoteVisual?.[i].cd[4]&&remoteVisual[i].school!=='none'?remoteVisual[i].school as Discipline:null):(active&&matchPowers[i].school!=='none'&&tick<matchPowers[i].awakeUntil?matchPowers[i].school as Discipline:null)):(i===0?awakenedSchool():null);
  v.stage3=mode==='match'&&pixel?.seat==='guest'?remoteVisual?.[i].stage3===true:stageVisible(cinematicFinishers[i],tick);
  v.evolved=mode==='match'&&pixel?.seat==='guest'?remoteVisual?.[i].evolved===true:!!evolutionFor(f);
  v.pose=feint&&!still?'wind':f.pose;v.seat=mode==='match'&&fighters[0].profile.id===fighters[1].profile.id&&isForgeWireId(f.profile.id)?i===0?'P1':'P2':undefined;
  v.windKind=feint?'heavy':tell?(tell.beat.move==='sweep'?'low-kick':tell.beat.move==='cleave'?'heavy':'special'):
   p?.variant==='sky-rift'?'rift-elbow':p&&(isFamilyMove(p.variant)||isHavocStyleMove(p.variant)||isDirectionalArt(p.variant))?p.variant:p?.variant==='rift-throw'?'rift-throw':p&&(isPalmCounter(p.variant)||p.variant==='twin-palm'||p?.variant==='comet-heel'||p.variant==='spring-kick')?p.variant:p?.variant==='crescent'?'blade':p?.variant==='iron-break'?'iron-break':p?.variant==='flash-cut'?'flash-cut':p&&mode==='match'&&['rush-entry','rush-low','rush-finish','chase-strike'].includes(p.variant)?p.variant:p?.variant==='rush-entry'||p?.variant==='chase-strike'?'blade':p?.variant==='rush-finish'?'moon-breaker':p?.variant==='guard-launch'?'guard-launch':p?.variant==='launcher'?'launcher':p?.variant==='air-follow'?'air-follow':p?.variant==='skyfall'?'skyfall':
   p?.variant==='rift-lift'?'launcher':p?.variant==='rift-sweep'?'moon-breaker':p?.variant==='falling-fang'?'falling-fang':p?.variant==='moon-breaker'?'moon-breaker':p?.variant==='crosswind'?'crosswind':p?.variant==='dash-strike'?'blade':bladeMode()&&p?.kind==='quick'?'blade':p?.kind??'';
  v.windProgress=feint?clamp((tick-(feint.since??tick))/Math.max(1,feint.at-(feint.since??tick)),0,1):
   tell?clamp(1-(tell.at-tick)/tell.beat.read,0,1):p?clamp((tick-p.since)/Math.max(1,p.after-p.since),0,1):0;
  v.contactHeld=i===0&&impactHold>0&&!still;v.contact=f.visualContact??null;
  v.cast=(v.pose==='special'||v.pose==='fusion-cast')&&f.visualCast&&tick<=f.visualCast.end?f.visualCast:null;
  v.verticalSpeed=mode==='match'&&pixel?.seat==='guest'?undefined:f.vy;
  const castSchool=mode==='match'?(pixel?.seat==='guest'?remoteVisual?.[i].school:matchPowers[i].school):(i===0?discipline:'none');
  v.castSchool=castSchool&&castSchool!=='none'?castSchool:null;

  v.diveClosing=i===1&&p?.variant==='falling-fang'&&f.y>0&&f.y<=17;
  v.movingAttack=arcade&&f.slideUntil>tick&&f.pose!=='dash';
  v.reverseDash=arcade&&f.pose==='dash'&&f.slide*f.face<0;
  if(mode==='match'&&pixel?.seat==='guest'&&remoteVisual){const a=remoteVisual[i],pos=smoothRemote(i,now);v.x=pos.x;v.y=pos.y;v.windKind=a.wind;v.windProgress=a.progress;v.reverseDash=a.reverse;}

 }
 const awakening=awakenedSchool();
 if(awakening)putData(canvas,'awakening',awakening);else delete canvas.dataset.awakening;
 const tideGuest=mode==='match'&&pixel?.seat==='guest',tideElapsed=tideGuest?arenaRemoteAge(now,remoteAt):0,tideView=tideGuest?(tideElapsed<700?remoteTides:[]):tideWire(tides,tick);
 const finishView=tideGuest?(tideElapsed<1100?remoteFinishers:[]):finisherWire(cinematicFinishers,tick);
 const terrainView=reactiveTerrain()?(tideGuest&&remoteTerrain?terrainFromWire(remoteTerrain,tick-tideElapsed):havocGates):null;
 const puppetState=tideGuest?(tideElapsed<700?remotePuppets:[]):puppetWire(puppetSquads,tick);
 const renderArgs:ReplayArgs=[renderViews,tick,still,effects,ascendantPhase?2:waveMode()?waveStats.stageIndex:havocSolo()?1:0,disciplineFx,arcade,matchEpoch,terrainView,awakening,root.hasAttribute('data-havoc-screen')&&(active||replayForce)?battleAspect:0,havocSolo()?combatContacts:[],renderBudget.tier,puppetViews(puppetState),tideView,tideElapsed,finishView,!havocSolo(),active||replayForce?renderBudget.rasterLimit:1];
 if(raster||replayForce)draw(...renderArgs);
 if((raster||replayForce)&&(active&&!roundBreak||replayForce)&&(mode==='match'||havocSolo())){
  const scope=careerOwner(),key=mode==='match'?pixel?.id+':'+matchEpoch:String(matchEpoch)+':'+duelSeries.round;
  if(!replayCapture||replayCapture.key!==key||replayCapture.scope!==scope){
   const names=fighters.map(f=>f.profile.name).join(' vs ');
   replayCapture=new MatchReplayCapture(scope,key,(mode==='match'?'Online · ':'Havoc round '+duelSeries.round+' · ')+names,tick>1000||timer<149);
  }
  replayCapture.capture({at:tick,hp:[totalHealth(0),totalHealth(1)],aura:[energy1,energy2],timer,args:renderArgs},replayForce);
 }

 putData(canvas,'tides',JSON.stringify(tideView));
 putData(canvas,'finishers',JSON.stringify(finishView));
 putData(canvas,'fighterFinishers',JSON.stringify(finishView.map(w=>[w[0],fighterUltimate(renderViews[w[0]].profile).name,fighterUltimate(renderViews[w[0]].profile).motif,w[5],w[6]])));
 for(const i of [0,1] as const)putData(canvas,'p'+(i+1)+'UltimateRig',renderViews[i].cast?.ultimate?fighterUltimate(renderViews[i].profile).motif:'');
 if(terrainView)putData(canvas,'terrain',JSON.stringify(terrainStatus(terrainView)));else delete canvas.dataset.terrain;
 for(const i of [0,1] as const){putData(canvas,'p'+(i+1)+'Evolution',String(renderViews[i].evolved===true));putData(canvas,'p'+(i+1)+'Stage3',String(renderViews[i].stage3===true));}
 for(const i of [0,1] as const)putData(canvas,'p'+(i+1)+'Backstep',String(tideGuest?remoteVisual?.[i].backstep===true:returnStrikeReady(fighters[i],fighters[i===0?1:0])));
 putData(canvas,'puppets',JSON.stringify(tideGuest?remotePuppets:puppetState));
 if(havocSolo()){putData(canvas,'leftGate',String(havocGates.left.integrity));putData(canvas,'rightGate',String(havocGates.right.integrity));putData(canvas,'floorFractures',String(havocGates.floor.length));}
 else{delete canvas.dataset.leftGate;delete canvas.dataset.rightGate;}
 const values={p1PowerQueued:fighters[0].pending?.bufferedPower??fighters[0].confirmedPower?.action??'',p2PowerQueued:fighters[1].pending?.bufferedPower??fighters[1].confirmedPower?.action??'',p1Style:fighters[0].profile.style,p2Style:fighters[1].profile.style,p1Gear:fighters[0].profile.form,p2Gear:fighters[1].profile.form,p1Appearance:fighters[0].profile.appearance??fighters[0].profile.id,p2Appearance:fighters[1].profile.appearance??fighters[1].profile.id,p1Palette:fighters[0].profile.palette,p2Palette:fighters[1].profile.palette,p1Skin:fighters[0].profile.skinTone??'',p2Skin:fighters[1].profile.skinTone??'',fusionReady:String(mode==='match'?localMatchHint()==='fusion':fusionFinisherReady(0)),impactHeld:String(impactHold>0),p1Face:String(fighters[0].face),p2Face:String(fighters[1].face),p1Physical:JSON.stringify(fighters[0].visualContact?.physical??null),p2Physical:JSON.stringify(fighters[1].visualContact?.physical??null),p1X:String(Math.round(fighters[0].x)),p2X:String(Math.round(fighters[1].x)),p1Y:String(Math.round(fighters[0].y)),p2Y:String(Math.round(fighters[1].y)),p1Pose:fighters[0].pose,p2Pose:fighters[1].pose,p1Fighter:fighters[0].profile.id,p2Fighter:fighters[1].profile.id,p1Wind:renderViews[0].windKind??'',p2Wind:renderViews[1].windKind??'',p1Contact:renderViews[0].contact?.kind??'',p2Contact:renderViews[1].contact?.kind??'',p1RenderX:String(Math.round(renderViews[0].x)),p2RenderX:String(Math.round(renderViews[1].x)),p1Awake:renderViews[0].awakened??'',p2Awake:renderViews[1].awakened??'',elementFx:disciplineFx.map(f=>f.kind).join(','),p1Footwork:renderViews[0].footwork?JSON.stringify(renderViews[0].footwork):'',p2Footwork:renderViews[1].footwork?JSON.stringify(renderViews[1].footwork):'',p1AirExtend:String(mode==='match'&&pixel?.seat==='guest'?remoteVisual?.[0].airExtend===true:airRiftReady(fighters[0],fighters[1])),p2AirExtend:String(mode==='match'&&pixel?.seat==='guest'?remoteVisual?.[1].airExtend===true:airRiftReady(fighters[1],fighters[0])),p1CastSlot:String(renderViews[0].cast?.slot??-1),p2CastSlot:String(renderViews[1].cast?.slot??-1)};
 for(const [key,value] of Object.entries(values))if(canvas.dataset[key]!==value)canvas.dataset[key]=value;
}
function classicPose(who:1|2,kind:string,target:1|2){
 const f=fighters[who-1]!,enemy=fighters[target-1]!;
 f.pose=kind;f.busy=tick+180;enemy.pose='hit';enemy.stun=tick+140;frameDraw();
}
function jump(f:Body){if(f.y===0&&f.busy<=tick&&f.stun<=tick){f.vy=styles[f.profile.style].jump*(awakeningFor(f)?.jump??1);f.pose='jump';}}
function touchJumpReady(f:Body){
 return f.y===0&&f.vy<=0&&f.airUntil<=tick&&f.busy<=tick&&f.stun<=tick;
}
function runTouchJumpBuffer(f:Body){
 if(!stickJumpUntil)return;
 if(stickId===null||tick>=stickJumpUntil||stickIntent!=='jump'){stickJumpUntil=0;return;}
 if(touchJumpReady(f)){stickJumpUntil=0;jump(f);}
}
function steerAirStrike(f:Body){
 return isArcadeCombat()&&(f===fighters[0]||mode==='match'||mode==='local')&&f.y>0&&f.slideUntil<=tick&&
  f.pending?.variant!=='chase-strike'&&f.chainFrom!=='chase-strike'&&
  (f.pending?.kind==='quick'||f.pose==='quick'||f.pose==='air-follow'||f.pose==='blade');
}
function startFang(f:Body,speed:number){
 f.chainFrom=null;f.chainUntil=0;f.queue=null;f.guard=0;f.airUntil=0;f.vy=-178;
 f.slide=f.face*speed;f.slideUntil=tick+155;f.dashCurve=false;
 f.busy=tick+660;f.pending={kind:'low-kick',after:tick,since:tick,airborne:true,variant:'falling-fang'};f.pose='falling-fang';
}
function command(side:0|1,kind:string){
 if(havocPaused||!active||disposed||nextWaveAt||roundBreak||!careerScopeValid())return;
 if(mode!=='match'&&kind==='awaken'&&(!advancedPowers()||discipline==='none'||side!==0))return;
 if(mode!=='match'&&kind==='ultimate'&&(!advancedPowers()||discipline==='none'||side!==0))return;
 if(mode!=='match'&&kind==='throw'&&(!advancedPowers()||side!==0))return;
 if(mode!=='match'&&kind==='technique'&&(!advancedPowers()||discipline==='none'||side!==0))return;
 if(bladeBind){
  if(side===0&&kind==='guard'){
   if(tick>=bladeBind.ready&&tick<bladeBind.expires)releaseBladeBind(true);
   else if(tick<bladeBind.ready)releaseBladeBind(false);
  }else if(side===0&&kind==='dash'){
   if(tick>=bladeBind.ready&&tick<bladeBind.expires)retreatBladeBind();
   else if(tick<bladeBind.ready)cue('Wait for gold to backstep');
  }
  return;
 }
 if(mode==='match'&&!matchInputReady())return;
 if(mode==='match'&&pixel?.seat==='guest'){
  if((PIXEL_ACTIONS as readonly string[]).includes(kind)&&localNetActions.length<2&&!localNetActions.some(x=>x.action===kind)){
   localNetActions.push({action:kind as PixelAction,axis:localAxis(),crouch:crouching(0)});
   // A discrete combo command must not wait behind the next graphics frame.
   sendPixel(performance.now(),true);
  }
  return;
 }
 if(mode==='online'){if(side===0)classicAction(1,kind);return}
 if(bufferPowerIntent(side,kind))return;
 if((kind==='heavy'||kind==='low-kick')&&(mode==='match'||side===0)&&castFusionFinisher(side,kind==='heavy'?'sky':'ground'))return;
 const catalyst=fusionAction(kind);if(catalyst){castFusion(side,catalyst);return;}
 const direct=skillActionSlot(kind),cycle=kind==='skill-next'||kind==='skill-prev';
 if(direct!==null||cycle){
  if(mode==='match'){
   const state=matchPowers[side];if(state.school==='none')return;
   if(cycle){state.slot=nextLearnedSkill(state.skills,state.slot,kind==='skill-next'?1:-1);return;}
   castMatchPower(side,'technique',direct!);return;
  }
  if(side!==0||!advancedPowers()||discipline==='none')return;
  if(cycle){equippedSkill=nextLearnedSkill(affinity.skills,equippedSkill,kind==='skill-next'?1:-1);persistCareerEquip();const tech=selectedTechnique(discipline);$<HTMLSelectElement>('#activeSkillSlot').value=String(equippedSkill);$('#techniqueName').textContent=tech.name;techniqueButton.title=tech.tip;renderPowerReadiness();cue('Equipped '+tech.name);return;}
  if(fighters[0].stun<=tick)castHavocTechnique(discipline,direct!);return;
 }
 const f=fighters[side],tuning=styles[f.profile.style],opponent=fighters[side===0?1:0],depthSide=side===0||mode==='match';
 // A two-thumb direction is captured when the player presses the attack,
 // so releasing the stick during its confirm/buffer window isn't a lost input.
 if(depthSide&&kind==='low-kick'&&depthCombat()&&f.stun<=tick&&f.chainFrom==='quick'&&tick<=f.chainUntil&&combatAxis(side)*f.face>.4)f.phantomUntil=f.chainUntil;
 if(f.stun>tick){
  if(depthSide&&kind==='dash'&&impactEscapeWindow(f,opponent)&&combatAxis(side)*Math.sign(opponent.x-f.x||f.face)<-.4){startImpactEscape(f,opponent);return;}
  if(side===0&&kind==='guard'&&masterRival())attemptAuraBreak();
  return;
 }
 if(depthSide&&kind==='quick'&&returnStrikeReady(f,opponent)){startReturnStrike(f,opponent);return;}
 if(f.backstep?.ready&&kind!=='quick')f.backstep.ready=0;
 if(depthSide&&kind==='dash'&&skyChaseReady(f,opponent)&&combatAxis(side)*Math.sign(opponent.x-f.x||f.face)>.4){startSkyChase(f,opponent);return;}
 if(side===0&&kind==='dash'&&slipAvailable(f)){startGuardSlip(f,fighters[1]);return;}
 if(mode==='match'&&['special','technique','ultimate','awaken'].includes(kind)&&(matchPowers[side].school!=='none'||kind!=='special')){castMatchPower(side,kind as MatchCast);return;}
 if(kind==='throw'){
  if(f.busy>tick||f.pending||f.y>=2||f.vy>0)return;
  const rival=opponent;
  f.face=Math.sign(rival.x-f.x)||f.face;
  f.guard=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;dashStrikeUntil=0;
  // Committed reach: step only a little; damage happens at contact.
  const wind=172,step=clamp(Math.abs(rival.x-f.x)-18,0,10);
  f.slide=f.face*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
  f.pending={kind:'heavy',after:tick+wind,since:tick,airborne:false,variant:'rift-throw'};
  f.busy=tick+wind+440;f.pose='wind';cue('Rift Throw · reach');return;
 }
 if(kind==='awaken'&&discipline!=='none'){castAwakening(discipline);return;}
 if(kind==='ultimate'&&discipline!=='none'){castHavocUltimate(discipline);return;}
 if(kind==='technique'&&discipline!=='none'){castHavocTechnique(discipline);return;}
 if(side===0&&kind==='special'&&arcaneWindow(f)&&discipline!=='none'){
  if(!arcaneReady(f)){cue(tick<nextSpell?'Power recovering':'Build '+powerCost+' Aura for Arcane Link');return;}
  f.chainFrom=null;f.chainUntil=0;f.queue=null;
  castDiscipline(discipline,true);return;
 }
 if(side===0&&kind==='quick'&&vaultStrikeReady(f,fighters[1])){
  vaultUntil=0;f.face=Math.sign(fighters[1].x-f.x)||f.face;
  // The dive is a committed motion, not a teleport or a hit at startup.
  f.vy=-156;f.slide=f.face*162;f.slideUntil=tick+160;f.dashCurve=false;
  f.guard=0;f.pending={kind:'quick',after:tick,since:tick,airborne:true,variant:'vault-cut'};
  f.chainFrom=null;f.chainUntil=0;f.queue=null;
  f.busy=tick+525;f.pose='vault-dive';
  roundRead('Vault Strike · diving','counter');cue('Vault Strike · diving');fightAudio.play('dash');
  return;
 }
 const toward=Math.sign(opponent.x-f.x)||f.face;
 if(depthSide&&kind==='dash'&&crosswindChaseReady(f)&&combatAxis(side)*toward>.4){
  f.face=toward;f.guard=0;f.queue=null;f.dash=tick+670;dashStrikeUntil=0;
  f.busy=tick+145;f.pose='dash';f.slide=toward*52/.12;f.slideUntil=tick+120;f.dashCurve=true;
  f.chainFrom='chase-strike';f.chainAt=tick+32;f.chainUntil=tick+(mode==='match'?MATCH_CHASE_STRIKE_MS:150);
  fightAudio.play('dash');cue('Crosswind Chase');return;
 }
 if(depthSide&&kind==='dash'&&playerRushReady(f)&&combatAxis(side)*toward>.4){
  f.face=toward;if(mode==='match')matchRushCharge[side]=0;else rushCharge=0;f.dash=tick+670;dashStrikeUntil=0;f.guard=0;f.chainFrom=null;f.chainUntil=0;f.queue=null;
  f.slide=f.face*styles[f.profile.style].dash/.12;f.slideUntil=tick+120;f.dashCurve=true;
  f.busy=tick+515;f.pending={kind:'quick',after:tick+120,since:tick,airborne:false,variant:'rush-entry'};f.pose='dash';
  fightAudio.play('dash');cue('Phantom Rush · opening slash');return;
 }
 const tideCounter=kind==='low-strike'&&familyChoice(f,opponent,kind,tick<=f.chainUntil?f.chainFrom:null,side)==='tide-riposte';
 if(tideCounter){if(mode==='match'){f.matchCounterUntil=0;opponent.openUntil=0;}else perfectCounterUntil=0;f.busy=tick;f.guard=0;f.queue=null;}
 const palmCounter=side===0&&(kind==='quick'||kind==='low-strike')&&palmCounterReady(f,fighters[1])?(kind==='quick'?'mirror-palm':'anchor-palm'):null;
 if(palmCounter){
  // Spend the single guard opening on input, not on the eventual hit.
  perfectCounterUntil=0;f.busy=tick;f.guard=0;f.queue=null;
 }
 const crescent=side===0&&kind==='quick'&&crescentReady(f,fighters[1]);
 const palmLink=side===0&&tick<=f.chainUntil&&f.chainFrom==='palm-open'&&bareGrounded(f,fighters[1]);
 const dashStrike=!crescent&&!palmCounter&&!palmLink&&side===0&&kind==='quick'&&dashStrikeReady(f);
 const reversal=side===0&&kind==='heavy'&&reversalReady(f,fighters[1]);
 const iron=depthSide&&kind==='heavy'&&!reversal&&ironBreakReady(f,opponent);
 if(crescent){perfectCounterUntil=0;f.busy=tick;f.guard=0;}
 if(reversal){perfectCounterUntil=0;f.busy=tick;f.guard=0;}
 if(dashStrike){dashStrikeUntil=0;f.busy=tick;paintDashStrikeReady();}
 if(f.busy>tick){
  if(!isMove(kind))return;
  if(depthSide&&f.pending){
   if(acceptsEarlyStrike(f,f.pending,kind)){f.pending.buffered=kind;f.pending.bufferedSweep=kind==='low-kick'&&predictionFor(f.pending,f)==='quick'&&depthCombat()&&combatAxis(side)*f.face>.4;paintBufferedStrike(f);}
   return;
  }
  if(isArcadeCombat()&&tick<=f.chainUntil&&canChain(f.chainFrom,kind,side===0)){
   if(tick<f.chainAt){f.queue=kind;return;}
   // Confirmed hits open a branch during recovery, never on block or whiff.
   f.busy=tick;
  }else{if(!f.pending&&f.busy-tick<=155)f.queue=kind;return;}
 }
 const link=isArcadeCombat()&&tick<=f.chainUntil?f.chainFrom:null;
 const aerialExtension=depthSide&&kind==='low-strike'&&airRiftReady(f,opponent);
 if(isArcadeCombat())f.face=Math.sign(opponent.x-f.x)||f.face;
 if(side===0&&kind==='low-kick'&&fallingFangReady(f)){
  const axis=localAxis();if(Math.abs(axis)>.4)f.face=Math.sign(axis);
  startFang(f,Math.abs(axis)>.4?150:43);
  cue('Falling Fang · diving');return;
 }
 f.chainFrom=null;f.chainUntil=0;
 f.queue=null;if(mode==='match'&&!tideCounter)f.matchCounterUntil=0;
 if(kind==='guard'){f.guard=tick+GUARD_HOLD_MS;f.guardLow=crouching(side);f.busy=tick+325;f.pose=f.guardLow?'guard-low':'guard';cue(f.guardLow?'Low guard':'High guard');return;}
 if(kind==='dash'){
  if(depthSide&&depthCombat()&&f.y>=1){
   if(f.airDashed){cue('Air Dash resets when you land');return;}
   const axis=combatAxis(side),dir=Math.abs(axis)>.28?Math.sign(axis):f.face;
   const flying=f.airUntil>tick;f.airUntil=0;if(flying)f.vy=42;
   f.airDashed=true;f.guard=0;f.pose='dash';f.busy=tick+136;
   f.slide=dir*(tuning.dash+9+(flying?16:0)+(awakeningFor(f)?.dash??0))/.12;f.slideUntil=tick+120;f.dashCurve=true;
   fightAudio.play('dash');cue('Air Dash');return;
  }
  if(f.dash>tick||f.y>0)return;
  const distance=tuning.dash+(awakeningFor(f)?.dash??0)+(havocSolo()&&side===0?6:0)+(mode==='training'&&side===0&&perk==='burst'?18:0);
  f.dash=tick+(waveMode()&&side===0?dashDelay:havocSolo()&&side===0?520:670);f.busy=tick+125;f.pose='dash';
  if(isArcadeCombat()){
   const axis=combatAxis(side);
   const dir=Math.abs(axis)>.28?Math.sign(axis):f.face;
   f.slide=(dir===f.face?distance:distance*.72)*dir/.12;f.slideUntil=tick+120;f.dashCurve=true;fightAudio.play('dash');
   if(depthSide&&depthCombat()&&dir===-f.face)f.backstep=startBackstep(f.x,f.face,tick);else delete f.backstep;
   if(side===0){
    dashStrikeUntil=arcaneMode()&&axis*f.face>.28&&dir===f.face?tick+120:0;
    paintDashStrikeReady();
   }
  }else f.x=clamp(f.x+distance*f.face,16,ARENA_W-16);
  return;
 }
 if(kind==='jump'){jump(f);return;}
 if(kind==='flight'){
  if(f.nextFlight>tick)return;
  f.airUntil=tick+(mode==='training'&&side===0&&perk==='flight'?2050:1100);
  f.nextFlight=tick+3500;f.vy=0;f.y=Math.max(f.y,29);f.pose='flight';
  if(side===0)cue('Air step');return;
 }
 if(!isMove(kind))return;
 if(side===0&&havocSolo()&&kind==='heavy'&&!link){
  const direction=gateAim(f);
  if(direction){
   f.face=direction;f.guard=0;f.busy=tick+425;f.pose='wind';
   f.pending={kind,after:tick+150,since:tick,airborne:false,variant:'normal',gateAim:direction};
   cue('Gate kick · winding up');return;
  }
 }
 if(kind==='special'&&side===0&&canDiscipline()&&discipline!=='none'){castDiscipline(discipline);return;}
 const energy=side===0?energy1:energy2;
 if(kind==='special'&&energy<60){if(side===0)cue('Land more hits to charge Aura');return;}
 if(kind==='special'){if(side===0)energy1=0;else energy2=0;paint();}
 const move=moves[kind];
 const rival=fighters[side===0?1:0];
 const ground=f.y<2&&rival.y<2&&f.vy<=0&&rival.vy<=0;
 const moonMode=side===0&&skyfallMode();
 const rift=depthSide&&ground&&(link==='vault-impact'||link==='technique-ground')&&(kind==='heavy'||kind==='low-kick');
 const bare=depthSide&&bareGrounded(f,rival);
 const palmMove=bare&&(link==='palm-open'&&kind==='quick'?'twin-palm':link==='palm-double'&&kind==='heavy'?'comet-heel':link==='palm-low'&&kind==='heavy'?'spring-kick':null);
 const pursuitStrike=depthSide&&depthCombat()&&link==='air-chase'&&kind==='quick'&&f.y>0&&rival.y>0;
 const phantomSweep=depthSide&&depthCombat()&&ground&&link==='quick'&&kind==='low-kick'&&(combatAxis(side)*f.face>.4||(f.phantomUntil??0)>tick);
 f.phantomUntil=0;
 const elbow=depthSide&&depthCombat()&&ground&&(link==='low-strike'||link==='moon-link')&&kind==='quick';
 const volley=depthSide&&depthCombat()&&link==='skyfall'&&kind==='quick'&&f.y>1&&rival.y>1;
 const styleMove=aerialExtension?'sky-rift':elbow?'rift-elbow':volley?'air-volley':pursuitStrike?'sky-chase-strike':phantomSweep?'phantom-sweep':depthSide&&(havocSolo()||mode==='match')&&(ground&&link==='flash-return-link'&&kind==='quick'?'flash-return':
  ground&&link==='orbit-link'&&kind==='low-kick'?'orbit-slam':
  cometStyle(f)&&ground&&(link==='low-strike'||link==='moon-link')&&kind==='heavy'?'comet-rise':
  cometStyle(f)&&(link==='skyfall'||link==='air-close'||link==='air-rift')&&f.y>1&&rival.y>1&&kind==='heavy'?'comet-crash':null);
 const stanceArt=depthSide&&depthCombat()&&!link&&f.y<2&&f.vy<=0&&f.airUntil<=tick&&!dashStrike&&!iron&&!crescent&&!reversal&&!palmCounter?directionalArt(kind,crouching(side),combatAxis(side)*(Math.sign(rival.x-f.x)||f.face)):null;
 const family=tideCounter?'tide-riposte':!dashStrike&&!crescent&&!reversal&&!palmCounter?familyChoice(f,rival,kind,link,side):null;
 const familyDef=family?familyMoves[family]:null;
 const variant=family||palmCounter||palmMove||styleMove||stanceArt|| (crescent?'crescent':rift?(kind==='heavy'?'rift-lift':'rift-sweep'):iron?'iron-break':depthSide&&kind==='low-kick'&&link==='flash-link'&&flashGrounded(f,rival)?'flash-cut':depthSide&&link==='chase-strike'&&kind==='quick'?'chase-strike':depthSide&&link==='rush-low'&&kind==='low-strike'?'rush-low':depthSide&&link==='rush-finish'&&kind==='heavy'?'rush-finish':reversal?'guard-launch':dashStrike?'dash-strike':ground&&link==='elbow-link'&&kind==='low-kick'?'rift-sweep':moonMode&&ground&&link==='moon-link'&&kind==='low-kick'?'moon-breaker':
  moonMode&&ground&&(link==='flash-link'||link==='quick'||link==='dash-link'||link==='fang-link')&&kind==='low-strike'?'moon-link':
  (link==='low-strike'||link==='moon-link'||link==='elbow-link')&&kind==='heavy'&&f.y<3&&rival.y<3?'launcher':
  link==='launch'&&kind==='quick'&&f.y>0&&rival.y>0?'air-follow':
  (link==='skyfall'||link==='air-close'||link==='air-rift'||link==='family-air'||link==='family-air-extended')&&f.y>1&&rival.y>1?(kind==='heavy'?'skyfall':kind==='low-kick'?'crosswind':'normal'):'normal');
 let wind=(familyDef?familyDef.wind:isDirectionalArt(variant)?directionalArts[variant].wind:isHavocStyleMove(variant)?havocStyleMoves[variant].wind:palmCounter?palmCounters[palmCounter].wind:variant==='twin-palm'?76:variant==='comet-heel'?156:variant==='spring-kick'?112:variant==='crescent'?108:variant==='rift-lift'?126:variant==='rift-sweep'?112:variant==='iron-break'?252:variant==='flash-cut'?78:variant==='chase-strike'?88:variant==='rush-low'?75:variant==='rush-finish'?125:variant==='guard-launch'?100:variant==='moon-breaker'?115:variant==='launcher'?130:variant==='air-follow'?68:variant==='skyfall'?94:variant==='crosswind'?74:variant==='dash-strike'?106:move.wind)*tuning.wind*(awakeningFor(f)?.wind??1);
 const tempo=fastMelee()&&f.y===0&&f.airUntil<=tick
  ?strikeTempo(kind,variant,!!link&&canChain(link,kind,side===0),wind):null;
 if(tempo)wind=tempo.wind;
 // Resolve the chase strike after its existing 52px movement, not before it reaches the opponent.
 if(variant==='chase-strike')wind=Math.max(wind,f.slideUntil-tick);
 const airborne=Boolean(familyDef?.air)||isArcadeCombat()&&kind==='heavy'&&f.y>4&&f.airUntil<=tick;
 const advancing=isArcadeCombat()&&depthSide&&combatAxis(side)*f.face>.4&&!crouching(side);
 const groundStep=(variant==='normal'||variant==='moon-link')&&kind==='low-strike'&&f.y===0&&f.vy<=0&&f.airUntil<=tick;
 if(advancing&&!palmCounter&&!palmMove&&!crescent&&!reversal&&!iron&&variant!=='rush-finish'&&variant!=='chase-strike'&&variant!=='dash-strike'&&variant!=='skyfall'&&(kind==='heavy'||groundStep||kind==='quick'&&f.y<=0)){
  f.slide=f.face*(kind==='heavy'?26:groundStep?12:10)/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 // A confirmed dash can flow into a grounded strike, but never teleports across the stage.
 if(variant==='moon-link'&&link==='dash-link'&&!advancing){
  const bridge=clamp((rival.x-f.x)*f.face-22,0,9);
  if(bridge){f.slide=f.face*bridge/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;}
 }
 if(isDirectionalArt(variant)){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=directionalArts[variant].step;f.slide=f.face*(step>0?clamp(Math.abs(rival.x-f.x)-18,0,step):step)/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 // Short-reach fighters were losing clean airborne confirms at the edge of
 // their launch push. Close only the small gap in range during the windup;
 // height, contact, guards and genuinely distant targets remain authoritative.
 if(variant==='air-follow'&&depthSide&&!advancing){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-(48*tuning.reach-5),0,12);
  if(step){f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;}
 }
 // The late-stage CPU lost a confirmed aerial finisher after the preceding
 // hit's push. Bridge the gap through real windup motion, not extra hit range.
 if(side===1&&laterHavocRival()&&(variant==='crosswind'||variant==='skyfall')){
  const step=rivalAirBridge(Math.abs(rival.x-f.x),tuning.reach);
  f.face=Math.sign(rival.x-f.x)||f.face;
  if(step){f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;}
 }
 if(variant==='rift-elbow'||variant==='air-volley'||variant==='sky-rift'){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-19,0,variant==='rift-elbow'?17:variant==='sky-rift'?16:12);
  f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(variant==='phantom-sweep'){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-21,0,22);f.slide=f.face*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(styleMove&&(variant==='flash-return'||variant==='orbit-slam'||variant==='comet-rise')){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-20,0,variant==='flash-return'?36:variant==='orbit-slam'?16:20);
  f.slide=f.face*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(rift){
  f.face=rival.x>=f.x?1:-1;
  const step=clamp(Math.abs(rival.x-f.x)-22,0,33);
  f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(iron){
  spendFighterAura(f,IRON_BREAK_COST);paint();f.face=rival.x>=f.x?1:-1;
  const step=clamp(Math.abs(rival.x-f.x)-24,0,18);
  f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(palmCounter||palmMove){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-20,0,variant==='twin-palm'?12:18);
  f.slide=f.face*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(crescent){
  f.face=Math.sign(rival.x-f.x)||f.face;
  const step=clamp(Math.abs(rival.x-f.x)-23,0,18);
  f.slide=f.face*step/(wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(reversal){
  f.face=rival.x>=f.x?1:-1;
  const step=clamp(Math.abs(rival.x-f.x)-21,0,15);
  f.slide=f.face*step/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(familyDef){
  // Cost is spent once at commitment, not at impact. Misses carry the same
  // recovery as a blocked strike; none of these invoke school skill spells.
  if(familyDef.cost){spendFighterAura(f,familyDef.cost);paint();}
  f.face=Math.sign(rival.x-f.x)||f.face;
  const distance=clamp(Math.abs(rival.x-f.x)-19,0,familyDef.step);
  f.slide=f.face*distance/Math.max(.05,wind/1000);f.slideUntil=tick+wind;f.dashCurve=false;
 }
 if(airborne&&variant!=='skyfall'&&variant!=='comet-crash'&&!familyDef)f.vy=Math.min(f.vy,-105);
 f.busy=tick+wind+(familyDef?familyDef.recover:isDirectionalArt(variant)?directionalArts[variant].recover:isHavocStyleMove(variant)?havocStyleMoves[variant].recover:palmCounter?palmCounters[palmCounter].recover:variant==='twin-palm'?180:variant==='comet-heel'?420:variant==='spring-kick'?350:variant==='flash-cut'?166:variant==='iron-break'?480:variant==='moon-breaker'?415:variant==='crosswind'?238:variant==='dash-strike'?360:move.recover)*tuning.recover*(tempo?.recovery??1);const opener=side===0&&havocSolo()&&!link&&variant==='normal'&&f.y<2&&kind!=='special'?
  (kind==='low-strike'||kind==='low-kick'?'low':'high'):undefined;
 f.pending={kind,after:tick+wind,since:tick,airborne,variant,opener,...(variant==='sky-rift'&&link==='family-air'?{familyRift:true}:{})};f.pose='wind';
 if(side===0||mode==='match')cue(familyDef?familyDef.name+' startup':isDirectionalArt(variant)?directionalArts[variant].name+' startup':isHavocStyleMove(variant)?havocStyleMoves[variant].name+' startup':palmCounter?palmCounters[palmCounter].name+' · stepping in':variant==='twin-palm'?'Twin Palm · closing in':variant==='comet-heel'?'Comet Heel · winding up':variant==='spring-kick'?'Spring Kick · winding up':variant==='crescent'?'Crescent Reversal · winding up':variant==='rift-lift'?'Rift Lift · closing in':variant==='rift-sweep'?'Rift Sweep · closing in':variant==='iron-break'?'Iron Break startup':variant==='flash-cut'?'Slip Cut startup':variant==='chase-strike'?'Chase Strike startup':variant==='rush-low'?'Phantom Rush · low strike':variant==='rush-finish'?'Phantom Rush · finishing kick':variant==='guard-launch'?'Rising Reversal startup':variant==='moon-breaker'?'Moon Breaker startup':variant==='launcher'?'Rising kick startup':variant==='air-follow'?'Air strike startup':variant==='skyfall'?'Skyfall startup':variant==='crosswind'?'Crosswind startup':variant==='dash-strike'?'Dash Strike startup':kind==='special'?'Aura charging':bladeMode()&&kind==='quick'?'Blade Strike startup':move.name+' startup');
}
function attemptAuraBreak(){
 const [p,r]=fighters;
 const state=auraBreakDecision(tick,rivalLaunchUntil,auraBreakUsed,energy1,p.y);
 if(state==='unavailable')return;
 if(state!=='ready'){cue(state==='spent'?'Aura Break already used':'Aura Break needs 24 Aura');return;}
 const reverse=havocSolo()&&reverseLaunch(tick+RIVAL_LAUNCH_BREAK_MS-rivalLaunchUntil,Math.abs(p.x-r.x),Math.min(p.y,r.y),Math.abs(p.y-r.y));
 auraBreakUsed=true;energy1-=AURA_BREAK_COST;rivalLaunchUntil=0;
 p.stun=0;p.busy=tick+108;p.guard=0;p.queue=null;p.vy=-108;p.pose='guard';
 r.pending=null;r.queue=null;r.chainFrom=null;r.chainUntil=0;r.slideUntil=0;
 r.busy=tick+250;r.stun=tick+220;r.vy=Math.min(0,r.vy);r.pose='hit';
 r.x=clamp(r.x+Math.sign(r.x-p.x||1)*9,16,ARENA_W-16);
 nextAI=Math.max(nextAI,tick+500);rivalReadUntil=tick+400;
 if(reverse){
  p.face=Math.sign(r.x-p.x)||p.face;p.vy=125;r.vy=118;p.airUntil=r.airUntil=0;
  p.chainFrom='launch';p.chainAt=tick+40;p.chainUntil=tick+255;r.stun=tick+320;
  keepInsideHavoc(r);
  effect(p.x,FLOOR-p.y-18,1.35,'perfect',p.face,'break',undefined,undefined,'reversal');
  roundRead('Sky Reversal · 24 Aura spent','counter');cue('Sky Reversal · High Strike → High Kick');paint();return;
 }
 effect(p.x,FLOOR-p.y-18,1.4,'aura',-r.face,'break');
 roundRead('Aura Break · combo escaped','counter');cue('Aura Break · 24 Aura spent');paint();
}
function masterFollow(){
 if(!masterRival())return;
 const [p,r]=fighters;
 if(r.stun>tick||!r.chainUntil||tick>r.chainUntil||tick<r.chainAt)return;
 const distance=Math.abs(r.x-p.x);
 const next=(laterHavocRival()?havocRivalFollow(havocRivalPhase(havocReserve[1]),r.chainFrom,distance,r.y,p.y,styles[r.profile.style].reach):null)??masterComboLink(r.chainFrom,distance,r.y,p.y);
 if(!next)return;
 command(1,next);
}
function resolve(side:0|1){
 const f=fighters[side],g=fighters[side===0?1:0],pending=f.pending;
 if(!pending||tick<pending.after||(pending.variant==='falling-fang'||pending.variant==='vault-cut')&&f.y>0)return;
 f.pending=null;
 if(f.stun>tick)return;
 const {kind,variant}=pending;
 if(pending.gateAim){
  f.pose='heavy';
  const dir=pending.gateAim;
  const hit=havocSolo()&&f.y===0&&Math.abs(gateLine(dir,ARENA_W)-f.x)<=37?strikeHavocGate(dir,1):null;
  cue(hit==='broken'?'Gate shattered · flank open':hit==='cracked'?'Gate cracked · one more kick':'Gate kick missed');
  return;
 }
 if(pending.stepSweep&&rivalReadUntil>tick){rivalReadUntil=0;roundRead();}
 const rushMove=variant==='rush-entry'||variant==='rush-low'||variant==='rush-finish';
 const palmStrike=isPalmCounter(variant)?palmCounters[variant]:null;
 const familyDef=isFamilyMove(variant)?familyMoves[variant]:null;
 const move=familyDef??palmStrike??(isDirectionalArt(variant)?directionalArts[variant]:isHavocStyleMove(variant)?havocStyleMoves[variant]:variant==='rift-throw'?{name:'Rift Throw',height:'any',damage:16,reach:24} as const:variant==='twin-palm'?{name:'Twin Palm',height:'high',damage:8,reach:31} as const:variant==='comet-heel'?{name:'Comet Heel',height:'high',damage:15,reach:40} as const:variant==='spring-kick'?{name:'Spring Kick',height:'high',damage:11,reach:35} as const:variant==='crescent'?{name:'Crescent Reversal',height:'high',damage:13,reach:33} as const:variant==='rift-lift'?{name:'Rift Lift',height:'high',damage:12,reach:35} as const:variant==='rift-sweep'?{name:'Rift Sweep',height:'low',damage:14,reach:36} as const:variant==='vault-cut'?{name:'Vault Strike',height:'any',damage:16,reach:32} as const:variant==='flash-cut'?{name:'Slip Cut',height:'low',damage:8,reach:41} as const:variant==='iron-break'?{name:'Iron Break',height:'high',damage:17,reach:39} as const:variant==='chase-strike'?{name:'Chase Strike',height:'high',damage:11,reach:40} as const:variant==='rush-entry'?{name:'Phantom Slash',height:'high',damage:12,reach:34} as const:
  variant==='rush-low'?{name:'Phantom Low',height:'low',damage:9,reach:40} as const:
  variant==='rush-finish'?{name:'Phantom Kick',height:'high',damage:17,reach:43} as const:variant==='falling-fang'?{name:'Falling Fang',height:'high',damage:14,reach:31} as const:variant==='moon-breaker'?{name:'Moon Breaker',height:'low',damage:15,reach:44} as const:variant==='crosswind'?{name:'Crosswind',height:'high',damage:9,reach:48} as const:variant==='dash-strike'?{name:'Dash Strike',height:'high',damage:10,reach:31} as const:moves[kind]);f.pose=variant==='sky-rift'?'rift-elbow':mode==='match'&&['rush-entry','rush-low','rush-finish','chase-strike'].includes(variant)?variant:variant==='crescent'?'blade':variant==='rift-lift'?'launcher':variant==='rift-sweep'?'moon-breaker':variant==='rush-entry'||variant==='chase-strike'?'blade':variant==='rush-low'?'low-strike':variant==='rush-finish'?'moon-breaker':variant==='dash-strike'?'blade':variant==='moon-breaker'?'moon-breaker':variant==='moon-link'?'low-strike':variant==='normal'?(bladeMode()&&kind==='quick'?'blade':kind):variant;
 const whiff=(label:string)=>{
  if(mode==='match')matchComboContact(side,false);
  if(side===0&&mode==='solo'&&difficulty===3&&variant==='normal'&&kind!=='special'&&f.y===0&&g.y===0&&
    !rivalPlan&&tick>=rivalSweepReady&&g.stun<=tick&&g.busy<=tick&&g.guard<=tick&&g.openUntil<=tick){
   const step=rivalSweepStep(Math.abs(g.x-f.x),moves['low-kick'].reach*styles[g.profile.style].reach);
   if(step){
    rivalSweepReady=tick+RIVAL_SWEEP_COOLDOWN_MS;
    g.face=f.x>=g.x?1:-1;g.pose='dash';g.busy=tick+RIVAL_SWEEP_STEP_MS;
    g.slide=g.face*step/(RIVAL_SWEEP_STEP_MS/1000);g.slideUntil=g.busy;g.dashCurve=true;
    rivalPlan={move:'low-kick',at:tick+RIVAL_SWEEP_TELL_MS,stepSweep:true};
    roundRead('Rival steps in · sweep coming','low');fightAudio.play('warning');
   }
  }
  if(side===1&&(mode==='solo'||variant==='falling-fang')){
   if(pending.stepSweep)f.busy=Math.max(f.busy,tick+665);
   f.openUntil=pending.stepSweep?f.busy:Math.min(f.busy,tick+395);rivalReadUntil=f.openUntil;
   const jumpedSweep=pending.stepSweep&&label==='Low attack missed airborne target'&&g.y>=9&&g.airUntil<=tick;
   if(jumpedSweep)vaultUntil=Math.min(f.openUntil,tick+440);
   roundRead(jumpedSweep?'Rival open · High Strike for Vault Strike':variant==='falling-fang'?'Master Dive missed · counter now':'Rival open · counter now','punish');
   nextAI=Math.max(nextAI,f.openUntil+140);
  }
  if(side===0&&masterRival()&&f.y<12&&Math.abs(g.x-f.x)<=44){
   playerWhiffUntil=tick+330;nextAI=Math.min(nextAI,tick+65);
  }
  if(side===1&&variant==='falling-fang')cue('Master Dive missed · open landing');
  else if(side===0||label!=='Out of range')cue(label);
 };
 if(variant==='vault-cut'){
  f.slideUntil=0;f.busy=tick+320;roundRead();
  if(g.y>7||g.openUntil<=tick){whiff('Vault Strike missed');return;}
 }
 if(variant==='falling-fang'){
  f.busy=tick+400;f.slideUntil=0;
  if(side===1)roundRead();
  effect(f.x,FLOOR_FOR_FX,.78,'wave',f.face);
  if(g.y>8){whiff('Falling Fang missed · rival airborne');return;}
 }
 const dx=g.x-f.x;
 // Normal grounded arcade strikes include the rival's near edge, not just their center.
 // Do not widen a dash, finisher, AI attack, power, or networked match.
 const contactEdge=variant==='chase-strike'?5:(side===0||mode==='match')&&isArcadeCombat()&&(variant==='normal'||variant==='moon-link')&&f.y<2?(kind==='quick'?4:kind==='low-strike'?6:0):0;
 const reach=variant==='rift-throw'?24:(variant==='sky-chase-strike'||variant==='air-follow'||variant==='air-volley'||variant==='skyfall'||variant==='crosswind'||variant==='comet-crash'?48:move.reach)*styles[f.profile.style].reach+contactEdge;
 // The escape window is short; only a nearby, aimed grounded strike can open a counter.
 if(side===1&&havocSolo()&&tick<slipUntil&&g.y<2&&f.y<8&&dx*f.face>=0&&Math.abs(dx)<=reach+12){
  finishGuardSlip(g,f);return;
 }
 if(familyDef&&(familyDef.air?f.y<1||g.y<1:f.y>=2||g.y>=2)){whiff(familyDef.air?'Both fighters must be airborne':'Ground attack missed airborne target');return;}
 if(variant==='rift-throw'&&(g.y>=2||g.vy>0||g.pose==='knockdown')){whiff('Rift Throw missed · rival not standing');return;}
 if(Math.abs(dx)>reach&&dx*f.face>=0&&depthCombat()&&(mode==='match'||side===1)&&kind!=='special'&&variant!=='rift-throw'&&!pending.airborne&&f.y<2&&g.y<2&&confirmBackstep(g.backstep,tick,g.x,f.x,f.face,reach)){
  f.queue=null;f.chainFrom=null;f.chainUntil=0;f.busy=Math.max(f.busy,tick+390);f.openUntil=tick+650;
  if(mode==='match')matchComboContact(side,false);else {g.busy=Math.min(g.busy,tick+64);nextAI=Math.max(nextAI,tick+510);}
  effect(g.x,FLOOR_FOR_FX-g.y-16,1.0,'perfect',g.face);cue('Precision backstep · High Strike to counter');fightAudio.play('counter');paint();return;
 }
 if(Math.abs(dx)>reach||dx*f.face<0){whiff(variant==='rift-throw'?'Rift Throw missed · too far':variant==='crescent'?'Crescent Reversal missed':variant==='vault-cut'?'Vault Strike missed':variant==='falling-fang'?'Falling Fang missed · open landing':'Out of range');return;}
 if(variant!=='falling-fang'&&move.height==='high'&&g.crouch&&g.y<2){whiff('Ducked the high attack');return;}
 if(move.height==='low'&&(g.y-f.y>6||f.y-g.y>8||isArcadeCombat()&&(f.y>8||g.y>8))){whiff('Low attack missed airborne target');return;}
 if(((variant==='sky-rift'||variant==='sky-chase-strike'||variant==='air-follow'||variant==='air-volley'||variant==='skyfall'||variant==='crosswind'||variant==='comet-crash')&&(f.y<1||g.y<1))||Math.abs(f.y-g.y)>(pending.airborne?32:22)){
  whiff(side===0&&isArcadeCombat()&&variant==='normal'&&kind==='quick'?(g.y>f.y?'High attack missed · rival above you':'High attack missed · rival below you'):'Out of range');return;
 }
 if(pending.opener&&side===0&&havocSolo())rememberOpener(adaptMemory,pending.opener,tick);
 if(mode==='match'&&matchAvoid(side===0?1:0,f,g)){matchComboContact(side,false);return;}
 if(side===1&&canDiscipline()&&discipline!=='none'){
  if(tick<phaseUntil){if(dodgeAura){energy1=Math.min(100,energy1+dodgeAura);dodgeAura=0;paint();}cue(phaseName+' · passed through');return;}
  if(tick<parryUntil){
   parryUntil=0;powerFx('light',g.x,FLOOR_FOR_FX-g.y,g.face,true);cue(parryName+' · parried');
   if(parryPower>0){
    pulses.push({delay:0,damage:parryPower,reach:72,target:'near',push:14,stun:180,hitHeal:0,at:tick+40,x:g.x,face:g.face,kind:'light',burnCount:0,burnDamage:0,castName:parryCounterName});
    pulses.sort((a,b)=>a.at-b.at);parryPower=0;
   }
   return;
  }
 }
 const armor=side===0&&!!boss?.tell;
 const brokenGuard=!armor&&g.guard>tick&&(variant==='rift-throw'||variant==='iron-break'&&!g.guardLow);
 const blocked=armor||(mode==='match'&&tick<matchPowers[side===0?1:0].braceUntil)||(side===1&&canDiscipline()&&tick<braceUntil)||!brokenGuard&&g.guard>tick&&(move.height==='any'||g.guardLow===(move.height==='low')),god=side===1&&mode==='training'&&$<HTMLInputElement>('#godMode').checked;
 const bonus=side===0&&!blocked&&!god?useBossOpening():0;
 // Jadah's physical counter belongs to the defender, independent of school.
 // Host checks the actual guard age/lane at contact, not a guest-provided result.
 if(mode==='match'&&g.profile.id==='element:water'&&!brokenGuard&&isPerfectGuard(tick,g.guard,g.guardLow,move.height)){
  const defender=side===0?1:0;
  g.guard=0;g.busy=tick+44;g.pose=g.guardLow?'guard-low':'guard';g.queue=null;g.pending=null;g.chainFrom=null;g.chainUntil=0;
  f.stun=Math.max(f.stun,tick+255);f.busy=Math.max(f.busy,tick+GUARD_COUNTER_MS);f.openUntil=tick+GUARD_COUNTER_MS;
  f.slideUntil=0;f.queue=null;f.chainFrom=null;f.chainUntil=0;f.matchCounterUntil=0;g.matchCounterUntil=f.openUntil;
  matchComboContact(side,false);matchAuraGain(defender,GUARD_AURA);
  g.visualContact={at:tick,kind:g.guardLow?'guard-low':'guard',power:1};
  effect(g.x,FLOOR_FOR_FX-g.y,1.15,'perfect',f.face);
  cue('Perfect guard · Tide Riposte');paint();return;
 }
 // Generic offline Perfect Guard and boss scripts remain unchanged.
 if(side===1&&perfectGuardMode()&&isPerfectGuard(tick,g.guard,g.guardLow,move.height)){
  g.guard=0;g.busy=tick+44;g.pose=g.guardLow?'guard-low':'guard';g.queue=null;
  f.stun=Math.max(f.stun,tick+255);f.busy=Math.max(f.busy,tick+GUARD_COUNTER_MS);
  f.openUntil=tick+GUARD_COUNTER_MS;f.slideUntil=0;f.queue=null;
  perfectCounterUntil=f.openUntil;rivalReadUntil=f.openUntil;nextAI=Math.max(nextAI,f.openUntil+170);
  energy1=Math.min(100,energy1+GUARD_AURA);
  effect(g.x,FLOOR_FOR_FX-g.y,1.15,'perfect',f.face);roundRead(palmCounterReady(g,f)?'Perfect guard · choose high or low palm':crescentReady(g,f)?'Perfect guard · High Strike for Crescent Reversal':reversalReady(g,f)?'Perfect guard · High Kick to reverse':'Perfect guard · strike now','punish');
  cue('Perfect guard · +12 Aura');paint();return;
 }
 const riposte=side===0?takeGuardCounter(tick,perfectCounterUntil,!blocked&&!god&&kind!=='special'&&variant!=='rift-throw'):0;
 if(riposte){perfectCounterUntil=0;g.openUntil=0;rivalReadUntil=tick+340;roundRead('Guard counter landed','counter');}
 const cleanPhysical=isArcadeCombat()&&!blocked&&!god&&!armor&&kind!=='special';
 const hitShape=physicalHit(move.height,isKickAction(f.pose));
 const hitPoint:PhysicalContact|undefined=cleanPhysical?[Math.round(clamp(g.x-f.face*5,0,ARENA_W)),Math.round(clamp(FLOOR-g.y-impactHeight(hitShape),0,ARENA_H)),f.face<0?-1:1,hitShape]:undefined;
 if(isArcadeCombat()&&!god&&!armor){
  g.visualContact={at:tick,kind:blocked?(g.guardLow?'guard-low':'guard'):
   g.y>2||familyDef?.launch||variant==='dragon-upper'||variant==='spring-kick'||variant==='comet-rise'||variant==='crescent'||variant==='launcher'||variant==='guard-launch'?'air':move.height==='low'?'low':'high',
   power:Math.min(1,move.damage/18),...(hitPoint?{physical:hitPoint}:{})};
 }
 if(variant==='falling-fang'&&(blocked||god))f.busy=tick+300;
 const form=mode==='match'?null:awakeningFor(side===0?f:g);
 const attackerForm=mode==='match'?awakeningFor(f):null,defenderForm=mode==='match'?awakeningFor(g):null;
 const raw=god?0:damage(variant==='skyfall'?14:move.damage,blocked)+bonus+riposte+(variant==='guard-launch'&&!blocked?GUARD_COUNTER_DAMAGE:0);
 const amount=mode==='match'?(defenderForm?.zeroChip&&blocked?0:Math.max(1,Math.round((raw+(!blocked&&kind!=='special'?(attackerForm?.damage??0):0))*(defenderForm?.armor??1)))):side===0?raw+(form&&!blocked&&!god&&kind!=='special'?form.damage:0):
  god||form?.zeroChip&&blocked?0:Math.max(1,Math.round(raw*(form?.armor??1)));

 if(kind==='low-kick'&&move.height==='low'&&cleanPhysical&&amount>0&&(mode==='match'?matchPowers[side].school!=='none':side===0&&advancedPowers()&&discipline!=='none'))soak(tides[side],tick);
 if(reactiveTerrain()&&cleanPhysical&&amount>0&&(kind==='heavy'||kind==='low-kick'))strikeHavocTerrain(havocGates,ARENA_W,g.x,tick,variant==='skyfall'||variant==='comet-crash'||variant==='crosswind'||variant==='orbit-slam'||variant==='moon-breaker'||variant==='comet-heel'?2:1);
 if(mode==='match')matchComboContact(side,!blocked&&amount>0);
 if(side===0){
  if(havocSolo())havocDamage(1,amount);else p2-=amount;
  if(form&&!blocked&&!god&&kind!=='special'){
   p1=Math.min(100,p1+form.heal);
   const school=awakenedSchool();
   if(school&&form.damage)powerFx(school,g.x,FLOOR_FOR_FX-g.y,f.face,true);
   if(school&&form.spirit&&tick>=nextSpirit&&p2>0){
    nextSpirit=tick+(evolutionFor(f)?.spiritCadence??650);pulses.push({delay:0,damage:evolutionFor(f)?.spiritPower??4,reach:45,target:'near',push:3,stun:100,hitHeal:0,at:tick+155,x:f.x,face:f.face,kind:school,burnCount:0,burnDamage:0,castName:'Astral Host spirit'});
    pulses.sort((a,b)=>a.at-b.at);
   }
  }
  energy1=Math.min(100,energy1+(mode==='training'&&perk==='focus'?24:14)+(waveMode()&&!blocked?hitAura:0));
  if(mode!=='match'&&(!isArcadeCombat()||!blocked&&!god)){if(tick>=comboEnd)combo=0;combo++;comboEnd=tick+1150;bestCombo=Math.max(bestCombo,combo);score+=move.damage*combo;}
  else{combo=0;comboEnd=0;}
 }
 else{if(havocSolo())havocDamage(0,amount);else p1-=amount;energy2=Math.min(100,energy2+14);combo=0;}
 if(mode==='match'&&attackerForm&&!blocked&&kind!=='special'){
  if(attackerForm.heal)matchHeal(side,attackerForm.heal);
  const m=matchPowers[side];
  if(m.school!=='none'&&attackerForm.damage)powerFx(m.school,g.x,FLOOR_FOR_FX-g.y,f.face,true);
  if(m.school!=='none'&&attackerForm.spirit&&tick>=m.nextSpirit){m.nextSpirit=tick+(evolutionFor(f)?.spiritCadence??650);queueMatchPulse(side,{delay:155,damage:evolutionFor(f)?.spiritPower??4,reach:45,target:'near',push:3,stun:100,hitHeal:0,at:tick+155,x:f.x,face:f.face,kind:m.school,burnCount:0,burnDamage:0,castName:'Astral Host spirit'});}
 }
 const preImpactX=g.x,groundedAtContact=f.y<2&&g.y<2;
 let wallRebound=false;
 const punished=(mode==='solo'||ascendant()||diveDrill())&&side===0&&!blocked&&!god&&g.openUntil>tick;
 if(punished){g.openUntil=0;rivalReadUntil=tick+420;roundRead('Clean counter','counter');}
 if(!blocked&&!god){
  if((side===0||mode==='match')&&playerRushMode()&&!rushMove&&kind!=='special'){if(mode==='match')matchRushCharge[side]=Math.min(3,matchRushCharge[side]+1);else rushCharge=Math.min(3,rushCharge+1);}
  const chainable=isArcadeCombat()&&variant!=='dragon-upper'&&variant!=='flash-return'&&variant!=='crescent'&&variant!=='sky-chase-strike'&&variant!=='chase-strike'&&variant!=='vault-cut'&&(kind==='quick'||kind==='low-strike'||side===0&&variant==='falling-fang');
  // Online inputs traverse a 50ms snapshot plus a 50ms command cadence.
  // Preserve a genuine confirmed branch without widening contact/range.
  if(chainable){f.chainFrom=palmStrike?palmStrike.link:variant==='twin-palm'?'palm-double':(side===0||mode==='match')&&variant==='normal'&&bareGrounded(f,g)?(kind==='quick'?'palm-open':'palm-low'):(side===0||mode==='match')&&variant==='normal'&&kind==='quick'&&flashGrounded(f,g)?'flash-link':variant==='rush-entry'?'rush-low':variant==='rush-low'?'rush-finish':variant==='falling-fang'?'fang-link':variant==='dash-strike'&&f.y<2&&g.y<2?'dash-link':variant==='moon-link'&&f.y<2&&g.y<2?'moon-link':kind;f.chainAt=tick+(fastMelee()?26:38);f.chainUntil=tick+(f.chainFrom==='palm-open'||f.chainFrom==='palm-double'||f.chainFrom==='palm-low'?220:rushMove?(mode==='match'?MATCH_CONFIRM_MS:235):mode==='match'?MATCH_CONFIRM_MS:178);}
  if(variant==='rift-elbow'){
   f.chainFrom='elbow-link';f.chainAt=tick+(fastMelee()?26:38);f.chainUntil=tick+(mode==='match'?MATCH_CONFIRM_MS:230);
  }else if(variant==='air-volley'){
   f.chainFrom='air-close';f.chainAt=tick+35;f.chainUntil=tick+(mode==='match'?MATCH_CONFIRM_MS:200);
  }else if(variant==='sky-rift'){
   // One optional extension, never a new launcher. Both remaining branches end.
   f.chainFrom=pending.familyRift?'family-air-extended':'air-rift';f.chainAt=tick+35;f.chainUntil=tick+(mode==='match'?MATCH_CONFIRM_MS:205);
  }
  if(palmStrike){g.openUntil=0;rivalReadUntil=0;roundRead();}
  delete g.backstep;g.matchCounterUntil=0;g.stun=tick+(chainable?240:kind==='quick'?140:230)+(punished?28:0);g.pending=null;g.queue=null;g.slideUntil=0;g.chainFrom=null;g.phantomUntil=0;g.chainUntil=0;g.pose='hit';if(cleanPhysical)g.face=-f.face;
  g.x=clamp(g.x+f.face*(variant==='vault-cut'?20:variant==='falling-fang'||kind==='quick'||kind==='low-strike'&&isArcadeCombat()?5:havocSolo()&&kind==='heavy'&&variant==='normal'&&groundedAtContact?WALL_PUSH:12),16,ARENA_W-16);
  if((variant==='sky-chase-strike'||variant==='air-follow')&&(side===0||mode==='match'||laterHavocRival())&&airFinishMode()){
   f.chainFrom='skyfall';f.chainAt=tick+48;f.chainUntil=tick+(mode==='match'?MATCH_CONFIRM_MS:184);
   f.vy=Math.max(f.vy,mode==='match'?112:35);g.vy=Math.max(g.vy,mode==='match'?108:25);if(variant==='sky-chase-strike')g.stun=Math.max(g.stun,tick+250);
  }
  if(variant==='rift-elbow')g.stun=Math.max(g.stun,tick+330);
  if(variant==='air-volley'){
   f.vy=Math.max(f.vy,mode==='match'?112:78);g.vy=Math.max(g.vy,mode==='match'?108:65);g.stun=Math.max(g.stun,tick+320);
  }else if(variant==='sky-rift'){
   f.vy=Math.max(f.vy,mode==='match'?112:69);g.vy=Math.max(g.vy,mode==='match'?108:60);g.stun=Math.max(g.stun,tick+320);
  }
  if(variant==='comet-crash'){
   f.airUntil=g.airUntil=0;f.vy=-220;g.vy=-310;g.stun=tick+550;f.busy=tick+470;
  }else if(variant==='skyfall'){
   f.airUntil=g.airUntil=0;f.vy=-178;g.vy=-245;g.stun=tick+420;f.busy=tick+435;
  }else if(variant==='crosswind'){
   g.x=clamp(g.x+f.face*26,16,ARENA_W-16);
   f.x=clamp(f.x-f.face*9,16,ARENA_W-16);
   g.vy=Math.max(g.vy,30);g.stun=tick+260;
   if(side===0||mode==='match'){f.chainFrom='chase-ready';f.chainAt=tick;f.chainUntil=tick+(mode==='match'?MATCH_CHASE_MS:290);}
  }
  if(variant==='dragon-upper'||variant==='comet-rise'||variant==='spring-kick'||variant==='crescent'||variant==='rift-lift'||variant==='launcher'||variant==='guard-launch'){
   g.y=5;g.vy=variant==='comet-rise'?205:variant==='dragon-upper'?177:mode==='match'?170:150;g.stun=tick+(variant==='dragon-upper'?390:360);
   if(variant==='guard-launch'||variant==='crescent'){g.openUntil=0;rivalReadUntil=0;roundRead();}
  f.y=3;f.vy=variant==='comet-rise'?190:variant==='dragon-upper'?170:mode==='match'?164:135;f.chainFrom='launch';f.chainAt=tick+45;f.chainUntil=tick+(variant==='comet-rise'||variant==='dragon-upper'?275:mode==='match'?MATCH_CONFIRM_MS:180);
   if(side===1&&masterRival()){
    rivalLaunchUntil=tick+RIVAL_LAUNCH_BREAK_MS;
    rivalReadUntil=rivalLaunchUntil;
    roundRead(auraBreakUsed?'Air combo · break spent':'Air combo · Guard to break (24 Aura)','rival-punish');
   }
  }
  if(familyDef){
   // Contact result is applied only after guard, dodge and range checks.
   f.chainFrom=familyDef.next;f.chainAt=tick+42;f.chainUntil=familyDef.next?tick+familyDef.linkTime:0;
   g.stun=Math.max(g.stun,tick+familyDef.stun);
   g.x=clamp(preImpactX+f.face*familyDef.push,16,ARENA_W-16);
   if(familyDef.launch){f.y=3;f.vy=168;g.y=5;g.vy=188;f.airUntil=g.airUntil=0;}
   else if(variant==='gale-rush'){f.vy=Math.max(f.vy,96);g.vy=Math.max(g.vy,95);}
   else if(familyDef.slam){f.airUntil=g.airUntil=0;f.vy=-160;g.vy=-305;}
   powerFx(familyDef.school,g.x,FLOOR_FOR_FX-g.y-(familyDef.height==='low'?9:23),f.face,true,false);
  }
  if(variant==='vault-cut'&&side===0&&p2>0){
   f.chainFrom='vault-impact';f.chainAt=tick+38;f.chainUntil=tick+320;g.stun=Math.max(g.stun,tick+430);
  }
  if(brokenGuard){g.guard=0;g.stun=tick+395;}
  if(variant==='flash-cut'){
   f.slide=-f.face*18/.11;f.slideUntil=tick+110;f.dashCurve=false;
   if((side===0||mode==='match')&&(havocSolo()||mode==='match')){f.chainFrom='flash-return-link';f.chainAt=tick+118;f.chainUntil=tick+315;g.stun=tick+400;}
  }else if(variant==='iron-break'&&(side===0||mode==='match')&&(havocSolo()||mode==='match')){
   f.chainFrom='orbit-link';f.chainAt=tick+55;f.chainUntil=tick+300;g.stun=Math.max(g.stun,tick+430);
  }else if(variant==='flash-return'||variant==='orbit-slam'){
   g.x=clamp(g.x+f.face*(variant==='flash-return'?23:28),16,ARENA_W-16);
   g.y=0;g.vy=0;g.airUntil=0;g.stun=tick+460;g.pose='knockdown';
  }else if(variant==='rift-throw'){
   g.guard=0;g.x=clamp(g.x+f.face*25,16,ARENA_W-16);
   g.y=0;g.vy=0;g.airUntil=0;g.stun=tick+540;g.pose='knockdown';
  }else if(variant==='falling-fang')f.busy=tick+166;
  else if(variant==='cyclone-heel'){
   g.x=clamp(g.x+f.face*22,16,ARENA_W-16);g.y=0;g.vy=0;g.airUntil=0;g.stun=tick+465;g.pose='knockdown';
  }else if(variant==='comet-heel'){
   g.x=clamp(g.x+f.face*18,16,ARENA_W-16);g.y=0;g.vy=0;g.airUntil=0;g.stun=tick+455;g.pose='knockdown';
  }else if(variant==='phantom-sweep'||variant==='rift-sweep'||variant==='moon-breaker'||variant==='rush-finish'){
   g.x=clamp(g.x+f.face*12,16,ARENA_W-16);g.y=0;g.vy=0;g.airUntil=0;g.stun=tick+450;g.pose='knockdown';
  }else if(isArcadeCombat()&&kind==='low-kick'&&g.y===0){g.vy=96;g.stun=tick+360;}
  if(side===0&&form?.stagger&&kind!=='special')g.stun+=form.stagger;
  if(attackerForm?.stagger&&kind!=='special')g.stun+=attackerForm.stagger;
 }
 if(havocSolo()&&!blocked&&!god&&g.x!==preImpactX){
  const [lo,hi]=havocBounds(havocGates,ARENA_W);
  const dir=g.x<lo?-1:g.x>hi?1:0;
  if(dir&&(kind==='heavy'||kind==='low-kick'||variant==='crosswind')){
   const result=strikeHavocGate(dir,variant==='comet-crash'||variant==='orbit-slam'||variant==='skyfall'||variant==='crosswind'||variant==='moon-breaker'||variant==='comet-heel'?2:1);
   // A confirmed standing high kick against a solid gate rebounds into a
   // real aerial chain. It spends that gate's first integrity point, never
   // awards phantom damage, and cannot repeat after the gate is broken.
   if(result==='cracked'&&!armor&&amount>0&&groundedAtContact&&kind==='heavy'&&variant==='normal'&&p1>0&&p2>0){
    wallRebound=true;g.y=5;g.vy=165;g.stun=Math.max(g.stun,tick+380);
    f.y=3;f.vy=150;f.chainFrom='launch';f.chainAt=tick+45;f.chainUntil=tick+250;
    g.visualContact={at:tick,kind:'air',power:1};
    effect(gateLine(dir,ARENA_W),FLOOR-g.y-19,1.55,'counter',-dir,null);
    if(side===0){roundRead('Wall rebound · High Strike to juggle','counter');rivalReadUntil=tick+320;}
    else{
     rivalLaunchUntil=tick+RIVAL_LAUNCH_BREAK_MS;rivalReadUntil=rivalLaunchUntil;
     roundRead(auraBreakUsed?'Rival wall rebound · break spent':'Rival wall rebound · Guard to break (24 Aura)','rival-punish');
    }
   }
  }
  keepInsideHavoc(g);
 }
 if(pending.bufferedPower&&!blocked&&!god&&!armor&&amount>0&&p1>0&&p2>0&&meleePowerWindow(f)){
  f.confirmedPower={action:pending.bufferedPower,at:Math.max(tick+38,f.chainAt),until:f.chainUntil};
 }
 if((side===0||mode==='match')&&!blocked&&!god&&pending.buffered==='low-kick'&&pending.bufferedSweep&&f.chainFrom==='quick')f.phantomUntil=f.chainUntil;
 if((side===0||mode==='match')&&!blocked&&!god&&pending.buffered&&tick<=f.chainUntil&&canChain(f.chainFrom,pending.buffered,side===0))f.queue=pending.buffered;
 const impactTime=side===0&&!blocked&&!god&&(mode==='solo'||mode==='training'||ascendant())?finisherHold(variant):0;
 if(impactTime&&!reduced.matches)impactHold=impactTime;
 const impact=blocked?'guard':riposte||brokenGuard||palmStrike||variant==='crescent'?'counter':kind==='special'?'aura':variant==='dragon-upper'||variant==='fade-palm'?'counter':variant==='cyclone-heel'?'heavy':variant==='rift-elbow'||variant==='air-volley'||variant==='sky-rift'||variant==='dash-strike'||variant==='rush-entry'||variant==='chase-strike'?'counter':variant==='rush-finish'||variant==='falling-fang'||variant==='crosswind'||variant==='moon-breaker'?'wave':kind==='heavy'||kind==='low-kick'||variant==='vault-cut'?'heavy':'strike';
 effect(hitPoint?.[0]??g.x,hitPoint?.[1]??FLOOR_FOR_FX-g.y-(kind==='special'?15:move.height==='low'?9:23),impactTime?1.65:kind==='special'?1.65:kind==='heavy'?1.2:.8,impact,f.face,god?null:impactTime?'finisher':!blocked&&(variant==='dragon-upper'||variant==='spring-kick'||variant==='crescent'||variant==='launcher'||variant==='guard-launch')?'launch':impact,!blocked&&!god&&isDirectionalArt(variant)?directionalArts[variant].impact:undefined,hitPoint?.[3]);
 cue(pending.returnStrike&&!blocked&&!god?'Return Strike · counter landed':wallRebound?(side===0?'Wall rebound · High Strike to juggle':auraBreakUsed?'Rival wall rebound':'Rival wall rebound · Guard to break'):god?'God Mode · no damage':armor?'Boss braced · wait for the opening':blocked?(side===1&&form?.zeroChip?'Radiant Aegis · no chip':side===1&&variant==='falling-fang'?'Master Dive blocked':'Blocked · chip damage'):familyDef?familyDef.cue:riposte?'Guard counter · +4 damage':bonus?'Boss counter · +12 Aura':side===0?(variant==='dragon-upper'?'Dragon Upper · follow with High Strike':variant==='rift-elbow'?'Rift Elbow · launch or sweep':variant==='air-volley'?'Rift Volley · Low Strike to extend or kick to finish':variant==='sky-rift'?'Sky Rift Elbow · finish with High or Low Kick':variant==='cyclone-heel'?'Cyclone Heel · knockdown':variant==='fade-palm'?'Fade Palm · low confirmed':variant==='sky-chase-strike'?'Sky Chase Strike · High Kick or Low Kick':variant==='phantom-sweep'?'Phantom Sweep · knockdown':variant==='flash-return'?'Flash Return · knockdown':variant==='orbit-slam'?'Orbit Slam · knockdown':variant==='comet-rise'?'Comet Rise · follow with High Strike':variant==='comet-crash'?'Comet Crash · '+combo+' hits':variant==='rift-throw'?(brokenGuard?'Rift Throw · guard broken':'Rift Throw · knockdown'):palmStrike?palmStrike.cue:variant==='twin-palm'?'Twin Palm · High Kick for Comet Heel':variant==='comet-heel'?'Comet Heel · knockdown':variant==='spring-kick'?'Spring Kick · follow with High Strike':variant==='crescent'?'Crescent Reversal · follow with High Strike':variant==='rift-lift'?'Rift Lift · follow with High Strike':variant==='rift-sweep'?'Rift Sweep · knockdown':variant==='vault-cut'?'Vault Strike · counter landed':variant==='iron-break'?(havocSolo()?'Iron Break · Low Kick for Orbit Slam':brokenGuard?'Iron Break · guard shattered':'Iron Break hit'):variant==='flash-cut'?(havocSolo()?'Slip Cut · High Strike for Flash Return':'Slip Cut · retreat'):variant==='chase-strike'?'Chase Strike hit':variant==='rush-entry'?'Phantom Rush hit · Low Strike':variant==='rush-low'?'Phantom low hit · High Kick':variant==='rush-finish'?'Phantom Rush · knockdown':variant==='guard-launch'?'Rising Reversal · follow with High Strike':variant==='falling-fang'?'Falling Fang hit · follow with Low Strike':variant==='moon-breaker'?'Moon Breaker · knockdown':f.chainFrom==='moon-link'?'Low confirmed · Low Kick: Moon Breaker / High Kick: launch':variant==='launcher'?'Launch · follow with High Strike':variant==='air-follow'?(airFinishMode()?(cometStyle(f)?'Air strike · High Kick: Comet Crash / Low Kick: Crosswind':'Air strike · High Kick: Skyfall / Low Kick: Crosswind'):'Air strike · '+combo+' hits'):variant==='skyfall'?'Skyfall · '+combo+' hits':variant==='crosswind'?'Crosswind · '+combo+' hits':kind==='special'?'Aura hit':combo>1?combo+'-hit combo':move.name+' hit'):variant==='skyfall'&&laterHavocRival()?'Rival Skyfall · aerial slam':variant==='crosswind'&&laterHavocRival()?'Rival Crosswind · air finisher':variant==='falling-fang'?'Master Dive hit':masterRival()&&variant==='launcher'?'Rival launched you · Guard to break':masterRival()&&variant==='air-follow'?'Rival air combo hit':'Rival hit');
 paint();
 if(havocSolo()&&hitPoint&&amount>0&&(side===0?p2:p1)<=0){
  effect(hitPoint[0],hitPoint[1],1.25,'counter',f.face,null,undefined,undefined,'knockout');
  if(!replayCapture)frameDraw();
 }
 if(waveMode()&&p2<=0)nextChaosWave();else if(p1<=0||p2<=0)void finish(p2<=0?'win':'loss');
}
function moveBody(f:Body,dir:number,down:boolean,dt:number,pace=1){
 pace*=awakeningFor(f)?.speed??1;
 if(fastMelee()&&!down&&f.busy<=tick)pace*=f.y>0||f.airUntil>tick?1.08:1.14;
 if(isArcadeCombat()&&f.airUntil>tick)pace*=1.26;
 if(f.airDashed&&f.y===0&&f.vy===0)f.airDashed=false;
 f.crouch=down&&f.y===0&&f.airUntil<=tick;
 if(f.stun>tick){if(f.pose!=='knockdown')f.pose='hit';}
 else if(f.busy<=tick){f.pose=f.airUntil>tick?'flight':f.y>0?'jump':f.crouch?'crouch':dir?'walk':'idle';f.x=clamp(f.x+dir*styles[f.profile.style].speed*pace*dt/1000*(f.crouch?.38:1)*(reactiveTerrain()&&f.airUntil<=tick?havocTerrainPace(havocGates,ARENA_W,f.x,f.y):1),16,ARENA_W-16);}
 else if(steerAirStrike(f)){f.x=clamp(f.x+dir*styles[f.profile.style].speed*pace*.62*dt/1000,16,ARENA_W-16);}
 if(f.stun<=tick&&f.slideUntil>tick-dt){
  const before=tick-dt;
  const eased=f.dashCurve&&mode!=='match'&&isArcadeCombat();
  const distance=eased?dashStep(f.slide*.12,1-(f.slideUntil-before)/120,1-(f.slideUntil-tick)/120):
   f.slide*Math.min(dt,Math.max(0,f.slideUntil-before))/1000;
  f.x=clamp(f.x+distance,16,ARENA_W-16);
 }
 if(f.airUntil>tick){f.y=Math.max(f.y,29);return;}
 if(havocSolo()&&f.y===0&&f.pose==='knockdown'&&f.visualContact&&tick-f.visualContact.at<=64)
  recordHavocFloorImpact(havocGates,f.x,f.visualContact.at,1.0);
 if(f.y>0||f.vy>0){
  const beforeY=f.y,landingSpeed=f.vy;
  f.y=Math.max(0,f.y+f.vy*dt/1000);f.vy-=560*dt/1000;
  if(f.y===0){
   if(havocSolo()&&beforeY>0&&landingSpeed<=-170&&f.stun>tick&&recordHavocFloorImpact(havocGates,f.x,tick,-landingSpeed/200)){
    effect(f.x,FLOOR,1.15,'wave',f.face,null,undefined,undefined,'crater');
    if(!reduced.matches)impactHold=Math.max(impactHold,24);
   }
   f.vy=0;
  }
 }
}
function soloRival(gap:number,a:Body,b:Body){
 const distance=Math.abs(gap),phase=havocSolo()?havocRivalPhase(havocReserve[1]):0;
 if(havocSolo())observeRival(adaptiveBrain,tick,{x:a.x,rivalX:b.x,y:a.y,guard:a.guard>tick,low:a.guardLow});
 if(phase>0&&rivalBreakTokens>0&&combo>=RIVAL_ESCAPE_COMBO&&energy2>=IMPACT_ESCAPE_COST&&(b.nextImpactEscape??0)<=tick&&impactEscapeWindow(b,a)){
  rivalBreakTokens--;startImpactEscape(b,a);combo=0;comboEnd=0;
  rivalPlan=null;adaptGuard=null;rivalFlankUntil=0;roundRead('Rival spent 32 Aura · combo escaped','counter');rivalReadUntil=tick+410;cue('Rival Impact Escape');paint();return 0;
 }
 if(rivalFlankUntil>tick){
  if(b.stun>tick||b.pending){rivalFlankUntil=0;roundRead();return 0;}
  return rivalFlankDirection;
 }else if(rivalFlankUntil){rivalFlankUntil=0;roundRead();}

 if(adaptGuard){
  if(b.stun>tick||tick>=adaptGuard.ends){
   if(adaptGuard.raised)b.guard=0;
   adaptGuard=null;roundRead();
  }else{
   if(!adaptGuard.raised&&tick>=adaptGuard.at){
    adaptGuard.raised=true;b.guard=adaptGuard.ends;
    b.guardLow=adaptGuard.lane==='low';b.pose=b.guardLow?'guard-low':'guard';
    roundRead(b.guardLow?'Rival guards low · hit high':'Rival guards high · hit low','adapt-'+adaptGuard.lane);
   }
   return 0;
  }
 }
 if(rivalReadUntil&&tick>=rivalReadUntil){rivalReadUntil=0;roundRead();}
 if(rivalPlan){
  if(b.stun>tick){
   rivalPlan=null;roundRead();nextAI=tick+550;
  }else if(tick>=rivalPlan.at){
   if(masterRival()&&rivalPlan.intent==='feint'){
    const reveal=revealMasterFeint(p2<=48||phase===2);
    rivalPlan={move:reveal.move,at:tick+reveal.delay,intent:reveal.intent,since:tick};
    roundRead(reveal.label,reveal.state);return 0;
   }
   const {move,stepSweep}=rivalPlan;
   rivalPlan=null;
   if(move==='dash'){
    b.face=Math.sign(a.x-b.x)||b.face;commandAxis=b.face;try{command(1,'dash');}finally{commandAxis=null;}
    nextAI=tick+230;roundRead('Closing dash · intercept now','rival-flank');rivalReadUntil=tick+230;return 0;
   }
   if(move==='dive'){
    if(b.y>=12){startFang(b,150);roundRead('Master Dive · watch the kick','master-dive');}
    else roundRead();
    nextAI=tick+780;return 0;
   }
   if(stepSweep){roundRead('Sweep · jump or low guard','low');rivalReadUntil=tick+moves['low-kick'].wind+32;}
   else if(move==='special'&&phase>0){roundRead('Aura release · block now','rival-aura');rivalReadUntil=tick+moves.special.wind+50;}
   else roundRead();
   command(1,move);if(stepSweep&&b.pending)b.pending.stepSweep=true;
   nextAI=tick+(masterRival()?masterRecovery(p2<=48||phase===2)-(havocSolo()?110+phase*45:0):Math.max(670,1160-difficulty*115));
  }
  return 0;
 }
 if(diveDrill()||ascendant()&&duelSeries.round>=2){
  if(b.busy>tick||b.stun>tick||b.openUntil>tick)return 0;
  if(tick>=nextAI&&tick>=rivalDiveAt&&distance>=17&&distance<=48&&a.y<8&&b.y===0){
   b.face=gap>0?-1:1;b.vy=183;b.pose='jump';b.busy=tick+282;b.guard=0;b.chainFrom=null;b.chainUntil=0;
   rivalPlan={move:'dive',at:b.busy};
   rivalDiveAt=tick+(diveDrill()?1950:5100);
   roundRead('Master leaping · watch the landing','master-leap');fightAudio.play('warning');
   return 0;
  }
  if(diveDrill())return distance>42?-Math.sign(gap)*.93:distance<24?Math.sign(gap)*.45:0;
 }
 if(masterRival()){
  if(b.busy>tick||b.stun>tick||b.openUntil>tick)return 0;
  if(tick>=nextAI){
   if(havocSolo()&&distance<=48&&b.y<2&&a.y<8){
    const lane=readRepeatedOpener(adaptMemory,tick);
    if(lane){
     const at=tick+ADAPT_TELL,ends=at+ADAPT_GUARD;
     adaptGuard={lane,at,ends,raised:false};
     b.guard=0;b.busy=ends;b.face=gap>=0?-1:1;b.pose='idle';
     nextAI=ends+230;roundRead('Rival reading your '+lane+' opener · switch it up','adapt-tell');
     fightAudio.play('warning');return 0;
    }
   }
   if(phase>0){
    const [lo,hi]=havocBounds(havocGates,ARENA_W),nearWall=b.x-lo<11||hi-b.x<11;
    const pressure=havocRivalPressure(phase,{gap:distance,playerY:a.y,rivalY:b.y,nearWall,aura:energy2,powerReady:tick>=rivalPowerAt,flankReady:tick>=rivalFlankAt,playerWhiffed:playerWhiffUntil>tick});
    if(pressure==='aura'){
     rivalPowerAt=tick+RIVAL_AURA_COOLDOWN;rivalPlan={move:'special',at:tick+260,intent:'pressure',since:tick};b.face=gap>=0?-1:1;
     roundRead('Rival charging Aura · guard at release','rival-aura');fightAudio.play('warning');return 0;
    }
    if(pressure==='flank'){
     rivalFlankAt=tick+RIVAL_FLANK_COOLDOWN;rivalFlankUntil=tick+480;rivalFlankDirection=-Math.sign(gap)||b.face;
     b.guard=0;command(1,'jump');nextAI=tick+560;roundRead('Rival flanking · track the jump','rival-flank');return rivalFlankDirection;
    }
   }
   if(havocSolo()){
    const [lo,hi]=havocBounds(havocGates,ARENA_W);
    const learned=chooseAdaptiveRead(adaptiveBrain,tick,{gap:distance,playerY:a.y,rivalY:b.y,style:b.profile.style,dashReady:b.dash<=tick,nearWall:(a.x<lo+12||a.x>hi-12),phase});
    if(learned){
     b.face=Math.sign(a.x-b.x)||b.face;
     rivalPlan={move:learned.move,at:tick+learned.delay,intent:'pressure',since:tick};
     roundRead(learned.label,learned.state);fightAudio.play('warning');return 0;
    }
    if(tick>=3200&&! (playerWhiffUntil>tick)){
     const authored=stylePressure(b.profile.style,rivalBeat,distance,a.y);
     if(authored){
      rivalBeat++;b.face=Math.sign(a.x-b.x)||b.face;rivalPlan={move:authored.move,at:tick+authored.delay,intent:'pressure',since:tick};
      roundRead(authored.label+' · '+(authored.state==='low'?'low':'high'),authored.state);return 0;
     }
    }
   }
   const read=chooseMasterRead({gap:distance,opponentHeight:a.y,opponentWhiffed:playerWhiffUntil>tick,beat:rivalBeat,rage:p2<=48||phase===2});
   if(read){
    rivalBeat++;playerWhiffUntil=0;
    rivalPlan={move:read.move,at:tick+read.delay,intent:read.intent,since:tick};
    b.face=gap>=0?-1:1;roundRead(ascendant()&&read.move==='quick'&&read.intent==='pressure'?'Blade incoming · match or guard':read.label,read.state);return 0;
   }
  }
  return distance>22?-Math.sign(gap)*(p2<=48||phase>0?1:.91):distance<18?Math.sign(gap)*.38:0;
 }
 if(tick>=nextAI&&b.busy<=tick&&b.stun<=tick&&distance<=46&&a.y<16){
  const patterns:readonly Move[]=clashDrill()?['quick']:guardDrill()?['heavy','low-kick']:['heavy','low-kick','heavy','quick','low-kick'];
  const move=patterns[rivalBeat++%patterns.length]!;
  rivalPlan={move,at:tick+Math.max(145,310-difficulty*40)};
  b.face=gap>=0?-1:1;
  roundRead(clashDrill()?'Blade incoming · match with Blade Strike':move==='low-kick'?(guardDrill()?'Sweep · time low guard':'Rival sweep · jump'):(guardDrill()?'High · time guard':'Rival high · duck'),move==='low-kick'?'low':'high');
  return 0;
 }
 if(b.openUntil>tick||b.busy>tick)return 0;
 return distance>34?-Math.sign(gap)*(.56+difficulty*.11):distance<19?Math.sign(gap)*.33:0;
}
function simulate(dt:number){
 const [a,b]=fighters;
 if(updateBladeBind())return;
 runTouchJumpBuffer(a);
 const dir=localAxis();
 const gap=b.x-a.x;let rivalDir=0;
 if(mode==='match'){
  rivalDir=netAxis;
  for(const move of netActions.splice(0,2)){commandAxis=move.axis;commandCrouch=move.crouch;try{command(1,move.action);}finally{commandAxis=commandCrouch=null;}}
 }else if(mode==='local')rivalDir=clamp(Number(held.has('arrowright'))-Number(held.has('arrowleft'))+(pads[1]?.x??0),-1,1);
 else if(runEclipse(a,b)){if(!active)return;}
 else if(boss){rivalDir=bossPace(a,b);if(!active)return;}
 else if(perfectGuardMode())rivalDir=soloRival(gap,a,b);
 else if(mode!=='training'||!comboDrill()&&!accuracyDrill()&&$<HTMLInputElement>('#sparring').checked){
  const dist=Math.abs(gap);rivalDir=dist>32?-Math.sign(gap)*(mode==='chaos'?waveStats.pursuit:.46+difficulty*.14):dist<15?Math.sign(gap)*.38:0;
  if(tick>=nextAI){nextAI=tick+(mode==='chaos'?waveStats.recovery:Math.max(410,1000-difficulty*165));
   if(dist<45){const roll=Math.random();command(1,energy2>=60&&roll>.78?'special':roll>.73?'low-kick':roll>.55?'heavy':roll>.41?'low-strike':roll>.24?'quick':'guard');}}
 }
 const dummy=accuracyDrill()?$<HTMLSelectElement>('#accuracyPose').value:'';
 if(dummy){
  // A fixed airborne target stays in place. Grounded dummies respect an actual launch
  // until they land, so this drill can test the entire follow-up instead of resetting Y.
  if(dummy==='air'){b.airUntil=tick+32;b.y=34;b.vy=0;}
  else if(b.airUntil>tick||b.stun<=tick||b.y===0&&b.vy<=0){b.airUntil=0;b.y=0;b.vy=0;}
  b.guard=dummy==='high'||dummy==='low'?tick+32:0;b.guardLow=dummy==='low';
 }
 moveBody(a,dir,crouching(0),dt,waveMode()?paceBoost:careerMode()?1.27:havocSolo()?1.17:1);
 moveBody(b,rivalDir,dummy==='duck'||dummy==='low'||(mode==='local'||mode==='match')&&crouching(1),dt,careerMode()?1.20:havocSolo()?1.12:1);
 // The impact tell follows the descending body, never a timer detached from contact.
 if(b.pending?.variant==='falling-fang'&&b.y>0&&b.y<=17&&$('#roundRead').dataset.read==='master-dive'){
  roundRead('Impact · Guard now','master-impact');fightAudio.play('dive-impact');
 }
 if(dummy&&(dummy==='high'||dummy==='low')&&b.stun<=tick)b.pose=dummy==='low'?'guard-low':'guard';
 if((Math.abs(b.x-a.x)<17||isArcadeCombat()&&gap*(b.x-a.x)<0)&&Math.abs(a.y-b.y)<18){
  const sign=Math.sign(isArcadeCombat()?gap:b.x-a.x)||1,center=clamp((a.x+b.x)/2,25,ARENA_W-25);
  a.x=center-sign*9;b.x=center+sign*9;
 }
 keepInsideHavoc(a);keepInsideHavoc(b);
 if(a.busy<=tick)a.face=b.x>=a.x?1:-1;
 if(b.busy<=tick)b.face=a.x>=b.x?1:-1;
 for(const side of [0,1] as const){releaseConfirmedPower(side);const f=fighters[side];if(f.queue&&f.stun<=tick&&(f.busy<=tick||isArcadeCombat()&&tick>=f.chainAt&&tick<=f.chainUntil&&canChain(f.chainFrom,f.queue,side===0)))command(side,f.queue);}
 masterFollow();
 beginBladeBind(a,b);if(bladeBind)return;
 resolve(0);if(active&&!roundBreak&&!nextWaveAt)resolve(1);
 if(active&&!roundBreak&&!nextWaveAt&&puppetSquads.length)advanceSummons(dt);
 if(active&&!roundBreak&&!nextWaveAt&&(arsenal.length||learnedMotions.length))advanceArsenal(dt);
 if(mode==='match'&&active)resolveMatchPowers();
 if(active&&!roundBreak&&!nextWaveAt&&canDiscipline()&&pulses.length){resolvePowers();if(!pulses.length&&!arsenal.length&&!learnedMotions.length)updatePracticeReset();}
 keepInsideHavoc(a);keepInsideHavoc(b);
 if(fusionConfirms[0])refreshFusion(0);if(fusionConfirms[1])refreshFusion(1);
 if(combo&&tick>=comboEnd){combo=0;paint();}
}
function frame(now:number){
 if(havocPaused||disposed||roundBreak||(!active&&(mode!=='match'||!pixel)))return;
 if(mode==='online'&&!classicReady()){classicLost('Friend disconnected · duel abandoned without rewards.');return;}
 const frameStarted=performance.now();if(!last)arenaCadence.reset();
 const present=()=>{const interval=arenaCadence.present(now);frameDraw(interval!==null);if(interval!==null&&isArcadeCombat()&&!document.hidden)renderBudget.observe(interval,performance.now()-frameStarted);};
 let dt=last?clamp(now-last,0,48):0;last=now;
 if(mode==='match'&&pixel){
  pollPads();
  if(pixel.seat==='host'&&active){
   if(matchInputReady(now)){
    const before=timer;netAccumulator+=dt;
    while(netAccumulator>=fixedStep&&active){tick+=fixedStep;simulate(fixedStep);netAccumulator-=fixedStep;}
    timer=Math.max(0,MATCH_ROUND_SECONDS-Math.floor(tick/1000));if(timer!==before)paint();
    if(!timer&&active)void finish(p1>=p2?'win':'loss');
   }else{if(hostSynced&&lastPeer&&now-lastPeer>=PIXEL_HEARTBEAT_MS)pauseMatchFence();else{netAxis=0;netActions=[];netAccumulator=0;}if(peerReady&&!incompatiblePeer&&!localAway)pixelText('Waiting for opponent input…');}
  }
  if(pixel.seat==='guest'&&active){if(matchInputReady(now))tick+=dt;else if(lastPeer&&now-lastPeer>=PIXEL_HEARTBEAT_MS){pauseMatchFence();pixelText('Waiting for host snapshot…');}}
  sendPixel(now);present();if(pixel)lifecycle.frame(frame);return;
 }
 if(impactHold>0){
  // Let input handlers and controller polling run through the contact beat.
  // Only motion/AI time is held; the round clock is still wall-clock time.
  const heldDelta=Math.min(impactHold,dt);dt-=heldDelta;impactHold-=heldDelta;
  if(dt<=0){pollPads();present();if(active&&!roundBreak)lifecycle.frame(frame);return;}
 }
 tick+=dt;
 if(powerCost&&tick>=nextPowerRead){nextPowerRead=tick+140;renderPowerReadiness();}
 if(nextWaveAt&&waveMode()){
  if(tick>=nextWaveAt&&!pendingRelic){wave++;loadWave();}
  present();
  if(active){
   if(pendingRelic&&tick>=nextWaveAt)relicFrameAsleep=true;
   else lifecycle.frame(frame);
  }
  return;
 }
 if(mode==='rush'){countRush(rush,dt);if(tick>=rushHudAt){rushHudAt=tick+140;paintRush();}}
 pollPads();
 if(mode!=='online')simulate(dt);
 else fighters.forEach(f=>{if(tick>=Math.max(f.busy,f.stun))f.pose='idle';});
 present();if(active&&!roundBreak)lifecycle.frame(frame);
}
function releaseStick(){
 const id=stickId;stickId=null;stickX=0;stickDown=false;stickIntent=neutralTouchStick.intent;stickJumpUntil=0;
 stickTapDir=0;stickTapAt=0;lastEdgeTap=null;
 paintStickMotion('');
 const control=$('#stick');control.style.removeProperty('--dx');control.style.removeProperty('--dy');
 if(id!==null&&control.hasPointerCapture(id))control.releasePointerCapture(id);
}
function armFightClock(){
 clearInterval(clock);
 clock=window.setInterval(()=>{
  if(havocPaused||!active||roundBreak||document.hidden||mode==='training'||waveMode()||mode==='match')return;
  timer--;paint();if(timer<=0){const a=totalHealth(0),b=totalHealth(1);void finish(a>=b?'win':'loss',a===b);}
 },1000);
}
function beginNextAscendantRound(){
 replayPanel.close();replayCapture=null;
 if(!active||!seriesMode()||!roundBreak||duelSeries.result)return;
 beginCareerBattle();
 duelSeries={...duelSeries,round:duelSeries.round+1};roundBreak=false;rushCharge=0;impactHold=0;
 p1=p2=100;resetHavocHealth();energy1=havocSolo()?60:ASCENDANT_START_AURA;energy2=0;timer=havocSolo()?HAVOC_ROUND_SECONDS:ASCENDANT_ROUND_SECONDS;combo=0;comboEnd=0;
 adaptiveBrain=nextAdaptiveRound(adaptiveBrain,tick);
 tick=last=0;rivalBeat=0;rivalDiveAt=0;rivalSweepReady=0;vaultUntil=0;nextAI=havocSolo()?540:820;rivalReadUntil=perfectCounterUntil=playerWhiffUntil=rivalLaunchUntil=0;
 auraBreakUsed=false;rivalPlan=null;bladeBind=null;dashStrikeUntil=0;effects=[];
 fighters=[body(havocSolo()?156:120,1,fighters[0].profile),body(havocSolo()?228:264,-1,fighters[1].profile)];
 havocGates=freshHavocGates();adaptMemory=freshRivalMemory();adaptGuard=null;slipUntil=nextSlip=nextImpactEscape=0;
 clearEclipse();resetDiscipline();roundRead();held.clear();pads[0]=pads[1]=null;releaseStick();updateDiscipline();
 $('#mapTitle').textContent=havocSolo()?'HAVOC ARENA · RIFT DOJO':'EMBER GATE · NIGHT DOJO';
 const button=$<HTMLButtonElement>('#start');button.disabled=true;button.textContent='Fight in progress';
 paintSeries();paint();cue('Round '+duelSeries.round+' · Fight!');
 $('#log').textContent=(havocSolo()?'Two and a half minutes.':'Two minutes.')+' First to two round wins. Build stays equipped.';
 closeBattleMenu();frameDraw();armFightClock();lifecycle.frame(frame);
}
function readBattleAspect(){
 const stage=root.querySelector<HTMLElement>('.rs-stage');
 battleAspect=stage&&stage.clientWidth?stage.clientHeight/stage.clientWidth:0;
}
// One battle surface for every offline mode. Move existing controls, never duplicate handlers.
const battleHomes=new Map<HTMLElement,Comment>();
function moveBattleNode(id:string,dest:HTMLElement){
 const node=$('#'+id);if(!battleHomes.has(node)){const home=document.createComment('battle home '+id);node.before(home);battleHomes.set(node,home);}
 dest.append(node);
}
function restoreBattleNode(id:string){
 const node=$('#'+id),home=battleHomes.get(node);if(home){home.replaceWith(node);battleHomes.delete(node);}
}
function restoreBattleSetup(){
 for(const id of ['disciplineLab','disciplineBranch','practiceLab','fighterA','fighterB','styleInfo','fighterPortraits'])restoreBattleNode(id);
 $('#battleSetupFields').hidden=true;$('#battleSetupFields').replaceChildren();$('#battleSetupBack').hidden=true;$('#battleChangeBuild').hidden=true;$('#start').hidden=false;$('#reset').hidden=false;
}
function closeBattleMenu(){
 restoreBattleSetup();
 for(const id of ['start','reset'])restoreBattleNode(id);
 $('#havocBattleMenu').hidden=true;$('#havocCombatDeck').inert=false;root.removeAttribute('data-havoc-menu');
}
function setHavocScreen(enabled:boolean){
 closeSkillDeck();
 root.toggleAttribute('data-havoc-screen',enabled);
 if(enabled){
  root.dataset.battleMode=advancedPowers()||mode==='match'?'advanced':'standard';
  $('#battleName').textContent=battleModeName();
  $('#battleSub').textContent=careerMode()?'HAVOC CAREER · EARN YOUR ARTS':havocSolo()?'FREE TRAINING · NO CAREER POINTS':mode==='solo'||mode==='local'?'RICH BIZNESS · PIXEL ARENA':'RICH BIZNESS · UNRANKED';
  $('#battleMenuLabel').textContent=battleModeName();
  if(mode==='match'){
   $('#battleSub').textContent='YOU · '+fighters[pixel?.seat==='guest'?1:0].profile.name.toUpperCase();
   $('#havocPause').hidden=true;moveBattleNode('pixelLeave',$('#battleTools'));moveBattleNode('pixelReconnect',$('#battleTools'));moveBattleNode('pixelStatus',$('#battleHint'));
  }else{ $('#havocPause').hidden=false;moveBattleNode('samuraiGuideOpen',$('#battleTools')); }
  readBattleAspect();
 }else{
  battleAspect=0;havocPaused=false;closeBattleMenu();restoreBattleNode('samuraiGuideOpen');restoreBattleNode('pixelLeave');restoreBattleNode('pixelReconnect');restoreBattleNode('pixelStatus');$('#havocPause').hidden=false;delete root.dataset.battleMode;
 }
 $('#havocBattleHead').hidden=!enabled;
 $('#battleHint').hidden=!enabled;
}
function updateBattleHint(){
 if(!cockpitMode()||!root.hasAttribute('data-havoc-screen'))return;
 const link=localPowerLink(),linkLabel=mode==='match'&&link?'LINK WINDOW · choose a lit elemental control':'';
 const text=(mode==='match'?localMatchHint()==='fusion':fusionFinisherReady(0))?'FUSION CONFIRM · High Kick: Sky Break / Low Kick: Ground Break':impactEscapeWindow(fighters[0],fighters[1])?'COMBO ESCAPE · Hold back + Dash':skyChaseReady(fighters[0],fighters[1])?'SKY CHASE · Hold forward + Dash':linkLabel|| (techniqueReady(fighters[0])?'LINK NOW · '+$('#techniqueName').textContent:
  arcaneReady(fighters[0])?'LINK NOW · '+$('#powerCastLabel').textContent:
  !$('#quickLearnEquip').hidden&&!$('#quickArts').hidden?'Learn & equip here · then use Technique':
  careerMode()&&discipline!=='none'?'SKILL TREE · '+careerStatus():
  !$('#quickArts').hidden?'↻ Art cycles · tap art to cast · ↻ Mix changes fusion':
  mode==='training'?'Practice movement, strikes and guard':
  discipline!=='none'&&advancedPowers()?'Jump → Dash · Low Strike → lit Technique':
  'Move with joystick · Low Strike → High Kick');
 if($('#battleHint').textContent!==text)$('#battleHint').textContent=text;
}
function showBattleMenu(result?:'win'|'loss',intermission=false){
 closeBattleMenu();
 closeSkillDeck();const panel=$('#havocBattleMenu'),kind=intermission?'round':result?'result':'pause';
 root.setAttribute('data-havoc-menu',kind);
 $('#replayRoundOpen').hidden=!(intermission||result);
 $('#havocBattleTitle').textContent=intermission?'Round complete':result?(seriesMode()&&duelSeries.result==='draw'?'Draw':result==='win'?'Victory':'Defeat'):'Battle paused';
 $('#havocBattleNote').textContent=intermission?'Health and Aura refill. '+(careerMode()&&careerNotice?careerNotice:'Your build stays equipped.'):result?$('#log').textContent:'Your fight, cooldowns and timer are frozen.';
 $('#havocResume').hidden=!!result||intermission;
 $('#havocRematch').textContent=result?'Fight again':'Restart fight';
 $('#havocRematch').hidden=!havocSolo();
 if(!havocSolo()||intermission){
  const card=panel.querySelector<HTMLElement>('.rs-battle-menu-card')!;
  if(result||intermission){moveBattleNode('start',card);$('#start').classList.add('primary');}
  moveBattleNode('reset',card);
 }
 $('#battleSetup').hidden=!(advancedPowers()||!active)||intermission;
 $('#battleSetup').textContent=!active?'Change fighter / powers':'Powers & controls';
 $('#havocCombatDeck').inert=true;panel.hidden=false;
 if((result||intermission)&&havocSolo()&&effects.some(e=>e.burst==='knockout'&&e.start===tick)){
  const heading=$('#havocBattleTitle');
  heading.textContent='K.O. · '+heading.textContent;
  if(!reduced.matches)heading.animate?.([{transform:'scale(1.22) skewX(-9deg)',color:'#ffbd58'},{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:340,easing:'ease-out'});
 }
 (intermission||result&&!havocSolo()?$('#start'):result?$('#havocRematch'):$('#havocResume')).focus({preventScroll:true});
}
let battleMenuHeading='',battleMenuDescription='';
function openBattleSetup(){
 const menu=$('#havocBattleMenu');if(menu.hidden)return;
 const dest=$('#battleSetupFields');if(!dest.hidden)return;
 battleMenuHeading=$('#havocBattleTitle').textContent??'';battleMenuDescription=$('#havocBattleNote').textContent??'';
 $('#havocBattleTitle').textContent='Fighter loadout';$('#havocBattleNote').textContent='Prepare your next move · choose and inspect elemental arts.';
 dest.hidden=false;$('#battleSetupBack').hidden=false;$('#battleSetup').hidden=true;$('#battleChangeBuild').hidden=!(active&&(havocSolo()||ascendant()));
 if(!active||mode==='training'){
  const label=document.createElement('p');label.textContent=active?'New fighter selections take effect when you restart.':'Choose your fighters and powers before the next battle.';dest.prepend(label);
  for(const [id,name] of [['fighterA','Player one'],['fighterB','Rival']] as const){const field=document.createElement('label');field.htmlFor=id;field.textContent=name;dest.append(field);moveBattleNode(id,dest);}moveBattleNode('fighterPortraits',dest);moveBattleNode('styleInfo',dest);
 }
 if(canDiscipline()){moveBattleNode('disciplineLab',dest);moveBattleNode('disciplineBranch',dest);$<HTMLDetailsElement>('#disciplineBranch').open=true;}
 if(mode==='training')moveBattleNode('practiceLab',dest);
 $('#havocResume').hidden=true;$('#havocRematch').hidden=true;$('#start').hidden=true;$('#reset').hidden=true;
 dest.scrollTop=0;$('#battleSetupBack').focus({preventScroll:true});
}
function backBattleSetup(){
 const wasResult=root.dataset.havocMenu==='result';
 $('#havocBattleTitle').textContent=battleMenuHeading;$('#havocBattleNote').textContent=battleMenuDescription;
 restoreBattleSetup();$('#battleSetupFields').replaceChildren();
 $('#start').hidden=false;$('#reset').hidden=false;
 if(wasResult){$('#havocRematch').hidden=!havocSolo();}else{$('#havocResume').hidden=false;$('#havocRematch').hidden=!havocSolo();}
 $('#battleSetup').hidden=false;
}
function pauseHavoc(){
 if(!active||!cockpitMode()||havocPaused||roundBreak)return;
 havocPaused=true;fighters.forEach(clearPowerBuffer);paintBufferedStrike(fighters[0]);clearInterval(clock);lifecycle.clearFrame();last=0;
 held.clear();pads[0]=pads[1]=null;releaseStick();fightAudio.silence();
 updateDiscipline();showBattleMenu();
}
function resumeHavoc(){
 if(!active||!havocPaused||!cockpitMode())return;
 havocPaused=false;closeBattleMenu();updateDiscipline();
 last=0;held.clear();pads[0]=pads[1]=null;releaseStick();
 $('#havocPause').focus({preventScroll:true});armFightClock();lifecycle.frame(frame);
}
function stopOfflineBattle(){
 replayCapture=null;replayPanel.close();
 active=false;havocPaused=false;roundBreak=false;clearInterval(clock);lifecycle.clearFrame();impactHold=0;
 held.clear();pads[0]=pads[1]=null;releaseStick();rivalPlan=null;adaptGuard=null;slipUntil=nextSlip=nextImpactEscape=0;
 for(const f of fighters){f.pending=null;f.queue=null;f.chainUntil=0;f.chainFrom=null;f.slideUntil=0;}
 pendingRelic=0;relicFrameAsleep=false;nextWaveAt=0;updateRelics();chooseBoss(null);clearEclipse();
 resetDiscipline();root.dataset.gameplayActive='false';
 $<HTMLButtonElement>('#start').disabled=false;$<HTMLSelectElement>('#mode').disabled=false;$<HTMLSelectElement>('#difficulty').disabled=false;
 $<HTMLSelectElement>('#bossDrill').disabled=false;
 $('#start').textContent=mode==='solo'&&!havocSolo()?'Classic fight':'Start fight';cue('Ready for the dojo');$('#log').textContent='Build preserved. No score or XP recorded for an abandoned fight.';
 updateDiscipline();roundRead();frameDraw();
}
function leaveHavoc(){
 if(!cockpitMode()||!root.hasAttribute('data-havoc-screen'))return;
 stopOfflineBattle();setHavocScreen(false);$('#start').focus({preventScroll:true});
}
function changeBattleBuild(){
 if(!active||!havocPaused||!(havocSolo()||ascendant()))return;
 stopOfflineBattle();$('#start').textContent='Fight again';showBattleMenu('loss');
 $('#havocBattleTitle').textContent='Choose your next build';$('#havocBattleNote').textContent='Previous match ended without recording a result.';
 openBattleSetup();
}
function start(){
 replayPanel.close();
 if(disposed||active||(mode==='online'&&(!classicReady()||room.side==='p2'&&!classicRemoteStart))||(mode==='match'&&(!pixel||pixel.seat!=='host'||!matchInputReady()||peerPick===null||matchFinished&&!peerRematch)))return;
 if(mode==='match'){rankingPanel.clear();hostLink=fencePixelLink(hostLink,true);hostSynced=false;remoteSequence=-1;lastPeer=0;peerRematch=false;clearMatchInputs();}
 if(careerMode()){refreshCareer();syncCareer();requestCareerSync();}beginCareerBattle();
 havocPaused=false;closeBattleMenu();
 roundBreak=false;duelSeries=freshAscendantSeries();rushCharge=0;impactHold=0;havocGates=freshHavocGates();
 adaptMemory=freshRivalMemory();adaptiveBrain=newAdaptiveMemory();adaptGuard=null;slipUntil=nextSlip=nextImpactEscape=0;
 matchEpoch++;guard1=guard2=false;if(!havocSolo()&&mode!=='training'&&!ascendant()&&!waveMode()&&mode!=='match'&&mode!=='online')cloudGame.begin(user?.id);
 p1=p2=100;resetHavocHealth();energy1=energy2=0;score=0;combo=0;bestCombo=0;timer=mode==='match'?MATCH_ROUND_SECONDS:ascendant()?ASCENDANT_ROUND_SECONDS:havocSolo()?HAVOC_ROUND_SECONDS:90;round++;tick=last=0;nextAI=havocSolo()?540:820;rivalDiveAt=0;rivalSweepReady=0;vaultUntil=0;comboEnd=0;rivalBeat=0;rivalReadUntil=0;perfectCounterUntil=0;playerWhiffUntil=0;rivalLaunchUntil=0;auraBreakUsed=false;rivalPlan=null;bladeBind=null;dashStrikeUntil=0;clearEclipse();roundRead();wave=1;nextWaveAt=0;matchFinished=false;resetMatchCombos();netAccumulator=0;waveSeed=Math.floor(Math.random()*6);effects=[];delete canvas.dataset.wave;
 const fixedRoster=mode==='online'||mode==='match';
 const a=mode==='match'?pixelProfile(pixelPick):fixedRoster?starter:finder($<HTMLSelectElement>('#fighterA').value)??starter,b=mode==='match'?pixelProfile(peerPick??'rival'):fixedRoster?challenger:finder($<HTMLSelectElement>('#fighterB').value)??challenger;
 fighters=[body(havocSolo()?156:120,1,a),body(havocSolo()?228:264,-1,b)];if(mode==='match'){netActions=[];localNetActions=[];matchPowers=[freshMatchPower(pixelBuild),freshMatchPower(peerBuild)];matchFx=[];matchFxSerial=0;if(pixelBuild.school!=='none'||peerBuild.school!=='none')energy1=energy2=60;setMatchRoster(pixelPick,peerPick??'rival');}else if(!fixedRoster)paintFighterNames(a,b);held.clear();pads[0]=pads[1]=null;releaseStick();active=true;
 if(mode==='rush'){if(rushStarted)resetRushBuild();rushStarted=true;rush=freshRush();rushHudAt=0;energy1=60;waveSeed=0;}else if(ascendant())energy1=ASCENDANT_START_AURA;else if(havocSolo())energy1=60;else if(mode!=='training')affinity=freshAffinity();
 resetDiscipline();updateDiscipline();
 relicRun=freshRelics();pendingRelic=0;relicFrameAsleep=false;updateRelics();
 root.dataset.gameplayActive='true';setHavocScreen(cockpitMode()||mode==='match');$('#start').textContent='Fight in progress';
 $<HTMLButtonElement>('#start').disabled=true;$<HTMLSelectElement>('#mode').disabled=true;$<HTMLSelectElement>('#difficulty').disabled=true;
 armFightClock();paintSeries();
 if(waveMode()){loadWave(true);$('#log').textContent=mode==='rush'?'Clear all three bosses. Between-fight choices do not run the clock.':'Win a wave to recover some health. Every fifth rival is a boss.';}
 else{
  const drill=mode==='training'?$<HTMLSelectElement>('#bossDrill').value:'none';
  chooseBoss(Object.hasOwn(bossRoster,drill)?drill as BossId:null);
  $<HTMLSelectElement>('#bossDrill').disabled=mode==='training';
  paint();cue(boss?'Boss drill · read the tell':guardDrill()?'Guard drill · time the block':clashDrill()?'Blade Clash drill · match the rival strike':diveDrill()?'Master Dive drill · watch the rival leap':accuracyDrill()?'Hit Accuracy drill · choose the dummy stance':comboDrill()?'Skyfall drill · start with Low Strike':seriesMode()?'Round 1 · Fight!':'Fight!');$('#mapTitle').textContent=havocSolo()?'HAVOC ARENA · RIFT DOJO':'EMBER GATE · NIGHT DOJO';$('#log').textContent=havocSolo()?'Jump → Dash once before landing. Land Low Strike, then tap the lit Technique button to link. Follow the on-screen kick or air prompts. No score or XP.':mode==='online'?'Classic button duel.':ascendant()?'Two minutes per round. First to two round wins. At half health, the Master calls an Eclipse Surge. No score or XP.':'Low Strike → Low Kick sweeps. Low Strike → High Kick launches; follow with High Strike.';}
 if(mode==='match')pixelControls();if(mode==='online'&&!classicRemoteStart){classicRound=crypto.randomUUID();classicSequence=classicRemoteSequence=0;void sendMove('start');}frameDraw();lifecycle.frame(frame);
}
async function finish(result:'win'|'loss',tied=false){
 if(!active||roundBreak)return;
 if((mode==='match'||havocSolo())&&replayCapture){replayForce=true;frameDraw();replayForce=false;archiveFight();}
 impactHold=0;
 if(careerMode())endCareerBattle();
 if(seriesMode()){
  duelSeries=scoreAscendantRound(duelSeries,tied?'draw':result);paintSeries();
  if(!duelSeries.result){
   roundBreak=true;clearInterval(clock);lifecycle.clearFrame();clearEclipse();roundRead();resetDiscipline();
   for(const f of fighters){f.pending=null;f.queue=null;f.chainUntil=0;f.chainFrom=null;f.slideUntil=0;}
   dashStrikeUntil=0;held.clear();pads[0]=pads[1]=null;releaseStick();
   const button=$<HTMLButtonElement>('#start');button.disabled=false;button.textContent='Next round';
   cue('Round '+duelSeries.round+(tied?' tied':result==='win'?' won':' lost'));
   $('#log').textContent='Tap Next round when you’re ready. Health and Aura refill; your skill build stays.';
   frameDraw();showBattleMenu(undefined,true);return;
  }
  if(duelSeries.result!=='draw')result=duelSeries.result;
 }
 active=false;paintArcaneReady();paintDashStrikeReady();paintComboRoute();pendingRelic=0;relicFrameAsleep=false;updateRelics();chooseBoss(null);$<HTMLSelectElement>('#bossDrill').disabled=false;clearEclipse();resetDiscipline();updateDiscipline();roundRead();rivalPlan=null;bladeBind=null;held.clear();releaseStick();lifecycle.clearFrame();
 root.dataset.gameplayActive='false';clearInterval(clock);
 $<HTMLButtonElement>('#start').disabled=false;$<HTMLSelectElement>('#mode').disabled=false;$<HTMLSelectElement>('#difficulty').disabled=false;
 $('#start').textContent='Fight again';
 const points=Math.max(100,score+(result==='win'?1000:250)+p1*5);
 cue(result==='win'?'Rich Ninja wins':mode==='local'?'Player Two wins':'Shadow Rival wins');
 $('#log').textContent='Duel complete · '+points.toLocaleString()+' points.';
 if(mode==='online'){$('#log').textContent='Classic duel ended · unverified result · no score, career or XP rewards.';classicRound='';classicRoomControls();return;}
 if(mode==='match'){if(pixel)rankingPanel.show({id:pixel.id,owner:pixel.ownerId,hp:[clamp(p1,0,100),clamp(p2,0,100)],run:hostLink[0],round:hostLink[1]});setHavocScreen(false);matchFinished=true;pixelText('Match finished · confirm your result in Rift league.');pixelControls();if(pixel)lifecycle.frame(frame);return;}
 if(havocSolo()){
  $('#log').textContent='Havoc series '+duelSeries.player+'–'+duelSeries.rival+' · '+(careerNotice||(careerMode()?'Career progress saved':'No career points in free training'))+'. No Rich XP or payouts.';showBattleMenu(result);return;
 }
 if(mode==='training'){$('#log').textContent='Practice complete · no score saved or XP awarded.';showBattleMenu(result);return;}
 if(ascendant()){
  cue(duelSeries.result==='draw'?'Ascendant Duel drawn':result==='win'?'Ascendant Duel won':'Ascendant Duel lost');
  $('#log').textContent='Match: '+duelSeries.player+'–'+duelSeries.rival+'. Your build stays selected for a rematch. No score or XP awarded.';showBattleMenu(result);return;
 }
 if(mode==='rush'){
  const best=bestRush(rush,readNumber(RUSH_BEST));
  if(result==='win'&&best!==null){try{localStorage.setItem(RUSH_BEST,String(best));}catch{}}
  cue(result==='win'?'Boss Rush complete':'Boss Rush ended');
  $('#log').textContent=result==='win'?'All three bosses cleared. Fastest clear stays on this device.':'Only a full three-boss clear can set a best time.';
  paintRush(result);showBattleMenu(result);return;
 }
 if(mode==='chaos'){
  const best=Math.max(wave,readNumber(CHAOS_BEST));try{localStorage.setItem(CHAOS_BEST,String(best));}catch{}
  cue('Chaos Run · Wave '+wave);$('#log').textContent='Best here: wave '+best+'. No ranked points or XP.';recordLine();showBattleMenu(result);return;
 }
 const best=Math.max(points,readNumber('rb-rich-samurai-best'));
 try{localStorage.setItem('rb-rich-samurai-best',String(best));}catch{}
 if(!user)$('#best').textContent=best.toLocaleString();
 if(cockpitMode())showBattleMenu(result);
 const epoch=matchEpoch;const status=await cloudGame.complete(points,mode,result,{p1,p2,score,combo,bestCombo,round});
 if(!disposed&&epoch===matchEpoch){
  $('#log').textContent+=status==='synced'?' • CLOUD SAVED':status==='unconfirmed'?' • CLOUD UNCONFIRMED':' • LOCAL ONLY';
  if(status==='synced')await stats();
 }
}

async function stats(){const {data:s}=await supabase.from('game_scores').select('display_name,username,score').eq('game_slug',GAME_SLUG).order('score',{ascending:false}).limit(8);$('#leaders').innerHTML=(s||[]).map((x:any,i)=>`<article><b>#${i+1}</b><span>${escapeGameText(x.display_name||x.username||'Rich Fighter')}</span><strong>${Number(x.score||0).toLocaleString()}</strong></article>`).join('')||'<p class="rs-log">No ranked duels yet.</p>';if(user){const {data:p}=await supabase.from('game_player_progress').select('*').eq('game_id',GAME_ID).eq('user_id',user.id).maybeSingle();$('#xp').textContent=Number(p?.xp||0).toLocaleString();$('#best').textContent=Number(p?.best_score||0).toLocaleString();$('#wins').textContent=Number(p?.progress&&typeof p.progress==='object'&&!Array.isArray(p.progress)?p.progress.wins??0:0).toLocaleString()}}
function classicReady(){return !!room&&!!channel&&classicSubscribed&&classicConnected&&!!classicPeer&&Date.now()-classicVerifiedAt<3000&&getAuthSnapshot().user?.id===user?.id&&Object.keys(channel.presenceState()).includes(classicPeer);}
function classicRoomControls(){
 const ready=classicReady();root.dataset.classicRoomReady=String(ready);
 $<HTMLButtonElement>('#create').disabled=classicBusy||!!room||active;$<HTMLButtonElement>('#join').disabled=classicBusy||!!room||active;$<HTMLButtonElement>('#classicLeave').disabled=classicBusy||!room;
 if(mode==='online'&&!active){$<HTMLButtonElement>('#start').disabled=!ready||room?.side!=='p1';$('#start').textContent=!ready?'Waiting for opponent':room?.side==='p1'?'Start classic duel':'Waiting for host';$<HTMLButtonElement>('#reset').disabled=true;}
}
function classicLost(message:string){classicConnected=false;classicVerifiedAt=0;classicPeer='';classicRound='';$('#roomState').textContent=message;if(mode==='online'&&active){stopOfflineBattle();$('#log').textContent=message;}classicRoomControls();}
async function clearClassicRoom(){classicRevision++;lifecycle.clearRepeat();const old=channel;channel=null;room=null;classicChecking=false;classicSubscribed=false;classicLost('Classic dojo closed. No rewards.');if(old)await releaseGameRealtimeChannel(old).catch(()=>undefined);}
async function enterClassic(op:'create'|'join'){
 if(classicBusy||room||active||mode!=='online'||disposed)return;const owner=getAuthSnapshot().user?.id;if(!owner||owner!==user?.id){$('#roomState').textContent='Tap In required.';return;}
 classicBusy=true;classicRoomControls();const rev=++classicRevision;
 try{
  const code=$<HTMLInputElement>('#roomCode').value.trim().toUpperCase();if(op==='join'&&!/^[A-Z0-9]{4,8}$/.test(code))throw Error('Enter a valid room code');
  const result=op==='create'?await createGameRoom(GAME_SLUG,{maxPlayers:2,roomType:'private',metadata:{contract:CLASSIC_CONTRACT}}):await joinGameRoom(GAME_SLUG,code,{metadata:{contract:CLASSIC_CONTRACT}});
  if(disposed||rev!==classicRevision||mode!=='online'||getAuthSnapshot().user?.id!==owner)return;
  const r=result.room;if(r.room_type!=='private'||r.max_players!==2||(r.metadata as any)?.contract!==CLASSIC_CONTRACT||!['waiting','open','active'].includes(String(r.status))||typeof r.host_user_id!=='string'){await leaveGameRoom(GAME_SLUG);throw Error('Old dojo code. Create a fresh private room.');}
  room={...r,side:r.host_user_id===owner?'p1':'p2'};$<HTMLInputElement>('#roomCode').value=String(r.room_code);connectClassic();
 }catch{if(rev===classicRevision){await clearClassicRoom();$('#roomState').textContent='Dojo unavailable · check code or create a new room.';}}
 finally{classicBusy=false;classicRoomControls();}
}
async function createRoom(){await enterClassic('create');}
async function joinRoom(){await enterClassic('join');}
async function leaveClassic(){if(classicBusy||!room)return;classicBusy=true;classicRoomControls();classicLost('Classic duel abandoned without rewards.');try{await leaveGameRoom(GAME_SLUG);await clearClassicRoom();}catch{$('#roomState').textContent='Could not confirm leave · retry.';}finally{classicBusy=false;classicRoomControls();}}
async function verifyClassic(rev:number,conn:any){
 if(classicChecking||!classicSubscribed||disposed||rev!==classicRevision||channel!==conn||!room)return;classicChecking=true;const rid=room.id,owner=user?.id;
 try{
  const [members,current]=await Promise.all([supabase.from('game_room_members').select('user_id,role,status').eq('room_id',rid).in('status',['active','ready']).in('role',['host','player']).limit(3),supabase.from('game_rooms').select('id,status,max_players,room_type,metadata').eq('id',rid).maybeSingle()]);
  if(disposed||rev!==classicRevision||channel!==conn)return;
  if(members.error||current.error||!current.data||!['open','waiting','active'].includes(String(current.data.status))||current.data.max_players!==2||current.data.room_type!=='private'||(current.data.metadata as any)?.contract!==CLASSIC_CONTRACT||getAuthSnapshot().user?.id!==owner){classicLost('Dojo membership unavailable.');return;}
  const players=new Set((members.data??[]).map(m=>m.user_id).filter((id):id is string=>typeof id==='string')),present=Object.keys(conn.presenceState());
  const peer=[...players].find(id=>id!==owner);if(players.size!==2||!players.has(owner)||!peer||!present.includes(owner)||!present.includes(peer)){classicLost('Waiting for one authorized friend…');return;}
  if(classicConnected&&classicPeer!==peer)classicLost('Opponent changed · duel abandoned.');
  classicPeer=peer;classicConnected=true;classicVerifiedAt=Date.now();$('#roomState').textContent='AUTHORIZED FRIEND CONNECTED · UNRANKED CLASSIC';classicRoomControls();
 }catch{if(rev===classicRevision)classicLost('Dojo membership unavailable.');}finally{if(rev===classicRevision)classicChecking=false;}
}
function connectClassic(){
 const rev=++classicRevision;classicLost('Waiting for one authorized friend…');
 const conn=trackGameRealtimeChannel(supabase.channel('samurai-classic:'+room.id,{config:{broadcast:{self:false},presence:{key:user.id}}}));channel=conn;
 conn.on('presence',{event:'sync'},()=>{if(rev!==classicRevision)return;if(classicConnected&&!Object.keys(conn.presenceState()).includes(classicPeer))classicLost('Friend disconnected · duel abandoned without rewards.');void verifyClassic(rev,conn);})
 .on('broadcast',{event:'classic-action'},({payload})=>{
  if(rev!==classicRevision||mode!=='online'||!classicReady()||payload?.id!==classicPeer||payload?.room!==room.id||payload?.contract!==CLASSIC_CONTRACT||typeof payload?.round!=='string'||!/^[-0-9a-f]{36}$/i.test(payload.round)||!Number.isSafeInteger(payload.sequence)||payload.sequence<1)return;
  if(payload.action==='start'&&room.side==='p2'&&!active&&payload.sequence===1){classicRound=payload.round;classicRemoteSequence=1;classicSequence=0;classicRemoteStart=true;try{start();}finally{classicRemoteStart=false;}return;}
  if(!active||payload.round!==classicRound||payload.sequence<=classicRemoteSequence||!(classicActions as readonly string[]).includes(payload.action))return;classicRemoteSequence=payload.sequence;classicAction(2,payload.action,true);
 }).subscribe(async status=>{if(disposed||rev!==classicRevision)return;if(status==='SUBSCRIBED'){try{const ack=await conn.track({ready:true,contract:CLASSIC_CONTRACT});if(rev!==classicRevision)return;if(ack!=='ok')throw Error('Presence unavailable');classicSubscribed=true;await verifyClassic(rev,conn);if(rev!==classicRevision)return;lifecycle.repeat(()=>void verifyClassic(rev,conn),750);}catch{classicLost('Dojo connection unavailable.');}}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){classicSubscribed=false;lifecycle.clearRepeat();classicLost('Dojo connection lost · no rewards.');}});
}
async function sendMove(kind:string){
 if(!classicReady()||!classicRound)return;const conn=channel,rev=classicRevision;
 try{const status=await conn.send({type:'broadcast',event:'classic-action',payload:{id:user.id,room:room.id,contract:CLASSIC_CONTRACT,round:classicRound,sequence:++classicSequence,action:kind}});if(rev===classicRevision&&status!=='ok')classicLost('Move connection lost · no rewards.');}catch{if(rev===classicRevision)classicLost('Move connection lost · no rewards.');}
}
root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>{
 const fire=()=>command(0,b.dataset.action??'quick');
 let lastTouch=-Infinity;
 b.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||!active||!isArcadeCombat())return;
  e.preventDefault();lastTouch=performance.now();
  // Touch activates on contact; keyboard and assistive activation still use click.
  fire();
 },{signal});
 // Touch can synthesize a detail=0 click. It is still the same input,
 // not a second attack. Standalone keyboard/assistive clicks remain valid.
 b.onclick=()=>{if(performance.now()-lastTouch>650)fire();};
});
const dashButton=root.querySelector<HTMLButtonElement>('[data-action=dash]')!;
dashButton.hidden=!isArcadeCombat();
function updateBladeLabel(){paintComboRoute();}
function updateAccuracyControls(){$('#accuracyControls').hidden=!accuracyDrill();}
$<HTMLSelectElement>('#bossDrill').addEventListener('change',()=>{updateBladeLabel();updateAccuracyControls();},{signal});
$('#start').onclick=()=>{if(competitive.open())return;if(mode==='match'&&pixel?.seat==='guest'&&matchFinished&&!active&&matchInputReady()){guestRematch=!guestRematch;readyBuildStamp=matchBuildStamp();pixelControls();sendPixel(performance.now(),true);return;}if(roundBreak)beginNextAscendantRound();else start();};
$('#quickAscendant').onclick=()=>{
 if(active||mode!=='solo')return;
 const choose=$<HTMLSelectElement>('#mode');
 choose.value='ascendant';choose.dispatchEvent(new Event('change',{bubbles:true}));start();
};
function chooseHavoc(){
 const choose=$<HTMLSelectElement>('#difficulty');
 if(!havocSolo()){choose.value=String(HAVOC_DIFFICULTY);choose.dispatchEvent(new Event('change',{bubbles:true}));}
}
$('#quickHavoc').onclick=()=>{
 if(active||mode!=='solo')return;
 chooseHavoc();start();
};
$('#quickPrivate').onclick=()=>{
 if(active||mode!=='solo')return;
 const select=$<HTMLSelectElement>('#mode');select.value='match';select.dispatchEvent(new Event('change',{bubbles:true}));
 guideGo($('#pixelFighter'));
};
$('#bringToPrivate').onclick=()=>{
 if(active||!soloLoadoutMode()||discipline==='none'||pixel||pixelBusy)return;
 const build:PixelBuild={school:discipline,skills:affinity.skills,slot:equippedSkill};
 if(!validSchoolLoadout('private',build))return;
 leaveHavoc();
 $('#quickPrivate').click();
 if(mode!=='match')return;
 pixelBuild=build;rememberPrivateLoadout();paintPixelBuild();
 $('#privateLoadoutStatus').textContent=disciplines[build.school as Discipline].label+' powers copied. Save to keep this private setup.';
 guideGo($('#pixelSchool'));
};
$('#havocLoadout').onclick=()=>{
 if(active||mode!=='solo')return;
 chooseHavoc();
 $<HTMLDetailsElement>('#disciplineBranch').open=true;
 guideGo($('#discipline'));
};

$<HTMLSelectElement>('#pixelFighter').onchange=e=>{
 const next=(e.target as HTMLSelectElement).value;
 if(active||!isPixelFighter(next)){paintPixelPick();return;}
 pixelPick=next;pixelPickChosen=true;if(!isForgeWireId(next)){pixelForgeAlias='';$<HTMLSelectElement>('#pixelSavedFighter').value='';loadPrivateForge(pixelProfile(next));}if(next.startsWith('element:')){const school=next.slice(8);if(validPixelBuild(school,0))switchPrivateSchool(school);}paintPixelPick();paintPixelBuild();if(pixel?.seat==='host')setMatchRoster(pixelPick,peerPick??'rival');
};
$<HTMLSelectElement>('#pixelSchool').onchange=e=>{const school=(e.target as HTMLSelectElement).value;if(!active&&validPixelBuild(school,0)){switchPrivateSchool(school);paintPixelBuild();}};
$<HTMLSelectElement>('#pixelSkillSlot').onchange=e=>{
 if(active||pixelBuild.school==='none')return;
 const slot=Number((e.target as HTMLSelectElement).value);
 if(slot===-1||unlockedActiveSkill(pixelBuild.school,pixelBuild.skills,slot)){pixelBuild={...pixelBuild,slot};paintPixelBuild();}
};
$('#copyHavocLoadout').onclick=()=>{
 if(active||pixelBuild.school==='none')return;
 const shared=availableHavocLoadout(pixelBuild.school);
 if(!shared)return;
 pixelBuild={school:pixelBuild.school,...shared.build};rememberPrivateLoadout();paintPixelBuild();
 $('#privateLoadoutStatus').textContent=(shared.earned?'Earned Havoc build':'Havoc build')+' equipped for this duel. Save to keep it on this device.';
};
$('#savePrivateLoadout').onclick=()=>{
 if(active||pixelBuild.school==='none')return;
 $('#privateLoadoutStatus').textContent=saveSchoolLoadout(localStorage,'private',pixelBuild.school,pixelBuild)?'Saved '+disciplines[pixelBuild.school].label+' setup on this device.':'Could not save on this device.';
};
$('#pixelAllSkills').onclick=()=>{if(!active&&pixelBuild.school!=='none'){pixelBuild={...pixelBuild,skills:1023};paintPixelBuild();}};
$('#pixelClearSkills').onclick=()=>{if(!active){pixelBuild={...pixelBuild,skills:0,slot:-1};paintPixelBuild();}};
for(const b of root.querySelectorAll<HTMLButtonElement>('[data-pixel-node]'))b.onclick=()=>{
 if(active||pixelBuild.school==='none')return;const i=Number(b.dataset.pixelNode);let mask=pixelBuild.skills;
 if(treeComplete(mask,i)){mask&=~(1<<i);for(let n=0;n<10;n++)if(mask&(1<<n)&&treeNeeds[n]!.some(d=>!(mask&(1<<d))))mask&=~(1<<n);}
 else if(treeCanBuy(mask,i))mask|=1<<i;
 if(validPixelBuild(pixelBuild.school,mask))pixelBuild={...pixelBuild,skills:mask,slot:pixelBuild.slot>=0&&treeComplete(mask,pixelBuild.slot)?pixelBuild.slot:-1};paintPixelBuild();
};
for(const id of forgeFieldIds.slice(0,6))$<HTMLInputElement|HTMLSelectElement>('#'+id).onchange=previewPrivateForge;
$<HTMLSelectElement>('#pixelSavedFighter').onchange=e=>{
 if(active)return;const f=roster.find(x=>x.id===(e.target as HTMLSelectElement).value);if(f){loadPrivateForge(f,f.name);equipPrivateForge(f,f.name);}
};
$('#pixelForgeUse').onclick=()=>{if(active)return;const f=privateForgeDraft();equipPrivateForge(f,f.name);};
$('#pixelForgeSave').onclick=()=>{
 if(active)return;const f=privateForgeDraft(),id=crypto.randomUUID(),next=saveFighter(roster,{...f,id});
 if(!next||!writeRoster(next)){$('#pixelForgeStatus').textContent='Local save unavailable or 96 slots are full. You can still equip the fighter for this duel.';return;}
 roster=next;updateRoster();refreshPixelSaved();$<HTMLSelectElement>('#pixelSavedFighter').value=id;equipPrivateForge(f,f.name);$('#pixelForgeStatus').textContent='Saved a copy on this device and equipped for the next duel.';
};
loadPrivateForge(pixelProfile(pixelPick));paintPixelPick();paintPixelBuild();
$('#pixelSpar').onclick=()=>{
 if(mode!=='match'||active||pixel||pixelBusy)return;
 const chosen=pixelProfile(pixelPick),build={...pixelBuild};
 rememberPrivateLoadout();
 const select=$<HTMLSelectElement>('#mode');select.value='training';select.dispatchEvent(new Event('change',{bubbles:true}));
 privatePracticeFighter={...chosen,id:'private-practice',name:pixelForgeAlias||chosen.name,appearance:chosen.appearance??(appearances.includes(chosen.id as Appearance)?chosen.id as Appearance:'original')};
 updateRoster();$<HTMLSelectElement>('#fighterA').value=privatePracticeFighter.id;
 const school=$<HTMLSelectElement>('#discipline');school.value=build.school;school.dispatchEvent(new Event('change',{bubbles:true}));
 if(build.school!=='none'){affinity.skills=build.skills;equippedSkill=build.slot;selectedSkill=Math.max(0,build.slot);}
 $<HTMLInputElement>('#sparring').checked=true;$<HTMLSelectElement>('#bossDrill').value='none';
 updateDiscipline();updateNames();start();
};
$('#pixelFind').onclick=()=>void enterPixel('matchmake');$('#quickResume').onclick=$('#pixelResumeSaved').onclick=()=>void resumeSavedMatch();$('#pixelDiscardSaved').onclick=()=>void discardSavedMatch();$('#pixelCreate').onclick=()=>void enterPixel('create');$('#pixelJoin').onclick=()=>void enterPixel('join');$('#pixelLeave').onclick=()=>closePixel();$('#pixelReconnect').onclick=()=>void reconnectPixel();
$('#pixelTapIn').onclick=e=>{const field=$<HTMLInputElement>('#pixelCode');if(/^[A-Fa-f0-9]{12}$/.test(field.value)&&!rememberSamuraiInviteForSignIn(field.value)){e.preventDefault();field.focus();field.select();pixelText('Browser could not save this invite. Copy the code before signing in.');}};
$('#shareGame').onclick=()=>void shareSamurai('game').then(r=>{if(!disposed)showSamuraiShareResult(r,$('#samuraiShareStatus'),$<HTMLInputElement>('#samuraiShareManual'));});
$('#pixelShareInvite').onclick=()=>{
 const transport=pixel;if(!transport||transport.seat!=='host'||matchSource!=='private'||active||pixelBusy)return;
 void shareSamurai('invite',transport.code).then(r=>{if(!disposed&&pixel===transport&&!active)showSamuraiShareResult(r,$('#pixelStatus'),$<HTMLInputElement>('#pixelShareManual'));});
};
$('#pixelCopy').onclick=async()=>{
 if(!pixel||matchSource!=='private'||active)return;
 const code=$<HTMLInputElement>('#pixelCode');
 try{await navigator.clipboard.writeText(pixel.code);pixelText('Invite code copied. Share it with your opponent.');}
 catch{code.focus();code.select();pixelText('Select and copy the invite code above.');}
};
for(const b of root.querySelectorAll<HTMLButtonElement>('[data-dojo-mode]'))b.onclick=()=>{
 const choice=$<HTMLSelectElement>('#mode');if(choice.disabled||choice.value===b.dataset.dojoMode)return;
 choice.value=b.dataset.dojoMode!;choice.dispatchEvent(new Event('change',{bubbles:true}));
 if(choice.value==='match')guideGo($('#pixelFighter'));
};
function paintDojoModes(){
 root.dataset.dojoMode=mode;$('#samuraiScores').hidden=mode==='match';
 for(const b of root.querySelectorAll<HTMLButtonElement>('[data-dojo-mode]'))b.setAttribute('aria-pressed',String(b.dataset.dojoMode===mode));
 $('#difficultyFields').hidden=mode==='match'||mode==='online'||mode==='local';
 if(mode==='match')$('#pixelStartSlot').append($('#start'));else {$('#dojoActions').prepend($('#start'));if(!active)$('#start').textContent=mode==='solo'&&!havocSolo()?'Classic fight':'Start fight';}
}
$('#reset').onclick=()=>{
 if(active){active=false;clearInterval(clock);lifecycle.clearFrame();}
 start();
};
$('#havocPause').onclick=pauseHavoc;$('#havocResume').onclick=resumeHavoc;
$('#havocRematch').onclick=()=>{if(root.hasAttribute('data-havoc-screen'))$('#reset').click();};
$('#havocExit').onclick=leaveHavoc;$('#battleSetup').onclick=openBattleSetup;$('#battleSetupBack').onclick=backBattleSetup;$('#battleChangeBuild').onclick=changeBattleBuild;
$('#create').onclick=()=>void createRoom();
$('#join').onclick=()=>void joinRoom();$('#classicLeave').onclick=()=>void leaveClassic();
const joystick=$('#stick');
const stickMotion=$('#stickMotion');
function paintStickMotion(intent:string){
 const control=$('#stick');
 if((control.dataset.motion??'')!==intent)control.dataset.motion=intent;
 const label=intent==='forward'?'MOVE RIGHT':intent==='back'?'MOVE LEFT':intent==='dash'?'DASH':
  intent==='jump'?'JUMP':intent==='crouch'?'CROUCH':isArcadeCombat()?'2× EDGE TO DASH':'MOVE';
 if($('#stickMotion').textContent!==label)$('#stickMotion').textContent=label;
}
function drive(e:PointerEvent){
 const b=joystick.getBoundingClientRect(),dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
 const sample=readTouchStick(dx,dy,b.width,stickIntent,isArcadeCombat());
 stickX=sample.x;stickDown=sample.down;stickIntent=sample.intent;
 if(stickTapDir&&(sample.intent!=='move'||Math.sign(stickX)!==stickTapDir||Math.abs(stickX)<.65))stickTapDir=0;
 paintStickMotion(sample.intent==='move'?(stickX>.1?'forward':stickX<-.1?'back':''):sample.intent);
 const radius=b.width*.23,travel=Math.hypot(dx,dy),scale=travel>radius?radius/travel:1;
 joystick.style.setProperty('--dx',dx*scale+'px');joystick.style.setProperty('--dy',dy*scale+'px');
 if(sample.intent!=='jump')stickJumpUntil=0;
 if(sample.jump){
  if(!isArcadeCombat()||mode==='match'){command(0,'jump');return;}
  if(bladeBind||!active||nextWaveAt)return;
  if(touchJumpReady(fighters[0]))jump(fighters[0]);
  else stickJumpUntil=tick+TOUCH_JUMP_BUFFER_MS;
 }
}
joystick.addEventListener('pointerdown',e=>{
 if(havocPaused||!active||roundBreak||mode==='online'||stickId!==null||e.button!==0)return;
 const oldTap=lastEdgeTap;lastEdgeTap=null;
 stickId=e.pointerId;joystick.setPointerCapture(e.pointerId);drive(e);
 if(e.pointerType!=='touch'||!isArcadeCombat()||bladeBind||nextWaveAt||stickIntent!=='move'||Math.abs(stickX)<.78)return;
 const dir=Math.sign(stickX);
 if(oldTap&&oldTap.dir===dir&&tick-oldTap.at<=STICK_DOUBLE_WINDOW){
  const f=fighters[0],before=f.dash;
  command(0,'dash');if(f.dash!==before||mode==='match'&&pixel?.seat==='guest')paintStickMotion('dash');
  return;
 }
 stickTapAt=tick;stickTapDir=dir;
},{signal});
joystick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)drive(e);},{signal});
joystick.addEventListener('pointerup',e=>{
 if(e.pointerId!==stickId)return;
 const dir=stickTapDir;
 const short=dir&&tick-stickTapAt<=STICK_TAP_MAX;
 releaseStick();if(short)lastEdgeTap={at:tick,dir};
},{signal});
for(const type of ['pointercancel','lostpointercapture'])joystick.addEventListener(type,e=>{if((e as PointerEvent).pointerId===stickId)releaseStick();},{signal});
($<HTMLSelectElement>('#mode')).onchange=e=>{
 if(active||classicBusy){(e.target as HTMLSelectElement).value=mode;return;}if(mode==='online'&&(e.target as HTMLSelectElement).value!=='online'&&room)void leaveClassic();rememberSoloLoadout();if(mode==='match')rememberPrivateLoadout();
 if(mode==='training'&&(e.target as HTMLSelectElement).value!=='training'){privatePracticeFighter=null;$<HTMLSelectElement>('#fighterA').querySelector('option[value=private-practice]')?.remove();}
 if(mode==='match'&&(e.target as HTMLSelectElement).value!=='match')closePixel(!pixel&&!pixelBusy);
 if(mode==='training'||(e.target as HTMLSelectElement).value==='training'){equippedSkill=-1;selectedSkill=0;affinity=freshAffinity();}else if(havocSolo())affinity=freshAffinity();
 mode=(e.target as HTMLSelectElement).value as Mode;if(mode!=='solo'){havocTrial=false;$<HTMLInputElement>('#havocTrial').checked=false;}paintDojoModes();
 duelSeries=freshAscendantSeries();rushCharge=0;paintSeries();paintComboRoute();
 const difficultyChoice=$<HTMLSelectElement>('#difficulty');
 const masterChoice=difficultyChoice.querySelector<HTMLOptionElement>('option[value="4"]')!;masterChoice.disabled=mode!=='solo';
 difficultyChoice.querySelector<HTMLOptionElement>('option[value="'+HAVOC_DIFFICULTY+'"]')!.disabled=mode!=='solo';
 if(masterChoice.disabled&&(difficulty===MASTER_RIVAL_DIFFICULTY||difficulty===HAVOC_DIFFICULTY)){difficulty=2;difficultyChoice.value='2';}
 $('#quickAscendant').hidden=mode!=='solo';$('#quickHavoc').hidden=mode!=='solo';$('#quickPrivate').hidden=mode!=='solo';stickMotion.hidden=mode==='online';paintStickMotion('');
 $('#pixelMatch').hidden=mode!=='match';dashButton.hidden=!isArcadeCombat();
 chooseBoss(null);$<HTMLSelectElement>('#bossDrill').disabled=false;if(mode==='rush')resetRushBuild();if(ascendant()){resetAscendantBuild();restoreSoloLoadout();}else if(havocSolo()){resetHavocBuild();restoreSoloLoadout();}clearEclipse();resetDiscipline();updateDiscipline();pendingRelic=0;relicFrameAsleep=false;updateRelics();paintRush();
 if(mode==='match'){requestCareerSync();initializePrivateLoadout();lastPixelBuildPaint='';cue('Private match · Unranked');pixelControls();}
 else{$<HTMLButtonElement>('#start').disabled=false;$<HTMLButtonElement>('#reset').disabled=false;}
 $('#enemyName').textContent=mode==='local'?'Player Two':mode==='online'?'Online Rival':'Shadow Rival';
 $('#onlineDojo').hidden=mode!=='online';joystick.hidden=mode==='online';$('#rosterCard').hidden=mode==='online'||mode==='match';$('#practiceLab').hidden=mode!=='training';$('#chaosRecord').hidden=mode!=='chaos';if(mode==='chaos')recordLine();
 for(const kind of ['flight','low-strike','low-kick'])root.querySelector<HTMLButtonElement>('[data-action='+kind+']')!.hidden=mode==='online';
 updateBladeLabel();updateAccuracyControls();updateNames();
 $('#modeHint').textContent=mode==='local'?'P1: A/D move, W jump, S crouch, J/K/U/O attacks. P2: ←/→ move, ↑ jump, ↓ crouch, 1/2/6/7 attacks, 3 Guard, 4 Aura, 5 Flight, 8 Dash.':ascendant()?'Unranked best of three. Two minutes per round. Spend three points before fighting.': 'Fight a rival who can close distance and defend.';
 if(mode==='online'){classicRoomControls();if(!room)cue('Create or join the classic dojo first');}else if(mode!=='match')cue(mode==='training'?'Training · no XP':mode==='chaos'?'Ready for Chaos Run':mode==='rush'?'Boss Rush · prepare two skills':ascendant()?'Ascendant Duel · prepare three skills':'Ready for the dojo');
};
($<HTMLSelectElement>('#difficulty')).onchange=e=>{
 const select=e.target as HTMLSelectElement;
 if(active)return;rememberSoloLoadout();
 const wasHavoc=havocSolo();
 const value=Number(select.value);difficulty=(value===MASTER_RIVAL_DIFFICULTY||value===HAVOC_DIFFICULTY)&&mode!=='solo'?2:value;
 select.value=String(difficulty);
 $('#start').textContent=havocSolo()?'Start Havoc fight':'Classic fight';
 if(wasHavoc&&!havocSolo())affinity=freshAffinity();
 if(!wasHavoc&&havocSolo())resetHavocBuild();
 if(havocSolo()&&discipline==='none'){
  discipline='fire';
  $<HTMLSelectElement>('#discipline').value='fire';
 }
 if(!wasHavoc&&havocSolo()){restoreSoloLoadout();requestCareerSync();}
 updateDiscipline();
 if(havocSolo())$('#modeHint').textContent='Best of three · 150 seconds per round · faster rival, air dash, and opening Aura. Unranked.';
 else if(masterRival())$('#modeHint').textContent='Master feints, launches and follows into the air. Guard while launched for a once-per-round Aura Break (24 Aura).';
 else if(mode==='solo')$('#modeHint').textContent='Fight a rival who can close distance and defend.';
};
const commands:Record<string,string>={j:'quick',k:'heavy',u:'low-strike',o:'low-kick',l:'guard',i:'special',p:'technique',t:'throw',y:'ultimate',b:'awaken',g:'flight',w:'jump',shift:'dash',' ':'jump'};
const other:Record<string,string>={'1':'quick','2':'heavy','3':'guard','4':'special','5':'flight','6':'low-strike','7':'low-kick','8':'dash',arrowup:'jump'};
addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('#skillDeck').hidden){e.preventDefault();closeSkillDeck();return;}
 if(e.key==='Escape'&&cockpitMode()&&active&&!guide.open&&!roundBreak){e.preventDefault();if(havocPaused)resumeHavoc();else pauseHavoc();return;}
 if(havocPaused||!active||guide.open||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
 if(e.target instanceof HTMLElement&&(e.target.closest('input,select,textarea,[contenteditable]')||e.key===' '&&e.target.closest('button')))return;
 const key=e.key.toLowerCase();
 if(!$('#skillDeckOpen').hidden&&!e.repeat){
  if(key==='c'){e.preventDefault();$('#skillDeckOpen').click();return;}
  if(key==='f'){e.preventDefault();if(!$('#skillDeck').hidden&&skillDeckKind==='fusion')closeSkillDeck();else openSkillDeck('fusion');return;}
  if(!$('#skillDeck').hidden&&skillDeckKind==='fusion'&&/^[0-9]$/.test(key)){
   e.preventDefault();const school=localFusionSchool();if(school==='none')return;
   const catalyst=fusionChoices(school)[Number(key)-1];if(catalyst){fusionCursor=catalyst;closeSkillDeck();command(0,FUSION_ACTIONS[FUSION_SCHOOLS.indexOf(catalyst)]!);}return;
  }
  if(!$('#skillDeck').hidden&&skillDeckKind==='tree'&&/^[0-9]$/.test(key)){
   e.preventDefault();const i=key==='0'?9:Number(key)-1;
   const node=$<HTMLButtonElement>('[data-career-node="'+i+'"]');if(!node.disabled)node.click();return;
  }
  if(key==='['||key===']'){e.preventDefault();command(0,key===']'?'skill-next':'skill-prev');return;}
  if(/^[0-9]$/.test(key)&&mode!=='local'){e.preventDefault();closeSkillDeck();command(0,SKILL_CAST_ACTIONS[key==='0'?10:Number(key)]!);return;}
 }
 if(['a','d','s','arrowleft','arrowright','arrowdown'].includes(key)){e.preventDefault();held.add(key);return}
 const action=mode==='local'&&other[key]?other[key]:commands[key]??(mode==='solo'&&key==='arrowup'?'jump':undefined);
 if(action){e.preventDefault();if(!e.repeat)command(mode==='local'&&other[key]?1:0,action);}
},{signal});
addEventListener('keyup',e=>held.delete(e.key.toLowerCase()),{signal});
const loseFocus=()=>{last=0;localNetActions=[];held.clear();pads[0]=pads[1]=null;const f=fighters[0];if(f.pending){delete f.pending.buffered;delete f.pending.bufferedSweep;}clearPowerBuffer(f);f.phantomUntil=0;f.queue=null;paintBufferedStrike(f);releaseStick();};
addEventListener('blur',loseFocus,{signal});document.addEventListener('visibilitychange',()=>{loseFocus();if(mode==='match'&&pixel){localAway=document.hidden;if(localAway){saveMatchRecovery();}else{clearSavedRecovery();sendPixel(performance.now(),true);}pixelControls();return;}if(document.hidden&&cockpitMode())pauseHavoc();},{signal});
for(const id of ['fighterA','fighterB'])$<HTMLSelectElement>('#'+id).onchange=updateNames;
for(const b of root.querySelectorAll<HTMLButtonElement>('[data-family-fighter]')){const f=finder(b.dataset.familyFighter!);if(f)paintFighterPortrait(b.querySelector('canvas')!,f);b.onclick=()=>{if(b.disabled||mode==='match'||mode==='online'||active&&mode!=='training')return;const a=$<HTMLSelectElement>('#fighterA');a.value=b.dataset.familyFighter!;a.dispatchEvent(new Event('change',{bubbles:true}));};}
$<HTMLSelectElement>('#editFighter').onchange=editing;
for(const id of ['fightStyle','fightPalette','fightForm','fightAppearance','fightSkinTone'])$<HTMLSelectElement>('#'+id).onchange=previewForge;
$('#saveFighter').onclick=()=>{
 if(active){$('#forgeStatus').textContent='Finish the current fight before editing.';return;}
 const id=$<HTMLSelectElement>('#editFighter').value||crypto.randomUUID();
 const next=saveFighter(roster,{id,name:$<HTMLInputElement>('#fighterName').value,style:$<HTMLSelectElement>('#fightStyle').value,palette:$<HTMLSelectElement>('#fightPalette').value,form:$<HTMLSelectElement>('#fightForm').value,appearance:$<HTMLSelectElement>('#fightAppearance').value,skinTone:$<HTMLSelectElement>('#fightSkinTone').value});
 if(!next||!writeRoster(next)){$('#forgeStatus').textContent='Name required. Up to 96 fighter slots fit on this device.';return;}
 roster=next;updateRoster();$<HTMLSelectElement>('#editFighter').value=id;
 $<HTMLSelectElement>('#fighterA').value=id;editing();updateNames();$('#forgeStatus').textContent='Fighter saved on this device.';
};
$('#removeFighter').onclick=()=>{
 const id=$<HTMLSelectElement>('#editFighter').value;
 if(!id||active)return;
 const next=roster.filter(f=>f.id!==id);if(!writeRoster(next))return;
 roster=next;updateRoster();editing();$('#forgeStatus').textContent='Fighter removed from this device.';
};
for(const button of root.querySelectorAll<HTMLButtonElement>('[data-perk]'))button.onclick=()=>{
 if(active)return;
 perk=button.dataset.perk as TrialPerk;
 root.querySelectorAll<HTMLButtonElement>('[data-perk]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));
 const hints={none:'Standard abilities.',burst:'Longer dash in Training.',flight:'Longer air time in Training.',focus:'Hits charge Aura faster in Training.'};
 $('#practiceHint').textContent=hints[perk]+' No scores or XP.';
};
$<HTMLSelectElement>('#discipline').onchange=e=>{
 if(active||!canDiscipline())return;
 const value=(e.target as HTMLSelectElement).value;
 if(careerMode()&&Object.hasOwn(disciplines,value)&&!careerCanSelect(careerNow(),value as Discipline)){(e.target as HTMLSelectElement).value=discipline;cue('Master your current school first');return;}
 rememberSoloLoadout();equippedSkill=-1;discipline=Object.hasOwn(disciplines,value)?value as Discipline:'none';if(mode==='rush')resetRushBuild();else if(ascendant())resetAscendantBuild();else if(havocSolo())resetHavocBuild();else affinity=freshAffinity();selectedSkill=0;restoreSoloLoadout();updateDiscipline();
};
for(const kind of ['solo','private'] as const){
 $('#'+kind+'AccountSave').onclick=()=>void accountAction(kind,'save');
 $('#'+kind+'AccountLoad').onclick=()=>void accountAction(kind,'load');
}
$('#saveSoloLoadout').onclick=()=>{
 const key=soloLoadoutMode();if(!key||discipline==='none'||artSelectionLocked())return;
 if(careerMode()){$('#soloLoadoutStatus').textContent=persistCareerEquip()?careerCloudLabel():'Could not save career equipment. Try again.';requestCareerSync();return;}
 rememberSchoolDraft(key,discipline,{skills:affinity.skills,slot:equippedSkill});
 $('#soloLoadoutStatus').textContent=saveSchoolLoadout(localStorage,key,discipline,{skills:affinity.skills,slot:equippedSkill})?'Saved '+disciplines[discipline].label+' setup on this device.':'Could not save on this device.';
};
$<HTMLSelectElement>('#activeSkillSlot').onchange=e=>{
 if(discipline==='none'||artSelectionLocked())return;
 const slot=Number((e.target as HTMLSelectElement).value);
 if(slot===-1||unlockedActiveSkill(discipline,affinity.skills,slot)){equippedSkill=slot;persistCareerEquip();updateDiscipline();cue('Equipped '+selectedTechnique(discipline).name);}
};
$('#careerSync').onclick=()=>requestCareerSync();
addEventListener('online',requestCareerSync,{signal});
$('#havocTrial').onchange=()=>{if(active||!havocSolo())return;havocTrial=$<HTMLInputElement>('#havocTrial').checked;resetHavocBuild();restoreSoloLoadout();updateDiscipline();cue(havocTrial?'Free training · no career points':'Havoc career · earn powers in battle');};
$('#masterHavocSkills').onclick=()=>{
 if(discipline==='none'||!(havocSolo()&&havocTrial&&!active||mode==='training'))return;
 for(let i=0;i<10;i++)spendAffinity(affinity,i,mode==='training');
 updateDiscipline();cue('All available elemental skills learned');
};
$('#fillAura').onclick=()=>{if(active&&mode==='training'&&discipline!=='none'){energy1=100;paint();cue('Practice Aura ready');}};
root.querySelectorAll<HTMLButtonElement>('[data-skill]').forEach(button=>button.onclick=()=>{
 if(!canDiscipline()||discipline==='none')return;
 selectedSkill=Number(button.dataset.skill);updateDiscipline();
 $('#skillInspector').scrollIntoView({block:'nearest',behavior:'auto'});
});
$('#skillBackToTree').onclick=()=>$('#disciplinePoints').scrollIntoView({block:'start',behavior:'auto'});
$('#equipInspectedSkill').onclick=()=>{
 if(discipline==='none'||artSelectionLocked()||!unlockedActiveSkill(discipline,affinity.skills,selectedSkill))return;
 equippedSkill=selectedSkill;persistCareerEquip();updateDiscipline();cue('Equipped '+selectedTechnique(discipline).name);
};
$('#learnSkill').onclick=()=>{
 if(!canLearnSkill(selectedSkill)||discipline==='none'||!spendActiveSkill(selectedSkill))return;
 updateDiscipline();cue(skillTrees[discipline][selectedSkill]!.name+' learned');
};
$('#resetSkills').onclick=()=>{
 if(havocSolo()&&havocTrial&&!active&&discipline!=='none'&&affinity.skills){resetHavocBuild();updateDiscipline();cue('Havoc tree reset · ten points available');return;}
 if(ascendant()&&!active&&discipline!=='none'&&affinity.skills){resetAscendantBuild();updateDiscipline();cue('Duel build reset · three points available');return;}
 if(mode!=='training'||discipline==='none'||pulses.length||!affinity.skills)return;
 affinity=freshAffinity();selectedSkill=0;updateDiscipline();cue('Practice skills cleared');
};
const fightAudio=createFightAudio(),fightSound=$<HTMLInputElement>('#fightSound');
const SOUND_SETTING='rb-samurai-combat-sound';
fightSound.checked=readNumber(SOUND_SETTING)===1;
fightAudio.setEnabled(fightSound.checked);
fightSound.onchange=e=>{
 fightAudio.setEnabled(fightSound.checked);
 try{localStorage.setItem(SOUND_SETTING,fightSound.checked?'1':'0');}catch{/* Private browsing can disallow storage. */}
 if(e.isTrusted&&fightSound.checked){fightAudio.unlock();fightAudio.play('guard');}
};
function unlockFightAudio(e:Event){if(e.isTrusted)fightAudio.unlock();}
for(const name of ['pointerup','click'])root.addEventListener(name,unlockFightAudio,{signal,capture:true});
addEventListener('keydown',unlockFightAudio,{signal});
document.addEventListener('visibilitychange',()=>{if(document.hidden)fightAudio.silence();},{signal});
const guide=$<HTMLDialogElement>('#samuraiGuide');
const guideNotice=$('#samuraiGuideNotice');
const guideActions=root.querySelectorAll<HTMLButtonElement>('[data-guide-school],[data-guide-mode],[data-guide-drill]');
function guideLocked(){return active||$<HTMLSelectElement>('#mode').disabled;}
let guideOwnPause=false;
$('#samuraiGuideOpen').onclick=()=>{
 const locked=guideLocked();guideNotice.hidden=!locked;
 guideActions.forEach(b=>{b.disabled=locked;});
 if(!guide.open){guideOwnPause=active&&cockpitMode()&&!havocPaused&&!roundBreak;if(guideOwnPause)pauseHavoc();held.clear();pads[0]=pads[1]=null;releaseStick();guide.showModal();guide.scrollTop=0;}
};
$('#samuraiGuideClose').onclick=()=>guide.close();
guide.addEventListener('close',()=>{if(guideOwnPause){guideOwnPause=false;resumeHavoc();}},{signal});
function guideSet(select:HTMLSelectElement,value:string){
 if(select.value===value)return;
 select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));
}
function guideGo(target:HTMLElement){
 guide.close();target.focus({preventScroll:true});target.scrollIntoView({block:'start',behavior:'auto'});
}
for(const button of guideActions)button.onclick=()=>{
 // The fight or a private room may have become active after the guide opened.
 if(guideLocked()){guideNotice.hidden=false;guideActions.forEach(b=>{b.disabled=true;});return;}
 const modes=$<HTMLSelectElement>('#mode'),school=button.dataset.guideSchool;
 if(button.dataset.guideDrill){guideSet(modes,'training');guideSet($<HTMLSelectElement>('#bossDrill'),button.dataset.guideDrill);guideGo($('#start'));return;}
 if(school){
  guideSet(modes,'training');guideSet($<HTMLSelectElement>('#discipline'),school);
  const tree=$<HTMLDetailsElement>('#disciplineBranch');tree.open=true;
  guideGo($('#disciplinePoints'));return;
 }
 const next=button.dataset.guideMode;if(!next)return;
 guideSet(modes,next);
 guideGo(next==='match'?$('#pixelCode'):next==='online'?$('#roomCode'):
  next==='training'||next==='chaos'||next==='rush'||next==='ascendant'?$('#discipline'):$('#start'));
};
root.querySelectorAll<HTMLButtonElement>('[data-relic]').forEach(b=>b.onclick=()=>chooseRelic(b.dataset.relic as Relic));
updateRelics();updateDiscipline();updateRoster();editing();paintDojoModes();refreshSavedRecovery();root.dataset.gameplayActive='false';paint();frameDraw();$('#best').textContent=readNumber('rb-rich-samurai-best').toLocaleString();
function openSharedInvite(){
 const receivedInvite=takeSamuraiInvite(location,history);if(!receivedInvite)return;
 if(active||pixel||pixelBusy){$('#samuraiShareStatus').textContent='Leave your current fight before opening a new invitation.';return;}
 const choice=$<HTMLSelectElement>('#mode');if(mode!=='match'){choice.value='match';choice.dispatchEvent(new Event('change',{bubbles:true}));}
 $<HTMLInputElement>('#pixelCode').value=receivedInvite;pixelText(savedRecovery?'Invite received. Resume or discard the saved fight before joining.':'Invite received. Choose your fighter, then Join invite.');
}
openSharedInvite();addEventListener('hashchange',openSharedInvite,{signal});

(async()=>{const {data:{session}}=await supabase.auth.getSession();if(disposed)return;user=session?.user||null;if(user){const {data:p}=await supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle();if(disposed)return;profile=p;$('#net').textContent='GAMING SYNCED';}await stats();if(!disposed)paint()})();
const battleResize=new ResizeObserver(()=>{if(root.hasAttribute('data-havoc-screen'))readBattleAspect();});battleResize.observe($('.rs-stage'));
let lastCareerScope=careerOwner();
const stopCareerAuth=subscribeAuth(snapshot=>{
 if(disposed||!snapshot.ready)return;
 $('#pixelTapIn').hidden=!!snapshot.user;
 const next=careerOwner();if(next===lastCareerScope)return;
 lastCareerScope=next;if(room||channel){void clearClassicRoom();}competitive.reset();replayCapture=null;replayPanel.close();replayPanel.openIncoming();rankingPanel.reset();$('#replayNotice').textContent=$('#replayLobbyNotice').textContent='';refreshCareer();requestCareerSync();
 if(careerMode()){
  if(active){careerRoundFinished=true;careerRoundOwner=null;stopOfflineBattle();setHavocScreen(false);}
  syncCareer();updateDiscipline();cue('Rich ID changed · career loadout refreshed');
 }
 if(savedRecovery&&next!==savedRecovery.owner)clearSavedRecovery();
 if(mode==='match'){if(pixel&&next!==pixel.ownerId){closePixel();pixelText('Rich ID changed · sign in to recover your own seat.');}lastPixelBuildPaint='';paintPixelBuild();}
});
const cleanup=()=>{if(disposed)return;saveMatchRecovery();stopCareerAuth();battleResize.disconnect();legacyGraph.dispose();closePixel(true);competitive.dispose();replayPanel.dispose();disposed=true;matchEpoch++;active=false;root.dataset.gameplayActive='false';setHavocScreen(false);inputLife.abort();fightAudio.dispose();lifecycle.dispose();clearInterval(clock);if(channel)void releaseGameRealtimeChannel(channel).catch(()=>undefined);channel=null;classicRevision++;};
(window as Window&{__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
addEventListener('pagehide',cleanup,{once:true});addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
