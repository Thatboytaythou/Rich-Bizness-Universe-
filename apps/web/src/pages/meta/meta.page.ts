import {mountEliteCapabilities} from '../../core/elite/elite-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import { ROUTES } from '../../core/config/routes';
import { supabase } from '../../core/supabase/client';
import {getExperience,resolveVisual,subscribeExperience,type Experience} from '../../core/experience/policy';
import {districtForSlug,districtHref} from '../../features/avatar/world.catalog';
import './meta.css';
import {journeyTabs,journeyDestinations,mountJourneyTabs,type NexusTab} from './meta.journey';

type World = { id:string; slug:string; title:string; description:string|null; world_type:string; access_type:string; cover_url:string|null; background_url:string|null; visit_count:number|null; like_count:number|null; room_count:number|null; voice_enabled:boolean|null; avatar_required:boolean|null };
type Portal = { id:string; world_id:string|null; title:string; destination_type:string; destination_url:string|null; destination_world_id:string|null; icon:string|null; portal_style:string|null; sort_order:number|null };
type Room = { id:string; world_id:string|null; title:string; room_type:string; status:string; max_members:number|null; active_members:number|null; cover_url:string|null };
type Message = { id:string; room_id:string|null; user_id:string|null; display_name:string|null; username:string|null; body:string; created_at:string };
type Avatar = { display_name:string|null; avatar_url:string|null; aura:string|null; rank:string|null; level:number|null };
type Profile = { username:string|null; display_name:string|null };
type Inventory = { id:string; equipped:boolean|null; meta_items:{ title:string|null; item_type:string|null; rarity:string|null; image_url:string|null }|null };
type CleanupHost = Window & { __rbPageCleanup?: (()=>void|Promise<void>) | null };

const OWNER='rich-bizness-meta-v3';
const portalRoutes:Record<string,string>={live:ROUTES.live,game:ROUTES.gaming,music:ROUTES.music,store:ROUTES.store,gallery:ROUTES.gallery,world:ROUTES.meta};
const esc=(value:string|null|undefined)=>(value??'').replace(/[&<>'\"]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','\"':'&quot;'}[character]??character));
const safeAsset=(value:string|null|undefined)=>{try{if(!value)return'';const url=new URL(value,location.origin);return ['http:','https:'].includes(url.protocol)?url.href:'';}catch{return'';}};
const routeFor=(portal:Portal):string=>{if(portal.destination_type==='world'&&portal.destination_world_id)return `${ROUTES.meta}?world=${encodeURIComponent(portal.destination_world_id)}`;try{if(portal.destination_url){const url=new URL(portal.destination_url,location.origin);if(['http:','https:'].includes(url.protocol))return url.href;}}catch{}return portalRoutes[portal.destination_type]||ROUTES.portal;};

export async function mount():Promise<void>{
  const root=document.querySelector<HTMLElement>('#app');
  if(!root)throw new Error('Missing #app mount');
  const mountEpoch=root.dataset.pageEpoch??'';
  let destroyed=false;
  const isCurrent=()=>!destroyed&&root.dataset.pageOwner===OWNER&&root.dataset.pageEpoch===mountEpoch;

  const user=getAuthSnapshot().user;
  if(!user){location.replace(`/tap-in.html?next=${encodeURIComponent(ROUTES.meta)}`);return;}

  const results=await Promise.all([
    supabase.from('meta_worlds').select('id,slug,title,description,world_type,access_type,cover_url,background_url,visit_count,like_count,room_count,voice_enabled,avatar_required').eq('status','active').order('is_featured',{ascending:false}).order('created_at'),
    supabase.from('meta_portals').select('id,world_id,title,destination_type,destination_url,destination_world_id,icon,portal_style,sort_order').eq('is_active',true).order('sort_order'),
    supabase.from('meta_avatars').select('display_name,avatar_url,aura,rank,level').eq('user_id',user.id).maybeSingle(),
    supabase.from('profiles').select('username,display_name').eq('id',user.id).maybeSingle(),
    supabase.from('meta_inventory').select('id,equipped,meta_items(title,item_type,rarity,image_url)').eq('user_id',user.id).order('unlocked_at',{ascending:false}).limit(12),
    supabase.from('meta_world_likes').select('world_id').eq('user_id',user.id),
    supabase.from('meta_room_members').select('room_id,status').eq('user_id',user.id)
  ]);
  if(!isCurrent())return;
  const failed=results.find(result=>result.error);
  if(failed?.error){root.innerHTML=`<main class="meta-fail"><a href="${ROUTES.portal}">← PORTAL</a><small>META ENGINE</small><h1>WORLD SYNC OFFLINE</h1><p>${esc(failed.error.message)}</p></main>`;return;}

  const [worldResult,portalResult,avatarResult,profileResult,inventoryResult,likedResult,membershipResult]=results;
  const worlds=(worldResult.data??[]) as World[];
  const portals=(portalResult.data??[]) as Portal[];
  const avatar=(avatarResult.data??{}) as Avatar;
  const profile=(profileResult.data??{}) as Profile;
  const inventory=(inventoryResult.data??[]) as unknown as Inventory[];
  const liked=new Set((likedResult.data??[]).map((row:any)=>String(row.world_id)));
  const joined=new Set((membershipResult.data??[]).filter((row:any)=>row.status==='active').map((row:any)=>String(row.room_id)));
  const params=new URLSearchParams(location.search);
  const requestedWorld=params.get('world');
  const requestedRoom=params.get('room');
  let activeWorld=worlds.find(world=>world.id===requestedWorld||world.slug===requestedWorld)??worlds[0]??null;
  let activeRoom:Room|null=null;
  let rooms:Room[]=[];
  let chatChannel:any=null;
  let roomChannel:any=null;

  root.innerHTML=`<main class="meta-shell"><div class="meta-atmosphere" aria-hidden="true"><i></i><i></i><i></i></div><div class="meta-wrap"><header class="meta-head"><a href="${ROUTES.portal}" aria-label="Back to Portal">←</a><div><p>RICH BIZNESS UNIVERSE</p><h1>World Nexus</h1></div><span class="meta-live"><i></i> CATALOG READY</span></header>${journeyTabs()}${journeyDestinations(worlds)}<section id="nexusPanel-careers" class="meta-journey-view" role="tabpanel" aria-labelledby="nexusTab-careers" hidden><div class="meta-journey-heading"><div><span>YOUR PATH</span><h2>Careers</h2><p>Choose what you want to build across the Universe.</p></div></div><div id="metaEliteCapabilities"></div></section><section id="nexusPanel-exchange" class="meta-journey-view" role="tabpanel" aria-labelledby="nexusTab-exchange" hidden><div class="meta-experience" id="metaExperience"></div><div class="meta-layout"><section id="stage" class="meta-stage"><div class="meta-nexus" aria-hidden="true"></div><div class="meta-scene" aria-hidden="true"><div class="meta-world-grid"></div><div class="meta-world-ring"></div><div class="meta-world-ring secondary"></div><div class="meta-world-core"></div></div><div class="meta-stage-copy"><div><small class="meta-kicker">ACTIVE DIMENSION</small><h2 id="worldTitle">Loading world…</h2><p id="worldDescription"></p><div id="worldBadges" class="meta-badges"></div><div class="meta-actions"><button id="enterWorld" class="meta-btn primary">ENTER WORLD</button><button id="likeWorld" class="meta-btn">♡ LIKE</button><a class="meta-btn" href="${ROUTES.avatar}">STREET DISTRICT</a><a class="meta-btn" href="${ROUTES.avatarCharacters}">CUSTOMIZE IDENTITY</a></div></div></div></section><aside class="meta-side"><section class="meta-panel identity-panel"><h3>YOUR META IDENTITY</h3><div class="meta-avatar-chip"><img src="${esc(safeAsset(avatar.avatar_url)||'/images/brand/Avatar-hero-Banner.png.jpeg')}" alt="Avatar for ${esc(avatar.display_name||profile.display_name||profile.username||'Rich Traveler')}" loading="lazy" decoding="async"><div><strong>${esc(avatar.display_name||profile.display_name||profile.username||'Rich Traveler')}</strong><span>${esc(avatar.rank||'Traveler')} · Level ${avatar.level??1}</span><em>${esc(avatar.aura||'Emerald Gold')} aura</em></div></div></section><section class="meta-panel worlds-panel"><h3>ACTIVE WORLDS <span>${worlds.length}</span></h3><div id="worldList" class="meta-list"></div></section><section class="meta-panel"><h3>CONNECTED DESTINATIONS</h3><div id="portalNodes" class="meta-destinations"></div></section><section class="meta-panel rooms-panel"><h3>ROOMS</h3><div id="roomList" class="meta-list"></div></section><section class="meta-panel chat-panel"><h3 id="chatTitle">ROOM CHAT</h3><div id="chat" class="meta-chat" aria-live="polite"><div class="meta-card"><p>Join a room to activate chat.</p></div></div><form id="chatForm" class="meta-chat-form"><input id="chatInput" maxlength="1000" autocomplete="off" placeholder="Send to the room…" disabled><button class="meta-btn primary" disabled>SEND</button></form></section><section class="meta-panel inventory-panel"><h3>INVENTORY</h3><div id="inventory" class="meta-inventory"></div></section><p id="status" class="meta-status" aria-live="polite"></p></aside></div></section></div></main>`;

  const stage=root.querySelector<HTMLElement>('#stage')!,worldTitle=root.querySelector<HTMLElement>('#worldTitle')!,worldDescription=root.querySelector<HTMLElement>('#worldDescription')!,worldBadges=root.querySelector<HTMLElement>('#worldBadges')!,worldList=root.querySelector<HTMLElement>('#worldList')!,portalNodes=root.querySelector<HTMLElement>('#portalNodes')!,roomList=root.querySelector<HTMLElement>('#roomList')!,chat=root.querySelector<HTMLElement>('#chat')!,chatTitle=root.querySelector<HTMLElement>('#chatTitle')!,chatForm=root.querySelector<HTMLFormElement>('#chatForm')!,chatInput=root.querySelector<HTMLInputElement>('#chatInput')!,status=root.querySelector<HTMLElement>('#status')!,sendButton=chatForm.querySelector<HTMLButtonElement>('button')!,enterButton=root.querySelector<HTMLButtonElement>('#enterWorld')!,likeButton=root.querySelector<HTMLButtonElement>('#likeWorld')!;
  let statusTimer=0;
  const setStatus=(value:string)=>{if(!isCurrent())return;window.clearTimeout(statusTimer);status.textContent=value;statusTimer=window.setTimeout(()=>{if(isCurrent()&&status.textContent===value)status.textContent='';},3200);};
  const syncUrl=(roomId?:string|null)=>{if(!activeWorld||!isCurrent())return;const next=new URL(location.href);next.searchParams.set('world',activeWorld.slug||activeWorld.id);if(roomId)next.searchParams.set('room',roomId);else next.searchParams.delete('room');history.replaceState(null,'',`${next.pathname}${next.search}${next.hash}`);};
  const renderInventory=()=>{root.querySelector<HTMLElement>('#inventory')!.innerHTML=inventory.length?inventory.map(item=>`<article class="meta-item ${item.equipped?'equipped':''}"><strong>${esc(item.meta_items?.title||'Meta Item')}</strong><small>${esc(item.meta_items?.item_type||'collectible')} · ${esc(item.meta_items?.rarity||'common')}${item.equipped?' · EQUIPPED':''}</small></article>`).join(''):'<article class="meta-item"><strong>Inventory ready</strong><small>Unlock items across Meta and Store.</small></article>';};
  const renderWorlds=()=>{worldList.innerHTML=worlds.length?worlds.map(world=>`<button class="meta-card ${activeWorld?.id===world.id?'active':''}" data-world="${world.id}" aria-pressed="${activeWorld?.id===world.id}"><div class="meta-row"><h4>${esc(world.title)}</h4><span>${world.visit_count??0}</span></div><p>${esc(world.world_type)} · ${esc(world.access_type)} · ${world.room_count??0} rooms</p></button>`).join(''):'<div class="meta-card"><p>No active worlds are available yet.</p></div>';worldList.querySelectorAll<HTMLButtonElement>('[data-world]').forEach(button=>button.onclick=()=>{const world=worlds.find(item=>item.id===button.dataset.world);if(world)void selectWorld(world);});};
  const renderPortals=()=>{
    if(!activeWorld){portalNodes.textContent='No active world selected.';return;}
    const rows=portals.filter(portal=>!portal.world_id||portal.world_id===activeWorld!.id);
    portalNodes.replaceChildren();
    if(!rows.length){portalNodes.textContent='No destinations configured for this world.';return;}
    for(const portal of rows){
      const link=document.createElement('a');link.className='meta-destination';link.href=routeFor(portal);
      const title=document.createElement('strong');title.textContent=portal.title;
      const kind=document.createElement('small');kind.textContent=portal.destination_type==='world'?'World':'Connected destination';
      link.append(title,kind);portalNodes.append(link);
    }
  };
  const renderRooms=()=>{roomList.innerHTML=rooms.length?rooms.map(room=>`<article class="meta-card ${activeRoom?.id===room.id?'active':''}"><div class="meta-row"><h4>${esc(room.title)}</h4><span>${room.active_members??0}/${room.max_members??50}</span></div><p>${esc(room.room_type)} room</p><div class="meta-room-actions"><button class="meta-btn ${joined.has(room.id)?'primary':''}" data-room="${room.id}">${joined.has(room.id)?'OPEN':'JOIN'}</button>${joined.has(room.id)?`<button class="meta-btn" data-leave="${room.id}">LEAVE</button>`:''}</div></article>`).join(''):'<div class="meta-card"><p>No active rooms in this world.</p></div>';roomList.querySelectorAll<HTMLButtonElement>('[data-room]').forEach(button=>button.onclick=()=>{const room=rooms.find(item=>item.id===button.dataset.room);if(room)void joinRoom(room);});roomList.querySelectorAll<HTMLButtonElement>('[data-leave]').forEach(button=>button.onclick=()=>void leaveRoom(String(button.dataset.leave)));};
  const renderWorld=()=>{if(!activeWorld){worldTitle.textContent='No active worlds';worldDescription.textContent='Create or activate a Meta world to begin.';enterButton.disabled=true;likeButton.disabled=true;return;}const artwork=safeAsset(activeWorld.background_url||activeWorld.cover_url);stage.style.setProperty('--meta-bg',artwork?`linear-gradient(180deg,rgba(4,12,7,.1),rgba(0,0,0,.93)),url("${artwork.replace(/["\\]/g,'')}")`:'url(/images/districts/meta-hero.webp)');worldTitle.textContent=activeWorld.title;worldDescription.textContent=activeWorld.description||'A connected cinematic world inside Rich Bizness.';worldBadges.innerHTML=`<span class="meta-badge">${esc(activeWorld.world_type)}</span><span class="meta-badge">${activeWorld.voice_enabled?'VOICE ON':'VOICE OFF'}</span><span class="meta-badge">${activeWorld.avatar_required?'AVATAR REQUIRED':'OPEN ACCESS'}</span><span class="meta-badge">${activeWorld.visit_count??0} VISITS</span>`;likeButton.textContent=liked.has(activeWorld.id)?'♥ LIKED':'♡ LIKE';enterButton.disabled=false;enterButton.textContent=districtForSlug(activeWorld.slug)?'ENTER 3D ENVIRONMENT':'ENTER WORLD';likeButton.disabled=false;renderPortals();renderWorlds();};
  let worldRevision=0,chatRevision=0,roomLoadRevision=0,messageLoadRevision=0;
  const loadRooms=async()=>{if(!activeWorld||!isCurrent())return;const selectedId=activeWorld.id,own=++roomLoadRevision;const{data,error}=await supabase.from('meta_rooms').select('id,world_id,title,room_type,status,max_members,active_members,cover_url').eq('world_id',selectedId).eq('status','open').order('active_members',{ascending:false}).order('created_at');if(!isCurrent()||activeWorld?.id!==selectedId||own!==roomLoadRevision)return;if(error){setStatus(error.message);return;}rooms=(data??[]) as Room[];renderRooms();if(requestedRoom&&!activeRoom){const room=rooms.find(item=>item.id===requestedRoom);if(room&&joined.has(room.id))await openJoinedRoom(room);}};
  const bindRoomChannel=async()=>{const own=worldRevision,selected=activeWorld?.id;const previous=roomChannel;roomChannel=null;if(previous)await supabase.removeChannel(previous);if(!activeWorld||!isCurrent()||own!==worldRevision||selected!==activeWorld.id)return;roomChannel=supabase.channel(`meta-world:${mountEpoch}:${activeWorld.id}:${user.id}`).on('postgres_changes',{event:'*',schema:'public',table:'meta_rooms',filter:`world_id=eq.${activeWorld.id}`},()=>void loadRooms()).on('postgres_changes',{event:'*',schema:'public',table:'meta_room_members',filter:`user_id=eq.${user.id}`},()=>void loadRooms()).subscribe();};
  const selectWorld=async(world:World)=>{if(!isCurrent())return;const own=++worldRevision;chatRevision++;activeWorld=world;activeRoom=null;rooms=[];renderRooms();syncUrl(null);chatInput.disabled=true;sendButton.disabled=true;chatTitle.textContent='ROOM CHAT';chat.innerHTML='<div class="meta-card"><p>Join a room to activate chat.</p></div>';const previous=chatChannel;chatChannel=null;if(previous)await supabase.removeChannel(previous);if(!isCurrent()||own!==worldRevision)return;renderWorld();await Promise.all([loadRooms(),bindRoomChannel()]);};
  const loadChat=async()=>{if(!activeRoom||!isCurrent())return;const roomId=activeRoom.id,own=++messageLoadRevision;const{data,error}=await supabase.from('meta_chat_messages').select('id,room_id,user_id,display_name,username,body,created_at').eq('room_id',roomId).order('created_at',{ascending:true}).limit(100);if(!isCurrent()||activeRoom?.id!==roomId||own!==messageLoadRevision)return;if(error){setStatus(error.message);return;}const rows=(data??[]) as Message[];chat.innerHTML=rows.length?rows.map(message=>`<article class="meta-message ${message.user_id===user.id?'mine':''}"><strong>${esc(message.display_name||message.username||'Rich Traveler')}</strong><p>${esc(message.body)}</p></article>`).join(''):'<div class="meta-card"><p>No messages yet.</p></div>';chat.scrollTop=chat.scrollHeight;};
  const openJoinedRoom=async(room:Room)=>{if(!isCurrent()||activeWorld?.id!==room.world_id)return;const own=++chatRevision;activeRoom=room;syncUrl(room.id);chatTitle.textContent=room.title.toUpperCase();chatInput.disabled=false;sendButton.disabled=false;renderRooms();const previous=chatChannel;chatChannel=null;if(previous)await supabase.removeChannel(previous);if(!isCurrent()||own!==chatRevision||activeRoom?.id!==room.id)return;chatChannel=supabase.channel(`meta-chat:${mountEpoch}:${room.id}`).on('postgres_changes',{event:'INSERT',schema:'public',table:'meta_chat_messages',filter:`room_id=eq.${room.id}`},()=>void loadChat()).subscribe();await loadChat();};
  const joinRoom=async(room:Room)=>{const own=worldRevision;const{error}=await supabase.rpc('rb_join_meta_room',{p_room_id:room.id});if(!isCurrent())return;if(error){setStatus(error.message);return;}joined.add(room.id);if(own!==worldRevision||activeWorld?.id!==room.world_id)return;await openJoinedRoom(room);setStatus(`Entered ${room.title}`);};
  const leaveRoom=async(id:string)=>{const{error}=await supabase.rpc('rb_leave_meta_room',{p_room_id:id});if(!isCurrent())return;if(error){setStatus(error.message);return;}joined.delete(id);if(activeRoom?.id===id){chatRevision++;activeRoom=null;syncUrl(null);chatInput.disabled=true;sendButton.disabled=true;chatTitle.textContent='ROOM CHAT';chat.innerHTML='<div class="meta-card"><p>Join a room to activate chat.</p></div>';const previous=chatChannel;chatChannel=null;if(previous)await supabase.removeChannel(previous);}if(!isCurrent())return;renderRooms();setStatus('Left room');};

  enterButton.onclick=async()=>{if(!activeWorld||enterButton.disabled||!isCurrent())return;enterButton.disabled=true;const district=districtForSlug(activeWorld.slug);if(district&&activeWorld.access_type==='public'){location.assign(districtHref(district));return;}const{data,error}=await supabase.rpc('rb_enter_meta_world',{p_world_id:activeWorld.id});if(!isCurrent())return;enterButton.disabled=false;if(error){setStatus(error.message);return;}if((data as any)?.counted)activeWorld.visit_count=(activeWorld.visit_count??0)+1;renderWorld();setStatus((data as any)?.counted?'World entered and avatar synced':'Avatar re-synced to your active world');};
  likeButton.onclick=async()=>{if(!activeWorld||likeButton.disabled||!isCurrent())return;likeButton.disabled=true;const isLiked=liked.has(activeWorld.id);const query=isLiked?supabase.from('meta_world_likes').delete().eq('world_id',activeWorld.id).eq('user_id',user.id):supabase.from('meta_world_likes').insert({world_id:activeWorld.id,user_id:user.id});const{error}=await query;if(!isCurrent())return;likeButton.disabled=false;if(error){setStatus(error.message);return;}if(isLiked)liked.delete(activeWorld.id);else liked.add(activeWorld.id);renderWorld();};
  chatForm.onsubmit=async event=>{event.preventDefault();if(!activeRoom||!isCurrent())return;const body=chatInput.value.trim();if(!body)return;sendButton.disabled=true;const{error}=await supabase.rpc('rb_send_meta_message',{p_room_id:activeRoom.id,p_body:body});if(!isCurrent())return;sendButton.disabled=false;if(error){setStatus(error.message);return;}chatInput.value='';await loadChat();};

  const applyExperience=(value:Experience)=>{const mode=resolveVisual(value.visual,'meta');root.dataset.rbVisualMode=mode;root.querySelector<HTMLElement>('#metaExperience')!.textContent='World exchange · '+mode+' presentation · '+worlds.length+' accessible world'+(worlds.length===1?'':'s')+' in catalog';};
  applyExperience(getExperience());const stopExperience=subscribeExperience(applyExperience);
  let stopElite=()=>{},stopNexus=()=>{};
  let careersMounted=false,exchangeStarted=false,nexusLoading=false,nexusMounted=false;
  const nexusHost=root.querySelector<HTMLElement>('.meta-nexus');
  let activeTab:NexusTab='destinations';
  const cleanup=async()=>{if(destroyed)return;destroyed=true;stopNexus();worldRevision++;chatRevision++;stopElite();stopExperience();window.clearTimeout(statusTimer);if(chatChannel)await supabase.removeChannel(chatChannel);if(roomChannel)await supabase.removeChannel(roomChannel);chatChannel=null;roomChannel=null;};
  (window as CleanupHost).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',()=>void cleanup(),{once:true});
  renderInventory();if(!activeWorld)renderWorlds();renderWorld();
  const initial:NexusTab=location.hash==='#elite-career'?'careers':location.hash==='#destinations'?'destinations':(requestedWorld||requestedRoom||location.hash==='#exchange')?'exchange':'destinations';
  mountJourneyTabs(root,initial,tab=>{
    activeTab=tab;
    if(tab!=='exchange'&&nexusMounted){stopNexus();nexusMounted=false;}
    if(tab==='careers'&&!careersMounted){
      careersMounted=true;
      stopElite=mountEliteCapabilities(root.querySelector('#metaEliteCapabilities'),'meta',isCurrent);
      const career=root.querySelector<HTMLDetailsElement>('#elite-career');
      if(career)career.open=true;
    }
    if(tab==='exchange'){
      if(!exchangeStarted){
        exchangeStarted=true;
        if(activeWorld){if(requestedWorld||requestedRoom)syncUrl(requestedRoom);void Promise.all([loadRooms(),bindRoomChannel()]);}
      }
      // Destination navigation and phone views don't initialize decorative WebGL.
      if(nexusHost&&!nexusLoading&&!nexusMounted&&matchMedia('(min-width: 900px) and (prefers-reduced-motion: no-preference)').matches){
        nexusLoading=true;
        void import('./meta.nexus').then(({mountNexus})=>{
          if(isCurrent()&&activeTab==='exchange'){
            stopNexus=mountNexus(nexusHost);nexusMounted=true;
          }
        }).catch(()=>{/* The existing stage art remains visible. */}).finally(()=>{nexusLoading=false;});
      }
    }
  });
}
