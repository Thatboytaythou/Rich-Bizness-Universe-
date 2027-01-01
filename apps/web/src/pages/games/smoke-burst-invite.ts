import {supabase} from '../../core/supabase/client';
import {signatureFor,techniqueFor,ignoreFightShortcut} from './fighter-combat';
import './smoke-burst-invite.css';

const FIGHTERS = {
 'cloud-prince':'Cloud Prince','mist-reaper':'Mist Reaper','golden-smoke':'Golden Smoke','storm-daughter':'Storm Daughter',
} as const;
type Fighter=keyof typeof FIGHTERS;
type Actor={fighter:Fighter;pos:number;hp:number;meter:number;guard:boolean;dodge:boolean;air:boolean;pose:string|null;busy:boolean};
type Snapshot={ok:true;code:string;seat:0|1;seq:number;rev:number;status:'waiting'|'duel'|'complete';start:number|null;deadline:number|null;winner:-1|0|1|null;event:{kind:string;seat:0|1;at:number}|null;now:number;actors:[Actor|null,Actor|null]};
const controls=[['left','←'],['right','→'],['jump','Jump'],['dash','Dash'],['backstep','Backstep'],['sidestep','Sidestep'],['guard','Guard'],['light','Light'],['heavy','Heavy'],['technique','Technique'],['burst','Burst']];
const eventLabels:Readonly<Record<string,string>>={
 windup:'Attack winding up',hit:'Hit landed',block:'Blocked',perfect:'Perfect guard',miss:'Attack missed',evade:'Sidestep evaded',launch:'Launched', 'air-hit':'Air follow-up',
 'guard-break':'Guard shattered',forfeit:'Left the match',left:'Moved',right:'Moved',jump:'Jumped',dash:'Dashed in',backstep:'Backstepped',sidestep:'Sidestepped',guard:'Guard up',
};
const clean=(s:string)=>s.toUpperCase().replace(/[\s-]/g,'');
const valid=(s:string)=>/^[A-F0-9]{12}$/.test(s);
const fighterValid=(s:unknown):s is Fighter=>typeof s==='string'&&Object.hasOwn(FIGHTERS,s);
function assigned(v:unknown):v is Snapshot {
 if(!v||typeof v!=='object')return false;
 const x=v as Partial<Snapshot>;
 return x.ok===true&&typeof x.code==='string'&&valid(x.code)&&(x.seat===0||x.seat===1)&&
  Number.isSafeInteger(x.seq)&&Number.isSafeInteger(x.rev)&&typeof x.now==='number'&&
  (x.status==='waiting'||x.status==='duel'||x.status==='complete')&&
  Array.isArray(x.actors)&&x.actors.length===2&&x.actors.every(a=>a===null||fighterValid(a.fighter)&&
    Number.isFinite(a.pos)&&Number.isFinite(a.hp)&&Number.isFinite(a.meter));
}

export function createSmokeInvite(parent:HTMLElement, opts:{identity:()=>Promise<string|null>;onOpen:()=>boolean;onActive:(active:boolean)=>void;onClose:()=>void;fighter:()=>string}){
 const panel=document.createElement('section');panel.className='rb-smoke-invite sba-card';panel.hidden=true;panel.setAttribute('aria-labelledby','smokeInviteTitle');
 const slots=[0,1].map(n=>'<div class="rb-duel-player" data-duel-player="'+n+'"><strong></strong><span></span></div>').join('');
 const actors=[0,1].map(n=>'<div class="rb-duel-actor" data-duel-actor="'+n+'" hidden><i class="sba-aura"></i><i class="sba-head"></i><i class="sba-body"></i><i class="rb-fight-arm back"></i><i class="rb-fight-arm front"></i><i class="rb-fight-boot back"></i><i class="rb-fight-boot front"></i></div>').join('');
 panel.innerHTML='<header class="rb-duel-top"><div><small>PRIVATE · UNRANKED · TWO REAL PLAYERS</small><h2 id="smokeInviteTitle" tabindex="-1">Invite Duel</h2></div><button class="sba-btn" data-duel="close">Back to Solo</button></header>'+
 '<p>No bots, scores, or XP. Rejoin with the same account to recover your seat. The round clock keeps running when you disconnect.</p>'+
 '<p role="status" aria-live="polite" id="smokeInviteStatus">Checking sign-in…</p>'+
 '<div class="rb-duel-form" data-duel="lobby"><label>Choose fighter<select id="smokeInviteFighter" class="sba-select">'+Object.entries(FIGHTERS).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')+'</select></label>'+
 '<button class="sba-btn primary" data-duel="create">Create invite</button><label>Invite code<input class="sba-input" id="smokeInviteCode" inputmode="text" autocomplete="off" autocapitalize="characters" maxlength="17" placeholder="12-character code"></label><button class="sba-btn" data-duel="join">Join match</button></div>'+
 '<a class="sba-btn" data-duel="signin" hidden>Tap In to play</a>'+
 '<div class="rb-duel-board" data-duel="board" hidden><div class="rb-duel-share"><label>Invite code<input id="smokeDuelShare" readonly></label><button class="sba-btn" data-duel="copy">Copy invite link</button><button class="sba-btn" data-duel="forfeit">Leave match</button></div>'+
 '<p class="rb-duel-confirm" data-duel="confirmation" hidden>End the match for both players? <button class="sba-btn" data-duel="confirm">Confirm leave</button> <button class="sba-btn" data-duel="stay">Stay</button></p>'+
 '<div class="rb-duel-score">'+slots+'<strong id="smokeDuelClock">—</strong></div><div class="sba-arena rb-fight-arena rb-duel-stage">'+actors+'</div>'+
 '<p id="smokeDuelMoves" class="rb-fight-command"></p><div class="rb-duel-controls" role="group" aria-label="Invite duel controls">'+controls.map(([k,v])=>'<button class="sba-btn" data-duel-move="'+k+'" disabled>'+v+'</button>').join('')+'</div><button class="sba-btn primary" data-duel="again" hidden>New invite or join</button></div>';
 parent.insertBefore(panel,parent.querySelector('.sba-grid'));
 const $=<T extends HTMLElement=HTMLElement>(s:string)=>panel.querySelector<T>(s)!;
 const nodes=[...panel.querySelectorAll<HTMLButtonElement>('[data-duel-move]')];
 const action=(key:string)=>$<HTMLButtonElement>('[data-duel="'+key+'"]');
 const actorNodes=[...panel.querySelectorAll<HTMLElement>('[data-duel-actor]')];
 const scoreNodes=[...panel.querySelectorAll<HTMLElement>('[data-duel-player]')];
 const form=$<HTMLInputElement>('#smokeInviteCode'), fighters=$<HTMLSelectElement>('#smokeInviteFighter');
 let shown=false,uid:string|null=null,state:Snapshot|null=null,epoch=0,gateBusy=false,loading=false,sending=false,timer=0,accountGeneration=0;
 let statusOverride='', latestEvent=-1, requestFailure=false;
 const sessionKey=()=>uid?'rb.smoke.invite.'+uid:'';
 const put=(s:string|null)=>{const key=sessionKey();if(!key)return;try{s?localStorage.setItem(key,s):localStorage.removeItem(key);}catch{}};
 const get=()=>{try{return localStorage.getItem(sessionKey())??''}catch{return ''}};
 const setText=(el:HTMLElement,t:string)=>{if(el.textContent!==t)el.textContent=t};
 const shareUrl=(code:string)=>{const u=new URL(location.pathname,location.origin);u.searchParams.set('mode','invite');u.searchParams.set('code',code);return u};
 function note(s:string){setText($('#smokeInviteStatus'),s);}
 function setButtons(){
  const live=state?.status==='duel'&&typeof state.start==='number'&&state.now>=state.start,can=shown&&!sending&&live&&!requestFailure&&!state?.actors[state.seat]?.busy;
  nodes.forEach(b=>{b.disabled=!can});
  action('create').disabled=!uid||gateBusy||loading||sending;
  action('join').disabled=action('create').disabled;
  action('forfeit').hidden=state?.status==='complete';
  action('again').hidden=state?.status!=='complete';
 }
 function paint(){
  $('[data-duel=lobby]').hidden=Boolean(state)||!uid; $('[data-duel=board]').hidden=!state; action('signin').hidden=Boolean(uid)||gateBusy;
  if(!state){note(statusOverride||(uid?'Create an invite, or enter the code from another player.':'Tap In to create or join a private duel.'));opts.onActive(false);setButtons();return;}
  const v=state,yours=v.seat,remaining=v.deadline===null?0:Math.max(0,Math.ceil((v.deadline-v.now)/1000)),pre=v.start!==null&&v.now<v.start;
  $('#smokeDuelShare').setAttribute('value',v.code);
  const message=v.status==='waiting'?'Waiting for one friend. Share your private invite link.':
   v.status==='complete'?v.winner===-1?'Match ended.':v.winner===yours?'You won the duel.':'Round over. Your rival won.':
   pre?'Get ready. The duel starts in '+Math.ceil((v.start!-v.now)/1000)+'…':
   v.event?((v.event.seat===yours?'You: ':'Rival: ')+(eventLabels[v.event.kind]??'Ready')):'Fight!';
  note(statusOverride||message);
  setText($('#smokeDuelClock'),v.status==='duel'?(pre?'Ready':String(remaining)):'—');
  v.actors.forEach((a,i)=>{
   const el=actorNodes[i]!,score=scoreNodes[i]!;el.hidden=!a;
   setText(score.querySelector('strong')!,a?(i===yours?'You · ':'Rival · ')+FIGHTERS[a.fighter]:'Waiting for rival');
   setText(score.querySelector('span')!,a?'HP '+a.hp+' · Meter '+a.meter:'');
   if(!a)return;
   if(el.dataset.fighterSkin!==a.fighter)el.dataset.fighterSkin=a.fighter;
   if(el.style.left!==a.pos+'%')el.style.left=a.pos+'%';
   if(el.dataset.guard!==String(a.guard))el.dataset.guard=String(a.guard);
   if(el.dataset.launched!==String(a.air))el.dataset.launched=String(a.air);
   const pose=a.dodge?'sidestep':a.pose?'windup-'+(a.pose==='technique'?techniqueFor(a.fighter).style:a.pose==='burst'?'super':a.pose):'';
   if(el.dataset.fighterPose!==pose)el.dataset.fighterPose=pose;
   if(a.pose)el.dataset.fighterCue=a.pose;else delete el.dataset.fighterCue;
  });
  const self=v.actors[yours],sig=self?signatureFor(self.fighter):null,tech=self?techniqueFor(self.fighter):null;
  setText($('#smokeDuelMoves'),sig&&tech?tech.name+' · '+tech.cost+' meter / Burst: '+sig.label+' · '+sig.cost+' meter':'');
  if(v.event&&v.rev!==latestEvent&&!pre&&v.status==='duel'){
   latestEvent=v.rev;
   const impact=['hit','guard-break','launch','air-hit','block','perfect'].includes(v.event.kind);
   if(impact){
    const seat=['block','perfect'].includes(v.event.kind)?v.event.seat:1-v.event.seat;
    actorNodes[seat]?.animate([{filter:'brightness(1.65)'},{filter:'brightness(1)'}],{duration:150,easing:'ease-out'});
   }
  }
  opts.onActive(v.status==='duel');setButtons();
 }
 async function call(op:string,code?:string,cmd?:string,seq?:number) {
  const fighter=fighterValid(fighters.value)?fighters.value:'cloud-prince';
  const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),6500);
  try{
   const {data,error}=await supabase.rpc('rb_smoke_duel_invite_v1',{p_op:op,p_code:code??null,p_fighter:fighter,p_action:cmd??null,p_seq:seq??null}).abortSignal(controller.signal);
   if(error)throw error;
   return data as unknown;
  }finally{clearTimeout(timeout)}
 }
 function remember(next:Snapshot){
  if(state?.code===next.code&&(state.rev>next.rev||state.rev===next.rev&&state.now>next.now))return false;
  state=next;put(next.status==='complete'?null:next.code);return true;
 }
 function laterPoll(){
  clearTimeout(timer);
  if(shown&&state&&state.status!=='complete')timer=window.setTimeout(()=>void poll(),document.hidden?1500:state.status==='waiting'?850:380);
 }
 async function poll(){
  if(!shown||!state||state.status==='complete')return;
  if(sending||loading){laterPoll();return}
  const curr=epoch,code=state.code,account=accountGeneration;loading=true;
  try{
   const result=await call('state',code);
   if(!shown||curr!==epoch||account!==accountGeneration)return;
   if(assigned(result)){
    if(remember(result)){requestFailure=false;statusOverride='';paint();}
   }else{
    state=null;put(null);statusOverride='This invite is no longer available. Create a new match or sign in again.';paint();
   }
  }catch{
   if(shown&&curr===epoch&&account===accountGeneration){statusOverride='Connection lost. Recovering your seat…';requestFailure=true;paint();}
  }finally{if(shown&&curr===epoch&&account===accountGeneration){loading=false;setButtons();laterPoll();}}
 }
 async function lobby(op:'create'|'join'|'state',code?:string){
  if(!shown||!uid||gateBusy||loading||sending)return;
  if(op!=='create'&&(!code||!valid(code))){note('Enter the 12-character code from your friend.');return}
  const curr=epoch,account=accountGeneration;
  loading=true;statusOverride='Connecting to the arena…';paint();
  try{
   const res=await call(op,code);
   if(!shown||curr!==epoch||account!==accountGeneration)return;
   if(assigned(res)){
    statusOverride='';requestFailure=false;remember(res);paint();
   }else{
    if(op==='state')put(null);
    const reason=(res as {reason?:string}|null)?.reason;
    statusOverride=reason==='limit'?'You’ve reached the invite limit for now.':reason==='sign-in'?'Sign in again to play.':'That invite is unavailable. Check the code or ask for a new one.';paint();
   }
  }catch{if(shown&&curr===epoch&&account===accountGeneration){statusOverride='Invite service unavailable. Try again in a moment.';paint();}}
  finally{if(shown&&curr===epoch&&account===accountGeneration){loading=false;setButtons();laterPoll();}}
 }
 async function send(op:'move'|'forfeit',cmd?:string){
  if(!shown||!state||sending||state.status==='complete')return;
  if(op==='move'&&(requestFailure||state.status!=='duel'||state.start===null||state.now<state.start||state.actors[state.seat]?.busy))return;
  const curr=epoch,account=accountGeneration,code=state.code,n=state.seq+1;
  sending=true;setButtons();
  try{
   const res=await call(op,code,cmd,op==='move'?n:undefined);
   if(!shown||curr!==epoch||account!==accountGeneration)return;
   if(assigned(res)){
    remember(res);requestFailure=false;
    statusOverride=op==='move'&&state&&state.seq<n?'Move not accepted. Wait for recovery or meter and try again.':'';
    if(op==='forfeit')$('[data-duel=confirmation]').hidden=true;
    paint();
   }else{statusOverride='Your seat is unavailable. Checking the match again.';requestFailure=true;paint();}
  }catch{if(shown&&curr===epoch&&account===accountGeneration){requestFailure=true;statusOverride='Move not confirmed. Recovering match state…';paint();}}
  finally{if(shown&&curr===epoch&&account===accountGeneration){sending=false;setButtons();laterPoll();}}
 }
 async function open(raw?:string,intent?:'create'|'join'){
  if(shown||!opts.onOpen())return;shown=true;panel.hidden=false;gateBusy=true;state=null;uid=null;statusOverride='Checking sign-in…';const curr=++epoch;accountGeneration++;
  const f=opts.fighter();if(fighterValid(f))fighters.value=f;
  const code=clean(raw??'');form.value=valid(code)?code:'';
  const next=shareUrl(valid(code)?code:'');
  action('signin').setAttribute('href','/tap-in.html?next='+encodeURIComponent(next.pathname+next.search));
  $('#smokeInviteTitle').focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'instant'});paint();
  let id:string|null=null;try{id=await opts.identity();}catch{}
  if(!shown||curr!==epoch)return;
  uid=id;gateBusy=false;statusOverride='';paint();
  if(id){
   const saved=get();
   if(intent==='join'&&!valid(code)){statusOverride='Older six-character arena codes are not private duel invites. Ask your friend for a new 12-character code.';paint();return;}
   if(valid(saved)&&(!valid(code)||saved===code)){form.value=saved;await lobby('state',saved);return;}
   if(intent==='create')await lobby('create');
   else if(intent==='join')await lobby('join',code);
  }
 }
 function hide(){
  if(!shown)return;
  shown=false;epoch++;accountGeneration++;clearTimeout(timer);panel.hidden=true;
  state=null;uid=null;loading=false;sending=false;gateBusy=false;requestFailure=false;latestEvent=-1;statusOverride='';
  $('[data-duel=confirmation]').hidden=true;opts.onActive(false);opts.onClose();
 }
 action('create').onclick=()=>void lobby('create');action('join').onclick=()=>void lobby('join',clean(form.value));
 form.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void lobby('join',clean(form.value));}});
 action('close').onclick=hide;action('again').onclick=()=>{state=null;statusOverride='';latestEvent=-1;paint();};
 action('forfeit').onclick=()=>{$('[data-duel=confirmation]').hidden=false;action('confirm').focus();};
 action('stay').onclick=()=>{$('[data-duel=confirmation]').hidden=true;action('forfeit').focus();};
 action('confirm').onclick=()=>void send('forfeit');
 action('copy').onclick=async()=>{if(!state)return;const link=shareUrl(state.code).href;
  try{await navigator.clipboard.writeText(link);note('Invite link copied.')}catch{const field=$<HTMLInputElement>('#smokeDuelShare');field.focus();field.select();note('Select and copy the code, then send it to your friend.');}
 };
 nodes.forEach(b=>{b.onclick=()=>void send('move',b.dataset.duelMove);});
 const keys:Readonly<Record<string,string>>={a:'left',d:'right',ArrowLeft:'left',ArrowRight:'right',w:'jump',ArrowUp:'jump',Shift:'dash',z:'backstep',q:'sidestep',s:'guard',f:'light',g:'heavy',e:'technique',h:'burst'};
 window.addEventListener('keydown',e=>{if(!shown||ignoreFightShortcut(e))return;const cmd=keys[e.key];if(!cmd)return;e.preventDefault();void send('move',cmd);});
 supabase.auth.onAuthStateChange((event,session)=>{
  if(shown&&uid&&(event==='SIGNED_OUT'||(session?.user?.id&&session.user.id!==uid))){
   uid=null;state=null;accountGeneration++;clearTimeout(timer);loading=false;sending=false;requestFailure=false;statusOverride='Sign in with your original account to recover your seat.';paint();
  }
 });
 document.addEventListener('visibilitychange',()=>{
  if(shown&&!document.hidden&&state&&state.status!=='complete'){clearTimeout(timer);void poll();}
 });
 return {open,hide,isOpen:()=>shown};
}
