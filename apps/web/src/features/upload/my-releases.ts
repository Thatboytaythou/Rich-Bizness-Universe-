import { releasePlaybackLink, type Receipt } from '../../core/media/release-playback';
export { releasePlaybackLink } from '../../core/media/release-playback';
import type { supabase } from '../../core/supabase/client';
import { copyReleaseUrl, openReleaseShare, releaseSharePayload } from './release-share';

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
type Upload = {
  id: string; user_id: string; route_key: string; title: string | null; created_at: string;
  visibility: string | null; published_record: Receipt | null; metadata?: {rb_unpublished_v1?: unknown} | null;
};
type Details = {title: string | null; description: string | null};
type Release = { row: Upload; details?: Details; kind: Kind; target?: string | undefined; status: 'published' | 'unpublished' | 'unavailable' | 'unknown' };

export function mountMyReleases(panel: HTMLElement, client: Client, user: string, current: () => boolean, signal: AbortSignal) {
  const listing = panel.querySelector<HTMLDivElement>('#releaseList')!;
  const notice = panel.querySelector<HTMLParagraphElement>('#releasesStatus')!;
  const filter = panel.querySelector<HTMLSelectElement>('#releaseFilter')!;
  const refresh = panel.querySelector<HTMLButtonElement>('#refreshReleases')!;
  const next = panel.querySelector<HTMLButtonElement>('#releaseNext')!;
  const previous = panel.querySelector<HTMLButtonElement>('#releasePrevious')!;
  const copyBox = panel.querySelector<HTMLDivElement>('#releaseCopyFallback')!;
  const copyInput = panel.querySelector<HTMLInputElement>('#releaseCopyUrl')!;
  const params=new URLSearchParams(location.search);
  const managedKind=keys.find(key=>key===params.get('manage_kind'));
  const managedId=params.get('manage_release');
  let managed=managedKind&&uuid(managedId)?{kind:managedKind,id:managedId}:null;
  const all=document.createElement('button');all.textContent='Back to all releases';
  all.type='button';all.className=refresh.className;all.hidden=!managed;
  refresh.after(all);
  const clearManaged=()=>{
    if(!managed)return;
    managed=null;all.hidden=true;
    const url=new URL(location.href);url.searchParams.delete('manage_kind');url.searchParams.delete('manage_release');
    history.replaceState({},'',url);
  };
  const clearCopy = () => { copyBox.hidden = true; copyInput.value = ''; };
  let page = 0, hasMore = false, request: AbortController | undefined;
  let writing = false;
  let openEditor: {form: HTMLFormElement; toggle: HTMLButtonElement} | undefined;
  const closeEditor = () => {
    if (!openEditor) return;
    openEditor.toggle.setAttribute('aria-expanded','false');
    openEditor.form.remove(); openEditor = undefined;
  };
  const active = () => current() && !signal.aborted && !panel.hidden;
  let featuredSelection: string | null | undefined;
  const featuredControls = document.createElement('section');
  featuredControls.className = 'release-feature-controls';
  featuredControls.setAttribute('aria-label','Featured Release');
  featuredControls.hidden = true;
  listing.before(featuredControls);
  const abort = () => {request?.abort(); closeEditor(); clearCopy(); featuredControls.hidden = true; featuredSelection = undefined; listing.replaceChildren();};
  signal.addEventListener('abort', abort, {once:true});
  const node = <K extends keyof HTMLElementTagNameMap>(tag: K, value: string, className?: string) => {
    const el = document.createElement(tag);
    el.textContent = value;
    if (className) el.className = className;
    return el;
  };
  function featureState(value: unknown): string | null | undefined {
    if (!value || typeof value !== 'object' || !('upload_id' in value)) return;
    return value.upload_id === null || uuid(value.upload_id) ? value.upload_id : undefined;
  }

  async function setFeatured(id: string | null, releases: Release[], canEdit: boolean, action: HTMLButtonElement) {
    if (!active() || writing || featuredSelection === undefined || !action.isConnected) return;
    if (openEditor) {notice.textContent = 'Save or cancel your open edit first.';return;}
    writing = true;
    action.setAttribute('aria-busy','true');
    const controls = [filter,refresh,previous,next];
    const disabled = controls.map(c=>c.disabled);
    controls.forEach(c=>{c.disabled=true;});
    notice.textContent = 'Saving Featured Release…';
    try {
      const {data,error} = await client.rpc('rb_set_featured_release', {p_upload_id:id,p_expected_upload_id:featuredSelection});
      if (!active() || !action.isConnected) return;
      if (error?.code === '40001') {notice.textContent = 'Your pick changed somewhere else. Refresh before trying again.';return;}
      if (error?.code === '42501') {notice.textContent = 'This release is no longer eligible. Refresh to check its status.';return;}
      if (error || featureState(data) !== id) throw new Error('Unconfirmed feature change');
      featuredSelection = id;
      render(releases,canEdit,undefined,id ?? undefined);
      if (!id) featuredControls.focus({preventScroll:true});
      notice.textContent = id ? 'Featured Release saved. It appears only on your Public profile.' : 'Featured Release removed. The release is still published.';
    } catch {
      if (active() && action.isConnected) notice.textContent = 'Couldn’t confirm the change. Refresh to see what was saved.';
    } finally {
      writing = false;
      action.removeAttribute('aria-busy');
      if (active()) controls.forEach((c,index)=>{c.disabled=disabled[index]??false;});
    }
  }

  let canPublish = false;
  async function changePublication(item: Release, control: HTMLButtonElement) {
    if (!canPublish || !active() || writing || !control.isConnected) return;
    const {row,status} = item;
    const releaseId = row.published_record?.id;
    if (!uuid(releaseId) || (status !== 'published' && status !== 'unpublished')) return;
    if (openEditor) { notice.textContent = 'Save or cancel your open edit first.'; return; }
    const publish = status === 'unpublished';
    const prompt = publish
      ? 'Republish this release? The same playback link will work again.'
      : 'Unpublish this release? It will be removed from public playback in Rich Bizness and its share link will stop playing it. The upload is kept so you can republish. Direct file URLs and downloaded copies are not revoked.';
    if (!window.confirm(prompt)) return;
    writing = true; clearCopy();
    const controls = [control,filter,refresh,previous,next];
    const disabled = controls.map(el=>el.disabled);
    controls.forEach(el=>{el.disabled=true;});
    notice.textContent = publish ? 'Republishing…' : 'Unpublishing…';
    let message: string | undefined;
    try {
      const {data,error} = await client.rpc('rb_set_release_publication_v1',{
        p_upload_id:row.id,p_release_id:releaseId,p_publish:publish
      });
      if (!active()) return;
      if (error?.code === '42501') {
        notice.textContent = 'This release can’t be changed from this account or its status changed. Refresh My Releases.';
        return;
      }
      const result = data as {upload_id?: unknown; release_id?: unknown; published?: unknown} | null;
      if (error || result?.upload_id !== row.id || result.release_id !== releaseId || result.published !== publish)
        throw new Error('Publication change was not confirmed');
      message = publish ? 'Republished. Your original playback link works again.' : 'Unpublished from Rich Bizness. Your upload is kept and can be republished.';
    } catch {
      if (active()) notice.textContent = 'Couldn’t confirm the change. Refresh to see the current status.';
    } finally {
      writing = false;
      if (active()) controls.forEach((el,index)=>{el.disabled=disabled[index]??false;});
    }
    if (message && active()) await load(message,row.id);
  }

  function render(releases: Release[], canEdit: boolean, focusId?: string, focusFeatureId?: string) {
    featuredControls.hidden = featuredSelection === undefined;
    featuredControls.tabIndex = -1;
    featuredControls.replaceChildren();
    if (featuredSelection !== undefined) {
      featuredControls.append(node('h3','Featured Release'),
        node('p',featuredSelection ? 'One release is pinned. It appears only on your Public profile while it stays published.' :
          'Pick one published release below to put a Play link on your Public profile.'));
      if (featuredSelection) {
        const remove = node('button','Remove featured release');
        remove.type = 'button';
        remove.addEventListener('click',()=>void setFeatured(null,releases,canEdit,remove),{signal});
        featuredControls.append(remove);
      }
    }

    closeEditor();
    let focus: HTMLButtonElement | undefined;
    const fragment = document.createDocumentFragment();
    for (const {row,kind,status,target,details} of releases) {
      const card = node('article','','release-card');
      card.dataset.releaseState = status;
      const icon = node('span',kinds[kind].icon,'release-icon');
      icon.setAttribute('aria-hidden','true');
      const body = node('div','','release-body');
      const title = (details?.title ?? row.title)?.trim() || 'Untitled release';
      const date = new Date(row.created_at);
      body.append(node('p',kinds[kind].label + (Number.isFinite(date.getTime()) ? ' · '+date.toLocaleDateString() : ''),'release-meta'),
        node('h3',title),node('span',status === 'published' ? 'Published' : status === 'unpublished' ? 'Unpublished' : status === 'unknown' ? 'Status unavailable' : 'Playback unavailable','release-state'));
      card.append(icon,body);
      if (target) {
        const actions = node('div','','release-actions');
        const play = node('a','▶ Play'); play.href = target; play.setAttribute('aria-label','Play '+title);
        const copy = node('button','Copy link'); copy.type = 'button'; copy.setAttribute('aria-label','Copy link for '+title);
        const share = node('button','Share link'); share.type = 'button'; share.setAttribute('aria-label','Share link for '+title);
        const available = () => active() && card.isConnected;
        const copyLink = async (url: string) => {
          const copied = await copyReleaseUrl(url);
          if (!available()) return;
          if (copied) notice.textContent = 'Link copied for '+title+'.';
          else {
            copyBox.hidden = false; copyInput.value = url; copyInput.focus(); copyInput.select();
            notice.textContent = 'Copy the selected playback link below.';
          }
        };
        copy.addEventListener('click',()=>{
          if (!available()) return;
          clearCopy();
          void copyLink(releaseSharePayload(target,title).url);
        });
        share.addEventListener('click',async()=>{
          if (!available() || share.getAttribute('aria-disabled') === 'true') return;
          clearCopy();
          share.setAttribute('aria-disabled','true');
          const payload = releaseSharePayload(target,title);
          try {
            const result = await openReleaseShare(payload);
            if (result === 'unavailable' && available()) await copyLink(payload.url);
          } finally {
            share.removeAttribute('aria-disabled');
          }
        });
        actions.append(play,share,copy);
        if (featuredSelection !== undefined) {
          const selected = featuredSelection === row.id;
          const feature = node('button',selected ? 'Featured on Profile' : 'Feature on Profile','release-feature-pick');
          feature.type = 'button';
          feature.setAttribute('aria-label',(selected ? 'Featured on Profile: ' : 'Feature on Profile: ')+title);
          feature.setAttribute('aria-pressed',String(selected));
          feature.setAttribute('aria-disabled',String(selected));
          if (row.id === focusFeatureId) focus = feature;
          feature.addEventListener('click',()=>{if (!selected) void setFeatured(row.id,releases,canEdit,feature);},{signal});
          actions.append(feature);
        }
        const releaseId = row.published_record?.id;
        if (canEdit && details && uuid(releaseId)) {
          const edit = node('button','Edit details'); edit.type = 'button';
          edit.setAttribute('aria-label','Edit details for '+title);
          edit.setAttribute('aria-expanded','false');
          if (row.id === focusId) focus = edit;
          edit.addEventListener('click',()=>{
            if (!active() || writing) return;
            const wasOpen = openEditor?.toggle === edit;
            closeEditor();
            if (wasOpen) { edit.focus(); return; }
            const form = node('form','','release-edit');
            form.id = 'release-edit-'+row.id;
            form.setAttribute('aria-label','Edit details for '+title);
            edit.setAttribute('aria-controls',form.id);
            edit.setAttribute('aria-expanded','true');
            const titleLabel = node('label','Title');
            const titleField = node('input','');
            titleField.required = true; titleField.maxLength = 120; titleField.value = details.title ?? '';
            titleLabel.append(titleField);
            const textLabel = node('label','Description');
            const text = node('textarea','');
            text.rows = 4; text.maxLength = 1000; text.value = details.description ?? '';
            textLabel.append(text);
            const help = node('p','Changes the public text only. Your file and playback link stay the same.');
            const feedback = node('p','','release-edit-feedback'); feedback.setAttribute('role','status');
            const buttons = node('div','','release-edit-buttons');
            const save = node('button','Save details'); save.type = 'submit';
            const cancel = node('button','Cancel'); cancel.type = 'button';
            cancel.addEventListener('click',()=>{closeEditor(); edit.focus();});
            buttons.append(save,cancel); form.append(help,titleLabel,textLabel,feedback,buttons); card.append(form);
            openEditor = {form,toggle:edit}; titleField.focus();
            form.addEventListener('submit',async event=>{
              event.preventDefault();
              if (!active() || !form.isConnected || writing) return;
              const updatedTitle = titleField.value.trim(), updatedText = text.value.trim() || null;
              if (!updatedTitle) {feedback.textContent='Enter a title.'; titleField.focus(); return;}
              if (updatedTitle.length > 120 || (updatedText?.length ?? 0) > 1000) {feedback.textContent='Shorten the title or description before saving.'; return;}
              if (updatedTitle === details.title && updatedText === details.description && row.title === updatedTitle) {
                closeEditor(); edit.focus(); notice.textContent = 'No changes to save.'; return;
              }
              const controls = [titleField,text,save,cancel,filter,refresh,previous,next];
              const disabled = controls.map(control=>control.disabled);
              writing = true;
              controls.forEach(control=>{control.disabled=true;});
              feedback.textContent = 'Saving details…';
              try {
                const {data,error} = await client.rpc('rb_edit_release_details_v1',{
                  p_upload_id:row.id,p_release_id:releaseId,
                  p_expected_title:details.title,p_expected_description:details.description,
                  p_title:updatedTitle,p_description:updatedText
                });
                if (!active() || !form.isConnected) return;
                if (error?.code === '40001') { feedback.textContent='Details changed somewhere else. Copy any unsaved text, then refresh to get the latest version.'; return; }
                if (error?.code === '42501') { feedback.textContent='This release is no longer editable. Refresh My Releases to check its status.'; return; }
                const saved = data as {upload_id?: unknown; release_id?: unknown; title?: unknown; description?: unknown} | null;
                if (error || saved?.upload_id !== row.id || saved.release_id !== releaseId
                  || saved.title !== updatedTitle || saved.description !== updatedText) throw new Error('Unconfirmed edit');
                row.title = details.title = updatedTitle; details.description = updatedText;
                render(releases,canEdit,row.id); notice.textContent = 'Details saved. Your playback link is unchanged.';
              } catch {
                if (active() && form.isConnected) feedback.textContent = 'Couldn’t confirm the save. Your text is still here. Try again or refresh to see what was saved.';
              } finally {
                writing = false;
                if (active()) controls.forEach((control,index)=>{control.disabled=disabled[index]??false;});
              }
            });
          },{signal});
          actions.append(edit);
        }
        card.append(actions);
      }
      if (canPublish && (status === 'published' || status === 'unpublished')) {
        const change = node('button',status === 'published' ? 'Unpublish' : 'Republish');
        change.type = 'button'; change.dataset.releasePublication = row.id;
        change.setAttribute('aria-label', change.textContent + ' ' + title);
        change.addEventListener('click',()=>void changePublication({row,kind,status},change),{signal});
        const controls = card.querySelector('.release-actions') ?? node('div','','release-actions');
        controls.append(change);
        if (controls.parentElement !== card) card.append(controls);
      }
      fragment.append(card);
    }
    listing.replaceChildren(fragment);
    focus?.focus({preventScroll:true});
  }

  async function load(afterWrite?: string, focusPublication?: string) {
    if (!active() || writing) return;
    request?.abort();
    const run = new AbortController(); request = run;
    const valid = () => request === run && !run.signal.aborted && active();
    const exact=managed;
    const requestedKind = exact?.kind??keys.find(key => key === filter.value);
    const selectedKinds = requestedKind ? [requestedKind] : keys;
    const routes = selectedKinds.flatMap(key => [...kinds[key].routes]);
    closeEditor(); clearCopy(); featuredControls.hidden = true; featuredSelection = undefined; listing.replaceChildren(); notice.textContent = 'Loading your releases…';
    listing.setAttribute('aria-busy','true');
    refresh.disabled = previous.disabled = next.disabled = true;
    hasMore = false;
    try {
      const featured = Promise.resolve().then(()=>client.rpc('rb_my_featured_release',{}).abortSignal(run.signal))
        .then(({data,error})=>error ? undefined : featureState(data)).catch(()=>undefined);
      const capability = Promise.resolve().then(()=>client.rpc('rb_release_edit_capability_v1',{})).then(({data,error})=>!error && data===true).catch(()=>false);
      const publication = Promise.resolve().then(()=>client.rpc('rb_release_publication_capability_v1',{}))
        .then(({data,error})=>!error && data===true).catch(()=>false);
      let historyQuery=client.from('uploads').select('id,user_id,route_key,title,created_at,visibility,published_record,metadata')
        .eq('user_id',user).eq('metadata->>publisher','creator-media-v1').in('route_key',routes)
        .order('created_at',{ascending:false}).order('id',{ascending:false});
      if(exact)historyQuery=historyQuery.eq('published_record->>table',kinds[exact.kind].table)
        .eq('published_record->>id',exact.id).eq('published_record->>status','published');
      const {data,error}=await historyQuery.range(exact?0:page*pageSize,exact?1:(page+1)*pageSize).abortSignal(run.signal);
      if (!valid()) return;
      if (error || !Array.isArray(data)) throw new Error('Release history unavailable');
      const rows = (data as Upload[]).filter(row => row.user_id === user && uuid(row.id)
        && (!exact||(row.published_record?.table===kinds[exact.kind].table&&row.published_record?.id===exact.id)));
      if(exact&&rows.length!==1){notice.textContent="This release isn’t available to manage from this account.";return;}
      hasMore = !exact&&data.length > pageSize;
      const releases: Release[] = rows.slice(0,pageSize).flatMap(row => {
        const kind = selectedKinds.find(key => (kinds[key].routes as readonly string[]).includes(row.route_key));
        return kind ? [{row,kind,status:row.visibility === 'private' && row.metadata?.rb_unpublished_v1 === true
          && row.published_record?.table === kinds[kind].table && releasePlaybackLink(row.published_record)
          ? 'unpublished' : 'unavailable'}] : [];
      });
      // Verify the current catalog entry before offering a public link. A receipt
      // is historical: deleting or unpublishing media must not leave a Play action.
      await Promise.all(selectedKinds.map(async kind => {
        const table = kinds[kind].table;
        const eligible = releases.filter(({row,kind:key}) => key === kind && row.visibility === 'public'
          && row.published_record?.table === table && releasePlaybackLink(row.published_record));
        if (!eligible.length) return;
        try {
          let query = client.from(table).select(kind === 'radio' ? 'id,user_id,metadata,station_name,description' : kind === 'gaming' ? 'id,user_id,metadata,title,caption' : 'id,user_id,metadata,title,description')
            .eq('user_id',user).in('id',eligible.map(({row})=>row.published_record!.id as string));
          if (kind === 'music' || kind === 'podcast') query = query.eq('visibility','public').eq('is_published',true);
          if (kind === 'radio') query = query.eq('is_public',true).eq('is_live',false).eq('metadata->>recorded_show','true');
          const live = await query.abortSignal(run.signal);
          if (live.error || !Array.isArray(live.data)) throw new Error('Playback status unavailable');
          for (const item of eligible) {
            const match = live.data.find(record => record.id === item.row.published_record?.id && record.user_id === user
              && record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
              && record.metadata.upload_id === item.row.id);
            if (match) {
              item.status = 'published'; item.target = releasePlaybackLink(item.row.published_record!)?.href;
              const fields = match as {title?: unknown; station_name?: unknown; description?: unknown; caption?: unknown};
              const title = kind === 'radio' ? fields.station_name : fields.title;
              const description = kind === 'gaming' ? fields.caption : fields.description;
              if ((title === null || typeof title === 'string') && (description === null || typeof description === 'string'))
                item.details = {title,description};
            }
          }
        } catch {
          for (const item of eligible) item.status = 'unknown';
        }
      }));
      const [canEdit,pick,publicationEnabled] = await Promise.all([capability,featured,publication]);
      if (!valid()) return;
      featuredSelection = pick; canPublish = publicationEnabled;
      render(releases,canEdit);
      if(afterWrite && focusPublication){
        listing.querySelector<HTMLButtonElement>('button[data-release-publication="'+focusPublication+'"]')?.focus({preventScroll:true});
        notice.textContent=afterWrite;return;
      }
      if(exact){
        const editor=listing.querySelector<HTMLButtonElement>('button[aria-label^="Edit details for "]');
        notice.textContent=editor?'Editing this release. Nothing changes until you save.':releases.some(item=>item.status==='unpublished')
          ? 'This release is unpublished. Republish when you’re ready.' : 'Editing isn’t available for this release right now.';
        editor?.click();return;
      }
      notice.textContent = releases.length ? (page ? 'Page '+(page+1)+' · Newest first' : 'Newest first') :
        page ? 'No more releases on this page. Go back or refresh.' :
          requestedKind ? 'No '+kinds[requestedKind].label.toLowerCase()+' releases here yet.' : 'No releases yet. Music, podcasts, recorded radio and gameplay clips published through Upload will appear here.';
    } catch {
      if (valid()) notice.textContent = afterWrite ? afterWrite+' Refresh to reload the list.' : 'Couldn’t load your releases. Try Refresh.';
    } finally {
      if (valid()) {
        listing.setAttribute('aria-busy','false');
        refresh.disabled = false; previous.disabled = page === 0; next.disabled = !hasMore;
      }
    }
  }
  all.addEventListener('click',()=>{clearManaged();filter.value='';page=0;void load();},{signal});
  filter.addEventListener('change',()=>{clearManaged();page=0; void load();},{signal});
  refresh.addEventListener('click',()=>{page=0; void load();},{signal});
  previous.addEventListener('click',()=>{if (page>0) {page--; void load();}},{signal});
  next.addEventListener('click',()=>{if (hasMore) {page++; void load();}},{signal});
  panel.querySelector('#releaseCopyClose')!.addEventListener('click',clearCopy,{signal});
  return {open:()=>{page=0;void load();},close:abort};
}
