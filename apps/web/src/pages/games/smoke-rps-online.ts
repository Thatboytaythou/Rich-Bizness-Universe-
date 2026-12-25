import {supabase} from '../../core/supabase/client';
import {isTechnique,type Technique,type TechniqueDecision} from './smoke-rps-engine';

export type OnlineRound={round:number;moves:[TechniqueDecision,TechniqueDecision];winner:-1|0|1;seals:number;blocked:boolean;reason:'round'|'forfeit';at:number};
export type OnlineSnapshot={ok:true;code:string;seat:0|1;joined:boolean;status:'waiting'|'choose'|'reveal'|'complete';rev:number;round:number;score:[number,number];energy:[number,number];start:number|null;deadline:number|null;locked:[boolean,boolean];ready:[boolean,boolean];last:OnlineRound|null;winner:-1|0|1|null;now:number};
const clean=(s:string)=>s.toUpperCase().replace(/[\s-]/g,'');
const validCode=(s:string)=>/^[A-F0-9]{16}$/.test(s);
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const pair=(v:unknown,p:(value:unknown)=>boolean)=>Array.isArray(v)&&v.length===2&&v.every(p);
function validate(v:unknown):v is OnlineSnapshot{
 if(!v||typeof v!=='object')return false;
 const s=v as Partial<OnlineSnapshot>;
 if(s.ok!==true||typeof s.code!=='string'||!validCode(s.code)||!(s.seat===0||s.seat===1)||typeof s.joined!=='boolean'||!['waiting','choose','reveal','complete'].includes(s.status??'')||!integer(s.rev,0,1e9)||!integer(s.round,0,1e7)||!pair(s.score,x=>integer(x,0,5))||!pair(s.energy,x=>integer(x,0,4))||!pair(s.locked,x=>typeof x==='boolean')||!pair(s.ready,x=>typeof x==='boolean')||typeof s.now!=='number'||!Number.isFinite(s.now)||!(s.winner===null||s.winner===-1||s.winner===0||s.winner===1))return false;
 if(s.status==='choose'&&(!Number.isFinite(s.start)||!Number.isFinite(s.deadline)||s.last!==null))return false;
 if(s.last!==null){const l=s.last;if(!l||!integer(l.round,0,1e7)||!pair(l.moves,x=>x===null||isTechnique(x))||!(l.winner===-1||l.winner===0||l.winner===1)||!integer(l.seals,0,2)||typeof l.blocked!=='boolean'||!['round','forfeit'].includes(l.reason)||typeof l.at!=='number'||!Number.isFinite(l.at))return false;}
 return true;
}
type Operation='health'|'create'|'join'|'resume'|'state'|'move'|'ready'|'leave';
const errors:Record<string,string>={'sign-in':'Tap In with your account to play online.','unavailable':'Invite unavailable, already full, or expired.','active-room':'Finish or leave your current match before joining another.','rate-limit':'Too many recent invites. Try again in a few minutes.','invalid':'Invalid match request.'};

export function createRpsOnline(opts:{onState:(s:OnlineSnapshot)=>void;onStatus:(s:string)=>void;onDisconnected:()=>void;onBusy:(busy:boolean)=>void}){
 let uid:string|null=null,snapshot:OnlineSnapshot|null=null,active=false,busy=false,online=false,generation=0,poll=0,watchdog=0,controller:AbortController|null=null,anchor=0,offset=0,failed=false;
 let queued:{op:Operation;code:string|null;move:Technique|null;round:number|null;resolve:(value:unknown)=>void}|null=null;
 const subscribers=supabase.auth.onAuthStateChange((_event,session)=>{
  if(active&&uid&&(!session||session.user.id!==uid)){close();opts.onStatus('Your sign-in changed. Reopen Online Duel to reconnect.');opts.onDisconnected();}
 });
 function remember(code:string|null){if(!uid)return;try{const key='rb.smoke.rps.invite.'+uid;if(code)localStorage.setItem(key,code);else localStorage.removeItem(key);}catch{}}
 function stored(){if(!uid)return '';try{return localStorage.getItem('rb.smoke.rps.invite.'+uid)??'';}catch{return '';}}
 const now=()=>offset+Math.max(0,performance.now()-anchor);
 const isBusy=()=>busy;
 const isConnected=()=>online&&!failed;
 function setBusy(v:boolean){busy=v;opts.onBusy(v);}
 function stopPoll(){clearTimeout(poll);poll=0;}
 function schedule(){stopPoll();if(active&&snapshot&&snapshot.status!=='complete')poll=Number(setTimeout(()=>{void call('state',snapshot!.code);},snapshot.status==='choose'?650:1200));}
 function accept(next:OnlineSnapshot){
  if(snapshot&&snapshot.code===next.code&&next.rev<snapshot.rev)return;
  snapshot=next;anchor=performance.now();offset=next.now;failed=false;online=true;remember(next.code);
  if(next.status==='complete')remember(null);
  opts.onState(next);
 }
 async function call(op:Operation,code:string|null=null,move:Technique|null=null,round:number|null=null){
  if(!active)return null;
  if(busy){if(op==='state'||queued)return null;return await new Promise<unknown>(resolve=>{queued={op,code,move,round,resolve};});}
  stopPoll();setBusy(true);const gen=generation;const abort=new AbortController();controller=abort;
  watchdog=Number(setTimeout(()=>abort.abort(),6500));
  try{
   const {data,error}=await supabase.rpc('rb_smoke_rps_invite_v1',{p_op:op,p_code:code,p_move:move,p_round:round}).abortSignal(abort.signal);
   if(gen!==generation)return null;
   if(error)throw Error('Network or setup unavailable');
   if(validate(data)){accept(data);return data;}
   const reply=data&&typeof data==='object'&&!Array.isArray(data)?data:{};
   if(reply.ok===true&&reply.ready===true){online=true;failed=false;return reply;}
   if(reply.reason==='unavailable'&&op==='state'){snapshot=null;remember(null);online=false;opts.onDisconnected();}
   if(op!=='resume')opts.onStatus(errors[String(reply.reason)]??'Invite service unavailable. Try again.');
   return null;
  }catch{
   if(gen===generation){failed=true;opts.onStatus(snapshot?'Connection interrupted. Recovering the server state…':'Online setup is unavailable. Offline and local play still work.');if(snapshot)opts.onDisconnected();}
   return null;
  }finally{
   if(gen===generation){clearTimeout(watchdog);watchdog=0;controller=null;setBusy(false);const pending=queued;queued=null;if(pending){void call(pending.op,pending.code,pending.move,pending.round).then(pending.resolve);}else schedule();}
  }
 }
 async function open(initial=''){
  close();active=true;const gen=generation;opts.onStatus('Checking sign-in…');setBusy(true);
  const {data,error}=await supabase.auth.getUser().catch(()=>({data:{user:null},error:true}));
  if(gen!==generation)return;
  uid=!error&&data.user&&!data.user.is_anonymous?data.user.id:null;setBusy(false);
  if(!uid){opts.onStatus(errors['sign-in']!);return;}
  const health=await call('health');if(gen!==generation||!health)return;
  const code=clean(initial||stored());
  if(validCode(code)){
    if(initial)opts.onStatus('Invite code ready. Join or recover your match.');
    else{await call('state',code);if(snapshot)return;}
  }
  const recovered=await call('resume');if(gen!==generation||recovered)return;
  opts.onStatus(validCode(code)?'Invite ready. Join the match.':'Create a private invite, or enter a friend’s code.');
 }
 function close(){generation++;active=false;const pending=queued;queued=null;pending?.resolve(null);stopPoll();clearTimeout(watchdog);controller?.abort();controller=null;snapshot=null;uid=null;online=false;failed=false;setBusy(false);}
 return {open,close,destroy:()=>{close();subscribers.data.subscription.unsubscribe();},now,isBusy,isConnected,
  create:()=>call('create'),join:(code:string)=>validCode(clean(code))?call('join',clean(code)):(opts.onStatus('Enter a 16-character invite code.'),Promise.resolve(null)),
  submit:(move:Technique,round:number)=>snapshot?.status==='choose'&&!snapshot.locked[snapshot.seat]&&online&&!failed?call('move',snapshot.code,move,round):Promise.resolve(null),
  ready:()=>snapshot?.status==='reveal'?call('ready',snapshot.code,null,snapshot.round):Promise.resolve(null),
  leave:()=>snapshot?call('leave',snapshot.code,null,snapshot.round):Promise.resolve(null),
  retry:()=>snapshot?call('state',snapshot.code):open(),
  get snapshot(){return snapshot;},get account(){return uid;}
 };
}
