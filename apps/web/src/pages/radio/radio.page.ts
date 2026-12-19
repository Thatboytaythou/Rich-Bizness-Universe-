import {manageReleaseHref} from '../../core/media/release-playback';
import {createPlaybackStats} from '../../core/media/playback-stats';
import {audioRoom} from '../../core/audio-room';
import {browserSessionId} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/rich-sound.css';

type Row = Record<string, any>;
type Snapshot = { stations?: Row[]; active_id?: string | null; liked?: boolean; comments?: Row[]; metrics?: Row };
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
const fmt = (value: unknown) => Number(value ?? 0).toLocaleString();
const safeMedia = (value: unknown) => { if(typeof value!=='string'||!value.trim())return '';try { const url = new URL(String(value || ''), location.origin); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const host = window as CleanupHost;
  const mountEpoch = root.dataset.pageEpoch ?? '';

  const identity=bindSectionIdentity(root);
  const user = getAuthSnapshot().user;
  const userId = user?.id ?? null;
  if(!userId){
    audioRoom(root,'radio');
    const leave=async()=>{identity.dispose();window.removeEventListener('pagehide',leave);if(host.__rbPageCleanup===leave)host.__rbPageCleanup=null;};
    host.__rbPageCleanup=leave;
    window.addEventListener('pagehide',leave,{once:true});
    return;
  }
  const anonymousId = browserSessionId('rb_radio_anon','session');

  root.innerHTML = `<main class="sound-universe radio-universe"><div class="sound-wrap">
    <header class="sound-head"><a href="/portal.html">←</a><div class="sound-brand"><small>RICH BIZNESS LIVE AUDIO</small><h1>Radio Universe</h1></div><nav class="sound-nav"><a href="/music.html">MUSIC</a><a href="/podcast.html">PODCAST</a><a class="active" href="/radio.html">RADIO</a></nav></header>
    <section class="sound-hero"><article id="radioHero" class="sound-now radio-now"></article><aside class="sound-panel radio-command-panel"><section id="radioMetrics" class="sound-metrics"></section><div class="radio-list-head"><div><small>GLOBAL AIRWAVES</small><h2>Station queue</h2></div><span id="radioQueueCount">0 STATIONS</span></div><div id="radioList" class="sound-list"></div></aside></section>
    <section class="sound-lower"><article class="sound-panel radio-network-panel"><h3>ON AIR NETWORK</h3><p>Pick a station to join the listener room.</p><div class="radio-network-badges"><span>24/7 SIGNAL</span><span>LIVE AUDIO</span><span>CREATOR TAKEOVERS</span><span>GLOBAL NETWORK</span></div><div class="sound-actions"><a class="sound-btn primary" href="/upload.html?route=radio">BUILD STATION</a><a class="sound-btn" href="/creator.html">CREATOR HUB</a><a class="sound-btn" href="/live.html?category=radio">GO LIVE</a></div></article><article class="sound-panel"><h3>STATION STATUS</h3><div id="radioStatus" class="sound-empty">Select a station to connect.</div></article></section>
    <section class="sound-panel radio-conversation-panel"><div class="radio-conversation-head"><div><small>LIVE LISTENER ROOM</small><h3>STATION CONVERSATION</h3></div><span id="radioConversationSignal">OFF AIR</span></div><div id="radioComments" class="sound-comments"></div><form id="radioCommentForm" class="sound-form"><input id="radioCommentInput" maxlength="2000" placeholder="Talk inside the station..."><button class="sound-btn primary">POST</button></form></section>
    <aside id="radioPlayer" class="sound-player radio-player" hidden><img id="radioPlayerCover" alt=""><div class="radio-player-copy"><strong id="radioPlayerTitle"></strong><small id="radioPlayerMeta"></small></div><div class="radio-player-controls"><button id="radioPrev" type="button" aria-label="Previous station">⏮</button><button id="radioToggle" type="button" aria-label="Play or pause station">▶</button><button id="radioNext" type="button" aria-label="Next station">⏭</button></div><audio id="radioAudio" controls preload="none"></audio></aside>
    <p id="radioMessage" class="sound-empty" role="status"></p>
  </div></main>`;

  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const list = q<HTMLElement>('#radioList');
  const hero = q<HTMLElement>('#radioHero');
  const metrics = q<HTMLElement>('#radioMetrics');
  const status = q<HTMLElement>('#radioStatus');
  const comments = q<HTMLElement>('#radioComments');
  const commentForm = q<HTMLFormElement>('#radioCommentForm');
  const commentInput = q<HTMLInputElement>('#radioCommentInput');
  const conversationSignal = q<HTMLElement>('#radioConversationSignal');
  const message = q<HTMLElement>('#radioMessage');
  const player = q<HTMLElement>('#radioPlayer');
  const audio = q<HTMLAudioElement>('#radioAudio');

  let snapshot: Snapshot = {};
  let stations: Row[] = [];
  const releaseStats=createPlaybackStats(event=>supabase.rpc('rb_record_release_playback',event),()=>!!userId&&isCurrent());
  let active: Row | null = null;
  let sessionId: string | null = null;
  let sessionStartedAt = 0;
  let sessionStationId:string|null=null;
  let sessionStarting=false;
  let sessionEpoch=0;
  let selectionEpoch=0;
  let commentEpoch=0;
  let stationChannel: Channel | null = null;
  let commentChannel: Channel | null = null;
  let listenerChannel: Channel | null = null;
  let loading = false;
  let queued = false, loadSelection=-1;
  let destroyed = false;
  let refreshTimer: number | undefined;
  let messageTimer: number | undefined;
  let autoplayAfterSelect = false;


  const isCurrent = () =>identity.current()&&!destroyed && root.dataset.pageEpoch === mountEpoch && root.dataset.pageOwner === 'rich-bizness-radio-v4';
  const setMessage = (text: string, error = false) => {
    if (!isCurrent()) return;
    message.textContent = text;
    message.dataset.error = String(error);
    window.clearTimeout(messageTimer);
    messageTimer = window.setTimeout(() => { if (isCurrent() && message.textContent === text) message.textContent = ''; }, 3200);
  };
  const requireUser = () => { if (userId) return true; location.assign(`/tap-in.html?next=${encodeURIComponent(location.pathname + location.search)}`); return false; };
  const action = async (name: string, payload: Row) => {if((getAuthSnapshot().user?.id??null)!==userId)throw Error('Identity changed'); const { data, error } = await supabase.rpc('rb_radio_action', { p_action: name, p_payload: payload }); if (error) throw error; return (data ?? {}) as Row; };
  const activeIndex = () => stations.findIndex((station) => String(station.id) === String(active?.id ?? ''));

  const renderMetrics = () => {
    if (!isCurrent()) return;
    const m = snapshot.metrics ?? {};
    metrics.innerHTML = `<article><small>STATIONS</small><strong>${fmt(m.stations ?? stations.length)}</strong></article><article><small>LIVE NOW</small><strong>${fmt(m.live_now ?? stations.filter((station) => station.is_live).length)}</strong></article><article><small>LISTENERS</small><strong>${fmt(m.listeners)}</strong></article><article><small>LIKES</small><strong>${fmt(m.likes)}</strong></article>`;
    q<HTMLElement>('#radioQueueCount').textContent = `${fmt(stations.length)} STATIONS`;
  };

  const renderComments = () => {
    if (!isCurrent()) return;
    const rows = snapshot.comments ?? [];
    conversationSignal.textContent = active?.is_live ? 'LIVE ROOM' : active ? 'STATION ROOM' : 'OFF AIR';
    comments.innerHTML = active ? rows.map((row) => `<article class="sound-comment"><b>${esc(row.display_name || row.username || 'Rich Listener')}</b><p>${esc(row.comment)}</p></article>`).join('') || '<div class="sound-empty">Start the station conversation.</div>' : '<div class="sound-empty">Select a station to open its listener room.</div>';
  };

  const renderList = () => {
    if (!isCurrent()) return;
    list.innerHTML = stations.map((station, index) => `<button class="sound-card ${active && String(active.id) === String(station.id) ? 'active' : ''}" data-id="${esc(station.id)}"><span class="radio-station-index">${String(index + 1).padStart(2, '0')}</span><img src="${esc(safeMedia(station.cover_url) || '/images/districts/frequency.webp')}" alt=""><span><b>${esc(station.station_name || 'Rich Radio')}</b><small>${station.is_live ? '● LIVE' : station.station_tag==='Recorded show' ? 'ON DEMAND' : 'RADIO'} · ${esc(station.station_tag || station.genre || 'Global')}</small></span><strong>${fmt(station.listener_count)} ◉</strong></button>`).join('') || '<div class="sound-empty">The Radio Universe is ready for its first station.</div>';
    list.querySelectorAll<HTMLElement>('[data-id]').forEach((node) => { node.onclick = () => { const station = stations.find((item) => String(item.id) === node.dataset.id); if (station) void selectStation(station, false); }; });
  };

  const closeSession = async () => {
    sessionEpoch++;if (!sessionId || !sessionStationId) return;
    const id = sessionId;const stationId=sessionStationId;
    sessionId = null;sessionStationId=null;
    const listenSeconds = Math.max(0, Math.floor((Date.now() - sessionStartedAt) / 1000));
    try { await action('end_session', { station_id: stationId, session_id: id, anonymous_id: anonymousId, listen_seconds: listenSeconds }); } catch {}
  };

  const startSession = async () => {
    if (!active || sessionId || sessionStarting || !isCurrent() || audio.paused) return;
    const stationId=String(active.id);const revision=sessionEpoch;sessionStarting=true;
    try{const result=await action('start_session',{station_id:stationId,anonymous_id:anonymousId,device_info:{language:navigator.language,platform:navigator.platform}});const id=result.session_id??null;if(!id)return;if(!isCurrent()||revision!==sessionEpoch||String(active?.id)!==stationId||audio.paused){await action('end_session',{station_id:stationId,session_id:id,anonymous_id:anonymousId,listen_seconds:0}).catch(()=>undefined);return;}sessionId=id;sessionStationId=stationId;sessionStartedAt=Date.now();}finally{sessionStarting=false;if(isCurrent()&&!audio.paused&&!sessionId&&revision!==sessionEpoch)void startSession().catch(()=>undefined);}
  };

  const playActive = async () => {
    if (!isCurrent()) return;
    if (!active || !safeMedia(active.stream_url)) return setMessage('This station has no playable stream source.', true);
    try { await audio.play(); } catch { setMessage('The station signal could not start on this device.', true); }
  };

  const bindActive = () => {
    if (!active || !isCurrent()) return;
    const source = safeMedia(active.stream_url);
    const cover = safeMedia(active.cover_url) || '/images/districts/frequency.webp';
    const liked = Boolean(snapshot.liked);
    const manage=active.is_live!==true&&(active.station_tag==='Recorded show'||active.metadata?.recorded_show===true)?manageReleaseHref(userId,active.user_id,'radio',active.id):undefined;
    hero.innerHTML = `<img src="${esc(cover)}" alt=""><div class="radio-spectrum" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="--bar:${i}"></i>`).join('')}</div><div class="sound-copy"><span>${active.is_live ? '● LIVE NOW' : active.station_tag==='Recorded show' ? 'ON DEMAND' : 'RICH RADIO'} · ${esc(active.station_tag || active.genre || 'GLOBAL')}</span><h2>${esc(active.station_name || 'Rich Radio')}</h2><p>${esc(active.description || (active.station_tag==='Recorded show' ? 'A recorded show you can play anytime.' : 'Streaming the Rich Bizness universe live and worldwide.'))}</p><div class="sound-actions"><button id="radioPlayBtn" class="sound-btn primary" ${source ? '' : 'disabled'}>▶ ${active.is_live?"LISTEN LIVE":"LISTEN"}</button><button id="radioLikeBtn" class="sound-btn">${liked ? '♥ LIKED' : '♡ LIKE'}</button><a class="sound-btn" href="/profile.html?id=${encodeURIComponent(String(active.user_id || ''))}">STATION PROFILE</a><a class="sound-btn" href="/music.html">MUSIC</a><a class="sound-btn" href="/podcast.html">PODCAST</a>${manage?`<a class="sound-btn" data-manage-release href="${esc(manage)}">MANAGE RELEASE</a>`:''}</div></div>`;
    player.hidden = false;
    q<HTMLImageElement>('#radioPlayerCover').src = cover;
    q<HTMLElement>('#radioPlayerTitle').textContent = active.station_name || 'Rich Radio';
    q<HTMLElement>('#radioPlayerMeta').textContent = `${active.is_live ? 'LIVE' : active.station_tag==='Recorded show' ? 'ON DEMAND' : 'RADIO'} · ${active.station_tag || active.genre || 'Rich Bizness'}`;
    if(source){if(audio.getAttribute('src')!==source)audio.src=source;}else if(audio.hasAttribute('src')){audio.pause();audio.removeAttribute('src');audio.load();}
    releaseStats.bind(source&&active.is_live!==true?audio:null,'radio_stations',active.id);
    status.innerHTML = source ? `<strong>${active.is_live ? 'LIVE SIGNAL' : active.station_tag==='Recorded show' ? 'RECORDED SHOW READY' : 'STREAM READY'}</strong><br>${fmt(active.listener_count)} listeners · ${fmt(active.peak_listeners)} peak · ${fmt(active.play_count)} total connects` : 'STREAM URL NOT AVAILABLE';
    q<HTMLButtonElement>('#radioPlayBtn').onclick = () => void playActive();
    q<HTMLButtonElement>('#radioLikeBtn').onclick = async () => { if (!requireUser()) return; try { await action('toggle_like', { station_id: active!.id }); await load(active!.id); } catch (error) { setMessage(error instanceof Error ? error.message : 'Favorite failed.', true); } };
    if (autoplayAfterSelect) { autoplayAfterSelect = false; void playActive(); }
  };

  const subscribeComments = async (stationId: string | null) => {
    const revision=++commentEpoch;const old=commentChannel;commentChannel=null;if(old)await supabase.removeChannel(old);
    if (!stationId || !isCurrent() || revision!==commentEpoch || String(active?.id)!==stationId) return;
    commentChannel = supabase.channel(`radio-comments:${mountEpoch}:${stationId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_comments', filter: `station_id=eq.${stationId}` }, () => scheduleLoad(stationId)).subscribe();
  };

  const selectStation = async (station: Row, shouldPlay = false) => {
    if (!isCurrent()) return;
    const selection=++selectionEpoch;
    if (active && String(active.id) !== String(station.id)) { releaseStats.dispose();audio.pause(); await closeSession(); }
    if(!isCurrent()||selection!==selectionEpoch)return;
    active = station;
    autoplayAfterSelect = shouldPlay;
    const url = new URL(location.href);
    if((url.searchParams.get('id')??url.searchParams.get('station'))!==String(station.id))url.searchParams.delete('rb_from');
    url.searchParams.set('id', String(station.id));
    url.searchParams.delete('station');
    history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    await load(station.id);
    if(!isCurrent()||selection!==selectionEpoch)return;
    await subscribeComments(active?.id ? String(active.id) : null);
  };

  const moveQueue = async (direction: number) => {
    if (!isCurrent() || !stations.length) return;
    const current = activeIndex();
    const next = current < 0 ? 0 : (current + direction + stations.length) % stations.length;
    const station=stations[next];if(station)await selectStation(station, true);
  };

  const load = async (stationId?: string) => {
    if (!isCurrent()) return;
    if (loading && loadSelection===selectionEpoch) { queued = true; return; }
    loadSelection=selectionEpoch;
    loading = true;const selection=selectionEpoch;
    try {
      const params = new URLSearchParams(location.search);
      const requested = stationId || active?.id || params.get('station') || params.get('id');
      const { data, error } = await supabase.rpc('rb_radio_snapshot', { p_station_id: requested || null, p_limit: 100 });
      if (error) throw error;
      if (!isCurrent()||selection!==selectionEpoch) return;
      snapshot = (data ?? {}) as Snapshot;
      stations = snapshot.stations ?? [];
      if(requested && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requested) && !stations.some(row=>String(row.id)===requested)){
        const exact=await supabase.from('radio_stations').select('id,user_id,station_name,station_tag,description,stream_url,cover_url,genre,is_live,listener_count,peak_listeners,play_count')
          .eq('id',requested).eq('is_public',true).maybeSingle();
        if(exact.error)throw exact.error;
        if(!isCurrent()||selection!==selectionEpoch)return;
        if(exact.data&&exact.data.id===requested)stations=[exact.data,...stations];
      }
      active = requested ? stations.find(station=>String(station.id)===String(requested))??null : stations.find(station=>String(station.id)===String(snapshot.active_id))??stations[0]??null;
      renderMetrics(); renderList(); renderComments();
      if (active) bindActive(); else {audio.pause();audio.removeAttribute('src');audio.load();hero.innerHTML = requested ? '<div class="sound-empty">This radio show is unavailable.</div>' : '<div class="sound-empty">The airwaves are quiet. No stations are broadcasting yet. <a class="sound-btn" href="/music.html">Browse music</a></div>'; player.hidden = true; }
    } catch (error) {
      if (!isCurrent()||selection!==selectionEpoch) return;
      if(active&& !audio.paused){setMessage("Station updates paused. Playback continues.",true);return;}
      snapshot = {};
      stations = [];
      active = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      player.hidden = true;
      renderMetrics();
      renderList();
      renderComments();
      hero.innerHTML = '<div class="sound-empty">Radio network is temporarily unavailable.</div>';
      setMessage(error instanceof Error ? error.message : 'Radio network failed to load.', true);
    } finally { if(selection===loadSelection){loading = false; if (queued && isCurrent()) { queued = false; void load(active?.id); }} }
  };

  const scheduleLoad = (stationId?: string) => { if (!isCurrent()) return; window.clearTimeout(refreshTimer); refreshTimer = window.setTimeout(() => { if (isCurrent()&&(!stationId||String(active?.id)===String(stationId))) void load(active?.id); }, 180); };

  commentForm.onsubmit = async (event) => {
    event.preventDefault();
    if (!active || !requireUser() || !isCurrent()) return;
    const value = commentInput.value.trim();
    if (!value) return;
    const button = commentForm.querySelector<HTMLButtonElement>('button')!;
    button.disabled = true;
    try { await action('comment', { station_id: active.id, comment: value }); commentInput.value = ''; await load(active.id); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Comment failed.', true); }
    finally { button.disabled = false; }
  };

  q<HTMLButtonElement>('#radioPrev').onclick = () => void moveQueue(-1);
  q<HTMLButtonElement>('#radioNext').onclick = () => void moveQueue(1);
  q<HTMLButtonElement>('#radioToggle').onclick = () => audio.paused ? void playActive() : audio.pause();
  audio.onerror=()=>{if(isCurrent()&&audio.hasAttribute("src")){void closeSession();setMessage("Signal interrupted. Try another station.",true);}};
  audio.onplaying = () => { if (isCurrent()){q<HTMLButtonElement>('#radioToggle').textContent = 'Ⅱ';void startSession().catch(()=>undefined);} };
  audio.onpause = () => { if (isCurrent()){q<HTMLButtonElement>('#radioToggle').textContent = '▶';void closeSession();} };

  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')scheduleLoad();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  const cleanup = async () => {
    if (destroyed) return;
    destroyed = true;releaseStats.dispose();identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);selectionEpoch++;commentEpoch++;
    window.clearTimeout(refreshTimer); window.clearTimeout(messageTimer);
    audio.pause(); audio.removeAttribute('src'); audio.load();
    await closeSession();
    if (stationChannel) await supabase.removeChannel(stationChannel);
    if (commentChannel) await supabase.removeChannel(commentChannel);
    if (listenerChannel) await supabase.removeChannel(listenerChannel);
    stationChannel = null; commentChannel = null; listenerChannel = null;
    window.removeEventListener('pagehide', onPageExit);
    window.removeEventListener('beforeunload', onPageExit);
    if (host.__rbPageCleanup === cleanup) host.__rbPageCleanup = null;
  };
  const onPageExit = () => { void cleanup(); };
  host.__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', onPageExit, { once: true });
  window.addEventListener('beforeunload', onPageExit, { once: true });

  stationChannel = supabase.channel(`rich-radio-stations:${mountEpoch}`).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_stations' }, () => scheduleLoad()).subscribe();
  listenerChannel = supabase.channel(`rich-radio-listeners:${mountEpoch}:${userId || anonymousId}`).on('postgres_changes', { event: '*', schema: 'public', table: 'radio_sessions', filter: `user_id=eq.${userId}` }, () => scheduleLoad(active?.id)).subscribe();
  await load();const initialStation=active as Row|null;if(isCurrent()&&initialStation)await subscribeComments(String(initialStation.id));
}
