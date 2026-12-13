import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import './creator-layout.css';
import {dimensionAction,testAccess} from './dimension-client';
import './creator-dimensions.css';

import {dimensions as DETAILS,dimensionKeys as keys,entryPath,worldPath,type DimensionKey} from './dimension-routes';
type Rule = { route_key:string; route_path:string; entry_cost_cents:number|null; metadata:Record<string,unknown>|null };
type Access = { id:string; dimension_key:DimensionKey; status:string; fee_cents:number; currency:string; payment_provider?:string|null; payment_reference?:string|null; approved_at:string|null; expires_at:string|null; starts_at?:string|null; revoked_at?:string|null; metadata?:{dimension_test?:string;request_history?:Array<{reason?:string}>} };
type Snapshot = { rules:Rule[]; access:Access[]; profile?:{id?:string} };
type WorkspaceCard = { eyebrow:string; title:string; body:string; href:string };

const OWNER = 'rich-bizness-creator-dimensions-v3';
const tools: Record<DimensionKey,WorkspaceCard[]> = {
  on_the_go:[
    {eyebrow:'Provider',title:'Driver sessions',body:'Switch to provider mode and choose when to enable location.',href:'/on-the-go-dash.html?mode=provider'},
    {eyebrow:'Dispatch',title:'Pickup and delivery',body:'Search available services, request a quote and review bookings.',href:'/on-the-go-dash.html?mode=customer#marketplace'},
    {eyebrow:'Earnings',title:'Creator balances',body:'See your shared wallet and recent Live receipts.',href:'/creator.html?lane=money'},
    {eyebrow:'Identity',title:'Driver profile',body:'Edit the Rich ID and profile you use across the app.',href:'/edit-profile.html'},
  ],
  dash_businesses:[
    {eyebrow:'Organizations',title:'Business registration',body:'Register a business, manage invitations and view memberships.',href:worldPath('dash_businesses')+'#organization-workspace'},
    {eyebrow:'Sales',title:'Seller orders',body:'Review your recent sales, payment status and fulfillment.',href:'/store.html?view=sales'},
    {eyebrow:'Products',title:'Product images',body:'Upload a public product photo to your store.',href:'/upload.html?route=store-product'},
    {eyebrow:'Alerts',title:'Business notifications',body:'See order, sales and payout alerts.',href:'/notifications.html?filter=money'},
  ],
  private_world:[
    {eyebrow:'Worlds',title:'Meta',body:'Choose a world and view the rooms available to your Rich ID.',href:'/meta.html'},
    {eyebrow:'Messages',title:'Rich-DM',body:'Open private conversations and calls.',href:'/messages.html'},
    {eyebrow:'Events',title:'Private Live',body:'Prepare an invitation-only room. Start when you are ready.',href:'/live.html?studio=private'},
    {eyebrow:'Identity',title:'Avatar Lobby',body:'Visit the 3D lobby with your saved character.',href:'/avatar.html'},
  ],
  movies:[
    {eyebrow:'Screenings',title:'Watch',body:'Open Watch for videos and replays.',href:'/watch.html'},
    {eyebrow:'Premieres',title:'Set up a premiere',body:'Choose room access in Live before you broadcast.',href:'/live.html?studio=premiere'},
    {eyebrow:'Promotion',title:'Public trailer',body:'Publish a trailer to the public Gallery. Use footage intended for everyone.',href:'/upload.html?route=gallery'},
    {eyebrow:'Audience',title:'Media notifications',body:'See video, Watch and Gallery updates.',href:'/notifications.html?filter=media'},
  ],
};
const esc=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
function price(cents:number|null|undefined,currency='usd'){
  if(typeof cents!=='number'||!Number.isSafeInteger(cents)||cents<0)return null;
  try{return new Intl.NumberFormat('en-US',{style:'currency',currency}).format(cents/100);}
  catch{return null;}
}

// The account vault and approval for a specific space are independent.
function accessState(row:Access|undefined,now:number){
  if(!row)return 'locked';
  // A test receipt cannot travel into the regular app, even in a copied dataset.
  if(!testAccess&&(row.payment_provider==='stripe_test'||row.metadata?.dimension_test))return 'unverified';
  if(testAccess&&row.metadata?.dimension_test==='review')return 'review';
  if(testAccess&&row.status==='active'&&
    (row.metadata?.dimension_test!=='paid'||row.payment_provider!=='stripe_test'||!row.approved_at||
      !/^pi_[A-Za-z0-9]+$/.test(row.payment_reference??'')))return 'unverified';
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
  const checkoutReturn=testAccess?params.get('checkout'):null;
  let receiptChecks=0,receiptTimer:number|undefined;
  const entering=params.get('mode')==='enter'?requested:undefined;
  root.innerHTML=`<main class="dimension-shell"><div class="dimension-wrap">
    <header class="dimension-head" data-creator-header>
      <a href="/creator.html" aria-label="Back to Creator Studio">←</a><h1>Creator Dimensions</h1>
    </header>
    <section id="dimensionHero" class="dimension-hero" aria-labelledby="dimensionHeroTitle">
      <div><span id="dimensionState">Creator access</span>
        <h2 id="dimensionHeroTitle">Beyond the door</h2>
        <p id="dimensionHeroCopy">Each space has its own access request. Check the fee and approval status below.</p>
        <a id="dimensionWorld" hidden></a>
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
    const world=el('dimensionWorld') as HTMLAnchorElement;
    world.hidden=key!=='movies';
    if(key==='movies'){
      world.href=worldPath(key);
      world.textContent='Global Entertainment ↗︎';
    }
    directory.href=key?'/creator-dimensions.html':'/rb-secret-door.html';
    directory.textContent=key?'← All dimensions':'World directory ↗';
  }
  const stat=(title:string,value:string)=>`<article><strong>${esc(value)}</strong><small>${title}</small></article>`;
  function renderWorkspace(key:DimensionKey,access:Access){
    const detail=DETAILS[key],cards=tools[key];
    setHero(key);
    summary.innerHTML=stat('Access','Active')+stat('Entry fee',price(access.fee_cents,access.currency)??'Unreported')+stat('Tools',String(cards.length));
    grid.innerHTML=cards.map(card=>`<article class="dimension-card workspace-card" data-space="${key}">
      <span class="dimension-kind">${esc(card.eyebrow)}</span><h3>${esc(card.title)}</h3>
      <p>${esc(card.body)}</p>
      <a class="dimension-btn primary" href="${esc(card.href)}" aria-label="Open ${esc(card.title)}">Open ${esc(card.title)} →</a>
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
      return {key,row,amount:price(rule?.entry_cost_cents),state:rule?accessState(row,now):'unavailable'};
    });
    const count=(value:string)=>String(spaces.filter(space=>space.state===value).length);
    summary.innerHTML=stat('Dimensions',String(spaces.length))+stat('Active',count('active'))+stat('Pending',count('pending'));
    grid.innerHTML=spaces.map(({key,row,amount,state})=>{
      const detail=DETAILS[key],active=state==='active',pending=state==='pending';
      const prior=state==='reset'||state==='expired'||state==='denied'||state==='revoked';
      const label=state==='reset'?'Reset':state==='locked'?'Not requested':state==='review'?'Under review':state;
      const canApply=amount!==null && (state==='locked'||prior) && row?.status!=='active';
      const fee=active||pending?price(row?.fee_cents,row?.currency):amount;
      const phase=testAccess&&pending?row?.metadata?.dimension_test:undefined;
      const payable=(phase==='ready'||phase==='open')&&!!row?.approved_at&&fee!==null&&fee===amount;
      const note=phase==='processing'?'Confirming payment':phase==='expired'?'Checkout expired · Awaiting review':
        phase==='failed'?'Payment failed · Awaiting review':phase==='ready'||phase==='open'?'Price needs review':'Awaiting approval';
      const action=payable
        ? `<button type="button" class="dimension-btn primary" data-checkout="${key}">${phase==='open'?'Resume test checkout':'Pay in test mode'}</button>`
        :active
        ? `<a class="dimension-btn primary" data-enter="${key}" href="${esc(entryPath(key))}">Enter ${esc(detail.label)} →</a>`
        :canApply
          ? `<button type="button" class="dimension-btn" data-request="${key}" aria-label="${prior?'Request again':'Request access'} for ${esc(detail.label)}">${prior?'Request again':'Request access'}</button>`
          : `<span class="dimension-note">${pending?note:state==='scheduled'?'Opens on your start date':!amount?'Price unavailable':'Access needs review'}</span>`;
      return `<article class="dimension-card" id="space-${key}" data-space="${key}" data-state="${esc(state)}" tabindex="-1">
        <img class="dimension-cover" src="${detail.art}" alt="" decoding="async">
        <div class="dimension-title"><h3>${esc(detail.label)}</h3><span>${esc(payable?'Approved':label)}</span></div>
        <p>${esc(detail.description)}</p>
        <div class="dimension-meta"><div><small>Entry fee</small><strong>${esc(fee??'Unavailable')}</strong></div>${action}</div>
      </article>`;
    }).join('');
    for(const button of grid.querySelectorAll<HTMLButtonElement>('[data-request]')){
      const key=keys.find(k=>k===button.dataset.request);
      if(key)button.onclick=()=>void requestAccess(key,button);
    }
    for(const button of grid.querySelectorAll<HTMLButtonElement>('[data-checkout]')){
      const row=access.find(a=>a.dimension_key===button.dataset.checkout);
      if(row)button.onclick=()=>void openCheckout(row,button);
    }
    clearTimeout(receiptTimer);
    const focus=spaces.find(space=>space.key===requested);
    if(checkoutReturn==='return'&&focus?.state==='pending'&&['ready','open','processing'].includes(focus.row?.metadata?.dimension_test??'')){
      const pay=grid.querySelector<HTMLButtonElement>('[data-checkout="'+requested+'"]');
      if(pay){pay.dataset.uncertain='true';pay.textContent='Confirming payment';}
      setStatus('Waiting for a verified test receipt. Refresh access to check again.');
      if(receiptChecks++<3)receiptTimer=window.setTimeout(()=>void load(),3000);
    }else if(checkoutReturn==='cancel'&&focus?.state==='pending'&&focus.row?.metadata?.dimension_test==='open')
      setStatus('You left checkout. No access has been granted.');
    else if(entering)setStatus('Access for '+DETAILS[entering].label);
    else if(spaces.some(space=>space.state==='reset'))setStatus('You can apply again for reset spaces.');
    else setStatus('Access checked.');
    if(requested&&firstVisit){
      const target=el('space-'+requested);
      target.focus({preventScroll:true});target.scrollIntoView({block:'center'});
    }
  }
  function syncButtons(){
    retry.disabled=loading||requesting;
    grid.querySelectorAll<HTMLButtonElement>('[data-request],[data-checkout]').forEach(b=>b.disabled=loading||requesting||b.dataset.uncertain==='true');
  }
  async function openCheckout(row:Access,button:HTMLButtonElement){
    if(!user||!isCurrent()||loading||requesting||button.disabled)return;
    requesting=true;syncButtons();setStatus('Checking the approved price…');
    try{
      const result=await dimensionAction(user.id,isCurrent,lifetime.signal,{action:'checkout',id:row.id});
      const target=new URL(result.url??'');
      if(target.origin!=='https://checkout.stripe.com'||target.username||target.password)throw Error('Invalid checkout');
      if(isCurrent())location.assign(target.href);
    }catch{
      if(!isCurrent())return;
      requesting=false;button.dataset.uncertain='true';syncButtons();
      setStatus('Checkout could not be confirmed. Refresh access before trying again.',true);
      retry.focus();
    }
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
      if(entering&&row&&snapshot.rules.some(r=>r.route_key==='dimension_'+entering)&&accessState(row,now)==='active')renderWorkspace(entering,row);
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
    lifetime.abort();clearTimeout(receiptTimer);clearTimeout(refreshTimer);clearTimeout(expiryTimer);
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
