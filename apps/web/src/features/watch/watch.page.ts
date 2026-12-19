import {manageReleaseHref} from '../../core/media/release-playback';
import {createPlaybackStats} from '../../core/media/playback-stats';
import {mediaUrl as safeUrl, playableItems} from './watch.media';
import {browserSessionId} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/broadcast-cinema-podcast.css';
import './watch.css';

type Row = Record<string, any>;
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
const itemKey = (row: Row) => `${row.source_type}:${row.source_id}`;
const progressPercent = (row: Row | undefined) => row && Number(row.duration_seconds) > 0 ? Math.min(100, Math.round(Number(row.position_seconds) / Number(row.duration_seconds) * 100)) : 0;
export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const mountEpoch = root.dataset.pageEpoch ?? '';
  let disposed = false;
  const identity=bindSectionIdentity(root);
  const isCurrent = () =>identity.current()&&!disposed && root.dataset.pageEpoch === mountEpoch && root.dataset.pageOwner === 'rich-bizness-watch-v4';

  const auth = getAuthSnapshot();
  const user = auth.user;
  const userId = user?.id ?? null;
  const sessionId = userId ? browserSessionId('rb_watch_session') : '';

  let items: Row[] = [];
  let progress = new Map<string, Row>();
  let liked = new Set<string>();
  let saved = new Set<string>();
  let comments: Row[] = [];
  let metrics: Row = {};
  const entryParams = new URLSearchParams(location.search);
  const replayType = entryParams.get('type');
  const replayId = entryParams.get('id');
  const hasReplayLink = entryParams.has('type') || entryParams.has('id');
  let awaitingEntry = true;
  let lane = entryParams.get('lane') || 'featured';
  let active: Row | null = null;
  let player: HTMLVideoElement | null = null;
  let progressTimer: number | null = null;
  let catalogChannel: Channel | null = null;
  let interactionChannel: Channel | null = null;
  let ownerChannel: Channel | null = null;
  let loading = false;
  let queued = false;
  let switching = false;
  let pendingSelection:Row|null=null,commentBusy=false;
  const pendingActions=new Set<string>();
  let activeSessionKey = '';
  let lastSyncedSecond = -1;
  let requestEpoch = 0;

  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const requireUser = () => {
    if (userId) return true;
    location.href = `/tap-in.html?next=${encodeURIComponent(location.pathname + location.search)}`;
    return false;
  };

  const readCatalog = async (item: Row | null) => {
    const result = userId
      ? await supabase.rpc('rb_watch_snapshot', {p_source_type:item?.source_type??null,p_source_id:item?.source_id??null})
      : await supabase.rpc('rb_watch_feed',{p_limit:160});
    if(result.error) return {data:null,error:result.error};
    const data:Row = userId ? (result.data??{}) as Row : {items:result.data};
    const type = item?.source_type ?? (awaitingEntry ? replayType : null);
    const id = item?.source_id ?? (awaitingEntry ? replayId : null);
    // Resolve a public clip by ID when it is outside the bounded discovery feed.
    if(type==='game_clip' && typeof id==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) &&
        !playableItems(data.items).some(row=>row.source_type===type && String(row.source_id)===id)){
      const {data:clip,error} = await supabase.from('game_clips')
        .select('id,user_id,display_name,username,title,caption,clip_url,thumbnail_url,view_count,created_at')
        .eq('id',id).maybeSingle();
      if(error) return {data:null,error};
      if(clip?.id===id&&clip.clip_url) data.items=[{
        source_type:'game_clip',source_id:clip.id,creator_id:clip.user_id,creator_name:clip.display_name||clip.username||'Rich Gamer',
        title:clip.title||'Game Clip',description:clip.caption||'',media_url:clip.clip_url,thumbnail_url:clip.thumbnail_url,
        duration_seconds:0,view_count:clip.view_count??0,created_at:clip.created_at,section:'gaming'
      },...playableItems(data.items)];
    }
    return {data,error:null};
  };

  const action = async (name: string, item: Row, payload: Row = {}) => {
    if (!userId || !isCurrent()) return { data: null, error: new Error('Stale Watch mount') } as any;
    return supabase.rpc('rb_watch_action', {
      p_action: name,
      p_source_type: item.source_type,
      p_source_id: item.source_id,
      p_payload: payload
    });
  };

  const setWatchUrl = (item: Row | null) => {
    if (!isCurrent()) return;
    const url = new URL(location.href);
    url.searchParams.set('lane', lane);
    if (item) {
      url.searchParams.set('type', String(item.source_type));
      if(url.searchParams.get('id')!==String(item.source_id)||url.searchParams.get('type')!==item.source_type)url.searchParams.delete('rb_from');
      url.searchParams.set('id', String(item.source_id));
    } else {
      url.searchParams.delete('type');
      url.searchParams.delete('id');
    }
    history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  };

  const apply = (data: unknown) => {
    if (!isCurrent()) return;
    const snapshot = (data ?? {}) as Row;
    items = playableItems(snapshot.items);
    progress = new Map(((snapshot.progress ?? []) as Row[]).map((row) => [`${row.source_type}:${row.source_id}`, row]));
    liked = new Set(((snapshot.likes ?? []) as Row[]).map((row) => `${row.source_type}:${row.source_id}`));
    saved = new Set(((snapshot.watchlist ?? []) as Row[]).map((row) => `${row.source_type}:${row.source_id}`));
    comments = (snapshot.comments ?? []) as Row[];
    metrics = snapshot.metrics ?? {};
    if (active && !items.some((item) => itemKey(item) === itemKey(active!))) {
      active = null;
      comments = [];
    }
  };

  root.innerHTML = `<main class="media-ultimate watch-universe"><div class="media-ultimate__wrap">
    <header class="media-ultimate__head"><a href="/portal.html" aria-label="Back to Portal">←</a><div><p>RICH BIZNESS CINEMA</p><h1>Watch</h1></div><span class="media-ultimate__status">${user ? '● PERSONALIZED' : 'PUBLIC CINEMA'}</span></header>
    <nav class="watch-command"><a href="/live.html">WE LIT 🔥</a><a href="/feed.html">FEED</a><a href="/gallery.html">GALLERY</a><a href="/sports.html">SPORTS</a><a href="/gaming.html">GAMING</a><a href="/podcast.html">PODCAST</a><a href="/creator.html">CREATOR</a><a href="${user ? '/upload.html?route=feed' : '/tap-in.html?next=%2Fupload.html'}">DROP VIDEO</a></nav>
    <section id="watchHero" class="media-ultimate__hero"><div class="media-ultimate__empty">Loading the cinema network…</div></section>
    <section class="media-ultimate__metrics"><article><small>GLOBAL LIBRARY</small><strong id="watchLibraryCount">0</strong></article><article><small>CONTINUE WATCHING</small><strong id="watchContinueCount">0</strong></article><article><small>MY LIST</small><strong id="watchSavedCount">0</strong></article><article><small>COMPLETED</small><strong id="watchCompletedCount">0</strong></article></section>
    <nav class="media-ultimate__tabs">${[['featured','FEATURED'],['continue','CONTINUE'],['live','LIVE REPLAYS'],['podcast','PODCAST'],['gaming','GAMING'],['sports','SPORTS'],['feed','CREATOR FEED'],['saved','MY LIST']].map(([value,label])=>`<button class="${lane===value?'active':''}" data-lane="${value}">${label}</button>`).join('')}</nav>
    <section class="media-ultimate__section"><header><div><h3 id="watchLaneTitle">WE 🔥 📺</h3><p>Finished video only: live replays, video podcasts, creator films, game clips and sports replays.</p></div></header><div id="watchRail" class="cinema-rail"></div></section>
    <section class="media-ultimate__split"><article class="media-ultimate__panel"><header><h4>NOW WATCHING INTELLIGENCE</h4></header><div id="watchDetail" class="media-ultimate__list"></div></article><article class="media-ultimate__panel"><header><h4>RICH REACTIONS</h4></header><div id="watchComments" class="media-ultimate__chat"><div class="media-ultimate__empty">Choose a video.</div></div><form id="watchCommentForm" class="media-ultimate__form"><input id="watchCommentInput" maxlength="2000" placeholder="React to this drop..." ${user?'':'disabled'}><button class="media-ultimate__btn primary">${user?'POST':'TAP IN'}</button></form></article></section>
    <section class="media-ultimate__section"><header><div><h3>Because You Watch</h3><p>More finished video from the sections and creators already in your history.</p></div></header><div id="recommendGrid" class="media-ultimate__grid"></div></section>
  </div></main>`;

  const rail = q<HTMLElement>('#watchRail');
  const detail = q<HTMLElement>('#watchDetail');
  const commentsEl = q<HTMLElement>('#watchComments');
  const recs = q<HTMLElement>('#recommendGrid');
  const heroEl = q<HTMLElement>('#watchHero');

  const continueRows = () => items.filter((item) => {
    const row = progress.get(itemKey(item));
    return row && Number(row.position_seconds) > 0 && !row.completed;
  });

  const visible = () => lane === 'continue'
    ? continueRows()
    : lane === 'saved'
      ? items.filter((item) => saved.has(itemKey(item)))
      : lane === 'featured'
        ? items
        : items.filter((item) => String(item.section) === lane);

  const emptyLane = () => lane === 'live'
    ? '<div class="media-ultimate__empty" role="status"><strong>No Live replays to play yet.</strong><p>Only published replays with a video appear here. Clips saved on your device stay there unless you share them.</p></div>'
    : '<div class="media-ultimate__empty" role="status">Nothing in this lane yet.</div>';

  const unavailable = (isReplay: boolean) => `<div class="media-ultimate__empty" role="status">${isReplay ? 'This Live replay isn’t available to play.' : 'This video isn’t available to play.'} Choose another video below.</div>`;

  const card = (item: Row) => `<article class="media-ultimate__card" data-key="${esc(itemKey(item))}"><img src="${esc(safeUrl(item.thumbnail_url) || '/images/districts/watch.webp')}" alt=""><div class="watch-progress"><span style="width:${progressPercent(progress.get(itemKey(item)))}%"></span></div><div class="media-ultimate__card-body"><h4>${esc(item.title || 'Rich Cinema')}</h4><p>${esc(item.creator_name || 'Rich Creator')} · ${Number(item.view_count ?? 0).toLocaleString()} views</p><div class="media-ultimate__meta"><span>${esc((item.section || 'WATCH').toUpperCase())}</span><span>${progress.get(itemKey(item))?.completed ? 'COMPLETED' : `${progressPercent(progress.get(itemKey(item)))}%`}</span></div></div></article>`;

  const bind = (host: HTMLElement) => host.querySelectorAll<HTMLElement>('[data-key]').forEach((element) => {
    element.onclick = () => {
      if (!isCurrent()) return;
      const item = items.find((candidate) => itemKey(candidate) === element.dataset.key);
      if (item) void open(item);
    };
  });

  const renderMetrics = () => {
    if (!isCurrent()) return;
    q<HTMLElement>('#watchLibraryCount').textContent = String(metrics.library_count ?? items.length);
    q<HTMLElement>('#watchContinueCount').textContent = String(metrics.continue_count ?? continueRows().length);
    q<HTMLElement>('#watchSavedCount').textContent = String(metrics.saved_count ?? saved.size);
    q<HTMLElement>('#watchCompletedCount').textContent = String(metrics.completed_count ?? [...progress.values()].filter((row) => row.completed).length);
  };

  const renderComments = () => {
    if (!isCurrent()) return;
    if (!userId) {
      commentsEl.innerHTML = '<div class="media-ultimate__empty">Tap In to read and post comments.</div>';
      return;
    }
    commentsEl.innerHTML = comments.length
      ? comments.map((comment) => `<article><p>${esc(comment.body)}</p><small>${esc(comment.display_name || comment.username || 'Rich Viewer')} · ${new Date(comment.created_at).toLocaleString()}</small></article>`).join('')
      : '<div class="media-ultimate__empty">Start the conversation.</div>';
    commentsEl.scrollTop = commentsEl.scrollHeight;
  };

  const render = () => {
    if (!isCurrent()) return;
    const rows = visible();
    rail.innerHTML = rows.map(card).join('') || (lane === 'live' ? '<div class="media-ultimate__empty">No playable Live replays listed.</div>' : emptyLane());
    bind(rail);
    const basis = active?.section ? items.filter((item) => item.section === active!.section && itemKey(item) !== itemKey(active!)) : items.filter((item) => !active || itemKey(item) !== itemKey(active));
    recs.innerHTML = basis.slice(0, 8).map(card).join('') || '<div class="media-ultimate__empty">Recommendations build as you watch.</div>';
    bind(recs);
    renderComments();
  };

  const sync = async (force = false) => {
    if (!isCurrent() || !userId || !active || !player || (!force && player.currentTime < 1)) return;
    const source=active,media=player;
    const duration = Number.isFinite(player.duration) ? Math.floor(player.duration) : Number(active.duration_seconds ?? 0);
    const position = Math.floor(player.currentTime);
    if (!force && position === lastSyncedSecond) return;
    const completed = duration > 0 && position / duration > 0.92;
    const { error } = await action('progress', active, { position_seconds: position, duration_seconds: duration, completed, session_id: sessionId, device_type: /Mobi|Android/i.test(navigator.userAgent) ? 'mobile' : 'desktop' });
    if (error || !isCurrent()||active!==source||player!==media) return;
    lastSyncedSecond = position;
    progress.set(itemKey(active), { source_type: active.source_type, source_id: active.source_id, position_seconds: position, duration_seconds: duration, completed, last_watched_at: new Date().toISOString() });
    metrics.continue_count = continueRows().length;
    metrics.completed_count = [...progress.values()].filter((entry) => entry.completed).length;
    renderMetrics();
  };

  const endActiveSession = async () => {
    if (!userId || !activeSessionKey) return;
    const [sourceType, sourceId] = activeSessionKey.split(':');
    const item = items.find((candidate) => String(candidate.source_type) === sourceType && String(candidate.source_id) === sourceId);
    activeSessionKey = '';
    if (item) await action('end_session', item, { session_id: sessionId });
  };

  const releaseStats=createPlaybackStats(event=>supabase.rpc('rb_record_release_playback',event),()=>!!userId&&isCurrent());
  const teardown = async (save = true) => {
    releaseStats.dispose();
    if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
    if (player) {
      if (save) await sync(true);
      player.pause();
      player.removeAttribute('src');
      player.load();
      player = null;
    }
    await endActiveSession();
    lastSyncedSecond = -1;
  };

  const replaceChannel = async (item: Row) => {
    if (!userId) return;
    if (interactionChannel) await supabase.removeChannel(interactionChannel);
    if (!isCurrent()) return;
    interactionChannel = supabase.channel(`watch-owner:${mountEpoch}:${item.source_type}:${item.source_id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watch_comments', filter: `source_id=eq.${item.source_id}` }, () => { if (active === item) void load(item); })
      .subscribe();
  };

  const open = async (item: Row, savePrevious = true, refreshComments = true) => {
    if (!isCurrent()) return;
    awaitingEntry = false;
    if(switching){pendingSelection=item;return;}
    switching = true;
    ++requestEpoch;
    try {
      await teardown(savePrevious);
      if (!isCurrent()) return;
      active = item;
      setWatchUrl(item);
      if (userId && refreshComments) {
        const epoch = ++requestEpoch;
        const { data, error } = await readCatalog(item);
        if(!isCurrent()||epoch!==requestEpoch)return;if(error){active=null;heroEl.innerHTML='<div class="media-ultimate__empty">Video connection unavailable. Select a video to retry.</div>';return;}
        apply(data);
        const updated = items.find(candidate => itemKey(candidate) === itemKey(item));
        if (!active || !updated) {heroEl.innerHTML=unavailable(item.source_type === 'live_recording');detail.replaceChildren();render();return;}
        active = item = updated;
      }
      if (!isCurrent()) return;
      const kind=item.source_type==='game_clip'?'gaming':item.source_type==='podcast'?'podcast':null;
      const manage=kind?manageReleaseHref(userId,item.creator_id,kind,item.source_id):undefined;
      heroEl.innerHTML = hero(item, liked.has(itemKey(item)), saved.has(itemKey(item)), Boolean(userId),manage);
      detail.innerHTML = [['TITLE', `${item.title || 'Rich Cinema'} · ${item.section || 'watch'}`], ['CREATOR', item.creator_name || 'Rich Creator'], ['AUDIENCE', `${Number(item.view_count ?? 0).toLocaleString()} views`], ['PROGRESS', `${progressPercent(progress.get(itemKey(item)))}% watched · ${progress.get(itemKey(item))?.completed ? 'completed' : 'in progress'}`], ['LIBRARY', `${liked.has(itemKey(item)) ? 'liked' : 'not liked'} · ${saved.has(itemKey(item)) ? 'saved' : 'not saved'}`]].map(([label, value]) => `<div class="media-ultimate__row"><div><h5>${label}</h5><p>${esc(value)}</p></div></div>`).join('');
      player = q<HTMLVideoElement>('#watchPlayer');
      if(item.source_type==='game_clip'||item.source_type==='podcast')releaseStats.bind(player,item.source_type==='game_clip'?'game_clips':'podcast_episodes',item.source_id);
      if (player) {
        player.disablePictureInPicture = true;
        player.disableRemotePlayback = true;
        player.playsInline = true;
        const currentProgress = progress.get(itemKey(item)),mountedPlayer=player;
        mountedPlayer.addEventListener('loadedmetadata', () => { if (isCurrent()&&player===mountedPlayer&&currentProgress?.position_seconds && Number(currentProgress.position_seconds) < mountedPlayer.duration - 5) mountedPlayer.currentTime = Number(currentProgress.position_seconds); }, { once: true });
        player.addEventListener('play', () => { if (isCurrent() && mountedPlayer === player) { detail.querySelector('.watch-warning')?.remove(); if(userId){activeSessionKey = itemKey(item); void sync(true);} } });
        player.addEventListener('pause', () => { if (isCurrent() && mountedPlayer === player) void sync(true); });
        player.addEventListener('ended', () => { if (isCurrent() && mountedPlayer === player) void sync(true); });
        player.addEventListener('stalled', () => { if (isCurrent()&&player===mountedPlayer&&!detail.querySelector('.watch-warning')) detail.insertAdjacentHTML('afterbegin', '<div class="media-ultimate__empty watch-warning">STREAM STALLED — waiting for playback…</div>'); });
        const playbackStatus = q<HTMLElement>('#watchPlaybackStatus');
        const playButton = q<HTMLButtonElement>('#watchPlayBtn');
        const markPlaybackError = () => {
          if (!isCurrent() || player !== mountedPlayer) return;
          mountedPlayer.controls = false;
          detail.querySelector('.watch-warning')?.remove();
          playbackStatus.textContent = item.source_type === 'live_recording'
            ? 'This replay couldn’t play. Try again or choose another video.'
            : 'This video couldn’t play. Try again or choose another video.';
          playButton.textContent = 'Retry video';
        };
        mountedPlayer.addEventListener('error', markPlaybackError);
        mountedPlayer.addEventListener('loadeddata', () => {
          if (!isCurrent() || player !== mountedPlayer) return;
          mountedPlayer.controls = true;
          playbackStatus.textContent = '';
          playButton.textContent = '▶ WATCH NOW';
        });
        playButton.addEventListener('click', () => {
          if (!isCurrent() || player !== mountedPlayer) return;
          if (mountedPlayer.error || playbackStatus.textContent) mountedPlayer.load();
          void mountedPlayer.play().catch(() => { if (mountedPlayer.error) markPlaybackError(); });
        });
        if (mountedPlayer.error) markPlaybackError();
        if (userId) progressTimer = window.setInterval(() => { if (isCurrent()) void sync(false); }, 15000);
      }
      q<HTMLButtonElement>('#watchLikeBtn')?.addEventListener('click', async () => { if (!isCurrent() || !requireUser() ||pendingActions.has('like')) return; pendingActions.add('like');try{const { data, error } = await action('toggle_like', item); if (!error && isCurrent()&&active===item) { if ((data as Row)?.active) liked.add(itemKey(item)); else liked.delete(itemKey(item)); const button=q<HTMLButtonElement>('#watchLikeBtn');if(button){button.textContent=liked.has(itemKey(item))?'♥ LIKED':'♡ LIKE';button.setAttribute('aria-pressed',String(liked.has(itemKey(item))));} }}finally{pendingActions.delete('like');} });
      q<HTMLButtonElement>('#watchSaveBtn')?.addEventListener('click', async () => { if (!isCurrent() || !requireUser() ||pendingActions.has('save')) return; pendingActions.add('save');try{const { data, error } = await action('toggle_save', item); if (!error && isCurrent()&&active===item) { if ((data as Row)?.active) saved.add(itemKey(item)); else saved.delete(itemKey(item)); metrics.saved_count = saved.size; renderMetrics(); render(); const button=q<HTMLButtonElement>('#watchSaveBtn');if(button){button.textContent=saved.has(itemKey(item))?'✓ MY LIST':'+ MY LIST';button.setAttribute('aria-pressed',String(saved.has(itemKey(item))));} }}finally{pendingActions.delete('save');} });
      render();
      await replaceChannel(item);
    } finally {
      switching = false;
      if (pendingSelection && isCurrent()) {
        const next = pendingSelection;
        pendingSelection = null;
        void open(next);
      } else if (queued && !loading && isCurrent()) {
        queued = false;
        void load(active);
      }
    }
  };

  const load = async (selected: Row | null = active) => {
    if (!isCurrent()) return;
    if (loading || switching) { queued = true; return; }
    loading = true;
    const epoch = ++requestEpoch;
    try {
      const { data, error } = await readCatalog(selected);
      if (error) throw error;
      if (!isCurrent() || epoch !== requestEpoch) return;
      apply(data);
      if(!active&&player){await teardown(false);if(!isCurrent()||epoch!==requestEpoch)return;heroEl.innerHTML=unavailable(selected?.source_type === 'live_recording');detail.replaceChildren();}
      renderMetrics();
      render();
      if (awaitingEntry) {
        const entry = hasReplayLink
          ? items.find(item => item.source_type === replayType && String(item.source_id) === replayId)
          : visible()[0];
        if (entry) await open(entry, false);
        else heroEl.innerHTML = hasReplayLink
          ? unavailable(replayType === 'live_recording')
          : lane === 'live' ? emptyLane() : '<div class="media-ultimate__empty">No finished video is ready yet.</div>';
      }
    } catch (error) {
      if (!isCurrent() || epoch !== requestEpoch) return;
      if(player&&player.isConnected){const warning=detail.querySelector('.watch-warning');if(warning)warning.textContent='Connection interrupted. Current playback retained.';else detail.insertAdjacentHTML('afterbegin','<div class="media-ultimate__empty watch-warning" role="status">Connection interrupted. Current playback retained.</div>');}else heroEl.innerHTML = `<div class="media-ultimate__empty">${esc(error instanceof Error ? error.message : 'Watch network failed to load.')}</div>`;
    } finally {
      loading = false;
      if (queued && isCurrent()) { queued = false; void load(active); }
    }
  };

  root.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach((button) => {
    button.onclick = () => {
      if (!isCurrent()) return;
      const nextLane = button.dataset.lane!;
      if (!userId && ['saved', 'continue'].includes(nextLane)) {
        location.href = '/tap-in.html?next=' + encodeURIComponent('/watch.html?lane=' + nextLane);
        return;
      }
      lane = nextLane;
      awaitingEntry = false;
      root.querySelectorAll('[data-lane]').forEach((node) => node.classList.toggle('active', node === button));
      q<HTMLElement>('#watchLaneTitle').textContent = button.textContent ?? 'Watch';
      render();
      const first = visible()[0] ?? null;
      if (first) { void open(first); return; }
      const epoch = ++requestEpoch;
      pendingSelection = null;
      void teardown(true).then(() => {
        if (!isCurrent() || epoch !== requestEpoch) return;
        active = null;
        comments = [];
        detail.replaceChildren();
        if (interactionChannel) void supabase.removeChannel(interactionChannel);
        interactionChannel = null;
        setWatchUrl(null);
        renderComments();
        heroEl.innerHTML = emptyLane();
      });
    };
  });

  q<HTMLFormElement>('#watchCommentForm').onsubmit = async (event) => {
    event.preventDefault();
    if (!isCurrent() || !requireUser() || !active || commentBusy) return;
    const input = q<HTMLInputElement>('#watchCommentInput');
    const body = input.value.trim();
    if (!body) return;
    const submit = event.submitter as HTMLButtonElement | null;
    commentBusy=true;const selected=active;if (submit) submit.disabled = true;
    try { const { error } = await action('comment', selected, { body }); if (error) throw error; if(isCurrent()&&active===selected){input.value = ''; await load(selected);} }catch{if(isCurrent())detail.textContent='Comment delivery not confirmed. Please check before retrying.';}
    finally {commentBusy=false; if (submit) submit.disabled = false; }
  };

  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')void load(active);};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  const cleanup = async () => {
    if (disposed) return;
    disposed = true;identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);
    requestEpoch++;
    queued = false;
    await teardown(true);
    if (catalogChannel) await supabase.removeChannel(catalogChannel);
    if (interactionChannel) await supabase.removeChannel(interactionChannel);
    if (ownerChannel) await supabase.removeChannel(ownerChannel);
    catalogChannel = null;
    interactionChannel = null;
    ownerChannel = null;
    const host = window as CleanupHost;
    if (host.__rbPageCleanup === cleanup) host.__rbPageCleanup = null;
    window.removeEventListener('pagehide', onPageExit);
    window.removeEventListener('beforeunload', onPageExit);
  };
  const onPageExit = () => { void cleanup(); };
  (window as CleanupHost).__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', onPageExit, { once: true });
  window.addEventListener('beforeunload', onPageExit, { once: true });

  await load();
  if (!isCurrent()) return;

  catalogChannel = supabase.channel(`watch-catalog-owner:${mountEpoch}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'live_recordings' }, () => void load(active))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_episodes' }, () => void load(active))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'feed_posts' }, () => void load(active))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_clips' }, () => void load(active))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sports_uploads' }, () => void load(active))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sports_broadcasts' }, () => void load(active))
    .subscribe();

  if (userId) {
    ownerChannel = supabase.channel(`watch-user:${mountEpoch}:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watch_progress', filter: `user_id=eq.${userId}` }, () => void load(active))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watch_likes', filter: `user_id=eq.${userId}` }, () => void load(active))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watchlist_items', filter: `user_id=eq.${userId}` }, () => void load(active))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watch_sessions', filter: `user_id=eq.${userId}` }, () => void load(active))
      .subscribe();
  }
}

function hero(item: Row, isLiked: boolean, isSaved: boolean, signedIn: boolean, manage?:string) {
  const poster = safeUrl(item.thumbnail_url) || '/images/districts/watch.webp';
  const media = safeUrl(item.media_url);
  return `<video id="watchPlayer" class="media-ultimate__hero-media" controls playsinline webkit-playsinline disablePictureInPicture disableRemotePlayback preload="metadata" poster="${esc(poster)}" src="${esc(media)}"></video><div class="media-ultimate__hero-copy"><span class="media-ultimate__eyebrow">WE 🔥 📺 · ${esc((item.section || 'WATCH').toUpperCase())}</span><h2>${esc(item.title || 'Rich Cinema')}</h2><p>${esc(item.description || 'Premium finished video from across the Rich Bizness universe.')}</p><p id="watchPlaybackStatus" class="watch-playback-status" role="status"></p><div class="media-ultimate__actions"><button id="watchPlayBtn" class="media-ultimate__btn primary" type="button">▶ WATCH NOW</button><button id="watchLikeBtn" class="media-ultimate__btn" type="button">${isLiked ? '♥ LIKED' : '♡ LIKE'}</button><button id="watchSaveBtn" class="media-ultimate__btn" type="button">${isSaved ? '✓ MY LIST' : '+ MY LIST'}</button><a class="media-ultimate__btn" href="${signedIn ? '/messages.html' : '/tap-in.html?next=%2Fmessages.html'}">SHARE IN RICH-DM’S</a>${manage?`<a class="media-ultimate__btn" data-manage-release href="${esc(manage)}">MANAGE RELEASE</a>`:''}</div></div>`;
}
