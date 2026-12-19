import {GAME_BY_SLUG} from '../../../../../packages/config/src/games';
import {manageReleaseHref} from '../../core/media/release-playback';
import {createPlaybackStats} from '../../core/media/playback-stats';
import {mediaUrl as safeUrl, playableItems} from './watch.media';
import {browserSessionId} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/broadcast-cinema-podcast.css';
import './watch.css';
import '../../core/media/edit-post.css';

type Row = Record<string, any>;
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char));
const uuid = (value:unknown): value is string => typeof value==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
// This first-drop clip has no game metadata. Bind the link to its public release ID,
// not its editable title (or to similarly named clips).
const PORTAL_DASH_FIRST_DROP = 'da1e1b57-1fb0-4dbb-8969-48b9062eb702';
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
  let ownedComments = new Set<string>(), ownerEpoch = 0, commentWrite = false;
  let commentRenderKey = '', commentRenderSource = '';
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

  const apply = (data: unknown, refreshOwners = true) => {
    if (!isCurrent()) return;
    const snapshot = (data ?? {}) as Row;
    items = playableItems(snapshot.items);
    progress = new Map(((snapshot.progress ?? []) as Row[]).map((row) => [`${row.source_type}:${row.source_id}`, row]));
    liked = new Set(((snapshot.likes ?? []) as Row[]).map((row) => `${row.source_type}:${row.source_id}`));
    saved = new Set(((snapshot.watchlist ?? []) as Row[]).map((row) => `${row.source_type}:${row.source_id}`));
    comments = Array.isArray(snapshot.comments) ? (snapshot.comments as Row[]).filter(c=>c&&typeof c==='object') : [];
    metrics = snapshot.metrics ?? {};
    if (active && !items.some((item) => itemKey(item) === itemKey(active!))) {
      active = null;
      comments = [];ownedComments.clear();ownerEpoch++;closeCommentEditor();
    }
    if(refreshOwners)void refreshCommentOwnership();
  };

  root.innerHTML = `<main class="media-ultimate watch-universe"><div class="media-ultimate__wrap">
    <header class="media-ultimate__head"><a href="/portal.html" aria-label="Back to Portal">←</a><div><p>RICH BIZNESS CINEMA</p><h1>Watch</h1></div><span class="media-ultimate__status">${user ? '● PERSONALIZED' : 'PUBLIC CINEMA'}</span></header>
    <nav class="watch-command"><a href="/live.html">WE LIT 🔥</a><a href="/feed.html">FEED</a><a href="/gallery.html">GALLERY</a><a href="/sports.html">SPORTS</a><a href="/gaming.html">GAMING</a><a href="/podcast.html">PODCAST</a><a href="/creator.html">CREATOR</a><a href="${user ? '/upload.html?route=feed' : '/tap-in.html?next=%2Fupload.html'}">DROP VIDEO</a></nav>
    <section id="watchHero" class="media-ultimate__hero"><div class="media-ultimate__empty">Loading the cinema network…</div></section>
    <section class="media-ultimate__metrics"><article><small>GLOBAL LIBRARY</small><strong id="watchLibraryCount">0</strong></article><article><small>CONTINUE WATCHING</small><strong id="watchContinueCount">0</strong></article><article><small>MY LIST</small><strong id="watchSavedCount">0</strong></article><article><small>COMPLETED</small><strong id="watchCompletedCount">0</strong></article></section>
    <nav class="media-ultimate__tabs">${[['featured','FEATURED'],['continue','CONTINUE'],['live','LIVE REPLAYS'],['podcast','PODCAST'],['gaming','GAMING'],['sports','SPORTS'],['feed','CREATOR FEED'],['saved','MY LIST']].map(([value,label])=>`<button class="${lane===value?'active':''}" data-lane="${value}">${label}</button>`).join('')}</nav>
    <section class="media-ultimate__section"><header><div><h3 id="watchLaneTitle">WE 🔥 📺</h3><p>Finished video only: live replays, video podcasts, creator films, game clips and sports replays.</p></div></header><div id="watchRail" class="cinema-rail"></div></section>
    <section class="media-ultimate__split"><article class="media-ultimate__panel"><header><h4>NOW WATCHING INTELLIGENCE</h4></header><div id="watchDetail" class="media-ultimate__list"></div></article><article class="media-ultimate__panel"><header><h4>RICH REACTIONS</h4></header><div id="watchComments" class="media-ultimate__chat"><div class="media-ultimate__empty">Choose a video.</div></div><p id="watchCommentStatus" class="watch-comment-status" role="status"></p><form id="watchCommentForm" class="media-ultimate__form"><input id="watchCommentInput" maxlength="2000" placeholder="React to this drop..." ${user?'':'disabled'}><button class="media-ultimate__btn primary">${user?'POST':'TAP IN'}</button></form></article></section>
    <section class="media-ultimate__section"><header><div><h3>Because You Watch</h3><p>More finished video from the sections and creators already in your history.</p></div></header><div id="recommendGrid" class="media-ultimate__grid"></div></section>
  </div></main><dialog id="watchCommentEditor" class="rb-post-editor" aria-label="Edit comment"><form>
    <h2>Edit comment</h2><label>Comment text<textarea maxlength="2000" rows="4"></textarea></label>
    <p role="status"></p><div><button type="button">Cancel</button><button type="submit">Save comment</button></div>
  </form></dialog>`;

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

  const commentStatus = q<HTMLElement>('#watchCommentStatus');
  const commentDialog = q<HTMLDialogElement>('#watchCommentEditor');
  const editForm = commentDialog.querySelector('form')!;
  const editField = editForm.querySelector('textarea')!;
  const editStatus = editForm.querySelector<HTMLElement>('[role=status]')!;
  const editCancel = editForm.querySelector<HTMLButtonElement>('[type=button]')!;
  const editSave = editForm.querySelector<HTMLButtonElement>('[type=submit]')!;
  let editContext: {item:Row; comment:Row; trigger:HTMLButtonElement} | undefined;
  const closeCommentEditor = () => { if (!commentWrite && commentDialog.open) commentDialog.close(); };
  editCancel.onclick = closeCommentEditor;
  commentDialog.addEventListener('cancel',event=>{event.preventDefault();closeCommentEditor();});
  commentDialog.addEventListener('close',()=>{
    if(commentDialog.open)return;
    const old=editContext;editContext=undefined;
    if(old&&isCurrent()&&old.trigger.isConnected)old.trigger.focus({preventScroll:true});
  });

  async function refreshCommentOwnership(){
    const epoch=++ownerEpoch, source=active;
    if(!userId||!source||!uuid(source.source_id))return;
    const ids=[...new Set(comments.map(c=>c.id).filter(uuid))];
    const chunks=Array.from({length:Math.ceil(ids.length/200)},(_,index)=>ids.slice(index*200,index*200+200));
    try {
      const result=await Promise.all(chunks.map(ids=>supabase.rpc('rb_watch_owned_comment_ids_v1',{
        p_source_type:String(source.source_type),p_source_id:String(source.source_id),p_ids:ids
      })));
      if(!isCurrent()||epoch!==ownerEpoch||active!==source)return;
      const allowed=new Set(ids);
      ownedComments=new Set(result.flatMap(r=>!r.error&&Array.isArray(r.data)?r.data.filter(id=>allowed.has(id)):[]));
      renderComments();
    }catch{
      if(isCurrent()&&epoch===ownerEpoch&&active===source){ownedComments.clear();renderComments();}
    }
  }

  async function mutateComment(mode:'edit'|'delete',source:Row,comment:Row,body:string|null){
    if(!isCurrent()||switching||commentWrite||!userId||active!==source||!uuid(comment.id)||!ownedComments.has(comment.id)||!uuid(source.source_id)||typeof comment.body!=='string')return;
    const id=comment.id, feedback=mode==='edit'?editStatus:commentStatus;
    commentWrite=true;editCancel.disabled=editSave.disabled=editField.disabled=true;
    feedback.textContent=mode==='edit'?'Saving…':'Deleting…';
    renderComments();
    let confirmed=false;
    try{
      const {data,error}=await supabase.rpc('rb_watch_manage_comment_v1',{
        p_action:mode,p_source_type:String(source.source_type),p_source_id:source.source_id,
        p_comment_id:id,p_expected_body:comment.body,p_body:body
      });
      if(!isCurrent()||active!==source)return;
      if(error?.code==='40001'){
        feedback.textContent=mode==='edit'?'This comment changed or is unavailable. Copy your draft before closing.':'Comment changed or is unavailable. Refresh before trying again.';
        return;
      }
      const result=data as {id?:unknown;action?:unknown;body?:unknown}|null;
      if(error||result?.id!==id||result.action!==mode||result.body!==body)throw Error('Unconfirmed comment change');
      requestEpoch++;ownerEpoch++;
      comments=mode==='edit'?comments.map(c=>c.id===id?{...c,body}:c):comments.filter(c=>c.id!==id);
      if(mode==='delete')ownedComments.delete(id);
      confirmed=true;
    }catch{
      if(isCurrent()&&active===source)feedback.textContent=mode==='edit'?'Save not confirmed. Your draft is still here.':'Delete not confirmed. Refresh before trying again.';
    }finally{
      commentWrite=false;editCancel.disabled=editSave.disabled=editField.disabled=false;
      if(isCurrent())renderComments();
    }
    if(confirmed&&isCurrent()&&active===source){
      if(mode==='edit')closeCommentEditor();
      commentStatus.textContent=mode==='edit'?'Comment updated.':'Comment deleted.';
      (commentsEl.querySelector<HTMLButtonElement>('[data-comment-id="'+id+'"] [data-edit-comment]')??q<HTMLInputElement>('#watchCommentInput')).focus({preventScroll:true});
      void load(source);
    }
  }

  editForm.onsubmit=event=>{
    event.preventDefault();
    const context=editContext,body=editField.value.trim();
    if(!context||!commentDialog.open)return;
    if(!body||body.length>2000){editStatus.textContent='Enter a comment between 1 and 2,000 characters.';return;}
    if(body===context.comment.body){closeCommentEditor();return;}
    void mutateComment('edit',context.item,context.comment,body);
  };

  const renderComments = () => {
    if (!isCurrent()) return;
    const source=active?itemKey(active):'';
    const visibleComments=active?comments:[];
    const key=JSON.stringify([source,commentWrite,visibleComments.map(c=>[c.id,c.body,c.display_name,c.username,c.created_at,ownedComments.has(c.id)])]);
    if(key===commentRenderKey)return;
    const follow=commentRenderSource!==source||commentsEl.scrollHeight-commentsEl.clientHeight-commentsEl.scrollTop<24;
    commentRenderSource=source;commentRenderKey=key;
    const top=commentsEl.scrollTop;
    if (!userId) {
      commentsEl.innerHTML = '<div class="media-ultimate__empty">Tap In to read and post comments.</div>';
      return;
    }
    commentsEl.innerHTML = visibleComments.length
      ? visibleComments.map(c=>{
          const own=uuid(c.id)&&ownedComments.has(c.id)&&typeof c.body==='string';
          return `<article data-comment-id="${esc(c.id)}"><p>${esc(c.body)}</p><small>${esc(c.display_name||c.username||'Rich Viewer')} · ${new Date(c.created_at).toLocaleString()}</small>${own?`<div class="watch-comment-actions"><button type="button" data-edit-comment ${commentWrite?'disabled':''}>Edit comment</button><button type="button" data-delete-comment ${commentWrite?'disabled':''}>Delete comment</button></div>`:''}</article>`;
        }).join('')
      : `<div class="media-ultimate__empty">${active?'Start the conversation.':'Choose a video.'}</div>`;
    commentsEl.scrollTop=follow?commentsEl.scrollHeight:top;
  };
  commentsEl.addEventListener('click',event=>{
    const button=(event.target as Element|null)?.closest<HTMLButtonElement>('button[data-edit-comment],button[data-delete-comment]');
    const id=button?.closest<HTMLElement>('[data-comment-id]')?.dataset.commentId;
    const comment=comments.find(c=>c.id===id),source=active;
    if(!isCurrent()||switching||!button||!source||!comment||!id||!ownedComments.has(id)||commentWrite)return;
    if(button.hasAttribute('data-edit-comment')){
      if(commentDialog.open)return;
      editContext={item:source,comment,trigger:button};
      editField.value=String(comment.body);editStatus.textContent='';
      commentDialog.showModal();editField.focus();
    }else if(window.confirm('Delete your comment? This can’t be undone.')){
      void mutateComment('delete',source,comment,null);
    }
  });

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
      if(active!==item){
        ownerEpoch++;ownedComments.clear();comments=[];commentStatus.textContent='';
        closeCommentEditor();
      }
      active = item;
      setWatchUrl(item);
      if (userId && refreshComments) {
        const epoch = ++requestEpoch;
        const { data, error } = await readCatalog(item);
        if(!isCurrent()||epoch!==requestEpoch)return;if(error){active=null;heroEl.innerHTML='<div class="media-ultimate__empty">Video connection unavailable. Select a video to retry.</div>';return;}
        apply(data,false);
        const updated = items.find(candidate => itemKey(candidate) === itemKey(item));
        if (!active || !updated) {heroEl.innerHTML=unavailable(item.source_type === 'live_recording');detail.replaceChildren();render();return;}
        active = item = updated;
        void refreshCommentOwnership();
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
        comments = [];ownedComments.clear();ownerEpoch++;commentStatus.textContent='';closeCommentEditor();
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
    try { const { error } = await action('comment', selected, { body }); if (error) throw error; if(isCurrent()&&active===selected){input.value = ''; await load(selected);} }catch{if(isCurrent()&&active===selected)commentStatus.textContent='Comment delivery not confirmed. Please check before retrying.';}
    finally {commentBusy=false; if (submit) submit.disabled = false; }
  };

  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')void load(active);};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
  const cleanup = async () => {
    if (disposed) return;
    disposed = true;ownerEpoch++;if(commentDialog.open)commentDialog.close();identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);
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
  const clipGame = item.source_type === 'game_clip' && item.source_id === PORTAL_DASH_FIRST_DROP
    ? GAME_BY_SLUG['portal-dash'] : null;
  const playGame = clipGame
    ? `<a class="media-ultimate__btn" href="${esc(clipGame.route)}">Play ${esc(clipGame.title)}</a>`
    : '';
  return `<video id="watchPlayer" class="media-ultimate__hero-media" controls playsinline webkit-playsinline disablePictureInPicture disableRemotePlayback preload="metadata" poster="${esc(poster)}" src="${esc(media)}"></video><div class="media-ultimate__hero-copy"><span class="media-ultimate__eyebrow">WE 🔥 📺 · ${esc((item.section || 'WATCH').toUpperCase())}</span><h2>${esc(item.title || 'Rich Cinema')}</h2><p>${esc(item.description || 'Premium finished video from across the Rich Bizness universe.')}</p><p id="watchPlaybackStatus" class="watch-playback-status" role="status"></p><div class="media-ultimate__actions"><button id="watchPlayBtn" class="media-ultimate__btn primary" type="button">▶ WATCH NOW</button>${playGame}<button id="watchLikeBtn" class="media-ultimate__btn" type="button">${isLiked ? '♥ LIKED' : '♡ LIKE'}</button><button id="watchSaveBtn" class="media-ultimate__btn" type="button">${isSaved ? '✓ MY LIST' : '+ MY LIST'}</button><a class="media-ultimate__btn" href="${signedIn ? '/messages.html' : '/tap-in.html?next=%2Fmessages.html'}">SHARE IN RICH-DM’S</a>${manage?`<a class="media-ultimate__btn" data-manage-release href="${esc(manage)}">MANAGE RELEASE</a>`:''}</div></div>`;
}
