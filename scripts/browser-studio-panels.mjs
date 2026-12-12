// Exercise actual screens with in-memory data only. Never save authenticated screenshots.
import {readFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright'),ts=require('typescript');
const output=resolve(process.env.RUNNER_TEMP??'.','studio-renders');
mkdirSync(output,{recursive:true});
const mock=`
export const getAuthSnapshot=()=>({user:{id:'isolated'}});
export const bindSectionIdentity=()=>({current:()=>true,dispose(){}});
export const uploadBucketMode=()=>'public',secureId=()=>'demo';
export const mountEliteCapabilities=()=>()=>{};
export const ROUTES={portal:'/portal.html',profile:'/profile.html',feed:'/feed.html',messages:'/messages.html'};
export const supabase={
  channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
  async rpc(name){
    if(name==='rb_notifications_snapshot')return {data:{notifications:[
      {id:'n1',title:'A new set is live',body:'Catch the rooftop session in Live.',type:'live',is_seen:true,is_read:false,created_at:new Date().toISOString()},
      {id:'n2',title:'New follower',body:'Nova followed you.',type:'follow',is_seen:true,is_read:true,created_at:new Date().toISOString()}],counts:{all:2,unread:1}}};
    if(name==='rb_upload_snapshot')return {data:{routes:[{route_key:'feed',section:'feed',is_public:true,bucket:'general-uploads'},{route_key:'gallery',section:'gallery',bucket:'gallery-media',is_public:true}],profile:{display_name:'Nova',username:'nova'},recent_uploads:[]}};
    throw Error('Unexpected call: '+name);
  },
  from(table){
    return {select(){return this},eq(){return this},order(){return this},limit(){return this},abortSignal(){return this},maybeSingle(){return this},
    then(ok,bad){
      const failed=table==='creator_available_balances'&&window.balanceOffline;
      const data=table==='profiles'?{display_name:'Nova'}:table==='creator_page_settings'?{creator_title:'Nova Studio'}:table==='creator_available_balances'?{currency:'usd',available_cents:0}:[];
      return Promise.resolve({data:failed?null:data,count:0,error:failed?{message:'offline'}:null}).then(ok,bad);
    }};
  }
};
`;
const browser=await chromium.launch();
try{
 // Isolated layout of the pre-render studio, using only the static part of its template.
 {
   const base='apps/web/src/features/avatar/avatar.characters';
   const source=readFileSync(base+'.page.ts','utf8');
   const markup=source.slice(source.indexOf('<main class="ac-shell">'),source.indexOf('<div class="ac-realism-options">'));
   assert.ok(markup.startsWith('<main')&&!markup.includes('${'));
   const page=await browser.newPage({viewport:{width:390,height:844}});
   const css=readFileSync(base+'.css','utf8');
   await page.route('**/*',route=>{
     const path=new URL(route.request().url()).pathname;
     if(path==='/images/avatar-city-banner.png.jpeg')return route.fulfill({contentType:'image/jpeg',path:'images/avatar-city-banner.png.jpeg'});
     if(path!=='/')return route.abort();
     return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;color:white;background:#04101a;font-family:system-ui}'+css+'</style><body data-page="avatar-characters"><div id="app">'+markup+'</details></section></aside></section></main></div></body>'});
   });
   await page.goto('http://localhost/');
   await page.evaluate(()=>{
     document.querySelector('.ac-shell').dataset.editing='false';
     document.querySelector('#acIdentityName').textContent='Nova';
     document.querySelector('#acPreviewName').textContent='Nova';
     document.querySelector('#acSyncStatus').textContent='Saved character loaded';
     document.querySelector('#acPreviewDetails').textContent='Medium · Street luxury';
     document.querySelector('#acRetryIdentity').hidden=true;
     for(const button of document.querySelectorAll('[data-view]'))button.disabled=true;
   });
   for(const width of [320,390,430]){
     await page.setViewportSize({width,height:844});
     for(const editing of [false,true]){
       await page.evaluate(editing=>{
         document.querySelector('.ac-shell').dataset.editing=String(editing);
         document.querySelector('#acWorkspace').hidden=!editing;
         document.querySelector('#acEdit').textContent=editing?'Full view':'Edit look';
       },editing);
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Studio overflow '+width);
       assert.equal(await page.locator('[data-workspace]:visible').count(),editing?6:0);
       if(width===390)await page.screenshot({path:resolve(output,editing?'avatar-edit.png':'avatar-view.png')});
     }
   }
   await page.close();
   console.log('STUDIO_LAYOUT_PASS');
 }
 for(const [name,owner,dir,styles] of [
   ['creator','rich-bizness-creator-v4','pages/creator',['creator']],
   ['notifications','rich-bizness-notifications-v2','features/communications',['communications','notifications-universe']],
   ['upload','rich-bizness-upload-v3','features/upload',['upload']]
 ]){
   const base='apps/web/src/'+dir+'/';
   const src=ts.transpileModule(readFileSync(base+name+'.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import ['"][^'"]+\.css['"];?/g,'').replace(/from ['"][^'"]+['"]/g,"from '/mock'");
   const css='body{margin:0;background:#030b10;color:#fff;font-family:system-ui}*{box-sizing:border-box}'+styles.map(f=>readFileSync(base+f+'.css','utf8')).join('\n');
   const page=await browser.newPage({viewport:{width:390,height:844}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
     const path=new URL(route.request().url()).pathname;
     if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><body data-page="'+name+'"><div id="app" data-page-owner="'+owner+'" data-page-epoch="1"></div></body>'});
     if(path==='/style.css')return route.fulfill({contentType:'text/css',body:css});
     if(path==='/mock'||path==='/app.js')return route.fulfill({contentType:'text/javascript',body:path==='/mock'?mock:src});
     if(path==='/images/districts/'+name+'.webp')return route.fulfill({contentType:'image/webp',path:'apps/web/public'+path});
     if(path==='/brand/icons/profile-placeholder.svg')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30"><circle cx="15" cy="15" r="15" fill="#365"/></svg>'});
     return route.abort();
   });
   await page.goto('http://localhost/');
   await page.evaluate(async()=>{window.balanceOffline=true;await (await import('/app.js')).mount();});
   if(name==='creator'){
     assert.equal(await page.locator('#creatorTabs .creator-tab').count(),5);
     assert.match(await page.locator('#creatorStatus').textContent(),/Balances/);
     await page.evaluate(()=>{window.balanceOffline=false});
     await page.locator('#creatorRetry').click();
     await page.waitForFunction(()=>document.querySelector('#creatorStatus').textContent==='Studio up to date');
   }
   if(name==='notifications')assert.match(await page.locator('#noticeList').textContent(),/Nova/);
   if(name==='upload')assert.ok(await page.locator('#routeKey option').count()>=2);
   await page.evaluate(async n=>{const img=new Image();img.src='/images/districts/'+n+'.webp';await img.decode()},name);
   await page.screenshot({path:resolve(output,name+'.png')});
   if(name==='creator'){
     await page.locator('#creatorTabs [data-lane="brand"]').click();
     await page.locator('#creatorTitleInput').fill('My unsaved title');
     await page.evaluate(()=>dispatchEvent(new Event('online')));
     await page.waitForTimeout(400);
     assert.equal(await page.locator('#creatorTitleInput').inputValue(),'My unsaved title');
   }
   for(const width of [320,390,1024]){
     await page.setViewportSize({width,height:844});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' overflow '+width);
   }
   assert.deepEqual(errors,[]);await page.close();
   console.log('STUDIO_PANEL_PASS',name);
 }
}finally{await browser.close()}
