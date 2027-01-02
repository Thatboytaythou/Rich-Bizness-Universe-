import {supabase} from '../../core/supabase/client';
import {captureGameIdentity,assertGameIdentity} from './game-runtime-client';
import type {Json} from '../../core/supabase/database.types';
import './game-quick-chat.css';

const phrases=['Ready!','Follow me','Need help','Nice work!','Wait a moment','Great game!'] as const;
type Message={id:string;mine:boolean;phrase:string;reported:boolean};
type Snapshot={enabled:boolean;paired:boolean;muted:boolean;blocked:boolean;messages:Message[]};
export function mountGameQuickChat(parent:HTMLElement,roomId:string,owner:string){
 const scope=captureGameIdentity(owner),controller=new AbortController();
 const panel=document.createElement('section');panel.className='rb-game-quick-chat';panel.setAttribute('aria-label','Private in-game quick chat');
 panel.innerHTML='<h4>PRIVATE QUICK CHAT</h4><p>Both players opt in. Safe phrases only. No public messages.</p><button type="button" data-chat-enable>Enable chat</button><p role="status" data-chat-status>Chat off.</p><div data-chat-body hidden><div data-chat-messages aria-label="Room chat messages"></div><div data-chat-phrases></div><div data-chat-controls><button type="button" data-chat-mute>Mute</button><button type="button" data-chat-block>Block player</button></div></div>';
 parent.append(panel);
 const q=<T extends HTMLElement=HTMLElement>(s:string)=>panel.querySelector<T>(s)!;
 const toggle=q<HTMLButtonElement>('[data-chat-enable]'),status=q('[data-chat-status]'),body=q('[data-chat-body]'),log=q('[data-chat-messages]'),mute=q<HTMLButtonElement>('[data-chat-mute]'),block=q<HTMLButtonElement>('[data-chat-block]');
 const buttons=phrases.map(phrase=>{const b=document.createElement('button');b.type='button';b.textContent=phrase;b.disabled=true;b.onclick=()=>void request('send',{phrase});q('[data-chat-phrases]').append(b);return b});
 let current:Snapshot|null=null,busy=false,disposed=false,opted=false,timer=0,visibilityGeneration=0,pending:{action:string;payload:Record<string,unknown>}|null=null;
 function render(s:Snapshot){current=s;opted=s.enabled;toggle.textContent=s.enabled?'Disable chat':'Enable chat';body.hidden=!s.enabled;mute.textContent=s.muted?'Unmute':'Mute';block.textContent=s.blocked?'Unblock player':'Block player';for(const b of buttons)b.disabled=!s.paired||s.muted;status.textContent=!s.enabled?'Chat off.':s.muted?'Room chat muted.':s.blocked?'Player blocked.':s.paired?'Private chat connected.':'Waiting for partner to enable chat.';
  // Preserve focus while the poll returns an unchanged message list.
  const signature=JSON.stringify(s.messages);if(log.dataset.signature===signature)return;log.dataset.signature=signature;log.replaceChildren();
  for(const m of s.messages){const row=document.createElement('div'),text=document.createElement('span');text.textContent=(m.mine?'You: ':'Partner: ')+m.phrase;row.append(text);if(!m.mine){const report=document.createElement('button');report.type='button';report.textContent=m.reported?'Reported':'Report';report.disabled=m.reported;report.onclick=()=>void request('report',{message_id:m.id});row.append(report)}log.append(row)}
 }
 function hide(){current=null;opted=false;body.hidden=true;log.replaceChildren();delete log.dataset.signature;toggle.textContent='Enable chat';for(const b of buttons)b.disabled=true;}
 async function request(action:string,payload:Record<string,unknown>={}){
  if(disposed||document.hidden)return;if(busy){if(action!=='heartbeat'&&!pending)pending={action,payload};return}const generation=visibilityGeneration;busy=true;toggle.disabled=action!=='heartbeat';try{assertGameIdentity(scope);const {data,error}=await supabase.rpc('rb_game_quick_chat',{p_action:action,p_room_id:roomId,p_payload:payload as Json}).abortSignal(controller.signal);assertGameIdentity(scope);if(disposed||document.hidden||generation!==visibilityGeneration)return;if(error)throw error;if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid chat response');const s=data as unknown as Snapshot;if(typeof s.enabled!=='boolean'||typeof s.paired!=='boolean'||!Array.isArray(s.messages))throw Error('Invalid chat response');render(s);if(action==='report')status.textContent='Report sent to moderation. Review pending.';}catch{if(disposed)return;hide();status.textContent='Chat unavailable. Tap Enable to reconnect.'; }finally{busy=false;toggle.disabled=disposed;const next=pending;pending=null;if(next&&!disposed&&!document.hidden&&generation===visibilityGeneration)void request(next.action,next.payload);}
 }
 toggle.onclick=()=>void request(opted?'disable':'enable');mute.onclick=()=>void request('mute',{muted:!current?.muted});block.onclick=()=>void request(current?.blocked?'unblock':'block');
 function onVisibility(){if(document.hidden){visibilityGeneration++;pending=null;hide();status.textContent='Chat off while away. Enable when ready.'}}
 function dispose(){if(disposed)return;disposed=true;controller.abort();pending=null;clearInterval(timer);document.removeEventListener('visibilitychange',onVisibility);scope.controller.signal.removeEventListener('abort',dispose);panel.remove();}
 document.addEventListener('visibilitychange',onVisibility);scope.controller.signal.addEventListener('abort',dispose,{once:true});
 timer=window.setInterval(()=>{if(opted&&!document.hidden)void request('heartbeat')},4000);
 return dispose;
}
