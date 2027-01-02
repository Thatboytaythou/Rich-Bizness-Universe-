import { gamePoster } from '../../features/game-poster';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import { GAMES, GAME_BY_SLUG } from '../../../../../packages/config/src/games';
import '../../styles/gaming-v4.css';

type Row=Record<string,any>;
type Lane='games'|'tournaments'|'missions'|'rooms'|'clips'|'progress';
type Channel=ReturnType<typeof supabase.channel>;
const OWNER='rich-bizness-gaming-v6';
// Newest shipped upgrades first. This shelf does not change the catalog order.
const JUST_UPGRADED=[
 ['rich-court-king','Rooftop court + shot timing'],
 ['portal-dash','Lit tunnel + swipe steering'],
 ['cash-rain-catcher','Skyline stage + drag controls'],
 ['money-road-runner','Money Road at night'],
 ['dj-radio-run','Brighter lanes + touch pads'],
] as const satisfies readonly (readonly [keyof typeof GAME_BY_SLUG,string])[];
// Display copy describes the shipped game, not stale catalog marketing strings.
const GAME_PITCH:Partial<Record<keyof typeof GAME_BY_SLUG,string>>={
 'rich-samurais-son-ninja':'Havoc arena: martial arts, elemental powers, combo chains and rival battles.',
 'aura-shinobi-clash':'Lock auras, tap to overpower your rival and claim three seals.',
 'boss-walk-battle':'Step into the Royal Rumble ring, chain strikes and fight for the crown.',
 'hero-villain-showdown':'Evolution RPG: train a starter, battle creatures and unlock new forms.',
 'portal-dash':'Starfall space combat: pilot ships, blast asteroids and survive waves.',
 'portal-room-rush':'Solve Rift expeditions, phase through traps and explore together in private rooms.',
 'bizness-party-room':'Party Royale: compete on boards, play minigames and team up with friends or AI.',
 'rich-color-clash':'Chroma memory duels: watch colors, repeat patterns and outlast your rivals.',
 'avatar-free-roam':'Explore the Living Universe, link districts and complete missions.',
 'empire-builder':'Imperial Frontiers: develop districts, marshal armies and expand your empire.',
 'golf-green-gold':'Mini Putt Tour: master obstacle-filled courses with precise aim and power.',
 'gym-grind-reps':'Iron Championship: time reps, build form and compete in training challenges.',
 'diamond-bat-flip':'Diamond Elite: bat, field and run the bases through baseball challenges.',
 'cash-rain-catcher':'Golden Tempest: catch treasure, dodge hazards and chain power-ups.',
 'treehouse-ride':'Crown Chaser: race the skyline, boost and blast obstacles.',
 'vault-unlock':'Vault Eclipse: align ciphers, crack sequences and clear security sectors.',
 'rich-court-king':'Crown Takeover: drive the court, time shots and defend against rivals.',
 'rich-spades-royale':'Bid, follow suit and master partnership tricks in Spades Royale.',
 'crown-connect-four':'Classic and Extreme boards: connect four, wield powers and flip gravity.',
 'rich-checkers-elite':'Force captures, chain jumps and outthink tactical AI or opponents.',
 'studio-showdown':'Battle rival artists through rhythm lanes, timing and stage power-ups.',
 'rich-chess':'Play classic chess with tactical rivals or a private match.',
 'smoke-room-cards':'The Emerald Table: play virtual-points 21 with no wagers.',
 'dj-radio-run':'Match rhythm lanes and build streaks in the neon radio studio.',
 'money-road-runner':'Dash through the city, collect cash tokens and dodge obstacles.',
 'market-flip':'Capital Dominion: trade a fictional portfolio and survive market shifts.',
 'smoke-burst-arena':'Cinematic Rock Paper Scissors: master nine techniques and overpower your rival.'
};
const CAPTURE_ORDER=[
 'rich-samurais-son-ninja','crown-connect-four','portal-room-rush','bizness-party-room',
 'rich-court-king','hero-villain-showdown','portal-dash','aura-shinobi-clash',
 'empire-builder','treehouse-ride','golf-green-gold','vault-unlock',
 'gym-grind-reps','diamond-bat-flip','smoke-city-hustle','studio-showdown',
 'cash-rain-catcher','avatar-free-roam','rich-color-clash','boss-walk-battle',
 'rich-checkers-elite','rich-spades-royale','rich-chess','smoke-room-cards','dj-radio-run','money-road-runner','market-flip','smoke-burst-arena'
] as const satisfies readonly (keyof typeof GAME_BY_SLUG)[];
const gamePitch=(row:Row)=>GAME_PITCH[row.slug as keyof typeof GAME_BY_SLUG]||row.description||'Explore this Rich Bizness game world.';
const capture=(slug:unknown)=>{const i=CAPTURE_ORDER.findIndex(s=>s===slug);return i<0?'':`<svg class="gv-capture" aria-hidden="true" viewBox="${i%4*320} ${Math.floor(i/4)*200} 320 200" preserveAspectRatio="xMidYMid slice"><image href="/images/games/arcade-captures.webp" width="1280" height="1400"/></svg>`};
// Curated entry points are based on the game's actual tested mode, rather than
// unverified catalog capability flags. Relays and co-op do not imply ranked rewards.
const FRIEND_MODE:Partial<Record<keyof typeof GAME_BY_SLUG,string>>={
 'rich-chess':'Private chess match','smoke-room-cards':'Private table','dj-radio-run':'Private score relay',
 'money-road-runner':'Private score relay','rich-samurais-son-ninja':'Private combat','aura-shinobi-clash':'Private aura duel',
 'boss-walk-battle':'Private arena','empire-builder':'Private practice','market-flip':'Private market race',
 'vault-unlock':'Co-op vault','portal-room-rush':'Co-op Rift + quick chat','avatar-free-roam':'Co-op expedition',
 'smoke-city-hustle':'Private crew','rich-court-king':'Private court duel','diamond-bat-flip':'Private score relay',
 'golf-green-gold':'Private putt duel','bizness-party-room':'Private parties','rich-color-clash':'Private color match',
 'rich-spades-royale':'Private table','rich-checkers-elite':'Private checkers match','crown-connect-four':'Private duel + spectators'
};
const friendMode=(row:Row)=>FRIEND_MODE[row.slug as keyof typeof GAME_BY_SLUG]||'';
const laneNames:Lane[]=['games','tournaments','missions','rooms','clips','progress'];
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[c]??c));
const compact=(v:unknown)=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(Number(v??0));
const money=(v:unknown)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(v??0)/100);
const label=(v:unknown)=>String(v||'elite').replace(/[_-]+/g,' ').toUpperCase();
const sameOrigin=(v:unknown,fallback='/gaming.html')=>{try{const u=new URL(String(v||fallback),location.origin);return u.origin===location.origin?`${u.pathname}${u.search}${u.hash}`:fallback}catch{return fallback}};
const visual=(row:Row)=>{const identity=row.visual??row.metadata?.visual_identity??{};const symbol=identity.symbol||({strategy:'♛',fighting:'⚔',sports:'🏆',rpg:'◆',party:'♣',arcade:'◈'} as Row)[row.game_type]||'◈';const tone=(value:unknown,fallback:string)=>/^#[0-9a-f]{6}$/i.test(String(value))?String(value):fallback;
 const a=tone(identity.tone_a,'#31ff63'),b=tone(identity.tone_b,'#061008');
 const raw=String(row.cover_url||row.thumbnail_url||row.banner_url||'');
 const image=/^(?:https:\/\/|\/(?!\/))[^'"\\\r\n]+$/i.test(raw)?raw:'';return `<div class="gv-visual ${image?'has-art':'procedural'}" style="--gv-a:${esc(a)};--gv-b:${esc(b)};${image?`--gv-image:url('${esc(image)}')`:''}">${!image && row.slug ? gamePoster("/"+row.slug) : ""}${capture(row.slug)}<i>${esc(symbol)}</i><span>${esc(String(row.title||'RB').split(/\s+/).map((x:string)=>x[0]).join('').slice(0,3))}</span></div>`};
const canonicalizeGames=(rows:Row[]):Row[]=>{const bySlug=new Map<string,Row>();for(const row of rows){const slug=String(row.slug||'').trim().toLowerCase();if(!slug||!GAME_BY_SLUG[slug as keyof typeof GAME_BY_SLUG])continue;const canonical=GAME_BY_SLUG[slug as keyof typeof GAME_BY_SLUG];const previous=bySlug.get(slug);const normalized={...previous,...row,slug,title:row.title||canonical.title,play_url:canonical.route,module_path:row.module_path||`/src/pages/games/${slug}.page.ts`,game_type:slug==='hero-villain-showdown'?'rpg':slug==='smoke-burst-arena'?'strategy':row.game_type,runtime_status:row.runtime_status||'checking',is_playable:row.is_playable===true,is_active:row.is_active!==false};if(!previous||Number(row.updated_at?Date.parse(row.updated_at):0)>=Number(previous.updated_at?Date.parse(previous.updated_at):0))bySlug.set(slug,normalized)}return GAMES.map(game=>bySlug.get(game.slug)).filter(Boolean) as Row[]};

export async function mountGamingPage():Promise<void>{
 const mountedRoot=document.querySelector<HTMLElement>('#app');if(!mountedRoot)throw new Error('Missing #app mount');const root:HTMLElement=mountedRoot;
 const mountEpoch=root.dataset.pageEpoch??'';
 let disposed=false;
 const identity=bindSectionIdentity(root);
 const isCurrent=()=>identity.current()&&!disposed&&root.dataset.pageEpoch===mountEpoch&&root.dataset.pageOwner===OWNER;
 const auth=getAuthSnapshot(),user=auth.user,userId=user?.id??null;let snap:Row={},games:Row[]=[],tournaments:Row[]=[],missions:Row[]=[],rooms:Row[]=[],clips:Row[]=[],progress:Row[]=[],rewards:Row[]=[],profile:Row={};let lane:Lane='games',category='all',query='',playFilter:'all'|'friends'='all',sortMode:'canonical'|'alphabetical'|'recent'='canonical',featured:Row|null=null,channel:Channel|null=null,loading:Promise<void>|null=null,queued=false,refreshTimer:number|undefined;const params=new URLSearchParams(location.search),requested=params.get('id'),requestedSlug=params.get('game');const requestedLane=params.get('lane') as Lane|null;if(user&&requestedLane&&laneNames.includes(requestedLane))lane=requestedLane;let launching=false;let inspectorRequested=false;let selectedRowId='';const cardCache=new Map<string,{markup:string,node:HTMLElement}>();const laneQueries:Partial<Record<Lane,string>>={};const launchChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel(`rb-gaming-runtime:${mountEpoch||'mount'}`):null;
 root.innerHTML=`<main class="gv-shell"><div class="gv-wrap"><header class="gv-top"><a href="/portal.html" aria-label="Back">←</a><div class="gv-brand"><small>RICH BIZNESS • THE ARCADE</small><h1>GAMING <em>UNIVERSE</em></h1></div><div id="gvPlayer" class="gv-player"></div></header><nav class="gv-network" aria-label="Gaming network"><a href="/watch.html?lane=gaming"><b aria-hidden="true">▶</b>Watch</a><a href="/live.html"><b aria-hidden="true">◉</b>Live</a><a href="/feed.html?section=gaming"><b aria-hidden="true">✦</b>Feed</a><a href="/upload.html?route=game-clips"><b aria-hidden="true">＋</b>Upload</a><a href="/store.html?lane=gaming"><b aria-hidden="true">◇</b>Store</a></nav><nav class="gv-deck" aria-label="Quick arcade access">
 <button type="button" data-deck="games"><b aria-hidden="true">◈</b><span>All games</span><small id="gvDeckCount">Game worlds</small></button>
 <button type="button" data-deck="friends"><b aria-hidden="true">◉</b><span>With friends</span><small>Invite play</small></button>
 <button type="button" data-deck="tournaments"><b aria-hidden="true">♛</b><span>Compete</span><small>Events</small></button>
 <button type="button" data-deck="progress"><b aria-hidden="true">↗</b><span>Continue</span><small>My games</small></button>
 </nav><section id="gvHero" class="gv-hero" aria-label="Featured game"></section><section id="gvRecent" class="gv-recent" aria-label="Return to your games" hidden></section><section id="gvSocial" class="gv-social" aria-label="New multiplayer experiences" hidden></section><section id="gvUpgraded" class="gv-upgraded" aria-labelledby="gvUpgradedTitle" hidden><header><div><small>FRESH FROM THE ARCADE</small><h2 id="gvUpgradedTitle">Just Upgraded</h2></div><a href="#gvTitle" data-all-worlds>All 28 <span aria-hidden="true">↓</span></a></header><ul class="gv-upgraded-list" aria-label="Recently upgraded games"></ul></section><section id="gvMetrics" class="gv-metrics"></section><nav class="gv-lanes" aria-label="Arcade sections">${([['games','◈','28 WORLDS'],['tournaments','♛','TOURNAMENTS'],['missions','✦','MISSIONS'],['rooms','◉','ROOMS'],['clips','▶','CLIPS'],['progress','↑','PROGRESS']] as [Lane,string,string][]).map(([v,i,t],n)=>`<button class="${lane===v?'active':''}" data-lane="${v}" aria-pressed="${lane===v}"><b aria-hidden="true">${i}</b>${t}<span class="gv-lane-count" aria-hidden="true"></span></button>`).join('')}</nav><section class="gv-command"><header><div><small>THE ARCADE</small><h2 id="gvTitle">All 28 Game Worlds</h2><p id="gvCopy">Choose a world to play now, or open its details.</p></div><label><span>⌕</span><input id="gvSearch" type="search" aria-label="Search game worlds" placeholder="Search worlds, modes, genres"></label></header><div id="gvCategories" class="gv-categories" aria-label="Filter by genre"></div><div id="gvModes" class="gv-modes" aria-label="Filter and sort games"><div class="gv-mode-switch"><button type="button" data-play-filter="all" aria-pressed="true">All play styles</button><button type="button" data-play-filter="friends" aria-pressed="false">Invite-ready</button></div><label class="gv-sort"><span>Sort</span><select id="gvSort" aria-label="Sort game worlds"><option value="canonical">Arcade order</option><option value="alphabetical">A–Z</option>${user?'<option value="recent">Recently played</option>':''}</select></label></div><div class="gv-results"><span id="gvCount" role="status"></span><div class="gv-result-actions"><button id="gvReset" type="button" hidden>Clear filters</button><button id="gvRefresh" type="button" aria-label="Refresh arcade">↻ Refresh</button></div></div><p id="gvStatus" role="status" class="gv-status"></p><section id="gvLaneSpotlight" class="gv-lane-spotlight" hidden></section><div class="gv-layout"><div id="gvGrid" class="gv-grid"></div><aside id="gvInspector" class="gv-inspector"></aside></div></section><section class="gv-bottom"><article><header><small>COMPETITION</small><h3>Elite Tournaments</h3><button data-open-lane="tournaments">View tournaments →</button></header><div id="gvTournaments"></div></article><article><header><small>PLAYER VAULT</small><h3>Recent Rewards</h3><button data-open-lane="progress">View progress →</button></header><div id="gvRewards"></div></article></section></div></main>`;
 const $=<T extends HTMLElement>(s:string)=>root.querySelector<T>(s)!;const sources=():Record<Lane,Row[]>=>({games,tournaments,missions,rooms,clips,progress});const rows=()=>{const filtered=sources()[lane].filter(r=>{const linked=gameFor(r);const text=`${r.title||''} ${r.slug||''} ${lane==='games'?gamePitch(r):r.description||''} ${r.game_type||''} ${r.status||''} ${r.game_slug||''} ${linked?.title||''} ${r.mission_key||''} ${r.caption||''} ${lane==='games'?friendMode(r):''}`.toLowerCase();return(lane!=='games'||(category==='all'||String(r.game_type||'other').toLowerCase()===category)&&(playFilter==='all'||!!friendMode(r)))&&(!query||text.includes(query))});
 if(lane==='games'&&sortMode==='alphabetical')filtered.sort((a,b)=>String(a.title).localeCompare(String(b.title)));
 if(lane==='games'&&sortMode==='recent')filtered.sort((a,b)=>playedAt(b)-playedAt(a));
 return filtered;};const progressFor=(g:Row)=>progress.find(p=>String(p.game_id)===String(g.id));const runtimeReady=(g:Row)=>Boolean(g.is_active!==false&&g.is_playable!==false&&String(g.runtime_status)==='production_ready'&&GAME_BY_SLUG[String(g.slug) as keyof typeof GAME_BY_SLUG]);const setGameUrl=(g:Row|null)=>{if(!isCurrent())return;const url=new URL(location.href);if(g?.id)url.searchParams.set('id',String(g.id));else url.searchParams.delete('id');if(g?.slug)url.searchParams.set('game',g.slug);else url.searchParams.delete('game');history.replaceState(history.state,'',`${url.pathname}${url.search}${url.hash}`)};const scheduleLoad=()=>{if(!isCurrent())return;if(refreshTimer)clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>void load(),180)};const runtimeStorageKey=(slug:string)=>`rb.game.session.${slug}`;
 const announce=(message:string)=>{$('#gvStatus').textContent=message;};
 const gameFor=(r:Row)=>games.find(g=>String(g.id)===String(r.game_id??'')||g.slug===r.game_slug||g.slug===r.game_key);
 const playedAt=(g:Row)=>{const stamp=Date.parse(String(progressFor(g)?.last_played_at||''));return Number.isFinite(stamp)?stamp:0;};
 function syncFilters(){const deck=lane==='games'?playFilter==='friends'?'friends':'games':lane;root.querySelectorAll<HTMLButtonElement>('[data-deck]').forEach(b=>{b.classList.toggle('active',b.dataset.deck===deck);b.setAttribute('aria-pressed',String(b.dataset.deck===deck))});const host=$('#gvModes');host.hidden=lane!=='games';host.querySelectorAll<HTMLButtonElement>('[data-play-filter]').forEach(b=>{b.classList.toggle('active',b.dataset.playFilter===playFilter);b.setAttribute('aria-pressed',String(b.dataset.playFilter===playFilter));});$<HTMLSelectElement>('#gvSort').value=sortMode;}
 function setLaneUrl(){if(!user)return;const u=new URL(location.href);if(lane==='games')u.searchParams.delete('lane');else u.searchParams.set('lane',lane);history.replaceState(history.state,'',u.pathname+u.search+u.hash);}
 function deckAction(action:string){if(!isCurrent())return;const publicCatalog=action==='games'||action==='friends';if(!user&&!publicCatalog){location.href='/tap-in.html?next='+encodeURIComponent('/gaming.html?lane='+action);return;}if(user){const target=root.querySelector<HTMLButtonElement>('[data-lane='+(publicCatalog?'games':action)+']');target?.click();}else lane='games';if(publicCatalog){category='all';query='';laneQueries.games='';$<HTMLInputElement>('#gvSearch').value='';playFilter=action==='friends'?'friends':'all';sortMode='canonical';renderCategories();syncFilters();renderGrid();}$('#gvTitle').scrollIntoView({block:'start'});}

 const laneLabels:Record<Lane,string>={games:'game worlds',tournaments:'tournaments',missions:'missions',rooms:'rooms',clips:'clips',progress:'progress records'};
 const selectedDetails=(r:Row)=>{inspectorRequested=true;featured=r;renderHero();open(r);$('#gvInspector').scrollIntoView({block:'nearest'});$('#gvInspector').querySelector<HTMLElement>('h3')?.focus({preventScroll:true});};
 async function launchGame(g:Row,trigger?:HTMLElement){if(!isCurrent()||!runtimeReady(g)||launching)return;const canonical=GAME_BY_SLUG[String(g.slug) as keyof typeof GAME_BY_SLUG];const destination=sameOrigin(canonical?.route||g.play_url||`/${g.slug}`);if(!user){location.href=`/tap-in.html?next=${encodeURIComponent(destination)}`;return}launching=true;root.dataset.gameLaunching='true';const original=trigger?.innerHTML;if(trigger){trigger.setAttribute('aria-busy','true');trigger.parentElement?.querySelector('.gv-launch-feedback')?.remove();trigger.textContent='STARTING…';}try{announce(`STARTING ${label(g.title)} SESSION…`);const deviceInfo={user_agent:navigator.userAgent,language:navigator.language,viewport:{width:innerWidth,height:innerHeight},touch:navigator.maxTouchPoints>0};const {data,error}=await supabase.rpc('rb_game_action',{p_action:'start_session',p_game_slug:g.slug,p_payload:{platform_type:'web',device_info:deviceInfo,metadata:{source:'gaming_v6',route:location.pathname}}});if(!isCurrent())return;if(error){$('#gvStatus').textContent='SESSION ERROR • Could not start this game. Try again.';return}const sessionKey=String((data as Row)?.session_key||'');if(!sessionKey){$('#gvStatus').textContent='SESSION ERROR • MISSING SESSION KEY';return}const startedAt=Date.now();try{sessionStorage.setItem(runtimeStorageKey(g.slug),JSON.stringify({sessionKey,gameId:g.id,slug:g.slug,startedAt}));}catch{}launchChannel?.postMessage({type:'session-started',gameId:g.id,slug:g.slug,sessionKey,startedAt});const target=new URL(destination,location.origin);target.searchParams.set('session',sessionKey);target.searchParams.set('game',g.slug);location.href=`${target.pathname}${target.search}${target.hash}`}catch(error){if(isCurrent())$('#gvStatus').textContent='SESSION ERROR • Could not launch game. Try again.';}finally{launching=false;delete root.dataset.gameLaunching;if(trigger&&original!==undefined&&isCurrent()){trigger.innerHTML=original;trigger.removeAttribute('aria-busy');const status=$('#gvStatus').textContent||'';if(status.startsWith('SESSION ERROR')){const parent=trigger.parentElement;if(parent){parent.querySelector('.gv-launch-feedback')?.remove();const feedback=document.createElement('small');feedback.className='gv-launch-feedback';feedback.setAttribute('role','alert');feedback.textContent='Could not start. Tap Play to retry.';parent.append(feedback);}}}}}
 function bindLaunches(g:Row|null,scope:HTMLElement){if(!g||!isCurrent())return;scope.querySelectorAll<HTMLElement>('[data-launch-game]').forEach(el=>el.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();void launchGame(g,el)})}
 // Public catalog links use the same local route registry as member launches.
 // Never put account metrics, rewards or private room subscriptions on the guest path.
 const guestLink=(game:Row)=>'/tap-in.html?next='+encodeURIComponent(GAME_BY_SLUG[game.slug as keyof typeof GAME_BY_SLUG].route);
 const upgraded=$('#gvUpgraded'),upgradedList=$('.gv-upgraded-list');
 let upgradedMarkup='';
 function renderUpgraded(){
   if(!isCurrent())return;
   const markup=JUST_UPGRADED.map(([slug,detail])=>{
     const g=games.find(row=>row.slug===slug);
     if(!g||!runtimeReady(g))return '';
     const game=GAME_BY_SLUG[slug];
     return `<li class="gv-upgrade-card"><div class="gv-upgrade-art">${gamePoster(game.route)}${capture(slug)}</div>
       <div class="gv-upgrade-copy"><h3>${esc(game.title)}</h3><p>${esc(detail)}</p></div>
       <a class="gv-upgrade-play" data-upgraded-game="${slug}" href="${esc(user?game.route:guestLink(g))}" aria-label="${user?'Play':'Tap in to play'} ${esc(game.title)}">${user?'Play':'Tap In'} <span aria-hidden="true">→</span></a></li>`;
   }).join('');
   // Preserve focus and shelf scroll when a catalog refresh leaves these cards unchanged.
   if(markup!==upgradedMarkup){upgradedList.innerHTML=markup;upgradedMarkup=markup;}
   upgraded.hidden=!markup;
 }
 upgradedList.onclick=e=>{
   if(!user||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   const link=e.target instanceof Element?e.target.closest<HTMLAnchorElement>('[data-upgraded-game]'):null;
   if(!link)return;e.preventDefault();
   const game=games.find(row=>row.slug===link.dataset.upgradedGame);
   if(game)void launchGame(game,link);
 };
 function renderRecent(){
   const host=$('#gvRecent');if(!user){host.hidden=true;return;}
   const recent=games.filter(g=>runtimeReady(g)&&playedAt(g)>0).sort((a,b)=>playedAt(b)-playedAt(a)).slice(0,3);
   host.hidden=!recent.length;host.innerHTML=recent.length?`<header><span class="gv-eyebrow">YOUR PLAY HISTORY</span><h2>Pick up and play.</h2><button type="button" data-recent-all>My games →</button></header><div class="gv-recent-grid">${recent.map(g=>`<article class="gv-recent-card"><div class="gv-recent-art">${gamePoster(GAME_BY_SLUG[g.slug as keyof typeof GAME_BY_SLUG].route)}${capture(g.slug)}</div><div><h3>${esc(g.title)}</h3><p>Best ${compact(progressFor(g)?.best_score||0)} · ${Math.floor(Number(progressFor(g)?.total_play_seconds||0)/60)} min played</p><a data-recent-launch="${esc(g.slug)}" href="${esc(GAME_BY_SLUG[g.slug as keyof typeof GAME_BY_SLUG].route)}">Return to game →</a></div></article>`).join('')}</div>`:'';
   host.querySelector<HTMLButtonElement>('[data-recent-all]')?.addEventListener('click',()=>deckAction('progress'));host.querySelectorAll<HTMLAnchorElement>('[data-recent-launch]').forEach(a=>a.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();const g=games.find(row=>row.slug===a.dataset.recentLaunch);if(g)void launchGame(g,a)});
 }
 function renderSocial(){
   const host=$('#gvSocial');
   const pilots=[['portal-room-rush','RIFT EXPEDITION','Chat together','Private two-player quick chat, mute and report.'],['crown-connect-four','CROWN ARENA','Watch the duel','Read-only spectators, approved by both players.']] as const;
   const items=pilots.flatMap(([slug,kicker,title,copy])=>{const g=games.find(row=>row.slug===slug);if(!g||!runtimeReady(g))return [];return [`<article class="gv-social-card" data-pilot="${slug}"><div class="gv-social-art">${gamePoster(GAME_BY_SLUG[slug].route)}${capture(slug)}</div><div><small>${kicker}</small><h3>${title}</h3><p>${copy}</p><a data-pilot-launch="${slug}" href="${esc(user?GAME_BY_SLUG[slug].route:guestLink(g))}">${user?'Open game':'Tap in'} <span aria-hidden="true">→</span></a></div></article>`]});
   host.hidden=!items.length;host.innerHTML=items.length?`<header><span class="gv-eyebrow"><i></i> MULTIPLAYER SPOTLIGHT</span><h2>Play together.</h2></header><div class="gv-social-grid">${items.join('')}</div>`:'';
   if(user)host.querySelectorAll<HTMLAnchorElement>('[data-pilot-launch]').forEach(a=>a.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();const g=games.find(row=>row.slug===a.dataset.pilotLaunch);if(g)void launchGame(g,a)});
 }
 function publicCard(game:Row,index:number){
   const ready=runtimeReady(game);
   const body=`<div class="gv-card-art">${visual(game)}<em>${String(index+1).padStart(2,'0')}</em></div>
     <div class="gv-card-body"><small>${esc(label(game.game_type))}</small><h3>${esc(game.title)}</h3>
     <p>${esc(gamePitch(game))}</p>${friendMode(game)?`<span class="gv-friend-label">${esc(friendMode(game))}</span>`: ''}<footer><b>${ready?'TAP IN TO PLAY →':'COMING SOON'}</b></footer></div>`;
   return ready?`<a class="gv-card" href="${guestLink(game)}" data-id="${esc(game.id)}">${body}</a>`:`<article class="gv-card">${body}</article>`;
 }
 function bindCarousel(){
   if(!featured || games.length<2)return;
   const index=games.indexOf(featured);
   const art=$('.gv-hero-visual');
   art.insertAdjacentHTML('beforeend',`<div class="gv-switch">
     <button aria-label="Previous game" data-step="-1">‹</button>
     <span>${String(index+1).padStart(2,'0')} / ${games.length}</span>
     <button aria-label="Next game" data-step="1">›</button>
   </div>`);
   art.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(button=>button.onclick=()=>{
     if(!isCurrent()||launching)return;
     const step=Number(button.dataset.step);
     const next=games[(index+step+games.length)%games.length];
     if(!next)return;
     featured=next;
     setGameUrl(featured);
     if(user){
       renderHero();
       if(lane==='games')open(featured);
     }else renderGuestHero();
     root.querySelector<HTMLButtonElement>(`[data-step="${step}"]`)?.focus({preventScroll:true});
   });
 }
 function renderGuestHero(){
   const hero=$('#gvHero');
   $('#gvPlayer').innerHTML='<a href="/tap-in.html?next=%2Fgaming.html">TAP IN ↗</a>';
   if(!featured){
     hero.innerHTML='<p class="gv-empty">No games are available right now.</p>';
   }else{
     hero.innerHTML=`<article><div class="gv-hero-visual">${visual(featured)}</div>
       <div class="gv-hero-copy"><div class="gv-badges"><span>FEATURED WORLD</span><span>${esc(label(featured.game_type))}</span></div>
       <h2 aria-live="polite">${esc(featured.title)}</h2><p>${esc(gamePitch(featured))}</p>
       <div class="gv-actions">${runtimeReady(featured)?`<a class="primary" href="${guestLink(featured)}">TAP IN TO PLAY →</a>`:''}
       <a href="#gvTitle">BROWSE GAMES ↓</a></div></div></article>`;
   }
   bindCarousel();
 }
 function renderGuest(){
   renderGuestHero();
   $('#gvTitle').textContent=games.length===1?'1 Game World':games.length+' Game Worlds';
   $('#gvCopy').textContent='Choose a game, then Tap In to play and save your progress.';
   renderCategories();syncFilters();renderGrid();
 }
 function renderPlayer(){if(!isCurrent())return;const avatar=profile.avatar_url;$('#gvPlayer').innerHTML=`<a class="gv-profile-link" href="/profile.html" aria-label="Open profile">${avatar?`<img src="${esc(avatar)}" alt="">`:'<span>♛</span>'}<div><strong>${esc(profile.display_name||profile.username||(user?'Rich Player':'Public Player'))}</strong><small>${esc(user?(profile.rank_title||`LEVEL ${profile.rich_level||1}`):'PUBLIC ARCADE')}</small></div></a>`}
 function renderMetrics(){if(!isCurrent())return;const m=snap.metrics??{};const ready=games.filter(runtimeReady).length;$('#gvMetrics').innerHTML=`<article><small>CANONICAL WORLDS</small><strong>${games.length}</strong><span>${games.length===28?'Game worlds':'Catalog check required'}</span></article><article><small>PLAYABLE</small><strong>${ready}</strong><span>Ready to play</span></article><article><small>ACTIVE PLAYERS</small><strong>${compact(m.active_players??0)}</strong><span>Across the network</span></article><article><small>OPEN ROOMS</small><strong>${m.open_rooms??rooms.length}</strong><span>Visible sessions</span></article>`;$('#gvTournaments').innerHTML=tournaments.slice(0,5).map(t=>`<div class="gv-row"><div><strong>${esc(t.title||'Elite Tournament')}</strong><span>${esc(label(t.status||'open'))}</span></div><b>${money(t.prize_pool_cents)}</b></div>`).join('')||'<p class="gv-empty">No active tournaments.</p>';$('#gvRewards').innerHTML=user?(rewards.slice(0,5).map(r=>`<div class="gv-row"><div><strong>${esc(r.reward_type||r.badge||'Game Reward')}</strong><span>${esc(r.status||'earned')}</span></div><b>${r.xp?`+${compact(r.xp)} XP`:money(r.amount_cents)}</b></div>`).join('')||'<p class="gv-empty">Rewards appear here.</p>'):'<p class="gv-empty">Tap in to open your vault.</p>'}
 function renderHero(){if(!isCurrent())return;if(!featured){$('#gvHero').innerHTML='<p class="gv-empty">No active worlds.</p>';return}const p=progressFor(featured),ready=runtimeReady(featured);$('#gvHero').innerHTML=`<article><div class="gv-hero-visual">${visual(featured)}</div><div class="gv-hero-copy"><div class="gv-badges"><span>● ${ready?'PLAYABLE CATALOG':'CHECKING'}</span><span>${esc(label(featured.game_type))}</span><span>${esc(label(featured.engine_type||featured.platform_type||'WEB'))}</span><span>WORLD ${String(featured.metadata?.catalog_order||GAMES.findIndex(x=>x.slug===featured?.slug)+1).padStart(2,'0')} / 28</span></div><h2 aria-live="polite">${esc(featured.title)}</h2><p>${esc(gamePitch(featured))}</p><div class="gv-hero-stats"><div><small>PLAY MIN</small><strong>${compact(Math.floor(Number(p?.total_play_seconds||0)/60))}</strong></div><div><small>BEST</small><strong>${compact(p?.best_score||0)}</strong></div><div><small>PLAYS</small><strong>${compact(featured.total_plays||0)}</strong></div><div><small>ACTIVE</small><strong>${compact(featured.active_players||0)}</strong></div></div><div class="gv-actions">${ready?`<a class="primary" data-launch-game href="${esc(GAME_BY_SLUG[featured.slug as keyof typeof GAME_BY_SLUG].route)}">PLAY NOW →</a>`:'<span class="gv-unavailable" role="status">Not available yet</span>'}<button id="gvDetail">GAME DETAILS</button><a href="/watch.html?lane=gaming">WATCH CLIPS</a></div></div></article>`;$('#gvDetail').onclick=()=>{if(lane!=='games')$('[data-lane=games]').click();inspectorRequested=true;open(featured!);$('#gvInspector').scrollIntoView({block:'nearest'});$('#gvInspector').querySelector<HTMLElement>('h3')?.focus({preventScroll:true})};bindLaunches(featured,$('#gvHero'));bindCarousel()}
 function renderCategories(){
   if(!isCurrent())return;
   const host=$('#gvCategories');
   host.hidden=lane!=='games';
   if(host.hidden)return;
   const values=['all',...new Set(games.map(g=>String(g.game_type||'other').toLowerCase()))].filter((v,i,a)=>a.indexOf(v)===i);
   values.splice(1,values.length-1,...values.slice(1).sort());
   if(!values.includes(category))category='all';
   // Preserve button identity and focus when a filter changes or a read-only
   // realtime refresh arrives. Never recreate a control between pointer events.
   const existing=new Map(Array.from(host.querySelectorAll<HTMLButtonElement>('[data-cat]')).map(b=>[b.dataset.cat!,b]));
   const desired:HTMLButtonElement[]=[];
   for(const v of values){
     let button=existing.get(v);
     if(!button){button=document.createElement('button');button.type='button';button.dataset.cat=v;button.append(document.createTextNode(v==='all'?'ALL ':label(v)+' '),document.createElement('b'));}
     const count=v==='all'?games.length:games.filter(g=>String(g.game_type||'other').toLowerCase()===v).length;
     const counter=button.querySelector('b')!;
     if(counter.textContent!==String(count))counter.textContent=String(count);
     button.classList.toggle('active',category===v);
     button.setAttribute('aria-pressed',String(category===v));
     desired.push(button);
   }
   // Reorder only if the actual set of catalog genres changed.
   if(host.children.length!==desired.length||desired.some((b,i)=>host.children[i]!==b))host.replaceChildren(...desired);
 }
 function watchClip(r:Row){return lane==='clips'&&r.clip_url&&typeof r.id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(r.id)
   ? '<a class="gv-action" data-watch-clip href="/watch.html?lane=gaming&amp;type=game_clip&amp;id='+encodeURIComponent(r.id)+'">Watch clip</a>' : ''}
 function card(r:Row,index:number){
   const isGame=lane==='games',game=isGame?r:gameFor(r);const title=r.title||game?.title||r.game_slug||r.mission_key||(lane==='rooms'?'Multiplayer room':'Rich Gaming');
   const metric=isGame?`${compact(r.active_players||0)} active`:lane==='tournaments'?money(r.prize_pool_cents):lane==='missions'?`${r.xp_reward||0} XP`:lane==='progress'?`${compact(r.best_score||0)} best`:lane==='rooms'?label(r.status||'open'):`${compact(r.view_count||0)} views`;
   const ready=game&&runtimeReady(game);const gameRoute=ready?GAME_BY_SLUG[game.slug as keyof typeof GAME_BY_SLUG].route:'';
   const launch=ready?`<a class="gv-card-play" href="${esc(gameRoute)}" data-card-launch="${esc(game.slug)}" aria-label="${isGame?'Play ':'Open game for '}${esc(title)}">${isGame?'PLAY':'OPEN GAME'} <span aria-hidden="true">→</span></a>`:'';
   return `<article class="gv-card ${isGame&&!ready?'runtime-warning':''}" data-id="${esc(r.id)}" ${isGame?'data-world-card="true"':''}><div class="gv-card-art">${game?visual(game):`<div class="gv-visual procedural"><i>${lane==='tournaments'?'♛':lane==='missions'?'✦':lane==='rooms'?'◉':lane==='clips'?'▶':'↑'}</i></div>`}<em>${String(index+1).padStart(2,'0')}</em>${isGame?`<span class="gv-ready">${ready?'READY':'CHECKING'}</span>`:''}</div><div class="gv-card-body"><small>${esc(label(r.game_type||lane))}</small><h3>${esc(title)}</h3><p>${esc(isGame?gamePitch(r):r.description||r.caption||r.mission_type||'Open details for more information.')}</p>${isGame&&friendMode(r)?`<span class="gv-friend-label">${esc(friendMode(r))}</span>`: ''}<footer><span>${esc(metric)}</span>${!isGame?`<b>${esc(label(r.status||'details'))}</b>`:''}</footer><div class="gv-card-actions">${launch}<button type="button" data-card-details aria-label="Details for ${esc(title)}">DETAILS</button>${watchClip(r)}</div></div></article>`;
 }
 function renderGrid(){
   if(!isCurrent())return;
   const list=rows(),grid=$('#gvGrid');
   $('#gvCount').textContent=`${list.length} of ${sources()[lane].length} ${laneLabels[lane]}`;
   $('#gvReset').hidden=!query&&(lane!=='games'||category==='all'&&playFilter==='all'&&sortMode==='canonical');
   // Cache actual catalog nodes, not merely the combined HTML string. A filter
   // or sort changes which nodes are in the grid without decoding 28 images
   // again, dropping focus, or changing a game's canonical world number.
   const current=sources()[lane],key=(row:Row)=>lane+':'+String(lane==='games'?row.slug:row.id);
   const valid=new Set(current.map(key));
   for(const k of cardCache.keys())if(k.startsWith(lane+':')&&!valid.has(k))cardCache.delete(k);
   const wanted=list.map(r=>{
     const index=lane==='games'?GAMES.findIndex(g=>g.slug===r.slug):current.indexOf(r);
     const markup=(user?card:publicCard)(r,Math.max(index,0)),k=key(r),cached=cardCache.get(k);
     if(cached?.markup===markup)return cached.node;
     const template=document.createElement('template');template.innerHTML=markup;
     const node=template.content.firstElementChild as HTMLElement;
     cardCache.set(k,{markup,node});return node;
   });
   if(!wanted.length){
     const markup=`<div class="gv-empty"><strong>${query||category!=='all'||playFilter!=='all'?'No matches.':'Nothing here yet.'}</strong><p>${query||category!=='all'||playFilter!=='all'?'Try a different search or clear your filters.':lane==='rooms'?'Open a multiplayer game to create or join an eligible room.':'New activity will appear here when available.'}</p>${query||lane==='games'&&(category!=='all'||playFilter!=='all')?'<button type="button" data-clear-results>Clear filters</button>':lane!=='games'?'<button type="button" data-back-worlds>Browse game worlds</button>':''}</div>`;
     if(grid.innerHTML!==markup)grid.innerHTML=markup;
     return;
   }
   // Remove excluded nodes, then insert only new or moved ones. The remaining
   // nodes keep their listeners, art and focus; filtered nodes are not exposed
   // in the live DOM and the same nodes return when filters are cleared.
   const keep=new Set(wanted);
   for(const child of Array.from(grid.children))if(!keep.has(child as HTMLElement))child.remove();
   wanted.forEach((node,i)=>{if(grid.children[i]!==node)grid.insertBefore(node,grid.children[i]??null)});
 }
 function clearFilters(){category='all';playFilter='all';sortMode='canonical';query='';laneQueries[lane]='';$<HTMLInputElement>('#gvSearch').value='';renderCategories();syncFilters();renderGrid();$('#gvSearch').focus({preventScroll:true});}
 function open(r:Row){
   if(!isCurrent())return;selectedRowId=String(r.id??'');const isGame=lane==='games',game=isGame?r:gameFor(r),p=game?progressFor(game):null;$('#gvInspector').dataset.expanded=String(inspectorRequested);
   const ready=!!game&&runtimeReady(game),caps=isGame&&r.capabilities&&typeof r.capabilities==='object'?Object.keys(r.capabilities).filter(k=>r.capabilities[k]):[];
   const title=r.title||game?.title||r.game_slug||(lane==='rooms'?'Multiplayer room':'Game activity');
   const details=isGame?`<div class="gv-detail"><span>GAME STATUS <b>${ready?'READY TO PLAY':'CHECKING'}</b></span><span>BEST SCORE <b>${compact(p?.best_score||0)}</b></span><span>PLAYS <b>${compact(r.total_plays||0)}</b></span><span>GENRE <b>${esc(label(r.game_type))}</b></span></div>`:`<div class="gv-detail"><span>STATUS <b>${esc(label(r.status||'available'))}</b></span>${lane==='missions'?`<span>REWARD <b>${esc(r.xp_reward||0)} XP</b></span>`:lane==='tournaments'?`<span>PRIZE POOL <b>${money(r.prize_pool_cents)}</b></span>`:lane==='progress'?`<span>BEST SCORE <b>${compact(r.best_score||0)}</b></span>`:''}</div>`;
   $('#gvInspector').innerHTML=`${game?visual(game):''}<div class="gv-inspector-body"><button type="button" class="gv-inspector-close" aria-label="Close game details">Close details ×</button><small>${esc(label(r.game_type||lane))}</small><h3 tabindex="-1">${esc(title)}</h3><p>${esc(isGame?gamePitch(r):r.description||r.caption||(lane==='rooms'?'Open the game lobby to use its supported join or invite controls. Other private room codes are never displayed here.':lane==='tournaments'?'Check the game for its supported event controls. Viewing this record does not register you.':lane==='missions'?'Complete objectives within the game. Viewing this record does not award XP.':'Activity details.'))}</p>${details}${caps.length?`<div class="gv-caps">${caps.slice(0,8).map(c=>`<span>${esc(label(c))}</span>`).join('')}</div>`:''}${ready?`<a data-launch-game href="${esc(GAME_BY_SLUG[game!.slug as keyof typeof GAME_BY_SLUG].route)}">${isGame?'LAUNCH WORLD':'OPEN GAME'} →</a>`:watchClip(r)}</div>`;
   $<HTMLButtonElement>('#gvInspector .gv-inspector-close').onclick=()=>{inspectorRequested=false;$('#gvInspector').dataset.expanded='false';$('#gvTitle').scrollIntoView({block:'nearest'});};if(isGame&&r.id)setGameUrl(r);if(ready)bindLaunches(game!,$('#gvInspector'));
 }
 function renderLaneSpotlight(){
  const host=$('#gvLaneSpotlight');const picks=lane==='tournaments'?[['bizness-party-room','Party Cup','Open Party Royale to view its in-game tournament controls.']]:lane==='rooms'?[['portal-room-rush','Rift co-op','Private expedition & quick chat.'],['crown-connect-four','Crown duels','Private boards & spectator consent.'],['bizness-party-room','Party rooms','Host or join friends in the game.']]:[];
  const items=picks.flatMap(([slug,title,copy])=>{const g=games.find(row=>row.slug===slug&&runtimeReady(row));return g?[`<article><div class="gv-spotlight-art">${gamePoster(GAME_BY_SLUG[g.slug as keyof typeof GAME_BY_SLUG].route)}${capture(g.slug)}</div><div><h3>${esc(title)}</h3><p>${esc(copy)}</p><a data-lane-launch="${esc(g.slug)}" href="${esc(GAME_BY_SLUG[g.slug as keyof typeof GAME_BY_SLUG].route)}">Open game →</a></div></article>`]:[]});
  host.hidden=!user||!items.length;host.innerHTML=items.length?`<header><small>IN-GAME ENTRANCES</small><h2>${lane==='rooms'?'Start a private room':'Enter the competition'}</h2></header><div class="gv-lane-picks">${items.join('')}</div>`:'';
  host.querySelectorAll<HTMLAnchorElement>('[data-lane-launch]').forEach(a=>a.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();const g=games.find(row=>row.slug===a.dataset.laneLaunch);if(g)void launchGame(g,a)});
 }
 function render(){if(!isCurrent())return;const names:Record<Lane,[string,string]>={games:['All 28 Game Worlds','Choose a world to play now, or open its details.'],tournaments:['Elite Tournaments','Browse available events and open their linked games.'],missions:['Mission Control','Daily and world-specific objectives awarding Rich XP.'],rooms:['Live Rooms','Visible rooms only. Open a game to use its invite controls.'],clips:['Community Clips','Gameplay highlights and record moments.'],progress:['Player Progress',user?'Your recorded scores and checkpoints, linked to their games.':'Tap in to synchronize progression.']};const [t,c]=names[lane];$('#gvTitle').textContent=t;$('#gvCopy').textContent=c;$('#gvSearch').setAttribute('aria-label',lane==='games'?'Search game worlds':'Search '+laneLabels[lane]);$('#gvSearch').setAttribute('placeholder',lane==='games'?'Search games, genres…':'Search '+laneLabels[lane]+'…');renderCategories();syncFilters();renderGrid();renderLaneSpotlight();const list=rows();const first=lane==='games'?featured:list.find(r=>String(r.id)===selectedRowId)||list[0];if(first)open(first);else $('#gvInspector').replaceChildren()}
 async function fetchSnapshot(){
   if(!user){
     const {data,error}=await supabase.from('games')
       .select('id,slug,title,description,game_type,thumbnail_url,cover_url,is_featured,is_playable,runtime_status,visual:metadata->visual_identity')
       .eq('is_active',true).order('title');
     return {data:{games:data},error};
   }
   return supabase.rpc('rb_gaming_snapshot',{p_game_id:null,p_limit:80,p_user_id:userId})}
 async function load(){if(!isCurrent())return;if(loading){queued=true;return loading}loading=(async()=>{const {data,error}=await fetchSnapshot();if(!isCurrent())return;if(error)throw error;snap=(data??{}) as Row;games=canonicalizeGames(Array.isArray(snap.games)?snap.games:[]);tournaments=Array.isArray(snap.tournaments)?snap.tournaments:[];missions=Array.isArray(snap.missions)?snap.missions:[];rooms=Array.isArray(snap.rooms)?snap.rooms:[];clips=Array.isArray(snap.clips)?snap.clips:[];progress=Array.isArray(snap.progress)?snap.progress:[];rewards=Array.isArray(snap.rewards)?snap.rewards:[];profile=snap.profile??{};featured=games.find(g=>String(g.id)===String(featured?.id))||games.find(g=>String(g.id)===requested||g.slug===requestedSlug)||games.find(g=>g.slug===['portal-room-rush','crown-connect-four','rich-samurais-son-ninja','bizness-party-room','rich-court-king','hero-villain-showdown'][Math.floor(Date.now()/86400000)%6]&&runtimeReady(g))||games.find(g=>g.is_featured)||games[0]||null;if(!launching)$('#gvStatus').replaceChildren();$('#gvDeckCount').textContent=games.length+' worlds';renderUpgraded();renderSocial();renderRecent();root.querySelectorAll<HTMLElement>('[data-lane]').forEach(el=>{const k=el.dataset.lane as Lane;el.querySelector('.gv-lane-count')!.textContent=String(sources()[k].length)});
 if(!user){renderGuest();return}
 renderPlayer();renderMetrics();renderHero();render();if(isCurrent())$('#gvStatus').textContent=`${games.length}/28 UNIQUE WORLDS • ${games.filter(runtimeReady).length} REGISTERED PLAYABLE`})().catch(()=>{
   if(!isCurrent())return;
   const panel=games.length?$('#gvStatus'):$('#gvHero');
   panel.innerHTML='<div class="gv-empty" role="alert">Games could not refresh. <button class="gv-retry">Try again</button></div>';
   panel.querySelector<HTMLButtonElement>('.gv-retry')!.onclick=()=>void load();
 }).finally(()=>{loading=null;if(queued&&isCurrent()){queued=false;void load()}});return loading}
 if(!user){
   $('.gv-shell').classList.add('gv-guest');
   $('#gvHero').innerHTML='<p class="gv-empty" role="status">Loading game worlds…</p>';
 }
 root.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach(b=>b.onclick=()=>{if(!isCurrent())return;laneQueries[lane]=query;inspectorRequested=false;selectedRowId='';lane=b.dataset.lane as Lane;query=laneQueries[lane]||'';$<HTMLInputElement>('#gvSearch').value=query;root.querySelectorAll('[data-lane]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});setLaneUrl();render()});$('#gvSearch').oninput=e=>{if(!isCurrent())return;query=(e.currentTarget as HTMLInputElement).value.trim().toLowerCase();laneQueries[lane]=query;renderGrid()};
 $('#gvCategories').onclick=e=>{
   if(!isCurrent()||lane!=='games')return;
   const button=e.target instanceof Element?e.target.closest<HTMLButtonElement>('[data-cat]'):null;
   if(!button)return;
   category=button.dataset.cat||'all';renderCategories();renderGrid();
 };
 $('#gvGrid').onclick=e=>{
   if(!isCurrent()||!(e.target instanceof Element))return;
   if(e.target.closest('[data-clear-results]')){clearFilters();return}
   if(e.target.closest('[data-back-worlds]')){$('[data-lane=games]').click();return}
   if(!user)return;
   const detail=e.target.closest<HTMLButtonElement>('[data-card-details]'),launch=e.target.closest<HTMLAnchorElement>('[data-card-launch]');
   if(!detail&&!launch)return;
   const id=(detail||launch)?.closest<HTMLElement>('[data-id]')?.dataset.id;
   const row=rows().find(r=>String(r.id)===id);if(!row)return;
   if(detail){if(lane==='games')selectedDetails(row);else{inspectorRequested=true;open(row);$('#gvInspector').scrollIntoView({block:'nearest'});$('#gvInspector').querySelector<HTMLElement>('h3')?.focus({preventScroll:true})}return}
   if(!launch||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   e.preventDefault();const g=lane==='games'?row:gameFor(row);if(g)void launchGame(g,launch);
 };
 root.querySelectorAll<HTMLButtonElement>('[data-deck]').forEach(b=>b.onclick=()=>deckAction(b.dataset.deck||'games'));
 root.querySelectorAll<HTMLButtonElement>('[data-play-filter]').forEach(b=>b.onclick=()=>{if(lane!=='games')return;playFilter=b.dataset.playFilter==='friends'?'friends':'all';syncFilters();renderGrid()});
 $<HTMLSelectElement>('#gvSort').onchange=e=>{const v=(e.currentTarget as HTMLSelectElement).value;sortMode=v==='alphabetical'?'alphabetical':v==='recent'&&user?'recent':'canonical';renderGrid()};
 $('#gvReset').onclick=clearFilters;
 $('#gvRefresh').onclick=async()=>{const b=$<HTMLButtonElement>('#gvRefresh');if(b.disabled||!isCurrent())return;b.disabled=true;b.textContent='Refreshing…';try{await load();}finally{if(isCurrent()){b.textContent='↻ Refresh';b.disabled=false;}}};
 root.querySelectorAll<HTMLButtonElement>('[data-open-lane]').forEach(b=>b.onclick=()=>{const target=root.querySelector<HTMLButtonElement>('[data-lane='+b.dataset.openLane+']');if(target){target.click();$('#gvTitle').scrollIntoView({block:'start'});}});
 $('[data-all-worlds]').onclick=()=>{if(user&&lane!=='games')$('[data-lane=games]').click();if(query||category!=='all'||playFilter!=='all'||sortMode!=='canonical')clearFilters();};
 const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')scheduleLoad();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
 const cleanup=()=>{if(disposed)return;disposed=true;identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);if(refreshTimer)clearTimeout(refreshTimer);if(channel)void supabase.removeChannel(channel);launchChannel?.close();upgradedList.onclick=null;$('#gvCategories').onclick=null;$('#gvGrid').onclick=null;cardCache.clear();root.querySelectorAll<HTMLElement>('[data-launch-game],[data-lane],[data-cat]').forEach(el=>(el.onclick=null));const search=root.querySelector<HTMLInputElement>('#gvSearch');if(search)search.oninput=null};
 (window as Window & {__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
 window.addEventListener('pagehide',cleanup,{once:true});window.addEventListener('beforeunload',cleanup,{once:true});
 await load();if(!user||!isCurrent())return;channel=supabase.channel(`gaming-v6:${userId||'public'}:${mountEpoch||'mount'}`).on('postgres_changes',{event:'*',schema:'public',table:'games'},scheduleLoad).on('postgres_changes',{event:'*',schema:'public',table:'game_sessions'},scheduleLoad).on('postgres_changes',{event:'*',schema:'public',table:'game_rooms'},scheduleLoad).subscribe();
}
