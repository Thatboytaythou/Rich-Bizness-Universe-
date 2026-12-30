import {supabase} from '../../core/supabase/client';
import type {Command} from './golf-putt-engine';
export type Match={ok:true;code:string;seat:0|1;course:number;joined:boolean;closed:boolean;commands:[Command[],Command[]]};
const int=(n:unknown,lo:number,hi:number)=>typeof n==='number'&&Number.isInteger(n)&&n>=lo&&n<=hi;
export function validMatch(v:unknown):v is Match{
 const s=v as Match;return !!s&&s.ok===true&&typeof s.code==='string'&&/^[A-F0-9]{16}$/.test(s.code)&&(s.seat===0||s.seat===1)&&int(s.course,0,6)&&typeof s.joined==='boolean'&&typeof s.closed==='boolean'&&Array.isArray(s.commands)&&s.commands.length===2&&s.commands.every(a=>Array.isArray(a)&&a.length<=36&&a.every(x=>x&&int(x.a,-3142,3142)&&int(x.p,40,1000)));
}
export function golfOnline(onMatch:(s:Match)=>void,onStatus:(s:string)=>void){
 let uid:string|null=null,match:Match|null=null,busy=false,alive=true,generation=0,controller:AbortController|null=null;
 const sub=supabase.auth.onAuthStateChange((_e,session)=>{if(uid&&session?.user.id!==uid){generation++;controller?.abort();uid=null;match=null;onStatus('Sign-in changed. Reconnect to play.');}});
 async function call(op:string,code:string|null=null,course:number|null=null,index:number|null=null,shot:Command|null=null){
  if(!alive||busy||!uid)return null;busy=true;const g=generation;controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),6500);
  try{const {data,error}=await supabase.rpc('rb_golf_putt_invite_v1',{p_op:op,p_code:code,p_course:course,p_index:index,p_angle:shot?.a??null,p_power:shot?.p??null}).abortSignal(controller.signal);if(g!==generation||!alive)return null;if(error)throw Error('Network or invite setup unavailable');
   if(validMatch(data)){match=data;onMatch(data);return data;}
   const value=data as {ok?:boolean;ready?:boolean;reason?:string}|null;
   if(value?.ok&&value.ready)return value;
   if(op!=='resume')onStatus(value?.reason==='active-room'?'Leave your previous invite before joining.':value?.reason==='stale-shot'?'Shot changed; recovering match.':'Invite unavailable, full or expired.');return null;
  }catch{if(g===generation&&alive)onStatus('Connection unavailable. Retry; the confirmed shot history is safe.');return null;}finally{clearTimeout(timeout);busy=false;controller=null;}
 }
 async function open(){const g=generation;const {data,error}=await supabase.auth.getUser().catch(()=>({data:{user:null},error:true}));if(!alive||g!==generation)return false;uid=!error&&data.user&&!data.user.is_anonymous?data.user.id:null;if(!uid){onStatus('Tap In to play online.');return false;}const health=await call('health');if(!health)return false;await call('resume');return true;}
 return {open,create:(course:number)=>call('create',null,course),join:(code:string)=>/^[A-F0-9]{16}$/.test(code)?call('join',code):(onStatus('Enter the 16-character invite code.'),Promise.resolve(null)),poll:()=>match&&!match.closed?call('state',match.code):Promise.resolve(null),shot:(shot:Command)=>match?.joined&&!match.closed?call('shot',match.code,null,match.commands[match.seat].length,shot):Promise.resolve(null),leave:()=>match?call('leave',match.code):Promise.resolve(null),get match(){return match},get busy(){return busy},destroy(){alive=false;generation++;controller?.abort();sub.data.subscription.unsubscribe();}};
}
