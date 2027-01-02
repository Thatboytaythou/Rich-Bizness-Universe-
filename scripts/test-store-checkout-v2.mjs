import assert from 'node:assert/strict';
import {ownerCheckoutKey,stripeStoreFields,validateOrderSet,stripeSessionDestination,runStoreCheckout} from '../api/store/checkout.js';
import {BUCKETS,uploadBucketMode} from '../packages/config/src/buckets.ts';
const owner='12345678-1234-4234-8234-123456789012',nonce='12345678-1234-4234-8234-123456789013',other='12345678-1234-4234-8234-123456789014',id='12345678-1234-4234-8234-123456789015',key=ownerCheckoutKey(owner,nonce),now=Date.parse('2026-11-28T00:00:00Z');
assert.notEqual(ownerCheckoutKey(other,nonce),key);
assert.throws(()=>ownerCheckoutKey(owner,'invalid'));
const row={id,buyer_id:owner,metadata:{checkout_key:key},fulfillment_type:'digital',currency:'usd',amount_total:500,payment_status:'pending',stripe_checkout_session_id:null,stripe_payment_intent_id:null,created_at:new Date(now).toISOString()};
const session={id:'cs_live_fixture',livemode:true,mode:'payment',client_reference_id:owner,metadata:{checkout_key:key,buyer_id:owner},amount_total:500,currency:'usd',status:'open',payment_status:'unpaid',url:'https://checkout.stripe.com/c/pay/fixture'};
assert.throws(()=>validateOrderSet([{...row,buyer_id:other}],owner,key));
assert.throws(()=>validateOrderSet([{...row,amount_total:0}],owner,key));
assert.throws(()=>validateOrderSet([{...row,fulfillment_type:'shipping'}],owner,key));
assert.throws(()=>validateOrderSet([{...row,payment_status:'paid'}],owner,key));
assert.throws(()=>stripeSessionDestination({...session,url:'https://checkout.stripe.com.evil.invalid/'},owner,key,500));
assert.throws(()=>stripeSessionDestination({...session,livemode:false},owner,key,500));
assert.throws(()=>stripeSessionDestination({...session,amount_total:501},owner,key,500));
assert.equal(stripeSessionDestination({...session,payment_status:'paid'},owner,key,500),null);
const fields=stripeStoreFields(owner,key,500);assert.equal(fields.get('metadata[checkout_key]'),key);assert.equal(fields.get('payment_intent_data[metadata][checkout_key]'),key);assert.equal(fields.get('line_items[0][price_data][unit_amount]'),'500');
const wallpaper='12345678-1234-4234-8234-123456789016';
const taxedFields=stripeStoreFields(owner,key,299,wallpaper);
assert.equal(fields.get('automatic_tax[enabled]'),null);
assert.equal(taxedFields.get('automatic_tax[enabled]'),'true');
assert.equal(taxedFields.get('line_items[0][price_data][product_data][tax_code]'),'txcd_10501000');
assert.equal(taxedFields.get('line_items[0][price_data][tax_behavior]'),'exclusive');
assert.equal(taxedFields.get('payment_intent_data[metadata][rb_store_tax]'),'wallpaper-exclusive-v1');
const taxed={...session,amount_subtotal:299,amount_total:320,automatic_tax:{enabled:true,status:'complete'},
 metadata:{...session.metadata,rb_store_tax:'wallpaper-exclusive-v1',rb_store_tax_product:wallpaper},
 total_details:{amount_tax:21,amount_shipping:0,amount_discount:0}};
assert.equal(stripeSessionDestination(taxed,owner,key,299,wallpaper),session.url);
const waitingForAddress={...taxed,amount_total:299,automatic_tax:{enabled:true,status:'requires_location_inputs'},total_details:{...taxed.total_details,amount_tax:0}};
assert.equal(stripeSessionDestination(waitingForAddress,owner,key,299,wallpaper),session.url);
assert.throws(()=>stripeSessionDestination({...taxed,amount_total:321},owner,key,299,wallpaper));
assert.throws(()=>stripeSessionDestination({...taxed,amount_subtotal:298},owner,key,299,wallpaper));
assert.throws(()=>stripeSessionDestination({...taxed,total_details:{...taxed.total_details,amount_shipping:1}},owner,key,299,wallpaper));
assert.throws(()=>stripeSessionDestination({...taxed,total_details:{...taxed.total_details,amount_discount:1}},owner,key,299,wallpaper));
assert.throws(()=>stripeSessionDestination({...taxed,automatic_tax:{enabled:true,status:'failed'}},owner,key,299,wallpaper));
assert.throws(()=>stripeSessionDestination(taxed,owner,key,299,other));
assert.throws(()=>stripeSessionDestination(taxed,owner,key,299));
let rows=[],calls=[];
const io={ready:async()=>true,orders:async()=>rows,eligibleCart:async()=>true,reserveOrders:async()=>{calls.push('reserve');rows=[{...row}]},hasRefund:async()=>false,getSession:async()=>{calls.push('retrieve');return session},createSession:async(f,k)=>{assert.equal(k,key);calls.push('stripe');return session},attachSession:async()=>{rows=rows.map(r=>({...r,stripe_checkout_session_id:session.id}));calls.push('attach');return true}};
assert.equal((await runStoreCheckout({...io,ready:async()=>false},owner,nonce,now)).state,'not_started');assert.deepEqual(calls,[]);
assert.equal((await runStoreCheckout({...io,eligibleCart:async()=>false},owner,nonce,now)).state,'not_started');assert.deepEqual(calls,[]);
assert.equal((await runStoreCheckout(io,owner,nonce,now)).state,'redirect');assert.deepEqual(calls,['reserve','stripe','attach']);calls=[];
assert.equal((await runStoreCheckout(io,owner,nonce,now)).state,'redirect');assert.deepEqual(calls,['retrieve','attach']);calls=[];
rows=[{...row,created_at:new Date(now-21*3600000).toISOString()}];assert.equal((await runStoreCheckout(io,owner,nonce,now)).state,'review_required');assert.deepEqual(calls,[]);
rows=[{...row,payment_status:'paid',stripe_payment_intent_id:'pi_verified'}];assert.equal((await runStoreCheckout(io,owner,nonce,now)).state,'paid');assert.equal((await runStoreCheckout({...io,hasRefund:async()=>true},owner,nonce,now)).state,'refund_review');assert.deepEqual(calls,[]);
rows=[{...row,amount_total:299,product_id:other,quantity:1}];
assert.equal((await runStoreCheckout({...io,taxProduct:wallpaper},owner,nonce,now)).state,'review_required');assert.deepEqual(calls,[]);
rows=[{...row,amount_total:299,product_id:wallpaper,quantity:1}];
assert.equal((await runStoreCheckout({...io,taxProduct:wallpaper,createSession:async(f)=>{
 assert.equal(f.get('line_items[0][price_data][unit_amount]'),'299'); return waitingForAddress;
}},owner,nonce,now)).state,'redirect');
assert.equal(BUCKETS.podcastVideo,'podcast-video');assert.equal(uploadBucketMode('podcast-video',true),'public');assert.equal(uploadBucketMode('store-digital',false),'private');assert.equal(uploadBucketMode('store-digital',true),null);assert.equal(uploadBucketMode('Avatars',true),null);assert.equal(uploadBucketMode('avatars',false),null);
console.log('Store V2 isolated checkout: disabled/unsupported cart, owner binding, server amount, Stripe metadata, retry reuse, old pending review, verified receipt and refund gates; canonical upload visibility passed.');

const {canReleaseCheckoutKey}=await import('../apps/web/src/pages/store/store.cart-gate.ts');
assert.equal(canReleaseCheckoutKey('not_started',false),true);assert.equal(canReleaseCheckoutKey('not_started',true),false);assert.equal(canReleaseCheckoutKey('paid',true),true);assert.equal(canReleaseCheckoutKey('pending',false),false);
console.log('Previously submitted checkout keys survive service disablement and ambiguous responses.');

// Shared database targeting and non-mutating readiness.
const {serverConnection,paymentConfigured}=await import('../packages/config/src/server-connection.js');
const config={NEXT_PUBLIC_SUPABASE_URL:'https://fixture.supabase.co/',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture_public',SUPABASE_SERVICE_ROLE_KEY:'fixture_service',STRIPE_SECRET_KEY:'sk_live_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture'};
assert.equal(serverConnection(config).url,'https://fixture.supabase.co');
assert.equal(serverConnection(config).pub,'fixture_public');
assert.equal(paymentConfigured(serverConnection(config)),true);
assert.equal(paymentConfigured(serverConnection({...config,STRIPE_WEBHOOK_SECRET:''})),false);
assert.equal(paymentConfigured(serverConnection({...config,STRIPE_SECRET_KEY:'sk_test_fixture'})),false);
assert.equal(serverConnection({...config,SUPABASE_URL:'https://fixture.supabase.co'}).url,'https://fixture.supabase.co');
assert.equal(serverConnection({...config,SUPABASE_URL:'https://another.supabase.co'}).url,'');
assert.equal(serverConnection({...config,SUPABASE_URL:'https://fixture.supabase.co/rest/v1'}).url,'');
assert.equal(serverConnection({...config,SUPABASE_URL:'http://fixture.supabase.co'}).url,'');
assert.equal(serverConnection({}).url,'');
const {default:checkoutHandler}=await import('../api/store/checkout.js');
const fakeResponse=()=>({statusCode:0,body:null,setHeader(){},end(body){this.body=JSON.parse(body);}});
const oldFlag=process.env.RB_STORE_CHECKOUT_V2_ENABLED;
try{
 process.env.RB_STORE_CHECKOUT_V2_ENABLED='false';
 const res=fakeResponse();await checkoutHandler({method:'GET',query:{view:'readiness'}},res);
 assert.equal(res.statusCode,200);assert.deepEqual(res.body,{ok:true,available:false,scope:'configuration_and_database_contract'});
 const live=fakeResponse();await checkoutHandler({method:'GET',query:{}},live);assert.equal(live.body.scope,'api_liveness_only');
}finally{if(oldFlag===undefined)delete process.env.RB_STORE_CHECKOUT_V2_ENABLED;else process.env.RB_STORE_CHECKOUT_V2_ENABLED=oldFlag;}
console.log('SHARED_CONNECTION_PASS: one database target, supported aliases, conflicting origins rejected, webhook requirement, read-only checkout readiness.');

// Readiness advertises the scoped one-copy rule without exposing a draft product ID.
const oldTax=process.env.RB_STORE_WALLPAPER_TAX_ENABLED,oldTaxProduct=process.env.RB_STORE_WALLPAPER_TAX_PRODUCT_ID;
try{
 process.env.RB_STORE_CHECKOUT_V2_ENABLED='false';process.env.RB_STORE_WALLPAPER_TAX_ENABLED='true';process.env.RB_STORE_WALLPAPER_TAX_PRODUCT_ID=wallpaper;
 const res=fakeResponse();await checkoutHandler({method:'GET',query:{view:'readiness'}},res);
 assert.equal(res.statusCode,200);assert.deepEqual(res.body,{ok:true,available:false,scope:'configuration_and_database_contract',cartPolicy:{mode:'single-copy'}});
 assert.ok(!JSON.stringify(res.body).includes(wallpaper));
}finally{
 for(const [name,value] of [['RB_STORE_CHECKOUT_V2_ENABLED',oldFlag],['RB_STORE_WALLPAPER_TAX_ENABLED',oldTax],['RB_STORE_WALLPAPER_TAX_PRODUCT_ID',oldTaxProduct]]){if(value===undefined)delete process.env[name];else process.env[name]=value;}
}
const {assessStoreBag,parseStoreCartPolicy}=await import('../apps/web/src/pages/store/store.checkout-eligibility.ts');
const catalog=[{id:wallpaper,price_cents:299,currency:'usd',is_digital:true,fulfillment_type:'digital'},{id:other,price_cents:299,currency:'usd',is_digital:true,fulfillment_type:'digital'}];
const bag={product_id:wallpaper,quantity:1,price_cents:299,currency:'usd'},policy=parseStoreCartPolicy({cartPolicy:{mode:'single-copy',productId:wallpaper}});
assert.ok(assessStoreBag([bag],catalog,true,policy).eligible);
assert.match(assessStoreBag([{...bag,quantity:2}],catalog,true,policy).reason,/one copy/i);
assert.equal(assessStoreBag([{...bag,quantity:2}],catalog,true,policy).eligible,false);
assert.equal(assessStoreBag([bag,{...bag,product_id:other}],catalog,true,policy).eligible,false);
assert.equal(assessStoreBag([{...bag,product_id:other}],catalog,true,policy).eligible,false);
assert.equal(assessStoreBag([{...bag,quantity:2}],catalog,true,null).eligible,true);
assert.deepEqual(parseStoreCartPolicy({cartPolicy:{mode:'single-copy',productId:'private-invalid'}}),{mode:'single-copy'});
assert.equal(parseStoreCartPolicy(null),null);
console.log('STORE_SINGLE_COPY_POLICY_PASS: disabled readiness redacts draft ID, one-copy and exact public product rules, general digital cart preserved.');
// Exercise the real readiness handler with a strictly intercepted database.
// No production env, credentials, API calls or Stripe operations.
{
 const fixtureEnv={SUPABASE_URL:'https://store-policy.invalid',NEXT_PUBLIC_SUPABASE_URL:'https://store-policy.invalid',VITE_SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'fixture_public',SUPABASE_SERVICE_ROLE_KEY:'fixture_service',STRIPE_SECRET_KEY:'sk_live_fixture',STRIPE_WEBHOOK_SECRET:'whsec_fixture',RB_STORE_CHECKOUT_V2_ENABLED:'true',RB_STORE_WALLPAPER_TAX_ENABLED:'true',RB_STORE_WALLPAPER_TAX_PRODUCT_ID:wallpaper};
 const prior=Object.fromEntries(Object.keys(fixtureEnv).map(k=>[k,process.env[k]])),originalFetch=globalThis.fetch;
 let published=false,fail=false;
 try{
  Object.assign(process.env,fixtureEnv);
  globalThis.fetch=async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input.url??input.href);
   assert.equal(url.origin,'https://store-policy.invalid');
   if(url.pathname.endsWith('/rpc/rb_store_checkout_v2_ready'))return Response.json('owner-bound-digital-v2');
   if(url.pathname.endsWith('/rpc/rb_store_wallpaper_tax_ready'))return Response.json('wallpaper-exclusive-v1');
   assert.equal(url.pathname,'/rest/v1/products');assert.equal(url.searchParams.get('id'),'eq.'+wallpaper);assert.equal(url.searchParams.get('status'),'eq.active');assert.equal(url.searchParams.get('is_public'),'eq.true');
   if(fail)throw Error('unavailable fixture');
   return Response.json(published?[{id:wallpaper}]:[]);
  };
  const check=async()=>{const res=fakeResponse();await checkoutHandler({method:'GET',query:{view:'readiness'}},res);assert.equal(res.statusCode,200);return res.body;};
  const draft=await check();assert.equal(draft.available,false);assert.deepEqual(draft.cartPolicy,{mode:'single-copy'});
  published=true;const active=await check();assert.equal(active.available,true);assert.deepEqual(active.cartPolicy,{mode:'single-copy',productId:wallpaper});
  fail=true;const unavailable=await check();assert.equal(unavailable.available,false);assert.deepEqual(unavailable.cartPolicy,{mode:'single-copy'});
 }finally{
  globalThis.fetch=originalFetch;
  for(const [k,v] of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
 console.log('STORE_SCOPE_READINESS_PASS: only public active exact product ID exposed, draft and failed lookup fail closed');
}
