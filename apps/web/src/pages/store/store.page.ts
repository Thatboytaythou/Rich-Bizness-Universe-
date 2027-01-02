import '../../styles/districts.css';
import {secureId,browserSessionId,fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import {bindSectionIdentity} from '../../core/lifecycle/section-identity';
import { supabase } from '../../core/supabase/client';
import '../creator/creator-layout.css';
import {entryPath} from '../creator/dimension-routes';
import './store.css';
import {DOWNLOADS_ROUTE,mountStoreDownloads} from './store.downloads';
import {SELLER_ROUTE,mountSellerWorkspace} from './store.seller-workspace';
import {PRIVATE_PREVIEW_ROUTE,mountPrivateStorePreview} from './store.private-preview';

type Product={id:string;seller_id:string|null;title:string;description:string|null;category:string|null;product_type:string|null;fulfillment_type:string|null;price_cents:number|null;currency:string|null;image_url:string|null;cover_url:string|null;media_url:string|null;preview_url:string|null;inventory_count:number|null;is_digital:boolean|null;is_local:boolean|null;is_featured:boolean|null;city:string|null;state:string|null;location_label:string|null;views:number|null;likes:number|null;sales_count:number|null;marketing_emoji:string|null;created_at:string|null;seller_name:string|null;seller_avatar_url:string|null;seller_rank:string|null};
type CartRow={product_id:string;quantity:number;price_cents:number;currency:string};
type Row=Record<string,any>;
type Channel=ReturnType<typeof supabase.channel>;
type CleanupHost=Window&{__rbPageCleanup?:(()=>void|Promise<void>)|null};
const esc=(v:unknown)=>String(v??'').replace(/[&<>'\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','\"':'&quot;'}[c]??c));
import {assessStoreBag,parseStoreCartPolicy,type StoreCartPolicy} from './store.checkout-eligibility';
import {createCartGate,canReleaseCheckoutKey} from './store.cart-gate';
const money=(c:unknown,currency='usd')=>new Intl.NumberFormat('en-US',{style:'currency',currency:String(currency||'usd').toUpperCase()}).format(Number(c??0)/100);
const art=(p:Product)=>p.image_url||p.cover_url||'';
const productImage=(p:Product,detail=false)=>{const url=detail?p.cover_url||art(p):art(p);return url?`<img src="${esc(url)}" alt="${esc(p.title)}" loading="lazy" decoding="async">`:'<div class="store-no-art" aria-label="No product image available">✧<small>Image coming soon</small></div>';};

export async function mount():Promise<void>{
 const root=document.querySelector<HTMLElement>('#app');if(!root)throw new Error('Missing #app mount');
 const mountEpoch=root.dataset.pageEpoch??'';
 let disposed=false,requestEpoch=0;
 const identity=bindSectionIdentity(root);
 const isCurrent=()=>identity.current()&&!disposed&&root.dataset.pageEpoch===mountEpoch&&root.dataset.pageOwner==='rich-bizness-store-v2';
 const auth=getAuthSnapshot(),user=auth.user,userId=user?.id??null;
 const params=new URLSearchParams(location.search);
 if(params.get('view')==='private-preview'){
  if(!userId){identity.dispose();location.replace('/tap-in.html?next='+encodeURIComponent(PRIVATE_PREVIEW_ROUTE));return;}
  const stop=mountPrivateStorePreview(root,userId,isCurrent);
  (window as CleanupHost).__rbPageCleanup=()=>{if(disposed)return;disposed=true;stop();identity.dispose();};
  return;
 }
 if(params.get('view')==='seller'){
  if(!userId){identity.dispose();location.replace('/tap-in.html?next='+encodeURIComponent(SELLER_ROUTE));return;}
  const stop=mountSellerWorkspace(root,userId,isCurrent);
  const cleanup=()=>{if(disposed)return;disposed=true;stop();identity.dispose();window.removeEventListener('pagehide',cleanup);};
  (window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',cleanup,{once:true});return;
 }
 if(params.get('view')==='downloads'){
  if(!userId){identity.dispose();location.replace('/tap-in.html?next='+encodeURIComponent(DOWNLOADS_ROUTE));return;}
  const stop=mountStoreDownloads(root,userId,isCurrent);
  const cleanup=()=>{if(disposed)return;disposed=true;stop();identity.dispose();window.removeEventListener('pagehide',cleanup);};
  (window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',cleanup,{once:true});return;
 }
 if(params.get('view')==='sales'&&!params.has('payment')&&!params.has('checkout')&&!params.has('session_id')){
   if(!userId){identity.dispose();location.replace('/tap-in.html?next='+encodeURIComponent('/store.html?view=sales'));return;}
   root.innerHTML=`<main class="dimension-shell"><div class="dimension-wrap seller-orders">
     <header data-creator-header><a href="${esc(entryPath('dash_businesses'))}" aria-label="Back to Dash Businesses">←</a><h1>Seller orders</h1></header>
     <nav><a href="/store.html">Open Store</a><button type="button">Refresh orders</button></nav>
     <p role="status"></p><ol aria-label="Recent sales"></ol>
   </div></main>`;
   const status=root.querySelector<HTMLElement>('[role="status"]')!,list=root.querySelector('ol')!;
   const retry=root.querySelector<HTMLButtonElement>('.seller-orders nav button')!;
   const controller=new AbortController();
   const cleanup=()=>{
     disposed=true;controller.abort();identity.dispose();retry.onclick=null;
     window.removeEventListener('pagehide',cleanup);
   };
   (window as CleanupHost).__rbPageCleanup=cleanup;
   window.addEventListener('pagehide',cleanup,{once:true});
   const loadSales=async()=>{
     if(!isCurrent()||retry.disabled)return;
     retry.disabled=true;status.textContent='Checking your sales…';list.replaceChildren();
     try{
       const {data,error}=await supabase.from('store_orders')
         .select('id,seller_id,product_name,quantity,payment_status,order_status,created_at')
         .eq('seller_id',userId).order('created_at',{ascending:false}).limit(20).abortSignal(controller.signal);
       if(!isCurrent())return;
       if(error||!Array.isArray(data))throw new Error('Orders unavailable');
       const sales=data.filter(order=>order.seller_id===userId);
       status.textContent=sales.length?'Your latest '+sales.length+' seller '+(sales.length===1?'order':'orders'):'No seller orders yet.';
       list.innerHTML=sales.map(row=>`<li><small>${esc(typeof row.created_at==='string'?new Date(row.created_at).toLocaleDateString():'Date unavailable')} · Qty ${esc(row.quantity)}</small>
         <strong>${esc(row.product_name||'Store item')}</strong>
         <span>Payment · ${esc(row.payment_status||'Unknown')}</span>
         <span>Order · ${esc(row.order_status||'Unknown')}</span></li>`).join('');
     }catch{if(isCurrent())status.textContent='Could not load your sales. Refresh orders to try again.';}
     finally{if(isCurrent())retry.disabled=false;}
   };
   retry.onclick=loadSales;
   await loadSales();return;
 }
 const anonId=browserSessionId('rb_store_anon');
 const checkoutReturn=params.get('checkout');
 root.innerHTML=`<main class="store-shell"><div class="store-wrap">
 <header class="store-head"><a href="/portal.html" aria-label="Back to Portal">←</a><div><p>RICH BIZNESS · MARKETPLACE</p><h1>Store</h1></div><button id="cartPill" class="store-cart-pill" aria-label="Open shopping bag">BAG · 0</button></header>
 ${checkoutReturn==='return'||checkoutReturn==='cancelled'?`<section class="store-return" aria-label="Checkout status"><h2>${checkoutReturn==='return'?'Check your purchase':'Checkout closed'}</h2><p>${checkoutReturn==='return'?'Returning from checkout does not confirm payment. A verified purchase appears in My downloads automatically after settlement.':'No payment is confirmed by this return. If you started checkout, verify that same request before trying again.'}</p><div class="store-hero-actions"><a class="store-btn primary" href="${DOWNLOADS_ROUTE}">My downloads</a><button id="reviewCheckout" class="store-btn">Review bag &amp; payment</button></div></section>`:''}
 <section class="store-hero"><div class="store-hero-copy"><span>THE RICH BIZNESS MARKET</span><h2>Wear your <em>universe.</em></h2><p>Original gear, independent creators and digital drops. Discover what belongs in your world.</p><div class="store-hero-actions"><button class="store-btn primary" id="browseDrops">Explore drops ↓</button><a class="store-btn" href="${SELLER_ROUTE}">Sell a drop</a></div></div></section>
 <nav class="store-network" aria-label="Store destinations"><a href="#storeCatalog">Shop</a>${userId?`<button id="myOrders">My orders</button><a href="${DOWNLOADS_ROUTE}">Downloads</a><a href="${SELLER_ROUTE}">Seller studio</a>`:'<a href="/tap-in.html?next=%2Fstore.html">Tap In</a>'}<a href="/creator.html">Creators</a><a href="/creator.html#elite-career">Elite Business</a><a href="${SELLER_ROUTE}">Sell a drop</a><a href="/feed.html?section=store">Store feed</a><a href="/watch.html?lane=feed">Watch drops</a><a href="/gaming.html">Game store</a><a href="/messages.html">Rich DM</a><a href="/profile.html${userId?`?id=${encodeURIComponent(userId)}`:''}">Profile</a></nav>
 <section id="storeCatalog" class="store-catalog" aria-label="Product catalog"><div class="store-catalog-heading"><div><span>THE COLLECTION</span><h2>Discover drops</h2></div><button id="storeRefresh" class="store-btn" aria-label="Refresh products">↻ Refresh</button></div>
 <section class="store-toolbar"><label class="store-search-label"><span>Search drops</span><input id="searchInput" class="store-search" type="search" placeholder="Products, sellers, categories…"></label><label class="store-sort-label"><span>Sort</span><select id="storeSort"><option value="default">Featured + new</option><option value="new">Newest</option><option value="price">Price (low to high)</option><option value="liked">Most liked</option></select></label><div id="filters" class="store-filters" role="group" aria-label="Filter products"></div></section>
 <div class="store-results"><span id="storeResultCount" aria-live="polite">Loading products…</span><button id="storeReset" class="store-link">Clear filters</button></div><section id="grid" class="store-grid"></section><p id="status" class="store-status" role="status"></p></section>
 <details class="store-account"><summary>My marketplace activity</summary><section id="storeMetrics" class="store-metrics"></section></details>
 </div></main><div id="drawer" class="store-drawer"><section class="store-modal" role="dialog" aria-modal="true" aria-label="Store details"><div id="modalContent"></div><p class="store-modal-status" role="status"></p></section></div>`;

 const q=<T extends Element>(selector:string)=>root.querySelector<T>(selector)!;
 const grid=q<HTMLElement>('#grid'),filters=q<HTMLElement>('#filters'),status=q<HTMLElement>('#status'),drawer=q<HTMLElement>('#drawer'),modal=q<HTMLElement>('#modalContent'),cartPill=q<HTMLButtonElement>('#cartPill'),search=q<HTMLInputElement>('#searchInput'),metrics=q<HTMLElement>('#storeMetrics');
 let products:Product[]=[],cart=new Map<string,CartRow>(),liked=new Set<string>(),orders:Row[]=[],seller:Row|null=null,balance:Row|null=null,filter='all',query='',sort='default',catalogReady=false,active:Product|null=null,commentChannel:Channel|null=null,catalogChannel:Channel|null=null,loading=false,pending=false,commentLoading=false,statusTimer:number|undefined,checkoutBusy=false;const checkoutStorage=userId?'rb_store_checkout_v2:'+userId:null;const readCheckoutKey=()=>{try{const key=checkoutStorage?sessionStorage.getItem(checkoutStorage):null;return key&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(key)?key:null;}catch{return null;}};const cartGate=createCartGate(readCheckoutKey());let userStateVerified=false,checkoutPolicy:StoreCartPolicy=null,bagRequest=0;
 const note=(v:string)=>{if(!isCurrent())return;status.textContent=v;const ds=q<HTMLElement>('.store-modal-status');ds.textContent=v;clearTimeout(statusTimer);statusTimer=window.setTimeout(()=>{if(isCurrent()&&status.textContent===v)status.textContent='';if(ds.textContent===v)ds.textContent='';},3200)};
 const renderCartCount=()=>{if(!isCurrent())return;const n=[...cart.values()].reduce((a,b)=>a+Number(b.quantity||0),0);cartPill.textContent=`BAG · ${n}`;cartPill.setAttribute('aria-label',`Open shopping bag, ${n} items`);};
 const loadUserState=async(epoch:number)=>{if(!userId){cart.clear();liked.clear();orders=[];seller=null;balance=null;renderCartCount();return;}const cartRevision=cartGate.revision;const results=await Promise.all([supabase.from('store_cart_items').select('product_id,quantity,price_cents,currency').eq('user_id',userId),supabase.from('product_likes').select('product_id').eq('user_id',userId),supabase.from('store_orders').select('id,buyer_id,seller_id,product_name,quantity,payment_status,order_status,created_at').or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).order('created_at',{ascending:false}).limit(20),supabase.from('store_seller_profiles').select('seller_name,display_name').eq('user_id',userId).maybeSingle(),supabase.from('creator_available_balances').select('available_cents,currency').eq('artist_user_id',userId).maybeSingle()]);if(!isCurrent()||epoch!==requestEpoch)return;if(results.some(result=>result.error)){userStateVerified=false;throw Error('Private store state unavailable. Checkout paused.');}const [{data:c},{data:l},{data:o},{data:s},{data:b}]=results;userStateVerified=true;if(cartRevision===cartGate.revision&&!cartGate.busy)cart=new Map((c??[]).map((r:any)=>[String(r.product_id),r]));liked=new Set((l??[]).map((r:any)=>String(r.product_id)));orders=(o??[]) as Row[];seller=(s??null) as Row|null;balance=(b??null) as Row|null;renderCartCount();};
 const renderMetrics=()=>{if(!isCurrent())return;metrics.innerHTML=`<article><small>MARKET DROPS</small><strong>${products.length}</strong><span>Connected products</span></article><article><small>MY ORDERS</small><strong>${userStateVerified?orders.length:'—'}</strong><span>${user?userStateVerified?'Latest buyer + seller activity':'Account data unavailable':'Tap In to sync'}</span></article><article><small>AVAILABLE</small><strong>${userStateVerified?money(balance?.available_cents??0,balance?.currency??'usd'):'—'}</strong><span>Creator balance</span></article><article><small>SELLER</small><strong>${userStateVerified?(seller?'ACTIVE':'NOT SET'):'—'}</strong><span>${esc(seller?.seller_name||seller?.display_name||'Build your storefront')}</span></article>`;};
 const categories=()=>['all','featured','digital','local',...(userId?['saved']:[]),...Array.from(new Set(products.map(p=>p.category||'general')))].filter((v,i,a)=>a.indexOf(v)===i);
 const renderFilters=()=>{if(!isCurrent())return;filters.innerHTML=categories().map(v=>`<button class="store-chip ${filter===v?'active':''}" data-filter="${esc(v)}" aria-pressed="${filter===v}">${esc(v==='all'?'All drops':v==='saved'?'Saved':v)}</button>`).join('');filters.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(b=>b.onclick=()=>{if(!isCurrent())return;filter=b.dataset.filter||'all';renderFilters();renderGrid();});};
 const visible=()=>{const rows=products.filter(p=>{const matches=filter==='all'||filter===p.category||(filter==='saved'&&liked.has(p.id))||(filter==='featured'&&p.is_featured)||(filter==='digital'&&p.is_digital)||(filter==='local'&&p.is_local);return matches&&`${p.title} ${p.description??''} ${p.category??''} ${p.seller_name??''}`.toLowerCase().includes(query.toLowerCase());});if(sort==='new')rows.sort((a,b)=>String(b.created_at??'').localeCompare(String(a.created_at??'')));if(sort==='price')rows.sort((a,b)=>String(a.currency??'usd').localeCompare(String(b.currency??'usd'))||Number(a.price_cents??0)-Number(b.price_cents??0));if(sort==='liked')rows.sort((a,b)=>Number(b.likes??0)-Number(a.likes??0));return rows;};
 const renderGrid=()=>{if(!isCurrent())return;const rows=visible();q<HTMLElement>('#storeResultCount').textContent=catalogReady?`${rows.length} of ${products.length} drops`:'Catalog unavailable';grid.innerHTML=rows.length?rows.map(p=>`<article class="store-card"><div class="store-media">${productImage(p)}<span class="store-badge">${esc(p.marketing_emoji||'💨')} ${esc(p.product_type||'DROP')}</span><button class="store-like ${liked.has(p.id)?'active':''}" data-like="${p.id}" aria-label="Save ${esc(p.title)}" aria-pressed="${liked.has(p.id)}">${liked.has(p.id)?'♥':'♡'}</button></div><div class="store-card-body"><div class="store-seller"><img src="${esc(p.seller_avatar_url||'/brand/icons/profile-placeholder.svg')}" alt=""><div><strong>${esc(p.seller_name||'Rich Seller')}</strong><small>${esc(p.seller_rank||'Seller')}</small></div></div><h3>${esc(p.title)}</h3><p>${esc((p.description||'').slice(0,120))}</p><div class="store-price-row"><span class="store-price">${money(p.price_cents,p.currency||'usd')}</span><span class="store-meta">${Number(p.views??0).toLocaleString()} views · ${Number(p.likes??0).toLocaleString()} likes</span></div><div class="store-actions"><button class="store-btn primary" data-add="${p.id}">${cart.has(p.id)?'ADD ONE · '+cart.get(p.id)?.quantity:'ADD TO BAG'}</button><button class="store-btn" data-open="${p.id}">VIEW</button></div></div></article>`).join(''):`<div class="store-empty"><span>✧</span><h3>${products.length?'No matching drops':catalogReady?'The next drop starts here':'Catalog could not load'}</h3><p>${products.length?'Change your search or collection.':catalogReady?'No products are published yet. Discover new drops as creators release them.':'Refresh to try again.'}</p>${products.length?'<button id="emptyReset" class="store-btn">Show all drops</button>':catalogReady?`<a class="store-btn" href="${SELLER_ROUTE}">Sell a drop</a>`:''}</div>`;grid.querySelector<HTMLButtonElement>('#emptyReset')?.addEventListener('click',resetFilters);grid.querySelectorAll<HTMLButtonElement>('[data-open]').forEach(b=>b.onclick=()=>{const p=products.find(x=>x.id===b.dataset.open);if(p)void openProduct(p);});grid.querySelectorAll<HTMLButtonElement>('[data-add]').forEach(b=>b.onclick=()=>void setCart(b.dataset.add||'',(cart.get(b.dataset.add||'')?.quantity??0)+1));grid.querySelectorAll<HTMLButtonElement>('[data-like]').forEach(b=>b.onclick=()=>void toggleLike(b.dataset.like||''));};
 const refresh=async()=>{if(!isCurrent())return;if(loading){pending=true;return;}loading=true;const epoch=++requestEpoch;try{const [{data,error}]=await Promise.all([supabase.rpc('rb_store_catalog',{p_limit:120}),loadUserState(epoch).catch(()=>{if(isCurrent()){userStateVerified=false;note('Account data unavailable. Refresh before checkout.');}})]);if(!isCurrent()||epoch!==requestEpoch)return;if(error)throw error;catalogReady=true;products=(data??[]) as Product[];renderMetrics();renderFilters();renderGrid();}catch(e){if(isCurrent()){catalogReady=false;products=[];renderFilters();renderGrid();note('Catalog could not load. Please refresh.');}}finally{loading=false;if(pending&&isCurrent()){pending=false;void refresh();}}};
 const setCart=async(id:string,qty:number)=>{if(!isCurrent())return;if(checkoutBusy){note('Secure checkout is being verified. Wait before changing your bag.');return;}if(checkoutPolicy?.mode==='single-copy'&&products.find(p=>p.id===id)?.is_digital===true&&qty>1&&qty>(cart.get(id)?.quantity??0)){note('This digital drop allows one copy per checkout.');return;}if(!userId){location.href='/tap-in.html?next=%2Fstore.html';return;}if(!cartGate.beginCart()){note(cartGate.uncertain?'Checkout needs confirmation before cart edits.':'Cart or checkout is busy.');return;}try{if(qty===0&&catalogReady&&!products.some(p=>p.id===id)){const {error}=await supabase.from('store_cart_items').delete().eq('user_id',userId).eq('product_id',id);if(!isCurrent())return;if(error){note('Could not remove unavailable item. Please refresh.');return;}cart.delete(id);renderCartCount();renderGrid();note('Unavailable item removed.');return;}const {data,error}=await supabase.rpc('rb_store_cart_set',{p_product_id:id,p_quantity:qty});if(!isCurrent())return;if(error){note(error.message);return;}if(qty<=0)cart.delete(id);else cart.set(id,{product_id:id,quantity:Number((data as any)?.quantity??qty),price_cents:Number((data as any)?.price_cents??products.find(p=>p.id===id)?.price_cents??0),currency:String((data as any)?.currency??products.find(p=>p.id===id)?.currency??'usd')});renderCartCount();renderGrid();note(qty<=0?'Removed from cart.':'Cart updated.');}catch{if(isCurrent()){userStateVerified=false;note('Cart update not confirmed. Refresh before checkout.');}}finally{cartGate.finishCart();}};
 const toggleLike=async(id:string)=>{if(!isCurrent())return;if(!userId){location.href='/tap-in.html?next=%2Fstore.html';return;}const {data,error}=await supabase.rpc('rb_store_toggle_like',{p_product_id:id});if(!isCurrent())return;if(error){note(error.message);return;}Boolean((data as any)?.liked)?liked.add(id):liked.delete(id);const p=products.find(x=>x.id===id);if(p)p.likes=Number((data as any)?.count??p.likes??0);renderGrid();};
 const loadComments=async()=>{if(!isCurrent()||!active||commentLoading)return;const activeId=active.id;commentLoading=true;try{const {data}=await supabase.from('store_comments').select('id,body,created_at,user_id,profiles(display_name,username)').eq('product_id',activeId).order('created_at',{ascending:true}).limit(100);if(!isCurrent()||active?.id!==activeId)return;const el=root.querySelector<HTMLElement>('#storeComments');if(el)el.innerHTML=(data??[]).length?(data as any[]).map(c=>`<div class="store-comment"><p>${esc(c.body)}</p><small>${esc(c.profiles?.display_name||c.profiles?.username||'Rich Member')}</small></div>`).join(''):'<div class="store-empty">No comments yet.</div>';}finally{commentLoading=false;}};
 const closeDrawer=async()=>{if(!isCurrent()||checkoutBusy)return;bagRequest++;drawer.classList.remove('open');active=null;if(commentChannel){await supabase.removeChannel(commentChannel);commentChannel=null;}};
 const openProduct=async(p:Product)=>{if(!isCurrent()||checkoutBusy)return;await closeDrawer();if(!isCurrent())return;active=p;drawer.classList.add('open');void supabase.rpc('rb_store_record_view',{p_product_id:p.id,p_anonymous_id:userId?null:anonId});const c=cart.get(p.id);modal.innerHTML=`<div class="store-modal-media">${productImage(p,true)}</div><div class="store-modal-body"><div class="store-modal-head"><div><small>${esc(p.category||'drop')} · ${esc(p.product_type||'product')}</small><h2>${esc(p.title)}</h2></div><button id="closeStore" class="store-close" aria-label="Close">×</button></div><div class="store-detail-grid"><section class="store-panel"><h3>About this drop</h3><p>${esc(p.description||'No description yet.')}</p><p><strong>${money(p.price_cents,p.currency||'usd')}</strong> · ${esc(p.fulfillment_type||'fulfillment')}</p><p>${p.is_local?`Local · ${esc(p.location_label||[p.city,p.state].filter(Boolean).join(', '))}`:''}${p.is_digital?' Digital unlock':''}</p><button id="detailAdd" class="store-btn primary">${c?'UPDATE CART':'ADD TO CART'}</button><section class="store-panel" style="margin-top:14px"><h3>Comments</h3><div id="storeComments" class="store-comments"></div><form id="storeCommentForm" class="store-comment-form"><input id="storeCommentInput" maxlength="2000" placeholder="Ask about this product..."><button class="store-btn primary">POST</button></form></section></section><aside class="store-panel"><h3>Seller</h3><div class="store-seller"><img src="${esc(p.seller_avatar_url||'/brand/icons/profile-placeholder.svg')}" alt=""><div><strong>${esc(p.seller_name||'Rich Seller')}</strong><small>${esc(p.seller_rank||'Seller')}</small></div></div><p>${p.inventory_count??0} available</p><p>${p.sales_count??0} sold · ${p.likes??0} likes</p><a class="store-btn" href="/profile.html${p.seller_id?`?id=${encodeURIComponent(p.seller_id)}`:''}">SELLER PROFILE</a></aside></div></div>`;q<HTMLButtonElement>('#closeStore').onclick=()=>void closeDrawer();q<HTMLButtonElement>('#detailAdd').onclick=()=>void setCart(p.id,(cart.get(p.id)?.quantity??0)+1).then(()=>{if(isCurrent()&&active?.id===p.id){q<HTMLButtonElement>('#detailAdd').textContent=`IN BAG · ${cart.get(p.id)?.quantity??0} | ADD ONE`;}});q<HTMLFormElement>('#storeCommentForm').onsubmit=async e=>{e.preventDefault();if(!userId){location.href='/tap-in.html?next=%2Fstore.html';return;}const input=q<HTMLInputElement>('#storeCommentInput'),body=input.value.trim();if(!body)return;const button=(e.currentTarget as HTMLFormElement).querySelector<HTMLButtonElement>('button')!;button.disabled=true;const {error}=await supabase.from('store_comments').insert({product_id:p.id,user_id:userId,body});if(!isCurrent())return;button.disabled=false;if(error){note(error.message);return;}input.value='';await loadComments();};await loadComments();if(!isCurrent()||active?.id!==p.id)return;commentChannel=supabase.channel(`store-comments:${p.id}:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'store_comments',filter:`product_id=eq.${p.id}`},()=>void loadComments()).subscribe();};
 const runCheckout=async(button:HTMLButtonElement)=>{
  if(!isCurrent()||checkoutBusy||cartGate.busy)return;
  if(!userId||!checkoutStorage){location.href='/tap-in.html?next=%2Fstore.html';return;}
  if(!userStateVerified){note('Refresh your verified store state first.');return;}
  if(!cartGate.uncertain){const assessment=assessStoreBag([...cart.values()],products,catalogReady,checkoutPolicy);if(!assessment.eligible){note(assessment.reason);return;}}
  checkoutBusy=true;button.disabled=true;button.textContent='VERIFYING SECURE CHECKOUT…';
  let confirmed=false,redirecting=false;const previouslyPending=cartGate.uncertain;
  try{
   const session=getAuthSnapshot().session;
   if(!session||session.user.id!==userId)throw Error('Rich ID changed.');
   // New payments must verify deployed readiness before creating a local payment reference.
   // An uncertain previous checkout retains its original reconciliation key.
   if(!previouslyPending){
    const readiness=await fetchJsonWithTimeout('/api/store/checkout?view=readiness',{method:'GET'},8000);
    if(!isCurrent())return;
    if(readiness.response.ok){
     checkoutPolicy=parseStoreCartPolicy(readiness.payload);
     const assessment=assessStoreBag([...cart.values()],products,catalogReady,checkoutPolicy);
     if(!assessment.eligible){note(assessment.reason);return;}
    }
    if(!readiness.response.ok||(readiness.payload as Row|null)?.available!==true){note('Secure online checkout is temporarily unavailable. Your cart is unchanged; no payment was started.');return;}
    if(getAuthSnapshot().session?.user.id!==userId)throw Error('Rich ID changed.');
   }
   const checkoutKey=cartGate.beginCheckout(secureId);if(!checkoutKey)throw Error('Checkout unavailable');
   sessionStorage.setItem(checkoutStorage,checkoutKey);
   if(sessionStorage.getItem(checkoutStorage)!==checkoutKey)throw Error('Secure retry storage unavailable.');
   const {response,payload}=await fetchJsonWithTimeout('/api/store/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({checkoutKey})},30000);
   if(!isCurrent())return;
   const result=(payload??{}) as Row;
   if(result.state==='not_started'&&result.checkoutKey===checkoutKey){
    if(!canReleaseCheckoutKey(result.state,previouslyPending)){note('Earlier checkout remains unconfirmed. No new payment was opened; retain this reference.');return;}
    sessionStorage.removeItem(checkoutStorage);confirmed=true;
    note(result.error==='checkout_not_enabled'?'Online checkout is not enabled yet. Your cart has not been submitted.':'This cart is not eligible for online checkout. No order was submitted.');return;
   }
   if(!response.ok||result.checkoutKey!==checkoutKey)throw Error('Checkout not confirmed');
   if(result.state==='redirect'){
    const target=new URL(String(result.checkoutUrl??''));
    if(target.origin!=='https://checkout.stripe.com'||target.username||target.password)throw Error('Unverified payment destination');
    redirecting=true;location.assign(target.href);return;
   }
   if(result.state==='paid'){
    sessionStorage.removeItem(checkoutStorage);confirmed=true;cart.clear();renderCartCount();
    note('Payment verified by the server. Open My downloads to retrieve your digital purchase.');return;
   }
   if(result.state==='refund_review'||result.state==='review_required'){note('This checkout requires reconciliation. No new payment was opened.');return;}
   note('Payment remains unconfirmed. Retry confirmation with the same checkout.');
  }catch{if(isCurrent())note('Checkout outcome not confirmed. The same request key will be retained; do not pay twice.');}
  finally{
   cartGate.finishCheckout(confirmed);checkoutBusy=false;
   if(isCurrent()&&!redirecting){if(button.isConnected)renderBag();if(confirmed)void refresh();}
  }
 };
 const renderBag=()=>{if(!isCurrent()||checkoutBusy)return;drawer.classList.add('open');active=null;if(commentChannel){void supabase.removeChannel(commentChannel);commentChannel=null;}const rows=[...cart.values()],totals=new Map<string,number>();for(const r of rows){const currency=String(r.currency||'usd').toLowerCase();totals.set(currency,(totals.get(currency)??0)+r.price_cents*r.quantity);}const totalLabel=[...totals].map(([currency,n])=>money(n,currency)).join(' + ')||money(0);const eligibility=assessStoreBag(rows,products,catalogReady,checkoutPolicy);modal.innerHTML=`<div class="store-modal-body"><div class="store-modal-head"><div><small>RICH CART</small><h2>Your Bag</h2></div><button id="closeStore" class="store-close" aria-label="Close">×</button></div><div class="store-cart-list">${rows.length?rows.map(r=>{const p=products.find(x=>x.id===r.product_id);return `<div class="store-cart-item"><div><strong>${esc(p?.title||'Unavailable product')}</strong><small>${money(r.price_cents,r.currency)} × ${r.quantity}</small>${eligibility.invalidIds.includes(r.product_id)?'<small class="store-row-warning">Needs attention</small>':''}<div class="store-row-actions"><button class="store-link" data-remove="${r.product_id}" ${cartGate.uncertain?'disabled':''}>Remove</button>${p&&eligibility.refreshIds.includes(r.product_id)?`<button class="store-link" data-price-refresh="${r.product_id}">Refresh item</button>`:''}</div></div><div class="store-qty"><button data-minus="${r.product_id}" aria-label="Decrease quantity" ${cartGate.uncertain?'disabled':''}>−</button><span>${r.quantity}</span><button data-plus="${r.product_id}" aria-label="Increase quantity" ${cartGate.uncertain||(checkoutPolicy?.mode==='single-copy'&&p?.is_digital===true&&r.quantity>=1)?'disabled':''}>+</button></div></div>`}).join(''):'<div class="store-empty">Your cart is empty.</div>'}</div><div class="store-price-row"><span>Total</span><span class="store-price">${totalLabel}</span></div><button id="checkoutBtn" class="store-btn primary" style="width:100%;margin-top:14px" ${eligibility.eligible||cartGate.uncertain?'':'disabled'}>${cartGate.uncertain?'RETRY CONFIRMATION':'SECURE CHECKOUT'}</button><p class="store-checkout-note">${cartGate.uncertain?'A previous checkout needs confirmation before any edits.':esc(eligibility.reason)} Online payment requires a verified buyer and supported cart. Returning from Stripe does not confirm payment; only server-verified settlement does.</p></div>`;q<HTMLButtonElement>('#closeStore').onclick=()=>void closeDrawer();modal.querySelectorAll<HTMLButtonElement>('[data-minus]').forEach(b=>b.onclick=()=>{const r=cart.get(b.dataset.minus||'');void setCart(b.dataset.minus||'',Math.max(0,(r?.quantity??1)-1)).then(()=>{if(isCurrent()&&drawer.classList.contains('open')&&modal.querySelector('#checkoutBtn'))renderBag();});});modal.querySelectorAll<HTMLButtonElement>('[data-plus]').forEach(b=>b.onclick=()=>{const r=cart.get(b.dataset.plus||'');void setCart(b.dataset.plus||'',(r?.quantity??0)+1).then(()=>{if(isCurrent()&&drawer.classList.contains('open')&&modal.querySelector('#checkoutBtn'))renderBag();});});modal.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(b=>b.onclick=()=>{void setCart(b.dataset.remove||'',0).then(()=>{if(isCurrent()&&drawer.classList.contains('open')&&modal.querySelector('#checkoutBtn'))renderBag();});});modal.querySelectorAll<HTMLButtonElement>('[data-price-refresh]').forEach(b=>b.onclick=()=>{const r=cart.get(b.dataset.priceRefresh||'');if(r)void setCart(r.product_id,r.quantity).then(()=>{if(isCurrent()&&drawer.classList.contains('open')&&modal.querySelector('#checkoutBtn'))renderBag();});});const checkout=root.querySelector<HTMLButtonElement>('#checkoutBtn');if(checkout)checkout.onclick=()=>void runCheckout(checkout);};
 const openCart=()=>{
  if(!isCurrent()||checkoutBusy)return;
  const request=++bagRequest;renderBag();
  // Read the deployed policy without creating an order. Recheck at payment time.
  void fetchJsonWithTimeout('/api/store/checkout?view=readiness',{method:'GET'},8000).then(r=>{
   if(!isCurrent()||request!==bagRequest||checkoutBusy||!drawer.classList.contains('open')||!modal.querySelector('#checkoutBtn')||!r.response.ok)return;
   const next=parseStoreCartPolicy(r.payload);
   if(JSON.stringify(next)!==JSON.stringify(checkoutPolicy)){checkoutPolicy=next;renderBag();}
  }).catch(()=>{/* Existing bag stays editable; payment still requires fresh readiness. */});
 };
 const resetFilters=()=>{filter='all';query='';sort='default';search.value='';q<HTMLSelectElement>('#storeSort').value='default';renderFilters();renderGrid();};
 const reviewCheckout=root.querySelector<HTMLButtonElement>('#reviewCheckout');if(reviewCheckout)reviewCheckout.onclick=openCart;
 q<HTMLButtonElement>('#browseDrops').onclick=()=>q<HTMLElement>('#storeCatalog').scrollIntoView({block:'start'});
 q<HTMLButtonElement>('#storeRefresh').onclick=()=>void refresh();
 q<HTMLButtonElement>('#storeReset').onclick=resetFilters;
 q<HTMLSelectElement>('#storeSort').onchange=e=>{sort=(e.target as HTMLSelectElement).value;renderGrid();};
 const orderButton=root.querySelector<HTMLButtonElement>('#myOrders');if(orderButton)orderButton.onclick=()=>{if(!isCurrent()||checkoutBusy)return;void closeDrawer().then(()=>{if(!isCurrent())return;drawer.classList.add('open');const rows=orders.filter(o=>o.buyer_id===userId);modal.innerHTML=`<div class="store-modal-body"><div class="store-modal-head"><h2>My orders</h2><button id="closeStore" class="store-close" aria-label="Close">×</button></div><div class="store-cart-list">${!userStateVerified?'<p>Account data unavailable. Close and refresh.</p>':rows.length?rows.map(o=>`<article class="store-cart-item"><div><strong>${esc(o.product_name||'Store item')}</strong><small>Qty ${esc(o.quantity)} · ${esc(o.payment_status||'Unknown')}</small></div><span>${esc(o.order_status||'Unknown')}</span></article>`).join(''):'<p>No purchases yet.</p>'}</div><a class="store-btn" href="${DOWNLOADS_ROUTE}">My downloads</a></div>`;q<HTMLButtonElement>('#closeStore').onclick=()=>void closeDrawer();});};
 search.oninput=()=>{if(!isCurrent())return;query=search.value.trim();renderGrid();};cartPill.onclick=openCart;drawer.onclick=e=>{if(e.target===drawer)void closeDrawer();};
 const onKey=(e:KeyboardEvent)=>{if(isCurrent()&&e.key==='Escape')void closeDrawer();};window.addEventListener('keydown',onKey);
 catalogChannel=supabase.channel(`store-catalog:${mountEpoch}`).on('postgres_changes',{event:'*',schema:'public',table:'products'},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'product_likes'},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'store_cart_items'},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'store_orders'},()=>void refresh()).on('postgres_changes',{event:'*',schema:'public',table:'creator_available_balances'},()=>void refresh()).subscribe();
 const recover=()=>{if(isCurrent()&&document.visibilityState==='visible')void refresh();};window.addEventListener('online',recover);document.addEventListener('visibilitychange',recover);
 const cleanup=async()=>{if(disposed)return;disposed=true;identity.dispose();window.removeEventListener('online',recover);document.removeEventListener('visibilitychange',recover);requestEpoch++;clearTimeout(statusTimer);window.removeEventListener('keydown',onKey);drawer.classList.remove('open');if(commentChannel)await supabase.removeChannel(commentChannel);if(catalogChannel)await supabase.removeChannel(catalogChannel);commentChannel=null;catalogChannel=null;const host=window as CleanupHost;if(host.__rbPageCleanup===cleanup)host.__rbPageCleanup=null;window.removeEventListener('pagehide',onPageExit);window.removeEventListener('beforeunload',onPageExit);};
 const onPageExit=()=>{void cleanup();};(window as CleanupHost).__rbPageCleanup=cleanup;window.addEventListener('pagehide',onPageExit,{once:true});window.addEventListener('beforeunload',onPageExit,{once:true});
 await refresh();
}
