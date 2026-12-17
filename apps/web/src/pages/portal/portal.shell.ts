import { ROUTES } from '@rb/config/routes';
import {bindPortalDial} from './portal.dial';
const destinations=[
 {key:'live',label:'Live',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M10 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0"/></svg>',href:ROUTES.live,kicker:'BROADCAST',color:'#ff9d89',detail:'Live rooms & creators'},
 {key:'music',label:'Music',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M9 17V5l12-3v13M9 9l12-3M9 17c0 5-7 6-7 2s7-5 7-2m12-2c0 5-7 6-7 2s7-5 7-2"/></svg>',href:ROUTES.music,kicker:'AUDIO',color:'#8de9fa',detail:'Tracks & sound'},
 {key:'gaming',label:'Gaming',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M8 6h8q4 0 5 5l1 6q0 5-4 2l-3-3H9l-3 3q-4 3-4-2l1-6q1-5 5-5ZM6 11h4M8 9v4m7-1h.1m2.3-2h.1"/></svg>',href:ROUTES.gaming,kicker:'PLAY',color:'#a6a9ff',detail:'28 game experiences'},
 {key:'store',label:'Store',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M4 8h16l1 13H3zM8 10V6a4 4 0 1 1 8 0v4"/></svg>',href:ROUTES.store,kicker:'MARKET',color:'#ffd48b',detail:'Shop & sell'},
 {key:'meta',label:'Meta',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20Z"/></svg>',href:ROUTES.meta,kicker:'WORLDS',color:'#81edb6',detail:'Discover worlds'},
 {key:'sports',label:'Sports',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M5 5l14 14M5 19 19 5M12 2q-1 11 10 10M2 12q11-1 10 10"/></svg>',href:ROUTES.sports,kicker:'ARENA',color:'#ffc17b',detail:'Sports & highlights'},
 {key:'upload',label:'Upload',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M12 16V3M6 9l6-6 6 6M3 14v5q0 2 2 2h14q2 0 2-2v-5"/></svg>',href:ROUTES.upload,kicker:'CREATE',color:'#8af0d3',detail:'Publish your work'},
 {key:'gallery',label:'Gallery',icon:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 5M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0"/></svg>',href:ROUTES.gallery,kicker:'VISUALS',color:'#d9a9ff',detail:'Visual collection'}
] as const;
type DialDestination=(typeof destinations)[number];
type DirectoryLink={label:string;href:string;detail:string;icon:string;terms?:string;dial?:DialDestination['key']};
const directoryIcon=(path:string)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${path}"/></svg>`;
const directoryDial=(key:DialDestination['key'],terms=''):DirectoryLink=>{
 const destination=destinations.find(d=>d.key===key)!;
 return {...destination,dial:key,terms};
};
const directoryGroups=[
 {key:'identity',short:'Identity',title:'Identity & world',tone:'#9df4d5',index:'01',icon:directoryIcon('M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10'),links:[
  {label:'Avatar Studio',href:ROUTES.avatarCharacters,detail:'Build a look',terms:'clothes wardrobe face character fitting room',icon:directoryIcon('M8 21v-3a4 4 0 0 1 8 0v3m-4-9a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM3 8V3h5m8 0h5v5M3 16v5h3m12 0h3v-5')},
  {label:'Living City',href:ROUTES.avatar,detail:'Explore in 3D',terms:'enter the city walk free roam',icon:directoryIcon('M3 21h18M5 21V9h5v12m0 0V3h6v18m0 0v-8h3v8M12 7h2m-2 4h2m-2 4h2')},
  directoryDial('meta','worlds universe districts destinations'),
  {label:'Profile',href:ROUTES.profile,detail:'Your Rich ID',icon:directoryIcon('M3 21v-3a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v3m-9-11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z')},
  {label:'Settings',href:ROUTES.settings,detail:'Account & preferences',terms:'sign out security',icon:directoryIcon('M4 6h16M4 12h16M4 18h16M9 3v6m6 0v6m-6 0v6')}
 ]},
 {key:'entertainment',short:'Entertainment',title:'Entertainment',tone:'#b9bdff',index:'02',icon:directoryIcon('m6 3 15 9-15 9Z'),links:[
  directoryDial('live','stream broadcast creators'),directoryDial('music','songs audio tracks'),directoryDial('gaming','arcade games play'),
  {label:'Watch',href:ROUTES.watch,detail:'Videos & replays',terms:'clips replay',icon:directoryIcon('M3 5h18v14H3zm7 3 5 4-5 4Z')},
  {label:'Podcasts',href:ROUTES.podcast,detail:'Shows & episodes',terms:'podcast audio',icon:directoryIcon('M8 11v2a4 4 0 0 0 8 0v-2m-4 6v4m-3 0h6m-3-8a2 2 0 0 0 2-2V5a2 2 0 0 0-4 0v6a2 2 0 0 0 2 2Z')},
  {label:'Radio',href:ROUTES.radio,detail:'Stations & replays',terms:'recorded audio live stations',icon:directoryIcon('M3 9h18v12H3zm2-1 15-5M8 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm5 0h5m-5 4h5')},
  directoryDial('sports','arena scores highlights')
 ]},
 {key:'business',short:'Business',title:'Business & social',tone:'#f5cb8e',index:'03',icon:directoryIcon('M3 7h18v14H3zm5 0V3h8v4m-5 6h2m-10 0h8m2 0h8'),links:[
  {label:'Creator',href:ROUTES.creator,detail:'Tools for creators',terms:'creator tools',icon:directoryIcon('m4 15 11-11 5 5L9 20H4Zm8-8 5 5')},
  {label:'Creator Dimensions',href:ROUTES.creatorDimensions,detail:'Build your presence',terms:'creator spaces community',icon:directoryIcon('m12 2 9 5-9 5-9-5zm-9 10 9 5 9-5m-18 5 9 5 9-5')},
  {label:'Feed',href:ROUTES.feed,detail:'See what members share',terms:'social community posts',icon:directoryIcon('M4 5h16v11H9l-5 4zm4 4h8m-8 3h5')},
  directoryDial('upload','publish video music media'),directoryDial('gallery','photos art images'),directoryDial('store','shop marketplace wardrobe')
 ]}
] as const satisfies readonly {key:string;short:string;title:string;tone:string;index:string;icon:string;links:readonly DirectoryLink[]}[];
const renderDirectory=()=>`<section class="pc-destinations pc-directory" aria-labelledby="rbDirectoryTitle"><header class="pc-directory-head">
 <div><small>UNIVERSE DIRECTORY</small><h2 id="rbDirectoryTitle">Find your next move</h2><p>All connected destinations, in one place.</p></div><div class="pc-directory-mark" aria-hidden="true">◇</div>
 </header><div class="pc-directory-tools"><label class="pc-directory-search"><span>Find a destination</span><input id="rbDirectorySearch" type="search" autocomplete="off" placeholder="Try “wardrobe” or “radio”" aria-controls="rbDirectoryGroups"></label>
 <div class="pc-directory-filters" role="group" aria-label="Filter destinations"><button type="button" data-directory-filter="all" aria-pressed="true">All</button>${directoryGroups.map(g=>`<button type="button" data-directory-filter="${g.key}" aria-pressed="false">${g.short}</button>`).join('')}</div>
 </div><p id="rbDirectoryCount" class="pc-directory-count" role="status" aria-live="polite">18 destinations</p>
 <div id="rbDirectoryGroups" class="pc-lanes pc-directory-groups">${directoryGroups.map(g=>`<article data-directory-group="${g.key}" style="--lane-tone:${g.tone}"><header class="pc-lane-head"><span class="pc-lane-emblem">${g.icon}</span><div><small>LANE ${g.index}</small><h3>${g.title}</h3></div></header><div class="pc-directory-grid">${g.links.map((d:DirectoryLink)=>`<a data-directory-link data-directory-terms="${d.terms??''}" ${d.dial?`data-portal-focus="${d.dial}"`:''} href="${d.href}"><span class="pc-directory-icon">${d.icon}</span><span class="pc-directory-copy"><strong>${d.label}</strong><small>${d.detail}</small></span><b aria-hidden="true">↗︎</b></a>`).join('')}</div></article>`).join('')}</div>
 <div id="rbDirectoryEmpty" class="pc-directory-empty" hidden><strong>No matching destinations</strong><p>Try another word or return to the full directory.</p><button type="button" id="rbDirectoryReset">Clear filters</button></div></section>`;
function bindPortalDirectory(app:HTMLElement,signal:AbortSignal){
 const input=app.querySelector<HTMLInputElement>('#rbDirectorySearch');
 const count=app.querySelector('#rbDirectoryCount'),empty=app.querySelector<HTMLElement>('#rbDirectoryEmpty');
 const filters=[...app.querySelectorAll<HTMLButtonElement>('[data-directory-filter]')];
 const groups=[...app.querySelectorAll<HTMLElement>('[data-directory-group]')].map(group=>({group,links:[...group.querySelectorAll<HTMLAnchorElement>('[data-directory-link]')].map(link=>({link,text:(link.textContent+' '+(link.dataset.directoryTerms??'')).toLowerCase()}))}));
 if(!input||!count||!empty)return;
 let selected='all';
 const update=()=>{
  const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);let found=0;
  for(const {group,links} of groups){
   let groupCount=0;
   for(const {link,text} of links){
    const show=(selected==='all'||selected===group.dataset.directoryGroup)&&words.every(word=>text.includes(word));
    link.hidden=!show;if(show)groupCount++;
   }
   group.hidden=!groupCount;found+=groupCount;
  }
  for(const button of filters)button.setAttribute('aria-pressed',String(selected===button.dataset.directoryFilter));
  count.textContent=found+' destination'+(found===1?'':'s');empty.hidden=found!==0;
 };
 input.addEventListener('input',update,{signal});
 for(const button of filters)button.addEventListener('click',()=>{selected=button.dataset.directoryFilter??'all';update();},{signal});
 app.querySelector('#rbDirectoryReset')?.addEventListener('click',()=>{input.value='';selected='all';update();input.focus();},{signal});
 update();
}
export function renderPortalShell(app:HTMLElement){ app.innerHTML=`<main class="portal-stage portal-stage--elite portal-command" aria-label="Rich Bizness command center">
 <header class="portal-topbar"><a class="portal-profile" href="${ROUTES.profile}"><span class="portal-profile__avatar" id="rbPortalAvatar">RB</span><span><small>RICH ID</small><strong id="rbPortalName">Connected member</strong><em id="rbPortalLevel">Connecting…</em></span></a><div class="portal-brand"><small>RICH BIZNESS LLC</small><strong>UNIVERSE</strong><span>COMMAND CENTER</span></div></header>
 <section class="pc-intro"><div><small>THE NEXT DIMENSION</small><h1>Your universe.<br><span>Your empire.</span></h1><p>One identity. Every experience.</p></div><div class="pc-sync"><span id="rbPortalStatus" role="status">Connecting dashboard…</span><button id="rbPortalRefresh" type="button" aria-label="Refresh dashboard">↻</button></div></section>
 <section class="pc-main"><section class="portal-world" aria-label="Universe destinations"><canvas id="portalMotionCanvas" class="portal-motion-canvas" aria-hidden="true"></canvas><div class="pc-city" aria-hidden="true"></div><div class="pc-orbit" aria-hidden="true"><div class="pc-spokes"></div><div class="pc-ring pc-ring-a"></div><div class="pc-ring pc-ring-b"></div><div class="pc-ring pc-ring-c"></div><div class="pc-aperture"></div></div><div class="portal-core"><small>OMNI CONNECTION</small><strong>PORTAL</strong><span id="rbPortalCoreHint">RICH ID LINK</span><b id="rbPortalXp">XP connecting…</b><i><u id="rbPortalProgress"></u></i></div><svg class="portal-dial-touch" viewBox="0 0 100 100" aria-hidden="true"><circle class="portal-dial-hit" cx="50" cy="50" r="38" fill="none" stroke="transparent" stroke-width="18"/></svg><nav class="portal-route-layer" aria-label="Eight universe destinations. Drag to turn or use the arrow keys.">${destinations.map((d,i)=>{const angle=i*Math.PI/4-Math.PI/2;return `<a class="portal-node" data-portal-focus="${d.key}" href="${d.href}" style="--x:${(50+38*Math.cos(angle)).toFixed(3)}%;--y:${(50+38*Math.sin(angle)).toFixed(3)}%;--tone:${d.color}"><span class="portal-node__icon">${d.icon}</span><span class="portal-node__copy"><strong>${d.label}</strong><small>${d.kicker}</small></span></a>`;}).join('')}</nav></section>
 <aside class="pc-control"><div class="pc-control-head"><h2>Quick access</h2><a class="pc-directory-jump" href="#rbDirectoryTitle">Browse directory ↓</a></div><section class="pc-selected" aria-label="Destination preview"><small id="rbPortalSelectedKicker">FEATURED WORLD</small><strong id="rbPortalSelectedTitle">Meta</strong><span id="rbPortalSelectedDetail">Explore the city with your avatar.</span><label class="pc-preview-picker">Destination<select id="rbPortalPreviewSelect" aria-label="Preview destination"><option value="">Browse destinations</option>${destinations.map(d=>`<option value="${d.key}">${d.label}</option>`).join('')}</select></label><a id="rbPortalSelectedLink" href="${ROUTES.meta}">Explore worlds ↗</a></section><div class="pc-actions"><a href="${ROUTES.search}">⌕ <span>Search</span></a><a href="${ROUTES.messages}">✦ <span>Messages</span><b id="rbPortalDM" hidden></b></a><a href="${ROUTES.notifications}">◌ <span>Alerts</span><b id="rbPortalAlerts" hidden></b></a><a href="${ROUTES.avatarCharacters}">◎ <span>Avatar Studio</span></a></div><a class="pc-feature" href="${ROUTES.avatar}"><small>ENTER THE NEXT DIMENSION</small><strong>Living world ↗</strong><span>Explore with your character</span></a><a class="pc-feature pc-feature-live" href="${ROUTES.live}"><small>LIVE CREATOR NETWORK</small><strong>Go live ↗</strong><span>Broadcast & connect</span></a></aside></section>
 <section class="portal-stats" aria-label="Rich ID statistics">${[['BALANCE','rbPortalBalance'],['RICH POINTS','rbPortalPoints'],['RANK','rbPortalRank'],['STATUS','rbPortalOnline']].map(([label,id])=>`<article><small>${label}</small><strong id="${id}">—</strong></article>`).join('')}</section>
 ${renderDirectory()}<footer class="pc-footer"><a href="${ROUTES.home}">← Home / Omni Dial</a><span>RICH BIZNESS UNIVERSE</span></footer></main>`;
}
export function bindPortalDestinations(app:HTMLElement,lifecycle:AbortController,isCurrent:()=>boolean){
 bindPortalDirectory(app,lifecycle.signal);
 const get=(id:string)=>app.querySelector<HTMLElement>('#'+id);
 const put=(id:string,value:unknown)=>{const el=get(id);if(el)el.textContent=String(value);};
 const selectDestination=(key:string)=>{const dest=destinations.find(d=>d.key===key);if(!dest||!isCurrent())return;put('rbPortalSelectedKicker',dest.kicker);put('rbPortalSelectedTitle',dest.label);put('rbPortalSelectedDetail',dest.detail);put('rbPortalCoreHint',dest.label.toUpperCase()+' LINK');const picker=get('rbPortalPreviewSelect') as HTMLSelectElement|null;if(picker)picker.value=key;const link=get('rbPortalSelectedLink') as HTMLAnchorElement|null;if(link){link.href=dest.href;link.textContent='Enter '+dest.label+' ↗';}app.querySelector('.portal-world')?.setAttribute('data-destination',dest.key);app.querySelector<HTMLElement>('.portal-world')?.style.setProperty('--selected-tone',dest.color);app.querySelectorAll<HTMLElement>('[data-portal-focus]').forEach(el=>el.classList.toggle('pc-selected-node',el.dataset.portalFocus===key));};
 const stage=app.querySelector<HTMLElement>('.portal-world');
 const rotating=stage?bindPortalDial(stage,destinations.map(d=>d.key),selectDestination,lifecycle.signal):()=>false;
 const picker=get('rbPortalPreviewSelect') as HTMLSelectElement|null;picker?.addEventListener('change',()=>{if(picker.value)selectDestination(picker.value);},{signal:lifecycle.signal});
 app.querySelectorAll<HTMLElement>('[data-portal-focus]').forEach(el=>{const focus=()=>selectDestination(el.dataset.portalFocus??'');el.addEventListener('focus',focus,{signal:lifecycle.signal});el.addEventListener('pointerenter',()=>{if(!rotating())focus();},{signal:lifecycle.signal,passive:true});});
}
