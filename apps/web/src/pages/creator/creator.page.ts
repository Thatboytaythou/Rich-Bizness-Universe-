import { audienceGrowthMarkup } from './audience-growth';
import {dimensions,dimensionKeys,entryPath} from './dimension-routes';
import {mountEliteCapabilities} from '../../core/elite/elite-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import {creatorBasics,moneyBoundary,xpMoneyBoundary} from '../../core/onboarding/start-here';
import './creator-layout.css';
import './creator.css';

type Row=Record<string,any>;
type CleanupHost=Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null};
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const money=(v:unknown,c='usd')=>{if(v==null||!Number.isSafeInteger(Number(v)))return '—';try{return new Intl.NumberFormat('en-US',{style:'currency',currency:String(c||'usd').toUpperCase()}).format(Number(v)/100);}catch{return '—';}};
const safeMedia=(v:unknown)=>{if(typeof v!=='string'||!v.trim())return '';try{const u=new URL(String(v||''),location.origin);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return'';}};
const safeRoute=(v:string)=>{try{const u=new URL(v,location.origin);return u.origin===location.origin?`${u.pathname}${u.search}${u.hash}`:'/creator.html';}catch{return'/creator.html';}};

export async function mount():Promise<void>{
 const root=document.querySelector<HTMLElement>('#app');if(!root)throw new Error('Missing #app');
 const mountEpoch=root.dataset.pageEpoch??'';
 let destroyed=false,requestId=0;
 const viewer=getAuthSnapshot().user;if(!viewer){location.replace('/tap-in.html?next=%2Fcreator.html');return;}
 const user=viewer;
 const isCurrent=()=>!destroyed&&getAuthSnapshot().user?.id===user.id&&root.dataset.pageEpoch===mountEpoch&&root.dataset.pageOwner==='rich-bizness-creator-v4';
 const icon=(path:string)=>`<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 root.innerHTML=`<main class="creator-shell"><div class="creator-wrap">
  <header class="creator-head" data-creator-header>
   <a href="/portal.html" aria-label="Back to Portal">←</a><h1>Creator Studio</h1>
  </header>
  <section id="creatorHero" class="creator-hero" aria-labelledby="creatorTitle">
   <div class="creator-hero__copy">
    <h2 id="creatorTitle">Your studio</h2>
    <p id="creatorTagline">Shape your page, post a drop or go live.</p>
    <a class="creator-profile" href="/profile.html">View profile <span aria-hidden="true">↗</span></a>
    <nav class="creator-actions" aria-label="Studio shortcuts">
     <a class="creator-btn primary" href="/upload.html">${icon('M12 5v14M5 12h14')}Create drop</a>
     <a class="creator-btn" href="/live.html">${icon('M12 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4M7.8 7.8a6 6 0 0 0 0 8.4m8.4-8.4a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14')}Go live</a>
     <a class="creator-btn" href="/store.html">${icon('M5 8h14l1 13H4L5 8Zm4 2V6a3 3 0 0 1 6 0v4')}Manage store</a>
     <a class="creator-btn" href="/creator-dimensions.html">${icon('M4 21v-10a8 8 0 0 1 16 0v10M8 21V11a4 4 0 0 1 8 0v10M2 21h20')}Secret Dimensions</a>
    </nav>
   </div>
  </section>
  <aside class="creator-sync"><p id="creatorStatus" role="status"></p><button type="button" id="creatorRetry" hidden>Retry</button></aside>
  <section id="creatorMetrics" class="creator-metrics" aria-label="Studio totals"></section>
  <div id="creatorEliteCapabilities"></div>
  <nav id="creatorTabs" class="creator-tabs" aria-label="Studio sections"></nav>
  <section id="creatorContent"></section>
 </div></main>`;
 const stopElite=mountEliteCapabilities(root.querySelector('#creatorEliteCapabilities'),'creator',isCurrent);
 const hero=root.querySelector<HTMLElement>('#creatorHero')!,metrics=root.querySelector<HTMLElement>('#creatorMetrics')!,tabs=root.querySelector<HTMLElement>('#creatorTabs')!,content=root.querySelector<HTMLElement>('#creatorContent')!,status=root.querySelector<HTMLElement>('#creatorStatus')!;
 let receiptState='idle',receiptRows:Row[]=[],receiptLimited=false;
 let lane='overview',profile:Row={},settings:Row={},balance:Row={},tracks:Row[]=[],products:Row[]=[],streams:Row[]=[],worlds:Row[]=[],games:Row[]=[],posts:Row[]=[],alerts=0,loading=false,queued=false,refreshTimer:number|undefined;
 const retry=root.querySelector<HTMLButtonElement>('#creatorRetry')!;
 let editing=false,saving=false;
 let audienceState='idle',audienceData:Row={};
 const parts=['Profile','Brand','Balances','Music','Products','Live','Worlds','Feed','Followers','Games'];
 let missing=new Set<number>();
 const available=(...indexes:number[])=>indexes.every(i=>!missing.has(i));
 const channels:ReturnType<typeof supabase.channel>[]=[];
 const lanes=[['overview','Overview'],['brand','Brand'],['content','Content'],['audience','Audience'],['money','Money'],['dimensions','Secret Door']];
 const setStatus=(m:string,e=false)=>{if(!isCurrent())return;status.textContent=m;status.dataset.error=String(e);};
 const card=(title:string,subtitle:string,url:string,image?:unknown,badge='CREATOR',meta='')=>{const fallback=badge==='01 BRAND'?'/images/brand/rb-skyline-mobile.webp':badge==='02 CONTENT'?'/images/districts/upload.webp':badge==='03 MONEY'?'/images/districts/creator-money.svg':badge==='04 SECRET'?'/images/districts/vault.webp':'/images/districts/creator.webp';const art=safeMedia(image)||fallback;return `<article class="creator-card"><div class="creator-card__media"><img src="${esc(art)}" data-fallback="${fallback}" alt="" decoding="async" loading="lazy"><span class="creator-card__badge">${esc(badge)}</span></div><div class="creator-card__body"><h3>${esc(title)}</h3><p>${esc(subtitle)}</p>${meta?`<div class="creator-card__meta"><span>${esc(meta)}</span></div>`:''}<div class="creator-card__actions"><a href="${esc(safeRoute(url))}" aria-label="Open ${esc(title)}">Open ↗︎</a></div></div></article>`;};
 const syncLaneUrl=()=>{const url=new URL(location.href);if(lane==='overview')url.searchParams.delete('lane');else url.searchParams.set('lane',lane);history.replaceState(null,'',`${url.pathname}${url.search}${url.hash}`);};
 const setHeroArt=(art:string)=>hero.style.setProperty('--creator-hero',`url("${art.replaceAll('"','%22')}")`);
 const defaultArt='/images/districts/creator.webp';
 const wallpapers=[
  ['Use profile banner or default',''],['Rich Bizness skyline','/images/brand/rb-skyline-mobile.webp'],
  ['Creator Studio','/images/districts/creator.webp'],['Secret garden','/images/districts/vault.webp']
 ];
 const themes=['smoke-cloud','cinematic','neon'];
 const drawTabs=()=>{if(!isCurrent())return;tabs.innerHTML=lanes.map(([k,l])=>`<button class="creator-tab ${lane===k?'active':''}" aria-pressed="${lane===k}" aria-controls="creatorContent" data-lane="${k}">${l}</button>`).join('');tabs.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach(b=>b.onclick=()=>{const next=b.dataset.lane||'overview';if(!lanes.some(([key])=>key===next))return;if(saving||next===lane)return;if(editing&&!window.confirm('Discard your unsaved changes?'))return;editing=false;lane=next;syncLaneUrl();drawTabs();render();
   tabs.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
   if(tabs.getBoundingClientRect().bottom>window.innerHeight*.56)tabs.scrollIntoView({block:'start'});
  });};
 const render=()=>{
  if(!isCurrent())return;
  const art=safeMedia(settings.hero_background_url)||safeMedia(profile.banner_url)||defaultArt;setHeroArt(art);hero.dataset.studioTheme=themes.includes(settings.page_theme)?settings.page_theme:'smoke-cloud';root.querySelector<HTMLElement>('#creatorTitle')!.textContent=settings.creator_title||profile.display_name||'Your studio';root.querySelector<HTMLElement>('#creatorTagline')!.textContent=settings.creator_tagline||profile.bio||'Shape your page, post a drop or go live.';
  const walletValue=(cents:unknown)=>money(cents,balance.currency)==='—'
   ? `<span class="creator-unknown">${available(2)?'Not reported':'Unavailable'}</span>`
   : money(cents,balance.currency);
  metrics.innerHTML=`<article><small>AVAILABLE</small><strong>${walletValue(balance.available_cents)}</strong></article><article><small>PENDING</small><strong>${walletValue(balance.pending_cents)}</strong></article><article><small>RECENT STUDIO ITEMS</small><strong>${available(3,4,5,7)?posts.length+tracks.length+products.length+streams.length:'—'}</strong></article><article><small>FREE ALERT FOLLOWERS</small><strong>${(available(8)?alerts.toLocaleString():'—')}</strong></article>`;
  if(lane==='overview')content.innerHTML=`<section class="creator-section"><header><div><p>OVERVIEW</p><h2>Your workspace</h2></div><a class="creator-btn primary" href="/upload.html">NEW DROP</a></header><section class="creator-section" aria-label="First release"><h3>Make your first release</h3><p>${creatorBasics} Publishing and views alone don’t pay.</p><a class="creator-btn" href="/upload.html?view=releases">MY RELEASES</a> <a class="creator-btn" href="/creator.html?lane=audience">AUDIENCE GROWTH</a></section><div class="creator-grid">${card('Brand Command','Public identity, theme and featured content','/creator.html?lane=brand',settings.hero_background_url||profile.banner_url,'01 BRAND')}${card('Content Engine',`${(available(3,4,5,7)?posts.length+tracks.length+products.length+streams.length:'—')} recent studio items`,'/creator.html?lane=content',tracks[0]?.cover_url||products[0]?.image_url,'02 CONTENT')}${card('Money Position',money(balance.available_cents,balance.currency)==='—'?'View balances and receipts':`${money(balance.available_cents,balance.currency)} available`,'/creator.html?lane=money',undefined,'03 MONEY')}${card('Secret Door','Review access to your four creator spaces','/creator-dimensions.html',undefined,'04 SECRET')}</div></section>`;
  else if(lane==='brand'){
   if(!available(1,3,4,5,6,9)){content.innerHTML='<div class="creator-empty">Retry the missing brand sources before editing. Your saved features are unchanged.</div>';return;}
   content.innerHTML=`<section class="creator-section"><header><div><p>PUBLIC CREATOR IDENTITY</p><h2>Control your universe</h2></div></header><form id="creatorForm" class="creator-form"><div class="creator-form-row"><input id="creatorTitleInput" maxlength="100" placeholder="Creator title" value="${esc(settings.creator_title)}"><input id="creatorTaglineInput" maxlength="180" placeholder="Creator tagline" value="${esc(settings.creator_tagline)}"></div><div class="creator-form-row"><input id="heroBackground" placeholder="Hero background URL" value="${esc(settings.hero_background_url)}"><input id="heroVideo" placeholder="Hero video URL" value="${esc(settings.hero_video_url)}"></div><div class="creator-form-row"><select id="pageTheme"><option value="smoke-cloud">SMOKE CLOUD</option><option value="cinematic">CINEMATIC</option><option value="neon">NEON</option></select><select id="introStyle"><option value="cinematic">CINEMATIC</option><option value="clean">CLEAN</option><option value="portal">PORTAL</option></select></div><div class="creator-form-row"><select id="monetizationStyle"><option value="premium">PREMIUM</option><option value="balanced">BALANCED</option><option value="community">COMMUNITY</option></select><select id="featuredTrack"><option value="">NO FEATURED TRACK</option>${tracks.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select></div><div class="creator-form-row"><select id="featuredProduct"><option value="">NO FEATURED PRODUCT</option>${products.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select><select id="featuredLive"><option value="">NO FEATURED LIVE</option>${streams.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select></div><div class="creator-form-row"><select id="featuredWorld"><option value="">NO FEATURED WORLD</option>${worlds.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select><select id="featuredGame"><option value="">NO FEATURED GAME</option>${games.map(r=>`<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select></div><div class="creator-form-row"><label><input id="showMusic" type="checkbox" ${settings.show_music!==false?'checked':''}> SHOW MUSIC</label><label><input id="showStore" type="checkbox" ${settings.show_store!==false?'checked':''}> SHOW STORE</label></div><div class="creator-form-row"><label><input id="showLive" type="checkbox" ${settings.show_live!==false?'checked':''}> SHOW LIVE</label><label><input id="showMeta" type="checkbox" ${settings.show_meta!==false?'checked':''}> SHOW META</label></div><div class="creator-form-row"><label><input id="showGallery" type="checkbox" ${settings.show_gallery!==false?'checked':''}> SHOW GALLERY</label><label><input id="showGames" type="checkbox" ${settings.show_games!==false?'checked':''}> SHOW GAMES</label></div><button class="creator-btn primary" type="submit">SAVE CREATOR UNIVERSE</button></form></section>`;
   const set=(id:string,v:unknown)=>{const el=root.querySelector<HTMLSelectElement>(`#${id}`);if(el&&v!=null){if(v!==''&&id.startsWith('featured')&& !Array.from(el.options).some(option=>option.value===String(v)))el.add(new Option('Current selection · outside recent results',String(v)));el.value=String(v);}};set('pageTheme',settings.page_theme||'smoke-cloud');set('introStyle',settings.intro_style||'cinematic');set('monetizationStyle',settings.monetization_style||'premium');set('featuredTrack',settings.featured_track_id||'');set('featuredProduct',settings.featured_product_id||'');set('featuredLive',settings.featured_live_id||'');set('featuredWorld',settings.featured_world_id||'');set('featuredGame',settings.featured_game_id||'');
   const form=root.querySelector<HTMLFormElement>('#creatorForm')!;
   const field=form.querySelector<HTMLInputElement>('#heroBackground')!;
   field.insertAdjacentHTML('beforebegin',`<label for="wallpaperPreset">Studio wallpaper</label><select id="wallpaperPreset"><option value="keep">Choose a wallpaper…</option>${wallpapers.map(([name,url])=>`<option value="${url}">${name}</option>`).join('')}</select>`);
   field.setAttribute('aria-label','Custom wallpaper URL');
   const preset=form.querySelector<HTMLSelectElement>('#wallpaperPreset')!;
   const theme=form.querySelector<HTMLSelectElement>('#pageTheme')!;
   const preview=()=>{setHeroArt(safeMedia(field.value)||safeMedia(profile.banner_url)||defaultArt);hero.dataset.studioTheme=themes.includes(theme.value)?theme.value:'smoke-cloud';};
   preset.addEventListener('change',()=>{if(preset.value==='keep')return;field.value=preset.value;editing=true;preview();});
   field.addEventListener('change',preview);
   theme.addEventListener('change',preview);
   form.oninput=form.onchange=()=>{editing=true;};
   form.onsubmit=async e=>{e.preventDefault();if(!isCurrent()||saving)return;const heroBackground=root.querySelector<HTMLInputElement>('#heroBackground')!.value.trim(),heroVideo=root.querySelector<HTMLInputElement>('#heroVideo')!.value.trim();if(heroBackground&&!safeMedia(heroBackground))return setStatus('Wallpaper must use HTTP or HTTPS.',true);if(heroVideo&&!safeMedia(heroVideo))return setStatus('Hero video must use HTTP or HTTPS.',true);const payload={creator_title:root.querySelector<HTMLInputElement>('#creatorTitleInput')!.value.trim(),creator_tagline:root.querySelector<HTMLInputElement>('#creatorTaglineInput')!.value.trim(),hero_background_url:heroBackground||null,hero_video_url:heroVideo||null,page_theme:root.querySelector<HTMLSelectElement>('#pageTheme')!.value,intro_style:root.querySelector<HTMLSelectElement>('#introStyle')!.value,monetization_style:root.querySelector<HTMLSelectElement>('#monetizationStyle')!.value,featured_track_id:root.querySelector<HTMLSelectElement>('#featuredTrack')!.value||null,featured_product_id:root.querySelector<HTMLSelectElement>('#featuredProduct')!.value||null,featured_live_id:root.querySelector<HTMLSelectElement>('#featuredLive')!.value||null,featured_world_id:root.querySelector<HTMLSelectElement>('#featuredWorld')!.value||null,featured_game_id:root.querySelector<HTMLSelectElement>('#featuredGame')!.value||null,show_music:root.querySelector<HTMLInputElement>('#showMusic')!.checked,show_store:root.querySelector<HTMLInputElement>('#showStore')!.checked,show_live:root.querySelector<HTMLInputElement>('#showLive')!.checked,show_meta:root.querySelector<HTMLInputElement>('#showMeta')!.checked,show_gallery:root.querySelector<HTMLInputElement>('#showGallery')!.checked,show_games:root.querySelector<HTMLInputElement>('#showGames')!.checked};saving=true;const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLSelectElement>('input:enabled,button:enabled,select:enabled'));controls.forEach(control=>control.disabled=true);setStatus('Saving brand…');try{const{error}=await supabase.rpc('rb_creator_save_page',{p_payload:payload});if(!isCurrent())return;if(error)return setStatus(error.message,true);editing=false;setStatus('Brand saved.');}catch{if(isCurrent())setStatus('Save could not be confirmed. Check your brand before retrying.',true);return;}finally{saving=false;controls.forEach(control=>control.disabled=false);}await load();};
  }else if(lane==='content'){const rows=[...posts.map(r=>card(r.title||r.body||'Feed Drop',r.section||r.post_type||'feed',`/feed.html?post=${r.id}`,r.thumbnail_url||r.cover_url||r.media_url,'FEED',`${Number(r.view_count??0).toLocaleString()} views`)),...tracks.map(r=>card(r.title||'Music Drop',r.genre||'music',`/music.html?track=${r.id}`,r.cover_url,'MUSIC',`${Number(r.play_count??0).toLocaleString()} plays`)),...products.map(r=>card(r.title||'Store Drop',money(r.price_cents,r.currency),`/store.html?product=${r.id}`,r.image_url||r.cover_url,'STORE',`${Number(r.sales_count??0).toLocaleString()} sold`)),...streams.map(r=>card(r.title||'Live Broadcast',r.status||'live',`/live.html?stream=${r.id}`,r.thumbnail_url||r.cover_url,'LIVE',`${Number(r.viewer_count??0).toLocaleString()} viewers`))];content.innerHTML=`<section class="creator-section"><header><div><p>RECENT STUDIO ITEMS</p><h2>Content command</h2><p>This snapshot covers Feed, Music, Store and Live. Open My Releases for your published audio, video and gameplay clips.</p><a class="creator-btn" href="/upload.html?view=releases">MY RELEASES</a></div><a class="creator-btn primary" href="/upload.html">CREATE DROP</a></header><div class="creator-grid">${rows.join('')||'<div class="creator-empty">Your creator content will appear here.</div>'}</div></section>`;
  }else if(lane==='audience'){
   if(audienceState!=='ready'){
    content.innerHTML=`<section class="creator-section"><h2>Audience Growth</h2><p role="status">${audienceState==='error'?'Couldn’t load the audience chart.':'Loading audience activity…'}</p>${audienceState==='error'?'<button class="creator-btn" id="audienceRetry" type="button">Try again</button>':''}</section>`;
    content.querySelector<HTMLButtonElement>('#audienceRetry')?.addEventListener('click',()=>void loadAudience());
    if(audienceState==='idle')void loadAudience();
   }else {
    content.innerHTML=audienceGrowthMarkup(audienceData);
    const form=content.querySelector<HTMLFormElement>('#audienceGrowthForm')!;
    form.oninput=()=>{editing=true;};
    form.onsubmit=async e=>{
     e.preventDefault();if(saving||!isCurrent())return;
     const fields=new FormData(form),say=form.querySelector<HTMLElement>('[data-audience-status]')!;
     const button=form.querySelector<HTMLButtonElement>('button')!;
     saving=true;button.disabled=true;say.textContent='Saving…';
     try {
      const {data,error}=await supabase.rpc('rb_save_audience_preferences',{
       p_focus:String(fields.get('focus')),p_niche:String(fields.get('niche')),p_cadence:Number(fields.get('cadence')),p_area:String(fields.get('area')||'')||null,
      }).abortSignal(lifetime.signal);
      if(!isCurrent())return;
      if(error||data!==true)throw Error('Not saved');
      editing=false;await loadAudience();
      const saved=content.querySelector<HTMLElement>('[data-audience-status]');if(saved)saved.textContent='Growth rules saved.';
     }catch{if(isCurrent())say.textContent='Couldn’t save your rules. Try again.';}
     finally{saving=false;button.disabled=false;}
    };
   }
  }else if(lane==='money'){content.innerHTML=`<section class="creator-section"><header><div><p>CREATOR WALLET</p><h2>Revenue position</h2><p>Recorded ledger amounts, not a guarantee of payout eligibility. Alert members are free notification followers, not paid subscriptions.</p><p>${xpMoneyBoundary} ${moneyBoundary}</p></div></header><div class="creator-metrics"><article><small>RECORDED EARNINGS</small><strong>${walletValue(balance.earned_cents)}</strong></article><article><small>LEDGER AVAILABLE</small><strong>${walletValue(balance.available_cents)}</strong></article><article><small>LEDGER PENDING</small><strong>${walletValue(balance.pending_cents)}</strong></article><article><small>RECORDED PAYOUTS</small><strong>${walletValue(balance.paid_out_cents)}</strong></article></div><div class="creator-actions"><a class="creator-btn primary" href="/settings.html">ACCOUNT SETTINGS</a><a class="creator-btn" href="/store.html">OPEN STORE</a><a class="creator-btn" href="/live.html">OPEN LIVE</a><a class="creator-btn" href="/creator-dimensions.html">CREATOR ACCESS</a><a class="creator-btn" href="/notifications.html">${(available(8)?alerts.toLocaleString():'—')} FREE ALERT FOLLOWERS</a></div><section class="creator-receipts"><header><h3>Recent live payment receipts</h3><button type="button" class="creator-btn" id="rbCreatorReceipts" ${receiptState==='loading'?'disabled':''}>${receiptState==='loading'?'CHECKING…':'REFRESH RECEIPTS'}</button></header><p>Read-only history, up to 50 gifts and 50 room purchases from the latest 30 rooms. Not a payout statement.</p>${receiptState==='error'?'<p role="status">Receipt verification unavailable. No payment is confirmed by this screen.</p>':receiptState==='ready'?(receiptRows.map(row=>`<article><div><strong>${row.kind==='tip'?'LIVE GIFT':'ROOM ACCESS'}</strong><small>${esc(String(row.created_at??'').slice(0,10))} · ${esc(row.state)}</small></div><div><strong>${money(row.amount_cents,row.currency)}</strong><small>${row.state==='paid'?'Recorded creator share '+money(row.creator_amount_cents,row.currency):'Share not confirmed'}</small></div></article>`).join('')||'<p>No recent receipts found.</p>')+(receiptLimited?'<p>Results limited to recent activity.</p>':''):'<p>Refresh to securely retrieve your receipt history.</p>'}</section></section>`;root.querySelector<HTMLButtonElement>('#rbCreatorReceipts')?.addEventListener('click',()=>void loadReceipts());}
  else content.innerHTML=`<section class="creator-section">
   <header><div><p>SECRET DOOR</p><h2>Creator Dimensions</h2></div>
    <a class="creator-btn primary" href="/creator-dimensions.html">All access requests</a></header>
   <div class="creator-grid">${dimensionKeys.map(key=>{
     const item=dimensions[key];
     return card(item.label,item.description,entryPath(key),item.art,'CREATOR ACCESS');
   }).join('')}</div>
   <a class="creator-profile" href="/rb-secret-door.html">Explore the world directory ↗︎</a>
  </section>`;
 };
 const loadAudience=async()=>{
  if(!isCurrent()||audienceState==='loading')return;
  audienceState='loading';
  const ctrl=new AbortController(),stop=()=>ctrl.abort();
  lifetime.signal.addEventListener('abort',stop,{once:true});
  const timer=window.setTimeout(stop,8000);
  try {
   const [primary,playback]=await Promise.allSettled([
    supabase.rpc('rb_audience_growth_snapshot',{}).abortSignal(ctrl.signal),
    supabase.rpc('rb_release_playback_snapshot',{}).abortSignal(ctrl.signal),
   ]);
   if(!isCurrent()||primary.status!=='fulfilled')throw Error('Audience unavailable');
   const {data,error}=primary.value;
   if(error||!data||typeof data!=='object'||Array.isArray(data))throw Error('Audience unavailable');
   audienceData={...data,playbackStats:playback.status==='fulfilled'&&!playback.value.error&&Array.isArray(playback.value.data)?playback.value.data:null};audienceState='ready';
  }catch{audienceState='error';}
  finally{
   clearTimeout(timer);lifetime.signal.removeEventListener('abort',stop);
   if(isCurrent()&&lane==='audience')render();
  }
 };
 const loadReceipts=async()=>{if(!isCurrent()||receiptState==='loading')return;receiptState='loading';render();const controller=new AbortController();const stop=()=>controller.abort();lifetime.signal.addEventListener('abort',stop,{once:true});const timer=window.setTimeout(stop,12000);try{const {data}=await supabase.auth.getSession();if(!data.session||data.session.user.id!==user.id)throw Error('Session unavailable');const response=await fetch('/api/live/checkout?view=creator_receipts',{headers:{Authorization:'Bearer '+data.session.access_token},signal:controller.signal,cache:'no-store'});const result=await response.json();if(!response.ok||result.ok!==true||!Array.isArray(result.receipts))throw Error('Receipt verification failed');if(!isCurrent())return;receiptRows=result.receipts.slice(0,100);receiptLimited=result.limited===true;receiptState='ready';}catch{if(isCurrent()){receiptRows=[];receiptState='error';}}finally{clearTimeout(timer);lifetime.signal.removeEventListener('abort',stop);if(isCurrent()&&lane==='money')render();}};
 const load=async()=>{
  if(!isCurrent())return;if(loading){queued=true;return;}if(editing||saving)return;loading=true;retry.hidden=true;setStatus('Updating your studio…');const current=++requestId;
  try{
   const id=user.id;
   type Result={data:any;count?:number|null;error:unknown};
   const requests:Array<(signal:AbortSignal)=>PromiseLike<Result>>= [
    signal=>supabase.from('profiles').select('*').eq('id',id).abortSignal(signal).maybeSingle(),
    signal=>supabase.from('creator_page_settings').select('*').eq('user_id',id).abortSignal(signal).maybeSingle(),
    signal=>supabase.from('creator_available_balances').select('*').eq('artist_user_id',id).abortSignal(signal).maybeSingle(),
    signal=>supabase.from('music_tracks').select('*').eq('user_id',id).order('created_at',{ascending:false}).limit(30).abortSignal(signal),
    signal=>supabase.from('products').select('*').eq('seller_id',id).order('created_at',{ascending:false}).limit(30).abortSignal(signal),
    signal=>supabase.from('live_streams').select('id,creator_id,title,status,thumbnail_url,cover_url,viewer_count,created_at').eq('creator_id',id).order('created_at',{ascending:false}).limit(30).abortSignal(signal),
    signal=>supabase.from('meta_worlds').select('*').eq('owner_id',id).order('created_at',{ascending:false}).limit(30).abortSignal(signal),
    signal=>supabase.from('feed_posts').select('*').eq('user_id',id).order('created_at',{ascending:false}).limit(30).abortSignal(signal),
    signal=>supabase.from('creator_alert_subscriptions').select('id',{count:'exact',head:true}).eq('creator_id',id).eq('is_active',true).abortSignal(signal),
    signal=>supabase.from('games').select('*').eq('is_active',true).order('created_at',{ascending:false}).limit(30).abortSignal(signal)
   ];
   const r=await Promise.all(requests.map(async query=>{
     const controller=new AbortController(),stop=()=>controller.abort();
     lifetime.signal.addEventListener('abort',stop,{once:true});
     const timer=window.setTimeout(stop,12000);
     try{return await query(controller.signal);}
     catch{return {data:null,count:null,error:true};}
     finally{clearTimeout(timer);lifetime.signal.removeEventListener('abort',stop);}
   }));
   if(!isCurrent()||current!==requestId)return;
   if(editing||saving){setStatus('Your brand draft is open. Refresh paused.');return;}
   missing=new Set(r.flatMap((item,i)=>item.error?[i]:[]));
   retry.hidden=missing.size===0;
   profile=r[0]?.data||{};settings=r[1]?.data||{};balance=r[2]?.data||{};tracks=r[3]?.data||[];products=r[4]?.data||[];streams=r[5]?.data||[];worlds=r[6]?.data||[];posts=r[7]?.data||[];alerts=r[8]?.count||0;games=r[9]?.data||[];
   drawTabs();render();setStatus(missing.size?'Unavailable right now · '+[...missing].map(i=>parts[i]).join(', '):'Studio up to date',missing.size>0);
  }catch{if(isCurrent()){retry.hidden=false;setStatus('Studio could not refresh. Try again.',true);}}finally{loading=false;if(queued&&isCurrent()){queued=false;void load();}}
 };
 const requestedLane=new URLSearchParams(location.search).get('lane');if(requestedLane&&lanes.some(([key])=>key===requestedLane))lane=requestedLane;
 const lifetime=new AbortController();
 content.addEventListener('error',event=>{
   const image=event.target;
   if(!isCurrent()||!(image instanceof HTMLImageElement)||!image.dataset.fallback)return;
   const fallback=image.dataset.fallback;delete image.dataset.fallback;
   if(image.getAttribute('src')!==fallback)image.src=fallback;
 },{capture:true,signal:lifetime.signal});
 retry.onclick=()=>void load();
 const recover=()=>{if(isCurrent()&&document.visibilityState==='visible'){clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>void load(),180);}};window.addEventListener('online',recover,{signal:lifetime.signal});document.addEventListener('visibilitychange',recover,{signal:lifetime.signal});
 const cleanup=async()=>{if(destroyed)return;destroyed=true;stopElite();lifetime.abort();requestId++;clearTimeout(refreshTimer);await Promise.allSettled(channels.map(c=>supabase.removeChannel(c)));};(window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',()=>void cleanup(),{once:true,signal:lifetime.signal});
 await load();if(!isCurrent())return;
 const realtimeOwners:[string,string][]=[['creator_page_settings','user_id'],['creator_available_balances','artist_user_id'],['creator_alert_subscriptions','creator_id']];
 realtimeOwners.forEach(([table,column])=>channels.push(supabase.channel(`creator:${mountEpoch}:${table}:${user.id}`).on('postgres_changes',{event:'*',schema:'public',table,filter:`${column}=eq.${user.id}`},()=>{clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>void load(),180);}).subscribe()));

}
