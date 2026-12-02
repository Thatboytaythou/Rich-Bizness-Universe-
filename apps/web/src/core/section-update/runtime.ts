// One shared, non-destructive section update bus. Broadcasts contain no credentials or identity data.
import {getAuthSnapshot} from '../auth/auth-store';
import {supabase} from '../supabase/client';
import {readReleaseEntry,validRelease} from './release-evidence';
const CHANNEL='rb-section-updates-v1',KEY='rb.section.update.v1';
const consumers:Record<string,string[]>={'avatar-characters':['profile','avatar','meta','avatar-free-roam']};
type Notice={section:string;at:number};
export function publishSectionUpdate(section:string):void{
  if(!consumers[section])return;
  const message:Notice={section,at:Date.now()};
  try{const bus=new BroadcastChannel(CHANNEL);bus.postMessage(message);bus.close();}catch{}
  try{localStorage.setItem(KEY,JSON.stringify(message));}catch{}
  window.dispatchEvent(new CustomEvent('rb:section-update',{detail:message}));
}
export function mountSectionUpdates(page:string,options:Readonly<{quiet?:boolean}>={}):()=>void{
  if(!page||page==='home'||page==='portal')return ()=>{};
  const controller=new AbortController(),signal=controller.signal;
  let bus:BroadcastChannel|undefined,last=0,notice:HTMLElement|undefined,release='',checking=false,retryTimer:number|undefined,failures=0;
  const isOffline=()=>navigator.onLine===false;
  const markHealth=(state:string)=>{if(!signal.aborted){document.body.dataset.rbSectionHealth=state;document.body.dataset.rbSectionHealthAt=String(Date.now());}};
  const show=(message:string)=>{
    document.body.dataset.rbSectionFreshness='update-available';
    if(options.quiet||notice)return;
    notice=document.createElement('aside');notice.setAttribute('role','status');
    notice.style.cssText='position:relative;max-width:680px;margin:10px auto;padding:12px;background:#14271d;color:#f4eed7;border:1px solid #b8a66b;border-radius:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;font:13px system-ui;box-shadow:0 4px 20px #0006';
    const label=document.createElement('span');label.textContent=message;
    const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh';refresh.onclick=()=>location.reload();
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Dismiss update');dismiss.onclick=()=>{notice?.remove();notice=undefined;};
    notice.append(label,refresh,dismiss);(document.querySelector('#app')??document.body).prepend(notice);
  };
  const receive=(value:unknown)=>{
    if(!value||typeof value!=='object')return;
    const {section,at}=value as Notice;
    if(typeof at!=='number'||at<=last||!consumers[section]?.includes(page))return;
    last=at;show('Rich ID was updated in another section. Refresh when ready.');
  };
  // Only retry the read-only release probe, never a write, payment or sign-in.
  const retryRelease=()=>{if(signal.aborted||document.hidden||isOffline()||retryTimer!==undefined||failures>=3)return;const delay=[1000,3000,8000][failures]??8000;failures++;retryTimer=window.setTimeout(()=>{retryTimer=undefined;void check();},delay);};
  const check=async()=>{
    if(checking||signal.aborted||document.hidden)return;
    if(isOffline()){markHealth('offline');return;}
    if(retryTimer!==undefined){clearTimeout(retryTimer);retryTimer=undefined;}
    checking=true;markHealth('checking');
    const request=new AbortController(),cancel=()=>request.abort();signal.addEventListener('abort',cancel,{once:true});
    const timeout=window.setTimeout(cancel,8000);
    try{
      const response=await fetch('/rb-section-release.json',{cache:'no-store',signal:request.signal});
      if(!response.ok){markHealth('release-unavailable');if(response.status===429||response.status>=500)retryRelease();return;}
      const data=await response.json() as {schema?:number;release?:string;sections?:Record<string,{owner:string;revision:string}>;entries?:Record<string,{owner:string;revision:string}>};
      if(signal.aborted)return;
      if(data.schema!==1||!validRelease(data.release)){markHealth('invalid-release');return;}
      const current=readReleaseEntry(data.entries?.[page]);if(!current){markHealth('missing-owner');return;}
      if(!release){release=data.release;document.body.dataset.rbSectionRelease=release;}
      else if(data.release!==release){markHealth('update-available');show('A new Rich Bizness release is available. Refresh when ready.');return;}
      document.body.dataset.rbSectionRevision=current.revision;
      failures=0;markHealth('release-confirmed');
    }catch{markHealth(isOffline()?'offline':'release-unavailable');retryRelease();}finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel);checking=false;}
  };
  // Cross-device check compares only the signed-in member's saved appearance; no data enters browser storage.
  let baseline:string|undefined,baselineUser='',identityChecking=false;
  const checkIdentity=async()=>{
    if(!consumers['avatar-characters']?.includes(page)||identityChecking||signal.aborted||document.hidden)return;
    const user=getAuthSnapshot().user;if(!user)return;identityChecking=true;
    const request=new AbortController(),cancel=()=>request.abort();signal.addEventListener('abort',cancel,{once:true});
    const timeout=window.setTimeout(cancel,8000);
    try{
      const [profile,avatar]=await Promise.all([
        supabase.from('profiles').select('preferred_avatar_loadout_id').eq('id',user.id).abortSignal(request.signal).maybeSingle(),
        supabase.from('meta_avatars').select('active_loadout_id').eq('user_id',user.id).abortSignal(request.signal).maybeSingle()
      ]);
      if(profile.error||avatar.error||signal.aborted||request.signal.aborted||getAuthSnapshot().user?.id!==user.id)return;
      const preferred=profile.data?.preferred_avatar_loadout_id,active=avatar.data?.active_loadout_id;
      if(preferred&&active&&preferred!==active){show('Your saved character references need synchronization. Reopen Avatar Studio before editing.');return;}
      const pointer=preferred??active;
      let query=supabase.from('user_avatar_loadouts').select('id,display_name,outfit_config,aura_config').eq('user_id',user.id);
      if(pointer)query=query.eq('id',pointer);
      const {data,error}=await query.abortSignal(request.signal).maybeSingle();
      if(error||signal.aborted||request.signal.aborted||getAuthSnapshot().user?.id!==user.id)return;
      if(pointer&&!data){show('Your selected character is temporarily unavailable. Reopen Avatar Studio before editing.');return;}
      const value=JSON.stringify(data??null);
      if(baselineUser!==user.id){baseline=undefined;baselineUser=user.id;}
      if(baseline!==undefined&&baseline!==value)show('Your saved character changed on another session. Refresh when ready.');
      baseline=value;document.body.dataset.rbIdentityCheck='read-complete';
    }catch{}finally{clearTimeout(timeout);signal.removeEventListener('abort',cancel);identityChecking=false;}
  };
  const checkAll=()=>{void check();void checkIdentity();};
  const timer=window.setInterval(checkAll,120000);
  document.addEventListener('visibilitychange',checkAll,{signal});
  window.addEventListener('focus',checkAll,{signal});
  window.addEventListener('online',checkAll,{signal});
  window.addEventListener('offline',()=>markHealth('offline'),{signal});
  checkAll();
  try{bus=new BroadcastChannel(CHANNEL);bus.onmessage=e=>receive(e.data);}catch{}
  window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue){try{receive(JSON.parse(e.newValue));}catch{}}},{signal});
  document.body.dataset.rbSectionUpdate='v2';
  document.body.dataset.rbSectionFreshness='current-session';
  return ()=>{controller.abort();clearInterval(timer);if(retryTimer!==undefined)clearTimeout(retryTimer);bus?.close();notice?.remove();delete document.body.dataset.rbSectionHealth;delete document.body.dataset.rbSectionHealthAt;};
}
