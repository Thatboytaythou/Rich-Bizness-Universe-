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
const src=ts.transpileModule(readFileSync(path+'profile.page.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace('../../core/media/release-playback','/release-playback.js').replace(/import .*?from ['"][^'"]*auth-store['"];?/,"import {getAuthSnapshot} from '/mock';").replace(/import .*?from ['"][^'"]*supabase\/client['"];?/,"import {supabase} from '/mock';").replace(/import ['"]\.\/profile-universe\.css['"];?/,'');
const mock=`const ownerId='11111111-1111-4111-8111-111111111111',otherId='22222222-2222-4222-8222-222222222222';const mode=new URLSearchParams(location.search).get('fixture'),owner=mode==='owner';window.mockCalls=[];const guest=window.mockProfileGuest;export const getAuthSnapshot=()=>({session:guest?null:{user:{id:ownerId}}});const snapshot={restricted:mode==='restricted',viewer:{is_owner:owner,following:false},profile:{id:owner?ownerId:otherId,display_name:'Cinematic Rich Member with a long identity',username:'rich_member',bio:'A profile that spans music, gaming and creator content. '.repeat(10),balance_cents:1500},settings:{motion_level:'reduced',dm_privacy:'everyone',profile_visibility:'public'},counts:{followers:10,following:4,posts:2,views:90},avatar:{character_type:'male'},loadout:{outfit_config:{rig:'rb-original-human-v1'}},feed:[{id:'one',title:'Gold city'},{id:'two',title:'Emerald world'}],music:[{id:'track1',title:'Night drive'}],activity:[{event_key:'game_win',section:'gaming',xp_amount:12,created_at:'2026-11-27'}]};export const supabase={rpc(name){window.mockCalls.push(name);const result=()=>Promise.resolve(name==='rb_shared_profile_card'?{data:guest==='public'?{display_name:'Public Creator',username:'public_creator',avatar_url:'/brand/icons/profile-placeholder.svg'}:null,error:guest==='error'?{code:'PGRST202'}:null}:{data:name==='rb_profile_featured_release'&&guest==='public'?{title:'Public release <demo>',table:'music_tracks',status:'published',id:otherId}:name==='rb_profile_universe_snapshot'?snapshot:name==='rb_is_admin'?true:name==='rb_profile_follow_action'?{following:true,followers:11}:null,error:null});return {abortSignal:result,then:(resolve,reject)=>result().then(resolve,reject)};}};`;
const html='<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/profile.css"></head><body data-page="profile"><div id="app" data-page-owner="rich-bizness-profile-v2" data-page-epoch="1"></div><script type="module">import {mountProfilePage} from "/profile";mountProfilePage();</script></body></html>';
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;let body,type='text/javascript';if(p==='/'||p==='/profile.html'){type='text/html';body=html;}else if(p==='/profile')body=src;else if(p==='/release-playback.js')body=playback;else if(p==='/mock')body=mock;else if(p==='/profile.css'){type='text/css';body=readFileSync(path+'profile-universe.css');}else if(/^\/images\/brand\/rb-(?:universe|skyline)-(mobile|hd|4k)\.webp$/.test(p)){type='image/webp';body=readFileSync('apps/web/public'+p);}else if(p==='/brand/icons/profile-placeholder.svg'){type='image/svg+xml';body='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#173e2a"/></svg>';}else{res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':type});res.end(body);}catch{res.writeHead(500);res.end();}});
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
 await page.goto(origin+'/?fixture=restricted&id=22222222-2222-4222-8222-222222222222');await page.waitForSelector('.pu-restricted');assert.equal(await page.locator('.pu-library,.pu-owner-deck').count(),0);assert.deepEqual(errors,[]);await page.close();console.log('Real Chromium Profile PASS: '+width+'px, owner/visitor/restricted, responsive art, lazy tabs, search, follow count');}
 const sharer=await browser.newPage({viewport:{width:390,height:844}});
 await sharer.addInitScript(()=>{Object.defineProperty(navigator,'share',{value:async payload=>{window.capturedProfileShare=payload.url;}});});
 await sharer.goto(origin+'/?fixture=owner');await sharer.getByRole('button',{name:'Share profile'}).click();
 const shared=await sharer.evaluate(()=>window.capturedProfileShare);
 assert.equal(shared,origin+'/profile.html?id=11111111-1111-4111-8111-111111111111');
 for(const guest of ['public','nonpublic','error']){
   const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
   await page.addInitScript(mode=>{window.mockProfileGuest=mode;},guest);
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(shared);
   await page.waitForSelector('.pu-shared');
   assert.equal(await page.locator('h1').innerText(),guest==='public'?'Public Creator':'Open shared profile');
   if(guest==='public'){
     await page.getByRole('heading',{name:'Public release <demo>',exact:true}).waitFor();
     assert.equal(await page.getByRole('link',{name:'Open track Public release <demo>'}).getAttribute('href'),'/music.html?track=22222222-2222-4222-8222-222222222222');
   }else assert.equal(await page.locator('[data-profile-feature]:visible').count(),0);
   assert.deepEqual(await page.evaluate(()=>window.mockCalls),guest==='public'?['rb_shared_profile_card','rb_profile_featured_release']:['rb_shared_profile_card']);
   const signIn=await page.getByRole('link',{name:'Sign in to view profile'}).getAttribute('href');
   assert.equal(new URL(signIn,origin).searchParams.get('next'),'/profile.html?id=11111111-1111-4111-8111-111111111111');
   assert.equal(await page.locator('.pu-library,.pu-owner-deck,.pu-activity').count(),0);
   assert.equal(await page.locator('#puRetry').count(),guest==='error'?1:0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);
   await page.close();
 }
 await sharer.close();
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
