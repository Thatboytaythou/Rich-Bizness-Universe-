import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';

declare const __RB_DIMENSION_SANDBOX__:boolean;
export const testAccess=typeof __RB_DIMENSION_SANDBOX__!=='undefined' && __RB_DIMENSION_SANDBOX__;

export async function dimensionAction(
  userId:string, current:()=>boolean, signal:AbortSignal,
  input:{action:'queue'}|{action:'approve'|'deny';id:string;version:string}|{action:'checkout';id:string}
){
  if(!testAccess||!current())throw Error('Test access unavailable');
  const {data:{session}}=await supabase.auth.getSession();
  if(!current()||!session?.access_token||session.user.id!==userId)throw Error('Sign in again');
  const {response,payload}=await fetchJsonWithTimeout('/api/dimensions/checkout',{
    method:'POST',signal,cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},
    body:JSON.stringify(input)
  },18000);
  if(!response.ok||!current()||!payload)throw Error('Request not confirmed');
  return payload as {url?:string;ok?:boolean;items?:unknown[]};
}
