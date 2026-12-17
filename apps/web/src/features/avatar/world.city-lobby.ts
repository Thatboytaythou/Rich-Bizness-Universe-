import {supabase} from '../../core/supabase/client';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import './avatar.city-lobby.css';

const ROOM_TITLE='City Social Square';
const CITY_WORLD='rb-living-city';
const ROOM_LIMIT=24;
const POLL_MS=8500;
const SEND_GAP_MS=2000;
const roomUuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
type Message={id:string;user_id:string|null;display_name:string|null;username:string|null;body:string;created_at:string};
type Presence={start:()=>boolean;stop:()=>void};
type LobbyOptions={userId:string;signal:AbortSignal;presence:Presence;canUse:()=>boolean};

export function cityLobbyMarkup(){
 return `<section class="al-city-lobby" id="alCityLobby" aria-labelledby="alCityLobbyTitle" data-presence="off">
 <header class="al-city-lobby-head"><div><small>MONEY ROAD / SOCIAL</small><h2 id="alCityLobbyTitle">City Lobby</h2></div><span class="al-city-lobby-chip" id="alCityLobbyChip">Solo</span></header>
 <div class="al-city-lobby-actions"><button type="button" id="alCityPresenceToggle" aria-pressed="false">Join public lobby</button><button type="button" id="alCityChatToggle" aria-expanded="false" aria-controls="alCityChat">City chat</button></div>
 <p id="rbPresenceStatus" role="status">Solo mode. Joining shares your in-world position with signed-in members until you leave or background the tab.</p>
 <section id="alCityChat" class="al-city-chat" aria-labelledby="alCityChatTitle" hidden>
  <header><h3 id="alCityChatTitle">City Social Square</h3><button type="button" id="alCityChatClose">Close chat</button></header>
  <p>Public text chat. Your Rich Bizness display name appears with what you send. No microphone is used.</p>
  <div class="al-city-chat-actions"><button type="button" id="alCityChatJoin">Join chat</button><button type="button" id="alCityChatLeave" hidden>Leave chat</button></div>
  <p id="alCityChatStatus" role="status"></p>
  <ol id="alCityChatMessages" aria-label="Recent City messages" aria-live="polite" hidden></ol>
  <form id="alCityChatForm" hidden><label for="alCityChatInput">Message City Social Square</label><div><input id="alCityChatInput" maxlength="1000" autocomplete="off" placeholder="Say hello…" disabled><button type="submit" disabled>Send</button></div></form>
 </section>
 </section>`;
}

export function mountCityLobby(host:HTMLElement,options:LobbyOptions){
 const q=<T extends HTMLElement>(id:string)=>host.querySelector<T>('#'+id)!;
 const presenceToggle=q<HTMLButtonElement>('alCityPresenceToggle'),chip=q('alCityLobbyChip'),presenceStatus=q('rbPresenceStatus');
 const toggle=q<HTMLButtonElement>('alCityChatToggle'),pane=q('alCityChat'),close=q<HTMLButtonElement>('alCityChatClose');
 const join=q<HTMLButtonElement>('alCityChatJoin'),leave=q<HTMLButtonElement>('alCityChatLeave'),status=q('alCityChatStatus'),list=q<HTMLOListElement>('alCityChatMessages');
 const form=q<HTMLFormElement>('alCityChatForm'),input=q<HTMLInputElement>('alCityChatInput'),send=form.querySelector<HTMLButtonElement>('button')!;
 const {userId,signal,presence,canUse}=options;
 const current=()=>!signal.aborted&&canUse()&&getAuthSnapshot().user?.id===userId;
 let presenceMode:'off'|'starting'|'joined'='off';
 let roomId='',member=false,changing=false,sending=false,active=false,disposed=false;
 let readPromise:Promise<void>|null=null,request:AbortController|null=null,channel:ReturnType<typeof supabase.channel>|null=null,poll=0,lastSend=0,lastIds='';
 const say=(text:string)=>{if(status.textContent!==text)status.textContent=text;};
 const setPresence=(mode:typeof presenceMode,other=0)=>{
  presenceMode=mode;host.dataset.presence=mode;presenceToggle.setAttribute('aria-pressed',String(mode!=='off'));
  presenceToggle.textContent=mode==='off'?'Join public lobby':mode==='starting'?'Cancel joining':'Leave lobby';
  chip.textContent=mode==='off'?'Solo':mode==='starting'?'Connecting':other===0?'Lobby open':other+' visible';
 };
 const handlePresence=(text:string)=>{
  if(disposed||!current())return;
  if(text.startsWith('Solo mode')){setPresence('off');presenceStatus.textContent='Solo mode. Joining shares your in-world position with signed-in members until you leave or background the tab.';}
  else if(text.startsWith('Live public presence')){const n=Number(/ · (\d+) other/.exec(text)?.[1]??0);setPresence('joined',n);presenceStatus.textContent=n===0?'You’re visible in the lobby. No other members are visible right now.':n+' other '+(n===1?'member is':'members are')+' visible in the city. Use City chat to talk.';}
  else if(/unavailable|interrupted/i.test(text)){presence.stop();setPresence('off');presenceStatus.textContent='Couldn’t connect to live presence. You can keep exploring solo or try again.';}
 };
 presenceToggle.onclick=()=>{
  if(!current()||disposed)return;
  if(presenceMode!=='off'){presence.stop();setPresence('off');return;}
  setPresence('starting');presenceStatus.textContent='Joining public presence…';
  if(!presence.start()){setPresence('off');presenceStatus.textContent='Live presence couldn’t start. You’re still solo.';}
 };
 const sync=()=>{
  join.hidden=member;leave.hidden=!member;join.disabled=changing;leave.disabled=changing||sending;
  list.hidden=!member;form.hidden=!member;input.disabled=!member||changing;send.disabled=!member||changing||sending;
 };
 const stopReading=()=>{
  if(channel){void supabase.removeChannel(channel);channel=null;}
  clearInterval(poll);poll=0;request?.abort();request=null;readPromise=null;
 };
 const authorized=()=>!disposed&&current()&&active&&member&&!document.hidden;
 const read=()=>{
  if(!authorized()||readPromise||!request)return;
  const controller=request;
  const check=()=>authorized()&&request===controller&&!controller.signal.aborted;
  const work=(async()=>{
   try{
    const {data,error}=await supabase.from('meta_chat_messages').select('id,user_id,display_name,username,body,created_at').eq('room_id',roomId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(ROOM_LIMIT).abortSignal(controller.signal);
    if(!check())return;if(error){say('Couldn’t refresh chat. Trying again while it’s open.');return;}
    const rows=((data??[]) as Message[]).filter(m=>typeof m.id==='string'&&typeof m.body==='string').reverse();
    const ids=rows.map(r=>r.id).join(',');
    if(ids===lastIds&&list.firstChild){if(!changing&&!sending)say(rows.length?'':'No messages yet.');return;}
    lastIds=ids;
    const follow=list.scrollHeight-list.scrollTop-list.clientHeight<50;
    const fragment=document.createDocumentFragment();
    for(const row of rows){
     const item=document.createElement('li');if(row.user_id===userId)item.dataset.mine='true';
     const name=document.createElement('strong');name.textContent=(row.display_name||row.username||'Rich member').slice(0,80);
     const body=document.createElement('p');body.textContent=row.body.slice(0,1000);
     item.append(name,body);fragment.append(item);
    }
    list.replaceChildren(fragment);if(follow||rows.at(-1)?.user_id===userId)list.scrollTop=list.scrollHeight;
    if(!changing&&!sending)say(rows.length?'':'No messages yet.');
   }catch{if(check())say('Couldn’t refresh chat. Trying again while it’s open.');}
  })();
  readPromise=work;void work.finally(()=>{if(readPromise===work)readPromise=null;});
 };
 const beginReading=()=>{
  if(!authorized()||request)return;
  request=new AbortController();
  try{channel=supabase.channel('rb-city-chat-'+crypto.randomUUID()).on('postgres_changes',{event:'INSERT',schema:'public',table:'meta_chat_messages',filter:'room_id=eq.'+roomId},()=>void read()).subscribe();}
  catch{channel=null;}
  void read();poll=window.setInterval(read,POLL_MS);
 };
 const setOpen=(open:boolean)=>{
  if(disposed||!current())return;active=open;pane.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  if(open){close.focus({preventScroll:true});if(member){say('Updating City chat…');beginReading();}else say('Join the public text room when you’re ready.');}
  else{stopReading();toggle.focus({preventScroll:true});}
 };
 toggle.onclick=()=>setOpen(!active);close.onclick=()=>setOpen(false);
 pane.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();setOpen(false);}},{signal});
 const resolveRoom=async()=>{
  const w=await supabase.from('meta_worlds').select('id').eq('slug',CITY_WORLD).eq('access_type','public').eq('status','active').limit(2).abortSignal(signal);
  if(!current()||w.error||w.data?.length!==1||!roomUuid(w.data[0]?.id))return '';
  const r=await supabase.from('meta_rooms').select('id').eq('world_id',w.data[0].id).eq('title',ROOM_TITLE).eq('status','open').eq('room_type','social').limit(2).abortSignal(signal);
  return current()&&!r.error&&r.data?.length===1&&roomUuid(r.data[0]?.id)?r.data[0].id:'';
 };
 join.onclick=async()=>{
  if(!current()||changing||member||!active)return;
  changing=true;sync();say('Joining City chat…');
  try{
   const id=await resolveRoom();
   if(!current()||disposed||!active)return;
   if(!id){say('The City chat room is unavailable right now.');return;}
   const {data,error}=await supabase.rpc('rb_join_meta_room',{p_room_id:id}).abortSignal(signal);
   if(!current()||disposed)return;
   if(error||!(data as {joined?:boolean}|null)?.joined){say('Couldn’t join City chat. The room may be full or unavailable.');return;}
   roomId=id;member=true;lastIds='';say('Connected to City Social Square.');beginReading();
  }catch{if(current()&&!disposed)say('Couldn’t join City chat. Please try again.');}
  finally{changing=false;if(current()&&!disposed)sync();}
 };
 leave.onclick=async()=>{
  if(!current()||changing||!member||sending)return;
  changing=true;sync();
  try{
   const {data,error}=await supabase.rpc('rb_leave_meta_room',{p_room_id:roomId}).abortSignal(signal);
   if(!current()||disposed)return;
   if(error||!(data as {left?:boolean}|null)?.left){say('Couldn’t leave the chat. Try again or close the panel.');return;}
   stopReading();member=false;roomId='';input.value='';list.replaceChildren();lastIds='';say('You left City chat.');join.focus({preventScroll:true});
  }catch{if(current()&&!disposed)say('Couldn’t leave the chat. Please try again.');}
  finally{changing=false;if(current()&&!disposed)sync();}
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(!authorized()||changing||sending)return;
  const sentText=input.value.trim();if(!sentText)return;
  if(Date.now()-lastSend<SEND_GAP_MS){say('Give it a moment before sending again.');return;}
  lastSend=Date.now();sending=true;sync();
  try{
   const {data,error}=await supabase.rpc('rb_send_meta_message',{p_room_id:roomId,p_body:sentText}).abortSignal(signal);
   if(!current()||disposed)return;
   if(error||!(data as {sent?:boolean}|null)?.sent){say('Send wasn’t confirmed. Your draft is still here.');return;}
   if(input.value.trim()===sentText)input.value='';
   say('Message sent.');void read();
  }catch{if(current()&&!disposed)say('Send wasn’t confirmed. Your draft is still here.');}
  finally{sending=false;if(current()&&!disposed)sync();}
 };
 const visibility=()=>{if(document.hidden){if(presenceMode!=='off'){presence.stop();setPresence('off');}stopReading();}else beginReading();};
 document.addEventListener('visibilitychange',visibility,{signal});
 const dispose=()=>{if(disposed)return;disposed=true;stopReading();list.replaceChildren();input.value='';presenceToggle.disabled=true;toggle.disabled=true;join.disabled=true;leave.disabled=true;send.disabled=true;input.disabled=true;};
 signal.addEventListener('abort',dispose,{once:true});
 sync();
 return {handlePresence,dispose};
}
