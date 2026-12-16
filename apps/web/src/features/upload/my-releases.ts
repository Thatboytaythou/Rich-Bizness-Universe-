import type { supabase } from '../../core/supabase/client';

type Client = typeof supabase;
type Kind = 'music' | 'podcast' | 'radio' | 'gaming';
const kinds = {
  music: {label: 'Music', icon: '♪', table: 'music_tracks', routes: ['music','music-audio']},
  podcast: {label: 'Podcast', icon: '◌', table: 'podcast_episodes', routes: ['podcast','podcast-audio']},
  radio: {label: 'Recorded radio', icon: '◉', table: 'radio_stations', routes: ['radio-audio']},
  gaming: {label: 'Gameplay clips', icon: '▶', table: 'game_clips', routes: ['game-clips']},
} as const;
const keys = Object.keys(kinds) as Kind[];
const pageSize = 16;
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
type Receipt = { table?: unknown; id?: unknown; status?: unknown };
export function releasePlaybackLink(record?: Receipt) {
  if (record?.status !== 'published' || !uuid(record.id)) return;
  const id = encodeURIComponent(record.id);
  switch (record.table) {
    case 'game_clips': return {href:'/watch.html?lane=gaming&type=game_clip&id='+id,label:'Watch clip'};
    case 'music_tracks': return {href:'/music.html?track='+id,label:'Open track'};
    case 'podcast_episodes': return {href:'/podcast.html?episode='+id,label:'Open episode'};
    case 'radio_stations': return {href:'/radio.html?id='+id,label:'Open radio show'};
  }
}
type Upload = {
  id: string; user_id: string; route_key: string; title: string | null; created_at: string;
  visibility: string | null; published_record: Receipt | null;
};
type Release = { row: Upload; kind: Kind; target?: string | undefined; status: 'published' | 'unavailable' | 'unknown' };

export function mountMyReleases(panel: HTMLElement, client: Client, user: string, current: () => boolean, signal: AbortSignal) {
  const listing = panel.querySelector<HTMLDivElement>('#releaseList')!;
  const notice = panel.querySelector<HTMLParagraphElement>('#releasesStatus')!;
  const filter = panel.querySelector<HTMLSelectElement>('#releaseFilter')!;
  const refresh = panel.querySelector<HTMLButtonElement>('#refreshReleases')!;
  const next = panel.querySelector<HTMLButtonElement>('#releaseNext')!;
  const previous = panel.querySelector<HTMLButtonElement>('#releasePrevious')!;
  const copyBox = panel.querySelector<HTMLDivElement>('#releaseCopyFallback')!;
  const copyInput = panel.querySelector<HTMLInputElement>('#releaseCopyUrl')!;
  const clearCopy = () => { copyBox.hidden = true; copyInput.value = ''; };
  let page = 0, hasMore = false, request: AbortController | undefined;
  const active = () => current() && !signal.aborted && !panel.hidden;
  const abort = () => {request?.abort(); clearCopy(); listing.replaceChildren();};
  signal.addEventListener('abort', abort, {once:true});
  const node = <K extends keyof HTMLElementTagNameMap>(tag: K, value: string, className?: string) => {
    const el = document.createElement(tag);
    el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  function render(releases: Release[]) {
    const fragment = document.createDocumentFragment();
    for (const {row,kind,status,target} of releases) {
      const card = node('article','','release-card');
      card.dataset.releaseState = status;
      const icon = node('span',kinds[kind].icon,'release-icon');
      icon.setAttribute('aria-hidden','true');
      const body = node('div','','release-body');
      const title = row.title?.trim() || 'Untitled release';
      const date = new Date(row.created_at);
      body.append(node('p',kinds[kind].label + (Number.isFinite(date.getTime()) ? ' · '+date.toLocaleDateString() : ''),'release-meta'),
        node('h3',title),node('span',status === 'published' ? 'Published' : status === 'unknown' ? 'Status unavailable' : 'Playback unavailable','release-state'));
      card.append(icon,body);
      if (target) {
        const actions = node('div','','release-actions');
        const play = node('a','▶ Play'); play.href = target; play.setAttribute('aria-label','Play '+title);
        const copy = node('button','Copy link'); copy.type = 'button'; copy.setAttribute('aria-label','Copy link for '+title);
        copy.addEventListener('click',async()=>{
          if (!active() || !card.isConnected) return;
          const url = new URL(target,location.origin).href;
          clearCopy();
          try {
            await navigator.clipboard.writeText(url);
            if (active() && card.isConnected) notice.textContent = 'Link copied for '+title+'.';
          } catch {
            if (!active() || !card.isConnected) return;
            copyBox.hidden = false; copyInput.value = url; copyInput.focus(); copyInput.select();
            notice.textContent = 'Copy the selected playback link below.';
          }
        });
        actions.append(play,copy); card.append(actions);
      }
      fragment.append(card);
    }
    listing.replaceChildren(fragment);
  }

  async function load() {
    if (!active()) return;
    request?.abort();
    const run = new AbortController(); request = run;
    const valid = () => request === run && !run.signal.aborted && active();
    const requestedKind = keys.find(key => key === filter.value);
    const selectedKinds = requestedKind ? [requestedKind] : keys;
    const routes = selectedKinds.flatMap(key => [...kinds[key].routes]);
    clearCopy(); listing.replaceChildren(); notice.textContent = 'Loading your releases…';
    listing.setAttribute('aria-busy','true');
    refresh.disabled = previous.disabled = next.disabled = true;
    hasMore = false;
    try {
      const {data,error} = await client.from('uploads').select('id,user_id,route_key,title,created_at,visibility,published_record')
        .eq('user_id',user).eq('metadata->>publisher','creator-media-v1').in('route_key',routes)
        .order('created_at',{ascending:false}).order('id',{ascending:false})
        .range(page*pageSize,(page+1)*pageSize).abortSignal(run.signal);
      if (!valid()) return;
      if (error || !Array.isArray(data)) throw new Error('Release history unavailable');
      const rows = (data as Upload[]).filter(row => row.user_id === user && uuid(row.id));
      hasMore = data.length > pageSize;
      const releases: Release[] = rows.slice(0,pageSize).flatMap(row => {
        const kind = selectedKinds.find(key => (kinds[key].routes as readonly string[]).includes(row.route_key));
        return kind ? [{row,kind,status:'unavailable'}] : [];
      });
      // Verify the current catalog entry before offering a public link. A receipt
      // is historical: deleting or unpublishing media must not leave a Play action.
      await Promise.all(selectedKinds.map(async kind => {
        const table = kinds[kind].table;
        const eligible = releases.filter(({row,kind:key}) => key === kind && row.visibility === 'public'
          && row.published_record?.table === table && releasePlaybackLink(row.published_record));
        if (!eligible.length) return;
        try {
          let query = client.from(table).select('id,user_id,metadata')
            .eq('user_id',user).in('id',eligible.map(({row})=>row.published_record!.id as string));
          if (kind === 'music' || kind === 'podcast') query = query.eq('visibility','public').eq('is_published',true);
          if (kind === 'radio') query = query.eq('is_public',true).eq('is_live',false).eq('metadata->>recorded_show','true');
          const live = await query.abortSignal(run.signal);
          if (live.error || !Array.isArray(live.data)) throw new Error('Playback status unavailable');
          for (const item of eligible) {
            const match = live.data.find(record => record.id === item.row.published_record?.id && record.user_id === user
              && record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
              && record.metadata.upload_id === item.row.id);
            if (match) { item.status = 'published'; item.target = releasePlaybackLink(item.row.published_record!)?.href; }
          }
        } catch {
          for (const item of eligible) item.status = 'unknown';
        }
      }));
      if (!valid()) return;
      render(releases);
      notice.textContent = releases.length ? (page ? 'Page '+(page+1)+' · Newest first' : 'Newest first') :
        page ? 'No more releases on this page. Go back or refresh.' :
          requestedKind ? 'No '+kinds[requestedKind].label.toLowerCase()+' releases here yet.' : 'No releases yet. Music, podcasts, recorded radio and gameplay clips published through Upload will appear here.';
    } catch {
      if (valid()) notice.textContent = 'Couldn’t load your releases. Try Refresh.';
    } finally {
      if (valid()) {
        listing.setAttribute('aria-busy','false');
        refresh.disabled = false; previous.disabled = page === 0; next.disabled = !hasMore;
      }
    }
  }
  filter.addEventListener('change',()=>{page=0; void load();},{signal});
  refresh.addEventListener('click',()=>{page=0; void load();},{signal});
  previous.addEventListener('click',()=>{if (page>0) {page--; void load();}},{signal});
  next.addEventListener('click',()=>{if (hasMore) {page++; void load();}},{signal});
  panel.querySelector('#releaseCopyClose')!.addEventListener('click',clearCopy,{signal});
  return {open:()=>{page=0;void load();},close:abort};
}
