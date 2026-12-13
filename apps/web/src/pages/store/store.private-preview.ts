import {getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';

export const PRIVATE_PREVIEW_ROUTE='/store.html?view=private-preview';
type Draft={name:string;priceCents:number;currency:'USD';cover:string;coverAlt:string;description:string;files:string[]};

function isDraft(value:unknown):value is Draft{
 if(!value||typeof value!=='object')return false;
 const d=value as Partial<Draft>;
 return typeof d.name==='string'&&d.name.length<100&&d.currency==='USD'&&typeof d.priceCents==='number'&&Number.isSafeInteger(d.priceCents)&&d.priceCents>0&&
  typeof d.cover==='string'&&d.cover.length<56001&&/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(d.cover)&&
  typeof d.coverAlt==='string'&&typeof d.description==='string'&&Array.isArray(d.files)&&d.files.every(entry=>typeof entry==='string');
}

export function mountPrivateStorePreview(root:HTMLElement,userId:string,current:()=>boolean){
 const controller=new AbortController();
 let disposed=false;
 const active=()=>!disposed&&current()&&getAuthSnapshot().session?.user.id===userId;
 root.innerHTML=`<main class="store-private"><a class="store-private-back" href="/store.html">← Back to Store</a>
 <p class="store-private-status" role="status">Checking access…</p><section aria-label="Private listing preview"></section></main>`;
 const status=root.querySelector<HTMLElement>('[role="status"]')!, panel=root.querySelector<HTMLElement>('section')!;
 const target=root.querySelector('main')!;
 const signIn=()=>location.replace('/tap-in.html?next='+encodeURIComponent(PRIVATE_PREVIEW_ROUTE));
 const session=getAuthSnapshot().session;
 let unsubscribe=()=>{};
 const clear=()=>{if(!disposed){disposed=true;controller.abort();unsubscribe();target.remove();}};
 window.addEventListener('pagehide',clear,{once:true});
 unsubscribe=subscribeAuth(({user})=>{if(user?.id!==userId){clear();if(current())signIn();}});
 if(disposed)unsubscribe();
 async function load(){
  if(!session||session.user.id!==userId){if(current())signIn();return;}
  try{
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]);
   const result=await fetch('/api/store/private-preview',{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',signal});
   if(!active())return;
   if(result.status===401){status.textContent='Your session could not be verified. Open Tap In to sign in again.';return;}
   if(result.status===404){status.textContent='This private preview is not available for this account.';return;}
   if(!result.ok)throw Error('Preview unavailable');
   const d:unknown=await result.json();
   if(!active())return;
   if(!isDraft(d))throw Error('Preview unavailable');
   status.textContent='';
   panel.innerHTML=`<div class="store-private-card"><figure><img width="480" height="480" alt="" decoding="async" /></figure><div class="store-private-copy">
    <p class="store-private-kicker">RICH BIZNESS · DIGITAL WALLPAPERS</p><h1></h1>
    <p class="store-private-price"><strong></strong><span>PRIVATE DRAFT · NOT FOR SALE</span></p>
    <p class="store-private-description"></p><h2>What’s included</h2><ul></ul>
    <p class="store-private-note">Price is for review. Purchase and download aren’t available in this preview.</p></div></div>`;
   const img=panel.querySelector('img')!;img.src=d.cover;img.alt=d.coverAlt;
   panel.querySelector('h1')!.textContent=d.name;
   panel.querySelector('strong')!.textContent=new Intl.NumberFormat('en-US',{style:'currency',currency:d.currency}).format(d.priceCents/100);
   panel.querySelector('.store-private-description')!.textContent=d.description;
   const items=panel.querySelector('ul')!;
   for(const file of d.files){const li=document.createElement('li');li.textContent=file;items.append(li);}
  }catch{if(active())status.textContent='Couldn’t open the private preview. Try reloading.';}
 }
 void load();
 return ()=>{window.removeEventListener('pagehide',clear);clear();};
}
