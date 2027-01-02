import assert from 'node:assert/strict';
const user={id:'11111111-1111-4111-8111-111111111111',role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
const legacy={id:'22222222-2222-4222-8222-222222222222',title:'Existing protected draft (fixture)',description:'Owner only',category:'Digital',product_type:'digital',price_cents:299,currency:'usd',inventory_count:1,status:'draft',is_public:false,updated_at:'2027-01-01T00:00:00Z',editable:false};
export async function testStoreSeller(browser,origin,{captureDir}={}){
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width<=390?844:900},hasTouch:width<=390,isMobile:width<=390,reducedMotion:'reduce'});
  const rows=[legacy],calls=[];let rejectFirst=true;
  try{
   await ctx.addInitScript(data=>localStorage.setItem('rich-bizness-auth',JSON.stringify(data)),{user,access_token:'local-fixture',refresh_token:'local-fixture',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600});
   await ctx.routeWebSocket(/.*/,ws=>ws.close());
   await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url()),method=route.request().method();
    if(url.origin===origin)return route.continue();
    if(!/^\/(auth|rest)\/v1\//.test(url.pathname))return route.abort();
    const name=url.pathname.split('/').pop(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(name==='rb_store_seller_workspace')return route.fulfill({headers,json:rows});
    if(name==='rb_store_save_private_draft'){
     const payload=route.request().postDataJSON();calls.push(payload);
     assert.equal(payload.p_price_cents,2500);assert.equal(payload.p_quantity,5);
     assert.ok(!('is_public' in payload)&&!('seller_id' in payload));
     if(rejectFirst){rejectFirst=false;return route.fulfill({headers,status:503,json:{message:'Fixture response lost'}});}
     const row={id:payload.p_id,title:payload.p_title,description:payload.p_description,category:payload.p_category,product_type:payload.p_product_type,price_cents:2500,currency:'usd',inventory_count:5,status:'draft',is_public:false,updated_at:'2027-01-01T00:05:00Z',editable:true};
     const index=rows.findIndex(r=>r.id===row.id);if(index<0)rows.push(row);else rows[index]=row;return route.fulfill({headers,json:{id:row.id,status:'draft',is_public:false,updated_at:row.updated_at}});
    }
    return route.fulfill({headers,json:({user,profiles:{id:user.id}})[name]??[]});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   assert.ok((await page.goto(origin+'/store.html?view=seller')).ok());
   await page.getByText(legacy.title).waitFor();assert.equal(await page.locator('[data-edit-draft]').count(),0);
   await page.locator('#sellerNew').click();await page.locator('#draftTitle').fill('Fixture Rich Tee');await page.locator('#draftCategory').fill('Apparel');await page.locator('#draftPrice').fill('25');await page.locator('#draftQuantity').fill('5');await page.locator('#draftDescription').fill('Private test only.');
   assert.match(await page.locator('#draftPreviewName').innerText(),/Fixture Rich Tee/);
   assert.match(await page.locator('#draftPreviewPrice').innerText(),/25.00/);
   if(captureDir&&width===390)await page.screenshot({path:captureDir+'/Store-seller-studio-fixture.png',fullPage:true});
   await page.locator('#draftSave').click();await page.getByText(/Draft save not confirmed/).waitFor();
   await page.locator('#draftSave').click();await page.getByText('Private draft saved. Nothing was published.').waitFor();
   assert.equal(calls.length,2);assert.equal(calls[0].p_id,calls[1].p_id);assert.equal(calls[1].p_expected_updated_at,null);
   await page.locator('[data-edit-draft]').click();await page.locator('#draftTitle').fill('Fixture Rich Tee V2');await page.locator('#draftSave').click();await page.locator('#sellerList').getByText('Fixture Rich Tee V2',{exact:true}).waitFor();assert.equal(await page.locator('#sellerEditor').isVisible(),false);assert.equal(calls[2].p_expected_updated_at,'2027-01-01T00:05:00Z');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
   console.log('STORE_SELLER_WORKSPACE_BROWSER_PASS',width,'owner workspace, protected listing, preview, retry reuse, draft save, revisioned edit and no publish');
  }finally{await ctx.close();}
 }
 const guest=await browser.newContext();
 try{await guest.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const page=await guest.newPage();await page.goto(origin+'/store.html?view=seller');await page.waitForURL('**/tap-in.html?next=*');assert.equal(new URL(page.url()).searchParams.get('next'),'/store.html?view=seller');console.log('STORE_SELLER_GUEST_RETURN_PASS');}finally{await guest.close()}
}
