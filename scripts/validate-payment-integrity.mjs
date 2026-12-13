import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import {verifyStripeSignature} from '../api/stripe-webhook.js';
const now=1700000000000,ts=String(now/1000),secret='local-unit-test',raw=Buffer.from('{"id":"evt_test"}');
const mac=crypto.createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex');
assert.equal(verifyStripeSignature(raw,'t='+ts+',v1='+mac,secret,now),true);
assert.equal(verifyStripeSignature(Buffer.from('{}'),'t='+ts+',v1='+mac,secret,now),false);
assert.equal(verifyStripeSignature(raw,'t='+ts+',v1='+mac,secret,now+301000),false);
assert.equal(verifyStripeSignature(raw,'t='+ts+',t='+ts+',v1='+mac,secret,now),false);
assert.equal(verifyStripeSignature(raw,['t='+ts+',v1='+mac],secret,now),false);
assert.equal(verifyStripeSignature(raw,'t='+ts+',v1='+mac+'0',secret,now),false);
for(const path of ['api/stripe-webhook.js','supabase/functions/stripe-webhook/index.ts']){const s=readFileSync(path,'utf8');assert.match(s,/rb_process_stripe_event/);assert.doesNotMatch(s,/\.from\(['"]api_webhook_events/);assert.match(s,/livemode\s*!==\s*true/);}
const sql=readFileSync('supabase/migrations/20261127121151_v1_atomic_stripe_and_xp_integrity.sql','utf8');assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/payment_status'='paid'/);assert.match(sql,/creator_balance_currency_mismatch/);assert.match(sql,/grant execute on function public.rb_process_stripe_event\(jsonb\) to service_role/);
const xp=readFileSync('apps/web/src/core/xp/xp-runtime.ts','utf8');assert.match(xp,/return cleanup/);assert.match(xp,/loadRevision/);assert.match(xp,/abortSignal\(signal\)/);
console.log('V1 payment integrity: raw signature, tamper and replay rejection, shared settlement, XP cancellation');

const boundary=readFileSync('supabase/migrations/20261127124051_v1_verified_xp_paid_inventory_and_refund_review.sql','utf8');assert.match(boundary,/verified_activity_required/);assert.match(boundary,/as restrictive for insert/);assert.match(boundary,/refund_reconciliation_required/);assert.match(boundary,/excluded.refunded_cents>public.rb_stripe_refund_review.refunded_cents/);assert.match(boundary,/payment_status='paid'/);const meta=readFileSync('apps/web/src/pages/meta/meta.page.ts','utf8');assert.match(meta,/own!==chatRevision/);assert.match(meta,/own!==worldRevision/);const creator=readFileSync('apps/web/src/pages/creator/creator.page.ts','utf8');assert.ok(creator.indexOf('const cleanup=async')<creator.indexOf('await load();if(!isCurrent())return;'));console.log('V1 verified XP, refund review and stale room lifecycle contracts');

const authority=readFileSync('supabase/migrations/20261128011207_v1_profile_authority_full_store_refund.sql','utf8');assert.match(authority,/Server-managed Rich ID field/);assert.match(authority,/verified_full_refund_required/);assert.match(authority,/payment_status='refunded'/);assert.match(authority,/Verified paid entitlement required/);for(const path of ["apps/web/src/core/section-update/runtime.ts","apps/web/src/pages/creator/creator.page.ts","apps/web/src/features/avatar/avatar.elite.services.ts"])assert.doesNotMatch(readFileSync(path,'utf8'),/\.(?:maybeSingle|single)\(\)\.abortSignal\(/);console.log('V1 profile authority, full Store refund and correct query-cancellation order');

import {checkoutFields,currentRoomPurchase} from '../api/live/checkout.js';
{
 const room={id:'room',status:'live',access_type:'vip',price_cents:500,currency:'usd'};
 const pending={stream_id:room.id,status:'pending',amount_cents:500,currency:'usd',metadata:{access_type:'vip'}};
 assert.equal(currentRoomPurchase(pending,room),true);
 for (const change of [{price_cents:700},{currency:'eur'},{access_type:'paid'},{status:'ended'},{id:'other'}]) {
   assert.equal(currentRoomPurchase(pending,{...room,...change}),false);
 }
 for (const change of [{status:'paid'},{stripe_payment_intent_id:'pi_previous'},{refunded_amount_cents:1},
     {refunded_at:'2026-12-01'},{purchased_at:'2026-12-01'},{metadata:{}},{currency:'eur'}]) {
   assert.equal(currentRoomPurchase({...pending,...change},room),false);
 }
 console.log('LIVE_PRICE_SERVER_PASS: current price, room, currency, tier and unprocessed receipt required');
}
const ref='12345678-1234-1234-1234-123456789012',stream='87654321-4321-4321-4321-210987654321';const fields=checkoutFields('tip',ref,stream,500);assert.equal(fields.get('line_items[0][price_data][unit_amount]'),'500');assert.equal(fields.get('metadata[reference_id]'),ref);assert.equal(fields.get('payment_intent_data[metadata][reference_id]'),ref);assert.equal(fields.get('payment_intent_data[metadata][live_kind]'),'tip');assert.throws(()=>checkoutFields('tip',ref,stream,-1));assert.throws(()=>checkoutFields('unknown',ref,stream,500));const checkout=readFileSync('api/live/checkout.js','utf8');assert.match(checkout,/auth.auth.getUser/);assert.match(checkout,/eq\(owner,u.user.id\)/);assert.match(checkout,/Idempotency-Key/);assert.match(checkout,/stripe_checkout_session_id/);assert.doesNotMatch(checkout,/rb_settle_live_payment/);console.log('Beyond HD live checkout: verified identity, server-owned price, Stripe metadata, idempotency and webhook-only settlement');

import {recentPaidReceipts} from '../apps/web/src/pages/live/live.receipts.ts';
const paid={stream_id:stream,status:'paid',currency:'usd',stripe_payment_intent_id:'pi_test123',paid_at:'2026-11-27T12:00:00Z',amount_cents:500,creator_amount_cents:400};assert.deepEqual(recentPaidReceipts([paid,paid,{...paid,status:'pending',stripe_payment_intent_id:'pi_pending'},{...paid,stripe_payment_intent_id:'pi_missing',paid_at:null},{...paid,stripe_payment_intent_id:'pi_wrong',stream_id:'other'},{...paid,stripe_payment_intent_id:'pi_noShare',creator_amount_cents:null}],'tip',stream),{count:1,gross:500,creator:400});assert.deepEqual(recentPaidReceipts([{...paid,purchased_at:paid.paid_at,refunded_amount_cents:1}],'purchase',stream),{count:0,gross:0,creator:0});console.log('Live creator receipts: paid Stripe references only, pending and refunded access excluded, duplicate protection, no payout claims');

import {receiptState} from '../api/live/checkout.js';
assert.equal(receiptState({status:'pending'},'tip'),'pending');assert.equal(receiptState({status:'paid',stripe_payment_intent_id:'pi_verified',paid_at:'2026-11-27T12:00:00Z'},'tip'),'paid');assert.equal(receiptState({status:'paid',paid_at:'2026-11-27T12:00:00Z'},'tip'),'unconfirmed');assert.equal(receiptState({status:'paid',refunded_amount_cents:1},'purchase'),'refund_review');assert.match(fields.get('success_url'),/reference_id=/);assert.match(checkout,/statusRequest/);console.log('Live payment return: owner-scoped receipt status, no client confirmation from return URL alone');

assert.match(checkout,/from\('rb_stripe_refund_review'\)\.select\('refunded_cents'\)\.eq\('payment_intent_id',receipt.stripe_payment_intent_id\)/);assert.match(checkout,/receipt_reconciliation_unavailable/);console.log('Live receipt confirmation checks refund review before reporting paid');

assert.match(creator,/Alert members are free notification followers, not paid subscriptions/);assert.match(creator,/Recorded ledger amounts/);assert.match(creator,/if\(v==null\|\|!Number.isSafeInteger/);console.log('Creator wallet: unknown values remain unknown; alerts distinct from paid subscriptions');

import {creatorReceipts} from '../api/live/checkout.js';
const calls=[];const fakeRows={live_streams:[{id:stream}],live_tips:[{...paid,id:ref,created_at:paid.paid_at}],live_stream_purchases:[],rb_stripe_refund_review:[{payment_intent_id:'pi_test123',refunded_cents:100}]};const fakeAdmin={from(table){const q={select(){return q},eq(k,v){calls.push([table,k,v]);return q},in(k,v){calls.push([table,k,v]);return q},order(){return q},limit(){return q},then(resolve){resolve({data:fakeRows[table],error:null});}};return q;}};const history=await creatorReceipts(fakeAdmin,'creator-owner');assert.deepEqual(calls[0],['live_streams','creator_id','creator-owner']);assert.ok(calls.some(c=>c[0]==='live_tips'&&c[1]==='to_user_id'&&c[2]==='creator-owner'));assert.equal(history.receipts[0].state,'refund_review');assert.equal(history.receipts[0].creator_amount_cents,null);assert.ok(!('stripe_payment_intent_id' in history.receipts[0]));console.log('Creator receipts: owner-only, bounded, refund-aware and processor identifiers omitted');

import {createCartGate} from '../apps/web/src/pages/store/store.cart-gate.ts';
{const gate=createCartGate();assert.equal(gate.beginCart(),true);assert.equal(gate.beginCart(),false);assert.equal(gate.beginCheckout(()=> 'first'),null);gate.finishCart();assert.equal(gate.beginCheckout(()=> 'first'),'first');assert.equal(gate.beginCart(),false);gate.finishCheckout(false);assert.equal(gate.uncertain,true);assert.equal(gate.beginCart(),false);assert.equal(gate.beginCheckout(()=> 'second'),'first');gate.finishCheckout(true);assert.equal(gate.uncertain,false);assert.equal(gate.beginCart(),true);gate.finishCart();console.log('Store operation gate: serialized cart/checkout, stable retry key, uncertain-outcome cart freeze.');}

await import('./test-store-checkout-v2.mjs');
{const resumed=createCartGate('existing-nonce');assert.equal(resumed.uncertain,true);assert.equal(resumed.beginCart(),false);assert.equal(resumed.beginCheckout(()=> 'new-nonce'),'existing-nonce');resumed.finishCheckout(true);assert.equal(resumed.uncertain,false);console.log('Store cart restoration preserves a pending checkout across a page reload.');}

const canonicalXp=readFileSync('supabase/migrations/20261129125800_v1_canonical_xp_projection_fix.sql','utf8');
assert.equal((canonicalXp.match(/CREATE OR REPLACE FUNCTION public\./g)??[]).length,7,'V1 XP projection, rule conditions and Live privacy reuse seven functions');
assert.match(canonicalXp,/if tg_op='UPDATE' and new\.display_name is not distinct from old\.display_name/);
assert.doesNotMatch(canonicalXp,/rich_points = coalesce\(new\.xp/,'Avatar XP must not override Rich Points');
assert.doesNotMatch(canonicalXp,/xp\s*=\s*coalesce\(xp,0\)\s*\+\s*vx/,'XP cannot be incremented twice');
assert.match(canonicalXp,/user_levels trigger projects reconciled values/);
assert.match(canonicalXp,/coalesce\(new\.metadata,'\{\}'::jsonb\) - array\['xp_total','xp_current','xp_next','coins','xp_synced_at'\]/,'Internal XP metadata must not award profile-edit XP');
assert.match(canonicalXp,/set online_status='online',last_seen_at=now\(\)/,'Presence must remain functional');
assert.match(canonicalXp,/else to_jsonb\(s\) - array\['total_revenue_cents','platform_fee_cents','creator_amount_cents','moderation_config','metadata'\]/,'Anonymous Live responses cannot expose creator financial fields');
assert.match(canonicalXp,/jsonb_build_object\('id',p\.id,'stream_id',p\.stream_id,'status',p\.status,'purchased_at',p\.purchased_at\)/,'Viewer Live receipts must expose only safe fields');
assert.doesNotMatch(canonicalXp,/select \* from public\.live_stream_purchases where stream_id=p_stream_id and user_id=v_user/,'Live viewer receipts must not expose Stripe secrets');
assert.match(canonicalXp,/preferred\.metadata->>'owner'='front-half'/,'Duplicate bindings must prefer canonical XP rules');
assert.match(canonicalXp,/jsonb_object_keys\(coalesce\(binding_record\.conditions/,'XP bindings must enforce supported conditions');
assert.match(canonicalXp,/begin;[\s\S]*commit;/,'Existing-function changes must be transactional');
console.log('V1 canonical XP projection: Profile/Avatar sync, award, queue and reconciliation use single authority');

import {authorizeStoreDownload,PRIVATE_BUCKET,LINK_SECONDS} from '../api/store/download.js';
{
 const owner='11111111-1111-4111-8111-111111111111',order='22222222-2222-4222-8222-222222222222',product='33333333-3333-4333-8333-333333333333';
 const origin='https://store-download-fixture.invalid',filename='Money-Road-Wallpaper-Pack.zip',object_name=product+'/'+filename;
 const calls=[];let paid=true,otherOrigin=false,mapped={filename,object_name};
 const io={
  async verify(token){calls.push('verify');return token==='valid'?owner:null;},
  async resolve(buyer,id){calls.push('resolve');assert.equal(buyer,owner);assert.equal(id,order);return paid?mapped:null;},
  async sign(object,file){calls.push('sign');assert.equal(object,object_name);assert.equal(file,filename);return (otherOrigin?'https://invalid.example':origin)+'/storage/v1/object/sign/'+PRIVATE_BUCKET+'/'+object+'?token=isolated&download='+file;}
 };
 assert.equal((await authorizeStoreDownload(io,'',order,origin)).status,401);
 assert.equal((await authorizeStoreDownload(io,'valid','wrong',origin)).status,400);
 assert.deepEqual(calls,[]);
 assert.equal((await authorizeStoreDownload(io,'invalid',order,origin)).status,401);
 assert.deepEqual(calls.splice(0),['verify']);
 paid=false;assert.equal((await authorizeStoreDownload(io,'valid',order,origin)).status,404);
 assert.deepEqual(calls.splice(0),['verify','resolve']);
 paid=true;const accepted=await authorizeStoreDownload(io,'valid',order,origin);
 assert.equal(accepted.status,200);assert.equal(accepted.expiresIn,LINK_SECONDS);assert.equal(accepted.filename,filename);
 assert.deepEqual(calls.splice(0),['verify','resolve','sign']);
 otherOrigin=true;
 await assert.rejects(authorizeStoreDownload(io,'valid',order,origin),/invalid_download_destination/);
 calls.splice(0);mapped={filename,object_name:product+'/../'+filename};
 await assert.rejects(authorizeStoreDownload(io,'valid',order,origin),/invalid_download_mapping/);
 assert.deepEqual(calls,['verify','resolve']);
 console.log('Store private downloads: verified session and paid-order mapping before a short-lived private link.');
}

import {createPrivatePreviewHandler} from '../api/store/private-preview.js';
{
 const owner='11111111-1111-4111-8111-111111111111', other='22222222-2222-4222-8222-222222222222';
 const digest=crypto.createHash('sha256').update(owner).digest('hex');
 const draft={name:'Private fixture',priceCents:299,currency:'USD',cover:'data:image/webp;base64,AA==',coverAlt:'Fixture',description:'Example preview',files:['Fixture PNG'],privateNotes:'never serialized'};
 const env={RB_STORE_PREVIEW_OWNER_DIGEST:digest,RB_STORE_PREVIEW_DRAFT_JSON:JSON.stringify(draft)};
 let origin='https://xfsrqomsiulswbalgknx.supabase.co',activeCalls=0;
 const handler=createPrivatePreviewHandler({env,connect:()=>({url:origin,pub:'fixture'}),verify:async(_url,_key,t)=>{activeCalls++;return t==='owner'?owner:t==='other'?other:null;}});
 const call=async(token,method='GET')=>{
  const headers={};let payload;
  const res={statusCode:0,setHeader(k,v){headers[k]=v;},end(data){payload=JSON.parse(data);}};
  await handler({method,headers:token?{authorization:'Bearer '+token}:{}},res);
  return {status:res.statusCode,headers,payload};
 };
 assert.equal((await call()).status,401);
 assert.equal((await call('owner','POST')).status,405);
 assert.equal(activeCalls,0);
 assert.equal((await call('invalid')).status,401);
 const denied=await call('other');assert.equal(denied.status,404);assert.equal(denied.payload.cover,undefined);
 const approved=await call('owner');assert.equal(approved.status,200);assert.equal(approved.payload.priceCents,299);
 assert.equal(approved.payload.privateNotes,undefined);assert.match(approved.headers['Cache-Control'],/no-store/);assert.equal(approved.headers.Vary,'Authorization');
 env.RB_STORE_PREVIEW_OWNER_DIGEST='';assert.equal((await call('owner')).status,404);
 env.RB_STORE_PREVIEW_OWNER_DIGEST=digest;env.RB_STORE_PREVIEW_DRAFT_JSON='{';assert.equal((await call('owner')).status,503);
 origin='https://wrong-project.invalid';const before=activeCalls;assert.equal((await call('owner')).status,503);assert.equal(activeCalls,before);
 console.log('Store private preview: exact verified owner only, no public payload, no mutation or cache.');
}

import {inspectStoreStripe,classifyStoreStripeCredential} from '../api/store/private-preview.js';
{
 const acct='acct_fixture',expected=crypto.createHash('sha256').update(acct).digest('hex');
 const never=async()=>{assert.fail('No request may run for test or missing keys');};
 assert.deepEqual(await inspectStoreStripe('sk_test_fixture',{fetcher:never,expected}),{state:'test_key'});
 for(const [value,code] of [[null,'missing'],['   ','missing'],['whsec_fixture','webhook_secret'],['pk_live_fixture','publishable'],['sk_live_abc…','incomplete'],['acct_fixture','unrecognized'],['sk_live_short','malformed_live_key']])assert.deepEqual(await inspectStoreStripe(value,{fetcher:never,expected}),{state:code});
 assert.equal(classifyStoreStripeCredential('rk_live_fixture_fixture1'), 'live_server_key');
 const fetcher=async(url,init)=>{
  assert.equal(url,'https://api.stripe.com/v1/account');assert.equal(init.method,'GET');
  assert.equal(init.headers.Authorization,'Bearer rk_live_fixture_fixture1');assert.equal(init.redirect,'error');
  return Response.json({object:'account',id:acct,charges_enabled:true,payouts_enabled:false,privacy:'not serialized'});
 };
 const ok=await inspectStoreStripe('rk_live_fixture_fixture1',{fetcher,expected});
 assert.deepEqual(ok,{state:'matched',chargesEnabled:true,payoutsEnabled:false});
 assert.deepEqual(await inspectStoreStripe('rk_live_fixture_fixture1',{fetcher,expected:'other'}),{state:'different_account'});
 assert.deepEqual(await inspectStoreStripe('rk_live_fixture_fixture1',{fetcher:async()=>new Response('',{status:403}),expected}),{state:'stripe_permission_denied'});
 const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
 let inspections=0;
 const env={RB_STORE_PREVIEW_OWNER_DIGEST:crypto.createHash('sha256').update(owner).digest('hex')};
 const handler=createPrivatePreviewHandler({env,connect:()=>({url:'https://xfsrqomsiulswbalgknx.supabase.co',pub:'fixture',stripe:'rk_live_fixture_fixture1'}),verify:async(_url,_key,t)=>t==='owner'?owner:other,
 inspect:async key=>{inspections++;assert.equal(key,'rk_live_fixture_fixture1');return ok;}});
 async function read(token,method='GET'){
  const res={statusCode:0,setHeader(){},end(data){this.payload=JSON.parse(data);}};
  await handler({method,headers:token?{authorization:'Bearer '+token}:{},query:{view:'payment-routing'}},res);
  return res;
 }
 assert.equal((await read(null)).statusCode,401);assert.equal((await read('other')).statusCode,404);assert.equal((await read('owner','POST')).statusCode,405);assert.equal(inspections,0);
 const result=await read('owner');assert.equal(result.statusCode,200);assert.deepEqual(result.payload,ok);assert.equal(inspections,1);
 console.log('Store account identity: owner-only Stripe account GET, wrong account distinguished, no charge or payout action.');
}
