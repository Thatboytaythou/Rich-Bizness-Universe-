import {getAuthSnapshot} from '../../core/auth/auth-store';
import {supabase} from '../../core/supabase/client';
import {ENV} from '../../config/env';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';

export const DOWNLOADS_ROUTE='/store.html?view=downloads';
export function mountStoreDownloads(root:HTMLElement,userId:string,current:()=>boolean){
 const controller=new AbortController();
 root.innerHTML=`<main class="dimension-shell"><div class="dimension-wrap seller-orders store-downloads">
  <header data-creator-header><a href="/store.html" aria-label="Back to Store">←</a><h1>My downloads</h1></header>
  <nav><a href="/store.html">Open Store</a><button type="button">Refresh purchases</button></nav>
  <section class="store-download-intro"><small>RICH BIZNESS · OWNED DROPS</small><h2>Your digital library</h2><p>Download your verified purchases. Access is checked on every request.</p></section><p role="status" aria-live="polite"></p><ol aria-label="Paid digital purchases"></ol></div></main>`;
 const status=root.querySelector<HTMLElement>('[role="status"]')!,list=root.querySelector('ol')!,refresh=root.querySelector<HTMLButtonElement>('nav button')!;
 const active=()=>!controller.signal.aborted&&current();
 const load=async()=>{
  if(!active()||refresh.disabled)return;
  refresh.disabled=true;list.replaceChildren();status.textContent='Checking your purchases…';
  try{
   const {data,error}=await supabase.from('store_orders').select('id,buyer_id,product_name,created_at')
    .eq('buyer_id',userId).eq('payment_status','paid').eq('fulfillment_type','digital')
    .order('created_at',{ascending:false}).limit(30).abortSignal(controller.signal);
   if(!active())return;
   if(error||!data)throw Error('Purchases unavailable.');
   list.replaceChildren();
   for(const order of data){
    if(order.buyer_id!==userId||typeof order.id!=='string')continue;
    const orderId=order.id;
    const item=document.createElement('li'),title=document.createElement('strong'),button=document.createElement('button'),meta=document.createElement('span');
    item.className='store-download-receipt';meta.className='store-download-meta';meta.textContent='VERIFIED DIGITAL PURCHASE';
    title.textContent=typeof order.product_name==='string'&&order.product_name?order.product_name:'Digital item';button.type='button';button.className='store-btn primary';button.textContent='Download';item.append(meta,title,button);list.append(item);
    button.addEventListener('click',async()=>{
     if(!active()||button.disabled)return;
     const session=getAuthSnapshot().session;if(session?.user.id!==userId)return;
     button.disabled=true;button.textContent='Verifying…';status.textContent='Confirming download access…';
     try{
      const {response,payload}=await fetchJsonWithTimeout('/api/store/download?order='+encodeURIComponent(orderId),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'},10000);
      if(!active()||!button.isConnected)return;
      if(response.status===404){status.textContent='This order has no available download.';return;}
      const address=(payload as {url?:unknown}|null)?.url;
      if(!response.ok||typeof address!=='string')throw Error('Download unavailable');
      const link=new URL(address);
      if(link.origin!==new URL(ENV.supabaseUrl).origin||link.username||link.password||link.hash||!link.pathname.startsWith('/storage/v1/object/sign/rb-store-private-downloads/')||!link.searchParams.get('token'))throw Error('Invalid download');
      // Never persist or log a private signed URL; storage sends an attachment.
      location.assign(link.href);status.textContent='Download requested.';
     }catch{if(active())status.textContent='Could not open your download. Try again.';}
     finally{if(active()){button.disabled=false;button.textContent='Download';}}
    },{signal:controller.signal});
   }
   status.textContent=list.childElementCount?'Only confirmed digital purchases appear here.':'No confirmed digital purchases yet.';
  }catch{if(active())status.textContent='Could not load purchases. Refresh and try again.';}
  finally{if(active())refresh.disabled=false;}
 };
 refresh.onclick=()=>void load();
 void load();
 return ()=>{controller.abort();refresh.onclick=null;};
}
