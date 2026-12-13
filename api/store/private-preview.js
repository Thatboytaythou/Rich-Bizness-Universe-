import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {serverConnection} from '../../packages/config/src/server-connection.js';

const PRODUCTION_ORIGIN='https://xfsrqomsiulswbalgknx.supabase.co';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const DIGEST=/^[0-9a-f]{64}$/;
const COVER=/^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/;

export function isPrivatePreviewOwner(id,digest){
 return typeof digest==='string'&&DIGEST.test(digest)&&typeof id==='string'&&UUID.test(id)&&createHash('sha256').update(id.toLowerCase()).digest('hex')===digest;
}

export function readStorePreview(raw){
 if(typeof raw!=='string'||raw.length>58000)throw Error('preview_unavailable');
 const d=JSON.parse(raw);
 const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(!d||!text(d.name,100)||!text(d.coverAlt,180)||!text(d.description,750)||
   !Number.isSafeInteger(d.priceCents)||d.priceCents<1||d.priceCents>1000000||d.currency!=='USD'||
   !text(d.cover,56000)||!COVER.test(d.cover)||!Array.isArray(d.files)||!d.files.length||d.files.length>8||!d.files.every(x=>text(x,120)))throw Error('preview_unavailable');
 const {name,priceCents,currency,cover,coverAlt,description,files}=d;
 return {name,priceCents,currency,cover,coverAlt,description,files};
}

const STORE_STRIPE_ACCOUNT_DIGEST='a63ea6a23f46486355abf0b6215accfdb363c4fd6bad535ac127764b84cf363c';
const STRIPE_ACCOUNT='https://api.stripe.com/v1/account';

// Report categories only, never any part of the credential. Do not infer validity
// from a suffix pattern: Stripe validates actual tokens on the fixed account URL.
export function classifyStoreStripeCredential(stripe){
 if(typeof stripe!=='string'||!stripe.trim())return 'missing';
 if(/^whsec_/.test(stripe))return 'webhook_secret';
 if(/^pk_(live|test)_/.test(stripe))return 'publishable';
 if(/^(sk|rk)_test_/.test(stripe))return 'test_key';
 if(/[.…•*]{3,}|[…]/.test(stripe))return 'incomplete';
 if(!/^(sk|rk)_live_/.test(stripe))return 'unrecognized';
 if(!/^(sk|rk)_live_[A-Za-z0-9._~+\/-]{16,}={0,2}$/.test(stripe)||stripe.length>1000)return 'malformed_live_key';
 return 'live_server_key';
}

// No calls other than this GET. Never return the account object or log credentials.
export async function inspectStoreStripe(stripe,{fetcher=fetch,expected=STORE_STRIPE_ACCOUNT_DIGEST}={}){
 const quality=classifyStoreStripeCredential(stripe);
 if(quality!=='live_server_key')return {state:quality};
 try{
  const response=await fetcher(STRIPE_ACCOUNT,{method:'GET',headers:{Authorization:'Bearer '+stripe},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});
  if(response.status===401)return {state:'stripe_rejected'};
  if(response.status===403)return {state:'stripe_permission_denied'};
  if(!response.ok)return {state:'not_verified'};
  const account=await response.json();
  if(account?.object!=='account'||!/^acct_[A-Za-z0-9]+$/.test(account.id??''))return {state:'not_verified'};
  if(createHash('sha256').update(account.id).digest('hex')!==expected)return {state:'different_account'};
  return {state:'matched',chargesEnabled:account.charges_enabled===true,payoutsEnabled:account.payouts_enabled===true};
 }catch{return {state:'not_verified'};}
}

export function createPrivatePreviewHandler({connect=serverConnection,verify=verifyUser,inspect=inspectStoreStripe,env=process.env}={}){
 return async function handler(req,res){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('Vary','Authorization');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  const send=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
  if(req.method!=='GET'){res.setHeader('Allow','GET');return send(405,{error:'method_not_allowed'});}
  const token=/^Bearer ([^\s]{1,10000})$/.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return send(401,{error:'sign_in_required'});
  const {url,pub,stripe}=connect();
  if(url!==PRODUCTION_ORIGIN||!pub)return send(503,{error:'preview_unavailable'});
  try{
   const id=await verify(url,pub,token);
   if(!id)return send(401,{error:'sign_in_required'});
   if(!isPrivatePreviewOwner(id,env.RB_STORE_PREVIEW_OWNER_DIGEST))return send(404,{error:'preview_not_available'});
   if(req.query?.view==='payment-routing')return send(200,await inspect(stripe));
   return send(200,readStorePreview(env.RB_STORE_PREVIEW_DRAFT_JSON));
  }catch{return send(503,{error:'preview_unavailable'});}
 };
}
async function verifyUser(url,key,token){
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(6500)})}});
 const {data,error}=await client.auth.getUser(token);
 if(error){if([400,401,403].includes(Number(error.status)))return null;throw error;}
 return data.user?.id??null;
}
export default createPrivatePreviewHandler();
