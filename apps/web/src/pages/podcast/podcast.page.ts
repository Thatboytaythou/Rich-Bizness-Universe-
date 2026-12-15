import {audioRoom} from '../../core/audio-room';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/rich-sound.css';
import './podcast-sound.css';

type Row = Record<string, any>;
type Snapshot = { shows?: Row[]; episodes?: Row[]; comments?: Row[]; liked?: boolean; metrics?: Row };
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
const fmt = (value: unknown) => Number(value ?? 0).toLocaleString();
const safe = (value: unknown) => { if(typeof value!=='string'||!value.trim())return '';try { const url = new URL(String(value || ''), location.origin); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };
const runtime = (value: unknown) => Number(value ?? 0) > 0 ? `${Math.floor(Number(value) / 60)}:${String(Number(value) % 60).padStart(2, '0')}` : 'EPISODE';

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app');
  const host = window as CleanupHost;
  const mountEpoch = root.dataset.pageEpoch ?? '';
  let destroyed = false;
  const identity=bindSectionIdentity(root);
  const isCurrent = () =>identity.current()&&!destroyed && root.dataset.pageEpoch === mountEpoch && root.dataset.pageOwner === 'rich-bizness-podcast-v4';

  const user = getAuthSnapshot().user;
  const userId = user?.id ?? null;
  if(!userId){
    audioRoom(root,'podcast');
    const leave=async()=>{identity.dispose();window.removeEventListener('pagehide',leave);if(host.__rbPageCleanup===leave)host.__rbPageCleanup=null;};
    host.__rbPageCleanup=leave;
    window.addEventListener('pagehide',leave,{once:true});
    return;
  }

  root.innerHTML = `<main class="sound-universe podcast-sound"><div class="sound-wrap">
    <header class="sound-head"><a href="/portal.html" aria-label="Back to portal">←</a><div class="sound-brand"><small>RICH BIZNESS ORIGINAL PODCASTS</small><h1>Podcast Universe</h1></div><nav class="sound-nav" aria-label="Rich Sound sections"><a href="/music.html">MUSIC</a><a class="active" href="/podcast.html" aria-current="page">PODCAST</a><a href="/radio.html">RADIO</a></nav></header>
    <section class="sound-hero"><article id="podcastStage" class="sound-now" aria-label="Featured episode"></article><aside class="sound-panel podcast-command"><section id="podcastMetrics" class="sound-metrics" aria-label="Podcast catalog"></section><div class="podcast-queue-head"><div><small>RICH ORIGINALS</small><h2>Episode queue</h2></div><span id="podcastQueueCount"></span></div><nav class="podcast-show-tabs" id="showTabs" aria-label="Filter podcast shows"></nav><div id="episodeQueue" class="sound-list"></div></aside></section>
    <section class="sound-lower"><article class="sound-panel"><h3>EPISODE DETAILS</h3><div id="episodeDetail" class="sound-list"></div></article><article class="sound-panel"><h3>LISTENER CONVERSATION</h3><div id="podcastComments" class="sound-comments"></div><form id="podcastCommentForm" class="sound-form"><input id="podcastCommentInput" aria-label="Episode comment" maxlength="2000" placeholder="Join the discussion…" autocomplete="off"><button class="sound-btn primary">POST</button></form></article></section>
    <section class="sound-panel podcast-creator"><h3>PODCAST CREATOR</h3><div class="sound-actions"><a class="sound-btn primary" href="/upload.html?route=podcast">DROP EPISODE</a><a class="sound-btn" href="/live.html?category=podcast">GO LIVE</a><a class="sound-btn" href="/watch.html?lane=podcast">WATCH REPLAYS</a><a class="sound-btn" href="/creator.html">CREATOR HUB</a></div></section>
    <aside id="podcastPlayer" class="sound-player" aria-label="Podcast playback" hidden><img id="podcastPlayerCover" alt=""><div class="podcast-player-copy"><strong id="podcastPlayerTitle"></strong><small id="podcastPlayerMeta"></small></div><div class="podcast-player-controls"><button id="podcastPrev" type="button" aria-label="Previous episode">⏮</button><button id="podcastToggle" type="button" aria-label="Play episode">▶</button><button id="podcastNext" type="button" aria-label="Next episode">⏭</button></div></aside>
    <p id="podcastStatus" class="sound-empty" role="status"></p>
  </div></main>`;

  const stage = root.querySelector<HTMLElement>('#podcastStage')!;
  const metrics = root.querySelector<HTMLElement>('#podcastMetrics')!;
  const tabs = root.querySelector<HTMLElement>('#showTabs')!;
  const count = root.querySelector<HTMLElement>('#podcastQueueCount')!;
  const queue = root.querySelector<HTMLElement>('#episodeQueue')!;
  const detail = root.querySelector<HTMLElement>('#episodeDetail')!;
  const comments = root.querySelector<HTMLElement>('#podcastComments')!;
  const form = root.querySelector<HTMLFormElement>('#podcastCommentForm')!;
  const input = root.querySelector<HTMLInputElement>('#podcastCommentInput')!;
  const status = root.querySelector<HTMLElement>('#podcastStatus')!;
  const player = root.querySelector<HTMLElement>('#podcastPlayer')!;

  let snapshot: Snapshot = {};
  let active: Row | null = null;
  let showId = 'all';
  let networkChannel: Channel | null = null;
  let commentChannel: Channel | null = null;
  let listenerChannel: Channel | null = null;
  let loading = false, loadSelection=-1;let commentBusy=false;
  let queued = false;
  let refreshTimer: number | undefined;
  let statusTimer: number | undefined;
  let lastHistory = 0;
  let playCounted = false;
  let autoplayAfterOpen = false;
  let requestEpoch = 0;
  let selectionEpoch=0;
  let commentEpoch=0;

  const setStatus = (message: string, error = false) => {
    if (!isCurrent()) return;
    status.textContent = message;
    status.dataset.error = String(error);
    window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => { if (isCurrent() && status.textContent === message) status.textContent = ''; }, 3200);
  };

  const requireUser = () => { if (userId) return true; location.assign(`/tap-in.html?next=${encodeURIComponent(location.pathname + location.search)}`); return false; };
  const action = async (name: string, payload: Row) => {if(!isCurrent())throw Error('Section no longer active'); const { data, error } = await supabase.rpc('rb_podcast_action', { p_action: name, p_payload: payload }); if (error) throw error; return (data ?? {}) as Row; };
  const visible = () => showId === 'all' ? snapshot.episodes ?? [] : (snapshot.episodes ?? []).filter((episode) => String(episode.show_id) === showId);
  const activeIndex = () => visible().findIndex((episode) => String(episode.id) === String(active?.id ?? ''));

  const renderComments = () => {
    if (!isCurrent()) return;
    comments.innerHTML = (snapshot.comments ?? []).map((comment) => `<article class="sound-comment"><b>${esc(comment.display_name || comment.username || 'Rich Listener')}</b><p>${esc(comment.body)}</p></article>`).join('') || '<div class="sound-empty">Start the conversation.</div>';
    comments.scrollTop = comments.scrollHeight;
  };

  const renderQueue = () => {
    if (!isCurrent()) return;
    const episodes = visible();
    count.textContent = episodes.length + (episodes.length === 1 ? ' EPISODE' : ' EPISODES');
    queue.innerHTML = episodes.map((episode, index) => `<button type="button" class="sound-card ${String(active?.id) === String(episode.id) ? 'active' : ''}" aria-pressed="${String(active?.id) === String(episode.id)}" data-id="${esc(episode.id)}"><img src="${esc(safe(episode.thumbnail_url || episode.cover_url || episode.show_cover_url) || '/images/districts/air-studio.webp')}" alt=""><div><b>${esc(episode.title || 'Rich Podcast')}</b><small>${esc(episode.show_title || episode.display_name || 'Rich Original')} · ${runtime(episode.duration_seconds)} · ${esc((episode.media_type || 'audio').toUpperCase())}</small></div><strong>${String(index + 1).padStart(2, '0')}</strong></button>`).join('') || '<div class="sound-empty">No episodes in this show.</div>';
    queue.querySelectorAll<HTMLButtonElement>('[data-id]').forEach((button) => { button.onclick = () => { const episode = (snapshot.episodes ?? []).find((candidate) => String(candidate.id) === button.dataset.id); if (episode) void openEpisode(episode, false, true); }; });
  };

  const renderTabs = () => {
    if (!isCurrent()) return;
    tabs.innerHTML = `<button type="button" class="${showId === 'all' ? 'active' : ''}" aria-pressed="${showId === 'all'}" data-show="all">ALL SHOWS</button>${(snapshot.shows ?? []).map((show) => `<button type="button" class="${showId === String(show.id) ? 'active' : ''}" aria-pressed="${showId === String(show.id)}" data-show="${esc(show.id)}">${esc(show.title)}</button>`).join('')}`;
    tabs.querySelectorAll<HTMLButtonElement>('[data-show]').forEach((button) => { button.onclick = () => { showId = button.dataset.show || 'all'; renderTabs(); renderQueue(); const first = visible()[0]; if (first) void openEpisode(first, false, true); }; });
  };

  const render = () => {
    if (!isCurrent()) return;
    const values = snapshot.metrics ?? {};
    metrics.innerHTML = `<article><small>SHOWS</small><strong>${fmt(values.shows)}</strong></article><article><small>EPISODES</small><strong>${fmt(values.episodes)}</strong></article><article><small>AUDIO</small><strong>${fmt(values.audio_episodes)}</strong></article><article><small>VIDEO</small><strong>${fmt(values.video_episodes)}</strong></article>`;
    renderTabs(); renderQueue(); renderComments();
  };

  const persist = async (media: HTMLMediaElement, completed = false) => {
    if (!userId || !active || !isCurrent() || media!==getMedia()) return;
    const selected=active;const selection=selectionEpoch;
    const now = Date.now();
    if (!completed && now - lastHistory < 15000) return;
    lastHistory = now;
    try { await action('history', { episode_id: selected.id, progress_seconds: Math.floor(completed && Number.isFinite(media.duration) ? media.duration : media.currentTime || 0), completed, media_type: selected.media_type || 'audio', started: !playCounted }); if(selection===selectionEpoch)playCounted = true; } catch {}
  };

  const getMedia = () => root.querySelector<HTMLMediaElement>('#podcastMedia');
  const playActive = async () => { const media = getMedia(); if (!media) return setStatus('This episode has no playable media source.', true); try { await media.play(); await persist(media, false); } catch { setStatus('Episode playback could not start.', true); } };

  const subscribeComments = async (episodeId: string | null) => {
    const revision=++commentEpoch;const old=commentChannel;commentChannel=null;if(old)await supabase.removeChannel(old);
    if (!episodeId || !isCurrent() || revision!==commentEpoch || String(active?.id)!==episodeId) return;
    commentChannel = supabase.channel(`podcast-comments:${mountEpoch}:${episodeId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_comments', filter: `episode_id=eq.${episodeId}` }, () => scheduleLoad(episodeId)).subscribe();
  };

  const syncUrl = (episodeId: string) => { if (!isCurrent()) return; const url = new URL(location.href); url.searchParams.set('episode', episodeId); url.searchParams.delete('id'); history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`); };

  const openEpisode = async (episode: Row, shouldPlay = false, refresh = false) => {
    if (!isCurrent()) return;
    const selection=++selectionEpoch;const old=getMedia();if(old){old.pause();old.onplay=null;old.onpause=null;old.ontimeupdate=null;old.onended=null;old.removeAttribute('src');old.load();}
    active = episode;
    lastHistory=0;
    playCounted = false;
    autoplayAfterOpen = shouldPlay;
    if (refresh) await load(String(episode.id), false);
    if (!isCurrent()||selection!==selectionEpoch) return;
    const current = (snapshot.episodes ?? []).find((candidate) => String(candidate.id) === String(episode.id));
    if(!current||String(active?.id)!==String(episode.id))return;
    active = current;
    const video = safe(current.video_url || (current.media_type === 'video' ? current.file_url : ''));
    const audio = safe(current.audio_url || (current.media_type !== 'video' ? current.file_url : ''));
    const poster = safe(current.thumbnail_url || current.cover_url || current.show_cover_url) || '/images/districts/air-studio.webp';
    const mediaType = video ? 'video' : audio ? 'audio' : 'processing';
    stage.dataset.format = mediaType;
    const toggle = root.querySelector<HTMLButtonElement>('#podcastToggle')!;
    toggle.textContent = '▶'; toggle.setAttribute('aria-label', 'Play episode'); toggle.disabled = mediaType === 'processing';
    stage.innerHTML = `${video ? `<video id="podcastMedia" src="${esc(video)}" poster="${esc(poster)}" controls playsinline preload="metadata"></video>` : `<img src="${esc(poster)}" alt="">`}<div class="sound-copy"><span class="podcast-kicker">RICH ORIGINAL · ${esc(current.show_category || 'PODCAST')}</span><h2>${esc(current.title || 'Rich Podcast')}</h2><p>${esc(current.description || 'Long-form conversation, culture, business and creator stories from the Rich Bizness universe.')}</p>${audio && !video ? `<audio id="podcastMedia" src="${esc(audio)}" controls preload="metadata"></audio>` : mediaType === 'processing' ? '<p>Episode processing.</p>' : ''}<div class="sound-actions"><button id="podcastPlayBtn" class="sound-btn primary" ${mediaType === 'processing' ? 'disabled' : ''}>▶ PLAY EPISODE</button><button id="podcastLikeBtn" class="sound-btn">${snapshot.liked ? '♥ LIKED' : '♡ LIKE'}</button><a class="sound-btn" href="/profile.html?id=${encodeURIComponent(String(current.creator_id || current.user_id || ''))}">HOST PROFILE</a><a class="sound-btn" href="/live.html?category=podcast">WE LIT 🔥</a><a class="sound-btn" href="/watch.html?lane=podcast&type=podcast&id=${encodeURIComponent(String(current.id))}">WE 🔥 📺</a></div></div>`;
    detail.innerHTML = [['FORMAT', `${mediaType.toUpperCase()} · ${runtime(current.duration_seconds)}`], ['SHOW', `${current.show_title || 'Rich Original'} · ${current.show_category || 'Podcast'}`], ['AUDIENCE', `${fmt(current.play_count)} plays · ${fmt(current.like_count)} likes · ${fmt(current.comment_count)} comments`], ['LISTEN OR WATCH', 'Browse this show in the episode queue or open the video in Watch.']].map(([name, value]) => `<div class="sound-comment"><div><h5>${name}</h5><p>${esc(value)}</p></div></div>`).join('');
    player.hidden = false;
    root.querySelector<HTMLImageElement>('#podcastPlayerCover')!.src = poster;
    root.querySelector<HTMLElement>('#podcastPlayerTitle')!.textContent = current.title || 'Rich Podcast';
    root.querySelector<HTMLElement>('#podcastPlayerMeta')!.textContent = `${current.show_title || current.display_name || 'Rich Original'} · ${runtime(current.duration_seconds)}`;
    renderQueue(); syncUrl(String(current.id)); await subscribeComments(String(current.id));
    if(!isCurrent()||selection!==selectionEpoch)return;
    const media = getMedia();
    if (media) {
      media.onerror=()=>{if(isCurrent()&&selection===selectionEpoch&&media.hasAttribute('src'))setStatus('Episode unavailable. Try again or choose another episode.',true);};
      media.onplay = () => { if (!isCurrent()) return; const toggle = root.querySelector<HTMLButtonElement>('#podcastToggle'); if (toggle) { toggle.textContent = 'Ⅱ'; toggle.setAttribute('aria-label', 'Pause episode'); } void persist(media, false); };
      media.onpause = () => { if (!isCurrent()) return; const toggle = root.querySelector<HTMLButtonElement>('#podcastToggle'); if (toggle) { toggle.textContent = '▶'; toggle.setAttribute('aria-label', 'Play episode'); } };
      media.ontimeupdate = () => { if (isCurrent()) void persist(media, false); };
      media.onended = () => { if (isCurrent()) { void persist(media, true); if(activeIndex()>=0&&activeIndex()+1<visible().length)void moveQueue(1); } };
    }
    root.querySelector<HTMLButtonElement>('#podcastPlayBtn')!.onclick = () => void playActive();
    root.querySelector<HTMLButtonElement>('#podcastLikeBtn')!.onclick = async () => { if (!requireUser()) return; try { const result = await action('toggle_like', { episode_id: current.id }); if (!isCurrent()) return; snapshot.liked = Boolean(result.liked); await load(String(current.id), false); if (isCurrent()&&selection===selectionEpoch){const button=root.querySelector<HTMLButtonElement>('#podcastLikeBtn');if(button)button.textContent=snapshot.liked?'♥ LIKED':'♡ LIKE';} } catch (error) { setStatus(error instanceof Error ? error.message : 'Like failed', true); } };
    if (autoplayAfterOpen) { autoplayAfterOpen = false; await playActive(); }
  };

  const moveQueue = async (direction: number) => { const list = visible(); if (!list.length || !isCurrent()) return; const media = getMedia(); if (media) await persist(media, false); const current = activeIndex(); const next = current < 0 ? 0 : (current + direction + list.length) % list.length; const selected=list[next];if(selected)await openEpisode(selected, true, true); };

  const emptyStage = (message: string, retry = false) => {
    stage.dataset.format = 'empty';
    stage.innerHTML = `<div class="sound-copy"><span class="podcast-kicker">RICH ORIGINALS</span><h2>Find your next listen.</h2><p>${esc(message)}</p><div class="sound-actions"><a class="sound-btn" href="${retry ? '/podcast.html' : '/upload.html?route=podcast'}">${retry ? 'Retry' : 'Upload an episode'}</a></div></div>`;
  };

  const load = async (episodeId?: string, open = true) => {
    if (!isCurrent()) return;
    if (loading&&loadSelection===selectionEpoch) { queued = true; return; }
    loadSelection=selectionEpoch;
    const epoch = ++requestEpoch;const selection=selectionEpoch;
    loading = true;
    try {
      const { data, error } = await supabase.rpc('rb_podcast_snapshot', { p_episode_id: episodeId || active?.id || null, p_limit: 100 });
      if (error) throw error;
      if (!isCurrent() || epoch !== requestEpoch || selection!==selectionEpoch) return;
      const previousId=String(active?.id??'');
      snapshot = (data ?? {}) as Snapshot;
      const params = new URLSearchParams(location.search);
      const requested = episodeId || params.get('episode') || params.get('id');
      active = (snapshot.episodes ?? []).find((episode) => String(episode.id) === String(requested)) ?? (active ? (snapshot.episodes ?? []).find((episode) => String(episode.id) === String(active?.id)) : null) ?? (snapshot.episodes ?? [])[0] ?? null;
      render();
      if (active && (open||!getMedia()||String(active.id)!==previousId)) await openEpisode(active, false, false);
      if (!active && isCurrent()) { emptyStage('No episodes published yet.'); detail.innerHTML = ''; player.hidden = true; await subscribeComments(null); }
    } catch (error) {
      if (!isCurrent() || epoch !== requestEpoch || selection!==selectionEpoch) return;
      if(getMedia()?.getAttribute('src')&&active){setStatus('Episode updates paused. Try again shortly.',true);return;}
      snapshot = {}; active = null;
      const media = getMedia(); if (media) { media.pause(); media.removeAttribute('src'); media.load(); }
      player.hidden = true; render(); emptyStage('Podcast network is temporarily unavailable.', true); detail.innerHTML = ''; await subscribeComments(null); setStatus(error instanceof Error ? error.message : 'Podcast sync failed', true);
    } finally { if(epoch===requestEpoch){loading = false; if (queued && isCurrent()) { queued = false; void load(active?.id ? String(active.id) : undefined, false); } }}
  };

  const scheduleLoad = (episodeId?: string) => { if (!isCurrent()) return; window.clearTimeout(refreshTimer); refreshTimer = window.setTimeout(() => { if (isCurrent()&&(!episodeId||String(active?.id)===episodeId)) void load(active?.id ? String(active.id) : undefined, false); }, 180); };

  form.onsubmit = async (event) => { event.preventDefault(); if (!active || !requireUser() || !isCurrent()||commentBusy) return; const body = input.value.trim(); if (!body) return; const button = form.querySelector<HTMLButtonElement>('button')!; button.disabled = true;commentBusy=true;const episodeId=String(active.id); try { await action('comment', { episode_id: episodeId, body }); if (!isCurrent()||String(active?.id)!==episodeId) return; input.value = ''; await load(episodeId, false); } catch (error) { setStatus(error instanceof Error ? error.message : 'Comment failed', true); } finally {commentBusy=false; if (isCurrent()) button.disabled = false; } };

  root.querySelector<HTMLButtonElement>('#podcastPrev')!.onclick = () => void moveQueue(-1);
  root.querySelector<HTMLButtonElement>('#podcastNext')!.onclick = () => void moveQueue(1);
  root.querySelector<HTMLButtonElement>('#podcastToggle')!.onclick = () => { const media = getMedia(); if (!media) return setStatus('This episode has no playable media source.', true); if (media.paused) void playActive(); else media.pause(); };

  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')scheduleLoad();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  const cleanup = async () => {
    if (destroyed) return;
    destroyed = true;identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);
    requestEpoch++;selectionEpoch++;commentEpoch++;
    window.clearTimeout(refreshTimer);
    window.clearTimeout(statusTimer);
    const media = getMedia();
    if (media) { media.pause(); media.onplay = null; media.onpause = null; media.ontimeupdate = null; media.onended = null; media.removeAttribute('src'); media.load(); }
    const removals = [networkChannel, commentChannel, listenerChannel].filter(Boolean).map((channel) => supabase.removeChannel(channel as Channel));
    await Promise.allSettled(removals);
    networkChannel = null; commentChannel = null; listenerChannel = null;
    if (host.__rbPageCleanup === cleanup) host.__rbPageCleanup = null;
    window.removeEventListener('pagehide', onPageExit);
    window.removeEventListener('beforeunload', onPageExit);
  };
  const onPageExit = () => { void cleanup(); };
  host.__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', onPageExit, { once: true });
  window.addEventListener('beforeunload', onPageExit, { once: true });

  await load(undefined, true);
  if (!isCurrent()) return;
  networkChannel = supabase.channel(`podcast-network-owner:${mountEpoch}`).on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_shows' }, () => scheduleLoad()).on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_episodes' }, () => scheduleLoad()).subscribe();
  if (userId && isCurrent()) {
    listenerChannel = supabase.channel(`podcast-listener:${mountEpoch}:${userId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'podcast_likes', filter: `user_id=eq.${userId}` }, () => scheduleLoad()).on('postgres_changes', { event: '*', schema: 'public', table: 'audio_listening_history', filter: `user_id=eq.${userId}` }, () => scheduleLoad()).subscribe();
  }
}
