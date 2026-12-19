// Isolated real browser: actual Profile module with explicit mock RPC responses.
// Does not create a session, connect to Supabase, or modify production data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright'),ts=require('typescript');
const path='apps/web/src/pages/profile/';
const playback=ts.transpileModule(readFileSync('apps/web/src/core/media/release-playback.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const src=ts.transpileModule(readFileSync(path+'profile.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace('../../core/media/release-playback','/release-playback.js').replace('./profile-share','/profile-share.js').replace(/import .*?from ['"][^'"]*auth-store['"];?/,"import {getAuthSnapshot} from '/mock';").replace(/import .*?from ['"][^'"]*supabase\/client['"];?/,"import {supabase} from '/mock';").replace(/import ['"]\.\/profile-universe\.css['"];?/,'');
const transpileFile=(file)=>ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const profileShare=transpileFile(path+'profile-share.ts');
const settingsPath='apps/web/src/features/communications/';
const signOut=transpileFile(settingsPath+'settings-signout.ts');
const settings=transpileFile(settingsPath+'settings.page.ts').replace('../../core/config/routes','/routes.js')
 .replace('../../core/auth/auth-store','/settings-mock.js').replace('../../core/supabase/client','/settings-mock.js')
 .replace('./settings-signout','/settings-signout.js').replace(/import ['"][^'"]+\.css['"];?/g,'');
const settingsMock=`
const user={id:'11111111-1111-4111-8111-111111111111',email:'settings-fixture@example.invalid'};
const query=new URLSearchParams(location.search);
const mode=query.get('fixture');
const reply=(table)=>table==='user_settings' && !sessionStorage.getItem('retry-settings')
 ? mode==='rejected-load'?Promise.reject(new Error('Fixture network rejection')):mode==='failed-load'?Promise.resolve({data:null,error:{message:'Fixture settings down'}}):Promise.resolve({data:{},error:null})
 : Promise.resolve({data:table==='profiles'?{display_name:'Settings fixture'}:{},error:null});
export const getAuthSnapshot=()=>({user});
export const supabase={
 from(table){return {select(){return this;},eq(key,value){if(value!==user.id)throw Error('Unscoped settings request');return this;},
    single(){return reply(table);},maybeSingle(){return reply(table);}};},
 auth:{
  async getUser(){return {data:{user},error:null};},
  async signOut(){
   const count=Number(sessionStorage.getItem('sign-outs')||0)+1;
   sessionStorage.setItem('sign-outs',String(count));
   await new Promise(resolve=>setTimeout(resolve,160));
   if(count===1 && mode==='failed-load')throw new Error('Fixture logout network rejection');
   if(count===1 && mode==='rejected-load')return {error:{message:'Fixture logout unsuccessful'}};
   return {error:null};
  }
 }
};
`;
const settingsHtml='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/settings.css"><main id="app" data-page-owner="rich-bizness-settings-v2" data-page-epoch="1"></main><script type="module">import {mount} from "/settings.js";mount();</script>';
const tapIn=transpileFile('apps/web/src/pages/tap-in/tap-in.page.ts').replace('@rb/config/routes','/routes.js').replace('../../core/auth/auth-store','/mock').replace('../../core/supabase/client','/mock').replace('../../core/onboarding/start-here','/mock').replace(/import ['"]\.\/tap-in\.elite\.css['"];?/,'');
const configModules=new Map(['routes','route-registry','games'].map(name=>['/'+name+'.js',transpileFile('packages/config/src/'+name+'.ts').replaceAll('.ts\"','.js\"').replaceAll(".ts'",".js'")]));
const mock=`const ownerId='11111111-1111-4111-8111-111111111111',otherId='22222222-2222-4222-8222-222222222222';const mode=new URLSearchParams(location.search).get('fixture'),owner=mode==='owner';window.mockCalls=[];const guest=sessionStorage.getItem('fixture-signed-in')?null:window.mockProfileGuest;
const member={id:ownerId};
export const getAuthSnapshot=()=>({ready:true,user:guest?null:member,session:guest?null:{user:member}});
export const subscribeAuth=()=>()=>{};export const initializeAuth=async()=>getAuthSnapshot();export const startHereUrl=()=>'/#start-here';
window.followCalls=[];
const snapshot={restricted:mode==='restricted',viewer:{is_owner:owner,following:sessionStorage.getItem('fixture-following')==='yes'},profile:{id:owner?ownerId:otherId,display_name:'Cinematic Rich Member with a long identity',username:'rich_member',bio:'A profile that spans music, gaming and creator content. '.repeat(10),balance_cents:1500},settings:{motion_level:'reduced',dm_privacy:'everyone',profile_visibility:'public'},counts:{followers:sessionStorage.getItem('fixture-following')==='yes'?11:10,following:4,posts:2,views:90},avatar:{character_type:'male'},loadout:{outfit_config:{rig:'rb-original-human-v1'}},feed:[{id:'one',title:'Gold city'},{id:'two',title:'Emerald world'}],music:[{id:'track1',title:'Night drive'}],activity:[{event_key:'game_win',section:'gaming',xp_amount:12,created_at:'2026-11-27'}]};export const supabase={auth:{async signInWithPassword(){sessionStorage.setItem('fixture-signed-in','yes');return {data:{session:{user:member}},error:null};}},rpc(name,payload){window.mockCalls.push(name);const result=async()=>{
  if(name==='rb_profile_follow_action'){
    window.followCalls.push(payload);
    await new Promise(resolve=>setTimeout(resolve,150));
    const following=sessionStorage.getItem('fixture-following')!=='yes';
    sessionStorage.setItem('fixture-following',following?'yes':'no');
    if(mode==='lost-response')throw new Error('Fixture response lost');
    return {data:{following,followers:following?11:10},error:null};
  }
  const featured={title:'Public release <demo>',table:'music_tracks',status:'published',id:otherId};
  if(name==='rb_saved_releases')return {data:JSON.parse(sessionStorage.getItem('fixture-bookmarks')||'[]').filter(x=>!payload.p_creator_id||payload.p_creator_id===x.creator_id),error:null};
  if(name==='rb_set_saved_release'){
    window.bookmarkWrites=(window.bookmarkWrites||0)+1;
    await new Promise(resolve=>setTimeout(resolve,50));
    const rows=JSON.parse(sessionStorage.getItem('fixture-bookmarks')||'[]').filter(x=>x.id!==payload.p_release_id||x.table!==payload.p_catalog);
    if(payload.p_saved)rows.push({creator_id:payload.p_creator_id,id:payload.p_release_id,table:payload.p_catalog,status:'published',title:'Studio episode'});
    sessionStorage.setItem('fixture-bookmarks',JSON.stringify(rows));
    return {data:payload.p_saved,error:null};
  }
  if(name==='rb_profile_release_shelf'){
    if(guest==='fallback')return {data:null,error:{code:'PGRST202'}};
    if(guest==='empty')return {data:{featured:null,latest:[]},error:null};
    const ep={title:'Studio episode',table:'podcast_episodes',status:'published',id:ownerId};
    const radio={title:'Recorded radio show',table:'radio_stations',status:'published',id:ownerId};
    const clip={title:'Game clip',table:'game_clips',status:'published',id:ownerId};
    return {data:{featured,latest:[featured,ep,radio,clip,{...ep,title:'Duplicate episode'},{...ep,status:'draft',title:'Private draft'}]},error:null};
  }
  return (name==='rb_shared_profile_card'?{data:['public','fallback','empty'].includes(guest)?{display_name:'Public Creator',username:'public_creator',avatar_url:'/brand/icons/profile-placeholder.svg'}:null,error:guest==='error'?{code:'PGRST202'}:null}:{data:name==='rb_profile_featured_release'&&guest==='fallback'?featured:name==='rb_profile_universe_snapshot'?snapshot:name==='rb_is_admin'?true:null,error:null});};return {abortSignal:result,then:(resolve,reject)=>result().then(resolve,reject)};}};`;
const html='<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/profile.css"></head><body data-page="profile"><div id="app" data-page-owner="rich-bizness-profile-v2" data-page-epoch="1"></div><script type="module">import {mountProfilePage} from "/profile";mountProfilePage();</script></body></html>';
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;let body,type='text/javascript';if(p==='/'||p==='/profile.html'){type='text/html';body=html;}else if(p==='/tap-in.html'){type='text/html';body='<main id="app" data-page-owner="rich-bizness-tap-in-v2" data-page-epoch="1"></main><script type="module">import {mountTapInPage} from "/tap-in.js";mountTapInPage();</script>';}else if(p==='/tap-in.js')body=tapIn;else if(configModules.has(p))body=configModules.get(p);else if(p==='/settings.html'){type='text/html';body=settingsHtml;}else if(p==='/settings.js')body=settings;else if(p==='/settings-signout.js')body=signOut;else if(p==='/settings-mock.js')body=settingsMock;else if(p==='/settings.css'){type='text/css';body=readFileSync(settingsPath+'communications.css','utf8')+readFileSync(settingsPath+'settings-universe.css','utf8');}else if(p==='/profile-share.js')body=profileShare;else if(p==='/profile')body=src;else if(p==='/release-playback.js')body=playback;else if(p==='/mock')body=mock;else if(p==='/profile.css'){type='text/css';body=readFileSync(path+'profile-universe.css');}else if(/^\/images\/brand\/rb-(?:universe|skyline)-(mobile|hd|4k)\.webp$/.test(p)){type='image/webp';body=readFileSync('apps/web/public'+p);}else if(p==='/brand/icons/profile-placeholder.svg'){type='image/svg+xml';body='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#173e2a"/></svg>';}else{res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':type});res.end(body);}catch{res.writeHead(500);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;
try{browser=await chromium.launch({headless:true});for(const width of [320,390,430,820,1440,1920]){
 const page=await browser.newPage({viewport:{width,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto(origin+'/?fixture=owner');await page.waitForSelector('.profile-universe');await page.locator('.pu-banner img').evaluate(i=>i.decode());assert.ok(await page.locator('.pu-owner-control').count()>=9);assert.equal(await page.locator('#puLoadPortrait').count(),1);assert.equal(await page.locator('.pu-panel:not([hidden]) .pu-card').count(),2);assert.equal(await page.locator('.pu-panel[hidden] .pu-card').count(),0);assert.equal(await page.locator('.pu-activity article').count(),1);
 const metrics=await page.evaluate(()=>{const hero=document.querySelector('.pu-hero').getBoundingClientRect(),identity=document.querySelector('.pu-hero-grid').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+2,inside:identity.bottom<=hero.bottom+1,art:document.querySelector('.pu-banner img').naturalWidth}});assert.equal(metrics.overflow,false);assert.ok(metrics.inside);assert.equal(metrics.art,width<=600?1080:width>=1601?3840:1920);
 assert.match(await page.locator('.pu-banner img').evaluate(i=>i.currentSrc),/rb-skyline-/);
 await page.locator('#puReadBio').click();assert.equal(await page.locator('#puReadBio').getAttribute('aria-expanded'),'true');assert.ok(await page.locator('#puBio').evaluate(e=>e.scrollHeight<=e.clientHeight+1));await page.locator('#puReadBio').click();await page.evaluate(()=>scrollTo(0,0));
 if(process.env.RB_VISUAL_DIR&&width===390)await page.screenshot({path:resolve(process.env.RB_VISUAL_DIR,'profile.png'),animations:'disabled'});
 await page.locator('#puContentSearch').fill('emerald');assert.equal(await page.locator('.pu-panel:not([hidden]) .pu-card').count(),1);await page.locator('#puContentSearch').fill('');await page.locator('#pu-tab-music').click();assert.equal(await page.locator('#pu-panel-music .pu-card').count(),1);assert.equal(await page.locator('#pu-panel-feed .pu-card').count(),0);
 await page.goto(origin+'/?fixture=visitor&id=22222222-2222-4222-8222-222222222222');await page.waitForSelector('.profile-universe');assert.equal(await page.locator('.pu-owner-deck,.pu-activity,#puLoadPortrait').count(),0);assert.ok(!(await page.locator('.pu-command').innerText()).includes('BALANCE'));assert.ok(!(await page.locator('.pu-kickers').innerText()).includes('ADMIN'));assert.ok(!(await page.evaluate(()=>window.mockCalls)).includes('rb_is_admin'));await page.locator('#followButton').click();await page.waitForFunction(()=>document.querySelector('#puFollowerCount')?.textContent==='11');
 await page.goto(origin+'/?fixture=restricted&id=22222222-2222-4222-8222-222222222222');await page.waitForSelector('.pu-restricted');assert.equal(await page.locator('.pu-library,.pu-owner-deck,[data-profile-latest]').count(),0);assert.ok(!(await page.evaluate(()=>window.mockCalls)).includes('rb_profile_release_shelf'));assert.deepEqual(errors,[]);await page.close();console.log('Real Chromium Profile PASS: '+width+'px, owner/visitor/restricted, responsive art, lazy tabs, search, follow count');}
 const sharer=await browser.newPage({viewport:{width:390,height:844}});
 await sharer.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:async payload=>{window.capturedProfileShare=payload.url;}});});
 await sharer.goto(origin+'/?fixture=owner');await sharer.getByRole('button',{name:'Share profile'}).click();
 const shared=await sharer.evaluate(()=>window.capturedProfileShare);
 assert.equal(shared,origin+'/profile.html?id=11111111-1111-4111-8111-111111111111&via=share');
 for(const mode of ['clipboard','cancelled','manual']){
   const page=await browser.newPage({viewport:{width:320,height:844},hasTouch:true,isMobile:true});
   await page.addInitScript(mode=>{
     window.copyCalls=[];
     Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('Fixture share',mode==='cancelled'?'AbortError':'NotAllowedError');}});
     Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){window.copyCalls.push(value);if(mode==='manual')throw new Error('Fixture clipboard denied');}}});
   },mode);
   await page.goto(origin+'/?fixture=owner');
   const control=page.getByRole('button',{name:'Share profile'});
   await control.tap();
   await page.waitForFunction(()=>!document.querySelector('#shareButton').disabled);
   if(mode==='clipboard') await page.getByText('Profile link copied.',{exact:true}).waitFor();
   if(mode==='manual'){
     const input=page.getByRole('textbox',{name:'Profile link'});
     assert.equal(await input.inputValue(),shared);
     assert.equal(await input.evaluate(e=>e.readOnly&&document.activeElement===e&&e.selectionEnd-e.selectionStart===e.value.length),true);
     await page.locator('#puCloseShare').tap();
     assert.equal(await control.evaluate(e=>document.activeElement===e),true);
   }
   assert.equal(await page.locator('#puShareOptions').isHidden(),true);
   assert.deepEqual(await page.evaluate(()=>window.copyCalls),mode==='cancelled'?[]:[shared]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.close();
 }
 console.log('PROFILE_SHARE_FALLBACKS_PASS: 320px native cancellation, clipboard copy and selectable link with focus return');
 for(const mode of ['normal','failed-load','rejected-load']){
   const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await page.goto(origin+'/settings.html?fixture='+mode);
   const button=page.getByRole('button',{name:/^Sign Out$/i});
   await button.waitFor();
   const home=await page.evaluate(async()=>new URL((await import('/routes.js')).ROUTES.home,location.origin).href);
   if(mode==='normal'){
     assert.equal(await page.getByRole('link',{name:'ACCOUNT & SIGN OUT',exact:true}).getAttribute('href'),'#security');
     await page.locator('select[name=default_theme]').selectOption('emerald-night');
     page.once('dialog',dialog=>dialog.dismiss());
     await button.tap();
     assert.equal(await page.evaluate(()=>sessionStorage.getItem('sign-outs')),null);
     assert.equal(await page.locator('#saveState').textContent(),'UNSAVED');
     page.once('dialog',dialog=>dialog.accept());
   }else{
     await page.getByRole('heading',{name:'Settings unavailable'}).waitFor();
     assert.equal(await page.getByRole('link',{name:'Return to Profile'}).getAttribute('href'),'/profile.html');
     assert.equal(await page.locator('#saveButton').count(),0);
     assert.equal(await page.getByRole('button',{name:'Retry connection'}).isVisible(),true);
   }
   await button.tap();
   if(mode!=='normal'){
     await page.getByText('Sign-out couldn’t be confirmed. Check your connection and try again.',{exact:true}).waitFor();
     assert.equal(await button.isEnabled(),true);
     assert.equal(new URL(page.url()).pathname,'/settings.html');
     await button.tap();
   }
   await page.waitForURL(home);
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('sign-outs')),mode==='normal'?'1':'2');
   assert.deepEqual(errors,[]);
   await page.close();
 }
 console.log('SETTINGS_SIGN_OUT_BROWSER_PASS: visible when Settings fails, retry after return or transport error, dirty edits require consent, then exit');

 for(const guest of ['public','nonpublic','error']){
   const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
   await page.addInitScript(mode=>{window.mockProfileGuest=mode;},guest);
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(shared);
   await page.waitForSelector('.pu-shared');
   assert.equal(await page.locator('h1').innerText(),guest==='public'?'Public Creator':'Open shared profile');
   if(guest==='public'){
     await page.getByRole('heading',{name:'Public release <demo>',exact:true}).waitFor();
     assert.equal(await page.getByRole('link',{name:'Open track Public release <demo>'}).getAttribute('href'),'/music.html?track=22222222-2222-4222-8222-222222222222&rb_from=share');
     await page.getByRole('heading',{name:'Latest Releases'}).waitFor();
     const links=page.locator('[data-profile-latest] a');
     assert.deepEqual(await links.evaluateAll(items=>items.map(a=>a.getAttribute('href'))),[
       '/podcast.html?episode=11111111-1111-4111-8111-111111111111&rb_from=share',
       '/radio.html?id=11111111-1111-4111-8111-111111111111&rb_from=share',
       '/watch.html?lane=gaming&type=game_clip&id=11111111-1111-4111-8111-111111111111&rb_from=share',
     ]);
     assert.equal(await page.getByText('Public release <demo>',{exact:true}).count(),1);
   }else assert.equal(await page.locator('[data-profile-feature]:visible,[data-profile-latest]:visible').count(),0);
   assert.deepEqual(await page.evaluate(()=>window.mockCalls),guest==='public'?['rb_shared_profile_card','rb_profile_release_shelf']:['rb_shared_profile_card']);
   const signIn=await page.getByRole('link',{name:guest==='public'?'Sign in to follow':'Sign in to view profile'}).getAttribute('href');
   assert.equal(new URL(signIn,origin).searchParams.get('next'),'/profile.html?id=11111111-1111-4111-8111-111111111111&via=share'+(guest==='public'?'#follow-creator':''));
   assert.equal(await page.getByRole('link',{name:'Sign in to follow'}).count(),guest==='public'?1:0);
   assert.equal(await page.locator('.pu-library,.pu-owner-deck,.pu-activity,.pu-bookmark,#saved-releases').count(),0);
   assert.equal(await page.locator('#puRetry').count(),guest==='error'?1:0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);
   await page.close();
 }
 for(const mode of ['fallback','empty']){
   const page=await browser.newPage({viewport:{width:320,height:844}});
   await page.addInitScript(value=>{window.mockProfileGuest=value;},mode);
   await page.goto(shared);
   await page.getByRole('heading',{name:'Public Creator'}).waitFor();
   if(mode==='fallback')await page.getByRole('heading',{name:'Public release <demo>'}).waitFor();
   else await page.waitForFunction(()=>window.mockCalls.includes('rb_profile_release_shelf'));
   assert.equal(await page.locator('[data-profile-latest]:visible').count(),0);
   assert.deepEqual(await page.evaluate(()=>window.mockCalls),['rb_shared_profile_card','rb_profile_release_shelf',...(mode==='fallback'?['rb_profile_featured_release']:[])]);
   await page.close();
 }
 console.log('Latest Releases browser PASS: exact play links, escaped titles, no duplicate pin, private/empty shelves hidden and prior Featured retained on fallback.');
 const saver=await browser.newPage({viewport:{width:320,height:844}}),saveErrors=[];
 saver.on('pageerror',e=>saveErrors.push(e.message));
 const creatorPage=origin+'/profile.html?id=22222222-2222-4222-8222-222222222222';
 await saver.goto(creatorPage);
 const saveButton=saver.getByRole('button',{name:'Save Studio episode',exact:true});
 await saveButton.waitFor();
 assert.equal(await saver.locator('#saved-releases').count(),0);
 await saveButton.evaluate(button=>{button.click();button.click();});
 await saver.getByText('Saved to your profile.').waitFor();
 assert.equal(await saveButton.getAttribute('aria-pressed'),'true');
 assert.equal(await saver.evaluate(()=>window.bookmarkWrites),1);
 await saver.reload();
 await saveButton.waitFor();
 assert.equal(await saveButton.getAttribute('aria-pressed'),'true');
 assert.equal(await saver.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await saver.goto(origin+'/?fixture=owner#saved-releases');
 const saved=saver.locator('#saved-releases');
 await saved.getByRole('link',{name:'Open episode Studio episode'}).waitFor();
 await saved.getByRole('button',{name:'Remove Studio episode'}).click();
 await saved.getByText('No saved releases yet.',{exact:false}).waitFor();
 assert.equal(await saved.getByRole('link',{name:'Open episode Studio episode'}).count(),0);
 await saver.goto(creatorPage);
 await saveButton.waitFor();
 assert.equal(await saveButton.getAttribute('aria-pressed'),'false');
 assert.deepEqual(saveErrors,[]);
 await saver.close();
 console.log('Saved Releases browser PASS: one tap, no duplicate write, survives reload, own Private list, play link and removal.');
 await sharer.close();

 // Real Profile → real Tap In → same Profile; only the transport is mocked.
 const visitor=await browser.newPage({viewport:{width:390,height:844}}),visitorErrors=[];
 visitor.on('pageerror',error=>visitorErrors.push(error.message));
 await visitor.addInitScript(()=>{window.mockProfileGuest='public';});
 const destination=origin+'/profile.html?id=22222222-2222-4222-8222-222222222222';
 await visitor.goto(destination);
 await visitor.getByRole('link',{name:'Sign in to follow'}).click();
 await visitor.locator('#email').fill('fixture@example.test');
 await visitor.locator('#password').fill('fixture-password');
 await visitor.locator('#submitButton').click();
 await visitor.waitForURL(destination+'#follow-creator');
 const follow=visitor.getByRole('button',{name:'Follow creator',exact:true});
 await follow.waitFor();
 await visitor.waitForFunction(()=>document.activeElement?.id==='followButton');
 assert.equal(await follow.getAttribute('aria-pressed'),'false');
 assert.deepEqual(await visitor.evaluate(()=>window.followCalls),[]);
 // A rapid repeat during the same request cannot send a second toggle.
 await follow.evaluate(button=>{button.click();button.click();});
 await visitor.getByRole('status').filter({hasText:'You’re following this creator.'}).waitFor();
 assert.equal(await follow.getAttribute('aria-pressed'),'true');
 assert.equal(await visitor.locator('#puFollowerCount').innerText(),'11');
 assert.deepEqual(await visitor.evaluate(()=>window.followCalls),[{p_target_id:'22222222-2222-4222-8222-222222222222'}]);
 await visitor.reload();
 await follow.waitFor();
 assert.equal(await follow.getAttribute('aria-pressed'),'true');
 assert.deepEqual(await visitor.evaluate(()=>window.followCalls),[]);
 await follow.click();
 await visitor.getByRole('status').filter({hasText:'You unfollowed this creator.'}).waitFor();
 assert.equal(await follow.getAttribute('aria-pressed'),'false');
 assert.equal(await visitor.locator('#puFollowerCount').innerText(),'10');

 await visitor.goto(destination+'&fixture=lost-response#follow-creator');
 await follow.click();
 const refresh=visitor.getByRole('link',{name:'Refresh follow status'});
 await refresh.waitFor();
 assert.equal(await follow.isDisabled(),true);
 assert.equal(await visitor.evaluate(()=>window.followCalls.length),1);
 await Promise.all([visitor.waitForEvent('domcontentloaded'),refresh.click()]);
 await follow.waitFor();
 assert.equal(await follow.getAttribute('aria-pressed'),'true');
 assert.deepEqual(await visitor.evaluate(()=>window.followCalls),[]);
 await visitor.goto(origin+'/?fixture=owner#follow-creator');
 await visitor.waitForSelector('.profile-universe');
 assert.equal(await follow.count(),0);
 assert.deepEqual(visitorErrors,[]);
 await visitor.close();
 console.log('Follow Creator PASS: public prompt, real Tap In return, no automatic follow, single explicit toggle, persisted state, unfollow, and recovery after a lost response.');
 console.log('Profile Share PASS: Share button link, public guest card, private-safe fallback, failure fallback, exact sign-in return.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}

// Run the standalone Rich-DM component fixture using the same isolated runner.
await import('./browser-messages-component.mjs');


// Run the real Edit Profile controller with mock transport; no live auth or DB.
const epPath='apps/web/src/features/edit-profile/edit-profile.page.ts';
const transpile=s=>ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const editSource=transpile(readFileSync(epPath,'utf8'))
 .replace(/import .*?from ['"][^'"]*auth-store['"];?/,"import {getAuthSnapshot} from '/identity-mock';")
 .replace(/import .*?from ['"]@rb\/config\/routes['"];?/,"import {ROUTES,isOnboardingRoute,onboardingReturnRoute} from '/identity-routes';")
 .replace(/import .*?from ['"][^'"]*supabase\/client['"];?/,"import {supabase} from '/identity-mock';")
 .replace(/import ['"]\.\/edit-profile\.css['"];?/,'');
const routeSource=transpile(readFileSync('packages/config/src/routes.ts','utf8')).replace(/from ['"]\.\/games\.ts['"]/,"from '/identity-games'");
const gameSource=transpile(readFileSync('packages/config/src/games.ts','utf8'));
const routeRegistrySource=transpile(readFileSync('packages/config/src/route-registry.ts','utf8'));
const identityMock=`const mode=new URLSearchParams(location.search).get('fixture');const id='11111111-1111-4111-8111-111111111111';export const getAuthSnapshot=()=>({user:mode==='guest'?null:{id}});window.identityCalls=[];export const supabase={from(table){window.identityCalls.push('read:'+table);return{select(){return this},eq(){return this},async single(){return{data:{username:'fixture_member',display_name:'Fixture Member',bio:'Saved biography',favorite_section:'feed',has_profile_identity:mode==='complete',onboarding_state:mode==='complete'?'complete':'pending'},error:null}}}},async rpc(name,payload){window.identityCalls.push(name);sessionStorage.setItem('fixture-rpc',name);return mode==='failure'?{error:{message:'Fixture save rejected'},data:null}:{error:null,data:{saved:true}}},auth:{async updateUser(){sessionStorage.setItem('fixture-mirror','true');return{error:null}}}};`;
const identityServer=createServer((req,res)=>{const pathname=new URL(req.url,'http://127.0.0.1').pathname;const modules={'/identity-edit':editSource,'/identity-mock':identityMock,'/identity-routes':routeSource,'/identity-games':gameSource,'/route-registry.ts':routeRegistrySource};if(modules[pathname]!==undefined){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(modules[pathname]);return;}if(['/onboarding','/onboarding.html','/edit-profile.html'].includes(pathname)){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><div id="app" data-page-owner="rich-bizness-edit-profile-v2" data-page-epoch="1"></div><script type="module">import {mount} from "/identity-edit";mount();</script></body></html>');return;}res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body>Fixture destination</body></html>');});
await new Promise(r=>identityServer.listen(0,'127.0.0.1',r));const identityOrigin='http://127.0.0.1:'+identityServer.address().port;let identityBrowser;
try{
 identityBrowser=await chromium.launch({headless:true});
 for(const scenario of ['guest','complete','success','failure','normal','unsafe']){
  const page=await identityBrowser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>new URL(r.request().url()).origin===identityOrigin?r.continue():r.abort());
  const next=scenario==='unsafe'?'//evil.example':'/feed.html?post=fixture#comments';
  const path=scenario==='normal'?'/edit-profile.html':'/onboarding.html';
  const url=identityOrigin+path+'?fixture='+scenario+'&next='+encodeURIComponent(next);
  await page.goto(url);
  if(scenario==='guest'){
   await page.waitForURL(u=>u.pathname==='/tap-in.html');assert.equal(new URL(page.url()).searchParams.get('next'),new URL(url).pathname+new URL(url).search);
  }else if(scenario==='complete'){
   await page.waitForURL(identityOrigin+next);assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-rpc')),null);
  }else{
   await page.locator('#saveButton').waitFor();assert.equal(await page.locator('h1').textContent(),scenario==='normal'?'Edit Profile':'Complete Rich ID');
   await page.locator('#saveButton').click();
   if(scenario==='failure'){await page.waitForFunction(()=>document.querySelector('#saveState')?.textContent==='ERROR');assert.equal(page.url(),url);assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-mirror')),null);}
   else if(scenario==='normal'){await page.waitForFunction(()=>document.querySelector('#saveState')?.textContent==='SAVED');assert.equal(page.url(),url);}
   else{await page.waitForURL(identityOrigin+(scenario==='unsafe'?'/profile.html':next));assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-mirror')),'true');}
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('fixture-rpc')),'rb_save_profile_identity');
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('Real Chromium historical onboarding PASS: guest auth return, completed identity, RPC success/failure, normal editing and unsafe return rejection.');
}finally{await identityBrowser?.close();await new Promise(r=>identityServer.close(r));}
