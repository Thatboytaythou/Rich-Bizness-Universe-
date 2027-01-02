import {serverConnection,paymentConfigured} from '../../packages/config/src/server-connection.js';
import {createClient} from '@supabase/supabase-js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const NONCE=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SESSION=/^cs_live_[A-Za-z0-9_]+$/;
const INTENT=/^pi_[A-Za-z0-9_]+$/;
const MAX_ROWS=100;
const unique=a=>[...new Set(a)];
const validAmount=n=>Number.isSafeInteger(n)&&n>0&&n<=99999999;
const TAX_CONTRACT='wallpaper-exclusive-v1';
const WALLPAPER_TAX_CODE='txcd_10501000';
function taxSettings(env=process.env){
 if(env.RB_STORE_WALLPAPER_TAX_ENABLED===undefined||env.RB_STORE_WALLPAPER_TAX_ENABLED==='false')return {valid:true,product:null};
 const product=env.RB_STORE_WALLPAPER_TAX_PRODUCT_ID;
 return env.RB_STORE_WALLPAPER_TAX_ENABLED==='true'&&UUID.test(product??'')?{valid:true,product:product.toLowerCase()}:{valid:false,product:null};
}
export function ownerCheckoutKey(owner,nonce){
 if(!UUID.test(owner)||!NONCE.test(nonce))throw Error('invalid_checkout_identity');
 return 'rb-store-v2:'+owner.toLowerCase()+':'+nonce.toLowerCase();
}
export function validateOrderSet(rows,owner,key){
 if(!Array.isArray(rows)||!rows.length||rows.length>MAX_ROWS)throw Error('checkout_order_count_invalid');
 const ids=unique(rows.map(r=>r.id));
 if(ids.length!==rows.length||rows.some(r=>!UUID.test(r.id)||r.buyer_id!==owner||r.metadata?.checkout_key!==key||r.fulfillment_type!=='digital'||r.currency?.toLowerCase()!=='usd'||!validAmount(r.amount_total)))throw Error('checkout_order_identity_mismatch');
 const total=rows.reduce((sum,r)=>sum+r.amount_total,0);
 if(!validAmount(total)||total<50)throw Error('checkout_amount_invalid');
 const states=unique(rows.map(r=>r.payment_status)),sessions=unique(rows.map(r=>r.stripe_checkout_session_id).filter(Boolean)),intents=unique(rows.map(r=>r.stripe_payment_intent_id).filter(Boolean));
 if(sessions.length>1||sessions.some(s=>!SESSION.test(s))||intents.length>1||intents.some(i=>!INTENT.test(i)))throw Error('checkout_processor_mismatch');
 const state=states.length===1?states[0]:'mixed';
 if(state==='paid'&&(intents.length!==1||rows.some(r=>r.stripe_payment_intent_id!==intents[0])))throw Error('paid_receipt_unverified');
 return {ids,total,state,session:sessions[0]??null,intent:intents[0]??null};
}
export function stripeStoreFields(owner,key,total,taxProduct=null){
 if(!UUID.test(owner)||!key.startsWith('rb-store-v2:'+owner.toLowerCase()+':')||!validAmount(total)||total<50||(taxProduct!==null&&!UUID.test(taxProduct)))throw Error('checkout_fields_invalid');
 const fields=new URLSearchParams({mode:'payment',client_reference_id:owner,success_url:'https://rich-bizness.com/store?checkout=return',cancel_url:'https://rich-bizness.com/store?checkout=cancelled','line_items[0][quantity]':'1','line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(total),'line_items[0][price_data][product_data][name]':'Rich Bizness digital order'});
 for(const prefix of ['metadata','payment_intent_data[metadata]'])for(const [name,value] of [['checkout_key',key],['buyer_id',owner]])fields.set(prefix+'['+name+']',value);
 if(taxProduct){
  fields.set('automatic_tax[enabled]','true');
  fields.set('billing_address_collection','required');
  fields.set('line_items[0][price_data][tax_behavior]','exclusive');
  fields.set('line_items[0][price_data][product_data][tax_code]',WALLPAPER_TAX_CODE);
  fields.set('line_items[0][price_data][product_data][name]','Money Road Wallpaper Pack');
  for(const prefix of ['metadata','payment_intent_data[metadata]']){
   fields.set(prefix+'[rb_store_tax]',TAX_CONTRACT);
   fields.set(prefix+'[rb_store_tax_product]',taxProduct);
  }
 }
 return fields;
}
export function stripeSessionDestination(s,owner,key,total,taxProduct=null){
 if(!s||s.livemode!==true||!SESSION.test(s.id)||s.mode!=='payment'||s.client_reference_id!==owner||s.metadata?.checkout_key!==key||s.metadata?.buyer_id!==owner||s.currency!=='usd')throw Error('stripe_checkout_identity_mismatch');
 if(taxProduct){
  const details=s.total_details,tax=details?.amount_tax;
  if(s.metadata.rb_store_tax!==TAX_CONTRACT||s.metadata.rb_store_tax_product!==taxProduct||s.automatic_tax?.enabled!==true||
   !['complete','requires_location_inputs'].includes(s.automatic_tax?.status)||s.amount_subtotal!==total||
   !Number.isSafeInteger(tax)||tax<0||details?.amount_shipping!==0||details?.amount_discount!==0||
   !validAmount(s.amount_total)||s.amount_total!==total+tax)throw Error('stripe_checkout_tax_mismatch');
 }else if(s.metadata.rb_store_tax!==undefined||s.automatic_tax?.enabled===true||s.amount_total!==total)throw Error('stripe_checkout_identity_mismatch');
 if(s.status!=='open'||s.payment_status!=='unpaid')return null;
 const url=new URL(s.url??'');if(url.origin!=='https://checkout.stripe.com'||url.username||url.password)throw Error('stripe_checkout_destination_invalid');
 return url.href;
}
const reply=(state,checkoutKey,extra={})=>({state,checkoutKey,...extra});
// No settlement RPC or paid-state mutation is allowed here. Use verified webhook state.
export async function runStoreCheckout(io,owner,nonce,now=Date.now()){
 const key=ownerCheckoutKey(owner,nonce);
 if(!await io.ready())return reply('not_started',nonce,{error:'checkout_not_enabled'});
 let rows=await io.orders(key);
 if(!rows.length){if(!await io.eligibleCart(owner))return reply('not_started',nonce,{error:'unsupported_cart'});await io.reserveOrders(key);rows=await io.orders(key);}
 const order=validateOrderSet(rows,owner,key);
 if(order.state==='paid')return reply(await io.hasRefund(order.intent)?'refund_review':'paid',nonce);
 if(order.state!=='pending'||order.intent)return reply('review_required',nonce);
 const taxProduct=io.taxProduct??null;
 if(taxProduct&&(rows.length!==1||rows[0].product_id!==taxProduct||rows[0].quantity!==1))return reply('review_required',nonce);
 // Do not recreate old unlinked sessions beyond a conservative idempotency window.
 if(!order.session&&rows.some(r=>!Number.isFinite(Date.parse(r.created_at))||Date.parse(r.created_at)>now+60000||now-Date.parse(r.created_at)>20*3600000))return reply('review_required',nonce);
 const session=order.session?await io.getSession(order.session):await io.createSession(stripeStoreFields(owner,key,order.total,taxProduct),key);
 if(order.session&&session?.id!==order.session)throw Error('stripe_session_mismatch');
 const destination=stripeSessionDestination(session,owner,key,order.total,taxProduct);
 if(!destination)return reply(session.status==='expired'?'review_required':'pending',nonce);
 if(!await io.attachSession(key,owner,session.id,order.ids))return reply('pending',nonce);
 return reply('redirect',nonce,{checkoutUrl:destination});
}
function json(res,status,body){res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store, max-age=0');res.end(JSON.stringify(body));}
async function bodyOf(req){if(req.body&&typeof req.body==='object')return req.body;if(typeof req.body==='string'){if(req.body.length>1024)throw Error('body_too_large');return JSON.parse(req.body);}const chunks=[];let bytes=0;for await(const chunk of req){const b=Buffer.from(chunk);bytes+=b.length;if(bytes>1024)throw Error('body_too_large');chunks.push(b);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
function checked(r){if(r.error)throw Error('database_operation_failed');return r.data;}
async function checkoutReady(admin,tax){
 const result=await admin.rpc('rb_store_checkout_v2_ready');
 if(result.error||result.data!=='owner-bound-digital-v2')return false;
 if(!tax.product)return true;
 const taxResult=await admin.rpc('rb_store_wallpaper_tax_ready');
 return !taxResult.error&&taxResult.data===TAX_CONTRACT;
}
export default async function handler(req,res){
 const tax=taxSettings();
 if(req.method==='GET'){
  if(req.query?.view!=='readiness')return json(res,200,{ok:true,service:'rich-bizness-store-checkout',settlement:'webhook-only',scope:'api_liveness_only'});
  const connection=serverConnection();
  let ready=false;
  // The public readiness contract exposes a scope, not an unpublished product ID.
  const cartPolicy=tax.product?{mode:"single-copy"}:null;
  if(tax.valid&&process.env.RB_STORE_CHECKOUT_V2_ENABLED==='true'&&paymentConfigured(connection)){
   try{const admin=createClient(connection.url,connection.service,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,signal:AbortSignal.timeout(5000)})}});ready=await checkoutReady(admin,tax);if(ready&&cartPolicy){const {data,error}=await admin.from('products').select('id').eq('id',tax.product).eq('status','active').eq('is_public',true).maybeSingle();ready=!error&&data?.id===tax.product;if(ready)cartPolicy.productId=tax.product;}}catch{ready=false;/* Readiness is unavailable, not enabled. */}
  }
  return json(res,200,{ok:true,available:ready,scope:'configuration_and_database_contract',...(cartPolicy?{cartPolicy}:{})});
 }
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return json(res,405,{error:'method_not_allowed'});}
 const token=String(req.headers.authorization??'');if(!token.startsWith('Bearer '))return json(res,401,{error:'missing_session'});
 let nonce;try{nonce=(await bodyOf(req)).checkoutKey;}catch{return json(res,400,{error:'invalid_request'});}
 if(typeof nonce!=='string'||!NONCE.test(nonce))return json(res,400,{error:'invalid_checkout_key'});
 // Explicit flag AND reviewed database readiness contract are mandatory; no live activation in this commit.
 if(!tax.valid||process.env.RB_STORE_CHECKOUT_V2_ENABLED!=='true')return json(res,503,reply('not_started',nonce,{error:'checkout_not_enabled'}));
 const connection=serverConnection(),{url,pub,service,stripe:secret}=connection;
 if(!paymentConfigured(connection))return json(res,503,reply('not_started',nonce,{error:'checkout_not_enabled'}));
 try{
  const opts={auth:{persistSession:false,autoRefreshToken:false}},auth=createClient(url,pub,opts);
  const result=await auth.auth.getUser(token.slice(7)),owner=result.data?.user?.id;if(result.error||!owner||!UUID.test(owner))return json(res,401,{error:'invalid_session'});
  const user=createClient(url,pub,{...opts,global:{headers:{Authorization:token}}}),admin=createClient(url,service,opts);
  const load=async key=>checked(await admin.from('store_orders').select('id,buyer_id,product_id,quantity,amount_total,currency,payment_status,fulfillment_type,metadata,created_at,stripe_checkout_session_id,stripe_payment_intent_id').eq('metadata->>checkout_key',key).limit(MAX_ROWS+1));
  const stripe=async(path,init={})=>{const response=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{...init,headers:{Authorization:'Bearer '+secret,...init.headers},signal:AbortSignal.timeout(15000),redirect:'error'});if(!response.ok)throw Error('stripe_checkout_unavailable');return response.json();};
  const io={
   taxProduct:tax.product,
   ready:()=>checkoutReady(admin,tax),
   orders:load,
   eligibleCart:async id=>{
    const cart=checked(await admin.from('store_cart_items').select('product_id,quantity,price_cents,currency').eq('user_id',id).limit(MAX_ROWS+1));
    if(!cart.length||cart.length>MAX_ROWS||cart.some(r=>!UUID.test(r.product_id)||!Number.isSafeInteger(r.quantity)||r.quantity<1||!validAmount(r.price_cents)||r.currency?.toLowerCase()!=='usd'))return false;
    if(tax.product&&(cart.length!==1||cart[0].product_id!==tax.product||cart[0].quantity!==1))return false;
    const ids=unique(cart.map(r=>r.product_id)),products=checked(await admin.from('products').select('id,is_digital,price_cents,currency,status,is_public,fulfillment_type').in('id',ids)),total=cart.reduce((sum,row)=>sum+row.quantity*row.price_cents,0);
    return validAmount(total)&&total>=50&&ids.length===products.length&&cart.every(row=>products.some(p=>p.id===row.product_id&&p.is_digital===true&&(p.fulfillment_type??'digital')==='digital'&&p.status==='active'&&p.is_public===true&&p.price_cents===row.price_cents&&p.currency?.toLowerCase()==='usd'));
   },
   reserveOrders:async key=>{const data=checked(await user.rpc('rb_store_checkout',{p_idempotency_key:key}));if(data?.ok!==true||data.checkout_key!==key)throw Error('order_creation_unconfirmed');},
   hasRefund:async intent=>Boolean(checked(await admin.from('rb_stripe_refund_review').select('payment_intent_id').eq('payment_intent_id',intent).limit(1)).length),
   getSession:id=>stripe('/'+encodeURIComponent(id)),
   createSession:(fields,key)=>stripe('',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':key},body:fields}),
   attachSession:async(key,buyer,id,ids)=>{
    checked(await admin.from('store_orders').update({stripe_checkout_session_id:id}).eq('metadata->>checkout_key',key).eq('buyer_id',buyer).eq('payment_status','pending').is('stripe_checkout_session_id',null).in('id',ids));
    const rows=await load(key),order=validateOrderSet(rows,buyer,key);return order.state==='pending'&&order.ids.length===ids.length&&ids.every(x=>order.ids.includes(x))&&rows.every(row=>row.stripe_checkout_session_id===id);
   }
  };
  const output=await runStoreCheckout(io,owner,nonce);return json(res,output.state==='not_started'?409:200,output);
 }catch{return json(res,503,reply('pending',nonce,{error:'checkout_outcome_unconfirmed'}));}
}
