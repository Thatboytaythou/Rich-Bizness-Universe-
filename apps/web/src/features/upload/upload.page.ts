import {secureId} from '../../core/lifecycle/browser-capabilities';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import {uploadBucketMode} from '@rb/config/buckets';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import { mountClipEditor, type CaptionDraft, type ClipTimeline } from './clip-editor';
import { draftLimit, openUploadDrafts, packMedia, unpackMedia, type DraftMedia, type SavedUpload } from './upload-drafts';
import { extensionOf, knownFormatNames, knownMediaExtensions, normalizeMediaUpload, publicImageVideo } from './upload-formats';
import { mountMyReleases, releasePlaybackLink as playbackLink } from './my-releases';
import { copyReleaseUrl, openReleaseShare, releaseSharePayload } from './release-share';
import { fingerprintUpload, forgetUploadRecovery, readUploadRecovery, saveUploadRecovery, type UploadRecovery } from './upload-recovery';
import { interpretUploadReceipt, lookupUploadReceipt, type UploadAttempt, type UploadStatus } from './upload-receipt';
import './upload.css';

type Row = Record<string, any>;
type Channel = ReturnType<typeof supabase.channel>;
type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };

const PAGE_OWNER = 'rich-bizness-upload-v3';
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char] ?? char));
const formatSize = (bytes: number) => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const kindFor = (mime: string) => mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : mime.includes('gltf') ? 'model' : 'file';
const creatorRoutes = {
  music: ['music-audio','music_tracks','Music track'],
  'music-audio': ['music-audio','music_tracks','Music audio'],
  podcast: ['podcast-video','podcast_episodes','Video podcast'],
  'podcast-audio': ['podcast-audio','podcast_episodes','Audio podcast'],
  'radio-audio': ['radio-audio','radio_stations','Recorded radio show'],
  'game-clips': ['game-clips','game_clips','Gameplay clip']
} as const;
const creatorRoute = (route: Row) => {
  const name=String(route.route_key);
  const def = Object.hasOwn(creatorRoutes,name) ? creatorRoutes[name as keyof typeof creatorRoutes] : undefined;
  return def && def[0]===route.bucket && route.is_public===true ? def : undefined;
};
const coverNames:Readonly<Record<string,string>>={'music-cover':'Music cover','podcast-cover':'Podcast cover','radio-cover':'Station cover'};
const routeName=(route:Row) => creatorRoute(route)?.[2] ?? coverNames[route.route_key] ?? String(route.route_key).replace(/[-_]/g,' ');
const routeIcon = (section: string) => ({ feed: '◫', gallery: '▣', gaming: '🎮', live: '◉', meta: '◎', music: '♪', podcast: '◌', profile: '◍', radio: '◉', sports: '🏆', store: '◆' } as Record<string, string>)[section] ?? '⬆';

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  if (root.dataset.pageOwner !== PAGE_OWNER) return;
  const epoch = root.dataset.pageEpoch ?? '';
  let disposed = false;
  const user = getAuthSnapshot().user;
  if (!user) { location.replace(`/tap-in.html?next=${encodeURIComponent(location.pathname + location.search)}`); return; }
  const identity=bindSectionIdentity(root);
  const isCurrent=()=>identity.current()&&!disposed&&root.dataset.pageOwner===PAGE_OWNER&&root.dataset.pageEpoch===epoch;

  root.innerHTML = `<main class="upload-shell"><div class="upload-wrap">
    <header class="upload-head"><a href="/portal.html" aria-label="Back to portal">←</a><div class="upload-brand"><p>RICH BIZNESS</p><h1>Upload</h1></div><div id="creatorChip" class="creator-chip"></div><span id="uploadState" class="upload-state">READY</span></header>
    <nav class="upload-modes" aria-label="Upload workspace"><button id="showUpload" type="button" aria-controls="uploadCompose" aria-pressed="true">Create a release</button><button id="showReleases" type="button" aria-controls="myReleases" aria-pressed="false">My Releases</button></nav>
    <section id="myReleases" class="upload-card my-releases" aria-labelledby="releasesTitle" hidden>
      <header class="release-head"><div><small>CREATOR LIBRARY</small><h2 id="releasesTitle" tabindex="-1">My Releases</h2><p>Your tracks, episodes, recorded shows and gameplay clips published through Upload.</p></div><button id="refreshReleases" type="button">Refresh</button></header>
      <label class="release-filter">Show <select id="releaseFilter"><option value="">All releases</option><option value="music">Music</option><option value="podcast">Podcast</option><option value="radio">Recorded radio</option><option value="gaming">Gameplay clips</option></select></label>
      <p id="releaseRecoveryNotice" role="status" hidden></p><p id="releasesStatus" role="status"></p>
      <div id="releaseCopyFallback" class="release-copy" hidden><label>Playback link<input id="releaseCopyUrl" type="url" readonly></label><button id="releaseCopyClose" type="button">Done</button></div>
      <div id="releaseList" class="release-list"></div>
      <nav class="release-pages" aria-label="Release pages"><button id="releasePrevious" type="button" disabled>Previous</button><button id="releaseNext" type="button" disabled>Next</button></nav>
    </section>
    <div id="uploadCompose"><section id="uploadRecovery" class="upload-card upload-recovery" aria-labelledby="uploadRecoveryTitle" hidden>
      <div><h2 id="uploadRecoveryTitle">Recover Upload</h2><p id="uploadRecoveryText"></p></div>
      <div class="clip-actions"><button id="checkSavedUpload" type="button" hidden>Check upload status</button><button id="chooseRecovery" type="button">Choose original file</button><button id="forgetRecovery" type="button">Forget recovery</button></div>
    </section><section class="route-rail"><div class="route-rail-head"><div><small>POST TO</small><h2>Choose a destination</h2></div></div><div id="routeChips" class="route-chips"></div></section>
    <section class="upload-grid"><form id="uploadForm" class="upload-card upload-console"><header class="console-head"><div><small>NEW DROP</small><h2>Create your release</h2></div></header>
      <div class="field-grid"><label><span>DESTINATION</span><select id="routeKey" required></select></label><label><span>VISIBILITY</span><select id="visibility"><option value="public">PUBLIC</option><option value="followers">FOLLOWERS</option><option value="unlisted">UNLISTED</option><option value="private">PRIVATE</option></select></label><label class="wide"><span>TITLE</span><input id="title" maxlength="120" placeholder="Name this drop"></label><label class="wide"><span>DESCRIPTION</span><textarea id="description" maxlength="1000" rows="3" placeholder="Tell people what this is"></textarea></label></div>
      <section id="uploadDraft" class="upload-draft" aria-label="On-device draft" hidden>
        <p id="draftStatus" role="status">Save a draft in this browser. Nothing gets posted.</p>
        <div class="clip-actions"><button id="draftSave" type="button">Save draft</button><button id="draftResume" type="button" hidden>Resume draft</button><button id="draftDelete" type="button" hidden>Discard saved draft</button></div>
      </section>
      <label id="dropZone" class="drop-zone"><input id="fileInput" type="file" hidden><div class="drop-mark"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 17V3M6 9l6-6 6 6M3 15v5h18v-5"/></svg></div><strong>Add media</strong><small id="routeHint">Choose a destination</small><button type="button" id="pickFile">BROWSE DEVICE</button></label>
      <div id="uploadAlternatives" class="clip-actions" aria-label="Compatible upload destinations"></div>
      <div id="preview" class="upload-preview"><div class="preview-empty"><b>RB</b><span>Your preview appears here</span></div></div><section id="clipEditor" class="clip-editor" aria-label="Video editing" hidden></section><div class="meter"><i id="meterBar"></i></div><div class="upload-status-row"><p id="uploadMessage" role="status" class="upload-message">Ready to upload.</p><span id="fileMeta">NO FILE</span></div><div id="uploadReleaseActions" class="upload-release-actions" hidden><a id="uploadPlayback" class="upload-playback" hidden></a><button id="uploadShareRelease" class="upload-playback" type="button">Share link</button></div><div id="uploadShareFallback" class="release-copy" hidden><label>Playback link<input id="uploadShareUrl" type="url" readonly></label><button id="uploadShareClose" class="upload-playback" type="button">Done</button></div><section id="uploadOutcome" class="upload-transfer" aria-label="Interrupted upload" hidden><p id="uploadOutcomeText" role="status"></p><div class="clip-actions"><button id="checkUpload" type="button">Check upload status</button><button id="finishUpload" type="button" hidden>Finish this upload</button></div></section><div id="uploadTransfer" class="upload-transfer" hidden><p id="uploadTransferHelp">Keep this tab open. You can resume here if the connection drops.</p><div class="clip-actions"><button id="uploadResume" type="button" hidden>Resume upload</button><button id="uploadStop" type="button">Stop upload</button></div></div><button id="uploadButton" class="upload-button" type="submit" disabled><span>PUBLISH DROP</span><b>→</b></button>
    </form><aside class="upload-sidebar"><section class="upload-card recent-panel"><div class="panel-title"><div><p>RECENT</p><h2>Your uploads</h2></div><button id="refreshUploads" type="button" aria-label="Refresh uploads">↻</button></div><div id="recentUploads" class="recent-list"></div></section></aside></section>
  </div></div></main>`;

  const form = root.querySelector<HTMLFormElement>('#uploadForm')!;
  const routeKey = root.querySelector<HTMLSelectElement>('#routeKey')!;
  const visibility = root.querySelector<HTMLSelectElement>('#visibility')!;
  const title = root.querySelector<HTMLInputElement>('#title')!;
  const description = root.querySelector<HTMLTextAreaElement>('#description')!;
  const fileInput = root.querySelector<HTMLInputElement>('#fileInput')!;
  const dropZone = root.querySelector<HTMLElement>('#dropZone')!;
  const preview = root.querySelector<HTMLElement>('#preview')!;
  const clipPanel = root.querySelector<HTMLElement>('#clipEditor')!;
  const message = root.querySelector<HTMLElement>('#uploadMessage')!;
  const state = root.querySelector<HTMLElement>('#uploadState')!;
  const bar = root.querySelector<HTMLElement>('#meterBar')!;
  const alternatives = root.querySelector<HTMLElement>('#uploadAlternatives')!;
  const playback = root.querySelector<HTMLAnchorElement>('#uploadPlayback')!;
  const button = root.querySelector<HTMLButtonElement>('#uploadButton')!;
  const fileMeta = root.querySelector<HTMLElement>('#fileMeta')!;
  const controller = new AbortController();
  const { signal } = controller;
  const transferPanel = root.querySelector<HTMLElement>('#uploadTransfer')!;
  const resumeButton = root.querySelector<HTMLButtonElement>('#uploadResume')!;
  const stopButton = root.querySelector<HTMLButtonElement>('#uploadStop')!;
  let runningTransfer: ReturnType<typeof import('./resumable-upload').createResumableTransfer> | undefined;
  resumeButton.addEventListener('click',()=>{
    if (!runningTransfer?.resume()) return;
    resumeButton.hidden=true; state.textContent='UPLOADING'; message.textContent='Resuming upload…';
  },{signal});
  stopButton.addEventListener('click',()=>runningTransfer?.cancel(),{signal});

  const recoveryPanel = root.querySelector<HTMLElement>('#uploadRecovery')!;
  const recoveryText = root.querySelector<HTMLElement>('#uploadRecoveryText')!;
  const chooseRecovery = root.querySelector<HTMLButtonElement>('#chooseRecovery')!;
  const forgetRecovery = root.querySelector<HTMLButtonElement>('#forgetRecovery')!;
  const checkSavedUpload = root.querySelector<HTMLButtonElement>('#checkSavedUpload')!;
  const outcome = root.querySelector<HTMLElement>('#uploadOutcome')!;
  const outcomeText = root.querySelector<HTMLElement>('#uploadOutcomeText')!;
  const checkUpload = root.querySelector<HTMLButtonElement>('#checkUpload')!;
  const finishUpload = root.querySelector<HTMLButtonElement>('#finishUpload')!;
  let armedRecoveryPath: string | undefined;
  const releasePanel = root.querySelector<HTMLElement>('#myReleases')!;
  const compose = root.querySelector<HTMLElement>('#uploadCompose')!;
  const showUpload = root.querySelector<HTMLButtonElement>('#showUpload')!;
  const showReleases = root.querySelector<HTMLButtonElement>('#showReleases')!;
  const releaseActions = root.querySelector<HTMLElement>('#uploadReleaseActions')!;
  const shareRelease = root.querySelector<HTMLButtonElement>('#uploadShareRelease')!;
  const shareFallback = root.querySelector<HTMLElement>('#uploadShareFallback')!;
  const shareUrl = root.querySelector<HTMLInputElement>('#uploadShareUrl')!;
  let shareReceipt: {href:string;title:string} | undefined;
  const closeShareFallback = () => { shareFallback.hidden = true; shareUrl.value = ''; };
  root.querySelector<HTMLButtonElement>('#uploadShareClose')!.addEventListener('click',()=>{
    closeShareFallback(); shareRelease.focus();
  },{signal});
  shareRelease.addEventListener('click',async()=>{
    const receipt = shareReceipt;
    const available = () => isCurrent() && getAuthSnapshot().user?.id === user.id
      && !compose.hidden && !releaseActions.hidden && shareReceipt === receipt;
    if (!receipt || !available() || shareRelease.getAttribute('aria-disabled') === 'true') return;
    closeShareFallback();
    shareRelease.setAttribute('aria-disabled','true');
    const payload = releaseSharePayload(receipt.href,receipt.title);
    try {
      const result = await openReleaseShare(payload);
      if (result !== 'unavailable' || !available()) return;
      const copied = await copyReleaseUrl(payload.url);
      if (!available()) return;
      if (copied) message.textContent = 'Playback link copied.';
      else {
        shareFallback.hidden = false; shareUrl.value = payload.url; shareUrl.focus(); shareUrl.select();
        message.textContent = 'Copy the selected playback link below.';
      }
    } finally {
      shareRelease.removeAttribute('aria-disabled');
    }
  },{signal});
  const library = mountMyReleases(releasePanel, supabase, user.id, () => isCurrent() && getAuthSnapshot().user?.id === user.id, signal);
  const workspace = (releases: boolean, updateUrl = true) => {
    if (!isCurrent()) return;
    releasePanel.hidden = !releases; compose.hidden = releases;
    showReleases.setAttribute('aria-pressed',String(releases)); showUpload.setAttribute('aria-pressed',String(!releases));
    if (updateUrl) {
      const url = new URL(location.href);
      if (releases) url.searchParams.set('view','releases'); else url.searchParams.delete('view');
      history.replaceState({},'',url);
    }
    if (releases) {
      preview.querySelectorAll<HTMLMediaElement>('audio,video').forEach(media=>media.pause());
      library.open();
      if (updateUrl) root.querySelector<HTMLElement>('#releasesTitle')?.focus({preventScroll:true});
    } else library.close();
  };
  showUpload.addEventListener('click',()=>workspace(false),{signal});
  showReleases.addEventListener('click',()=>workspace(true),{signal});
  if (new URLSearchParams(location.search).get('view') === 'releases') workspace(true,false);


  let routes: Row[] = [], recentUploads: Row[] = [], profile: Row = {}, selected: File | null = null, previewUrl = '', uploading = false, refreshTimer = 0;
  let creatorPublication = false, fileSelection = 0, inspecting = false, audioImport: AbortController | undefined;
  let uploadChannel: Channel | null = null, queueChannel: Channel | null = null;
  let loadingSnapshot=false,snapshotQueued=false,uploadUncertain=false;
  let receiptBusy=false, canFinish=false;
  let unresolved: {attempt:UploadAttempt; draft?:Slot|undefined; saved?:boolean} | undefined;
  let trimBlocked = false, disposeClip: (() => void) | null = null;
  let sourceFile: File | null = null, captionState: CaptionDraft | undefined, timeline: ClipTimeline | undefined;
  const draftPanel = root.querySelector<HTMLElement>('#uploadDraft')!;
  const draftStatus = root.querySelector<HTMLElement>('#draftStatus')!;
  const draftSave = root.querySelector<HTMLButtonElement>('#draftSave')!;
  const draftResume = root.querySelector<HTMLButtonElement>('#draftResume')!;
  const draftDelete = root.querySelector<HTMLButtonElement>('#draftDelete')!;
  type Slot = { key: string; known: boolean; active: boolean; busy: boolean; failed: boolean; version?: string | undefined;
    files?: [File, File | null, File | undefined] | undefined; generation: number; serial: number; pending: Promise<void> };
  let slot: Slot | undefined;
  let database: ReturnType<typeof openUploadDrafts> | undefined;
  const localDb = () => database ??= openUploadDrafts();
  const showDraft = (current: Slot, message?: string) => {
    if (!isCurrent() || slot !== current) return;
    if (message) draftStatus.textContent = message;
    draftSave.hidden = !!current.version && !current.active || current.active && !current.failed;
    draftSave.disabled = !current.known || current.busy || uploading || uploadUncertain || !selected;
    draftResume.hidden = !current.version || current.active;
    draftDelete.hidden = !current.version;
    draftResume.disabled = draftDelete.disabled = current.busy || uploading || uploadUncertain;
  };
  const syncDraftSlot = () => {
    const route = activeRoute();
    draftPanel.hidden = !route || !publicPost(route) || !bucketMode(route);
    if (draftPanel.hidden) { slot = undefined; return; }
    const key = user.id + ':' + route!.route_key;
    if (slot?.key === key) { showDraft(slot); return; }
    const current: Slot = { key, known: false, active: false, busy: false, failed: false, generation: 0, serial: 0, pending: Promise.resolve() };
    slot = current;
    showDraft(current, 'Checking for a draft in this browser…');
    void localDb().then(db => db.read(key, false)).then(({ draft }) => {
      current.known = true; current.version = draft?.version;
      showDraft(current, draft ? 'A draft is saved in this browser.' : 'Save a draft in this browser. Nothing gets posted.');
    }).catch(() => showDraft(current, 'Draft storage is unavailable. You can still edit without saving.'));
  };
  const saveDraft = () => {
    const current = slot, file = selected;
    if (!isCurrent() || !current?.active || !current.known || current.busy || !file || uploading || uploadUncertain) return;
    const files: NonNullable<Slot['files']> = [file, sourceFile, captionState?.source];
    const size = [...new Set(files)].reduce((total, part) => total + (part?.size ?? 0), 0);
    if (size > draftLimit) {
      current.failed = true;
      showDraft(current, 'Not saved: drafts can hold up to 100 MB. Any earlier save is still there.');
      return;
    }
    const serial = ++current.serial, generation = current.generation;
    const value: SavedUpload = {
      version: secureId(), title: title.value, description: description.value, timeline,
      captions: captionState && {cues: captionState.cues, baked: captionState.baked, timeline: captionState.timeline},
    };
    showDraft(current, 'Saving on this device…');
    current.pending = current.pending.then(async () => {
      if (generation !== current.generation) return;
      const db = await localDb();
      let media: DraftMedia | undefined;
      if (!current.files || files.some((part, index) => current.files?.[index] !== part)) media = packMedia(files[0], files[1], files[2]);
      const ok = await db.write(current.key, current.version, value, media);
      if (!ok) {
        current.generation++;
        current.active = false;
        current.version = (await db.read(current.key, false)).draft?.version;
        showDraft(current, 'The saved draft changed in another tab. Your current edits are still here.');
        return;
      }
      current.version = value.version; current.files = files; current.failed = false;
      if (serial === current.serial) showDraft(current, 'Draft saved in this browser. Nothing has been posted.');
    }).catch(() => {
      current.failed = true;
      showDraft(current, 'Couldn’t save this change. Free some browser storage and try Save draft again.');
    });
  };
  const deleteDraft = async (current: Slot) => {
    current.busy = true; showDraft(current);
    try {
      await current.pending;
      if (!current.version) return;
      const db = await localDb();
      if (!await db.write(current.key, current.version, null)) {
        current.active = false;
        current.version = (await db.read(current.key, false)).draft?.version;
        showDraft(current, 'A newer draft exists in this browser. It was not discarded.');
        return;
      }
      current.active = false; current.version = undefined; current.files = undefined; current.failed = false;
      showDraft(current, 'Saved draft discarded. Nothing has been posted.');
    } catch { showDraft(current, 'Couldn’t discard the draft. Try again.'); }
    finally { current.busy = false; showDraft(current); }
  };
  // Audited storage contract: legacy/public buckets are not private merely because a row has private visibility.
  const publicPost = (route:Row) => route.route_key === 'feed' || route.route_key === 'gallery';
  const bucketMode = (route:Row) => {
    if (!/^[a-z0-9_-]+$/.test(route.route_key)) return null;
    if (publicPost(route) && (route.is_public !== true || route.section !== route.route_key ||
      route.bucket !== (route.route_key === 'feed' ? 'general-uploads' : 'gallery-media'))) return null;
    return uploadBucketMode(route.bucket,route.is_public);
  };
  const activeRoute = () => routes.find((route) => route.route_key === routeKey.value);
  const setMessage = (value: string) => { if (isCurrent()) message.textContent = value; };
  const clearPreview = () => { disposeClip?.(); disposeClip = null; trimBlocked = false; if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ''; preview.querySelectorAll<HTMLMediaElement>('video,audio').forEach((media) => { media.pause(); media.removeAttribute('src'); media.load(); }); };
  const routeValues = (raw:unknown): string[] => Array.isArray(raw) ? raw.filter((value):value is string => typeof value==='string') : [];
  const mimesFor = (route:Row) => publicPost(route) ? publicImageVideo : routeValues(route.allowed_mime_types);
  const accepted = (file: File, route: Row) => {
    const mime = file.type.toLowerCase(), extension = extensionOf(file);
    const mimes=mimesFor(route), extensions=routeValues(route.accepted_extensions);
    // Unknown data is never offered as a creator media or a Feed/Gallery post.
    if ((creatorRoute(route) || publicPost(route)) && (!mime || !mimes.length)) return false;
    return (!mimes.length || mimes.includes(mime)) && (!extensions.length || extensions.includes(extension));
  };
  const acceptValue = (route: Row) => {
    const mimes=mimesFor(route);
    const extensions=new Set([...routeValues(route.accepted_extensions),...knownMediaExtensions(mimes)]);
    return [...mimes,...Array.from(extensions,value=>'.'+value)].join(',') || '*/*';
  };
  const syncUrl = () => { const route = activeRoute(); if (!route || !isCurrent()) return; const url = new URL(location.href); url.searchParams.set('route', route.route_key); history.replaceState({}, '', url); };

  const renderRecent = () => { if (!isCurrent()) return; const recent = root.querySelector<HTMLElement>('#recentUploads')!; recent.innerHTML = recentUploads.length ? recentUploads.slice(0, 8).map((upload) => `<article><span>${upload.media_type === 'image' ? '▣' : upload.media_type === 'video' ? '▶' : upload.media_type === 'audio' ? '♪' : upload.media_type === 'model' ? '◎' : '⬆'}</span><div><strong>${esc(upload.title || 'Untitled upload')}</strong><small>${esc(upload.section || upload.bucket)} · ${esc(upload.processing_status || 'completed')}</small></div><time>${upload.created_at ? new Date(upload.created_at).toLocaleDateString() : ''}</time></article>`).join('') : '<div class="empty"><b>⬆</b><strong>No uploads yet</strong><span>Your latest drops will show here.</span></div>'; };
  const pendingRecovery = () => {
    if (!creatorPublication || !isCurrent() || getAuthSnapshot().user?.id!==user.id) return;
    const saved=readUploadRecovery(user.id);
    const route=saved && routes.find(candidate=>candidate.route_key===saved.route && candidate.bucket===saved.bucket);
    return saved && route && creatorRoute(route) && bucketMode(route)==='public' ? {saved,route} : undefined;
  };
  const renderRecovery = () => {
    if (!isCurrent()) return;
    const pending=pendingRecovery();
    recoveryPanel.hidden=!pending || uploadUncertain;
    if (!pending) {armedRecoveryPath=undefined;recoveryText.textContent='';}
    else {
      recoveryText.textContent=pending.saved.name+' · '+routeName(pending.route)+'. Choose the same file, then confirm to resume and publish.';
      if (activeRoute()?.route_key!==pending.saved.route) armedRecoveryPath=undefined;
    }
    const armed=!!armedRecoveryPath && armedRecoveryPath===pending?.saved.path;
    chooseRecovery.disabled=forgetRecovery.disabled=uploading||uploadUncertain;
    checkSavedUpload.hidden=pending?.saved.phase!=='received' || uploadUncertain;
    checkSavedUpload.disabled=uploading||receiptBusy;
    if (!uploading) title.disabled=description.disabled=armed;
  };
  const renderRoute = () => {
    if (!isCurrent()) return;
    const route = activeRoute();
    const mode = route ? bucketMode(route) : null;
    syncDraftSlot();
    renderRecovery();
    const hint = root.querySelector<HTMLElement>('#routeHint')!;
    const label = button.querySelector('span')!;
    for (const option of Array.from(visibility.options)) option.disabled = option.value !== mode;
    root.querySelectorAll<HTMLElement>('.route-chip').forEach(chip =>
      chip.classList.toggle('active', chip.dataset.section === route?.section));
    button.disabled = !mode || !selected || inspecting || uploading || uploadUncertain || trimBlocked;
    fileInput.disabled = !mode || uploading || uploadUncertain;
    routeKey.disabled = uploading || uploadUncertain;
    root.querySelectorAll<HTMLButtonElement>('.route-chip').forEach(chip=>chip.disabled=uploading||uploadUncertain);
    if (uploadUncertain) state.textContent='CHECK STATUS';
    if (!route || !mode) {
      if (selected) setFile(null);
      label.textContent = 'CHOOSE DESTINATION';
      hint.textContent = 'Choose an available destination.';
      setMessage('Destination unavailable. No file will be sent.');
      return;
    }
    visibility.value = mode;
    fileInput.accept = acceptValue(route);
    label.textContent = armedRecoveryPath ? 'RESUME & PUBLISH' : creatorPublication && creatorRoute(route) ? 'PUBLISH ' + routeName(route).toUpperCase()
      : publicPost(route) ? 'PUBLISH TO PUBLIC ' + String(route.section).toUpperCase()
      : mode === 'private' ? 'UPLOAD PRIVATE FILE' : 'UPLOAD PUBLIC FILE';
    const formatNames = knownFormatNames(mimesFor(route));
    hint.textContent = (formatNames.length?formatNames.join(' · '):String(route.media_type ?? 'mixed').toUpperCase()) + ' · up to ' + Number(route.max_file_size_mb ?? 300) + ' MB';
    if (selected && !accepted(selected, route)) setFile(null);
  };
  const renderSnapshot = (snapshot: Row) => { if (!isCurrent()) return; const previousBucket = activeRoute()?.bucket; routes = (snapshot.routes ?? []) as Row[]; recentUploads = (snapshot.recent_uploads ?? []) as Row[]; profile = (snapshot.profile ?? {}) as Row; if (!routes.length) { routeKey.innerHTML=''; renderRoute(); throw new Error('No active upload routes are configured.'); } const sections = [...new Set(routes.map((route) => String(route.section)))]; root.querySelector<HTMLElement>('#creatorChip')!.innerHTML = `<img src="${esc(profile.avatar_url || '/brand/icons/profile-placeholder.svg')}" alt=""><div><strong>${esc(profile.display_name || profile.username || 'Rich Creator')}</strong><span>${esc(profile.rank_title || 'CREATOR')} · LVL ${Number(profile.rich_level ?? 1)}</span></div>`; const previous = routeKey.value; routeKey.innerHTML = '<option value="" disabled>Choose destination</option>' + routes.map((route) => `<option value="${esc(route.route_key)}">${esc(routeName(route))}</option>`).join(''); root.querySelector<HTMLElement>('#routeChips')!.innerHTML = sections.map((section) => `<button type="button" class="route-chip" data-section="${esc(section)}"><b>${routeIcon(section)}</b><span>${esc(section.toUpperCase())}</span></button>`).join(''); const requested = new URLSearchParams(location.search).get('route'); const requestedRoute = requested
      ? routes.find(route => route.route_key === requested) ?? routes.find(route => route.section === requested)
      : previous ? routes.find(route => route.route_key === previous) : routes[0];
    routeKey.value = requestedRoute?.route_key ?? '';
    if (selected && (previous !== routeKey.value || previousBucket !== requestedRoute?.bucket)) setFile(null);
    root.querySelectorAll<HTMLButtonElement>('.route-chip').forEach((chip) => chip.addEventListener('click', () => { const first = routes.find((route) => route.section === chip.dataset.section); if (!first || !isCurrent() || uploading || uploadUncertain) return; if(first.route_key!==routeKey.value){fileSelection++; audioImport?.abort(); audioImport=undefined; inspecting=false; alternatives.replaceChildren(); setFile(null);} routeKey.value = first.route_key; renderRoute(); syncUrl(); }, { signal })); renderRecent(); renderRoute(); state.textContent = uploadUncertain ? 'CHECK STATUS' : Number(snapshot.queued_uploads ?? 0) > 0 ? 'PROCESSING' : 'READY'; };
  const setFile = (file: File | null, original: File | null = null, captions?: CaptionDraft,
    continuing = false, savedTimeline?: ClipTimeline) => {
    if (!isCurrent()) return;
    if (!continuing && slot) { slot.active = false; slot.files = undefined; slot.failed = false; }
    shareReceipt = undefined; releaseActions.hidden = true; closeShareFallback();
    playback.hidden = true; playback.removeAttribute('href');
    clearPreview(); selected = file; sourceFile = original; captionState = captions; timeline = savedTimeline;
    if (slot) showDraft(slot); if (!file) { if(slot)showDraft(slot, slot.version ? 'A draft is saved in this browser.' : 'Save a draft in this browser. Nothing gets posted.'); preview.innerHTML = '<div class="preview-empty"><b>RB</b><span>Your preview appears here</span></div>'; fileMeta.textContent = 'NO FILE'; fileInput.value = ''; button.disabled = true; return; } const route = activeRoute(); if(!route||!bucketMode(route)||uploading||uploadUncertain){selected=null;button.disabled=true;if(slot)showDraft(slot);setMessage('Choose an available upload destination.');return;} const max = Number(route.max_file_size_mb ?? 300) * 1024 * 1024; if (!file.size || !accepted(file, route) || file.size > max) { selected = null; if(slot)showDraft(slot); fileMeta.textContent = 'REJECTED'; button.disabled = true; setMessage(file.size > max ? `File exceeds ${route.max_file_size_mb ?? 300} MB.` : 'This file type is not accepted for this destination.'); return; } button.disabled = false; previewUrl = URL.createObjectURL(file); const kind = kindFor(file.type); preview.innerHTML = kind === 'image' ? `<img src="${previewUrl}" alt="Preview">` : kind === 'video' ? `<video src="${previewUrl}" controls playsinline preload="metadata"></video>` : kind === 'audio' ? `<div class="audio-preview"><b>♪</b><audio src="${previewUrl}" controls></audio></div>` : `<div class="file-preview"><b>${kind === 'model' ? '◎' : '⬆'}</b><strong>${esc(file.name)}</strong></div>`; fileMeta.textContent = `${formatSize(file.size)} · ${kind.toUpperCase()}`; if (!title.value.trim()) title.value = file.name.replace(/\.[^.]+$/, ''); setMessage(publicPost(route) ? 'Preview only. Publishing makes this file public. Videos can appear in Watch.' : creatorPublication && creatorRoute(route) ? 'Preview only. You choose when this goes public.' : bucketMode(route)==='public' ? 'Preview ready. Uploading to public storage does not create a post.' : 'Private file preview. Nothing has been sent.');
    const video = preview.querySelector<HTMLVideoElement>('video');
    if (video && (publicPost(route) || !!creatorRoute(route))) {
      disposeClip = mountClipEditor(clipPanel, video, file, original, (blocked) => {
        trimBlocked = blocked;
        button.disabled = blocked || !selected || inspecting || uploading || uploadUncertain || !activeRoute();
      }, (replacement, source, nextCaptions, edit) => {
        if (!isCurrent() || selected !== file || uploading || uploadUncertain || activeRoute()?.route_key !== route.route_key ||
          !accepted(replacement, route) || !replacement.size || replacement.size > max) return false;
        setFile(replacement, source, nextCaptions, true);
        saveDraft();
        setMessage(edit === 'flip' ? 'Direction corrected. Play the video before publishing.' : nextCaptions?.baked ? (nextCaptions.cues.length ? 'Captions applied. Play the video before publishing.' : 'Trim applied. Preview this cut before publishing.') : nextCaptions ? 'Editor reopened. Nothing has been posted.' : edit === 'remove-captions' ? 'Captions removed. Nothing has been posted.' : source ? 'Trim applied. Preview this cut before publishing.' : 'Original restored. Nothing has been posted.');
        return true;
      }, captions, savedTimeline, (next, cues, changed) => {
        if (!isCurrent() || selected !== file) return;
        timeline = next;
        captionState = cues.length ? {source: file, cues, baked: false} : undefined;
        if (changed) saveDraft();
      });
    }
  };
  const loadSnapshot = async () => {if(!isCurrent())return;if(loadingSnapshot||uploading){snapshotQueued=true;return;}loadingSnapshot=true;try{const { data, error } = await supabase.rpc('rb_upload_snapshot', {}); if (error) throw error; if (isCurrent()) renderSnapshot((data ?? {}) as Row);}finally{loadingSnapshot=false;if(snapshotQueued&&!uploading&&isCurrent()){snapshotQueued=false;scheduleSnapshot();}} };
  const scheduleSnapshot = () => { clearTimeout(refreshTimer); refreshTimer = window.setTimeout(() => { if (isCurrent()) void loadSnapshot().catch((error) => setMessage(error.message)); }, 180); };

  draftSave.addEventListener('click', () => {
    if (!slot || draftSave.disabled) return;
    slot.active = true;
    saveDraft();
  }, {signal});
  draftResume.addEventListener('click', async () => {
    const current = slot, currentFile = selected;
    if (!current || draftResume.disabled || currentFile && !window.confirm('Replace the current editor with the saved draft?')) return;
    fileSelection++; audioImport?.abort(); audioImport=undefined; inspecting=false; alternatives.replaceChildren();
    current.busy = true; showDraft(current, 'Opening the saved draft…');
    try {
      await current.pending;
      const {draft, media} = await (await localDb()).read(current.key, true);
      const route = activeRoute();
      if (!isCurrent() || slot !== current || selected !== currentFile || !route || !bucketMode(route) || uploading || uploadUncertain) return;
      if (!draft || !media) {
        current.version = undefined;
        showDraft(current, 'No saved draft is available in this browser.');
        return;
      }
      const {file, original, captionSource} = unpackMedia(media);
      if (!file || !accepted(file, route) || !file.size || file.size > Number(route.max_file_size_mb ?? 300) * 1024 ** 2) {
        showDraft(current, 'The saved file is no longer allowed at this destination.');
        return;
      }
      current.version = draft.version;
      title.value = draft.title; description.value = draft.description;
      setFile(file, original, draft.captions && captionSource ? {...draft.captions, source: captionSource} : undefined, true, draft.timeline);
      current.files = [file, original, captionSource]; current.active = true; current.failed = false;
      showDraft(current, 'Draft restored. Nothing has been posted.');
    } catch { showDraft(current, 'Couldn’t open this draft. Try Resume draft again.'); }
    finally { current.busy = false; showDraft(current); }
  }, {signal});
  draftDelete.addEventListener('click', () => {
    if (slot && !draftDelete.disabled && window.confirm('Discard the saved draft from this browser?')) void deleteDraft(slot);
  }, {signal});
  title.addEventListener('input', saveDraft, {signal});
  description.addEventListener('input', saveDraft, {signal});
  chooseRecovery.addEventListener('click',()=>{
    const pending=pendingRecovery();
    if (!pending || uploading || uploadUncertain) return;
    fileSelection++; audioImport?.abort(); audioImport=undefined; inspecting=false; alternatives.replaceChildren();
    routeKey.value=pending.saved.route;
    armedRecoveryPath=pending.saved.path;
    setFile(null);title.value=pending.saved.title;description.value=pending.saved.description;
    renderRoute();syncUrl();
    setMessage('Pick the original file from this device. Choosing it won’t publish anything.');
    fileInput.click();
  },{signal});
  forgetRecovery.addEventListener('click',()=>{
    const pending=pendingRecovery();
    if (!pending || uploading || uploadUncertain || !window.confirm('Forget this device’s recovery point? This won’t delete any posted release.')) return;
    forgetUploadRecovery(user.id,pending.saved.path);armedRecoveryPath=undefined;renderRoute();
    setMessage('Recovery forgotten on this device.');
  },{signal});
  window.addEventListener('storage',event=>{
    if (!event.key || event.key==='rb.creator-upload.recovery.v1:'+encodeURIComponent(user.id)) {
      if (!uploading) renderRoute();
    }
  },{signal});
  routeKey.addEventListener('change', () => { if(uploading||uploadUncertain)return; fileSelection++; audioImport?.abort(); audioImport=undefined; inspecting=false; alternatives.replaceChildren(); setFile(null); setMessage('Choose a file for this destination.'); renderRoute(); syncUrl(); }, { signal });
  root.querySelector<HTMLButtonElement>('#pickFile')!.addEventListener('click', (event) => { event.preventDefault(); fileInput.click(); }, { signal });
  const receiveFile = async (incoming:File|null) => {
    if (uploading || uploadUncertain) return;
    const request=++fileSelection, route=activeRoute();
    audioImport?.abort(); audioImport=undefined; alternatives.replaceChildren();
    if(!incoming||!route){inspecting=false;setFile(null);return;}
    // Hold the prior selection until the quick header inspection finishes, but
    // never allow Submit to send the old file while inspecting the new one.
    inspecting=true; button.disabled=true;
    const file=await normalizeMediaUpload(incoming).catch(()=>incoming);
    if(request!==fileSelection)return;
    inspecting=false;
    if(!isCurrent()||routeKey.value!==route.route_key||uploading||uploadUncertain){if(isCurrent())renderRoute();return;}
    if(accepted(file,route)){setFile(file);return;}
    const sameSection=routes.filter(candidate=>candidate.section===route.section && candidate.route_key!==route.route_key
      && bucketMode(candidate) && accepted(file,candidate) && file.size<=Number(candidate.max_file_size_mb??300)*1024**2);
    setFile(null);
    setMessage(sameSection.length ? 'This file fits another upload option in '+route.section+'. Choose it below.'
      : 'This format is not accepted here. See the supported formats above. Nothing was sent.');
    for (const candidate of sameSection.slice(0,4)) {
      const choice=document.createElement('button');
      choice.type='button'; choice.textContent='Use '+routeName(candidate);
      choice.addEventListener('click',() => {
        if(!isCurrent()||request!==fileSelection||uploading||uploadUncertain)return;
        fileSelection++; alternatives.replaceChildren();
        routeKey.value=candidate.route_key; renderRoute(); syncUrl(); setFile(file);
      },{signal});
      alternatives.appendChild(choice);
    }
    const audioRoute=routes.find(candidate=>candidate.section===route.section && creatorRoute(candidate)
      && bucketMode(candidate)==='public' && mimesFor(candidate).includes('audio/wav')
      && routeValues(candidate.accepted_extensions).includes('wav'));
    if(audioRoute && !sameSection.length && (/^(aif|aiff|aifc|aac|caf|wma|au|mp2|weba|mka)$/.test(extensionOf(incoming)) || extensionOf(incoming)==='webm'&&incoming.type.startsWith('audio/'))) {
      const convert=document.createElement('button');
      convert.type='button'; convert.textContent='Convert this audio to WAV';
      setMessage('This recording needs conversion before upload. Nothing will leave this device until you publish or upload it.');
      convert.addEventListener('click',async()=>{
        if(!isCurrent()||request!==fileSelection||uploading||audioImport)return;
        const work = new AbortController(); audioImport=work;
        inspecting=true; convert.disabled=true; button.disabled=true;setMessage('Converting audio on this device…');
        const end=()=>work.abort();
        signal.addEventListener('abort',end,{once:true});
        try{
          const {importCompatibleAudio}=await import('./audio-import');
          const converted=await importCompatibleAudio(incoming,work.signal);
          if(!isCurrent()||request!==fileSelection||work.signal.aborted)return;
          routeKey.value=audioRoute.route_key;
          inspecting=false; alternatives.replaceChildren(); renderRoute(); syncUrl(); setFile(converted);
          if(selected===converted)setMessage('WAV copy ready. Your original is unchanged. Nothing has been posted.');
        }catch(error){
          if(isCurrent()&&request===fileSelection&&!work.signal.aborted)setMessage(error instanceof Error?error.message:'Could not convert this recording.');
        }finally{
          signal.removeEventListener('abort',end);
          if(audioImport===work)audioImport=undefined;
          if(isCurrent()&&request===fileSelection){inspecting=false;convert.disabled=false;renderRoute();}
        }
      },{signal});
      alternatives.appendChild(convert);
    }
  };
  fileInput.addEventListener('change', () => void receiveFile(fileInput.files?.[0] ?? null), { signal });
  dropZone.addEventListener('dragover', (event) => { event.preventDefault(); dropZone.classList.add('active'); }, { signal });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('active'), { signal });
  dropZone.addEventListener('drop', (event) => { event.preventDefault(); dropZone.classList.remove('active'); void receiveFile(event.dataTransfer?.files?.[0] ?? null); }, { signal });
  root.querySelector<HTMLButtonElement>('#refreshUploads')!.addEventListener('click', () => void loadSnapshot().catch((error) => setMessage(error.message)), { signal });

  const renderOutcome = () => {
    outcome.hidden=!unresolved||!uploadUncertain;
    checkUpload.disabled=finishUpload.disabled=receiptBusy;
    finishUpload.hidden=!canFinish;
    if (unresolved && uploadUncertain && !outcomeText.textContent) {
      outcomeText.textContent='Find out if this upload finished. Checking won’t post or send the file again.';
    }
  };

  const registerAttempt = async (attempt:UploadAttempt,retry=false):Promise<UploadStatus> => {
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    if (signal.aborted) return {state:'unknown'};
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,20_000);
    try {return await registerWithSignal(attempt,retry,controller.signal);}
    finally {clearTimeout(timer);signal.removeEventListener('abort',cancel);}
  };

  const registerWithSignal = async (attempt:UploadAttempt,retry:boolean,requestSignal:AbortSignal):Promise<UploadStatus> => {
    const publicUrl=attempt.visibility==='public'
      ? supabase.storage.from(attempt.bucket).getPublicUrl(attempt.path).data.publicUrl
      : 'private://' + attempt.bucket + '/' + attempt.path;
    const fields={p_route_key:attempt.route,p_title:attempt.title,p_description:attempt.description,
      p_file_path:attempt.path,p_mime_type:attempt.mime,p_file_size:attempt.size};
    if (attempt.kind==='post') {
      const {data,error}=await supabase.rpc('rb_register_upload',{
        ...fields,p_public_url:publicUrl,p_visibility:attempt.visibility,p_metadata:{}
      }).abortSignal(requestSignal);
      return error ? {state:'unknown'} : interpretUploadReceipt(attempt,data);
    }
    if (attempt.kind==='creator') {
      const {data,error}=await supabase.rpc('rb_publish_creator_media_v1',fields).abortSignal(requestSignal);
      return error ? {state:'unknown'} : interpretUploadReceipt(attempt,data);
    }
    const registration={
      user_id:attempt.owner,section:attempt.section,route_key:attempt.route,bucket:attempt.bucket,
      file_path:attempt.path,public_url:publicUrl,media_type:kindFor(attempt.mime),
      mime_type:attempt.mime||'application/octet-stream',file_size:attempt.size,
      title:attempt.title,description:attempt.description,visibility:attempt.visibility,
      processing_status:'completed',processing_progress:100,metadata:{file_only:true}
    };
    const table=supabase.from('uploads');
    // Retrying without the unique constraint would be unsafe. Explicit conflict
    // targeting fails closed on databases missing that constraint.
    const {error}=await (retry
      ? table.upsert(registration,{onConflict:'bucket,file_path',ignoreDuplicates:true})
      : table.insert(registration)).abortSignal(requestSignal);
    if (error) return {state:'unknown'};
    return retry ? lookupUploadReceipt(supabase,attempt,requestSignal) : {state:'confirmed'};
  };

  const completeAttempt = (attempt:UploadAttempt,result:Extract<UploadStatus,{state:'confirmed'}>,draft?:Slot,checking=false,preserveEditor=false) => {
    unresolved=undefined;uploadUncertain=false;canFinish=false;
    outcomeText.textContent='';renderOutcome();
    bar.style.width='100%';
    forgetUploadRecovery(user.id,attempt.path);
    const recoveringThisFile=armedRecoveryPath===attempt.path;
    if (recoveringThisFile) armedRecoveryPath=undefined;
    // Checking an older, saved transfer must not wipe a different file or draft in the editor.
    if (!preserveEditor || recoveringThisFile || !selected) {
      title.value=description.value='';
      setFile(null);
    }
    const confirmation=attempt.kind==='file'?'File uploaded. No post created.'
      : result.hidden?'Release found. It is not public.'
      : 'Published to '+({music:'Music',podcast:'Podcast',gaming:'Gaming',radio:'Radio',feed:'Feed',gallery:'Gallery'} as Row)[attempt.section]+'.';
    setMessage(confirmation);
    const published=!result.hidden && playbackLink(result.receipt);
    if (published) {
      shareReceipt={href:published.href,title:attempt.title.slice(0,120)};
      playback.href=published.href;playback.textContent=published.label;playback.hidden=false;releaseActions.hidden=false;
    }
    if (attempt.kind==='creator' && checking) {
      workspace(true);
      const recoveryNotice=root.querySelector<HTMLElement>('#releaseRecoveryNotice')!;
      recoveryNotice.textContent=confirmation;recoveryNotice.hidden=false;
    } else if (published && !releasePanel.hidden) library.open();
    if (draft) void deleteDraft(draft);
  };

  const verifyOutcome = async (finish:boolean) => {
    const operation=unresolved;
    if (!operation || receiptBusy || uploading || !isCurrent() || getAuthSnapshot().user?.id!==user.id) return;
    if (finish && (!canFinish || !window.confirm(operation.attempt.kind==='file'
      ? 'Finish registering this same file? The file will not be uploaded again, and no post will be created.'
      : 'Finish publishing this same file publicly? The file will not be uploaded again.'))) return;
    receiptBusy=true;canFinish=false;renderOutcome();
    outcomeText.textContent=finish?'Finishing the same upload…':'Checking upload status…';
    const ownsOperation=()=>isCurrent() && getAuthSnapshot().user?.id===user.id && unresolved===operation;
    try {
      // Check again before writing. Even if the first request is still running,
      // the publish RPCs use the same unique storage path and return its existing receipt.
      let result=await lookupUploadReceipt(supabase,operation.attempt,signal);
      if (!ownsOperation()) return;
      if (finish && result.state==='missing') result=await registerAttempt(operation.attempt,true);
      if (!ownsOperation()) return;
      if (result.state==='confirmed') {
        completeAttempt(operation.attempt,result,operation.draft,true,operation.saved);
        if (operation.attempt.kind!=='creator') {message.tabIndex=-1;message.focus({preventScroll:true});}
        void loadSnapshot().catch(()=>{});
      } else if (result.state==='missing') {
        canFinish=true;
        outcomeText.textContent='No receipt yet. You can finish this same upload without sending the file again.';
      } else {
        outcomeText.textContent='Couldn’t confirm the result. Nothing was uploaded again. Check again before retrying.';
      }
    } catch {
      if (ownsOperation()) outcomeText.textContent='Couldn’t confirm the result. Check again before retrying.';
    } finally {
      receiptBusy=false;
      if (isCurrent()) {renderOutcome();renderRoute();}
    }
  };

  checkSavedUpload.addEventListener('click',()=>{
    const pending=pendingRecovery();
    if (uploading || uploadUncertain || inspecting || !pending || pending.saved.phase!=='received') return;
    const {saved,route}=pending, creator=creatorRoute(route);
    if (!creator) return;
    unresolved={attempt:{owner:saved.owner,route:saved.route,bucket:saved.bucket,path:saved.path,
      title:saved.title,description:saved.description,mime:saved.mime,size:saved.size,
      section:route.section,visibility:'public',kind:'creator',table:creator[1]},saved:true};
    uploadUncertain=true;renderRoute();renderOutcome();void verifyOutcome(false);
  },{signal});
  checkUpload.addEventListener('click',()=>void verifyOutcome(false),{signal});
  finishUpload.addEventListener('click',()=>void verifyOutcome(true),{signal});

  form.addEventListener('submit', async event=>{
    event.preventDefault();if(!isCurrent()||inspecting||uploading||uploadUncertain||trimBlocked||!selected||getAuthSnapshot().user?.id!==user.id)return;
    const route=activeRoute(),file=selected;if(!route||!bucketMode(route)||visibility.value!==bucketMode(route)||!accepted(file,route)||file.size<=0||file.size>Number(route.max_file_size_mb??300)*1024*1024){setMessage('Choose a verified destination and valid file.');return;}
    const selectedVisibility=visibility.value,selectedTitle=title.value.trim()||file.name,selectedDescription=description.value.trim();
    const postCreator = creatorPublication ? creatorRoute(route) : undefined;
    const largeCreator=!!postCreator && selectedVisibility==='public' && file.size>6*1024*1024;
    const pending=pendingRecovery()?.saved;
    const recover=largeCreator && pending && armedRecoveryPath===pending.path && pending.route===route.route_key && pending.bucket===route.bucket ? pending : undefined;
    if (armedRecoveryPath && !recover) {setMessage('Choose the same original file to recover this upload.');return;}
    if (largeCreator && pending && !recover) {setMessage('A large upload is saved here. Recover it or tap Forget recovery before starting another.');return;}

    if (publicPost(route) && !window.confirm('Publish this file to the public ' + route.section + '? Anyone can view it. Videos can appear in Watch.')) return;
    if (postCreator && !window.confirm(recover
      ? 'Resume this upload and publish it publicly once it’s received? Anyone can play it.'
      : 'Publish this '+postCreator[2].toLowerCase()+' publicly? Anyone can play it. Continue only if you have permission to share it.')) return;
    if (!publicPost(route) && !postCreator && selectedVisibility==='public' &&
      !window.confirm('Upload this file to public storage? Anyone with the link can open it. This does not create a public post.')) return;
    const publishedDraft = slot?.active ? slot : undefined;
    uploading=true;const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement|HTMLTextAreaElement>('input,select,button,textarea')).filter(control=>!transferPanel.contains(control));const states=controls.map(control=>control.disabled);controls.forEach(control=>control.disabled=true);
    renderRecovery();
    state.textContent='UPLOADING';state.classList.add('working');bar.style.width='10%';setMessage('Uploading…');
    const ext=(file.name.split('.').pop()||'bin').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12)||'bin';
    try{
      const objectPath = recover?.path ?? (user.id + '/' + route.route_key + '/' + secureId() + '.' + ext);
      let savedCheckpoint: UploadRecovery | undefined = recover;
      // Keep the small-file path, Feed/Gallery, and private destinations unchanged.
      if (largeCreator) {
        const {createResumableTransfer,ResumableStop,validateRecoveryUrl}=await import('./resumable-upload');
        const current=()=>isCurrent()&&getAuthSnapshot().user?.id===user.id;
        if (!current()) return;
        let digest: string|undefined;
        if (recover && (file.size!==recover.size || file.type!==recover.mime)) {
          setMessage('This isn’t the same file. Pick the original to recover the upload.');bar.style.width='0%';return;
        }
        setMessage(recover?'Checking this is the original file…':'Preparing your upload…');
        try {digest=await fingerprintUpload(file,current);} catch { /* same-tab transfer can still work */ }
        if (!current()) return;
        if (recover && (!digest || digest!==recover.digest)) {
          setMessage('Couldn’t match this to the original file. No upload was started.');bar.style.width='0%';return;
        }
        if (recover && validateRecoveryUrl(recover.url)!==recover.url) {
          setMessage('This recovery point is unavailable. Forget it to start a new upload.');bar.style.width='0%';return;
        }
        const percent=(bytes:number)=>Math.floor(bytes/file.size*100);
        transferPanel.hidden=false;resumeButton.hidden=true;
        try {
          // If the last transfer completed but the publish receipt was lost,
          // use the same object. The server revalidates it and returns the
          // existing receipt rather than creating a second release.
          if (recover?.phase!=='received') {
            const created=Date.now();
            runningTransfer=createResumableTransfer({
              file,bucket:route.bucket,objectPath,signal,current,resumeUrl:recover?.url,
              onCheckpoint(url){
                if (!digest || !current()) return;
                const row:UploadRecovery= savedCheckpoint ?? {
                  owner:user.id,route:route.route_key,bucket:route.bucket,path:objectPath,url,created,
                  name:file.name.slice(0,260),title:selectedTitle.slice(0,120),description:selectedDescription.slice(0,1000),
                  mime:file.type,size:file.size,digest,phase:'transferring'
                };
                if (saveUploadRecovery(row)) savedCheckpoint=row;
              },
              async token(){
                const {data,error}=await supabase.auth.getSession();
                if(error||data.session?.user.id!==user.id)return '';
                return data.session.access_token;
              },
              onProgress(bytes){
                if (!current()) return;
                bar.style.width=(10+percent(bytes)/2)+'%';
                setMessage(percent(bytes)===100?'File received. Finishing your release…':'Uploading… '+percent(bytes)+'% received.');
              },
              onPause(bytes){
                if (!current()) return;
                state.textContent='PAUSED';resumeButton.hidden=false;
                setMessage('Upload paused at '+percent(bytes)+'%. Reconnect, then tap Resume upload. Nothing has been posted.');
              }
            });
            await runningTransfer.done;
            if (savedCheckpoint && current()) {
              const received:UploadRecovery={...savedCheckpoint,phase:'received'};
              if (saveUploadRecovery(received)) savedCheckpoint=received;
            }
          }
        } catch(error){
          if (!current()) return;
          if (error instanceof ResumableStop) {
            if (error.reason==='expired' && savedCheckpoint) {
              forgetUploadRecovery(user.id,savedCheckpoint.path);armedRecoveryPath=undefined;
            }
            setMessage(error.reason==='cancelled'?(savedCheckpoint?'Upload stopped. Nothing was posted. You can recover it here.':'Upload stopped. Nothing was posted. Your file is still selected.')
              : error.reason==='expired'?'This transfer expired. Nothing was posted. Try uploading the selected file again.'
              : error.reason==='auth'?'Upload stopped. Check your sign-in before trying again. Nothing was posted.'
              : 'Couldn’t complete the file transfer. Nothing was posted. You can try again.');
            bar.style.width='0%'; return;
          }
          throw error;
        } finally {
          runningTransfer=undefined;transferPanel.hidden=true;resumeButton.hidden=true;
        }
      } else {
        const {error:storageError}=await supabase.storage.from(route.bucket).upload(objectPath,file,{cacheControl:'3600',upsert:false,contentType:file.type||undefined});
        if(storageError)throw storageError;
      }
      if(!isCurrent()||getAuthSnapshot().user?.id!==user.id)return;
      bar.style.width='60%';
      const attempt:UploadAttempt={owner:user.id,route:route.route_key,bucket:route.bucket,path:objectPath,
        section:route.section,title:selectedTitle,description:selectedDescription,mime:file.type,size:file.size,
        visibility:selectedVisibility,kind:publicPost(route)?'post':postCreator?'creator':'file',
        table:publicPost(route)?'feed_posts':postCreator?.[1]};
      unresolved={attempt,draft:publishedDraft};
      const result=await registerAttempt(attempt);
      if (!isCurrent()) return;
      if (result.state!=='confirmed') throw Error('Upload confirmation unavailable.');
      completeAttempt(attempt,result,publishedDraft);
    }catch{
      if(isCurrent()){
        uploadUncertain=!!unresolved;
        canFinish=false;
        setMessage(uploadUncertain?'The file was sent, but its final status is unknown. Check upload status before retrying.'
          :'The file transfer couldn’t be confirmed. This attempt didn’t send a publish request.');
        renderOutcome();
        bar.style.width='0%';
      }
    }
    finally{uploading=false;if(isCurrent()){controls.forEach((control,i)=>control.disabled=states[i]??false);state.textContent=uploadUncertain?'CHECK STATUS':'READY';state.classList.remove('working');renderRoute();void loadSnapshot().catch(()=>{if(!uploadUncertain)setMessage('Recent uploads unavailable. Tap Refresh to try again.');});}}
  },{signal});

  // Read only, and safe while the reviewed backend migration is not installed.
  const capability = Promise.resolve().then(() => supabase.rpc('rb_creator_media_capability_v1',{}))
    .then(({data,error}) => { if(isCurrent()) { creatorPublication=!error&&data===true; if(routes.length)renderRoute(); } })
    .catch(() => {});
  await Promise.all([loadSnapshot().catch(()=>setMessage('Upload destinations unavailable. Use refresh to retry.')),capability]);
  if (!isCurrent()) return;
  uploadChannel = supabase.channel(`upload-page-${epoch}`).on('postgres_changes', { event: '*', schema: 'public', table: 'uploads', filter: `user_id=eq.${user.id}` }, scheduleSnapshot).subscribe();
  queueChannel = supabase.channel(`upload-queue-${epoch}`).on('postgres_changes', { event: '*', schema: 'public', table: 'upload_processing_queue' }, scheduleSnapshot).subscribe();
  const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')scheduleSnapshot();};window.addEventListener('online',recover,{signal});document.addEventListener('visibilitychange',recover,{signal});
  const cleanup = async () => { if (disposed) return; disposed = true; identity.dispose(); controller.abort(); clearTimeout(refreshTimer); clearPreview(); if (database) void Promise.all([database, slot?.pending]).then(([db]) => db.close()).catch(() => {}); if (uploadChannel) await supabase.removeChannel(uploadChannel); if (queueChannel) await supabase.removeChannel(queueChannel); };
  (window as CleanupHost).__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
  window.addEventListener('beforeunload', cleanup, { once: true });
}
