import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {authorizeStoreDownload,PRIVATE_BUCKET} from '../api/store/download.js';
const buyer='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333',product='44444444-4444-4444-8444-444444444444';
const filename='Money-Road-Wallpaper-Pack.zip';
// Empty valid ZIP for CI; privately supply the original pack bytes to the same test.
const emptyZip=Buffer.from('504b0506000000000000000000000000000000000000','hex');
export async function testStoreDownloads(browser,origin,{zip=emptyZip,captureDir}={}){
 let payment='pending',signed=0,downloads=0;
 for(const uid of [buyer,other]){
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,acceptDownloads:true,reducedMotion:'reduce'});
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{}};
  let dbOrigin='';
  try{
   await ctx.addInitScript(data=>localStorage.setItem('rich-bizness-auth',JSON.stringify(data)),{user,access_token:'fixture-'+uid,refresh_token:'fixture-'+uid,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600});
   await ctx.routeWebSocket(/.*/,ws=>ws.close());
   await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS'};
    if(url.origin===origin){
     if(url.pathname==='/api/store/download'){
      const result=await authorizeStoreDownload({
       verify:async token=>token===('fixture-'+uid)?uid:null,
       resolve:async(owner,id)=>payment==='paid'&&owner===buyer&&id===order?{filename,object_name:product+'/'+filename}:null,
       sign:async(name,file)=>{signed++;return dbOrigin+'/storage/v1/object/sign/'+PRIVATE_BUCKET+'/'+name+'?token=fixture-only&download='+file;}
      },(route.request().headers().authorization??'').replace(/^Bearer /,''),url.searchParams.get('order'),dbOrigin);
      const {status,...json}=result;return route.fulfill({status,json});
     }
     if(url.pathname==='/api/store/checkout')throw Error('Download flow must never initiate payment');
     return route.continue();
    }
    if(url.pathname.startsWith('/storage/v1/object/sign/')){
     assert.equal(uid,buyer);assert.equal(payment,'paid');assert.equal(url.pathname,'/storage/v1/object/sign/'+PRIVATE_BUCKET+'/'+product+'/'+filename);assert.equal(url.searchParams.get('token'),'fixture-only');
     downloads++;return route.fulfill({status:200,headers:{...headers,'content-type':'application/zip','content-disposition':'attachment; filename="'+filename+'"'},body:zip});
    }
    if(!/^\/(auth|rest)\/v1\//.test(url.pathname))return route.abort();
    dbOrigin=url.origin;
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    const name=url.pathname.split('/').pop();
    if(name==='store_orders'){
     assert.equal(url.searchParams.get('buyer_id'),'eq.'+uid);assert.equal(url.searchParams.get('payment_status'),'eq.paid');
     const rows=uid===buyer&&payment==='paid'?[{id:order,buyer_id:buyer,product_name:'Money Road Wallpaper Pack',created_at:'2027-01-01'}]:[];
     return route.fulfill({headers,json:rows});
    }
    return route.fulfill({headers,json:({user,profiles:{id:uid}})[name]??[]});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(9000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   // Fresh page, not a mocked checkout return. Only the settled order query decides access.
   assert.ok((await page.goto(origin+'/store.html?view=downloads')).ok());
   await page.getByText('No confirmed digital purchases yet.').waitFor();
   assert.equal(await page.getByRole('button',{name:'Download',exact:true}).count(),0);
   if(uid===buyer){
    payment='paid';
    await page.getByRole('button',{name:'Refresh purchases'}).click();
    await page.getByText('Money Road Wallpaper Pack',{exact:true}).waitFor();
    if(captureDir)await page.screenshot({path:captureDir+'/Money-Road-confirmed-download-fixture.png',fullPage:true});
    const result=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const downloaded=await result;assert.equal(downloaded.suggestedFilename(),filename);assert.deepEqual(await readFile(await downloaded.path()),zip);
    assert.equal(signed,1);assert.equal(downloads,1);
    // Refund review during an already-open receipt: the stale button must not grant a link.
    payment='refunded';
    await page.getByRole('button',{name:'Download',exact:true}).click();
    await page.getByText('This order has no available download.').waitFor();
    assert.equal(signed,1);
    await page.getByRole('button',{name:'Refresh purchases'}).click();
    await page.getByText('No confirmed digital purchases yet.').waitFor();
    payment='paid';
   }else{
    const status=await page.evaluate(async id=>(await fetch('/api/store/download?order='+id,{headers:{Authorization:'Bearer fixture-22222222-2222-4222-8222-222222222222'}})).status,order);
    assert.equal(status,404);assert.equal(signed,1);assert.equal(downloads,1);
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
 }
 console.log('STORE_DOWNLOADS_BROWSER_PASS',zip.length,'bytes; fresh paid receipt, exact attachment, other buyer denied and refund revocation');
}
