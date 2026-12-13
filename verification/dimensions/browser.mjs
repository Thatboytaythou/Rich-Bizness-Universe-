// Test a compiled, isolated web build with the actual checkout handler, signed
// fixture events and a fresh local PostgreSQL database. No requests leave the test.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,sep} from 'node:path';
import {fixture,fees,creator,reviewer,support} from './fixture.mjs';

const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
const dist=resolve(process.argv[2]),origin='http://127.0.0.1:4173';
const f=await fixture();
const browser=await chromium.launch({headless:true});
const errors=[],keys=Object.keys(fees);
let reviews=0;
const rules=keys.map(key=>({route_key:'dimension_'+key,entry_cost_cents:fees[key]}));
async function open(uid){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const user={id:uid,aud:'authenticated',role:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
  await ctx.addInitScript(session=>localStorage.setItem('rich-bizness-auth',JSON.stringify(session)),{
    user,access_token:uid,refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer'
  });
  await ctx.routeWebSocket(/.*/,socket=>socket.close());
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin&&url.pathname==='/api/dimensions/checkout'){
      assert.equal(req.headers().authorization,'Bearer '+uid);
      const body=req.postDataJSON();
      if(body.action==='queue')reviews++;
      const {status,...json}=await f.call(uid,body);
      return route.fulfill({status,json});
    }
    if(url.origin===origin&&req.method()==='GET'){
      const path=resolve(dist,'.'+url.pathname);
      if(!path.startsWith(dist+sep))return route.abort();
      try{return await route.fulfill({path});}catch{return route.abort();}
    }
    if(url.origin==='https://checkout.stripe.com')return route.fulfill({contentType:'text/html',body:'Fixture checkout'});
    if(url.origin!=='https://fixture.supabase.co')return route.abort();
    const name=url.pathname.split('/').at(-1);
    let result=[];
    if(name==='user')result=user;
    if(name==='rb_xp_snapshot')result={level:8};
    if(name==='rb_is_admin')result=uid!==creator;
    if(name==='rb_admin_snapshot'){
      const [role]=await f.rows('select * from admin_roles where user_id=$1',[uid]);
      result={role,generated_at:new Date().toISOString(),permissions:{users:role.can_manage_users,money:role.can_manage_money},counts:{},
        reviews:[],reports:[],health:[],jobs:[],requests:[],webhooks:[],flags:[],announcements:[],audits:[],trust:[],analytics:[],roles:[]};
    }
    if(name==='rb_creator_dimension_snapshot'){
      assert.equal(uid,creator);
      result={rules,access:(await Promise.all(keys.map(k=>f.read(k)))).filter(Boolean),profile:{id:uid,is_creator:true}};
    }
    if(name==='rb_creator_request_dimension'){
      assert.equal(uid,creator);
      result={ok:true,access:await f.apply(req.postDataJSON().p_dimension_key)};
    }
    return route.fulfill({json:result,headers:{'access-control-allow-origin':'*'}});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(6500);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.accept());
  return page;
}
try{
  const member=await open(creator),operator=await open(reviewer),limited=await open(support);
  const admin=origin+'/admin.html?lane=dimensions';
  const gate=origin+'/creator-dimensions.html';
  await limited.goto(admin);
  await limited.locator('.admin-operator-primary').waitFor();
  assert.equal(await limited.locator('[data-lane=dimensions]').count(),0);
  assert.equal(reviews,0);
  await member.goto(gate);
  for(const key of keys){
    await member.locator('[data-request='+key+']').tap();
    await member.locator('#space-'+key+'[data-state=pending]').waitFor();
  }
  assert.equal(await member.locator('[data-checkout],[data-enter]').count(),0);
  await operator.goto(admin);
  await operator.locator('[data-dimension-review=approve]').first().waitFor();
  assert.equal(await operator.locator('[data-dimension-review=approve]').count(),4);
  for(let i=0;i<4;i++)await operator.locator('[data-dimension-review=approve]').first().tap();
  await operator.getByText(/No requests awaiting/).waitFor();
  assert(await operator.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  for(const key of keys){
    const path=gate+'?dimension='+key;
    await member.goto(path);
    await member.locator('[data-checkout='+key+']').tap();
    await member.waitForURL('https://checkout.stripe.com/**');
    const s=f.sessions.get(member.url().split('/').at(-1));
    assert.equal(s.amount_total,fees[key]);
    await member.goto(path+'&checkout=return');
    await member.locator('#space-'+key+'[data-state=pending]').waitFor();
    assert.equal(await member.locator('[data-enter='+key+']').count(),0);
    assert(await member.locator('[data-checkout='+key+']').isDisabled());
    const intent='pi_'+s.id.slice(8);
    assert.equal(await f.event('checkout.session.completed',{...s,payment_status:'paid',status:'complete',payment_intent:intent}),200);
    await member.locator('#dimensionRefresh').tap();
    await member.locator('[data-enter='+key+']').tap();
    await member.locator('.workspace-card[data-space='+key+']').first().waitFor();
    assert.equal(await member.locator('.workspace-card').count(),4);
    assert(await member.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await f.event('charge.refunded',{livemode:false,payment_intent:intent});
    await member.locator('#dimensionRefresh').tap();
    await member.locator('#space-'+key+'[data-state=review]').waitFor();
    assert.equal(await member.locator('.workspace-card,[data-checkout='+key+'],[data-enter='+key+'],[data-request='+key+']').count(),0);
    console.log('DIMENSION_MOBILE_PASS',key);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();await f.close();}
