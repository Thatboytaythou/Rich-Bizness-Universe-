import {replayHighlights} from './samurai-replay-highlights';
import {createReplayPlayer,listReplays,deleteReplay,type ReplayRecord} from './samurai-match-replay';
import {cloudReplayUrl,deleteCloudReplay,listCloudReplays,openCloudReplay,openSharedReplay,replayToken,revokeCloudReplay,saveCloudReplay,shareCloudReplay,type CloudReplayEntry} from './samurai-cloud-replay';
import {copyReleaseUrl,openReleaseShare} from '../../features/upload/release-share';
const seconds=(ms:number)=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const errorMessage=(err:unknown)=>err instanceof Error?err.message:'Cloud archive unavailable.';
export function createReplayPanel(root:HTMLElement,scope:()=>string){
 const dialog=document.createElement('dialog');dialog.className='rs-game-guide rs-replay-dialog';dialog.id='havocReplay';dialog.setAttribute('aria-labelledby','havocReplayTitle');
 dialog.innerHTML='<div class="rs-guide-top"><div><small data-replay-subtitle>HAVOC ARCHIVE · DEVICE + CLOUD</small><h2 id="havocReplayTitle">Match replays</h2></div><button class="rs-btn" data-replay-close>Close</button></div><section data-replay-archive><p class="rs-log" data-replay-status>Completed fights are captured from the actual arena. Recovered fights may be partial.</p><div class="rs-board" data-replay-list></div><h3>Cloud archive</h3><p class="rs-log" data-cloud-status></p><div class="rs-board" data-cloud-list></div></section><p class="rs-log" data-replay-shared-status hidden></p><section data-replay-view hidden><div class="rs-replay-hud"><span data-replay-hp></span><b data-replay-clock></b><span data-replay-aura></span></div><canvas width="384" height="176" aria-label="Recorded Havoc fight"></canvas><label>Replay timeline<input type="range" data-replay-seek min="0" max="0" value="0" step="any"></label><div class="rs-grid"><button class="rs-btn primary" data-replay-play>Play</button><label>Speed <select data-replay-speed><option value="0.5">½×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label><button class="rs-btn" data-replay-delete>Delete local replay</button></div><label data-highlight-row hidden>Jump to highlight<select data-replay-highlight></select></label><div data-cloud-actions hidden><div class="rs-grid"><button class="rs-btn primary" data-cloud-save>Save replay to cloud</button><button class="rs-btn" data-cloud-share hidden>Create share link</button><button class="rs-btn" data-cloud-revoke hidden>Revoke share link</button><button class="rs-btn" data-cloud-delete hidden>Delete cloud copy</button></div><p class="rs-log" data-cloud-action-status></p><div data-cloud-link-tools hidden><label>Anyone with this link can view until revoked<input type="text" data-cloud-link readonly autocomplete="off" spellcheck="false"></label><div class="rs-grid"><button class="rs-btn primary" data-cloud-send>Share link</button><button class="rs-btn" data-cloud-copy>Copy link</button></div></div></div></section>';
 root.append(dialog);
 const $=<T extends HTMLElement=HTMLElement>(q:string)=>dialog.querySelector<T>(q)!;
 const status=$('[data-replay-status]'),cloudStatus=$('[data-cloud-status]'),actionStatus=$('[data-cloud-action-status]'),view=$('[data-replay-view]'),seek=$<HTMLInputElement>('[data-replay-seek]'),play=$<HTMLButtonElement>('[data-replay-play]');
 let current:ReplayRecord|null=null,source:'local'|'cloud'|'shared'='local',owner='',generation=0,selection=0,cloudEntries:CloudReplayEntry[]=[],controller:AbortController|null=null,activeToken:string|null=null,openedToken:string|null=null,disposed=false,busy=false;
 const player=createReplayPlayer($<HTMLCanvasElement>('canvas'),(f,elapsed,duration,playing)=>{
  $('[data-replay-hp]').textContent='HP '+Math.round(f.hp[0])+' / '+Math.round(f.hp[1]);$('[data-replay-clock]').textContent=seconds(elapsed)+' / '+seconds(duration);$('[data-replay-aura]').textContent='Aura '+Math.round(f.aura[0])+' / '+Math.round(f.aura[1])+' · '+f.timer+'s remaining';
  seek.max=String(duration);seek.value=String(elapsed);play.textContent=playing?'Pause':'Play';
 });
 const cancel=()=>{controller?.abort();controller=null;generation++;selection++;busy=false;};
 const secure=()=>!disposed&&dialog.open&&owner===scope()&&source!=='shared';
 const stripLink=()=>{$('[data-cloud-link-tools]').hidden=true;$<HTMLInputElement>('[data-cloud-link]').value='';};
 const highlights=$<HTMLSelectElement>('[data-replay-highlight]');
 highlights.onchange=()=>{
  if(!current||highlights.value==='')return;
  const at=Number(highlights.value);
  player.pause();player.seek(at);highlights.value='';
 };
 const clearSelection=()=>{selection++;busy=false;current=null;highlights.replaceChildren();$('[data-highlight-row]').hidden=true;player.clear();view.hidden=true;stripLink();actionStatus.textContent='';};
 const selectedCloud=()=>current?cloudEntries.find(e=>e.id===current?.id):undefined;
 function paintActions(){
  const cloud=selectedCloud(),shared=source==='shared';
  const signed=owner!=='guest';
  $('[data-cloud-actions]').hidden=shared||!signed||!current;
  $('[data-replay-delete]').hidden=source!=='local';
  $('[data-cloud-save]').hidden=source!=='local'||!!cloud;
  $('[data-cloud-share]').hidden=!cloud;
  $('[data-cloud-share]').textContent=cloud?.shared?'Create replacement link':'Create share link';
  $('[data-cloud-revoke]').hidden=!cloud?.shared;
  $('[data-cloud-delete]').hidden=!cloud;
  for(const n of dialog.querySelectorAll<HTMLButtonElement>('[data-cloud-actions] button'))n.disabled=busy;
 }
 function selectRecord(record:ReplayRecord,kind:typeof source){
  clearSelection();source=kind;current=record;view.hidden=false;player.load(record);paintActions();
  const markers=replayHighlights(record);
  if(markers.length){
   highlights.add(new Option('Choose a moment…',''));
   for(const m of markers)highlights.add(new Option(seconds(m.at)+' · '+m.label,String(m.at)));
   $('[data-highlight-row]').hidden=false;
  }
 }
 async function refreshCloud(token:number){
  if(!secure())return;
  if(owner==='guest'){cloudEntries=[];$('[data-cloud-list]').replaceChildren();cloudStatus.textContent='Tap In to save up to four private cloud replays and share a replay link.';paintActions();return;}
  cloudStatus.textContent='Loading your private cloud archive…';
  try{
   const items=await listCloudReplays(owner,controller?.signal);
   if(token!==generation||!secure())return;cloudEntries=items;
   const list=$('[data-cloud-list]');list.replaceChildren();
   cloudStatus.textContent=items.length?'Your private replays · '+items.length+'/4 saved. Shared links can be revoked.':'No cloud replays saved. Choose a local replay to save it (up to 4).';
   for(const entry of items){const button=document.createElement('button');button.className='rs-btn';button.type='button';button.dataset.cloudReplayId=entry.id;button.textContent='Cloud fight · '+seconds(entry.duration_ms)+(entry.partial?' · Partial':'')+(entry.shared?' · Shared':'')+' · '+new Date(entry.created_at).toLocaleDateString();
    button.onclick=async()=>{if(!secure()||busy)return;clearSelection();const requestSelection=selection,requestGeneration=generation;source='cloud';cloudStatus.textContent='Opening cloud fight…';
     try{const record=await openCloudReplay(owner,entry.id,controller?.signal);if(requestSelection!==selection||requestGeneration!==generation||!secure())return;selectRecord(record,'cloud');cloudStatus.textContent='Cloud replay opened. Visual recording only.';}
     catch(err){if(requestSelection===selection&&requestGeneration===generation&&secure())cloudStatus.textContent=errorMessage(err);}
    };list.append(button);
   }
   paintActions();
  }catch(err){if(token===generation&&secure())cloudStatus.textContent=errorMessage(err);}
 }
 async function refresh(){
  cancel();controller=new AbortController();const token=generation;owner=scope();source='local';clearSelection();cloudEntries=[];$('[data-replay-list]').replaceChildren();$('[data-cloud-list]').replaceChildren();status.textContent='Loading local fight archive…';
  void refreshCloud(token);
  try{const items=await listReplays(owner);if(token!==generation||!secure())return;
   status.textContent=items.length?'Choose a recorded fight. Visual archive only · no ranked result or XP.':'No finished fights recorded on this device yet.';
   for(const record of items){const button=document.createElement('button');button.className='rs-btn';button.type='button';button.dataset.replayId=record.id;button.textContent=record.title+' · '+seconds(record.frames.at(-1)!.at-record.frames[0]!.at)+(record.partial?' · Partial':'')+' · '+new Date(record.created).toLocaleDateString();button.onclick=()=>{if(secure()&&!busy)selectRecord(record,'local');};$('[data-replay-list]').append(button);}
  }catch{if(token===generation&&secure())status.textContent='Replay storage is unavailable on this browser.';}
 }
 function mode(kind:'archive'|'shared'){
  $('[data-replay-archive]').hidden=kind==='shared';$('[data-replay-shared-status]').hidden=kind!=='shared';$('[data-replay-subtitle]').textContent=kind==='shared'?'HAVOC ARCHIVE · SHARED REPLAY':'HAVOC ARCHIVE · DEVICE + CLOUD';
 }
 function openIncoming(){
  if(disposed)return;
  let pending:string|null=null;
  try{const key='rb-samurai-replay-sign-in-v1',raw=sessionStorage.getItem(key);sessionStorage.removeItem(key);if(raw&&raw.length<=200){const value=JSON.parse(raw),now=Date.now();if(typeof value?.token==='string'&&replayToken.test(value.token)&&Number.isSafeInteger(value.expires)&&value.expires>now&&value.expires<=now+15*60_000)pending=value.token;}}catch{}
  const explicitHash=location.hash.startsWith('#replay=');
  if(explicitHash){
   const candidate=location.hash.slice(8);
   if(!replayToken.test(candidate)){try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}return;}
   activeToken=candidate;
  }else if(pending&&!activeToken)activeToken=pending;
  if(!activeToken||root.dataset.gameplayActive==='true'||dialog.open&&source==='shared'&&openedToken===activeToken&&!explicitHash)return;
  const token=activeToken;openedToken=token;
  // Remove the capability from the address bar before opening. It is sent only
  // in a POST body, never a query string, user identity or browser referrer.
  if(location.hash.startsWith('#replay='))try{history.replaceState(history.state,'',location.pathname+location.search);}catch{}
  cancel();controller=new AbortController();const requestGeneration=generation;clearSelection();source='shared';owner=scope();mode('shared');paintActions();
  if(!dialog.open)dialog.showModal();
  const sharedStatus=$('[data-replay-shared-status]');sharedStatus.textContent='Opening shared fight…';
  void openSharedReplay(token,controller.signal).then(record=>{if(disposed||requestGeneration!==generation||activeToken!==token||!dialog.open||source!=='shared')return;selectRecord(record,'shared');sharedStatus.textContent='Shared visual recording. It does not verify a competitive result.';}).catch(err=>{if(requestGeneration===generation&&dialog.open&&source==='shared')sharedStatus.textContent=errorMessage(err);});
 }
 const hashListener=()=>openIncoming();
 window.addEventListener('hashchange',hashListener);
 queueMicrotask(openIncoming);
 $('[data-replay-close]').onclick=()=>{activeToken=null;openedToken=null;dialog.close();};
 dialog.addEventListener('cancel',()=>{activeToken=null;openedToken=null;});
 dialog.addEventListener('close',()=>{if(dialog.open)return;cancel();clearSelection();$('[data-replay-list]').replaceChildren();$('[data-cloud-list]').replaceChildren();});
 play.onclick=()=>player.toggle();seek.oninput=()=>player.seek(Number(seek.value));$<HTMLSelectElement>('[data-replay-speed]').onchange=e=>player.speed(Number((e.target as HTMLSelectElement).value));
 $('[data-replay-delete]').onclick=async()=>{if(!current||!secure()||source!=='local'||busy)return;const requestGeneration=generation,requestOwner=owner,id=current.id;try{await deleteReplay(requestOwner,id);if(dialog.open&&requestGeneration===generation&&secure())await refresh();}catch{if(requestGeneration===generation&&secure())status.textContent='Could not delete this local replay.';}};
 async function mutate(fn:(record:ReplayRecord,signal?:AbortSignal)=>Promise<void>){
  if(!current||!secure()||busy||owner==='guest')return;
  const record=current,stamp=generation,index=selection;busy=true;paintActions();actionStatus.textContent='Working…';
  try{await fn(record,controller?.signal);}
  catch(err){if(stamp===generation&&index===selection&&secure())actionStatus.textContent=errorMessage(err);}
  finally{if(stamp===generation&&index===selection&&secure()){busy=false;paintActions();}}
 }
 $('[data-cloud-save]').onclick=()=>void mutate(async(record,signal)=>{const stamp=generation;await saveCloudReplay(owner,record,signal);if(stamp!==generation||!secure())return;actionStatus.textContent='Saved privately to your cloud archive. Only you can view it until you create a link.';await refreshCloud(stamp);});
 $('[data-cloud-share]').onclick=()=>void mutate(async(record,signal)=>{const stamp=generation;stripLink();const token=await shareCloudReplay(owner,record.id,signal);if(stamp!==generation||!secure())return;$('[data-cloud-link-tools]').hidden=false;$<HTMLInputElement>('[data-cloud-link]').value=cloudReplayUrl(token);actionStatus.textContent='Link ready. Anyone with it can watch. Creating a new link revokes the previous one.';await refreshCloud(stamp);});
 $('[data-cloud-revoke]').onclick=()=>void mutate(async(record,signal)=>{const stamp=generation;await revokeCloudReplay(owner,record.id,signal);if(stamp!==generation||!secure())return;stripLink();actionStatus.textContent='Share link revoked. Already downloaded copies cannot be recalled.';await refreshCloud(stamp);});
 $('[data-cloud-delete]').onclick=()=>void mutate(async(record,signal)=>{const stamp=generation;await deleteCloudReplay(owner,record.id,signal);if(stamp!==generation||!secure())return;stripLink();actionStatus.textContent='Cloud copy deleted, and its share link revoked.';if(source==='cloud'){clearSelection();cloudStatus.textContent='Cloud replay deleted.';}await refreshCloud(stamp);});
 const linkValue=()=>$<HTMLInputElement>('[data-cloud-link]').value;
 $('[data-cloud-send]').onclick=async()=>{if(!secure()||!linkValue())return;const stamp=generation,index=selection;const url=linkValue(),result=await openReleaseShare({title:'Havoc · Match replay',text:'Watch my Havoc fight!',url});if(stamp!==generation||index!==selection||!secure())return;actionStatus.textContent=result==='cancelled'?'Sharing cancelled.':result==='handled'?'Share sheet opened.':'Copy the link to share it.';};
 $('[data-cloud-copy]').onclick=async()=>{if(!secure()||!linkValue())return;const stamp=generation,index=selection;const ok=await copyReleaseUrl(linkValue());if(stamp!==generation||index!==selection||!secure())return;if(!ok){$<HTMLInputElement>('[data-cloud-link]').focus();$<HTMLInputElement>('[data-cloud-link]').select();}actionStatus.textContent=ok?'Link copied.':'Select and copy the link.';};
 return {
  open(){if(!dialog.open){activeToken=null;mode('archive');dialog.showModal();void refresh();}},
  refresh(){if(dialog.open&&source!=='shared'&&!current&&!busy)void refresh();},
  openIncoming,
  close(){openedToken=null;cancel();clearSelection();if(dialog.open)dialog.close();},
  dispose(){disposed=true;activeToken=null;window.removeEventListener('hashchange',hashListener);cancel();clearSelection();if(dialog.open)dialog.close();dialog.remove();}
 };
}
