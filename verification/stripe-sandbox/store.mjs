// Manually triggered CI only. Never deploy this sandbox adapter.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {ownerCheckoutKey,stripeStoreFields} from '../../api/store/checkout.js';

const mode=process.env.RB_SANDBOX_ACTION;
const secret=process.env.RB_STRIPE_SANDBOX_KEY??'';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/main'||!['prepare','verify'].includes(mode)||!/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(secret))throw Error('Main sandbox workflow and a Stripe TEST key are required');
const owner='11111111-1111-4111-8111-111111111111',nonce='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',key=ownerCheckoutKey(owner,nonce),amount=1500;
async function api(path,body,idempotency){
 if(!/^\/v1\/(?:checkout\/sessions(?:\/cs_test_[A-Za-z0-9_]+)?|payment_intents\/pi_[A-Za-z0-9_]+|charges\/ch_[A-Za-z0-9_]+|refunds|events(?:\?.*)?)$/.test(path))throw Error('Unexpected sandbox endpoint');
 const res=await fetch('https://api.stripe.com'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+secret,...(body?{'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':idempotency}:{})},body,redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!res.ok)throw Error('Stripe sandbox request failed: HTTP '+res.status);
 return res.json();
}
function assertSession(s){
 assert.equal(s.livemode,false);assert.match(s.id,/^cs_test_[A-Za-z0-9_]+$/);
 assert.equal(s.mode,'payment');assert.equal(s.client_reference_id,owner);assert.equal(s.amount_total,amount);assert.equal(s.currency,'usd');
 assert.equal(s.metadata?.checkout_key,key);assert.equal(s.metadata?.buyer_id,owner);
 assert.match(s.metadata?.rb_sandbox_run??'',/^[0-9a-f-]{36}$/);
}
async function eventFor(type,created,predicate){
 const params=new URLSearchParams({type,limit:'100','created[gte]':String(created)});
 for(let i=0;i<6;i++){
  const page=await api('/v1/events?'+params);
  const found=page.data?.find(e=>e.livemode===false&&e.type===type&&predicate(e.data?.object));
  if(found)return found;
  if(page.has_more)throw Error('Too many events; use dedicated sandbox');
  await new Promise(r=>setTimeout(r,2000));
 }
 throw Error('Expected Stripe sandbox event not observed');
}
if(mode==='prepare'){
 const run=randomUUID(),fields=stripeStoreFields(owner,key,amount);
 fields.set('success_url','https://example.com/?rb-sandbox=complete');
 fields.set('cancel_url','https://example.com/?rb-sandbox=cancelled');
 fields.set('payment_method_types[0]','card');
 fields.set('automatic_tax[enabled]','false');
 fields.set('adaptive_pricing[enabled]','false');
 fields.set('metadata[rb_sandbox_run]',run);
 fields.set('payment_intent_data[metadata][rb_sandbox_run]',run);
 const s=await api('/v1/checkout/sessions',fields,'rb-sandbox-prepare-'+run);
 assertSession(s);assert.equal(s.status,'open');assert.equal(s.payment_status,'unpaid');
 const url=new URL(s.url);assert.equal(url.origin,'https://checkout.stripe.com');assert.ok(!url.username&&!url.password);
 console.log('SANDBOX_CHECKOUT_PREPARED '+s.id);
 console.log('Complete with Stripe test card 4242 4242 4242 4242 only: '+url.href);
 process.exit(0);
}
const sessionId=process.env.RB_SANDBOX_SESSION_ID??'';
assert.match(sessionId,/^cs_test_[A-Za-z0-9_]+$/);
const s=await api('/v1/checkout/sessions/'+sessionId);assertSession(s);assert.equal(s.status,'complete');assert.equal(s.payment_status,'paid');assert.match(s.payment_intent,/^pi_[A-Za-z0-9_]+$/);
const pi=await api('/v1/payment_intents/'+s.payment_intent);
assert.equal(pi.livemode,false);assert.equal(pi.status,'succeeded');assert.equal(pi.amount_received,amount);assert.equal(pi.currency,'usd');assert.equal(pi.metadata?.checkout_key,key);assert.equal(pi.metadata?.buyer_id,owner);assert.equal(pi.metadata?.rb_sandbox_run,s.metadata.rb_sandbox_run);
assert.match(pi.latest_charge,/^ch_[A-Za-z0-9_]+$/);
const paid=await eventFor('checkout.session.completed',s.created,o=>o?.id===s.id&&o.payment_intent===pi.id&&o.payment_status==='paid'&&o.amount_total===amount&&o.currency==='usd'&&o.metadata?.checkout_key===key);
const intent=await eventFor('payment_intent.succeeded',s.created,o=>o?.id===pi.id&&o.status==='succeeded'&&o.amount_received===amount&&o.currency==='usd'&&o.metadata?.checkout_key===key);
let ch=await api('/v1/charges/'+pi.latest_charge);assert.equal(ch.livemode,false);assert.equal(ch.payment_intent,pi.id);assert.equal(ch.amount,amount);assert.equal(ch.currency,'usd');
if(ch.amount_refunded===0){
 const refund=await api('/v1/refunds',new URLSearchParams({payment_intent:pi.id,amount:String(amount)}),'rb-sandbox-refund-'+s.id);
 assert.equal(refund.object,'refund');assert.match(refund.id,/^re_[A-Za-z0-9_]+$/);assert.equal(refund.payment_intent,pi.id);assert.equal(refund.charge,ch.id);assert.equal(refund.currency,'usd');assert.equal(refund.amount,amount);assert.equal(refund.status,'succeeded'); // Refund objects omit livemode; the test key, session, intent, charge and events enforce the mode boundary.
}else assert.equal(ch.amount_refunded,amount,'Unexpected partial refund; review sandbox transaction');
ch=await api('/v1/charges/'+pi.latest_charge);assert.equal(ch.amount_refunded,amount);assert.equal(ch.refunded,true);
const refunded=await eventFor('charge.refunded',s.created,o=>o?.id===ch.id&&o.payment_intent===pi.id&&o.amount===amount&&o.amount_refunded===amount&&o.currency==='usd');
// Do not rewrite a test event as live, or send it to a production endpoint.
const cid=process.env.RB_SANDBOX_CONTAINER??'';
assert.match(cid,/^[a-f0-9]{64}$/);
function runSql(input){
 const result=spawnSync('docker',['exec','-i',cid,'psql','-X','-U','postgres','-d','rb_store_integrated_fixture','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',maxBuffer:8*1024*1024});
 if(result.status!==0)throw Error('Disposable SQL assertion failed: '+String(result.stderr??'').split('\n').filter(l=>l.includes('ERROR:')).map(l=>l.slice(0,160)).join('; '));
}
const source=readFileSync('verification/profile-xp/store-integrated.sql','utf8');
const boundary='CREATE FUNCTION pg_temp.event(';
assert.equal(source.split(boundary).length,2);
const fixture=source.split(boundary)[0];
const setup=fixture.replace('\\ir ../stripe-sandbox/pending-refund.sql','\\i /candidate/verification/stripe-sandbox/pending-refund.sql').replace('\\ir store-production-functions.sql','\\i /candidate/verification/profile-xp/store-production-functions.sql').replace('\\ir ../../supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql','\\i /candidate/supabase/migrations/20261212000858_v1_store_checkout_v2_guard.sql');
runSql('CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;');
runSql(setup);
const production=readFileSync('verification/profile-xp/store-production-functions.sql','utf8');
const marker="p_event->'livemode' is distinct from 'true'::jsonb";
assert.equal(production.split(marker).length,2);
const processor=production.split('\nCREATE OR REPLACE FUNCTION public.rb_reconcile_full_store_refund')[0];
assert.ok(processor.includes(marker));
// Only the networkless fixture accepts test mode. Production code is untouched.
runSql(processor.replace(marker,"p_event->'livemode' is distinct from 'false'::jsonb"));
function eventSql(e){
 const o=e.data.object;const obj=Object.fromEntries(['id','status','payment_status','payment_intent','amount_total','amount_received','amount','amount_refunded','currency','metadata'].filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
 const data={id:e.id,type:e.type,livemode:e.livemode,data:{object:obj}};
 return "convert_from(decode('"+Buffer.from(JSON.stringify(data)).toString('base64')+"','base64'),'UTF8')::jsonb";
}
runSql([
 "SET ROLE service_role; SELECT set_config('request.jwt.claim.role','service_role',false);",
 "DO $verify$ DECLARE result jsonb; BEGIN",
 "result:=public.rb_process_stripe_event("+eventSql(paid)+");",
 "IF result->>'status' IS DISTINCT FROM 'processed' THEN RAISE EXCEPTION 'Real sandbox checkout event failed'; END IF;",
 "IF (SELECT count(*) FROM public.store_orders WHERE payment_status='paid')<>2 OR (SELECT earned_cents FROM public.creator_available_balances)<>1275 OR (SELECT count(*) FROM public.user_product_unlocks)<>1 OR (SELECT count(*) FROM public.avatar_inventory)<>1 THEN RAISE EXCEPTION 'Settlement projection mismatch'; END IF;",
 "result:=public.rb_process_stripe_event("+eventSql(paid)+");",
 "IF result->>'duplicate' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Event replay not rejected'; END IF;",
 "result:=public.rb_process_stripe_event("+eventSql(intent)+");",
 "IF result->>'status' IS DISTINCT FROM 'processed' OR (SELECT earned_cents FROM public.creator_available_balances)<>1275 OR (SELECT count(*) FROM public.rich_notifications)<>4 THEN RAISE EXCEPTION 'Cross-event replay duplicated settlement'; END IF;",
 "result:=public.rb_process_stripe_event("+eventSql(refunded)+");",
 "IF result->>'status' IS DISTINCT FROM 'processed' OR (SELECT count(*) FROM public.store_orders WHERE payment_status='refunded')<>2 OR EXISTS(SELECT 1 FROM public.user_product_unlocks WHERE expires_at IS NULL OR expires_at>now()) OR (SELECT refunded_cents FROM public.rb_stripe_refund_review)<>1500 THEN RAISE EXCEPTION 'Refund projection failed'; END IF;",
 "END $verify$; RESET ROLE;"
].join('\n'));
runSql("SET ROLE service_role; SELECT set_config('request.jwt.claim.role','service_role',false);\n"+
 readFileSync('verification/stripe-sandbox/check-pending-refund.sql','utf8'));
console.log('PENDING_REFUND_REVERSAL_PASS');
console.log('STRIPE_SANDBOX_STORE_SETTLEMENT_PASS: real Checkout events, replay, refund and disposable entitlement reconciliation');
console.log('Scope: Stripe API evidence and isolated SQL; not a production webhook delivery or Live checkout pass.');
