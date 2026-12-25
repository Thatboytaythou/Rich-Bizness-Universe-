import {initializeAuth,getAuthSnapshot,subscribeAuth} from '../../core/auth/auth-store';
import {supabase} from '../../core/supabase/client';
import {mountOmniMini} from '../../core/navigation/omni-mini';

type CleanupWindow=Window&{__rbPageCleanup?:()=>void|Promise<void>};

export async function bootStandaloneGame(slug:string,load:()=>Promise<unknown>):Promise<boolean>{
 const root=document.querySelector<HTMLElement>('#app');
 if(!root||document.body.dataset.page!==slug||root.dataset.rbGameEntry)return false;
 root.dataset.rbGameEntry='initializing';
 let closed=false,leaving=false,stop=()=>{};
 const dispose=()=>{closed=true;stop();};
 window.addEventListener('pagehide',dispose,{once:true});
 const reconnect=(title:string,message:string)=>{
   if(closed||leaving)return;
   root.dataset.rbGameEntry='reconnect';
   const panel=document.createElement('main');
   panel.setAttribute('role','status');
   panel.style.cssText='min-height:100svh;display:grid;place-content:center;gap:14px;padding:24px;color:#eff9ef;background:#07140d;font:16px/1.5 system-ui';
   const heading=document.createElement('h1');heading.textContent=title;
   const info=document.createElement('p');info.textContent=message;
   const retry=document.createElement('button');retry.type='button';retry.textContent='Retry connection';retry.onclick=()=>location.reload();
   const access=document.createElement('a');
   // Samurai invite and shared replay fragments are capability links; never put
   // them into Tap In's query string when recovery appears before mounting.
   const samuraiInvite=slug==='rich-samurais-son-ninja'&&location.hash.startsWith('#invite=');
   const samuraiReplay=slug==='rich-samurais-son-ninja'&&location.hash.startsWith('#replay=');
   access.href='/tap-in.html?next='+encodeURIComponent(location.pathname+location.search+(samuraiInvite||samuraiReplay?'':location.hash));access.textContent='Return to Tap In';
   if(samuraiInvite){
     const code=location.hash.slice('#invite='.length);
     if(/^[A-Fa-f0-9]{12}$/.test(code))access.onclick=async event=>{
       event.preventDefault();
       try{
         const {rememberSamuraiInviteForSignIn}=await import('./samurai-share');
         if(closed||leaving)return;
         if(rememberSamuraiInviteForSignIn(code)){location.assign(access.href);return;}
       }catch{/* Keep the original private fragment available for retry. */}
       if(!closed&&!leaving)info.textContent='This browser could not preserve the private invite. Keep the original link and retry.';
     };
   }
   if(samuraiReplay){
     const token=location.hash.slice('#replay='.length);
     if(/^[a-f0-9]{64}$/.test(token))access.onclick=event=>{
       event.preventDefault();
       try{
         sessionStorage.setItem('rb-samurai-replay-sign-in-v1',JSON.stringify({token,expires:Date.now()+15*60_000}));
         if(!closed&&!leaving){location.assign(access.href);return;}
       }catch{/* Preserve the original link rather than putting it in a query. */}
       if(!closed&&!leaving)info.textContent='This browser could not preserve the replay link. Keep the original link and retry.';
     };
   }
   const gaming=document.createElement('a');gaming.href='/gaming.html';gaming.textContent='Back to Gaming';
   panel.append(heading,info,retry,access,gaming);root.replaceChildren(panel);
 };
 try{
   await initializeAuth();
   if(closed)return false;
   const auth=getAuthSnapshot();
   if(!auth.ready){reconnect('Reconnecting your Rich ID','Your account could not be verified. Existing saves have not been changed.');return false;}
   const owner=auth.user?.id??null;
   stop=subscribeAuth(state=>{
     if(closed||leaving||!state.ready||(state.user?.id??null)===owner)return;
     leaving=true;root.hidden=true;root.inert=true;root.style.display='none';
     try{void Promise.resolve((window as CleanupWindow).__rbPageCleanup?.()).catch(()=>{});}catch{}
     location.reload();
   });
   if(closed||leaving){stop();return false;}
   if(owner){
     // Session recovery can emit SIGNED_IN from persisted storage before server verification.
     const token=auth.session?.access_token;
     if(!token||auth.session?.user.id!==owner){stop();reconnect('Reconnecting your Rich ID','Reload to verify your account.');return false;}
     let timer:ReturnType<typeof setTimeout>|undefined;
     try{
       const verified=await Promise.race([
         supabase.auth.getUser(token),
         new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),10000);})
       ]);
       if(closed||leaving)return false;
       if(!verified||verified.error||verified.data.user?.id!==owner||getAuthSnapshot().user?.id!==owner){
         stop();reconnect('Reconnecting your Rich ID','Reload to verify your account.');return false;
       }
     }finally{clearTimeout(timer);}
   }
   root.dataset.rbGameAuth=owner?'account':'guest';
   // Each controller owns transitions after boot, including any restored match.
   root.dataset.gameplayActive='false';
   await load();
   if(closed||leaving||(getAuthSnapshot().user?.id??null)!==owner)return false;
   root.dataset.rbGameEntry='mounted';
   try{mountOmniMini(slug,false,true);}catch(error){console.warn('[Rich Bizness game navigation]',error);}
   return true;
 }catch{
   if(!closed&&!leaving){
     stop();
     // Dispose a partly mounted game before presenting recovery. Never retry gameplay writes.
     const host=window as CleanupWindow;const cleanup=host.__rbPageCleanup;delete host.__rbPageCleanup;
     try{await cleanup?.();}catch(error){console.warn('[Rich Bizness game cleanup]',error);}
     if(!closed&&!leaving)reconnect('Game connection interrupted','Retry loading this game or return to Gaming. Check your saved progress before continuing.');
   }
   return false;
 }
}
