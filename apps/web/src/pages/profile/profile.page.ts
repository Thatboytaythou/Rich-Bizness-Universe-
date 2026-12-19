import {shareProfileLink} from './profile-share';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import './profile-universe.css';
import { releasePlaybackLink, type Receipt } from '../../core/media/release-playback';

type JsonRow = Record<string, any>;
type Snapshot = {
  restricted?: boolean;
  viewer?: JsonRow;
  profile?: JsonRow;
  theme?: JsonRow;
  settings?: JsonRow;
  level?: JsonRow;
  avatar?: JsonRow;
  loadout?: JsonRow;
  creator?: JsonRow;
  seller?: JsonRow;
  gamer?: JsonRow;
  sports?: JsonRow;
  counts?: JsonRow;
  badges?: JsonRow[];
  feed?: JsonRow[];
  music?: JsonRow[];
  products?: JsonRow[];
  gaming?: JsonRow[];
  sports_content?: JsonRow[];
  worlds?: JsonRow[];
  activity?: JsonRow[];
};

const esc = (value: any) => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character] ?? character));
const money = (cents: any) => cents==null||!Number.isSafeInteger(Number(cents))?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(cents)/100);
const compact = (value: any) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value ?? 0));
const safeMedia=(value:unknown)=>{if(typeof value!=='string'||!value.trim())return '';try{const url=new URL(value,location.origin);if(url.username||url.password||!(url.protocol==='https:'||url.origin===location.origin))return '';return url.href;}catch{return '';}};
const media=(item:JsonRow)=>[item.thumbnail_url,item.cover_url,item.image_url,item.background_url,(!/video|audio/i.test(String(item.media_type??''))?item.media_url:undefined)].map(safeMedia).find(Boolean)??'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const relative = (value: any) => {
  if (!value) return '';
  const seconds = (Date.now() - new Date(value).getTime()) / 1000;
  if(!Number.isFinite(seconds))return '';
  if (seconds < 60) return 'NOW';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}M`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}H`;
  return `${Math.floor(seconds / 86400)}D`;
};
const safeExternal = (value: any) => {
  try {
    const url = new URL(String(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
};

function socialLinks(profile: JsonRow): string {
  const links = [
    ['WEB', profile.website_url],
    ['IG', profile.instagram_url],
    ['YT', profile.youtube_url],
    ['TT', profile.tiktok_url],
    ['FB', profile.facebook_url],
    ['SC', profile.snapchat_url],
  ].map(([label, url]) => [label, safeExternal(url)]).filter(([, url]) => url);

  return links.length
    ? `<div class="profile-socials">${links.map(([label, url]) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(label)} profile">${esc(label)}</a>`).join('')}</div>`
    : '';
}

function contentCard(item: JsonRow, type: string): string {
  const image = media(item);
  const title = item.title ?? item.body ?? item.caption ?? item.description ?? item.world_type ?? type;
  const meta = [item.genre, item.sport, item.team_name, item.product_type, item.world_type].filter(Boolean).join(' · ');
  const id=encodeURIComponent(String(item.id??''));
  const href = type === 'MUSIC'
    ? `/music.html?track=${id}`
    : type === 'STORE'
      ? `/store.html?product=${id}`
      : type === 'GAMING'
        ? `/gaming.html?game=${encodeURIComponent(item.slug ?? item.game_slug ?? item.id)}`
        : type === 'SPORTS'
          ? `/sports.html?post=${id}`
          : type === 'META'
            ? `/meta.html?world=${encodeURIComponent(item.slug ?? item.world_slug ?? item.id)}`
            : `/feed.html?post=${id}`;

  return `<a class="pu-card" href="${esc(href)}">
    ${image ? `<img src="${esc(image)}" alt="${esc(title)}" loading="lazy" decoding="async">` : '<div class="pu-card__empty" aria-hidden="true">RB</div>'}
    <div class="pu-card__shade"></div>
    <div class="pu-card__copy">
      <small>${type}${item.created_at ? ` · ${relative(item.created_at)}` : ''}</small>
      <strong>${esc(title)}</strong>
      ${meta ? `<span>${esc(meta)}</span>` : ''}
      <em>${compact(item.view_count ?? item.views ?? item.play_count ?? item.visit_count ?? 0)} views · ${compact(item.like_count ?? item.likes ?? 0)} likes</em>
    </div>
  </a>`;
}

function stat(label: string, value: any, sub = ''): string {
  return `<article><small>${label}</small><strong>${esc(value)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}</article>`;
}

function ownerControl(href: string, icon: string, label: string, detail: string, className = ''): string {
  return `<a class="pu-owner-control ${className}" href="${href}"><i aria-hidden="true">${icon}</i><span><strong>${label}</strong><small>${detail}</small></span><b aria-hidden="true">→</b></a>`;
}

function getViewSessionId(profileId: string): string {
  const key = `rb:profile-view:${profileId}`;
  try{const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  sessionStorage.setItem(key, created);
  return created;}catch{return crypto.randomUUID();}
}

const followAnchor = '#follow-creator';

function renderSharedProfile(root: HTMLElement, profileId: string, card: unknown, failed: boolean): void {
  const row = card && typeof card === 'object' && !Array.isArray(card) ? card as Record<string, unknown> : null;
  const handle = typeof row?.username === 'string' ? row.username.trim() : '';
  const name = typeof row?.display_name === 'string' ? row.display_name.trim() : '';
  const avatar = safeMedia(row?.avatar_url);
  const heading = handle ? name || handle : 'Open shared profile';
  const signIn = '/tap-in.html?next=' + encodeURIComponent('/profile.html?id=' + profileId + (new URLSearchParams(location.search).get('via')==='share'?'&via=share':'') + (handle ? followAnchor : ''));
  root.innerHTML = `<main class="pu-fail pu-shared"><a href="/">← Rich Bizness</a>
    ${handle && avatar ? `<img src="${esc(avatar)}" alt="" referrerpolicy="no-referrer">` : '<span class="pu-loading-mark" aria-hidden="true">RB</span>'}
    <small>${handle ? 'PUBLIC RICH ID' : 'SHARED RICH ID'}</small><h1>${esc(heading)}</h1>
    ${handle ? `<p>@${esc(handle)}</p>` : ''}
    <p>${handle ? 'Sign in, then choose whether to follow this creator.' : failed ? 'Could not load the public preview. You can retry or sign in to open this profile.' : 'There’s no public preview for this link. Sign in to open it if you have access.'}</p>
    ${handle ? profileReleaseSlots : ''}
    <a class="pu-shared-signin" href="${esc(signIn)}">${handle ? 'Sign in to follow' : 'Sign in to view profile'}</a>
    ${failed ? '<button id="puRetry" type="button">Retry preview</button>' : ''}
  </main>`;
  root.querySelector('#puRetry')?.addEventListener('click',()=>location.reload(),{once:true});
}

type ShelfRelease = Receipt & { title?: unknown };
const releaseLabels: Record<string,string> = {
  music_tracks: 'Music', podcast_episodes: 'Podcast', radio_stations: 'Recorded radio', game_clips: 'Gameplay',
};
function parseShelfRelease(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const release = value as ShelfRelease;
  const play = releasePlaybackLink(release,new URLSearchParams(location.search).get('via')==='share'?'share':'profile');
  if (!play || typeof release.title !== 'string' || !release.title.trim()) return;
  return { play, title: release.title.trim().slice(0,120), category: releaseLabels[String(release.table)], table: String(release.table), id: String(release.id) };
}

type PlayableShelfRelease = NonNullable<ReturnType<typeof parseShelfRelease>>;

function savedReleaseButton(row: PlayableShelfRelease, creatorId: string, saved: boolean, current: () => boolean, signal: AbortSignal, status: HTMLElement, remove?: () => void) {
  const button = document.createElement('button');
  button.className = 'pu-bookmark';
  button.type = 'button';
  const update = () => {
    button.textContent = remove ? 'Remove' : saved ? '✓ Saved' : 'Save';
    button.setAttribute('aria-label', (remove ? 'Remove ' : 'Save ') + row.title);
    if (!remove) button.setAttribute('aria-pressed', String(saved));
  };
  update();
  button.addEventListener('click', async () => {
    if (button.disabled || !current() || signal.aborted) return;
    const target = !saved;
    button.disabled = true;
    status.textContent = '';
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer = window.setTimeout(abort,5000);
    try {
      const {data,error} = await supabase.rpc('rb_set_saved_release',{
        p_creator_id:creatorId,p_catalog:row.table,p_release_id:row.id,p_saved:target,
      }).abortSignal(request.signal);
      if (!current() || !button.isConnected || signal.aborted) return;
      if (error || data !== target) throw new Error('Save not confirmed');
      saved = target;
      status.textContent = target ? 'Saved to your profile.' : 'Removed from Saved Releases.';
      if (remove) remove(); else update();
    } catch {
      if (current() && !signal.aborted && button.isConnected) status.textContent = 'Couldn’t confirm the change. Try again or reopen Saved Releases.';
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      if (current() && button.isConnected) button.disabled = false;
    }
  },{signal});
  return button;
}

function setupSavedReleases(root: HTMLElement, current: () => boolean, signal: AbortSignal) {
  const section = root.querySelector<HTMLDetailsElement>('#saved-releases');
  const status = section?.querySelector<HTMLElement>('[data-bookmark-status]');
  const list = section?.querySelector<HTMLUListElement>('ul');
  const retry = section?.querySelector<HTMLButtonElement>('[data-saved-retry]');
  if (!section || !status || !list || !retry) return;
  let loading = false;
  const refresh = async () => {
    if (!section.open || loading || !current() || signal.aborted) return;
    loading = true;
    retry.hidden = true;
    list.replaceChildren();
    status.textContent = 'Loading your saves…';
    const request = new AbortController();
    const abort = () => request.abort();
    signal.addEventListener('abort',abort,{once:true});
    const timer = window.setTimeout(abort,5000);
    try {
      const {data,error} = await supabase.rpc('rb_saved_releases',{}).abortSignal(request.signal);
      if (!current() || !section.open || signal.aborted) return;
      if (error || !Array.isArray(data)) throw new Error('Saves unavailable');
      const seen = new Set<string>();
      for (const value of data.slice(0,100)) {
        const row = parseShelfRelease(value);
        const creatorId = value && typeof value === 'object' && !Array.isArray(value) ? value.creator_id : null;
        if (!row || typeof creatorId !== 'string' || !uuid.test(creatorId) || seen.has(row.play.href)) continue;
        seen.add(row.play.href);
        const li = document.createElement('li');
        li.innerHTML = profileReleaseLink(row);
        li.append(savedReleaseButton(row,creatorId,true,current,signal,status,() => {
          const next = li.nextElementSibling ?? li.previousElementSibling;
          li.remove();
          if (!list.childElementCount) status.textContent = 'No saved releases yet. Save one from a public creator profile.';
          (next?.querySelector<HTMLAnchorElement>('a') ?? section.querySelector('summary'))?.focus();
        }));
        list.append(li);
      }
      status.textContent = list.childElementCount ? '' : 'No saved releases yet. Save one from a public creator profile.';
    } catch {
      if (current() && section.open && !signal.aborted) {
        status.textContent = 'Couldn’t load your saved releases.';
        retry.hidden = false;
      }
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      loading = false;
    }
  };
  retry.addEventListener('click',()=>void refresh(),{signal});
  section.addEventListener('toggle',()=>void refresh(),{signal});
  const openLinkedSection = () => {
    if (location.hash === '#saved-releases' && !section.open) section.open = true;
  };
  window.addEventListener('hashchange',openLinkedSection,{signal});
  openLinkedSection();
}

const profileReleaseLink = ({play,title,category}: PlayableShelfRelease) =>
  `<a data-audience-play href="${esc(play.href)}" aria-label="${esc(play.label+' '+title)}"><span class="pu-latest-play" aria-hidden="true">▶</span><span><small>${esc(category)}</small><strong>${esc(title)}</strong></span></a>`;

const profileReleaseSlots = '<section class="pu-feature" data-profile-feature hidden></section><section class="pu-latest" data-profile-latest aria-labelledby="puLatestTitle" hidden></section>';

async function loadProfileReleases(root: HTMLElement, profileId: string, current: () => boolean, signal: AbortSignal, canSave = false): Promise<void> {
  const slot = root.querySelector<HTMLElement>('[data-profile-feature]');
  const latest = root.querySelector<HTMLElement>('[data-profile-latest]');
  if (!slot || !latest || signal.aborted) return;
  const request = new AbortController();
  const abort = () => request.abort();
  signal.addEventListener('abort',abort,{once:true});
  const timer = window.setTimeout(abort,5000);
  const canRender = () => current() && !request.signal.aborted && slot.isConnected && latest.isConnected;
  const renderFeatured = (value: unknown) => {
    const release = parseShelfRelease(value);
    if (release) {
      const {play,title} = release;
      slot.innerHTML = `<small>FEATURED RELEASE</small><h2>${esc(title)}</h2><a data-audience-play href="${esc(play.href)}" aria-label="${esc(play.label+' '+title)}">▶ ${esc(play.label)}</a>`;
      slot.hidden = false;
    }
    return release;
  };
  const oldFeature = async () => {
    if (!canRender()) return;
    const {data,error} = await supabase.rpc('rb_profile_featured_release',{p_profile_id:profileId}).abortSignal(request.signal);
    if (canRender() && !error) renderFeatured(data);
  };
  try {
    let result;
    try {
      result = await supabase.rpc('rb_profile_release_shelf',{p_profile_id:profileId}).abortSignal(request.signal);
    } catch {
      await oldFeature();
      return;
    }
    if (!canRender()) return;
    if (result.error) {
      await oldFeature();
      return;
    }
    const shelf = result.data;
    if (!shelf || typeof shelf !== 'object' || Array.isArray(shelf)) return;
    if (getAuthSnapshot().session?.user.id && uuid.test(profileId) && getAuthSnapshot().session?.user.id!==profileId) {
      let source='direct';
      if(new URLSearchParams(location.search).get('via')==='share')source='share';
      else if(document.referrer){
        try{
          const ref=new URL(document.referrer);
          if(ref.origin===location.origin){
            if(ref.pathname==='/feed.html'||ref.pathname==='/feed'){
              const lane=ref.searchParams.get('section');source=lane==='discover'?'discover':lane==='following'?'following':'feed';
            }else if(ref.pathname==='/profile.html'||ref.pathname==='/profile')source='profile';
          }
        }catch{/* Unknown source is measured separately. */}
      }
      const record=(kind:string)=>void Promise.resolve(supabase.rpc('rb_record_audience_touch',{
        p_creator_id:profileId,p_kind:kind,p_source:source,
      })).catch(()=>{});
      record('profile');
      for(const el of [slot,latest])el.addEventListener('click',event=>{
        if(current()&&event.target instanceof Element&&event.target.closest('[data-audience-play]'))record('play-link');
      },{signal});
    }
    const featured = renderFeatured(shelf.featured);
    const seen = new Set<string>(featured ? [featured.play.href] : []);
    const rows = (Array.isArray(shelf.latest) ? shelf.latest : []).slice(0,6).flatMap(value => {
      const row = parseShelfRelease(value);
      if (!row || seen.has(row.play.href)) return [];
      seen.add(row.play.href);
      return [row];
    });
    if (rows.length) {
      latest.innerHTML = `<h2 id="puLatestTitle">Latest Releases</h2><ul>${rows.map(row =>
        `<li>${profileReleaseLink(row)}</li>`).join('')}</ul>`;
      latest.hidden = false;
    }
    if (canSave && (featured || rows.length)) {
      const {data: bookmarks,error} = await supabase.rpc('rb_saved_releases',{p_creator_id:profileId}).abortSignal(request.signal);
      if (!canRender() || error || !Array.isArray(bookmarks)) return;
      const saved = new Set(bookmarks.map(parseShelfRelease).flatMap(row=>row ? [row.play.href] : []));
      const status = document.createElement('p');
      status.setAttribute('role','status');
      status.className = 'pu-bookmark-status';
      (rows.length ? latest : slot).append(status);
      if (featured) slot.querySelector('a')?.after(savedReleaseButton(featured,profileId,saved.has(featured.play.href),current,signal,status));
      latest.querySelectorAll('li').forEach((li,index) => {
        const row = rows[index];
        if (row) li.append(savedReleaseButton(row,profileId,saved.has(row.play.href),current,signal,status));
      });
    }

  } catch {
    // An optional shelf outage must not prevent opening a Profile or following.
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort',abort);
  }
}

export async function mountProfilePage(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const mountEpoch = root.dataset.pageEpoch ?? '';
  let disposed = false;
  const session = getAuthSnapshot().session;
  const isCurrent = () => !disposed && root.dataset.pageEpoch === mountEpoch && root.dataset.pageOwner === 'rich-bizness-profile-v2' && (getAuthSnapshot().session?.user.id??null)===(session?.user.id??null);
  const params = new URLSearchParams(location.search);
  const requested = params.get('id') || params.get('user') || params.get('u');

  if (!session && !requested) {
    location.replace(`/tap-in.html?next=${encodeURIComponent('/profile.html')}`);
    return;
  }

  const profileId = requested || session!.user.id;
  if(!uuid.test(profileId)){root.innerHTML='<main class="pu-fail"><a href="/portal.html">← Portal</a><h1>Profile unavailable</h1><p>This Rich ID link is invalid.</p></main>';return;}
  const life=new AbortController();const cleanup=()=>{disposed=true;life.abort();};
  root.addEventListener('error',event=>{const img=event.target;if(!isCurrent()||!(img instanceof HTMLImageElement)||!img.closest('.pu-card'))return;const fallback=document.createElement('div');fallback.className='pu-card__empty';fallback.textContent='RB';fallback.setAttribute('aria-label','Media unavailable');img.replaceWith(fallback);},{capture:true,signal:life.signal});
  // Recover a failed identity snapshot when connectivity returns; do not replace a healthy editing session.
  window.addEventListener('online',()=>{if(isCurrent()&&root.querySelector('#puRetry'))location.reload();},{signal:life.signal});
  (window as Window & {__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',cleanup,{once:true});
  root.innerHTML='<main class="pu-fail" role="status"><span class="pu-loading-mark">RB</span><h1>Connecting Rich ID</h1><p>Loading your universe…</p></main>';
  const timer=window.setTimeout(()=>life.abort(),12000);
  if (!session) {
    try {
      const { data, error } = await supabase.rpc('rb_shared_profile_card',{p_profile_id:profileId}).abortSignal(life.signal);
      if (isCurrent()) {
        renderSharedProfile(root,profileId,error ? null : data,!!error);
        void loadProfileReleases(root,profileId,isCurrent,life.signal);
      }
    } catch {
      if (isCurrent()) renderSharedProfile(root,profileId,null,true);
    } finally {
      clearTimeout(timer);
    }
    return;
  }
  const [{ data, error }, { data: adminData, error: adminError }] = await Promise.all([
    supabase.rpc('rb_profile_universe_snapshot', { p_profile_id: profileId }).abortSignal(life.signal),
    session?.user.id===profileId ? supabase.rpc('rb_is_admin', { p_min_permission: 0 }).abortSignal(life.signal) : Promise.resolve({ data: false, error: null } as any),
  ]);
  clearTimeout(timer);
  if (!isCurrent()) return;

  if (error) {
    root.innerHTML = `<main class="pu-fail"><a href="/portal.html">← PORTAL</a><h1>Profile unavailable</h1><p>Could not load this Rich ID. Your saved data has not changed.</p><button id="puRetry" type="button">Retry</button></main>`;
    root.querySelector('#puRetry')?.addEventListener('click',()=>location.reload(),{signal:life.signal});return;
  }
  if (adminError) console.warn('Profile admin check failed', adminError.message);

  const snap = (data ?? {}) as unknown as Snapshot;
  const profile = snap.profile ?? {};
  const viewer = snap.viewer ?? {};
  const counts = snap.counts ?? {};
  const level = snap.level ?? {};
  const avatar = snap.avatar ?? {};
  const isOwner = viewer.is_owner===true && session?.user.id===profileId;
  const characterOutfit=snap.loadout?.outfit_config??avatar.metadata?.outfit??{};
  const hasOriginal=isOwner&&snap.loadout?.outfit_config?.rig==='rb-original-human-v1';
  const isAdmin = isOwner&&adminData===true;
  const display = profile.display_name ?? profile.username ?? avatar.display_name ?? 'Rich Member';
  const portrait=safeMedia(profile.avatar_url)||safeMedia(avatar.avatar_url);
  const avatarUrl=portrait||'/brand/icons/profile-placeholder.svg';
  const initials=String(display).trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toUpperCase()||'RB';
  const banner = safeMedia(profile.banner_url);
  const canMessage=!!session&&(isOwner||snap.settings?.dm_privacy==='everyone'||snap.settings?.dm_privacy==='public'||(snap.settings?.dm_privacy==='followers'&&viewer.following===true));

  if (snap.restricted) {
    root.innerHTML = `<main class="pu-restricted"><a href="/portal.html" aria-label="Return to Portal">←</a><img src="${esc(avatarUrl)}" alt="${esc(display)}"><h1>${esc(display)}</h1><p>@${esc(profile.username ?? 'member')}</p><strong>PRIVATE RICH ID</strong><span>This profile is available to approved followers.</span></main>`;
    return;
  }

  if (!isOwner&&session) {
    void supabase.rpc('rb_profile_record_view', {
      p_profile_id: profileId,
      p_session_id: getViewSessionId(profileId),
      p_source: 'profile-page',
    });
  }

  const xpCurrent = Number(level.xp_current ?? avatar.xp ?? 0);
  const xpNext = Math.max(Number(level.xp_next ?? 1000), 1);
  const xpPct = Number.isFinite(xpCurrent/xpNext)?Math.max(0,Math.min(100,Math.round((xpCurrent / xpNext) * 100))):0;
  const tabs = [
    ['feed', 'DROPS', snap.feed ?? []],
    ['music', 'MUSIC', snap.music ?? []],
    ['store', 'STORE', snap.products ?? []],
    ['gaming', 'GAMING', snap.gaming ?? []],
    ['sports', 'SPORTS', snap.sports_content ?? []],
    ['meta', 'META', snap.worlds ?? []],
  ] as const;
  const roles = [
    profile.is_verified && 'VERIFIED',
    profile.is_creator && 'CREATOR',
    profile.is_artist && 'ARTIST',
    profile.is_seller && 'SELLER',
    snap.gamer && 'GAMER',
    snap.sports && 'SPORTS',
    isAdmin && 'ADMIN',
  ].filter(Boolean);

  const ownerActions = [
    ownerControl('/edit-profile.html', '✎', 'EDIT PROFILE', 'Identity, bio, avatar and banner', 'is-primary'),
    ownerControl('/settings.html', '⚙', 'SETTINGS', 'Account, sign out, privacy and appearance'),
    ownerControl('/avatar-characters.html', '◆', 'CHARACTER STUDIO', 'Customize your persistent Rich ID'),
    ownerControl('/avatar.html', '◉', 'STREET DISTRICT', 'Enter the controllable avatar environment'),
    ownerControl('/creator.html', '✦', 'CREATOR', 'Open your creator dimensions'),
    ownerControl('/creator.html?lane=money','◈','CREATOR WALLET','Recorded earnings and receipts'),
    ownerControl('/messages.html','✉','MESSAGES','Your private conversations'),
    ownerControl('/notifications.html','◌','ALERTS','Your universe activity'),
    ownerControl('/upload.html', '↑', 'UPLOAD', 'Publish into the universe'),
    isAdmin ? ownerControl('/admin.html', '⌘', 'ADMIN', 'Platform control', 'is-admin') : '',
  ].filter(Boolean).join('');

  root.innerHTML = `<main class="profile-universe ${isOwner ? 'is-owner' : 'is-public'}" data-motion="${snap.settings?.motion_level==='full'?'full':'reduced'}">
    <div class="pu-atmosphere" aria-hidden="true"><i></i><i></i><i></i></div>
    <header class="pu-top">
      <a href="/portal.html" aria-label="Return to Portal">←</a>
      <div class="profile-brand"><small>RICH BIZNESS</small><strong>${isOwner ? 'MY PROFILE' : 'PROFILE'}</strong></div>
      <button type="button" id="shareButton" aria-label="Share profile" aria-controls="puShareOptions">Share</button>
    </header>
    <div id="puShareOptions" class="pu-share-fallback" hidden>
      <label for="puShareLink">Profile link</label>
      <input id="puShareLink" readonly inputmode="none">
      <button type="button" id="puCloseShare">Done</button>
    </div>
    <p id="puShareStatus" role="status" class="pu-share-status"></p>

    <section class="pu-hero">
      <div class="pu-banner">${banner?`<img src="${esc(banner)}" alt="" decoding="async" fetchpriority="high">`:'<picture><source media="(min-width:1601px)" srcset="/images/brand/rb-skyline-4k.webp"><source media="(min-width:601px)" srcset="/images/brand/rb-skyline-hd.webp"><img src="/images/brand/rb-skyline-mobile.webp" alt="" decoding="async" fetchpriority="high"></picture>'}</div>
      <div class="pu-hero-grid">
        <div class="pu-avatar">${portrait?`<img src="${esc(portrait)}" alt="${esc(display)}">`:`<i aria-hidden="true" class="pu-monogram">${esc(initials)}</i>`}<span class="${profile.online_status === 'online' ? 'online' : ''}"></span><b>${avatar.is_realistic_3d ? '3D' : 'RB'}</b></div>
        <div class="pu-identity">
          <div class="pu-kickers"><span>${profile.is_verified ? '◆ VERIFIED' : 'RICH MEMBER'}</span>${roles.slice(0,3).map(role => `<span>${esc(role)}</span>`).join('')}</div>
          <h1>${esc(display)}</h1><p>@${esc(profile.username ?? 'member')}</p>
          <blockquote id="puBio" class="pu-intro">${esc(profile.bio ?? '')}</blockquote>${String(profile.bio??'').length>130?'<button type="button" id="puReadBio" aria-expanded="false" aria-controls="puBio">Read full bio</button>':''}${socialLinks(profile)}
        </div>
        <aside class="pu-level"><small>RICH LEVEL</small><strong>${esc(level.level ?? profile.rich_level ?? avatar.level ?? 1)}</strong><span>${esc(level.rank_title ?? profile.rank_title ?? avatar.rank ?? 'Rookie Rich')}</span><div><i style="width:${xpPct}%"></i></div><em>${compact(xpCurrent)} / ${compact(xpNext)} XP</em></aside>
      </div>
    </section>

    ${isOwner ? `<section class="pu-owner-deck"><header><small>YOUR RICH ID</small><h2>Your shortcuts</h2><p>Manage your profile, creations and connections.</p></header><div>${ownerActions}</div></section>` : ''}

    ${profileReleaseSlots}
    ${isOwner ? '<details id="saved-releases" class="pu-latest pu-saves"><summary>Saved Releases <small>Only you can see this</small></summary><p role="status" data-bookmark-status></p><ul></ul><button class="pu-bookmark" type="button" data-saved-retry hidden>Retry</button></details>' : ''}
    <section class="pu-metrics"><article><small>FOLLOWERS</small><strong id="puFollowerCount">${esc(compact(counts.followers))}</strong></article>${stat('FOLLOWING', compact(counts.following))}${stat('DROPS', compact(counts.posts))}${stat('VIEWS', compact(counts.views))}</section>

    ${!isOwner ? `<nav class="pu-actions" aria-label="Profile actions">${session.user.id.toLowerCase() !== profileId.toLowerCase() ? `<button type="button" id="followButton" class="primary pu-follow-button" aria-label="Follow creator" aria-pressed="${viewer.following===true}">${viewer.following===true ? '✓ Following' : 'Follow creator'}</button>` : ''}${canMessage?`<a href="/messages.html?to=${profileId}">MESSAGE</a>`:''}<a href="/creator.html?id=${profileId}">CREATOR</a><a href="/store.html?seller=${profileId}">STORE</a><span id="puFollowStatus" role="status"></span><a id="puRefreshFollow" href="#follow-creator" hidden>Refresh follow status</a></nav>` : ''}

    <section class="pu-command">
      <article class="pu-command__avatar"><div><small>CHARACTER</small>${hasOriginal?'<img id="rbOriginalPortrait" hidden alt="Your saved Rich Bizness character" class="pu-original-portrait"><button type="button" id="puLoadPortrait">RENDER SAVED CHARACTER</button>':''}<h2>${esc((characterOutfit.character_type ?? avatar.character_type ?? 'CUSTOM').toUpperCase())}</h2><p>${esc(avatar.aura ?? 'Emerald Gold')} · ${hasOriginal?'Saved textured character':avatar.is_controllable ? 'Realtime controllable' : 'Ready'}${hasOriginal?' · '+esc(characterOutfit.style??'street'):''}</p></div>${isOwner?'<div class="pu-character-links"><a href="/avatar-characters.html">CUSTOMIZE</a><a href="/avatar.html">3D LOBBY</a></div>':''}</article>
      ${isOwner?stat('BALANCE', money(profile.balance_cents)):''}${stat('CREATOR', snap.creator ? 'ACTIVE' : '—')}${stat('GAMER', snap.gamer?.rank_title ?? '—')}
    </section>

    ${(snap.badges ?? []).length ? `<section class="pu-badges"><header><div><small>BADGES</small><h2>ACHIEVEMENTS</h2></div><span>${compact(counts.badges)} UNLOCKED</span></header><div>${(snap.badges ?? []).map(badge => `<article class="${badge.equipped ? 'equipped' : ''}"><i>${esc(badge.icon ?? '◆')}</i><div><strong>${esc(badge.title)}</strong><small>${esc(badge.rarity)}</small></div></article>`).join('')}</div></section>` : ''}

    <section class="pu-library"><header><div><small>CONTENT</small><h2>PROFILE DROPS</h2></div><div class="pu-tabs" role="tablist" aria-label="Content categories">${tabs.map(([key, label, items]) => `<button type="button" role="tab" id="pu-tab-${key}" aria-controls="pu-panel-${key}" data-tab="${key}">${label}<span>${compact(items.length)}</span></button>`).join('')}</div></header><label class="pu-search">Find content in this category<input id="puContentSearch" type="search" placeholder="Search titles, genres and captions"></label><div id="puContentStatus" role="status"></div>${tabs.map(([key]) => `<div class="pu-panel" id="pu-panel-${key}" data-panel="${key}" role="tabpanel" aria-labelledby="pu-tab-${key}" hidden></div>`).join('')}</section>
    ${isOwner&&(snap.activity??[]).length?`<section class="pu-activity"><header><div><small>YOUR PROGRESS</small><h2>Recent activity</h2></div></header><div>${(snap.activity??[]).map(item=>`<article><span>${esc(item.section??'UNIVERSE')}</span><div><strong>${esc(String(item.event_key??'Activity').replaceAll('_',' '))}</strong><small>${esc(relative(item.created_at))}</small></div><em>${esc(compact(item.xp_amount))} XP</em></article>`).join('')}</div></section>`:''}
  </main>`;

  // Render one still from the same saved runtime; no continuous WebGL context on Profile.
  const main=root.querySelector<HTMLElement>('.profile-universe');const theme=safeMedia(snap.theme?.background_url);if(main&&theme)main.style.setProperty('--profile-bg','url('+JSON.stringify(theme)+')');
  const bioButton=root.querySelector<HTMLButtonElement>('#puReadBio');
  if(bioButton)bioButton.onclick=()=>{const expand=bioButton.getAttribute('aria-expanded')!=='true';bioButton.setAttribute('aria-expanded',String(expand));bioButton.textContent=expand?'Show less':'Read full bio';root.querySelector('#puBio')?.classList.toggle('pu-intro',!expand);};
  root.querySelectorAll<HTMLImageElement>('.pu-avatar img,.pu-banner img').forEach(img=>img.addEventListener('error',()=>{if(img.closest('.pu-avatar')){if(!img.src.endsWith('/brand/icons/profile-placeholder.svg'))img.src='/brand/icons/profile-placeholder.svg';}else img.hidden=true;},{signal:life.signal}));
  const portraitButton=root.querySelector<HTMLButtonElement>('#puLoadPortrait');
  portraitButton?.addEventListener('click',()=>{if(!hasOriginal||portraitButton.disabled)return;portraitButton.disabled=true;portraitButton.textContent='RENDERING…';void (async()=>{
    const [{createTexturedAvatar},{disposeSkinnedAvatar,setAvatarMotion},THREE]=await Promise.all([import('../../features/avatar/avatar.textured.runtime'),import('../../features/avatar/avatar.skinned.runtime'),import('three')]);
    if(!isCurrent())return;
    const portrait=root.querySelector<HTMLImageElement>('#rbOriginalPortrait');if(!portrait)return;
    // Reuse the already-rendered still for this mounted identity instead of allocating another GPU context.
    if(portrait.dataset.rbRendered==='true'&&portrait.src.startsWith('data:image/png')){portrait.hidden=false;return;}
    let renderer:InstanceType<typeof THREE.WebGLRenderer>|undefined;
    let runtime:Awaited<ReturnType<typeof createTexturedAvatar>>|undefined;
    try{
      runtime=await createTexturedAvatar((characterOutfit.character_type??avatar.character_type)==='female'?'girl':'boy',characterOutfit.appearance,characterOutfit.build);
      if(!isCurrent())return;
      setAvatarMotion(runtime,'idle',0);
      const scene=new THREE.Scene();scene.background=new THREE.Color(0x10251a);scene.add(runtime.root);
      scene.add(new THREE.HemisphereLight(0xffffff,0x384b3b,2.3));const key=new THREE.DirectionalLight(0xffe4b5,2.6);key.position.set(3,4,5);scene.add(key);
      const camera=new THREE.PerspectiveCamera(32,240/288,.1,15);camera.position.set(0,runtime.height*.75,3.6);camera.lookAt(0,runtime.height*.53,0);
      renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;const rim=new THREE.DirectionalLight(0xe9cb81,1.4);rim.position.set(-2,3,-3);scene.add(rim);const fill=new THREE.DirectionalLight(0xb0ddff,.9);fill.position.set(-3,1.8,3);scene.add(fill);renderer.setPixelRatio(1);renderer.setSize(480,576);renderer.render(scene,camera);
      if(isCurrent()){portrait.src=renderer.domElement.toDataURL('image/png');portrait.dataset.rbRendered='true';portrait.hidden=false;}
    }finally{if(runtime)disposeSkinnedAvatar(runtime);renderer?.dispose();renderer?.forceContextLoss();}
  })().then(()=>{if(isCurrent())portraitButton.textContent='CHARACTER READY';}).catch(()=>{if(isCurrent())portraitButton.textContent='RETRY CHARACTER';}).finally(()=>{if(isCurrent())portraitButton.disabled=false;});},{signal:life.signal});
  const buttons=[...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const search=root.querySelector<HTMLInputElement>('#puContentSearch');
  let activeTab='feed';
  const setTab=(tab:string)=>{
    const selected=tabs.find(t=>t[0]===tab)??tabs[0];activeTab=selected[0];
    buttons.forEach(button=>{const active=button.dataset.tab===activeTab;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});
    const query=search?.value.trim().toLowerCase()??'';
    const items=selected[2].filter(item=>[item.title,item.body,item.caption,item.description,item.genre,item.sport,item.world_type].some(value=>String(value??'').toLowerCase().includes(query))||!query);
    root.querySelectorAll<HTMLElement>('[data-panel]').forEach(panel=>{const active=panel.dataset.panel===activeTab;panel.hidden=!active;panel.classList.toggle('active',active);panel.innerHTML=active?(items.length?items.map(item=>contentCard(item,selected[1])).join(''):'<p class="pu-empty">No matching content</p>'):'';});
    const status=root.querySelector('#puContentStatus');if(status)status.textContent=items.length+' recent items shown';
  };
  buttons.forEach((button,index)=>{button.addEventListener('click',()=>setTab(button.dataset.tab??'feed'),{signal:life.signal});button.addEventListener('keydown',event=>{const n=event.key==='ArrowRight'?(index+1)%buttons.length:event.key==='ArrowLeft'?(index+buttons.length-1)%buttons.length:event.key==='Home'?0:event.key==='End'?buttons.length-1:-1;if(n>=0){event.preventDefault();const target=buttons[n];if(target){setTab(target.dataset.tab??'feed');target.focus();}}},{signal:life.signal});});
  search?.addEventListener('input',()=>setTab(activeTab),{signal:life.signal});setTab(params.get('tab')??'feed');

  const follow = root.querySelector<HTMLButtonElement>('#followButton');
  const followStatus = root.querySelector<HTMLElement>('#puFollowStatus');
  const refreshFollow = root.querySelector<HTMLAnchorElement>('#puRefreshFollow');
  refreshFollow?.addEventListener('click', event => {
    event.preventDefault();
    location.reload();
  }, {signal:life.signal});

  // The return anchor is presentation only. Only a deliberate press writes a follow.
  if (follow && location.hash === followAnchor) {
    requestAnimationFrame(() => {
      if (!isCurrent() || !follow.isConnected) return;
      follow.focus({preventScroll:true});
      follow.scrollIntoView({block:'center',behavior:'instant'});
    });
  }
  follow?.addEventListener('click', async () => {
    if (follow.disabled || !isCurrent()) return;
    follow.disabled = true;
    if (followStatus) followStatus.textContent = 'Updating…';
    const request = new AbortController();
    const abort = () => request.abort();
    life.signal.addEventListener('abort', abort, {once:true});
    const deadline = window.setTimeout(abort, 8000);
    try {
      const {data, error} = await supabase.rpc('rb_profile_follow_action', {p_target_id:profileId}).abortSignal(request.signal);
      if (!isCurrent()) return;
      const result = data as {following?:unknown; followers?:unknown} | null;
      if (error || typeof result?.following !== 'boolean') throw new Error('Follow state unavailable');
      follow.textContent = result.following ? '✓ Following' : 'Follow creator';
      follow.setAttribute('aria-pressed', String(result.following));
      const count = root.querySelector('#puFollowerCount');
      if (count && typeof result.followers === 'number' && Number.isFinite(result.followers)) count.textContent = compact(result.followers);
      if (followStatus) followStatus.textContent = result.following ? 'You’re following this creator.' : 'You unfollowed this creator.';
      if (snap.settings?.profile_visibility === 'followers' || snap.settings?.dm_privacy === 'followers') {
        location.reload();
        return;
      }
      follow.disabled = false;
    } catch {
      if (!isCurrent()) return;
      // A lost response may still mean the toggle committed. Refresh before another write.
      if (followStatus) followStatus.textContent = 'Couldn’t confirm the change. Refresh to check before trying again.';
      if (refreshFollow) refreshFollow.hidden = false;
    } finally {
      clearTimeout(deadline);
      life.signal.removeEventListener('abort', abort);
    }
  }, {signal:life.signal});

  void loadProfileReleases(root,profileId,isCurrent,life.signal,!isOwner);
  if (isOwner) setupSavedReleases(root,isCurrent,life.signal);
  const shareButton=root.querySelector<HTMLButtonElement>('#shareButton')!;
  const shareStatus=root.querySelector<HTMLElement>('#puShareStatus')!;
  const shareOptions=root.querySelector<HTMLElement>('#puShareOptions')!;
  const shareLink=root.querySelector<HTMLInputElement>('#puShareLink')!;
  root.querySelector<HTMLButtonElement>('#puCloseShare')?.addEventListener('click',()=>{
    shareOptions.hidden=true;shareStatus.textContent='';shareButton.focus();
  },{signal:life.signal});
  shareButton.addEventListener('click', async () => {
    if(!isCurrent()||shareButton.disabled)return;
    const url=new URL('/profile.html',location.origin);
    url.searchParams.set('id',profileId);url.searchParams.set('via','share');
    const href=url.href;
    shareStatus.textContent='';
    shareOptions.hidden=true;
    shareButton.disabled=true;
    const result=await shareProfileLink({
      ...(navigator.share?{native:()=>navigator.share({title:display,url:href})}:{}),
      ...(navigator.clipboard?.writeText?{copy:()=>navigator.clipboard.writeText(href)}:{})
    });
    if(!isCurrent())return;
    shareButton.disabled=false;
    if(result==='copied')shareStatus.textContent='Profile link copied.';
    if(result==='manual'){
      shareLink.value=href;shareOptions.hidden=false;
      shareStatus.textContent='Copy this profile link to share it.';
      shareLink.focus();shareLink.select();
    }
  },{signal:life.signal});
}
