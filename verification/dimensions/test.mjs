import assert from 'node:assert/strict';
import {fixture,fees,creator,reviewer,support,stranger} from './fixture.mjs';
import {sandbox} from '../../apps/api/_shared/dimension-sandbox.js';

const base={RB_DIMENSION_SANDBOX:'1',NEXT_PUBLIC_SUPABASE_URL:'https://fixture.supabase.co',
  RB_DIMENSION_TEST_DATABASE_ORIGIN:'https://fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture',
  NEXT_PUBLIC_SUPABASE_ANON_KEY:'fixture',RB_DIMENSION_TEST_ORIGIN:'https://isolated.invalid',
  RB_DIMENSION_STRIPE_TEST_KEY:['rk','test','fixture'].join('_'),RB_DIMENSION_TEST_SIGNING_SECRET:'whsec_fixture'};
assert(sandbox(base));
for(const override of [{VERCEL_ENV:'production'},{VERCEL_TARGET_ENV:'production'},{RB_DIMENSION_SANDBOX:'0'},
  {RB_DIMENSION_STRIPE_TEST_KEY:['rk','live','fixture'].join('_')},{RB_DIMENSION_TEST_ORIGIN:'https://rich-bizness.com'},
  {RB_DIMENSION_TEST_DATABASE_ORIGIN:'https://different.supabase.co'}])assert.equal(sandbox({...base,...override}),null);

const f=await fixture();
const {read,apply,call,query,event,sessions,rows}=f;
const approve=(a,uid=reviewer,action='approve')=>call(uid,{action,id:a.id,version:a.updated_at});
const pay=(a,uid=creator)=>call(uid,{action:'checkout',id:a.id,price:1,user_id:creator,action_override:'activate'});
const completed='checkout.session.completed';
const sessionFor=res=>sessions.get(res.url.split('/').at(-1));
try{
  for(const role of ['anon','authenticated']){
    const [priv]=await rows("select has_function_privilege($1,'rb_dimension_test_action(uuid,text,jsonb)','execute') a,has_function_privilege($1,'rb_dimension_test_receipt(jsonb)','execute') r",[role]);
    assert.deepEqual(priv,{a:false,r:false});
  }
  assert.equal((await call(creator,{action:'activate'})).status,400);
  assert.equal((await call(reviewer,{action:'queue'},{origin:'https://other.invalid'})).status,403);
  await assert.rejects(call(support,{action:'queue'}),/Reviewer/);
  for(const key of Object.keys(fees))await apply(key);
  assert.equal((await call(creator,{action:'queue'})).items.length,0);
  assert.equal((await call(reviewer,{action:'queue'})).items.length,4);
  for(const [key,amount] of Object.entries(fees)){
    let a=await read(key);
    await assert.rejects(pay(a));await assert.rejects(approve(a,support));await assert.rejects(approve(a,creator));
    if(key==='dash_businesses'){
      await approve(a,reviewer,'deny');assert.equal((await read(key)).status,'denied');
      await apply(key);await assert.rejects(approve(a),/Stale/);
      a=await read(key);
    }
    const reviews=await Promise.allSettled([approve(a),approve(a)]);
    assert.equal(reviews.filter(r=>r.status==='fulfilled').length,1);
    assert.equal((await apply(key)).status,'pending');
    assert.equal((await read(key)).approved_by,reviewer);
    await assert.rejects(pay(a,stranger));
    const [left,right]=await Promise.all([pay(a),pay(a)]);
    assert.equal(left.url,right.url);
    const s=sessionFor(left);
    assert.equal(s.amount_total,amount);assert.equal(s.metadata.rb_dimension_key,key);
    assert.equal((await read(key)).status,'pending');
    const paid={...s,status:'complete',payment_status:'paid',payment_intent:'pi_'+s.id.slice(8)};
    assert.equal(await event(completed,paid,{tamper:true}),400);
    assert.equal(await event(completed,paid,{live:true}),400);
    await assert.rejects(event(completed,{...paid,amount_total:1}));
    await assert.rejects(event(completed,{...paid,id:'cs_test_wrong'}));
    assert.equal((await read(key)).status,'pending');
    if(key==='movies'){
      assert.equal(await event(completed,{...paid,payment_status:'unpaid'}),200);
      assert.equal((await read(key)).status,'pending');
      await assert.rejects(pay(a));
    }
    const type=key==='movies'?'checkout.session.async_payment_succeeded':completed;
    const replay={id:'evt_paid'+s.id.slice(8)};
    assert.deepEqual(await Promise.all([event(type,paid,replay),event(type,paid,replay)]),[200,200]);
    const after=await read(key);
    assert.equal(after.status,'active');assert.equal(after.payment_reference,paid.payment_intent);
    if(key!=='on_the_go')assert.equal(after.metadata.request_history.length,1);
    assert.equal((await apply(key)).payment_reference,paid.payment_intent);
    assert.equal((await read(key)).updated_at,after.updated_at);
    await assert.rejects(pay(a));
    if(key==='private_world'||key==='movies'){
      await event(key==='movies'?'charge.dispute.created':'charge.refunded',{livemode:false,payment_intent:paid.payment_intent});
      await event(completed,paid);
      assert.equal((await read(key)).status,'revoked');
      assert.equal((await read(key)).payment_reference,paid.payment_intent);
      await assert.rejects(apply(key));
    }
  }
  assert.equal(sessions.size,4);
  assert.equal((await rows('select * from admin_audit_logs')).length,5);
  console.log('DIMENSION_RECEIPTS_PASS 4 prices, reviewer isolation, concurrent approval, checkout reuse, signed receipts, delayed payments, refund and dispute, preserved history');
  // A fresh synthetic applicant exercises negative and out-of-order workflows.
  await query("insert into profiles values ('99999999-9999-4999-8999-999999999999','Other',true)");
  await query("insert into creator_dimension_access(user_id,dimension_key,fee_cents) values ('99999999-9999-4999-8999-999999999999','movies',12500)");
  const again=async()=>(await rows("select to_jsonb(d) a from creator_dimension_access d where user_id='99999999-9999-4999-8999-999999999999'"))[0].a;
  const applicant=(await again()).user_id;
  for(const kind of ['expired','async_payment_failed','hold']){
    const a=await again();await approve(a);
    await query("update route_access_rules set entry_cost_cents=11000 where route_key='dimension_movies'");
    await assert.rejects(pay(a,applicant));
    await query("update route_access_rules set entry_cost_cents=12500 where route_key='dimension_movies'");
    const session=sessionFor(await pay(a,applicant));
    if(kind==='hold'){
      await event('charge.refunded',{livemode:false,payment_intent:'pi_early'});
      await event(completed,{...session,status:'complete',payment_status:'paid',payment_intent:'pi_early'});
      assert.equal((await again()).metadata.dimension_test,'review');
    }else{
      await event('checkout.session.'+kind,{...session,status:kind==='expired'?'expired':'complete'});
      assert.equal((await again()).approved_at,null);
    }
    assert.equal((await again()).status,'pending');await assert.rejects(pay(a,applicant));
  }
  console.log('DIMENSION_RECOVERY_PASS stale price, expiration, failed payment, refund before receipt');
}finally{await f.close();}
