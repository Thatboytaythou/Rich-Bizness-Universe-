import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import './creator-layout.css';
import './creator-dimensions.css';

type DimensionKey = 'on_the_go' | 'dash_businesses' | 'private_world' | 'movies';
type Rule = { route_key:string; route_path:string; entry_cost_cents:number|null; metadata:Record<string,unknown>|null };
type Access = { id:string; dimension_key:DimensionKey; status:string; fee_cents:number; currency:string; approved_at:string|null; expires_at:string|null; starts_at?:string|null; revoked_at?:string|null; metadata?:{request_history?:Array<{reason?:string}>} };
type Snapshot = { rules:Rule[]; access:Access[]; profile?:{id?:string} };
type WorkspaceCard = { eyebrow:string; title:string; body:string; href:string };

const OWNER = 'rich-bizness-creator-dimensions-v3';
const DETAILS: Record<DimensionKey,{label:string;description:string;cards:WorkspaceCard[]}> = {
  on_the_go:{label:'On The Go',description:'Manage rides, local deliveries and driver sessions.',cards:[{eyebrow:'DRIVER MODE',title:'Open Driver Sessions',body:'Start or manage mobile earning sessions, availability and service status.',href:'/on-the-go-dash.html?mode=provider'},{eyebrow:'DISPATCH',title:'Pickup + Delivery Board',body:'Connect local delivery, pickup and creator service opportunities.',href:'/on-the-go-dash.html#marketplace'},{eyebrow:'EARNINGS',title:'Mobility Revenue',body:'Review available, pending and paid creator earnings from one place.',href:'/creator.html?lane=money'},{eyebrow:'IDENTITY',title:'Driver Profile',body:'Keep the public profile, avatar and Rich identity connected to every job.',href:'/edit-profile.html'}]},
  dash_businesses:{label:'Dash Businesses',description:'Run your business, publish services and track orders.',cards:[{eyebrow:'OPERATIONS',title:'Business Command',body:'Control seller identity, service listings and private business operations.',href:'/rb-secret-door.html?room=businesses'},{eyebrow:'ORDERS',title:'Store',body:'Browse products and review your marketplace activity.',href:'/store.html'},{eyebrow:'PUBLISH',title:'Create Business Drop',body:'Launch a new product, service, promotion or seller media package.',href:'/upload.html?route=store'},{eyebrow:'ALERTS',title:'Business Notifications',body:'See seller, order, payout and customer activity alerts.',href:'/notifications.html'}]},
  private_world:{label:'Private World',description:'Meet members in private rooms and host live events.',cards:[{eyebrow:'WORLD',title:'Enter Meta Universe',body:'Open the connected Meta command center and private world inventory.',href:'/meta.html'},{eyebrow:'COMMUNITY',title:'Private Rich-DM',body:'Message members, create direct conversations and launch calls.',href:'/messages.html'},{eyebrow:'EVENTS',title:'Private Live Events',body:'Launch members-only broadcasts and protected watch experiences.',href:'/live.html'},{eyebrow:'IDENTITY',title:'Avatar Lobby',body:'Enter the 3D avatar lobby connected to the private world identity.',href:'/avatar.html'}]},
  movies:{label:'Movies',description:'Plan premieres, share releases and host screenings.',cards:[{eyebrow:'SCREEN',title:'Global Entertainment',body:'Browse official movie, television and audio destinations.',href:'/rb-secret-door.html?room=movie-room'},{eyebrow:'PREMIERE',title:'Launch Premiere',body:'Prepare a protected live premiere with chat, reactions and VIP access.',href:'/live.html'},{eyebrow:'RELEASE',title:'Upload Movie Drop',body:'Register a new video, cover, trailer or protected creator release.',href:'/upload.html?route=gallery'},{eyebrow:'AUDIENCE',title:'Cinema Alerts',body:'Review viewer, member, reaction and premiere notifications.',href:'/notifications.html'}]}
};

const keys=Object.keys(DETAILS) as DimensionKey[];
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
function price(cents:number|null|undefined,currency='usd'){
  if(typeof cents!=='number'||!Number.isSafeInteger(cents)||cents<0)return null;
  try{return new Intl.NumberFormat('en-US',{style:'currency',currency}).format(cents/100);}
  catch{return null;}
}

// The account vault and approval for a specific space are independent.
function accessState(row:Access|undefined,now:number){
  if(!row)return 'locked';
  if(row.status==='pending')return 'pending';
  if(row.status==='expired' && row.metadata?.request_history?.at(-1)?.reason==='owner_requested_reset')return 'reset';
  if(row.status!=='active')return ['expired','denied','revoked'].includes(row.status)?row.status:'unverified';
  if(row.revoked_at)return 'revoked';
  if(row.expires_at!=null && !(Date.parse(row.expires_at)>now))return 'expired';
  if(row.starts_at!=null && !(Date.parse(row.starts_at)<=now))return 'scheduled';
  return 'active';
}

export async function mount():Promise<void>{
  const root=document.querySelector<HTMLElement>('#app');
  if(!root)throw new Error('Missing #app');
  if(root.dataset.pageOwner!==OWNER)return;
  const user=getAuthSnapshot().user;
  if(!user){location.replace('/tap-in.html?next=%2Fcreator-dimensions.html');return;}
  const mountEpoch=root.dataset.pageEpoch??'';
  const lifetime=new AbortController();
  const isCurrent=()=>!lifetime.signal.aborted && getAuthSnapshot().user?.id===user.id &&
    root.dataset.pageOwner===OWNER && root.dataset.pageEpoch===mountEpoch;
  const params=new URLSearchParams(location.search);
  const keyParam=params.get('dimension');
  const requested=keys.find(k=>k===keyParam);
  const entering=params.get('mode')==='enter'?requested:undefined;
  root.innerHTML=`<main class="dimension-shell"><div class="dimension-wrap">
    <header class="dimension-head" data-creator-header>
      <a href="/creator.html" aria-label="Back to Creator Studio">←</a><h1>Creator Dimensions</h1>
    </header>
    <section id="dimensionHero" class="dimension-hero" aria-labelledby="dimensionHeroTitle">
      <div><span id="dimensionState">Creator access</span>
        <h2 id="dimensionHeroTitle">Beyond the door</h2>
        <p id="dimensionHeroCopy">Each space has its own access request. Check the fee and approval status below.</p>
        <a id="dimensionDirectory" href="/rb-secret-door.html">World directory ↗</a>
      </div>
    </section>
    <section id="dimensionSummary" class="dimension-summary" aria-label="Your access"></section>
    <div class="dimension-check">
      <p id="dimensionStatus" role="status"></p>
      <button type="button" id="dimensionRefresh">Refresh access</button>
    </div>
    <section id="dimensionGrid" class="dimension-grid" aria-label="Creator spaces"></section>
  </div></main>`;
  const el=(id:string)=>root.querySelector<HTMLElement>('#'+id)!;
  const grid=el('dimensionGrid'),summary=el('dimensionSummary'),status=el('dimensionStatus');
  const hero=el('dimensionHero'),directory=el('dimensionDirectory') as HTMLAnchorElement;
  const retry=el('dimensionRefresh') as HTMLButtonElement;
  let loading=false,requesting=false,queued=false,entryAwarded=false,firstVisit=true;
  let refreshTimer:number|undefined,expiryTimer:number|undefined;
  let channel:ReturnType<typeof supabase.channel>|null=null;
  const setStatus=(message:string,error=false)=>{
    if(!isCurrent())return;
    status.textContent=message;
    status.dataset.error=String(error);
  };
  function setHero(key?:DimensionKey){
    hero.dataset.dimension=key??'gate';
    el('dimensionState').textContent=key?'Access active':'Creator access';
    el('dimensionHeroTitle').textContent=key?DETAILS[key].label:'Beyond the door';
    el('dimensionHeroCopy').textContent=key?DETAILS[key].description:'Each space has its own access request. Check the fee and approval status below.';
    directory.href=key?'/creator-dimensions.html':'/rb-secret-door.html';
    directory.textContent=key?'← All dimensions':'World directory ↗';
  }
  const stat=(title:string,value:string)=>`<article><strong>${esc(value)}</strong><small>${title}</small></article>`;
  function renderWorkspace(key:DimensionKey,access:Access){
    const detail=DETAILS[key];
    setHero(key);
    summary.innerHTML=stat('Access','Active')+stat('Entry fee',price(access.fee_cents,access.currency)??'Unreported')+stat('Tools',String(detail.cards.length));
    grid.innerHTML=detail.cards.map(card=>`<article class="dimension-card workspace-card">
      <span class="dimension-kind">${esc(card.eyebrow)}</span><h3>${esc(card.title)}</h3>
      <p>${esc(card.body)}</p>
      <a class="dimension-btn primary" href="${esc(card.href)}" aria-label="Open ${esc(card.title)}">Open ↗</a>
    </article>`).join('');
    if(!entryAwarded){
      entryAwarded=true;
      void supabase.rpc('rb_award_xp',{p_event_key:'section_visit',p_section:'creator',p_source_table:'creator_dimension_access',p_source_id:access.id,p_amount:8});
    }
    if(access.expires_at){
      const expires=Date.parse(access.expires_at);
      const check=()=>{
        if(!isCurrent())return;
        const left=expires-Date.now();
        if(left>0){expiryTimer=window.setTimeout(check,Math.min(left,2147483647));return;}
        grid.replaceChildren();summary.replaceChildren();setHero();void load();
      };
      check();
    }
    setStatus(detail.label+' is open.');
  }
  function renderGate(rules:Rule[],access:Access[],now:number){
    setHero();
    const spaces=keys.map(key=>{
      const row=access.find(a=>a.dimension_key===key);
      const rule=rules.find(r=>r.route_key==='dimension_'+key);
      return {key,row,amount:price(rule?.entry_cost_cents),state:accessState(row,now)};
    });
    const count=(value:string)=>String(spaces.filter(space=>space.state===value).length);
    summary.innerHTML=stat('Dimensions',String(spaces.length))+stat('Active',count('active'))+stat('Pending',count('pending'));
    grid.innerHTML=spaces.map(({key,row,amount,state})=>{
      const detail=DETAILS[key],active=state==='active',pending=state==='pending';
      const prior=state==='reset'||state==='expired'||state==='denied'||state==='revoked';
      const label=state==='reset'?'Reset':state==='locked'?'Not requested':state;
      const canApply=amount!==null && (state==='locked'||prior) && row?.status!=='active';
      const fee=active||pending?price(row?.fee_cents,row?.currency):amount;
      const action=active
        ? `<a class="dimension-btn primary" data-enter="${key}" href="/creator-dimensions.html?dimension=${key}&amp;mode=enter">Enter ${esc(detail.label)} →</a>`
        :canApply
          ? `<button type="button" class="dimension-btn" data-request="${key}" aria-label="${prior?'Request again':'Request access'} for ${esc(detail.label)}">${prior?'Request again':'Request access'}</button>`
          : `<span class="dimension-note">${pending?'Awaiting approval':state==='scheduled'?'Opens on your start date':!amount?'Price unavailable':'Access needs review'}</span>`;
      return `<article class="dimension-card" id="space-${key}" data-state="${esc(state)}" tabindex="-1">
        <div class="dimension-title"><h3>${esc(detail.label)}</h3><span>${esc(label)}</span></div>
        <p>${esc(detail.description)}</p>
        <div class="dimension-meta"><div><small>Entry fee</small><strong>${esc(fee??'Unavailable')}</strong></div>${action}</div>
      </article>`;
    }).join('');
    for(const button of grid.querySelectorAll<HTMLButtonElement>('[data-request]')){
      const key=keys.find(k=>k===button.dataset.request);
      if(key)button.onclick=()=>void requestAccess(key,button);
    }
    if(entering)setStatus('You need active access to enter '+DETAILS[entering].label+'.',true);
    else if(spaces.some(space=>space.state==='reset'))setStatus('You can apply again for reset spaces.');
    else setStatus('Access checked.');
    if(requested&&firstVisit){
      const target=el('space-'+requested);
      target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
    }
  }
  function syncButtons(){
    retry.disabled=loading||requesting;
    grid.querySelectorAll<HTMLButtonElement>('[data-request]').forEach(b=>b.disabled=loading||requesting||b.dataset.uncertain==='true');
  }
  async function requestAccess(key:DimensionKey,button:HTMLButtonElement){
    if(!isCurrent()||loading||requesting||button.disabled)return;
    requesting=true;syncButtons();
    button.textContent='Sending…';setStatus('Sending request for '+DETAILS[key].label+'…');
    let confirmed=false;
    try{
      const {data,error}=await supabase.rpc('rb_creator_request_dimension',{p_dimension_key:key});
      const result=data as {ok?:boolean;access?:Access}|null;
      if(!isCurrent())return;
      confirmed=!error && result?.ok===true && result.access?.dimension_key===key;
    }catch{/* An uncertain response must be checked before submitting again. */}
    finally{requesting=false;}
    if(!isCurrent())return;
    if(!confirmed){
      button.dataset.uncertain='true';button.textContent='Check status';
      setStatus('Could not confirm your request. Refresh access before trying again.',true);
      syncButtons();retry.focus();return;
    }
    await load();
  }
  async function load(){
    if(!isCurrent())return;
    if(loading||requesting){queued=true;return;}
    queued=false;loading=true;syncButtons();setStatus('Checking access…');
    try{
      const {data,error}=await supabase.rpc('rb_creator_dimension_snapshot');
      if(!isCurrent())return;
      const snapshot=data as Snapshot|null;
      if(error||!snapshot||!Array.isArray(snapshot.rules)||!Array.isArray(snapshot.access)||
        (snapshot.profile?.id && snapshot.profile.id!==user?.id))throw Error('Access unavailable');
      clearTimeout(expiryTimer);
      const now=Date.now(),row=snapshot.access.find(a=>a.dimension_key===entering);
      if(entering&&row&&accessState(row,now)==='active')renderWorkspace(entering,row);
      else renderGate(snapshot.rules,snapshot.access,now);
      firstVisit=false;
    }catch{
      if(!isCurrent())return;
      clearTimeout(expiryTimer);grid.replaceChildren();summary.replaceChildren();setHero();
      setStatus('Access could not be verified. Refresh to try again.',true);
    }finally{
      loading=false;
      if(isCurrent()){
        syncButtons();
        if(queued){queued=false;void load();}
      }
    }
  }
  const refresh=()=>{
    if(!isCurrent()||document.visibilityState!=='visible')return;
    clearTimeout(refreshTimer);refreshTimer=window.setTimeout(()=>void load(),180);
  };
  const cleanup=()=>{
    if(lifetime.signal.aborted)return;
    lifetime.abort();clearTimeout(refreshTimer);clearTimeout(expiryTimer);
    if(channel)void supabase.removeChannel(channel);
    channel=null;
  };
  const {signal}=lifetime;
  (window as Window & {__rbPageCleanup?:()=>void}).__rbPageCleanup=cleanup;
  window.addEventListener('pagehide',cleanup,{once:true,signal});
  document.addEventListener('visibilitychange',refresh,{signal});
  window.addEventListener('online',refresh,{signal});
  retry.onclick=()=>void load();
  await load();
  if(!isCurrent())return;
  channel=supabase.channel(`creator-dimensions:${user.id}:${mountEpoch}`).on('postgres_changes',{
    event:'*',schema:'public',table:'creator_dimension_access',filter:`user_id=eq.${user.id}`
  },refresh).subscribe();
}
