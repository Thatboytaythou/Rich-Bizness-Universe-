import assert from 'node:assert/strict';
const user={id:'11111111-1111-4111-8111-111111111111',role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
const ids=['22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
const products=[{id:ids[0],title:'Fixture jacket',category:'apparel',description:'Private test only',price_cents:4500,currency:'usd',is_featured:true,is_digital:false,inventory_count:5,created_at:'2026-12-30',seller_name:'Fixture seller',likes:4},{id:ids[1],title:'Fixture digital pack',category:'digital',description:'Private test only',price_cents:900,currency:'usd',is_digital:true,inventory_count:8,created_at:'2027-01-01',seller_name:'Fixture seller',likes:9}];
export async function testStoreShowroom(browser,origin,{captureDir}={}){
 for(const width of [320,390,1440]) for(const member of [false,true]){
  const ctx=await browser.newContext({viewport:{width,height:width<=390?844:900},hasTouch:width<=390,isMobile:width<=390,reducedMotion:'reduce'});
  let catalog=[],cart=[],likes=[],calls=[],error=false,posts=0,policy=null;
  try{
   if(member) await ctx.addInitScript(data=>localStorage.setItem('rich-bizness-auth',JSON.stringify(data)),{user,access_token:'local-fixture',refresh_token:'local-fixture',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600});
   await ctx.routeWebSocket(/.*/,ws=>ws.close());
   await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url()),method=route.request().method();
    if(url.origin===origin){
     if(url.pathname==='/api/store/checkout'){if(method==='POST')posts++;return route.fulfill({status:200,json:{available:false,...(policy?{cartPolicy:policy}:{})}});}
     return route.continue();
    }
    if(!/^\/(auth|rest)\/v1\//.test(url.pathname))return route.abort();
    const name=url.pathname.split('/').pop(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(name==='rb_store_catalog'){if(error)return route.fulfill({status:500,headers,json:{message:'fixture error'}});return route.fulfill({headers,json:catalog});}
    if(name==='store_cart_items'&&method==='DELETE'){assert.equal(url.searchParams.get('user_id'),'eq.'+user.id);const id=url.searchParams.get('product_id').slice(3);cart=cart.filter(r=>r.product_id!==id);return route.fulfill({headers,status:204});}
    if(name==='rb_store_cart_set'){const body=route.request().postDataJSON();calls.push(body);cart=cart.filter(r=>r.product_id!==body.p_product_id);const p=catalog.find(p=>p.id===body.p_product_id)??products.find(p=>p.id===body.p_product_id);const row={product_id:p.id,quantity:body.p_quantity,price_cents:p.price_cents,currency:p.currency};if(row.quantity>0)cart.push(row);return route.fulfill({headers,json:row});}
    if(name==='rb_store_toggle_like'){const id=route.request().postDataJSON().p_product_id;likes=likes.includes(id)?likes.filter(x=>x!==id):[...likes,id];return route.fulfill({headers,json:{liked:likes.includes(id),count:likes.length}});}
    const json=({user,profiles:{id:user.id},store_cart_items:cart,product_likes:likes.map(product_id=>({product_id})),store_orders:[],store_seller_profiles:null,creator_available_balances:null})[name]??[];
    return route.fulfill({headers,json});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(9000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   assert.ok((await page.goto(origin+'/store.html')).ok());
   await page.getByText('The next drop starts here').waitFor();
   if(captureDir&&width===390&&!member)await page.screenshot({path:captureDir+'/Store-showroom-mobile.png',fullPage:true});
   error=true;await page.locator('#storeRefresh').click();await page.getByText('Catalog could not load',{exact:true}).waitFor();
   error=false;catalog=products;
   await page.locator('#storeRefresh').click();await page.locator('.store-card').first().waitFor();
   assert.equal(await page.locator('.store-card').count(),2);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.locator('[data-filter=digital]').click();assert.equal(await page.locator('.store-card').count(),1);
   await page.locator('#storeReset').click();
   await page.locator('#storeSort').selectOption('price');assert.match(await page.locator('.store-card h3').first().innerText(),/digital/);
   await page.locator('#searchInput').fill('jacket');assert.equal(await page.locator('.store-card').count(),1);
   await page.locator('[data-open]').click();await page.locator('#detailAdd').waitFor();
   await page.locator('#closeStore').click();assert.equal(await page.locator('#drawer').isVisible(),false);
   if(member){
    await page.locator('[data-like]').click();await page.waitForFunction(()=>document.querySelector('[data-like]')?.getAttribute('aria-pressed')==='true');
    await page.locator('[data-filter=saved]').click();assert.equal(await page.locator('.store-card').count(),1);
    await page.locator('[data-add]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('1'));
    await page.locator('[data-add]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('2'));
    assert.deepEqual(calls.map(c=>c.p_quantity),[1,2]);
    await page.locator('#cartPill').click();await page.locator('[data-minus]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('1'));
    assert.ok(await page.locator('#checkoutBtn').isDisabled(),'physical checkout must be disabled');
    assert.match(await page.locator('.store-checkout-note').innerText(),/USD digital products only/);
    await page.locator('[data-remove]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('0'));await page.locator('#closeStore').click();
    await page.locator('#storeReset').click();
    await page.locator('[data-add="'+ids[1]+'"]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('1'));
    await page.locator('#cartPill').click();await page.locator('#checkoutBtn').click();await page.locator('.store-modal-status').getByText(/temporarily unavailable/).waitFor();
    assert.equal(posts,0,'unavailable checkout must not POST');
    await page.locator('#closeStore').click();
    if(width===390){
     // Existing two-copy bag from before a scoped rollout: verify the actual
     // visible control and recovery, with no nonce or POST ever created.
     await page.locator('[data-add="'+ids[1]+'"]').click();
     await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('2'));
     policy={mode:'single-copy'};
     await page.locator('#cartPill').click();
     await page.getByText(/first digital drop allows one copy/i).waitFor();
     assert.ok(await page.locator('#checkoutBtn').isDisabled());
     assert.ok(await page.locator('[data-plus]').isDisabled());
     assert.equal(posts,0);
     await page.locator('[data-minus]').click();
     await page.waitForFunction(()=>document.querySelector('#checkoutBtn')&&!document.querySelector('#checkoutBtn').disabled);
     assert.match(await page.locator('.store-checkout-note').innerText(),/One copy of the digital drop/);
     await page.locator('#checkoutBtn').click();
     await page.locator('.store-modal-status').getByText(/temporarily unavailable/).waitFor();
     assert.equal(posts,0);
     assert.equal(await page.evaluate(id=>sessionStorage.getItem('rb_store_checkout_v2:'+id),user.id),null);
     if(captureDir)await page.screenshot({path:captureDir+'/Money-Road-single-copy-fixture.png',fullPage:true});
     await page.locator('#closeStore').click();
     policy=null;
     console.log('STORE_SINGLE_COPY_BROWSER_PASS',width,'existing two-copy bag corrected through decrease button; no payment reference or checkout POST');
     catalog=[products[0],{...products[1],price_cents:1200}];
     await page.locator('#storeRefresh').click();await page.getByText('$12.00',{exact:true}).waitFor();
     await page.locator('#cartPill').click();assert.ok(await page.locator('#checkoutBtn').isDisabled());assert.match(await page.locator('.store-checkout-note').innerText(),/Refresh changed product prices/);await page.locator('[data-price-refresh]').click();await page.waitForFunction(()=>document.querySelector('#checkoutBtn')&&!document.querySelector('#checkoutBtn').disabled);assert.match(await page.locator('.store-cart-list').innerText(),/12.00/);await page.locator('#closeStore').click();
     catalog=[products[0]];await page.locator('#storeRefresh').click();await page.waitForFunction(()=>document.querySelectorAll('.store-card').length===1);
     await page.locator('#cartPill').click();assert.match(await page.locator('.store-checkout-note').innerText(),/Remove unavailable products/);await page.locator('[data-remove]').click();await page.waitForFunction(()=>document.querySelector('#cartPill')?.textContent.includes('0'));await page.locator('#closeStore').click();
    }
    await page.locator('#myOrders').click();await page.getByText('No purchases yet.').waitFor();await page.locator('#closeStore').click();
    if(width===390){
     await page.goto(origin+'/store.html?checkout=return');
     await page.getByRole('heading',{name:'Check your purchase'}).waitFor();
     assert.match(await page.locator('.store-return').innerText(),/does not confirm payment/);
     assert.equal(posts,0);
     await page.locator('.store-return').getByRole('link',{name:'My downloads'}).click();
     await page.getByText('No confirmed digital purchases yet.').waitFor();
     assert.equal(posts,0);
     console.log('STORE_PAYMENT_RETURN_PASS: return is never payment proof and links to verified downloads');
    }
   }else{
    await page.locator('[data-add]').click();await page.waitForURL('**/tap-in.html?next=*');assert.equal(calls.length,0);
   }
   assert.deepEqual(errors,[]);
   console.log('STORE_SHOWROOM_PASS',width,member?'member':'guest','catalog, filters, real product drawer, bag and payment safety');
  }finally{await ctx.close();}
 }
}
