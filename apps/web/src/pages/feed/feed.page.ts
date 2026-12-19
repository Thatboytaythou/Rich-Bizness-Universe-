import {browserSessionId} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import './feed-universe.css';
import {mountFeedCommentControls} from '../../core/media/feed-comment-controls';
import {canEditPost,createPostEditor} from '../../core/media/edit-post';
import {releasePlaybackLink} from '../../core/media/release-playback';
import {reconcileFeedCards,releaseFeedMedia,makeFeedViewGate} from './feed.reconcile';

type Row=Record<string,any>;
type Channel=ReturnType<typeof supabase.channel>;
type CleanupHost=Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null};
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const safe=(v:unknown)=>{if(typeof v!=='string'||!v.trim())return '';try{const u=new URL(String(v||''),location.origin);return ['http:','https:'].includes(u.protocol)?u.href:'';}catch{return'';}};
const ago=(v:string)=>{const s=Math.max(1,Math.floor((Date.now()-new Date(v).getTime())/1000));if(s<60)return`${s}s`;if(s<3600)return`${Math.floor(s/60)}m`;if(s<86400)return`${Math.floor(s/3600)}h`;return`${Math.floor(s/86400)}d`;};
const lane=(v:string)=>({feed:'FEED',gallery:'GALLERY',watch:'WATCH',music:'MUSIC',podcast:'PODCAST',radio:'RADIO',sports:'SPORTS',gaming:'GAMING',store:'STORE',live:'LIVE',meta:'META'}[v]||String(v||'FEED').toUpperCase());
const uuid=(v:unknown)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v||''));

export async function mount():Promise<void>{
 const root=document.querySelector<HTMLElement>('#app');if(!root)throw new Error('Missing #app');
 const mountEpoch=root.dataset.pageEpoch??'';
 let disposed=false,requestEpoch=0;
 const identity=bindSectionIdentity(root);
 const isCurrent=()=>identity.current()&&!disposed&&root.dataset.pageEpoch===mountEpoch&&root.dataset.pageOwner==='rich-bizness-feed-v3';
 const auth=getAuthSnapshot(),user=auth.user,userId=user?.id??null;const session=browserSessionId('rb_feed_session');
 const params=new URLSearchParams(location.search);let requestedPost=uuid(params.get('post'))?String(params.get('post')):null;
 root.innerHTML=`<main class="feed-shell"><div class="feed-wrap"><header class="feed-top"><a href="/portal.html" aria-label="Back to Portal">←</a><div><small>RICH BIZNESS</small><h1>Rich Feed</h1></div><nav><a href="/search.html">SEARCH</a><a href="/upload.html?route=feed">UPLOAD</a><a href="/profile.html${userId?`?id=${encodeURIComponent(userId)}`:''}">PROFILE</a></nav></header><section class="feed-command"><div><span>COMMUNITY</span><h2>Your world, <em>in motion.</em></h2><p>Catch new posts, live rooms and music from across Rich Bizness.</p></div><div class="feed-command-links"><a href="/live.html">WE LIT 🔥</a><a href="/watch.html">WATCH</a><a href="/messages.html">RICH-DM</a></div></section><section id="feedMetrics" class="feed-metrics"></section><div class="feed-layout"><section class="feed-main"><form id="composer" class="feed-composer"><div class="feed-composer-head"><div class="feed-avatar">${esc(String(user?.user_metadata?.display_name||user?.email||'RB').slice(0,2).toUpperCase())}</div><div><strong>${user?'RICH MEMBER':'PUBLIC VIEWER'}</strong><small>${user?'SERVER IDENTITY ACTIVE':'TAP IN TO POST'}</small></div></div><textarea id="postBody" maxlength="4000" placeholder="Drop something into the universe..." ${user?'':'disabled'}></textarea><div class="feed-composer-meter"><span id="composerCount">0 / 4000</span><span id="composerState">${user?'READY TO DROP':'AUTH REQUIRED'}</span></div><div class="feed-composer-actions"><div><a class="feed-button" href="${user?'/upload.html?route=feed':'/tap-in.html?next=%2Ffeed.html'}">ADD MEDIA</a><select id="postSection" class="feed-button" ${user?'':'disabled'}><option value="feed">FEED</option><option value="gallery">GALLERY</option><option value="watch">WATCH</option><option value="music">MUSIC</option><option value="podcast">PODCAST</option><option value="radio">RADIO</option><option value="sports">SPORTS</option><option value="gaming">GAMING</option><option value="store">STORE</option><option value="live">LIVE</option><option value="meta">META</option></select></div><button id="composerSubmit" class="feed-button primary">${user?'DROP POST':'TAP IN'}</button></div></form><div id="tabs" class="feed-tabs"></div><div style="min-height:44px"><button id="feedRankUpdate" type="button" class="feed-button" style="visibility:hidden" aria-hidden="true">NEW DROPS / RANKING UPDATE</button></div><div id="followingReleases" hidden></div><div id="posts"></div><p id="status" class="feed-status" role="status"></p></section><aside class="feed-side"><section class="feed-side-card"><h3>UNIVERSE LANES</h3>${[['LIVE','/live.html','◉'],['WATCH','/watch.html','▻'],['MUSIC','/music.html','♪'],['PODCAST','/podcast.html','◍'],['RADIO','/radio.html','◉'],['SPORTS','/sports.html','🏆'],['GAMING','/gaming.html','🎮'],['STORE','/store.html','🛒']].map(([n,h,i])=>`<a href="${h}"><span>${n}</span><b>${i}</b></a>`).join('')}</section></aside></div><div id="feedModal" class="feed-modal" hidden><article class="feed-modal-card" role="dialog" aria-modal="true" aria-label="Rich Feed conversation"><button id="feedModalClose" class="feed-modal-close" aria-label="Close conversation">×</button><div id="feedModalPost"></div><section class="feed-comments open"><div id="feedModalComments" class="feed-comment-list"></div><form id="feedModalForm" class="feed-comment-form"><input maxlength="2000" placeholder="Add to the conversation..." ${user?'':'disabled'}><button class="feed-button primary">${user?'POST':'TAP IN'}</button></form></section></article></div></div></main>`;
 const postsEl=root.querySelector<HTMLElement>('#posts')!,tabsEl=root.querySelector<HTMLElement>('#tabs')!,metrics=root.querySelector<HTMLElement>('#feedMetrics')!,status=root.querySelector<HTMLElement>('#status')!,modal=root.querySelector<HTMLElement>('#feedModal')!,modalPost=root.querySelector<HTMLElement>('#feedModalPost')!,modalComments=root.querySelector<HTMLElement>('#feedModalComments')!,modalForm=root.querySelector<HTMLFormElement>('#feedModalForm')!,composer=root.querySelector<HTMLFormElement>('#composer')!,bodyInput=root.querySelector<HTMLTextAreaElement>('#postBody')!,composerCount=root.querySelector<HTMLElement>('#composerCount')!,composerState=root.querySelector<HTMLElement>('#composerState')!,composerSubmit=root.querySelector<HTMLButtonElement>('#composerSubmit')!;
 const postEditor=createPostEditor(root,supabase,userId,isCurrent);
 let posts:Row[]=[],active:Row|null=null,filter=params.get('section')||'all',channels:Channel[]=[],refreshTimer=0,statusTimer=0,loading=false,posting=false,queued=false,commentBusy=false;
 const isFollowing=()=>filter==='following';
 const isDiscover=()=>filter==='discover';
 const isCreatorLane=()=>isFollowing()||isDiscover();
 const laneLoading=()=>isDiscover()?'Finding creators…':isFollowing()?'Loading Following…':'Loading Feed…';
 const releasesEl=root.querySelector<HTMLElement>('#followingReleases')!;
 let releasesMarkup='';
 const renderFollowingReleases=(rows:unknown)=>{
  const cards:string[]=[];const seen=new Set<string>();
  for(const row of Array.isArray(rows)?rows.slice(0,12):[]){
   if(!row||typeof row!=='object'||Array.isArray(row))continue;
   const p=row as Row,id=String(p.profile_id??''),handle=typeof p.username==='string'?p.username.trim().slice(0,80):'';
   const name=(typeof p.display_name==='string'?p.display_name.trim().slice(0,100):'')||handle;
   const play=releasePlaybackLink(p.release,'following');
   const title=typeof p.release?.title==='string'?p.release.title.trim().slice(0,120):'';
   if(!uuid(id)||!handle||!title||!play||seen.has(play.href))continue;
   seen.add(play.href);
   const kind=({music_tracks:'MUSIC',podcast_episodes:'PODCAST',radio_stations:'RADIO',game_clips:'GAMING'} as Record<string,string>)[String(p.release.table)]||'RELEASE';
   cards.push(`<article class="feed-discover-card"><header><span aria-hidden="true">${esc(Array.from(name).slice(0,2).join('').toUpperCase())}</span><div><h3>${esc(title)}</h3><p><a href="/profile.html?id=${encodeURIComponent(id)}">@${esc(handle)}</a></p></div></header><p class="feed-discover-activity"><small>${kind}</small></p><div class="feed-discover-actions"><a class="feed-button primary" href="${esc(play.href)}" aria-label="${esc(play.label+' '+title)}">${esc(play.label)}</a></div></article>`);
  }
  const markup=cards.length?`<section class="feed-discover" aria-labelledby="following-releases-title"><header><small>FROM CREATORS YOU FOLLOW</small><h2 id="following-releases-title">New releases</h2></header><div class="feed-discover-grid following-release-rail" role="region" aria-label="Swipe or scroll through new releases" tabindex="0">${cards.join('')}</div></section>`:'';
  if(markup!==releasesMarkup){releasesMarkup=markup;releasesEl.innerHTML=markup;}
  releasesEl.hidden=!markup;
 };
 let discoveryMarkup='';
 const renderDiscovery=(rows:unknown[])=>{
  const cards:string[]=[];const seen=new Set<string>();
  for(const row of rows.slice(0,12)){
   if(!row||typeof row!=='object'||Array.isArray(row))continue;
   const p=row as Row,id=String(p.profile_id??''),handle=typeof p.username==='string'?p.username.trim().slice(0,80):'';
   if(!uuid(id)||!handle||seen.has(id))continue;
   const name=(typeof p.display_name==='string'?p.display_name.trim().slice(0,100):'')||handle;
   const post=typeof p.post_title==='string'?p.post_title.trim().slice(0,120):'';
   const play=releasePlaybackLink(p.release,'discover');
   const title=play&&typeof p.release?.title==='string'?p.release.title.trim().slice(0,120):'';
   if(!post&&!title)continue;
   seen.add(id);const initials=Array.from(name).slice(0,2).join('').toUpperCase();
   cards.push(`<article class="feed-discover-card"><header><span aria-hidden="true">${esc(initials)}</span><div><h3>${esc(name)}</h3><p>@${esc(handle)}</p></div></header>
    ${post?`<p class="feed-discover-activity"><small>LATEST PUBLIC POST</small>${esc(post)}</p>`:''}
    ${title?`<p class="feed-discover-activity"><small>${p.release_kind==='latest'?'LATEST RELEASE':'FEATURED RELEASE'}</small>${esc(title)}</p>`:''}
    <div class="feed-discover-actions"><a class="feed-button primary" href="/profile.html?id=${encodeURIComponent(id)}" aria-label="Open profile for ${esc(name)}">Open profile</a>${play&&title?`<a class="feed-button" href="${esc(play.href)}" aria-label="${esc(play.label+' '+title)}">${esc(play.label)}</a>`:''}</div>
   </article>`);
  }
  const markup=`<section class="feed-discover" aria-labelledby="feed-discover-title"><header><small>RICH BIZNESS COMMUNITY</small><h2 id="feed-discover-title">Discover Creators</h2><p>Explore public profiles with recent posts or playable releases. Follow from their profile if you like what you see.</p></header>
   ${cards.length?`<div class="feed-discover-grid">${cards.join('')}</div>`:'<div class="feed-empty feed-following-empty"><p>No new creators to show right now.</p><button type="button" class="feed-button" data-discover-for-you>Back to For You</button></div>'}</section>`;
  if(discoveryMarkup===markup && postsEl.querySelector('.feed-discover'))return;
  discoveryMarkup=markup;postsEl.innerHTML=markup;
  const back=postsEl.querySelector<HTMLButtonElement>('[data-discover-for-you]');if(back)back.onclick=()=>switchLane('all');
 };
 const laneMessage=(text:string,retry=false)=>{
  releaseFeedMedia(postsEl);const empty=document.createElement('div');empty.className='feed-empty feed-following-empty';
  empty.setAttribute('role','status');const copy=document.createElement('p');copy.textContent=text;empty.append(copy);
  if(retry){const lane=filter;const button=document.createElement('button');button.type='button';button.className='feed-button';button.textContent='Try again';
   button.onclick=()=>{if(filter!==lane||!isCurrent())return;laneMessage(laneLoading());void load();};empty.append(button);}
  postsEl.replaceChildren(empty);
 };
 let rankPending=false,resetRanking=true;
 const rankButton=root.querySelector<HTMLButtonElement>('#feedRankUpdate')!;
 const showRankUpdate=(pending:boolean)=>{rankPending=pending;rankButton.textContent=isFollowing()?'SHOW NEW POSTS':'NEW DROPS / RANKING UPDATE';rankButton.style.visibility=pending?'visible':'hidden';rankButton.setAttribute('aria-hidden',String(!pending));};
 const reading=()=>!modal.hidden||postsEl.getBoundingClientRect().top<96||Array.from(postsEl.querySelectorAll<HTMLMediaElement>('video,audio')).some(m=>!m.paused&&!m.ended);
 const pendingActions=new Set<string>();const actionKey=(action:string,id:string)=>JSON.stringify([action,id]);
 const msg=(m:string)=>{if(!isCurrent())return;status.textContent=m;window.clearTimeout(statusTimer);statusTimer=window.setTimeout(()=>{if(isCurrent()&&status.textContent===m)status.textContent='';},2800);};const authRequired=()=>{if(userId)return true;location.assign(`/tap-in.html?next=${encodeURIComponent(location.pathname+location.search)}`);return false;};
 const media=(p:Row)=>{const src=safe(p.media_url||p.file_url||p.thumbnail_url||p.cover_url);if(!src)return'';const poster=esc(safe(p.thumbnail_url||p.cover_url));const t=String(p.media_type||p.post_type||'').toLowerCase();const kind=t.includes('video')||/\.(mp4|webm|mov)(\?|$)/i.test(src)?'video':t.includes('audio')||/\.(mp3|m4a|wav|ogg)(\?|$)/i.test(src)?'audio':'image';const content=kind==='video'?`<video class="feed-media" controls playsinline preload="none" ${poster?`poster="${poster}"`:''} src="${esc(src)}"></video>`:kind==='audio'?`<audio class="feed-media" controls preload="none" src="${esc(src)}"></audio>`:`<img class="feed-media" loading="lazy" decoding="async" src="${esc(src)}" alt="${esc(p.title||'Feed media')}">`;return `<div class="feed-media-wrap" data-media-kind="${kind}" data-media-source="${esc(src)}">${content}<div class="feed-media-fallback" role="status" hidden><span>Media unavailable</span><button type="button" data-retry-media>TRY AGAIN</button></div></div>`;};
 const card=(p:Row,compact=false)=>`<article class="feed-card ${p.is_pinned?'pinned':''} ${p.is_featured?'featured':''}" data-post="${esc(p.id)}"><header class="feed-card-head"><img src="${esc(p.avatar_url||'/brand/icons/profile-placeholder.svg')}" alt="" onerror="this.onerror=null;this.src='/brand/icons/profile-placeholder.svg'"><div><a href="/profile.html?id=${encodeURIComponent(p.user_id)}"><strong>${esc(p.display_name||p.username||'Rich Creator')}</strong></a><span>@${esc(p.username||'member')} · ${ago(p.created_at)}${p.rank_title?` · ${esc(p.rank_title)}`:''}</span></div><em>${p.is_pinned?'PINNED':p.is_featured?'FEATURED':esc(lane(p.section))}</em></header><div class="feed-card-copy">${p.title?`<h2>${esc(p.title)}</h2>`:''}${p.body?`<p>${esc(p.body)}</p>`:''}</div>${media(p)}<div class="feed-card-stats"><span>${Number(p.like_count||0).toLocaleString()} likes</span><span>${Number(p.comment_count||0).toLocaleString()} comments</span><span>${Number(p.repost_count||0).toLocaleString()} reposts</span><span>${Number(p.view_count||0).toLocaleString()} views</span></div>${compact?(canEditPost(p,userId)?'<div class="feed-card-actions"><button type="button" data-edit-post>Edit post</button></div>':''):`<div class="feed-card-actions"><button data-action="toggle_like" class="${p.liked?'active':''}">${p.liked?'♥ LIKED':'♡ LIKE'}</button><button data-comments>◌ COMMENT</button><button data-action="toggle_repost" class="${p.reposted?'active':''}">${p.reposted?'↻ REPOSTED':'↻ REPOST'}</button><button data-action="toggle_save" class="${p.saved?'active':''}">${p.saved?'◆ SAVED':'◇ SAVE'}</button><button data-follow class="${p.following?'active':''}" ${String(p.user_id)===String(userId)?'disabled':''}>${String(p.user_id)===String(userId)?'YOU':p.following?'✓ FOLLOWING':'+ FOLLOW'}</button><a href="/messages.html?share=${encodeURIComponent(p.id)}">✦ SHARE</a>${canEditPost(p,userId)?'<button type="button" data-edit-post>Edit post</button>':''}${String(p.user_id)===String(userId)?'<button type="button" data-delete-post>Delete post</button>':''}</div>`}</article>`;
 const admitView=makeFeedViewGate(),boundMedia=new WeakSet<HTMLMediaElement|HTMLImageElement>();
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{if(!isCurrent())return;for(const e of es){if(e.isIntersecting&&e.intersectionRatio>=.55){const id=(e.target as HTMLElement).dataset.post;if(id&&admitView(id))void act('view',id);observer?.unobserve(e.target);}}},{threshold:[.55]}):null;
 const observePosts=()=>{if(!isCurrent())return;observer?.disconnect();postsEl.querySelectorAll<HTMLElement>('[data-post]').forEach(n=>observer?.observe(n));};
 const bindMedia=()=>{if(!isCurrent())return;root.querySelectorAll<HTMLMediaElement|HTMLImageElement>('.feed-media-wrap > video,.feed-media-wrap > audio,.feed-media-wrap > img').forEach(m=>{if(boundMedia.has(m))return;boundMedia.add(m);const frame=m.closest<HTMLElement>('.feed-media-wrap')!,fallback=frame.querySelector<HTMLElement>('.feed-media-fallback')!;const failed=()=>{if(!isCurrent()||!m.isConnected)return;if(m instanceof HTMLMediaElement)m.pause();m.hidden=true;fallback.hidden=false;frame.dataset.mediaFailed='true';};m.addEventListener('error',failed);frame.querySelector<HTMLButtonElement>('[data-retry-media]')!.onclick=()=>{if(!isCurrent()||!m.isConnected)return;const source=frame.dataset.mediaSource;if(!source)return;m.hidden=false;fallback.hidden=true;delete frame.dataset.mediaFailed;if(m instanceof HTMLMediaElement){m.src=source;m.load();}else{m.src=source;}};if(m instanceof HTMLMediaElement){if(m.error)failed();m.addEventListener('play',()=>{if(!isCurrent())return;root.querySelectorAll<HTMLMediaElement>('video,audio').forEach(other=>{if(other!==m)other.pause();});});}else if(m.complete&&!m.naturalWidth)failed();});};
 const render=(forceOrder=false)=>{if(!isCurrent())return;const ranked=[...new Map(posts.map(p=>[String(p.id),p])).values()];const byId=new Map(ranked.map(p=>[String(p.id),p]));const displayed=Array.from(postsEl.querySelectorAll<HTMLElement>(':scope > [data-post]')).map(n=>n.dataset.post!);const retain=!forceOrder&&!resetRanking&&displayed.length>0&&reading();const kept=displayed.flatMap(id=>{const post=byId.get(id);return post?[post]:[];});const visible=retain&&(!isFollowing()||kept.length)?kept:ranked;showRankUpdate(retain&&JSON.stringify(visible.map(p=>String(p.id)))!==JSON.stringify(ranked.map(p=>String(p.id))));resetRanking=false;reconcileFeedCards(postsEl,visible.map(p=>({id:String(p.id),html:card(p)})));if(!visible.length){
  if(isFollowing()){laneMessage(releasesEl.hidden?'No posts or releases from creators you follow yet.':'No new posts from creators you follow yet.');const actions=document.createElement('div');actions.className='feed-discover-actions';for(const [label,lane] of ([['Discover Creators','discover'],['Explore For You','all']] as const)){const button=document.createElement('button');button.type='button';button.className=lane==='discover'?'feed-button primary':'feed-button';button.textContent=label;button.onclick=()=>switchLane(lane);actions.append(button);}postsEl.firstElementChild?.append(actions);}
  else postsEl.innerHTML='<div class="feed-empty">No drops in this lane yet.</div>';
 }postsEl.querySelectorAll<HTMLElement>('[data-post]').forEach(node=>{const p=posts.find(x=>String(x.id)===node.dataset.post);if(!p)return;node.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>{const action=String(b.dataset.action),id=String(p.id);b.disabled=pendingActions.has(actionKey(action,id));b.onclick=()=>void act(action,id,{},b);});bindEdit(node,p);const comments=node.querySelector<HTMLButtonElement>('[data-comments]'),follow=node.querySelector<HTMLButtonElement>('[data-follow]');if(comments)comments.onclick=()=>void open(p);const remove=node.querySelector<HTMLButtonElement>('[data-delete-post]');if(remove){remove.disabled=pendingActions.has(actionKey('delete_post',String(p.id)));remove.onclick=()=>void removePost(p,remove);}if(follow){const id=String(p.user_id);follow.disabled=id===String(userId)||pendingActions.has(actionKey('toggle_follow',id));follow.onclick=()=>void act('toggle_follow',id,{},follow);}});observePosts();bindMedia();};
 rankButton.onclick=()=>{if(isCurrent()&&rankPending)render(true);};
 const onRankScroll=()=>{if(isCurrent()&&rankPending&&!resetRanking&&!reading())render(true);};window.addEventListener('scroll',onRankScroll,{passive:true});
 const bindEdit=(node:ParentNode,p:Row)=>{
  const edit=node.querySelector<HTMLButtonElement>('[data-edit-post]');
  if(edit)edit.onclick=()=>postEditor.open(p,edit,(id,body)=>{
   requestEpoch++;
   posts=posts.map(row=>row.id===id?{...row,body}:row);
   if(!isDiscover())render();
   if(active?.id===id){active={...active,body};reconcileFeedCards(modalPost,[{id,html:card(active,true)}]);bindEdit(modalPost,active);bindMedia();}
   msg('Post updated.');
   void load();
  });
 };
 const switchLane=(next:string)=>{
  if(!isCurrent()||filter===next)return;
  const changeCreatorLane=isCreatorLane()||next==='following'||next==='discover';
  if(!modal.hidden)void close();
  filter=next;resetRanking=true;showRankUpdate(false);requestedPost=null;requestEpoch++;
  const u=new URL(location.href);filter==='all'?u.searchParams.delete('section'):u.searchParams.set('section',filter);u.searchParams.delete('post');history.replaceState({},'',u);
  if(changeCreatorLane){renderFollowingReleases(null);posts=[];observer?.disconnect();metrics.classList.toggle('feed-lane-hidden',isCreatorLane());laneMessage(laneLoading());}
  renderTabs(next);void load();
 };
 const renderTabs=(focus?:string)=>{
  if(!isCurrent())return;
  const lanes=['all','following','discover','feed','gallery','watch','music','podcast','radio','live','sports','gaming','store','meta'];
  tabsEl.setAttribute('role','group');tabsEl.setAttribute('aria-label','Feed lanes');
  tabsEl.innerHTML=lanes.map(v=>`<button type="button" class="feed-tab ${filter===v?'active':''}" aria-pressed="${filter===v}" data-filter="${v}">${v==='all'?'FOR YOU':v==='discover'?'DISCOVER CREATORS':v.toUpperCase()}</button>`).join('');
  tabsEl.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(b=>{b.onclick=()=>switchLane(b.dataset.filter||'all');if(focus&&b.dataset.filter===focus)b.focus({preventScroll:true});});
 };
 let shownComments:Row[]=[];
 const commentControls=mountFeedCommentControls(root,modalComments,supabase,userId,isCurrent,change=>{
  if(!active||active.id!==change.post||modal.hidden)return;
  requestEpoch++;
  const next=change.body===null?shownComments.filter(c=>c.id!==change.id):shownComments.map(c=>c.id===change.id?{...c,body:change.body}:c);
  if(change.count!==null){
   active={...active,comment_count:change.count};
   posts=posts.map(row=>row.id===change.post?{...row,comment_count:change.count}:row);
   render();reconcileFeedCards(modalPost,[{id:change.post,html:card(active,true)}]);bindEdit(modalPost,active);bindMedia();
  }
  reconcileComments(next);
  if(change.body===null)modalForm.querySelector<HTMLInputElement>('input')?.focus({preventScroll:true});
  void load();
 });
 const reconcileComments=(rows:unknown)=>{
  shownComments=(Array.isArray(rows)?rows:[]).filter(row=>row&&typeof row==='object') as Row[];const existing=new Map(Array.from(modalComments.querySelectorAll<HTMLElement>(':scope > [data-comment-id]')).map(n=>[n.dataset.commentId!,n]));const keep=new Set<string>();let cursor=modalComments.firstElementChild;for(const value of Array.isArray(rows)?rows:[]){if(!value||typeof value!=='object')continue;const c=value as Row,id=String(c.id??'');if(!id||keep.has(id))continue;keep.add(id);let node=existing.get(id);if(!node){node=document.createElement('article');node.className='feed-comment';node.dataset.commentId=id;node.append(document.createElement('strong'),document.createElement('small'),document.createElement('p'));}const fields=[String(c.display_name||c.username||'Rich Member'),ago(c.created_at),String(c.body??'')];fields.forEach((field,index)=>{const child=node!.children.item(index);if(child&&child.textContent!==field)child.textContent=field;});if(node!==cursor)modalComments.insertBefore(node,cursor);cursor=node.nextElementSibling;}for(const child of Array.from(modalComments.children)){if(!(child instanceof HTMLElement)||!keep.has(child.dataset.commentId??''))child.remove();}if(!keep.size){const empty=document.createElement('div');empty.className='feed-empty';empty.textContent='Start the conversation.';modalComments.append(empty);}commentControls.sync(active?.id,shownComments);};
 const load=async()=>{if(!userId||!isCurrent())return;if(loading){queued=true;return;}loading=true;const epoch=++requestEpoch;const following=isFollowing(),discover=isDiscover();const postId=active?.id||requestedPost||null;try{
  if(discover){
   let {data,error}=await supabase.rpc('rb_feed_discover_creators_v2',{p_limit:8});
   if(!isCurrent()||epoch!==requestEpoch)return;
   if(error?.code==='PGRST202')({data,error}=await supabase.rpc('rb_feed_discover_creators',{p_limit:8}));
   if(!isCurrent()||epoch!==requestEpoch)return;
   if(error||!Array.isArray(data))throw Error('Discover Creators unavailable');
   renderDiscovery(data);return;
  }
  let {data,error}=await (following
  ? supabase.rpc('rb_feed_following_snapshot_v2',{p_limit:100,p_post_id:postId})
  : supabase.rpc('rb_feed_snapshot',{p_section:filter,p_limit:100,p_post_id:postId}));
  if(!isCurrent()||epoch!==requestEpoch)return;
  if(following&&error?.code==='PGRST202')({data,error}=await supabase.rpc('rb_feed_following_snapshot',{p_limit:100,p_post_id:postId}));if(error)throw error;if(!isCurrent()||epoch!==requestEpoch)return;const s=(data||{}) as Row;if(!Array.isArray(s.posts))throw Error('Feed response unavailable');posts=s.posts.filter((p:unknown)=>p&&typeof p==='object'&&uuid((p as Row).id)) as Row[];if(following)renderFollowingReleases(s.releases);const m=s.metrics||{};if(!following)metrics.innerHTML=`<article><small>POSTS</small><strong>${Number(m.posts||0).toLocaleString()}</strong></article><article><small>CREATORS</small><strong>${Number(m.creators||0).toLocaleString()}</strong></article><article><small>LIKES</small><strong>${Number(m.likes||0).toLocaleString()}</strong></article><article><small>VIEWS</small><strong>${Number(m.views||0).toLocaleString()}</strong></article>`;render();if(active||requestedPost){const targetId=String(active?.id||requestedPost);const returned=(s.post||s.active_post||null) as Row|null;active=posts.find(p=>String(p.id)===targetId)||(returned&&String(returned.id)===targetId?returned:null);if(!active&&!modal.hidden){await close();msg('Post no longer available.');}if(active){reconcileFeedCards(modalPost,[{id:String(active.id),html:card(active,true)}]);bindEdit(modalPost,active);bindMedia();reconcileComments(s.comments);}}}catch(error){if(isCurrent()&&epoch===requestEpoch){
  if(discover){laneMessage('Discover Creators couldn’t load. Try again.',true);}
  else if(following){renderFollowingReleases(null);if(!modal.hidden)void close();posts=[];observer?.disconnect();showRankUpdate(false);laneMessage('Following couldn’t load. Try again.',true);}
  else if(postsEl.firstElementChild?.classList.contains('feed-following-empty'))laneMessage('Feed couldn’t load. Try again.',true);
  else msg(error instanceof Error?error.message:'Feed unavailable.');
 }}finally{loading=false;if(queued&&isCurrent()){queued=false;void load();}}};
 const act=async(action:string,id:string,payload:Row={},button?:HTMLButtonElement)=>{if(!isCurrent())return;if(action!=='view'&&!authRequired())return;const key=actionKey(action,id);if(pendingActions.has(key))return;pendingActions.add(key);if(button)button.disabled=true;try{const {error}=await supabase.rpc('rb_feed_action',{p_action:action,p_payload:{...payload,post_id:id,session_id:session}});if(!isCurrent())return;if(error){if(action!=='view')msg(error.message);return;}if(action!=='view')await load();}catch{if(action!=='view')msg('Action not confirmed. Please retry.');}finally{pendingActions.delete(key);if(button&&isCurrent()){postsEl.querySelectorAll<HTMLElement>('[data-post]').forEach(node=>{if(action==='toggle_follow'){const post=posts.find(p=>String(p.id)===node.dataset.post);const follow=node.querySelector<HTMLButtonElement>('[data-follow]');if(follow&&post&&String(post.user_id)===id)follow.disabled=id===String(userId);}else if(node.dataset.post===id){node.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(b=>{if(b.dataset.action===action)b.disabled=false;});}});if(button.isConnected)button.disabled=false;}}};
 const removePost=async(p:Row,button:HTMLButtonElement)=>{
  if(!isCurrent()||!userId||String(p.user_id)!==String(userId)||!uuid(p.id))return;
  const id=String(p.id),key=actionKey('delete_post',id);
  if(pendingActions.has(key)||!window.confirm('Delete this Feed post? This can’t be undone. It won’t remove a separately published release.'))return;
  pendingActions.add(key);button.disabled=true;
  try{
   const {data,error}=await supabase.rpc('rb_feed_action',{p_action:'delete_post',p_payload:{post_id:id}});
   if(!isCurrent())return;
   if(error||(data as {deleted?:boolean}|null)?.deleted!==true){msg('Post removal wasn’t confirmed. Refresh before retrying.');return;}
   if(active?.id===id)await close();
   posts=posts.filter(row=>String(row.id)!==id);
   if(!isDiscover())render(true);
   msg('Post deleted.');
   tabsEl.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
   await load();
  }catch{if(isCurrent())msg('Post removal wasn’t confirmed. Refresh before retrying.');}
  finally{pendingActions.delete(key);if(button.isConnected)button.disabled=false;}
 };
 const open=async(p:Row,hydrated=false)=>{if(!isCurrent())return;requestEpoch++;active=p;requestedPost=null;if(!hydrated){releaseFeedMedia(modalPost);modalPost.replaceChildren();modalComments.replaceChildren();shownComments=[];commentControls.sync(p.id,shownComments);}const u=new URL(location.href);u.searchParams.set('post',String(p.id));history.replaceState({},'',u);modal.hidden=false;reconcileFeedCards(modalPost,[{id:String(p.id),html:card(p,true)}]);bindEdit(modalPost,p);bindMedia();document.body.style.overflow='hidden';if(!hydrated)await load();if(!isCurrent()||active?.id!==p.id||modal.hidden)return;modalForm.querySelector<HTMLInputElement>('input')?.focus({preventScroll:true});};
 const close=async()=>{if(!isCurrent())return;requestEpoch++;requestedPost=null;modal.hidden=true;document.body.style.overflow='';active=null;shownComments=[];commentControls.sync(null,[]);releaseFeedMedia(modalPost);modalPost.replaceChildren();modalComments.replaceChildren();const u=new URL(location.href);u.searchParams.delete('post');history.replaceState({},'',u);};
 const scheduleRefresh=()=>{if(!isCurrent())return;if(refreshTimer)return;refreshTimer=window.setTimeout(()=>{refreshTimer=0;if(isCurrent())void load();},180);};
 const onKeydown=(e:KeyboardEvent)=>{if(isCurrent()&&e.key==='Escape'&&!modal.hidden&&!postEditor.isOpen()&&!commentControls.isOpen()&&!e.defaultPrevented)void close();};
 root.querySelector<HTMLButtonElement>('#feedModalClose')!.onclick=()=>void close();modal.onclick=e=>{if(e.target===modal)void close();};window.addEventListener('keydown',onKeydown);
 modalForm.onsubmit=async e=>{e.preventDefault();if(!active||!authRequired()||!isCurrent()||commentBusy)return;const input=modalForm.querySelector<HTMLInputElement>('input')!,body=input.value.trim();if(!body)return;const button=modalForm.querySelector<HTMLButtonElement>('button')!;commentBusy=true;button.disabled=true;const post=String(active.id);try{const{error}=await supabase.rpc('rb_feed_action',{p_action:'comment',p_payload:{post_id:post,body,session_id:session}});if(error)throw error;if(isCurrent()&&String(active?.id)===post){if(input.value.trim()===body)input.value='';await load();}}catch{msg('Comment delivery not confirmed.');}finally{commentBusy=false;if(isCurrent())button.disabled=false;}};
 bodyInput.addEventListener('input',()=>{if(!isCurrent())return;composerCount.textContent=`${bodyInput.value.length.toLocaleString()} / 4,000`;composerState.textContent=bodyInput.value.trim()?'READY TO DROP':'WRITE YOUR SIGNAL';});
 composer.onsubmit=async e=>{e.preventDefault();if(!authRequired()||posting||!isCurrent())return;const body=bodyInput.value.trim(),section=root.querySelector<HTMLSelectElement>('#postSection')!.value;if(!body)return msg('WRITE SOMETHING FIRST');posting=true;composerSubmit.disabled=true;composerState.textContent='PUBLISHING...';try{const {error}=await supabase.rpc('rb_feed_action',{p_action:'create_post',p_payload:{body,section}});if(!isCurrent())return;if(error)throw error;if(bodyInput.value.trim()===body){bodyInput.value='';composerCount.textContent='0 / 4,000';composerState.textContent='POST LIVE';}else{composerState.textContent='NEW DRAFT RETAINED';}msg('POST LIVE');await load();}catch{if(isCurrent()){composerState.textContent='DROP NOT CONFIRMED';msg('Check your Feed before retrying. Your draft is retained.');}}finally{posting=false;if(isCurrent())composerSubmit.disabled=false;}};
 const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')scheduleRefresh();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
 const cleanup=async()=>{if(disposed)return;disposed=true;postEditor.destroy();commentControls.destroy();identity.dispose();window.removeEventListener('scroll',onRankScroll);window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);requestEpoch++;observer?.disconnect();window.clearTimeout(refreshTimer);window.clearTimeout(statusTimer);document.body.style.overflow='';window.removeEventListener('keydown',onKeydown);releaseFeedMedia(root);for(const ch of channels)await supabase.removeChannel(ch).catch(()=>{});channels=[];const host=window as CleanupHost;if(host.__rbPageCleanup===cleanup)host.__rbPageCleanup=null;window.removeEventListener('pagehide',onPageExit);window.removeEventListener('beforeunload',onPageExit);};
 const onPageExit=()=>{void cleanup();};
 (window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',onPageExit,{once:true});window.addEventListener('beforeunload',onPageExit,{once:true});
 if(!userId){
  tabsEl.style.display=metrics.style.display='none';
  if(rankButton.parentElement)rankButton.parentElement.style.display='none';
  bodyInput.placeholder='Tap In to read posts and join the conversation.';
  const next='/tap-in.html?next='+encodeURIComponent(location.pathname+location.search+location.hash);
  const link=composer.querySelector<HTMLAnchorElement>('a.feed-button');
  if(link){link.href=next;link.textContent='TAP IN TO FEED';}
  composer.querySelectorAll('button,select,.feed-composer-meter').forEach(el=>el.remove());
  return;
 }
 if(isCreatorLane()){metrics.classList.add('feed-lane-hidden');laneMessage(laneLoading());}
 if(isDiscover())requestedPost=null;
 renderTabs();await load();if(!isCurrent())return;
 const realtimeTables=['feed_posts','feed_post_likes','feed_comments','feed_post_saves','feed_reposts','followers'];
 const channel=supabase.channel(`rich-feed:${mountEpoch}`);
 for(const table of realtimeTables)channel.on('postgres_changes',{event:'*',schema:'public',table},()=>scheduleRefresh());
 channels.push(channel.subscribe());
 if(requestedPost&&isCurrent()){if(active)await open(active,true);else msg("Post unavailable.");}
}
