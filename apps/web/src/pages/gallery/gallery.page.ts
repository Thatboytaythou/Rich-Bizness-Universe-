import {mountFeedCommentControls} from '../../core/media/feed-comment-controls';
import {canEditPost,createPostEditor} from '../../core/media/edit-post';
import {originals} from './originals';
import '../../styles/districts.css';
import {browserSessionId} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../../styles/deep-sections.css';
import './gallery.css';
import {clearGalleryVisual,setGalleryVisual,reconcileGalleryGrid,reconcileGalleryComments} from './gallery.media';

type Row=Record<string,any>;
type Snapshot={rows?:Row[];comments?:Row[];liked?:boolean;saved?:boolean;metrics?:Row};
type Channel=ReturnType<typeof supabase.channel>;
type CleanupHost=Window & { __rbPageCleanup?: (()=>void|Promise<void>)|null };
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const safe=(v:unknown)=>{if(typeof v!=='string'||!v.trim())return '';try{const u=new URL(String(v||''),location.origin);return['http:','https:'].includes(u.protocol)?u.href:'';}catch{return'';}};
const media=(r:Row)=>safe(r.media_url||r.file_url||r.thumbnail_url||r.cover_url);
const galleryId=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
async function readPublicVisual(id:string):Promise<Row|null>{
 const {data,error}=await supabase.from('feed_posts')
  .select('id,user_id,display_name,username,title,body,media_url,file_url,thumbnail_url,cover_url,media_type,post_type,like_count,comment_count,view_count,is_featured,created_at,section,visibility,moderation_state')
  .eq('id',id).eq('section','gallery').eq('visibility','public')
  .or('moderation_state.is.null,moderation_state.in.(clear,approved)').maybeSingle();
 if(error)throw error;
 const row=data as Row|null;
 return row?.id===id&&row.section==='gallery'&&row.visibility==='public'&&
  (row.moderation_state==null||row.moderation_state==='clear'||row.moderation_state==='approved')&&media(row)?row:null;
}
const video=(r:Row)=>String(r.media_type||'').startsWith('video')||r.post_type==='video';
const ago=(v:unknown)=>{const s=Math.max(1,Math.floor((Date.now()-new Date(String(v||0)).getTime())/1000));return s<60?`${s}s`:s<3600?`${Math.floor(s/60)}m`:s<86400?`${Math.floor(s/3600)}h`:`${Math.floor(s/86400)}d`;};

export async function mount():Promise<void>{
 const root=document.querySelector<HTMLElement>('#app');if(!root)throw new Error('Missing #app');
 const mountEpoch=root.dataset.pageEpoch??'';
 let destroyed=false,requestEpoch=0;
 const identity=bindSectionIdentity(root);
 const isCurrent=()=>identity.current()&&!destroyed&&root.dataset.pageEpoch===mountEpoch&&root.dataset.pageOwner==='rich-bizness-gallery-v3';
 const userId=getAuthSnapshot().user?.id??null;
 root.innerHTML=`<main class="deep-shell gallery-universe"><div class="gallery-gridlines" aria-hidden="true"></div><div class="deep-wrap"><header class="deep-top"><a href="/portal.html">←</a><div><p>RICH BIZNESS VISUAL DISTRICT</p><h1>Gallery</h1></div><span class="deep-live">REALTIME</span></header><section class="deep-hero gallery-hero"><div class="gallery-hero-copy"><small>RICH GALLERY</small><h2>Through <em>your lens.</em></h2><p>Explore the community’s photos, films and original art.</p><div class="deep-actions"><a class="deep-btn primary" href="/upload.html?route=gallery">DROP VISUAL</a><a class="deep-btn" href="/search.html?category=gallery">DISCOVER</a><a class="deep-btn" href="/feed.html?section=gallery">OPEN FEED</a><a class="deep-btn" href="/watch.html?source=gallery">WATCH</a></div></div></section><details class="rb-collection" id="originals"><summary>Rich Bizness Originals <span>${originals.length} artworks</span></summary>
 <div class="rb-prints">${originals.map((art,i)=>`<button type="button" data-print="${i}"><img loading="lazy" decoding="async" src="${art.url}" alt=""><span>${art.title}</span></button>`).join('')}</div></details>
 <dialog id="rb-print" aria-labelledby="rb-caption"><form method="dialog"><button aria-label="Close artwork">×</button></form><img alt=""><div><button type="button" aria-label="Previous artwork">←</button><strong id="rb-caption" aria-live="polite"></strong><button type="button" aria-label="Next artwork">→</button></div></dialog>
 <section id="sharedVisualNotice" class="deep-card" aria-label="Shared Gallery item" hidden><p id="sharedVisualStatus" role="status"></p><button type="button" id="retrySharedVisual" class="deep-btn" hidden>Retry shared visual</button></section><nav id="tabs" class="deep-tabs"></nav><section id="stats" class="deep-stats"></section><section id="grid" class="deep-grid gallery-grid"></section><p id="status" class="deep-status" role="status"></p></div><div id="viewer" class="gallery-lightbox" hidden><article class="gallery-lightbox-card"><button id="closeViewer" class="gallery-lightbox-close" aria-label="Close visual">×</button><button id="prevViewer" class="gallery-lightbox-nav gallery-lightbox-prev" aria-label="Previous visual">‹</button><button id="nextViewer" class="gallery-lightbox-nav gallery-lightbox-next" aria-label="Next visual">›</button><div class="gallery-lightbox-layout"><div id="viewerMedia" class="gallery-lightbox-media"></div><aside class="gallery-lightbox-side"><div class="gallery-lightbox-copy"><span id="viewerType" class="gallery-viewer-type"></span><h2 id="viewerTitle"></h2><p id="viewerCreator"></p><p id="viewerCaption" aria-live="polite" hidden></p><div id="viewerMeta" class="gallery-lightbox-meta"></div><div class="gallery-viewer-actions"><button id="viewerLike" class="deep-btn"></button><button id="viewerSave" class="deep-btn"></button><button type="button" id="viewerEdit" class="deep-btn rb-gallery-editor-trigger" hidden>Edit caption</button><a id="viewerProfile" class="deep-btn">CREATOR</a></div></div><div id="comments" class="gallery-comments"></div><form id="commentForm" class="gallery-comment-form"><input id="commentInput" maxlength="2000" placeholder="Add to the visual conversation..."><button class="deep-btn primary">POST</button></form></aside></div></article></div></main>`;
 const q=<T extends Element>(s:string)=>root.querySelector<T>(s)!;
 const book=q<HTMLDetailsElement>('#originals');
 const print=q<HTMLDialogElement>('#rb-print');
 let currentPrint=0;
 function showPrint(i:number){
   currentPrint=(i+originals.length)%originals.length;
   const art=originals[currentPrint]!;
   q<HTMLImageElement>('#rb-print img').src=art.url;
   q<HTMLElement>('#rb-caption').textContent=art.title;
   if(!print.open)print.showModal();
 }
 book.querySelectorAll<HTMLButtonElement>('[data-print]').forEach((button,i)=>button.onclick=()=>showPrint(i));
 q<HTMLButtonElement>('#rb-print div button:first-child').onclick=()=>showPrint(currentPrint-1);
 q<HTMLButtonElement>('#rb-print div button:last-child').onclick=()=>showPrint(currentPrint+1);
 print.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();showPrint(currentPrint+(e.key==='ArrowLeft'?-1:1));}};
 if(location.hash==='#originals'){book.open=true;requestAnimationFrame(()=>book.scrollIntoView());}
 const tabs=q<HTMLElement>('#tabs'),stats=q<HTMLElement>('#stats'),grid=q<HTMLElement>('#grid'),status=q<HTMLElement>('#status'),viewer=q<HTMLElement>('#viewer'),viewerMedia=q<HTMLElement>('#viewerMedia'),viewerTitle=q<HTMLElement>('#viewerTitle'),viewerCreator=q<HTMLElement>('#viewerCreator'),viewerType=q<HTMLElement>('#viewerType'),viewerMeta=q<HTMLElement>('#viewerMeta'),comments=q<HTMLElement>('#comments'),form=q<HTMLFormElement>('#commentForm'),input=q<HTMLInputElement>('#commentInput');
 const params=new URLSearchParams(location.search);
 const requested=params.get('id');
 const entryId=galleryId(requested)?requested.toLowerCase():null;
 const shareNotice=q<HTMLElement>('#sharedVisualNotice'),shareStatus=q<HTMLElement>('#sharedVisualStatus');
 const retryShared=q<HTMLButtonElement>('#retrySharedVisual');
 const linkedNotice=(copy:string,retry=false)=>{
  if(!isCurrent())return;
  shareNotice.hidden=!copy;shareStatus.textContent=copy;retryShared.hidden=!retry;
 };
 const unavailableLink='This shared visual isn’t available to view.';
 const linkError='Couldn’t check this shared visual. Try again.';
 if(!userId){
   // Preserve guest Originals browsing. An exact link may open just one public item.
   book.open=true;
   q<HTMLElement>('.deep-live').textContent='ORIGINALS';
   q<HTMLElement>('.deep-actions').innerHTML='<a class="deep-btn primary" data-gallery-login>TAP IN FOR COMMUNITY</a><a class="deep-btn" href="#originals">VIEW ORIGINALS ↓</a>';
   q<HTMLAnchorElement>('[data-gallery-login]').href='/tap-in.html?next='+encodeURIComponent('/gallery.html'+location.search);
   q<HTMLElement>('.gallery-hero-copy p').textContent='Browse Rich Bizness Originals. Tap In for community posts, comments and saved art.';
   tabs.remove();stats.remove();grid.remove();
   const closeShared=()=>{
     viewer.hidden=true;clearGalleryVisual(viewerMedia);document.body.style.overflow='';
   };
   const closeFromGuest=()=>{
     closeShared();linkedNotice('');
     history.replaceState({},'','/gallery.html');
   };
   const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!viewer.hidden&&!print.open)closeFromGuest();};
   const cleanup=()=>{
     if(destroyed)return;
     destroyed=true;identity.dispose();if(print.open)print.close();closeShared();
     window.removeEventListener('keydown',escape);window.removeEventListener('pagehide',cleanup);
   };
   (window as CleanupHost).__rbPageCleanup=cleanup;
   window.addEventListener('pagehide',cleanup,{once:true});
   window.addEventListener('keydown',escape);
   q<HTMLButtonElement>('#closeViewer').onclick=closeFromGuest;
   viewer.onclick=e=>{if(e.target===viewer)closeFromGuest();};
   for(const selector of ['#prevViewer','#nextViewer','.gallery-viewer-actions','#comments','#commentForm'])q(selector).remove();
   const openShared=async()=>{
     if(!isCurrent()||retryShared.disabled)return;
     if(!entryId){linkedNotice(unavailableLink);return;}
     retryShared.disabled=true;linkedNotice('Opening shared visual…');
     try{
       const exact=await readPublicVisual(entryId);
       if(!isCurrent())return;
       if(!exact){linkedNotice(unavailableLink);return;}
       const source=media(exact),motion=video(exact),poster=safe(exact.thumbnail_url||exact.cover_url);
       setGalleryVisual(viewerMedia,JSON.stringify([entryId,motion,source]),motion
         ? `<video src="${esc(source)}"${poster&&poster!==source?` poster="${esc(poster)}"`:''} controls playsinline preload="metadata"></video>`
         : `<img src="${esc(source)}" alt="${esc(exact.title||'Shared Gallery visual')}">`);
       viewerTitle.textContent=exact.title||exact.body||'Shared Gallery visual';
       viewerCreator.textContent=exact.display_name||exact.username||'Rich Creator';
       viewerType.textContent=motion?'SHARED VIDEO':'SHARED VISUAL';
       const caption=q<HTMLElement>('#viewerCaption');
       caption.textContent=exact.title&&exact.body?exact.body:'';caption.hidden=!caption.textContent;
       viewer.hidden=false;document.body.style.overflow='hidden';linkedNotice('');
       q<HTMLButtonElement>('#closeViewer').focus({preventScroll:true});
     }catch{linkedNotice(linkError,true);}
     finally{if(isCurrent())retryShared.disabled=false;}
   };
   retryShared.onclick=()=>void openShared();
   if(params.has('id'))await openShared();
   return;
 }
 let snapshot:Snapshot={},rows:Row[]=[],active:Row|null=null,lane='all',channel:Channel|null=null,commentChannel:Channel|null=null,interactionChannel:Channel|null=null,loading=false,queued=false,timer=0,statusTimer=0;
 const postEditor=createPostEditor(root,supabase,userId,isCurrent);
 const edit=q<HTMLButtonElement>('#viewerEdit'),caption=q<HTMLElement>('#viewerCaption');
 const pending=new Set<string>(),drafts=new Map<string,string>();let conversationEpoch=0;
 const key=(name:string,id:unknown)=>JSON.stringify([name,String(id)]);
 const syncActions=()=>{if(!isCurrent())return;grid.querySelectorAll<HTMLButtonElement>('[data-like]').forEach(b=>b.disabled=pending.has(key('toggle_like',b.dataset.like)));for(const [selector,name] of [['#viewerLike','toggle_like'],['#viewerSave','toggle_save'],['#commentForm button','comment']] as const)q<HTMLButtonElement>(selector).disabled=!active||pending.has(key(name,active.id));};
 const runAction=async(name:string,id:string,payload:Row,success?:(r:Row)=>void)=>{if(!isCurrent()||!auth())return;const k=key(name,id);if(pending.has(k))return;pending.add(k);syncActions();try{const result=await action(name,{...payload,post_id:id});if(!isCurrent())return;success?.(result);await load();}catch(e){setStatus(e instanceof Error?e.message:'Action not confirmed. Check before retrying.',true);}finally{pending.delete(k);syncActions();}};
 input.addEventListener('input',()=>{if(active&&isCurrent()){const id=String(active.id);if(input.value)drafts.set(id,input.value);else drafts.delete(id);}});
 const lanes=[['all','ALL VISUALS'],['image','PHOTOS + ART'],['video','MOTION'],['featured','FEATURED'],['mine','MY DROPS']];
 const setStatus=(m:string,e=false)=>{if(!isCurrent())return;status.textContent=m;status.dataset.error=String(e);window.clearTimeout(statusTimer);statusTimer=window.setTimeout(()=>{if(isCurrent()&&status.textContent===m)status.textContent='';},3000);};
 const auth=()=>{if(userId)return true;location.assign(`/tap-in.html?next=${encodeURIComponent(location.pathname+location.search)}`);return false;};
 const action=async(name:string,payload:Row)=>{const{data,error}=await supabase.rpc('rb_gallery_action',{p_action:name,p_payload:payload});if(error)throw error;return(data??{}) as Row;};
 const visible=()=>rows.filter(r=>lane==='all'||lane==='image'&&!video(r)||lane==='video'&&video(r)||lane==='featured'&&r.is_featured||lane==='mine'&&r.user_id===userId);
 const activeIndex=()=>visible().findIndex(r=>String(r.id)===String(active?.id??''));
 const renderTabs=()=>{if(!isCurrent())return;tabs.innerHTML=lanes.map(([k,l])=>`<button class="deep-tab ${lane===k?'active':''}" data-lane="${k}">${l}</button>`).join('');tabs.querySelectorAll<HTMLButtonElement>('[data-lane]').forEach(b=>b.onclick=()=>{if(!isCurrent())return;if(b.dataset.lane==='mine'&&!auth())return;lane=b.dataset.lane||'all';renderTabs();render();});};
 const commentControls=mountFeedCommentControls(root,comments,supabase,userId,isCurrent,change=>{
  if(!active||active.id!==change.post||viewer.hidden)return;
  requestEpoch++;
  const previous=Array.isArray(snapshot.comments)?snapshot.comments:[];
  snapshot.comments=change.body===null?previous.filter(c=>c.id!==change.id):previous.map(c=>c.id===change.id?{...c,body:change.body}:c);
  if(change.count!==null){
   active={...active,comment_count:change.count};
   rows=rows.map(row=>row.id===change.post?{...row,comment_count:change.count}:row);
   render();renderViewer();
   input.focus({preventScroll:true});
  }else renderComments();
  void load();
 });
 const renderComments=()=>{if(!isCurrent())return;const list=Array.isArray(snapshot.comments)?snapshot.comments:[];reconcileGalleryComments(comments,list.filter(c=>c&&typeof c==='object'&&c.id).map(c=>({id:String(c.id),author:String(c.display_name||c.username||'Rich Member'),age:ago(c.created_at),body:String(c.body??'')})));commentControls.sync(active?.id,list);};
 const renderViewer=()=>{if(!isCurrent()||!active)return;const url=media(active),isVideo=video(active),poster=safe(active.thumbnail_url||active.cover_url);setGalleryVisual(viewerMedia,JSON.stringify([active.id,isVideo,url]),url?(isVideo?`<video src="${esc(url)}" ${poster&&poster!==url?`poster="${esc(poster)}"`:''} controls playsinline preload="metadata"></video>`:`<img src="${esc(url)}" alt="${esc(active.title||'Gallery visual')}">`):'<div class="gallery-viewer-unavailable">VISUAL SOURCE UNAVAILABLE</div>');viewerTitle.textContent=active.title||active.body||'Rich Visual';caption.textContent=active.title&&active.body?active.body:'';caption.hidden=!caption.textContent;edit.hidden=!canEditPost(active,userId);viewerCreator.textContent=active.display_name||active.username||'Rich Creator';viewerType.textContent=isVideo?'MOTION DROP':'VISUAL DROP';viewerMeta.innerHTML=`<span>♥ ${active.like_count??0}</span><span>◌ ${active.comment_count??0}</span><span>◉ ${active.view_count??0}</span><span>${active.is_featured?'FEATURED':'ORIGINAL'}</span>`;q<HTMLButtonElement>('#viewerLike').textContent=snapshot.liked?'♥ LIKED':'♡ LIKE';q<HTMLButtonElement>('#viewerLike').classList.toggle('active',Boolean(snapshot.liked));q<HTMLButtonElement>('#viewerSave').textContent=snapshot.saved?'✓ SAVED':'+ SAVE';q<HTMLButtonElement>('#viewerSave').classList.toggle('active',Boolean(snapshot.saved));q<HTMLAnchorElement>('#viewerProfile').href=`/profile.html?id=${encodeURIComponent(active.user_id)}`;const list=visible(),single=list.length<2;q<HTMLButtonElement>('#prevViewer').disabled=single;q<HTMLButtonElement>('#nextViewer').disabled=single;renderComments();syncActions();};
 const render=()=>{if(!isCurrent())return;const m=snapshot.metrics??{};stats.innerHTML=`<article><small>VISUAL DROPS</small><strong>${Number(m.visuals??rows.length).toLocaleString()}</strong></article><article><small>CREATORS</small><strong>${Number(m.creators??0).toLocaleString()}</strong></article><article><small>LIKES</small><strong>${Number(m.likes??0).toLocaleString()}</strong></article><article><small>VIEWS</small><strong>${Number(m.views??0).toLocaleString()}</strong></article>`;const list=visible();const markup=list.map(r=>{const url=media(r),poster=safe(r.thumbnail_url||r.cover_url),thumbnail=video(r)?(poster&&poster!==url?poster:''):url;return`<article class="deep-card gallery-card ${r.is_featured?'featured':''}" data-visual-id="${esc(r.id)}"><div class="deep-card-media" data-visual-key="${esc(JSON.stringify([r.id,url,thumbnail,video(r),r.post_type,r.media_type]))}">${thumbnail?`<img src="${esc(thumbnail)}" alt="${esc(r.title||'Gallery visual')}" loading="lazy" decoding="async">`:`<div class="gallery-media-empty">${video(r)?'▶ MOTION DROP':'RICH VISUAL'}</div>`}<span>${esc((r.post_type||r.media_type||'VISUAL').toUpperCase())}</span>${url?`<button class="gallery-open" data-open="${esc(r.id)}" aria-label="Open visual">↗</button>`:''}</div><div class="deep-card-body"><h3>${esc(r.title||r.body||'Rich Visual')}</h3><p>${esc(r.display_name||r.username||'Rich Creator')}</p><div class="deep-card-meta"><span>♥ ${r.like_count??0} · ◌ ${r.comment_count??0}</span><span>◉ ${r.view_count??0}</span></div><div class="deep-card-actions"><a href="/profile.html?id=${encodeURIComponent(r.user_id)}">CREATOR</a><button data-like="${esc(r.id)}">LIKE</button><button data-open="${esc(r.id)}">VIEW</button></div></div></article>`;}).join('');reconcileGalleryGrid(grid,markup);if(!list.length)grid.innerHTML='<div class="deep-empty">No visuals in this lane yet.</div>';grid.querySelectorAll<HTMLButtonElement>('[data-open]').forEach(b=>b.onclick=()=>{const r=rows.find(x=>String(x.id)===String(b.dataset.open));if(r)void open(r);});grid.querySelectorAll<HTMLButtonElement>('[data-like]').forEach(b=>b.onclick=()=>void runAction('toggle_like',String(b.dataset.like),{}));syncActions();};
 const load=async(activeId:string|null=active?.id??null)=>{
  if(!isCurrent())return false;
  if(loading){queued=true;return false;}
  loading=true;const epoch=++requestEpoch;
  try{
   const {data,error}=await supabase.rpc('rb_gallery_snapshot',{p_active_id:activeId,p_limit:160});
   if(error)throw error;
   if(!isCurrent()||epoch!==requestEpoch)return false;
   const next=(data??{}) as Snapshot;
   if(!Array.isArray(next.rows))throw Error('Gallery sync unavailable; previous visuals retained.');
   const catalog=next.rows.filter(r=>r&&typeof r==='object'&&r.id);
   let exact=activeId?catalog.find(r=>String(r.id)===activeId):undefined;
   if(!exact&&galleryId(activeId))exact=(await readPublicVisual(activeId.toLowerCase()))??undefined;
   if(!isCurrent()||epoch!==requestEpoch)return false;
   snapshot=next;rows=exact&&!catalog.some(row=>row.id===exact!.id)?[exact,...catalog]:catalog;
   if(activeId&&String(active?.id)===activeId){
    if(!exact){await close();linkedNotice(unavailableLink);}
    else active=exact;
   }
   render();if(active&&!viewer.hidden)renderViewer();
   return true;
  }catch(e){
   if(isCurrent()&&epoch===requestEpoch)setStatus(e instanceof Error?e.message:'Gallery sync failed',true);
   return false;
  }finally{loading=false;if(queued&&isCurrent()){queued=false;void load();}}
 };
 const schedule=()=>{if(!isCurrent())return;if(timer)return;timer=window.setTimeout(()=>{timer=0;if(isCurrent())void load();},180);};
 const replaceComments=async()=>{const revision=++conversationEpoch,selected=active,previous=commentChannel;commentChannel=null;if(previous)await supabase.removeChannel(previous).catch(()=>{});if(revision!==conversationEpoch||!selected||!active||active.id!==selected.id||!isCurrent())return;commentChannel=supabase.channel(`gallery-conversation:${active.id}:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'feed_comments',filter:`post_id=eq.${active.id}`},schedule).subscribe();};
 const open=async(r:Row)=>{if(!isCurrent())return;requestEpoch++;conversationEpoch++;linkedNotice('');active=r;input.value=drafts.get(String(r.id))??'';snapshot.comments=[];snapshot.liked=false;snapshot.saved=false;clearGalleryVisual(viewerMedia);viewer.hidden=false;renderViewer();document.body.style.overflow='hidden';history.replaceState({},'',`/gallery.html?id=${encodeURIComponent(r.id)}`);try{const key=`rb_gallery_session_${r.id}`;const sid=browserSessionId(key,'session');await Promise.allSettled([action('view',{post_id:r.id,session_id:sid}),replaceComments()]);if(isCurrent()&&active?.id===r.id&&!viewer.hidden)await load(r.id);}catch(e){setStatus(e instanceof Error?e.message:'Viewer failed',true);}};
 const move=async(direction:number)=>{if(!isCurrent())return;const list=visible();if(!list.length)return;const current=activeIndex(),next=current<0?0:(current+direction+list.length)%list.length;const mediaNode=viewerMedia.querySelector<HTMLVideoElement>('video');if(mediaNode)mediaNode.pause();const item=list[next];if(item)await open(item);};
 const close=async()=>{if(!isCurrent())return;requestEpoch++;conversationEpoch++;viewer.hidden=true;clearGalleryVisual(viewerMedia);document.body.style.overflow='';active=null;snapshot.comments=[];commentControls.sync(null,[]);const previous=commentChannel;commentChannel=null;if(previous)await supabase.removeChannel(previous).catch(()=>{});if(!isCurrent()||active)return;history.replaceState({},'','/gallery.html');};
 const onKeydown=(e:KeyboardEvent)=>{if(!isCurrent()||viewer.hidden||postEditor.isOpen()||commentControls.isOpen()||e.defaultPrevented)return;if(e.key==='Escape')void close();if(e.key==='ArrowLeft')void move(-1);if(e.key==='ArrowRight')void move(1);};
 q<HTMLButtonElement>('#closeViewer').onclick=()=>void close();q<HTMLButtonElement>('#prevViewer').onclick=()=>void move(-1);q<HTMLButtonElement>('#nextViewer').onclick=()=>void move(1);viewer.onclick=e=>{if(e.target===viewer)void close();};window.addEventListener('keydown',onKeydown);
 edit.onclick=()=>{if(!active||viewer.hidden)return;postEditor.open(active,edit,(id,body)=>{
  requestEpoch++;rows=rows.map(row=>row.id===id?{...row,body}:row);
  if(active?.id===id){active={...active,body};renderViewer();}
  render();setStatus('Caption saved.');void load();
 });};
 q<HTMLButtonElement>('#viewerLike').onclick=()=>{if(active)void runAction('toggle_like',String(active.id),{});};
 q<HTMLButtonElement>('#viewerSave').onclick=()=>{if(!active)return;const id=String(active.id);void runAction('toggle_save',id,{collection_name:'Saved Visuals'},r=>{if(String(active?.id)===id)setStatus(r.saved?'SAVED TO COLLECTION':'REMOVED FROM COLLECTION');});};
 form.onsubmit=e=>{e.preventDefault();if(!active||!isCurrent())return;const id=String(active.id),body=input.value.trim();if(!body)return;void runAction('comment',id,{body},()=>{if(drafts.get(id)?.trim()===body)drafts.delete(id);if(String(active?.id)===id&&input.value.trim()===body)input.value='';});};
 const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')schedule();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
 const cleanup=()=>{if(destroyed)return;destroyed=true;postEditor.destroy();commentControls.destroy();identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);requestEpoch++;window.clearTimeout(timer);window.clearTimeout(statusTimer);document.body.style.overflow='';window.removeEventListener('keydown',onKeydown);root.querySelectorAll<HTMLMediaElement>('video,audio').forEach(m=>{m.pause();m.removeAttribute('src');m.load();});if(channel)void supabase.removeChannel(channel);if(commentChannel)void supabase.removeChannel(commentChannel);if(interactionChannel)void supabase.removeChannel(interactionChannel);const host=window as CleanupHost;if(host.__rbPageCleanup===cleanup)host.__rbPageCleanup=null;window.removeEventListener('pagehide',cleanup);window.removeEventListener('beforeunload',cleanup);};
 (window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',cleanup,{once:true});window.addEventListener('beforeunload',cleanup,{once:true});
 const loadShared=async()=>{
   if(!isCurrent()||retryShared.disabled)return;
   if(!entryId){linkedNotice(unavailableLink);await load();return;}
   retryShared.disabled=true;linkedNotice('Opening shared visual…');
   const ok=await load(entryId);
   if(!isCurrent())return;
   retryShared.disabled=false;
   if(!ok){if(!active)linkedNotice(linkError,true);return;}
   const initial=rows.find(r=>String(r.id)===entryId);
   if(initial&&!active)await open(initial);else if(!active)linkedNotice(unavailableLink);
 };
 retryShared.onclick=()=>void loadShared();
 renderTabs();if(params.has('id'))await loadShared();else await load();
 if(!isCurrent())return;channel=supabase.channel(`gallery-visual-catalog:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'feed_posts',filter:'section=eq.gallery'},schedule).subscribe();interactionChannel=supabase.channel(`gallery-interactions:${userId||'public'}:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'feed_post_likes'},schedule).on('postgres_changes',{event:'*',schema:'public',table:'gallery_saves'},schedule).subscribe();
}
