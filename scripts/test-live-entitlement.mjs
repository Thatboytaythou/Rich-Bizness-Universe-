import assert from 'node:assert/strict';
import {viewerAllowed} from '../api/live/token.js';
const stream={id:'stream',creator_id:'owner',access_type:'paid'},receipt={id:'purchase-fixture',status:'paid',stripe_payment_intent_id:'pi_fixture123',purchased_at:'2026-01-01T00:00:00Z',refunded_amount_cents:0};
const db=(rows={},errors=[])=>({from(table){assert.notEqual(table,'live_stream_members','Attendance must not authorize paid access');const q={select(){return q;},eq(){return q;},in(){return q;},limit(){return q;},then(resolve){resolve({data:rows[table]??[],error:errors.includes(table)?{message:'fixture'}:null});}};return q;}});
assert.equal(await viewerAllowed(db(),stream,'owner'),true);
assert.equal(await viewerAllowed(db(),{...stream,access_type:'public'},'visitor'),true);
assert.equal(await viewerAllowed(db({live_stream_members:[{status:'active'}]}),stream,'visitor'),false);
assert.equal(await viewerAllowed(db({live_stream_purchases:[receipt]}),stream,'visitor'),true);
assert.equal(await viewerAllowed(db({live_stream_purchases:[{...receipt,refunded_amount_cents:1}]}),stream,'visitor'),false);
assert.equal(await viewerAllowed(db({live_stream_purchases:[receipt],rb_stripe_refund_review:[{payment_intent_id:'pi_fixture123',refunded_cents:1}]}),stream,'visitor'),false);
assert.equal(await viewerAllowed(db({live_stream_purchases:[{...receipt,stripe_payment_intent_id:null}]}),stream,'visitor'),false);
for(const bad of [{stripe_payment_intent_id:''},{stripe_payment_intent_id:'pi_bad_fixture'},{purchased_at:null},{purchased_at:'not-a-date'}]){
  assert.equal(await viewerAllowed(db({live_stream_purchases:[{...receipt,...bad}]}),stream,'visitor'),false);
}
console.log('LIVE_PAID_RECEIPT_PARITY_PASS: empty/malformed intent and missing/invalid settlement timestamp denied');
await assert.rejects(()=>viewerAllowed(db({live_stream_purchases:[receipt]},['rb_stripe_refund_review']),stream,'visitor'));
assert.equal(await viewerAllowed(db({vip_live_access:[{access_status:'active',access_source:'creator',expires_at:'2025-01-01'}]}),{...stream,access_type:'vip'},'visitor',Date.parse('2026-01-01')),false);
assert.equal(await viewerAllowed(db({vip_live_access:[{access_status:'active',access_source:'creator',expires_at:null}]}),{...stream,access_type:'private'},'visitor'),true);
assert.equal(await viewerAllowed(db(),{...stream,access_type:'unknown'},'visitor'),false);
const vip={...stream,access_type:'vip'},purchasedGrant={access_status:'active',access_source:'purchase',expires_at:null,metadata:{purchase_id:receipt.id}};
assert.equal(await viewerAllowed(db({vip_live_access:[purchasedGrant],live_stream_purchases:[receipt]}),vip,'visitor'),true);
assert.equal(await viewerAllowed(db({vip_live_access:[purchasedGrant],live_stream_purchases:[receipt],rb_stripe_refund_review:[{payment_intent_id:receipt.stripe_payment_intent_id,refunded_cents:1}]}),vip,'visitor'),false);
assert.equal(await viewerAllowed(db({vip_live_access:[purchasedGrant],live_stream_purchases:[{...receipt,refunded_amount_cents:1}]}),vip,'visitor'),false);
assert.equal(await viewerAllowed(db({vip_live_access:[purchasedGrant],live_stream_purchases:[{...receipt,id:'other-purchase'}]}),vip,'visitor'),false);
assert.equal(await viewerAllowed(db({vip_live_access:[{...purchasedGrant,metadata:{}}],live_stream_purchases:[receipt]}),vip,'visitor'),false);
assert.equal(await viewerAllowed(db({vip_live_access:[{access_status:'active',expires_at:null}]}),vip,'visitor'),false);
await assert.rejects(()=>viewerAllowed(db({vip_live_access:[purchasedGrant],live_stream_purchases:[receipt]},['rb_stripe_refund_review']),vip,'visitor'));
console.log('LIVE_VIP_REFUND_ACCESS_PASS: linked paid receipt required, refunds denied and independent grants preserved');
console.log('Live entitlement gate: owner/public, verified payments, refund reconciliation, VIP expiry, forged attendance and unknown access tested.');
