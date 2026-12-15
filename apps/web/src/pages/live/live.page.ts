import {bindDeviceCopy} from './device-copy';
import {enterDeviceCaptureAudioSession,hostMicOptions} from './device-mic';
import {playableItems} from '../../features/watch/watch.media';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import {recentPaidReceipts} from './live.receipts';
import './live.gifts.css';
import type { Room, LocalAudioTrack, LocalVideoTrack } from 'livekit-client';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/broadcast-cinema-podcast.css';
import '../../styles/live-studio.css';

type Row = Record<string, any>;
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
const money = (value: unknown) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value ?? 0) / 100);
const liveNow = (row: Row) => String(row.status ?? '').toLowerCase() === 'live';
const safeMedia = (value: unknown) => { if(typeof value!=='string'||!value.trim())return '';try { const url = new URL(String(value ?? ''), location.origin); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };

function lockMedia(element: HTMLMediaElement, className: string) {
  element.className = className;
  element.setAttribute('playsinline', 'true');
  element.setAttribute('webkit-playsinline', 'true');
  element.setAttribute('controlsList', 'nodownload noremoteplayback');
  element.disableRemotePlayback = true;
  if (element instanceof HTMLVideoElement) element.disablePictureInPicture = true;
  return element;
}

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const mountEpoch = root.dataset.pageEpoch ?? '';

  let disposed = false;
  const identity=bindSectionIdentity(root);
  const isCurrent = () =>identity.current()&&!disposed && root.dataset.pageEpoch === mountEpoch && root.dataset.pageOwner === 'rich-bizness-live-v5';

  const auth = await getAuthSnapshot();
  if (root.dataset.pageEpoch !== mountEpoch) return;
  const user = auth.session?.user ?? null;
  const userId = user?.id ?? null;
  const requireUser = () => {
    if (user) return true;
    location.assign(`/tap-in.html?next=${encodeURIComponent(location.pathname + location.search)}`);
    return false;
  };

  let snapshotBusy = false;
  let snapshotQueued = false;
  let snapshotEpoch = 0;
  let actionBusy = false;
  let checkoutBusy=false;let checkoutNotice='';let receiptCheck:AbortController|undefined;
  let active: Row | null = null;
  let lane = 'live';
  let profile: Row = {};
  let metrics: Row = {};
  let streams: Row[] = [];
  let chatRows: Row[] = [];
  let activityRows: Row[] = [];
  let memberRows: Row[] = [];
  let tipRows: Row[] = [];
  let purchaseRows: Row[] = [];
  let alerts = new Set<string>();
  let categories: Row[] = [];
  let selectedCategory = 'family-bizness';
  let activeHostStream: Row | null = null;
  let catalogChannel: Channel | null = null;
  let roomChannel: Channel | null = null;
  let viewerRoom: Room | null = null;
  let viewerJoinedStreamId: string | null = null;
  let viewerDisconnecting = false;
  let viewerStarting = false;
  let roomEpoch = 0;
  let hostRoom: Room | null = null;
  let hostVideo: LocalVideoTrack | null = null;
  let hostAudio: LocalAudioTrack | null = null;
  let restoreHostAudioSession: (() => void) | null = null;
  let heartbeat = 0;
  let hostStarting = false;
  let hostEnding = false;
  const viewerElements = new Set<HTMLMediaElement>();

  const setStreamUrl = (stream: Row | null) => {
    if (!isCurrent()) return;
    const url = new URL(location.href);
    if (stream?.id) url.searchParams.set('stream', String(stream.id));
    else url.searchParams.delete('stream');
    history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  };

  const recordViewerLeave = async (streamId: string | null, source: string) => {
    if (!user || !streamId || getAuthSnapshot().user?.id!==user.id) return;
    const { error } = await supabase.rpc('rb_live_action', { p_action: 'leave', p_stream_id: streamId, p_payload: { source } });
    if (error) console.error('Live leave action failed', error);
  };

  const disconnectViewer = async (record = true, source = 'livekit-viewer') => {
    if (viewerDisconnecting) return;
    viewerDisconnecting = true;
    const room = viewerRoom;
    const joinedStreamId = viewerJoinedStreamId;
    viewerRoom = null;
    viewerJoinedStreamId = null;
    try {
      viewerElements.forEach((element) => { element.pause(); element.srcObject = null; element.remove(); });
      viewerElements.clear();
      if (room) await room.disconnect().catch(() => undefined);
      if (record) await recordViewerLeave(joinedStreamId, source);
    } finally {
      viewerDisconnecting = false;
    }
  };

  const stopHost = async (revealCopy = false) => {
    const finalizedCopy = deviceCopy.end(revealCopy);
    if (heartbeat) window.clearInterval(heartbeat);
    heartbeat = 0;
    const video = hostVideo, audio = hostAudio, room = hostRoom, restoreAudioSession = restoreHostAudioSession;
    restoreHostAudioSession = null;
    hostVideo = null;
    hostAudio = null;
    hostRoom = null;
    video?.detach().forEach((element) => element.remove());
    audio?.detach().forEach((element) => element.remove());
    // End the connection without destroying borrowed tracks until the recorder flushes.
    const disconnect = room?.disconnect(false).catch(() => undefined);
    await finalizedCopy;
    video?.stop();
    audio?.stop();
    restoreAudioSession?.();
    await disconnect;
  };

  const initialStudio = user ? await supabase.rpc('rb_go_live_bootstrap', {}) : { data: {}, error: null };
  if (root.dataset.pageEpoch !== mountEpoch) return;
  categories = ((initialStudio.data as Row)?.categories ?? []) as Row[];
  activeHostStream = (initialStudio.data as Row)?.active_stream ?? null;
  selectedCategory = String(activeHostStream?.category ?? categories[0]?.slug ?? selectedCategory);

  root.innerHTML = `<main class="media-ultimate live-mobile-safe live-command-v4"><div class="media-ultimate__wrap">
    <header class="media-ultimate__head"><a href="/portal.html" aria-label="Back to Portal">←</a><div><p>RICH BIZNESS LLC • GLOBAL LIVE NETWORK</p><h1>WE LIT🔥</h1></div><span class="media-ultimate__status">${user ? '● RICH ID CONNECTED' : 'PUBLIC SIGNAL'}</span></header>
    <nav class="live-network-rail" aria-label="Live universe connections"><a href="/feed.html"><b>◫</b><span>FEED</span></a><a href="/watch.html"><b>📺</b><span>WATCH</span></a><a href="/podcast.html"><b>◌</b><span>PODCAST</span></a><a href="/radio.html"><b>◉</b><span>RADIO</span></a><a href="/music.html"><b>♪</b><span>MUSIC</span></a><a href="/sports.html"><b>🏆</b><span>SPORTS</span></a></nav>
    <section id="liveHero" class="media-ultimate__hero live-hero-clean"></section>
    <section id="liveMetrics" class="media-ultimate__metrics"></section>
    <nav class="media-ultimate__tabs">${[['live','WE LIT🔥'],['upcoming','GET RIGHT'],['vip','VIP RICH ROOMS']].map(([value,label],index)=>`<button class="${index===0?'active':''}" data-lane="${value}">${label}</button>`).join('')}<a class="media-ultimate__btn" href="/watch.html?lane=live">PARTY’S OVER → WE 🔥📺</a></nav>
    <section class="media-ultimate__section"><header><div><h3 id="laneTitle">WE LIT🔥</h3><p>LiveKit rooms, reactions, chat, member activity, VIP access and creator earnings—one live broadcast owner.</p></div><div class="live-command-actions"><a class="media-ultimate__btn" href="/upload.html?route=live-thumbnail">THUMBNAIL</a><a class="media-ultimate__btn" href="/creator.html">CREATOR</a><button id="goLiveButton" class="live-studio-launch" type="button">GO LIVE 🔴</button></div></header><div id="liveGrid" class="media-ultimate__grid"></div></section>
    <section class="media-ultimate__split live-command-split"><article class="media-ultimate__panel"><header><h4>ROOM INTELLIGENCE</h4></header><div id="liveDetail" class="media-ultimate__list"></div><div id="liveActivity" class="live-activity-rail"></div></article><article class="media-ultimate__panel"><header><h4>RICH LIVE CHAT</h4></header><div id="liveChat" class="media-ultimate__chat"><div class="media-ultimate__empty">Pop in a room.</div></div><form id="chatForm" class="media-ultimate__form"><input id="chatInput" maxlength="800" placeholder="Say that shyt..." ${user?'':'disabled'}><button class="media-ultimate__btn primary">${user?'DROP IT':'TAP IN'}</button></form></article></section>
  </div>
  <dialog id="goLiveStudio" class="live-studio"><div class="live-studio__shell"><section id="studioPreview" class="live-studio__preview"><div class="live-studio__preview-empty"><strong>PREVIEW CAM</strong><p>Pick your lane, check the camera, then light this shyt up.</p></div><div class="live-studio__preview-overlay"><small id="previewCategory">${esc(categories.find((category)=>category.slug===selectedCategory)?.slang_label ?? 'FAMILY BIZNESS')}</small><h3 id="previewTitle">${esc(activeHostStream?.title ?? 'Your Live Title')}</h3></div></section><aside class="live-studio__panel"><header class="live-studio__top"><div><p>RICH BIZNESS LLC</p><h2>GO LIVE 🔴</h2></div><button id="closeStudio" class="live-studio__close" type="button">×</button></header><section id="deviceCopy" class="live-copy" aria-labelledby="deviceCopyTitle">
      <h3 id="deviceCopyTitle">Your device recording</h3>
      <p id="copyStatus" role="status"></p>
      <video id="deviceCopyPlayback" controls playsinline preload="metadata" hidden></video>
      <p id="deviceCopyPlaybackNotice" role="status"></p>
      <div class="copy-actions">
        <button id="stopCopy" type="button" hidden>Stop recording</button>
        <a id="saveCopy" download hidden>Download video</a>
        <button id="playCopy" type="button" hidden>Play local copy</button>
        <button id="shareCopy" type="button" hidden>Save to Files…</button>
        <button id="confirmSavedCopy" type="button" hidden>I saved it</button>
        <a id="uploadCopy" href="/upload.html?route=feed" target="_blank" rel="noopener noreferrer" aria-labelledby="uploadCopyLabel" aria-describedby="uploadCopyHint" hidden>
          <strong id="uploadCopyLabel">Share a clip to Feed</strong>
          <span id="uploadCopyHint">Choose a file. It goes to the public Feed only after you confirm.</span>
        </a>
        <button id="clearCopy" type="button" hidden>Discard temporary copy</button>
      </div>
    </section><form id="goLiveForm" class="live-studio__form"><label>WHAT WE CALLIN’ THIS LIVE?<input id="liveTitle" maxlength="120" required value="${esc(activeHostStream?.title ?? 'Family Bizness')}"></label><label>WHAT’S THE MOVE?<textarea id="liveDescription" maxlength="1200">${esc(activeHostStream?.description ?? '')}</textarea></label><label>PICK YOUR LIVE LANE<div class="live-category-grid">${categories.map((category)=>`<button class="live-category ${category.slug===selectedCategory?'active':''}" type="button" data-category="${esc(category.slug)}" style="background-image:url('${esc(safeMedia(category.hero_asset_url))}')"><span>${esc(category.icon)}</span><strong>${esc(category.slang_label)}</strong><small>${esc(category.label)}</small></button>`).join('')}</div></label><div class="live-studio__toggles"><label>ROOM ACCESS<select id="liveAccess"><option value="free">FREE ROOM</option><option value="vip">VIP ROOM</option><option value="paid">PAID ROOM</option><option value="private">PRIVATE</option></select></label><label>PRICE<input id="livePrice" type="number" min="0" max="100000" step="0.01" value="0"></label></div><div class="live-studio__toggles"><label class="live-studio__toggle"><input id="liveChatEnabled" type="checkbox" checked> LIVE CHAT</label><label class="live-studio__toggle"><input id="liveCohostEnabled" type="checkbox" checked> CO-HOST</label><label class="live-studio__toggle"><input id="liveRecordingEnabled" type="checkbox" aria-describedby="copyStatus"> RECORD TO THIS DEVICE</label><label class="live-studio__toggle"><input id="liveCaptionsEnabled" type="checkbox"> CAPTIONS</label></div><button id="startLiveButton" class="live-studio__submit">LIGHT THIS SHYT UP</button><p id="studioStatus" class="live-studio__status">CAMERA + MIC ASK WHEN YOU START</p></form></aside></div></dialog></main>`;

  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const heroEl = q<HTMLElement>('#liveHero');
  const metricsEl = q<HTMLElement>('#liveMetrics');
  const gridEl = q<HTMLElement>('#liveGrid');
  const detailEl = q<HTMLElement>('#liveDetail');
  const chatEl = q<HTMLElement>('#liveChat');
  const activityEl = q<HTMLElement>('#liveActivity');
  const laneTitle = q<HTMLElement>('#laneTitle');
  const studio = q<HTMLDialogElement>('#goLiveStudio');
  const studioPreview = q<HTMLElement>('#studioPreview');
  const studioStatus = q<HTMLElement>('#studioStatus');
  const startButton = q<HTMLButtonElement>('#startLiveButton');

  const deviceCopy = bindDeviceCopy(studio, isCurrent);
  const initialPreview = studioPreview.innerHTML;
  const restorePreview = () => {
    studioPreview.innerHTML = initialPreview;
    q<HTMLElement>('#previewTitle').textContent = q<HTMLInputElement>('#liveTitle').value || 'Your Live Title';
    q<HTMLElement>('#previewCategory').textContent = categories.find(row => row.slug === selectedCategory)?.slang_label ?? 'BIZNESS PARTY';
  };
  const showActionError = (message: string) => {
    if (!isCurrent()) return;
    detailEl.innerHTML = `<div class="media-ultimate__empty">${esc(message)}</div>`;
  };

  const runLiveAction = async (action: string, payload: Row = {}) => {
    if (!active?.id || !requireUser() || !isCurrent()) return null;
    if (actionBusy) return null;
    actionBusy = true;
    try {
      const { data, error } = await supabase.rpc('rb_live_action', { p_action: action, p_stream_id: active.id, p_payload: payload });
      if (error) {
        showActionError(error.message || 'Live action failed.');
        return null;
      }
      return isCurrent() ? ((data ?? {}) as Row) : null;
    } finally {
      actionBusy = false;
    }
  };

  const openPayment = async (result:Row, streamId:string, quote?:number) => {
    const inRoom = () => isCurrent() && active?.id===streamId;
    if (!inRoom()) return;
    if (result.already_open===true) {
      checkoutNotice='You already have access. Refreshing the room.';
      await refresh();
      return;
    }
    try {
      if (result.requires_payment!==true || !result.reference_id) throw Error('Checkout is unavailable for this room.');
      if (quote!==undefined && (result.kind!=='purchase' || result.amount_cents!==quote || result.currency!=='usd' || active?.price_cents!==quote)) {
        throw Error('The room price changed. Refresh before checking out.');
      }
      const {data}=await supabase.auth.getSession();
      const token=data.session?.access_token;
      if (!token || data.session?.user.id!==userId) throw Error('Tap In again before payment.');
      if (!inRoom()) return;
      const response=await fetch('/api/live/checkout',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
        body:JSON.stringify({kind:result.kind,reference_id:result.reference_id})
      });
      const checkout=await response.json();
      if (!response.ok || checkout.ok!==true) {
        if (checkout.error==='room_purchase_changed') throw Error('This room or its receipt changed. Refresh to check access.');
        throw Error('Checkout could not open. Check your receipt before trying again.');
      }
      const url=new URL(String(checkout.url));
      if (url.protocol!=='https:' || url.hostname!=='checkout.stripe.com') throw Error('Invalid checkout address.');
      if (inRoom()) {
        checkoutNotice='Redirecting to Stripe. Payment is not yet confirmed.';
        location.assign(url.href);
      }
    } catch(e) {
      if (!inRoom()) return;
      checkoutNotice=e instanceof Error?e.message:'Payment checkout unavailable.';
      showActionError(checkoutNotice);
    }
  };
  const owned = (stream: Row) => Boolean(userId && String(stream.creator_id) === String(userId));
  const rows = () => streams.filter((stream)=> lane === 'live' ? liveNow(stream) : lane === 'upcoming' ? owned(stream) && ['draft','scheduled','upcoming','ready'].includes(String(stream.status).toLowerCase()) : (owned(stream)||liveNow(stream)) && (Boolean(stream.is_vip_enabled) || ['vip','paid'].includes(String(stream.access_type))));
  const renderCard = (row: Row) => `<article class="media-ultimate__card" data-id="${esc(row.id)}"><img src="${esc(safeMedia(row.thumbnail_url || row.cover_url) || '/images/live/categories/family-bizness.svg')}" alt=""><div class="media-ultimate__card-body"><h4>${esc(row.title || 'Family Bizness')}</h4><p>${esc(row.description || row.display_room_name || row.category || 'Bizness Party')}</p><div class="media-ultimate__meta"><span>${liveNow(row)?'● LIVE':lane.toUpperCase()}</span><span>${Number(row.viewer_count ?? row.view_count ?? 0).toLocaleString()} watching</span></div></div></article>`;
  const hero = (row: Row) => {
    const poster=safeMedia(row.cover_url||row.thumbnail_url)||'/images/districts/live.webp';
    const gated=['vip','paid'].includes(String(row.access_type)) && liveNow(row)
      && row.currency==='usd' && Number.isSafeInteger(row.price_cents) && row.price_cents>=100 && row.price_cents<=10000000;
    const host=owned(row);
    return `<img class="media-ultimate__hero-media" src="${esc(poster)}" alt=""><div class="media-ultimate__hero-copy"><span class="media-ultimate__eyebrow">● WE LIT🔥 · ${esc(row.display_room_name||row.category||'FAMILY BIZNESS')}</span><h2>${esc(row.title||'Family Bizness')}</h2><p>${esc(row.description||'Pop in and see what type time the Rich Bizness universe on.')}</p><div class="media-ultimate__actions"><button id="popInBtn" class="media-ultimate__btn primary">${host?'OPEN MY ROOM':user?'POP IN':'TAP IN TO POP IN'}</button>${gated&&!host?`<button id="buyAccessBtn" class="media-ultimate__btn">UNLOCK ${money(row.price_cents??0)}</button>`:''}${!host&&liveNow(row)?'<label class="live-gift-select">Creator gift <select id="giftAmount" aria-label="Gift amount in US dollars"><option value="100">Spark · $1</option><option value="500" selected>Gold · $5</option><option value="1000">Crown · $10</option><option value="2500">Legacy · $25</option><option value="custom">Custom tip</option></select></label><button id="tipBtn" class="media-ultimate__btn">SEND GIFT / TIP</button>':''}<button id="reactBtn" class="media-ultimate__btn">💨 REACT</button><button id="alertBtn" class="media-ultimate__btn">${alerts.has(String(row.creator_id))?'🔔 LOCKED IN':'🔔 STAY LOCKED'}</button><button id="shareBtn" class="media-ultimate__btn">↗ SHARE</button></div><div id="viewerStage" class="live-viewer-stage"></div></div>`;
  };

  const renderRoom = () => {
    if (!isCurrent()) return;
    const list=rows();const activeId=String(active?.id??'');const owner=!!active&&owned(active);const gifts=recentPaidReceipts(owner?tipRows:[],'tip',activeId),access=recentPaidReceipts(owner?purchaseRows:[],'purchase',activeId);
    metricsEl.innerHTML=`<article><small>LIVE NOW</small><strong>${Number(metrics.live_count??metrics.live_now??streams.filter(liveNow).length).toLocaleString()}</strong></article><article><small>WATCHING</small><strong>${Number(metrics.viewer_count??metrics.viewers??0).toLocaleString()}</strong></article><article><small>MEMBERS</small><strong>${Number(metrics.member_count??metrics.members??memberRows.length).toLocaleString()}</strong></article><article><small>RECENT PAID GIFTS</small><strong>${owner?money(gifts.gross):'—'}</strong></article>`;
    gridEl.innerHTML=list.map(renderCard).join('')||'<div class="media-ultimate__empty">No rooms in this lane yet.</div>';
    gridEl.querySelectorAll<HTMLElement>('[data-id]').forEach((card)=>card.onclick=()=>{const row=list.find((item)=>String(item.id)===card.dataset.id);if(row)void open(row);});
    if(!active){heroEl.innerHTML=user?'<div class="media-ultimate__empty"><strong>The stage is yours.</strong><span>No rooms here yet. Go live to start one.</span></div>':'<div class="media-ultimate__empty"><strong>WE LIT 🔥</strong><span>No public rooms here yet. Check back for the next live show.</span></div>';detailEl.innerHTML=checkoutNotice?`<p class="live-checkout-status" role="status">${esc(checkoutNotice)}</p>`:'';chatEl.innerHTML='<div class="media-ultimate__empty">Pop in a room.</div>';activityEl.innerHTML='';return;}
    const watching = viewerRoom && viewerJoinedStreamId === String(active.id);
    // Chat, attendance and counter refreshes must never detach the playing tracks.
    if (!watching || !heroEl.querySelector('#leaveRoomBtn')) {
      const giftChoice=q<HTMLSelectElement>('#giftAmount')?.value;
      heroEl.innerHTML=hero(active);
      const giftSelect=q<HTMLSelectElement>('#giftAmount');
      if(giftSelect&&giftChoice&&[...giftSelect.options].some(o=>o.value===giftChoice))giftSelect.value=giftChoice;
      if(checkoutBusy)root.querySelectorAll<HTMLButtonElement>('#buyAccessBtn,#tipBtn').forEach(b=>b.disabled=true);
    }
    detailEl.innerHTML=[['ROOM',active.display_room_name||active.category||'BIZNESS PARTY'],['HOST',active.display_name||active.username||'Rich Creator'],['ACCESS',String(active.access_type||'free').toUpperCase()],['VIEWERS',Number(active.viewer_count??0).toLocaleString()],['STATUS',String(active.status_label||active.status||'LIVE').toUpperCase()]].map(([label,value])=>`<div class="media-ultimate__row"><div><h5>${esc(label)}</h5><p>${esc(value)}</p></div></div>`).join('');
    if(owner)detailEl.insertAdjacentHTML('beforeend',`<section class="live-receipt-card"><h5>RECENT PAID RECEIPTS</h5><div><span>Gift receipts (${gifts.count})</span><strong>${money(gifts.creator)}</strong></div><div><span>VIP access receipts (${access.count})</span><strong>${money(access.creator)}</strong></div><div><span>Creator share recorded</span><strong>${money(gifts.creator+access.creator)}</strong></div><p>Latest receipt list only (up to 80 per type), before subsequent refund reconciliation. Not available balance or payout.</p></section>`);
    if(checkoutNotice)detailEl.insertAdjacentHTML('beforeend',`<p class="live-checkout-status" role="status">${esc(checkoutNotice)}</p>`);
    chatEl.innerHTML=chatRows.length?chatRows.map((row)=>`<article><p>${esc(row.message)}</p><small>${esc(row.display_name||row.username||'Rich Member')}</small>${active&&owned(active)&&!row.is_pinned?`<button data-pin-message="${esc(row.id)}">PIN</button>`:''}</article>`).join(''):'<div class="media-ultimate__empty">Start the room conversation.</div>';
    activityEl.innerHTML=activityRows.slice(0,8).map((row)=>`<span>${esc(row.activity_type||'activity')} · ${esc(row.display_name||row.username||'Rich Member')}</span>`).join('');
    q<HTMLButtonElement>('#popInBtn')?.addEventListener('click',()=>{if(viewerRoom&&viewerJoinedStreamId===String(active?.id)){void disconnectViewer(true,'viewer-left').finally(()=>{if(isCurrent())renderRoom();});}else if(active)void popIn(active);});
    q<HTMLButtonElement>('#buyAccessBtn')?.addEventListener('click',async()=>{
      if (!active || !requireUser() || checkoutBusy || actionBusy) return;
      const {id:streamId, price_cents:quote}=active;
      const button=q<HTMLButtonElement>('#buyAccessBtn');
      if (!button || button.disabled) return;
      checkoutBusy=true;
      checkoutNotice='';
      button.disabled=true;
      try {
        const result=await runLiveAction('purchase',{quoted_cents:quote});
        if (result) await openPayment(result,streamId,quote);
      } finally {
        checkoutBusy=false;
        if (isCurrent()) root.querySelectorAll<HTMLButtonElement>('#buyAccessBtn,#tipBtn').forEach(b=>b.disabled=false);
      }
    });
    q<HTMLButtonElement>('#tipBtn')?.addEventListener('click',async()=>{if(!requireUser()||!active)return;if(checkoutBusy)return;const streamId=active.id;const choice=q<HTMLSelectElement>('#giftAmount')?.value??'custom';let cents=Number(choice);if(choice==='custom'){const raw=prompt('Tip amount in USD (1–1000, paid through Stripe)','5');if(raw===null||!/^\d{1,5}(\.\d{1,2})?$/.test(raw.trim()))return;cents=Math.round(Number(raw)*100);}else if(![100,500,1000,2500].includes(cents))return;if(!Number.isSafeInteger(cents)||cents<100||cents>100000)return;if(!confirm('Confirm '+money(cents)+' one-time gift/tip via Stripe Checkout? No subscription.'))return;if(!isCurrent()||active?.id!==streamId)return;const button=q<HTMLButtonElement>('#tipBtn');if(!button||button.disabled)return;checkoutBusy=true;checkoutNotice='Opening secure checkout…';button.disabled=true;try{const result=await runLiveAction('tip',{amount_cents:cents});if(result&&isCurrent()&&active?.id===streamId)await openPayment(result,streamId);}finally{checkoutBusy=false;if(isCurrent())root.querySelectorAll<HTMLButtonElement>('#buyAccessBtn,#tipBtn').forEach(b=>b.disabled=false);}});
    q<HTMLButtonElement>('#reactBtn')?.addEventListener('click',async()=>{const result=await runLiveAction('reaction',{reaction:'💨'});if(result)burst('💨');});
    q<HTMLButtonElement>('#alertBtn')?.addEventListener('click',async()=>{const result=await runLiveAction('toggle_alert',{});if(result){const creator=String(active!.creator_id);if(result.active)alerts.add(creator);else alerts.delete(creator);renderRoom();}});
    q<HTMLButtonElement>('#shareBtn')?.addEventListener('click',async()=>{const url=`${location.origin}/live.html?stream=${active!.id}`;if(user)await runLiveAction('share',{target:'system-share'});if(navigator.share)await navigator.share({title:active!.title||'Rich Bizness Live',url}).catch(()=>undefined);else await navigator.clipboard?.writeText(url);});
    chatEl.querySelectorAll<HTMLButtonElement>('[data-pin-message]').forEach((button)=>button.onclick=async()=>{const result=await runLiveAction('pin_chat',{message_id:button.dataset.pinMessage});if(result)await refresh();});
  };

  const applySnapshot = (value: unknown) => {
    if (!isCurrent()) return;
    const snap=(value??{}) as Row;
    streams=(snap.live??[]) as Row[];
    profile=snap.profile??profile;
    metrics=snap.metrics??{};
    alerts=new Set(((snap.alerts??[]) as Row[]).map((row)=>String(row.creator_id)));
    chatRows=(snap.chat??[]) as Row[];
    activityRows=(snap.activity??[]) as Row[];
    memberRows=(snap.members??[]) as Row[];
    tipRows=(snap.tips??[]) as Row[];
    purchaseRows=(snap.purchases??[]) as Row[];
    if (active) active = streams.find(row => String(row.id) === String(active?.id)) ?? null;
    if (!active && userId) active=streams.find((row)=>owned(row)&&liveNow(row))??null;
  };

  // The catalog contains public rooms and the host's own rooms. A signed-in
  // viewer following a shared link or returning from Stripe needs only the
  // listing for that one room. Admission still requires the RPC and LiveKit.
  const refresh = async (linkedId?:string|null) => {
    if (!isCurrent()) return;
    if(snapshotBusy){snapshotQueued=true;return;}
    snapshotBusy=true;
    const epoch=++snapshotEpoch;
    try{do{
      snapshotQueued=false;
      const streamId=active?.id??null;
      const {data,error}=await supabase.rpc('rb_live_snapshot',{p_stream_id:streamId});
      if(!isCurrent()||epoch!==snapshotEpoch)break;
      if((active?.id??null)!==streamId){snapshotQueued=true;continue;}
      if (error) { showActionError(error.message); continue; }
      const snap=(data??{}) as Row;
      const target=streamId??linkedId;
      if (userId && target && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(target)
          && !snap.live?.some((row:Row)=>row.id===target)) {
        const listing=await supabase.from('live_streams')
          .select('id,creator_id,title,status,access_type,price_cents,currency')
          .eq('id',target).eq('status','live').in('access_type',['paid','vip']).maybeSingle();
        if (!isCurrent() || epoch!==snapshotEpoch) break;
        if ((active?.id??null)!==streamId) { snapshotQueued=true; continue; }
        const room=listing.data;
        if (!listing.error && room && room.id===target && liveNow(room) &&
            (room.access_type==='paid' || room.access_type==='vip')) {
          snap.live=[...(snap.live??[]),room];
        }
      }
      applySnapshot(snap);
      if(viewerJoinedStreamId&&!streams.some(row=>String(row.id)===viewerJoinedStreamId&&liveNow(row))){roomEpoch++;await disconnectViewer(true,'stream-unavailable');}
      renderRoom();
    }while(snapshotQueued&&isCurrent());}catch{if(isCurrent())showActionError('Live network is temporarily unavailable. Retry when connected.');}finally{snapshotBusy=false;}
  };

  const open = async (row: Row) => {
    if (!isCurrent() || !liveNow(row)) return;
    const opening=++roomEpoch;
    active=row;
    checkoutNotice='';chatRows=[];activityRows=[];memberRows=[];tipRows=[];purchaseRows=[];
    setStreamUrl(row);
    await disconnectViewer(true, 'switch-room');
    if(!isCurrent()||opening!==roomEpoch)return;
    const oldChannel=roomChannel;roomChannel=null;
    if(oldChannel)await supabase.removeChannel(oldChannel);
    if (!isCurrent()||opening!==roomEpoch) return;
    await refresh();
    if(!isCurrent()||opening!==roomEpoch)return;
    roomChannel=supabase.channel(`live-room:${row.id}:${mountEpoch}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'live_chat_messages',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'live_reactions',filter:`stream_id=eq.${row.id}`},(payload)=>{if(isCurrent())burst(String((payload.new as Row).reaction??'💨'));})
      .on('postgres_changes',{event:'*',schema:'public',table:'live_member_activity',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'live_stream_members',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'live_view_sessions',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'live_tips',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .on('postgres_changes',{event:'*',schema:'public',table:'live_stream_purchases',filter:`stream_id=eq.${row.id}`},()=>void refresh())
      .subscribe();
  };

  const tokenFor = async (stream: Row, role: 'host'|'viewer') => { if(!requireUser())throw new Error('Tap in to enter Live rooms.');const {data:{session}}=await supabase.auth.getSession();if(!session||session.user.id!==userId)throw new Error('Your Rich ID session expired.');const {response,payload}=await fetchJsonWithTimeout('/api/live/token',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({roomName:stream.livekit_room_name,streamId:stream.id,role})},12000);if(!response.ok||payload.ok!==true||payload.roomName!==stream.livekit_room_name||payload.role!==role||typeof payload.token!=='string'||typeof payload.url!=='string'||!payload.url.startsWith('wss://'))throw new Error('Live room authorization unavailable.');return payload; };

  const popIn = async (stream: Row) => {
    if(viewerStarting||viewerDisconnecting||!isCurrent())return;
    viewerStarting=true;
    const opening=roomEpoch;
    const valid=()=>isCurrent()&&opening===roomEpoch&&String(active?.id)===String(stream.id);
    let joined = false;
    try {
      await disconnectViewer(true, 'replace-viewer');
      if (!valid()) return;
      active=stream;
      const joinResult=await runLiveAction('join',{source:'livekit-viewer',device_info:{platform:navigator.platform,user_agent:navigator.userAgent}});
      if(!joinResult)throw new Error('Could not register this Live room session.');
      joined=true;
      if(!valid()){await recordViewerLeave(String(stream.id),'stale-join');return;}
      viewerJoinedStreamId=String(stream.id);
      const payload=await tokenFor(stream,'viewer');
      if (!valid()){await disconnectViewer(true,'stale-token');return;}
      const {Room,RoomEvent,Track}=await import('livekit-client');
      if(!valid()){await disconnectViewer(true,'stale-sdk');return;}
      const room=new Room({adaptiveStream:true,dynacast:true});
      viewerRoom=room;
      room.on(RoomEvent.TrackSubscribed,(track)=>{if(!valid()||viewerRoom!==room)return;const element=lockMedia(track.attach(),track.kind===Track.Kind.Video?'live-inline-video':'live-inline-audio');viewerElements.add(element);root.querySelector<HTMLElement>('#viewerStage')?.append(element);});
      room.on(RoomEvent.TrackUnsubscribed,(track)=>track.detach().forEach((element)=>{viewerElements.delete(element);element.remove();}));
      room.on(RoomEvent.Disconnected,()=>{if(!isCurrent()||viewerDisconnecting||viewerRoom!==room)return;const streamId=viewerJoinedStreamId;viewerRoom=null;viewerJoinedStreamId=null;void recordViewerLeave(streamId,'livekit-disconnected').finally(()=>{if(isCurrent())renderRoom();});});
      await room.connect(payload.url,payload.token);
      if (!valid()||viewerRoom!==room){await room.disconnect().catch(()=>undefined);return;}
      heroEl.innerHTML=`<div id="viewerStage" class="live-viewer-stage"></div><div class="media-ultimate__hero-copy"><span class="media-ultimate__eyebrow">NOW WATCHING · ${esc(stream.display_room_name||stream.category||'BIZNESS PARTY')}</span><h2>${esc(stream.title)}</h2><p>You popped in. WE LIT🔥</p><div class="media-ultimate__actions"><button id="leaveRoomBtn" class="media-ultimate__btn">LEAVE ROOM</button><a class="media-ultimate__btn" href="/watch.html?lane=live">WE 🔥📺 REPLAYS</a></div></div>`;
      viewerElements.forEach(element=>heroEl.querySelector('#viewerStage')?.append(element));
      q<HTMLButtonElement>('#leaveRoomBtn').onclick=async()=>{await disconnectViewer(true,'viewer-left');renderRoom();};
    } catch(error){
      if(joined)await disconnectViewer(true,'viewer-connect-failed');
      else await disconnectViewer(false);
      if(isCurrent())showActionError(error instanceof Error?error.message:'Could not pop in.');
    }finally{viewerStarting=false;}
  };

  const connectHost = async (stream: Row, cohosts: boolean) => { studioStatus.textContent='CHECKING CAMERA + MIC...';await stopHost();if(!isCurrent())return;const recordOnDevice=deviceCopy.willRecord();deviceCopy.beginHost();const {Room,RoomEvent,createLocalVideoTrack,createLocalAudioTrack}=await import('livekit-client');if(!isCurrent())return;const payload=await tokenFor(stream,'host');if(!isCurrent())return;const room=new Room({adaptiveStream:true,dynacast:true});hostRoom=room;room.on(RoomEvent.Disconnected,()=>{if(isCurrent()&&hostRoom===room){void stopHost();studioStatus.textContent='Connection lost. End this room before starting another.';}});await room.connect(payload.url,payload.token);const valid=()=>isCurrent()&&hostRoom===room;if(!valid()){await room.disconnect().catch(()=>undefined);if(isCurrent())throw Error('Host disconnected before publishing.');return;}const video=await createLocalVideoTrack({facingMode:'user',resolution:{width:1280,height:720}});if(!valid()){video.stop();return;}hostVideo=video;restoreHostAudioSession=enterDeviceCaptureAudioSession(recordOnDevice);const audio=await createLocalAudioTrack(hostMicOptions(recordOnDevice,cohosts));if(!valid()){audio.stop();video.stop();return;}hostAudio=audio;await room.localParticipant.publishTrack(video,{simulcast:true});if(!valid())return;await room.localParticipant.publishTrack(audio);if(!valid())return;studioPreview.innerHTML=`<div id="hostVideoMount" class="live-host-stage"></div><span class="live-host-badge">● WE LIT🔥</span><div class="live-host-controls"><button id="toggleMic" aria-label="Toggle microphone">🎙️</button><button id="toggleCam" aria-label="Toggle camera">📹</button><button id="mirrorSelfiePreview" aria-label="Mirror selfie preview" aria-pressed="true" title="Preview only. Viewers and recordings are unchanged.">Mirror</button><button id="endLive" aria-label="End Live" class="danger">■</button></div><div class="live-studio__preview-overlay"><small>${esc(stream.display_room_name||'BIZNESS PARTY')}</small><h3>${esc(stream.title)}</h3></div>`;const element=lockMedia(hostVideo.attach(),'live-inline-video live-host-video');element.muted=true;element.autoplay=true;q<HTMLElement>('#hostVideoMount').append(element);
    // Mirror only the local preview element, never the camera track sent or saved.
    const mirror = q<HTMLButtonElement>('#mirrorSelfiePreview');
    const setPreviewMirror = (mirrored: boolean) => {
      element.style.transform = mirrored ? 'scaleX(-1)' : '';
      mirror.setAttribute('aria-pressed', String(mirrored));
    };
    setPreviewMirror(true);
    mirror.onclick = () => { if (valid()) setPreviewMirror(mirror.getAttribute('aria-pressed') !== 'true'); };
    deviceCopy.start(video.mediaStreamTrack, audio.mediaStreamTrack);
    let pendingBeat = false;
    const beat = async () => {
      if (!valid() || pendingBeat) return;
      pendingBeat = true;
      try {
        const {error} = await supabase.rpc('rb_live_action', {
          p_action:'heartbeat', p_stream_id:stream.id, p_payload:{}
        }).abortSignal(AbortSignal.timeout(12000));
        if (valid() && error) studioStatus.textContent = 'Could not confirm room status. Checking again shortly.';
        else if (valid() && studioStatus.textContent?.startsWith('Could not confirm')) studioStatus.textContent = 'Live connection confirmed.';
      } catch {
        if (valid()) studioStatus.textContent = 'Could not confirm room status. Checking again shortly.';
      } finally { pendingBeat = false; }
    };
    heartbeat=window.setInterval(()=>void beat(),30000);
    studioStatus.textContent=`WE LIT🔥 — YOU LIVE AS ${String(profile.display_name||profile.username||'RICH CREATOR').toUpperCase()}`;q<HTMLButtonElement>('#toggleMic').onclick=async()=>{if(hostAudio){const track=hostAudio;try{if(track.isMuted)await track.unmute();else await track.mute();}catch(error){if(isCurrent())studioStatus.textContent=error instanceof Error?error.message:'Media toggle failed';return;}if(!isCurrent()||hostAudio!==track)return;q<HTMLButtonElement>('#toggleMic').textContent=hostAudio.isMuted?'🔇':'🎙️';}};q<HTMLButtonElement>('#toggleCam').onclick=async()=>{if(hostVideo){const track=hostVideo;try{if(track.isMuted)await track.unmute();else await track.mute();}catch(error){if(isCurrent())studioStatus.textContent=error instanceof Error?error.message:'Media toggle failed';return;}if(!isCurrent()||hostVideo!==track)return;q<HTMLButtonElement>('#toggleCam').textContent=hostVideo.isMuted?'🚫':'📹';}};q<HTMLButtonElement>('#endLive').onclick=()=>void endLive(stream); };
  const endLive = async (stream: Row) => {
    if (hostEnding || !isCurrent() || activeHostStream?.id !== stream.id) return;
    hostEnding = true;
    studioStatus.textContent = 'Ending Live…';
    try {
      await stopHost(true);
      if (!isCurrent()) return;
      const {data,error} = await supabase.rpc('rb_end_live_stream',{p_stream_id:stream.id});
      if (!isCurrent()) return;
      if (error || (data as Row | null)?.ok !== true) {
        studioStatus.textContent = 'Camera and mic stopped. Room closure is unconfirmed. Tap End Live to retry.';
        studioStatus.dataset.error = 'true';
        return;
      }
      activeHostStream = null;
      active = null;
      setStreamUrl(null);
      restorePreview();
      studioStatus.dataset.error = 'false';
      studioStatus.textContent = 'Live ended. Nothing was uploaded automatically.';
      // A database placeholder is not a playable replay. Use the same catalog as Watch.
      const recording = (data as Row)?.recording;
      if (recording?.id && recording.status === 'ready' && recording.visibility === 'public' && safeMedia(recording.recording_url)) {
        const feed = await supabase.rpc('rb_watch_feed',{p_limit:160});
        if (!isCurrent()) return;
        if (!feed.error && playableItems(feed.data).some(item => item.source_type === 'live_recording' && item.source_id === recording.id)) {
          const link = document.createElement('a');
          link.href = '/watch.html?lane=live&type=live_recording&id=' + encodeURIComponent(recording.id);
          link.textContent = 'Open replay in Watch';
          studioStatus.replaceChildren('Live ended. ',link);
        }
      }
      await refresh();
    } finally {
      hostEnding = false;
      if (isCurrent()) startButton.disabled = !!activeHostStream;
    }
  };

  root.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach((button)=>button.onclick=()=>{if(!isCurrent())return;lane=button.dataset.lane||'live';root.querySelectorAll('[data-lane]').forEach((node)=>node.classList.toggle('active',node===button));laneTitle.textContent=button.textContent||'WE LIT🔥';const list=rows();const first=userId?list.find(owned)??null:null;roomEpoch++;void disconnectViewer(true,'switch-lane');active=first;chatRows=[];activityRows=[];memberRows=[];tipRows=[];purchaseRows=[];setStreamUrl(first);renderRoom();void refresh();});
  q<HTMLFormElement>('#chatForm').onsubmit=async(event)=>{event.preventDefault();if(!active||!requireUser()||!isCurrent())return;const input=q<HTMLInputElement>('#chatInput');const message=input.value.trim();if(!message)return;const submit=event.submitter as HTMLButtonElement|null;if(submit)submit.disabled=true;const result=await runLiveAction('chat',{message});if(result){input.value='';await refresh();}if(submit)submit.disabled=false;};
  const params=new URLSearchParams(location.search);
  const intent=params.get('studio');
  const fromCreator=!!userId&&!params.has('stream')&&!params.has('payment')&&(intent==='private'||intent==='premiere');
  const privateOnly=fromCreator&&intent==='private';
  const busyElsewhere=()=>!!initialStudio.error||!!activeHostStream?.id||streams.some(item=>owned(item)&&liveNow(item));
  const openStudio=()=>{
    if(!requireUser()||!isCurrent())return;
    if(fromCreator&&!hostRoom&&busyElsewhere()){
      showActionError(initialStudio.error?'Could not check your current room. Reload before setting up a new Live.':'You already have a Live room. Open Live to manage it before setting up another.');
      return;
    }
    studio.showModal();
  };
  q<HTMLButtonElement>('#goLiveButton').onclick=openStudio;
  q<HTMLButtonElement>('#closeStudio').onclick=()=>{if(!hostRoom&&!hostStarting&&!hostEnding&&deviceCopy.mayCloseStudio())studio.close();};
  studio.addEventListener('cancel',(event)=>{if(hostRoom||hostStarting||hostEnding||!deviceCopy.mayCloseStudio())event.preventDefault();});
  root.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button)=>button.onclick=()=>{selectedCategory=button.dataset.category||selectedCategory;root.querySelectorAll('[data-category]').forEach((node)=>node.classList.toggle('active',node===button));if(q<HTMLElement>('#previewCategory'))q<HTMLElement>('#previewCategory').textContent=categories.find((item)=>item.slug===selectedCategory)?.slang_label??'BIZNESS PARTY';});
  q<HTMLInputElement>('#liveTitle').addEventListener('input',(event)=>{if(q<HTMLElement>('#previewTitle'))q<HTMLElement>('#previewTitle').textContent=(event.target as HTMLInputElement).value||'Your Live Title';});
  q<HTMLFormElement>('#goLiveForm').onsubmit=async(event)=>{event.preventDefault();if(hostStarting||hostEnding||hostRoom||!requireUser()||!isCurrent())return;
    if(fromCreator&&busyElsewhere()){studioStatus.textContent='Review your current Live room before starting another.';return;}
    const access=privateOnly?'private':q<HTMLSelectElement>('#liveAccess').value;
    const priceCents=privateOnly?0:Math.round(Number(q<HTMLInputElement>('#livePrice').value||0)*100);
    if ((access==='paid' || (access==='vip' && priceCents!==0)) && (!Number.isSafeInteger(priceCents) || priceCents<100 || priceCents>10000000)) {
      studioStatus.textContent='Set a price between $1 and $100,000. For VIP by invitation only, enter $0.';
      studioStatus.dataset.error='true';
      return;
    }
    delete studioStatus.dataset.error;
    const requestedCohost=q<HTMLInputElement>('#liveCohostEnabled').checked;
    hostStarting=true;startButton.disabled=true;studioStatus.textContent='GETTIN’ THE BIZNESS PARTY RIGHT...';const title=q<HTMLInputElement>('#liveTitle').value.trim();if(!title){hostStarting=false;startButton.disabled=false;studioStatus.textContent='NAME THE LIVE FIRST.';return;}const {data,error}=await supabase.rpc('rb_start_live_stream',{p_title:title,p_description:q<HTMLTextAreaElement>('#liveDescription').value.trim()||null,p_category:selectedCategory,p_access_type:access,p_price_cents:priceCents,p_thumbnail_url:null,p_cover_url:null,p_is_chat_enabled:q<HTMLInputElement>('#liveChatEnabled').checked,p_is_cohost_enabled:requestedCohost,p_recording_enabled:false,p_transcription_enabled:q<HTMLInputElement>('#liveCaptionsEnabled').checked});if(error){hostStarting=false;startButton.disabled=false;studioStatus.textContent=error.message;studioStatus.dataset.error='true';return;}if(!isCurrent())return;const stream=(data as Row|null)?.stream as Row|undefined;if(!stream?.id){hostStarting=false;startButton.disabled=false;studioStatus.textContent='Live session response incomplete';return;}if(fromCreator&&(stream.access_type!==access||(data as Row)?.reused)){
      hostStarting=false;
      studioStatus.textContent='Room settings changed. Open Live to review the room before connecting your camera.';
      return;
    }
    activeHostStream=stream;active=stream;
    // If a reused room omits its co-host settings, retain normal echo control.
    const cohosts=typeof stream.is_cohost_enabled==='boolean'?stream.is_cohost_enabled:((data as Row)?.reused?true:requestedCohost);
    try{await connectHost(stream,cohosts);await refresh();}catch(connectError){
      await stopHost();
      if(!isCurrent())return;
      // Never close a previously running room on another device if reconnect failed.
      if(activeHostStream?.id && !(data as Row)?.reused) await supabase.rpc('rb_end_live_stream',{p_stream_id:activeHostStream.id});
      if(!isCurrent())return;
      activeHostStream=null;active=null;restorePreview();startButton.disabled=false;
      studioStatus.textContent=connectError instanceof Error?connectError.message:'Camera or live room failed.';
    }finally{hostStarting=false;}};

  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')void refresh();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  const cleanup=async()=>{
    if(disposed)return;
    disposed=true;identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);
    deviceCopy.dispose();
    receiptCheck?.abort();roomEpoch++;
    snapshotEpoch++;
    snapshotQueued=false;
    if (heartbeat) window.clearInterval(heartbeat);
    await stopHost();
    await disconnectViewer(true,'page-exit');
    if(roomChannel)await supabase.removeChannel(roomChannel);
    if(catalogChannel)await supabase.removeChannel(catalogChannel);
    root.querySelectorAll<HTMLMediaElement>('video,audio').forEach((media)=>{media.pause();media.removeAttribute('src');media.load();});
    const host=window as CleanupHost;
    if(host.__rbPageCleanup===cleanup)host.__rbPageCleanup=null;
    window.removeEventListener('pagehide',onPageExit);
  };
  const onPageExit=()=>{void cleanup();};
  (window as CleanupHost).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',onPageExit,{once:true});

  const returnParams=params;const returnState=returnParams.get('payment'),returnKind=returnParams.get('kind'),returnReference=returnParams.get('reference_id');
  const requested=returnParams.get('stream');
  await refresh(requested);
  if(!isCurrent())return;
  if(requested){
    const row=streams.find((item)=>String(item.id)===requested&&liveNow(item));
    if(row) await open(row);
    else showActionError(userId?'This live room is unavailable.':'Tap In to check access to this room.');
  } else if(fromCreator) {
    // Prepare the form only. Creating a room or opening the camera requires explicit submission.
    const access=q<HTMLSelectElement>('#liveAccess'),price=q<HTMLInputElement>('#livePrice');
    const title=q<HTMLInputElement>('#liveTitle');
    access.value='private';access.disabled=privateOnly;
    price.value='0';price.disabled=privateOnly;
    title.value='';title.placeholder=privateOnly?'Private room name':'Premiere title';
    title.dispatchEvent(new Event('input'));
    studioStatus.textContent=privateOnly?'Private room · Enter a title to get started.':'Premiere · Choose who can watch before you go live.';
    openStudio();
  } else if(userId) {
    const mine=streams.find((item)=>owned(item)&&liveNow(item))??null;
    active=mine;
    setStreamUrl(mine);
    renderRoom();
    if(mine) await open(mine);
  } else {
    active=null;
    setStreamUrl(null);
    renderRoom();
  }
  if(!isCurrent())return;
  if(returnState==='return'||returnState==='cancelled'){
    checkoutNotice=returnState==='return'?'Checking your receipt. Payment is not confirmed yet.':'Checkout cancelled. No payment has been confirmed.';
    const cleanUrl=new URL(location.href);for(const key of ['payment','kind','reference_id'])cleanUrl.searchParams.delete(key);history.replaceState({},'',cleanUrl.pathname+cleanUrl.search+cleanUrl.hash);renderRoom();
    if(returnState==='return'&&userId&&['tip','purchase'].includes(returnKind??'')&&returnReference&&/^[0-9a-f-]{36}$/i.test(returnReference)){
      const controller=new AbortController();receiptCheck=controller;const timer=window.setTimeout(()=>controller.abort(),10000);
      void (async()=>{try{const {data}=await supabase.auth.getSession();if(!isCurrent()||data.session?.user.id!==userId||!data.session.access_token)throw Error('No session');const params=new URLSearchParams({kind:returnKind!,reference_id:returnReference});const response=await fetch('/api/live/checkout?'+params,{headers:{Authorization:'Bearer '+data.session.access_token},signal:controller.signal});const receipt=await response.json();if(!response.ok||receipt.ok!==true)throw Error('Receipt unavailable');if(!isCurrent())return;checkoutNotice=receipt.state==='paid'?'Payment confirmed by verified receipt.':receipt.state==='refund_review'?'Receipt has a refund or requires reconciliation.':'Payment not confirmed yet. Check again from your payment history.';renderRoom();}catch{if(isCurrent()){checkoutNotice='Unable to verify receipt right now. Payment is not confirmed here.';renderRoom();}}finally{clearTimeout(timer);if(receiptCheck===controller)receiptCheck=undefined;}})();
    }
  }
  catalogChannel=supabase.channel(`rich-live-owner:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'live_streams'},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'live_alert_subscriptions'},()=>void refresh()).subscribe();
}

function burst(value: string) {
  const element=document.createElement('span');
  element.textContent=value;
  element.className='live-reaction-burst';
  document.body.append(element);
  window.setTimeout(()=>element.remove(),2000);
}
