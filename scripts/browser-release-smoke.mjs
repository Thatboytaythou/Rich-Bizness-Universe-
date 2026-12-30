// Real browser smoke, no synthetic session, no financial or saved-data writes.
// Run with a dedicated non-production test identity only when explicitly configured.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright');
const origin=process.env.RB_BROWSER_URL;
assert.ok(origin,'Set RB_BROWSER_URL to the exact candidate deployment URL');
const url=new URL(origin);const local=process.env.RB_LOCAL_BUILD==='1';if(local){assert.equal(url.origin,'http://127.0.0.1:4173');assert.notEqual(process.env.RB_REQUIRE_AUTH,'1','Local build cannot verify real authentication');}else assert.equal(url.protocol,'https:');assert.equal(url.origin,origin.replace(/\/$/,''),'Use only the deployment origin');assert.ok(!url.username&&!url.password,'Credentials must not appear in the deployment URL');assert.ok(local||url.hostname==='rich-bizness.com'||url.hostname==='rich-bizness-mobile-app.vercel.app'||/^rich-bizness-[a-z0-9]+-rich-bizness-llc\.vercel\.app$/.test(url.hostname),'Unrecognized Rich Bizness deployment');
const expected=process.env.RB_EXPECTED_COMMIT;assert.match(expected??'',/^[a-f0-9]{40}$/);
if(process.env.RB_REQUIRE_AUTH==='1')assert.ok(process.env.RB_BROWSER_EMAIL&&process.env.RB_BROWSER_PASSWORD,'Dedicated browser-test identity secrets are not configured');
const authRequired=process.env.RB_REQUIRE_AUTH==='1';
const authOrigin='https://xfsrqomsiulswbalgknx.supabase.co';
const canonicalPath=path=>local?path:path.replace(/\.html$/,'');
const sameRoute=(actual,expected)=>{if(!actual||!expected)return false;const a=new URL(actual,url),b=new URL(expected,url);return a.origin===url.origin&&b.origin===url.origin&&canonicalPath(a.pathname)===canonicalPath(b.pathname)&&a.search===b.search&&a.hash===b.hash;};
if(!local){assert.ok(sameRoute('/admin','/admin.html'));assert.ok(!sameRoute('/profile','/admin.html'));assert.ok(!sameRoute('https://example.invalid/admin','/admin.html'));assert.ok(!sameRoute('/admin?x=1','/admin.html'));}
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
 // No live application writes, payment requests or socket mutations in release smoke.
 await context.routeWebSocket('**/*', ws=>ws.close());
 await context.route('**/*',route=>{
   const request=route.request(),target=new URL(request.url()),method=request.method();
   if(target.origin===url.origin&&['GET','HEAD','OPTIONS'].includes(method)&&!target.pathname.startsWith('/api/'))return route.continue();
   if(!authRequired||target.origin!==authOrigin)return route.abort();
   if(method==='OPTIONS')return route.continue();
   if(['GET','HEAD'].includes(method)&&(target.pathname==='/auth/v1/user'||(target.pathname.startsWith('/rest/v1/')&&!target.pathname.startsWith('/rest/v1/rpc/'))||target.pathname.startsWith('/storage/v1/object/public/')))return route.continue();
   if(method==='POST'&&target.pathname==='/auth/v1/token'&&target.searchParams.get('grant_type')==='password')return route.continue();
   const readRpc=new Set(['rb_portal_elite_snapshot','rb_portal_universe_snapshot','rb_avatar_runtime_snapshot','rb_profile_universe_snapshot','rb_feed_snapshot','rb_admin_snapshot','rb_is_admin','rb_creator_dimension_snapshot']);
   if(method==='POST'&&target.pathname.startsWith('/rest/v1/rpc/')&&readRpc.has(target.pathname.split('/').pop()))return route.continue();
   return route.abort();
 });
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.name));
 const manifestUrl=new URL('/rb-section-release.json',url).href;
 // Exchange the protected environment secret for an origin-scoped Vercel cookie.
 // No extraHTTPHeaders on the browser context, no secret in URLs, no credential
 // forwarding on redirects to Vercel login, Stripe, Supabase or other origins.
 const bypass=local?undefined:process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
 if(bypass){
   try{await context.request.get(manifestUrl,{headers:{'x-vercel-protection-bypass':bypass,'x-vercel-set-bypass-cookie':'true'},maxRedirects:0,timeout:15000});}
   catch{throw Error('Vercel automation authentication request failed');}
 }
 const manifest=await context.request.get(manifestUrl,{maxRedirects:0,timeout:15000});
 const kind=manifest.headers()['content-type']??'';
 if(manifest.status()!==200||!kind.includes('application/json'))throw Error('Deployment manifest inaccessible (HTTP '+manifest.status()+'). Check Vercel Deployment Protection and browser-test environment secret VERCEL_AUTOMATION_BYPASS_SECRET. No application rendering test ran.');
 let release;
 try{release=(await manifest.json()).release;}catch{throw Error('Deployment manifest is not valid JSON');}
 assert.equal(release,expected,'Wrong deployed commit');
 // Vite can succeed while Vercel's separate serverless compilation fails.
 // Exercise actual deployed read-only discovery endpoints after exact SHA verification.
 // The local static fixture intentionally cannot serve serverless functions.
 if(!local){
   const {ROUTES}=await import('../packages/config/src/routes.ts');
   const {GAMES}=await import('../packages/config/src/games.ts');
   const routes=[...new Set([...Object.values(ROUTES),...GAMES.map(g=>g.route),'/rb-secret-door','/on-the-go-dash'])];
   assert.equal(routes.length,56);
   assert.equal(GAMES.length,28);
   const contracts={
     index:{ok:true},
     health:{ok:true,app:'Rich Bizness Universe',scope:'api_liveness_only'},
     config:{ok:true,app:'Rich Bizness Universe',canonical:'https://rich-bizness.com'},
     domains:{ok:true,canonical:'https://rich-bizness.com',approved:['rich-bizness.com','www.rich-bizness.com']},
     routes:{ok:true,routes},
     sections:{ok:true,sections:routes.filter(r=>r!=='/').map(r=>r.slice(1).replace(/\.html$/,''))},
     games:{ok:true,games:GAMES.map(g=>({slug:g.slug,title:g.title,play_url:g.route}))}
   };
   for(const [kind,contract] of Object.entries(contracts)){
     let response=await context.request.get(new URL('/api/'+kind,url).href,{maxRedirects:0,timeout:15000});
     if(kind==='index' && response.status()===308){
       const canonical=new URL('/api',url);
       const location=response.headers()['location'];
       assert.ok(location,'Missing API index redirect destination');
       assert.equal(new URL(location,url).href,canonical.href,'Unexpected API index redirect destination');
       response=await context.request.get(canonical.href,{maxRedirects:0,timeout:15000});
     }
     assert.equal(response.status(),200,'Hosted discovery function failed: '+kind);
     assert.match(response.headers()['content-type']??'',/application\/json/i,'Hosted API returned a non-JSON fallback: '+kind);
     assert.match(response.headers()['cache-control']??'',/no-store/i,'Hosted API cache contract: '+kind);
     assert.deepEqual(await response.json(),contract,'Hosted discovery data differs from exact source: '+kind);
   }
   const rootApi=await context.request.get(new URL('/api',url).href,{maxRedirects:0,timeout:15000});
   assert.equal(rootApi.status(),200,'Hosted API root unavailable');
   assert.match(rootApi.headers()['content-type']??'',/application\/json/i);
   assert.deepEqual(await rootApi.json(),contracts.index);
   console.log('HOSTED_DISCOVERY_API_PASS: eight deployed aliases, 56 exact routes and 28 exact game contracts.');
   // No app bearer is sent, so neither request can access or modify player records.
   // These probes must reach the deployed function, not a local fixture or HTML fallback.
   const rankedUrl=new URL('/api/games/portal-starfall-ranked',url).href;
   const rankedGet=await context.request.get(rankedUrl,{maxRedirects:0,timeout:15000});
   assert.equal(rankedGet.status(),405,'Hosted Starfall function failed to load');
   assert.match(rankedGet.headers()['content-type']??'',/application\/json/i);
   assert.deepEqual(await rankedGet.json(),{ok:false,error:'method_not_allowed'});
   const rankedPost=await context.request.post(rankedUrl,{data:{action:'career'},maxRedirects:0,timeout:15000});
   assert.equal(rankedPost.status(),401,'Hosted Starfall endpoint must reject missing bearer');
   assert.match(rankedPost.headers()['content-type']??'',/application\/json/i);
   assert.match(rankedPost.headers()['cache-control']??'',/no-store/i);
   assert.deepEqual(await rankedPost.json(),{ok:false,error:'signin_required'});
   console.log('HOSTED_STARFALL_RANK_API_PASS: deployed module loads and unauthenticated requests are denied.');
 }

 // Verify every compacted asset over HTTP against its original destination in this exact build.
 if(!local && !authRequired){
   const {createHash}=await import('node:crypto');
   const pairs=JSON.parse(readFileSync('vercel.json','utf8')).rewrites.filter(r=>/^\/(?:character-assets|images\/brand)\/.*\.(png|jpg)$/.test(r.source));
   const cache=new Map();
   const hash=async path=>{
     const target=new URL(path,url);
     assert.equal(target.origin,url.origin);
     const r=await context.request.get(target.href,{maxRedirects:0,timeout:20000});
     try{
       assert.equal(r.status(),200,'Missing hosted image '+path);
       assert.match(r.headers()['content-type']??'',/^image\/(png|jpeg)/);
       const bytes=await r.body();
       assert.ok(bytes.length>0);
       return createHash('sha256').update(bytes).digest('hex');
     }finally{await r.dispose();}
   };
   for(let i=0;i<pairs.length;i+=5){
     await Promise.all(pairs.slice(i,i+5).map(async({source,destination})=>{
       if(!cache.has(destination))cache.set(destination,hash(destination));
       const [a,b]=await Promise.all([hash(source),cache.get(destination)]);
       assert.equal(a,b,'Wrong image served at '+source);
     }));
   }
   const originals=[
 [
  "/images/3D-logo.png.jpeg",
  "93fc5a349343639197e4899fd0c083d4822af6bf2345e44c0e06686c8807e906"
 ],
 [
  "/images/brand/Avatar-hero-Banner.png.jpeg",
  "fea627914569c5f69d96b5b8ebd567c7246cc856d5d40572ba89632eb11352d1"
 ],
 [
  "/images/GTA-STUDIO.png.jpeg",
  "ee507b57ed6523df6a2e4ad69865eceaf9612b0bc52e94a93e4ad05689e1aa6e"
 ],
 [
  "/images/acarde-city.png.jpeg",
  "bfbf464776bc3f764806f4b010c53d2091a05e5c02cc995e3a0ae27363cb8c5b"
 ],
 [
  "/images/avatar-city-banner.png.jpeg",
  "3069a3bee556bc0913f2824b67218bfdfb27c19a4e448d57aaa250553843f66c"
 ],
 [
  "/images/background-v2.png.jpeg",
  "f9405568384a5fe6207bd03a6420a2d6ea6472fbe8ecb3180d1c31d145dd97e4"
 ],
 [
  "/images/emoji-sign1.png",
  "9359ec465897d1480de8d2d794b524502411d41f5a7d1136976bce16fbbcde44"
 ],
 [
  "/images/father-son-elite.png.jpeg",
  "2d736e3b1fdad8df6a8d14c32ca665a755411c9ab90fdf1f26052197783c0fdb"
 ],
 [
  "/images/gaming-hero.png.jpeg",
  "6d1a3398952356aade5a0d784b8ace53be974bcc1addc4f452748a55a519124e"
 ],
 [
  "/images/gaming-logo.png.jpeg",
  "8f6c4fa09205f60bf8911b285f907f4a3531f500a495102ca1f584c2400ee7fb"
 ],
 [
  "/images/gta-style-elite.png.jpeg",
  "54104e76677aa2bb2189a4db1b003e54e7f1cd25211763c34278e4abd654d6e3"
 ],
 [
  "/images/brand/IMG_5997.png",
  "a54a5747c1e18e6e680d1cff03a4193d94e9ec800595c99fbed30b92a5a97689"
 ],
 [
  "/images/hero-logo.png.jpeg",
  "ad842180bf2a2d8dd67296b89f460fcd429ba60b9828c51150b9f3ee8295655c"
 ],
 [
  "/images/meta-verse-elite.png.jpeg",
  "ac1a9ee1e1d0e1b5783871af78cca716cadc4b1f2e610244c2f137d777bcb74e"
 ],
 [
  "/images/music-logo.png.jpeg",
  "3235d1d6ddba790b9bc2a0786e29d37cf40d32acbd59577f9fecfadc3d1435e5"
 ],
 [
  "/images/sports-logo.png.jpeg",
  "59ee27d4d5cdef5a9b78261b3a327d4e695a026ebd8a91c3daf5447701c6f662"
 ],
 [
  "/images/travel-city.png.jpeg",
  "6eb2525a9d582a74ce4a9f1e401ec3256c10f79ffa1c0ff11847feb5032652d5"
 ]
];
   for(let i=0;i<originals.length;i+=4)await Promise.all(originals.slice(i,i+4).map(async ([path,expected])=>assert.equal(await hash(path),expected,'Original changed: '+path)));
   console.log('ORIGINAL_ART_PASS: 17 named images served with exact file hashes');
   console.log('HOSTED_SHARED_IMAGES_PASS: '+pairs.length+' image aliases matched '+cache.size+' originals.');
 }

 // All 56 HTML source entry points must exist in the exact compiled deployment.
 // Network reachability is distinct from actual interactive and authenticated acceptance.
 const sourceRoot=resolve('apps/web');
 const ownerOf=html=>html.match(/<body\b[^>]*\bdata-page=["']([^"']+)["']/i)?.[1];
 const matrix=readdirSync(sourceRoot).filter(file=>file.endsWith('.html')).sort().map(file=>{
   const path=file==='index.html'?'/':'/'+file;
   const owner=ownerOf(readFileSync(resolve(sourceRoot,file),'utf8'));
   assert.ok(owner,'Missing source page owner: '+path);
   return {path,owner};
 });
 assert.equal(matrix.length,56,'Rich Bizness HTML source entry count changed');
 const entryAssets=new Set();
 for(let start=0;start<matrix.length;start+=6){
   const batch=matrix.slice(start,start+6);
   await Promise.all(batch.map(async ({path,owner})=>{
     let response=await context.request.get(new URL(path,url).href,{maxRedirects:0,timeout:15000});
     if(!local&&[301,308].includes(response.status())&&path.endsWith('.html')){
       const location=response.headers()['location'];
       assert.ok(location,'Missing canonical redirect: '+path);
       const target=new URL(location,url);
       assert.equal(target.origin,url.origin,'External route redirect: '+path);
       assert.equal(target.pathname,canonicalPath(path),'Wrong canonical route: '+path);
       assert.equal(target.search+target.hash,'','Unexpected redirect query: '+path);
       response=await context.request.get(target.href,{maxRedirects:0,timeout:15000});
     }
     assert.equal(response.status(),200,'Unavailable HTML entry: '+path);
     const html=await response.text();
     assert.ok((response.headers()['content-type']??'').toLowerCase().includes('text/html'),'Non-HTML entry: '+path);
     assert.equal(ownerOf(html),owner,'Wrong compiled page owner: '+path);
     const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["'](\/assets\/[A-Za-z0-9_.-]+\.js)["'][^>]*>/gi)].map(match=>match[1]);
     assert.ok(scripts.length,'Missing compiled entry script: '+path);
     for(const asset of scripts)entryAssets.add(asset);
   }));
 }
 // Exercise every declared legacy redirect against the hosted deployment as well as all canonical entry owners.
 if(!local){
   const config=JSON.parse(readFileSync(resolve('vercel.json'),'utf8'));
   assert.equal(config.cleanUrls,true,'Unexpected hosting URL contract');
   for(const rule of config.redirects){
     const destination=new URL(rule.destination,url);
     assert.equal(destination.origin,url.origin,'External redirect in release configuration');
     const owner=matrix.find(entry=>canonicalPath(entry.path)===canonicalPath(destination.pathname))?.owner;
     assert.ok(owner,'Redirect destination lacks a real entry: '+rule.source);
     let current=new URL(rule.source,url);
     for(let hop=0;hop<3;hop++){
       const response=await context.request.get(current.href,{maxRedirects:0,timeout:15000});
       if(response.status()===200){
         assert.ok(hop>0,'Legacy redirect not applied: '+rule.source);
         assert.ok(sameRoute(current.href,destination.href),'Wrong legacy redirect destination: '+rule.source);
         assert.equal(ownerOf(await response.text()),owner,'Wrong legacy redirect page owner: '+rule.source);
         break;
       }
       assert.ok([301,302,307,308].includes(response.status())&&hop<2,'Legacy redirect failed: '+rule.source);
       const location=response.headers()['location'];assert.ok(location,'Missing legacy redirect location');
       const next=new URL(location,current);assert.equal(next.origin,url.origin,'External legacy redirect: '+rule.source);
       assert.ok(sameRoute(next.href,destination.href)||sameRoute(next.href,new URL(canonicalPath(rule.source),url).href),'Wrong intermediate legacy redirect: '+rule.source);
       current=next;
     }
   }
   console.log('Hosted legacy redirect contract: '+config.redirects.length+' configured aliases verified');
 }
 for(const asset of entryAssets){
   const response=await context.request.get(new URL(asset,url).href,{maxRedirects:0,timeout:15000});
   assert.equal(response.status(),200,'Unavailable compiled script: '+asset);
   assert.match(response.headers()['content-type']??'',/(?:java|ecma)script/i,'Non-JavaScript entry asset: '+asset);
   assert.ok((await response.body()).length>0,'Empty entry script: '+asset);
 }
 console.log('Real Chromium network route matrix: 56/56 exact source page owners and '+entryAssets.size+' reachable nonempty compiled entry scripts on '+url.origin);
 const visit=async(path,selector)=>{const result=await page.goto(new URL(path,url).href,{waitUntil:'domcontentloaded',timeout:30000});assert.ok(result?.ok(),'Navigation failed: '+path);assert.equal(new URL(page.url()).origin,url.origin,'Unexpected external navigation: '+path);await page.locator(selector).waitFor({state:'visible',timeout:30000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Horizontal overflow: '+path);};
 // Guest solo Switchback: exercise the real Classic entry, not a direct test fixture.
 await visit('/portal-dash.html','.pd-switchback');
 const switchback=page.getByRole('link',{name:'Play 3D Switchback'});
 assert.equal(await switchback.count(),1);
 assert.ok(sameRoute(await switchback.getAttribute('href'),'/arcade/portal-dash-switchback.html'));
 await switchback.click();
 await page.locator('#game[data-release="switchback"][data-course="switchback"]').waitFor({state:'visible',timeout:15000});
 assert.ok(sameRoute(page.url(),'/arcade/portal-dash-switchback.html'),'Switchback link left the intended route');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Switchback overflows phone viewport');
 assert.ok(await page.locator('#view canvas').count()===1,'Switchback renderer did not mount');
 assert.ok(sameRoute(await page.getByRole('link',{name:'Back to Portal Dash'}).getAttribute('href'),'/portal-dash.html'));
 await page.getByRole('button',{name:'Start Switchback Run'}).tap();
 // Read the live cue each animation frame and tap the actual hit target.
 // Locator.tap's stability/retry polling can spend most of the 820ms turn
 // window waiting for two animation frames *after* the cue has appeared.
 const rightTap=await page.waitForFunction(()=>{
   const cue=document.querySelector('#relic-alert'),call=document.querySelector('#relic-call'),right=document.querySelector('#right');
   if(cue?.textContent!=='TURN NOW: RIGHT'||!call||call.hidden||call.dataset.now!=='true'||!right||right.disabled)return false;
   const hint=cue.getBoundingClientRect(),r=right.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   if(hint.width<=0||hint.height<=0||getComputedStyle(cue).visibility!=='visible'||hint.top<0||hint.bottom>innerHeight)return false;
   return r.width>=44&&r.height>=44&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&document.elementFromPoint(x,y)?.closest('#right')===right?{x,y}:false;
 },null,{timeout:20000,polling:'raf'});
 const point=await rightTap.jsonValue();await rightTap.dispose();
 await page.touchscreen.tap(point.x,point.y);
 await page.getByText('CORNER CLEARED',{exact:true}).waitFor({state:'visible',timeout:3000});
 await page.getByRole('button',{name:'Pause',exact:true}).tap();
 await page.getByRole('heading',{name:'Flight paused'}).waitFor({state:'visible',timeout:3000});
 console.log('PORTAL_SWITCHBACK_PASS: classic entry, phone layout, turn, pause and classic return on exact build.');

 await visit('/','.rb-home h1');
 assert.equal(await page.locator('.rb-home').count(),1,'Duplicate Home mount');
 const verifyGateway=async()=>{
   const painted=await page.locator('.rb-home__bg').evaluate(async el=>{
     const style=getComputedStyle(el),rect=el.getBoundingClientRect();
     const src=style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
     if(!src || style.visibility!=='visible'||Number(style.opacity)===0||rect.width<280||rect.height<180)return false;
     const img=new Image();img.src=src;await img.decode();
     return img.naturalWidth>1000 && new URL(img.src).pathname.startsWith('/images/brand/gateway/');
   });
   assert.ok(painted,'Home gateway must paint on its visible art layer');
 };
 await verifyGateway();
 if(local && process.env.RB_VISUAL_DIR){
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:process.env.RB_VISUAL_DIR+'/home-phone.png',scale:'css',animations:'disabled'});
   await page.setViewportSize({width:1440,height:900});
   await verifyGateway();
   await page.screenshot({path:process.env.RB_VISUAL_DIR+'/home-wide.png',scale:'css',animations:'disabled'});
   await page.setViewportSize({width:390,height:844});
 }
 await page.locator('.rb-home__enter').click();
 await page.locator('#authForm').waitFor({state:'visible'});
 if(local && process.env.RB_VISUAL_DIR){
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:process.env.RB_VISUAL_DIR+'/tap-in.png',scale:'css',animations:'disabled',fullPage:true});
 }
 assert.ok(sameRoute(new URL(page.url()).searchParams.get('next'),'/portal.html'),'Home lost Portal return route');
 // Switch modes without creating accounts or sending any recovery email.
 const signInTab=page.getByRole('tab',{name:'SIGN IN',exact:true});
 const signUpTab=page.getByRole('tab',{name:'CREATE RICH ID',exact:true});
 await signUpTab.click();
 assert.equal(await signUpTab.getAttribute('aria-selected'),'true');
 assert.equal(await page.locator('#displayName').isVisible(),true);
 assert.equal(await page.locator('#password').getAttribute('autocomplete'),'new-password');
 assert.equal(await page.locator('#recoverButton').isVisible(),false);
 assert.equal(await page.locator('#rbResumeSession').isVisible(),false);
 await signUpTab.press('ArrowLeft');
 assert.equal(await signInTab.getAttribute('aria-selected'),'true');
 assert.equal(await page.locator('#displayName').isVisible(),false);
 assert.equal(await page.locator('#password').getAttribute('autocomplete'),'current-password');
 await page.locator('#recoverButton').click();
 assert.match(await page.locator('#authStatus').textContent(),/Enter a valid email/);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'email');
 assert.ok(sameRoute(new URL(page.url()).searchParams.get('next'),'/portal.html'),'Mode switching changed the return route');
 console.log('TAP_IN_MODES_PASS: Home handoff, distinct sign-in/signup, keyboard switching and local recovery validation.');

 await visit('/','.rb-home h1');
 const art=await page.evaluate(async()=>{const home=document.querySelector('.rb-home');const css=getComputedStyle(home).getPropertyValue('--rb-universe-art');const source=css.match(/url\(["']?([^"')]+)["']?\)/)?.[1];if(!source)return null;const image=new Image();image.src=source;await image.decode();return {source,width:image.naturalWidth,height:image.naturalHeight};});assert.ok(art&&art.width===1080&&art.height>650&&art.source.includes('rb-universe-mobile.webp'),'Mobile artwork missing or wrong variant');
 if(!authRequired){
   await visit('/gallery.html#originals','#originals[open] .rb-prints');
   assert.equal(await page.locator('.rb-prints button').count(),17);
   const files=await page.locator('.rb-prints img').evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{img.loading='eager';await img.decode();return img.currentSrc;})));
   assert.equal(new Set(files).size,17);
   await page.locator('.rb-prints button').first().click();
   await page.locator('#rb-print[open] img').evaluate(i=>i.decode());
   await page.locator('#rb-print div button:last-child').click();
   assert.equal(await page.locator('#rb-caption').textContent(),'Arcade City');
   await page.locator('#rb-print img').evaluate(i=>i.decode());
   if(local&&process.env.RB_VISUAL_DIR)await page.screenshot({path:process.env.RB_VISUAL_DIR+'/arcade.png',scale:'css'});
   await page.locator('#rb-print form button').click();
   await page.locator('#rb-print').waitFor({state:'hidden'});
   if(local&&process.env.RB_VISUAL_DIR)await page.screenshot({path:process.env.RB_VISUAL_DIR+'/originals.png',scale:'css'});
   console.log('GALLERY_ORIGINALS_PASS: 17 unique images decoded, open, advance, close');
 }
 await visit('/on-the-go-dash.html','#app');
 assert.equal(await page.locator('#online').isDisabled(),true,'Guest cannot enable provider GPS');
 assert.equal(await page.locator('button:has-text("Booking unavailable")').isDisabled(),true,'Unverified booking must remain disabled');
 await visit('/rb-secret-door.html','#app h1');
 assert.equal(await page.locator('#app h1').textContent(),'Rich Bizness Worlds','World index must be useful without a room query');
 assert.equal(await page.locator('#app article').count(),4,'Missing standalone world destinations');
 assert.ok(await page.locator('a[href="/creator-dimensions.html"]').count(),'World directory lost Creator Secret Door');
 for(const room of ['businesses','movie-room','on-the-go-dash','private-worlds','womens-academy']){
  const path='/rb-secret-door.html?room='+room;
  await visit(path,'#app h1');
  const tap=page.locator('a[href^="/tap-in.html?next="]');
  await tap.waitFor({state:'visible',timeout:20000});
  const destination=new URL(await tap.getAttribute('href'),url);
  assert.ok(sameRoute(destination.searchParams.get('next'),path),'World lost its Rich ID return path: '+room);
  assert.equal(await page.locator('#organization-workspace').count(),0,'Guest must never see organization registration');
  assert.equal(await page.locator('#app input[type="search"]').count(),0,'Guest must not see member directory controls');
 }
 await visit('/creator-dimensions.html','#authForm');
 assert.ok(sameRoute(new URL(page.url()).pathname,'/tap-in.html'),'Creator Secret Door must require Rich ID');
 assert.ok(sameRoute(new URL(page.url()).searchParams.get('next'),'/creator-dimensions.html'),'Creator Secret Door lost return route');
 assert.equal(await page.locator('[data-enter], [data-request]').count(),0,'Guest must not access paid dimension controls');
 // Cross-section new-user regressions: compiled, real Chromium, no fake login.
 await visit('/search.html','#searchInput');
 assert.equal(await page.locator('#searchInput').getAttribute('maxlength'),'100','Search query size constraint missing');
 assert.equal(await page.locator('#searchInput').count(),1,'Duplicate Search input');
 assert.equal(await page.locator('#searchForm').count(),1,'Duplicate Search form');
 assert.equal(await page.locator('#rbAdminSecretDoor').count(),0,'Guest must not see Admin Secret Door');
 for(const path of ['/rb-secret-door.html','/creator-dimensions.html','/on-the-go-dash.html'])assert.equal(await page.locator('nav[aria-label="Universe destinations"] a[href="'+path+'"]').count(),1,'Missing discovery destination: '+path);
 await page.locator('#rb-omni-mini').waitFor({state:'attached',timeout:15000});
 assert.ok(await page.locator('#rb-omni-mini').locator('a[href="/avatar-characters.html"]').count(),'Search Mini Omni must link to the canonical Avatar Studio');
 assert.ok(await page.locator('#rb-omni-mini').locator('a[href="/portal.html"]').count(),'Search Mini Omni must link to the canonical Portal');
 await visit('/feed.html','#postBody');
 assert.equal(await page.locator('#postBody').isDisabled(),true,'Guest must not post as a Rich ID');
 assert.equal(await page.locator('#feedModalForm input').isDisabled(),true,'Guest must not comment as a Rich ID');
 await page.locator('#rb-omni-mini').waitFor({state:'attached',timeout:15000});
 assert.ok(await page.locator('#rb-omni-mini').locator('a[href="/profile.html"]').count(),'Feed Mini Omni missing Profile');
 for(const privateRoute of ['/profile.html','/edit-profile.html','/settings.html','/admin.html','/messages.html','/notifications.html','/avatar-characters.html','/avatar.html']){
  await visit(privateRoute,'#authForm');
  const redirect=new URL(page.url());
  assert.ok(sameRoute(redirect.pathname,'/tap-in.html'),'Protected guest route did not reach Tap In: '+privateRoute);
  assert.ok(sameRoute(redirect.searchParams.get('next'),privateRoute),'Sign-in return path lost: '+privateRoute);
 }
 await visit('/tap-in.html','#authForm');
 assert.equal(await page.locator('.auth-shell').count(),1,'Duplicate access shell');
 assert.equal(await page.locator('.auth-card').count(),1,'Duplicate access card');
 assert.equal(await page.locator('.auth-release-label').textContent(),'Access design · Nexus 2');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--rb-beyond-cinematic').trim()),'','Global cinematic overlay must not style Tap In');
 await page.locator('.auth-support summary').click();
 assert.equal(await page.locator('.auth-support').getAttribute('open'),'');
 await page.locator('.auth-support summary').click();
 await visit('/portal.html','#authForm');assert.match(new URL(page.url()).pathname,/tap-in/,'Private Portal must require a session');
 console.log('Real Chromium '+(local?'local compiled':'hosted')+' public smoke: exact commit, Home artwork decoded, Tap In, private Portal redirect, 390px viewport');
 if(process.env.RB_REQUIRE_AUTH==='1'&&process.env.RB_BROWSER_EMAIL&&process.env.RB_BROWSER_PASSWORD){
  // Never emit credentials, tokens, screenshots of private data, or browser state.
  await page.locator('#email').fill(process.env.RB_BROWSER_EMAIL);
  await page.locator('#password').fill(process.env.RB_BROWSER_PASSWORD);
  const inputMatches=await page.locator('#authForm').evaluate((form,expected)=>form.querySelector('#email').value===expected.email&&form.querySelector('#password').value===expected.password,{email:process.env.RB_BROWSER_EMAIL,password:process.env.RB_BROWSER_PASSWORD});
  assert.ok(inputMatches,'AUTH_INPUT_MISMATCH: browser input changed supplied credentials');
  assert.ok(await page.locator('#authForm').evaluate(form=>form.checkValidity()),'AUTH_INPUT_INVALID: browser form validation failed');
  const passwordResponse=page.waitForResponse(response=>{const target=new URL(response.url());return target.origin===authOrigin&&target.pathname==='/auth/v1/token'&&target.searchParams.get('grant_type')==='password'&&response.request().method()==='POST';},{timeout:20000}).catch(()=>null);
  await page.locator('#submitButton').click();
  const response=await passwordResponse;
  if(!response)throw Error('AUTH_REQUEST_MISSING: no password response from authoritative Supabase project');
  if(!response.ok()){
    let code='unclassified';
    try{const body=await response.json();if(['invalid_credentials','email_not_confirmed','user_banned','over_request_rate_limit','validation_failed'].includes(body.error_code??body.code))code=body.error_code??body.code;}catch{}
    throw Error('AUTH_REJECTED: HTTP '+response.status()+'; category '+code+'; Portal rendering not attempted.');
  }
  console.log('AUTH_ACCEPTED: password response succeeded; verifying actual Portal rendering');
  await page.locator('.portal-command').waitFor({state:'visible',timeout:45000});
  assert.equal(await page.locator('.portal-route-layer a').count(),8);
  await page.waitForFunction(()=>document.querySelector('#rbPortalStatus')?.textContent?.startsWith('Synced'),{},{timeout:30000});
  assert.ok(await page.evaluate(()=>{const c=document.querySelector('#portalMotionCanvas');return c instanceof HTMLCanvasElement&&c.width>0&&c.height>0&&c.width*c.height<=900000;}),'Portal canvas budget or mount failed');
  assert.ok(await page.locator('.pc-actions a[href="/avatar-characters.html"]').count(),'Missing Avatar Studio access');
  await visit('/avatar-characters.html','#app[data-page-mounted="true"]');
  assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),'Reduced-motion browser contract lost');
  await page.locator('#app[data-rb-studio-identity="loaded"]').waitFor({state:'visible',timeout:30000});
  const editLook=page.locator('#acEdit');
  await editLook.waitFor({state:'visible'});
  assert.equal(await editLook.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#acWorkspace').isVisible(),false);
  const fullHeight=await page.locator('#acViewport').evaluate(el=>el.getBoundingClientRect().height);
  await editLook.click();
  assert.equal(await page.locator('#acWorkspace').isVisible(),true);
  assert.equal(await page.locator('[data-workspace]').count(),6);
  assert.equal(await page.locator('[data-workspace]:visible').count(),3);
  await page.locator('#acToolsToggle').click();
  assert.equal(await page.locator('[data-workspace]:visible').count(),6);
  for(const key of ['collections','motion','quality','business','world','appearance']){
    await page.locator('[data-workspace="'+key+'"]').click();
    assert.equal(await page.locator('[data-workspace-panel]:visible').count(),1);
    assert.equal(await page.locator('[data-workspace-panel]:visible').getAttribute('data-workspace-panel'),key);
  }
  await page.locator('[data-workspace="quality"]').click();
  await page.locator('#acToolsToggle').click();
  assert.equal(await page.locator('[data-workspace]:visible').count(),3);
  assert.equal(await page.locator('[data-workspace-panel]:visible').getAttribute('data-workspace-panel'),'appearance');
  await page.locator('#acTabAppearance').press('ArrowRight');
  assert.equal(await page.locator('[data-workspace-panel]:visible').getAttribute('data-workspace-panel'),'collections');
  assert.ok(await page.locator('#acViewport').evaluate(el=>el.getBoundingClientRect().height)<fullHeight);
  await editLook.click();
  assert.equal(await page.locator('#acWorkspace').isVisible(),false);
  console.log('STUDIO_FOCUS_PASS: six workspaces, one editor, larger full view');
  const enable3d=page.locator('#acStartGraphics');
  await enable3d.waitFor({state:'visible',timeout:20000});
  await enable3d.click();
  await page.locator('#characterCanvas').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{const c=document.querySelector('#characterCanvas');return c instanceof HTMLCanvasElement&&c.dataset.rbAssetState==='ready'&&c.dataset.rbRenderState==='frame-rendered';},{},{timeout:90000});
  assert.equal(await page.locator('#acConfigPreview').isVisible(),false);
  const frame=await page.locator('#characterCanvas').evaluate(c=>{const n=navigator;const constrained=n.connection?.saveData===true||(typeof n.deviceMemory==='number'&&n.deviceMemory>0&&n.deviceMemory<=2)||(n.hardwareConcurrency>0&&n.hardwareConcurrency<=4);return {pixels:c.width*c.height,reported:Number(c.dataset.rbRenderPixels),tier:c.dataset.rbDeviceTier,constrained,width:c.width,height:c.height};});
  assert.equal(frame.tier,frame.constrained?'constrained':'mobile-adaptive','Studio device tier mismatch');
  assert.ok(frame.pixels>0&&frame.pixels===frame.reported&&frame.pixels<=(frame.constrained?300000:560000)&&Math.max(frame.width,frame.height)<=(frame.constrained?640:1080),'Avatar Studio adaptive mobile canvas budget failed');
  console.log('AUTH_STUDIO_PASS: Rich ID loaded, manual 3D enabled, fitted assets ready, actual character frame and adaptive mobile budget verified');
  for(const route of ['/profile.html','/edit-profile.html','/settings.html','/search.html','/feed.html']){
    await visit(route,'#app[data-page-mounted="true"]');
    assert.ok(sameRoute(new URL(page.url()).pathname,route),'Authenticated route redirected');
    const mini=page.locator('#rb-omni-mini');await mini.waitFor({state:'attached'});
    await mini.getByRole('button',{name:'Open Mini Omni Dial'}).click();
    await mini.getByText(/Saved character:|Customize your character/).waitFor({state:'visible',timeout:20000});
  }
  await visit('/creator.html','#creatorTabs .creator-tab:first-child');
  assert.deepEqual(await page.locator('#creatorTabs .creator-tab').evaluateAll(nodes=>nodes.map(node=>node.dataset.lane)),['overview','brand','content','audience','money','dimensions']);
  await page.locator('#creatorTabs [data-lane="brand"]').click();
  await page.locator('#creatorForm').waitFor({state:'visible',timeout:10000});
  const creatorHealth=await page.evaluate(()=>document.querySelector('#creatorStatus')?.textContent==='Studio up to date');
  console.log(creatorHealth?'CREATOR_DATA_PASS':'CREATOR_DATA_PARTIAL');
  await visit('/creator-dimensions.html','.dimension-grid .dimension-card:first-child');
  assert.equal(await page.locator('.dimension-grid .dimension-card').count(),4);
  console.log('CREATOR_DIMENSIONS_PASS');
  await visit('/admin.html','#app[data-page-mounted="true"]');
  if(await page.locator('#adminRole').count()){
    await page.locator('.admin-operator-primary').waitFor({state:'visible'});
    if(await page.locator('.admin-operator-primary').evaluate(node=>node.textContent.includes('Support access'))){
      for(const lane of ['moderation','platform','analytics']){
        await page.locator('.deep-tab[data-lane="'+lane+'"]').click();
        assert.equal(await page.locator('[data-review],[data-flag]').count(),0);
      }
      assert.ok(await page.locator('.deep-stats').evaluateAll(nodes=>nodes.some(n=>n.textContent.includes('PROTECTED'))));
      console.log('ADMIN_SUPPORT_PASS');
    }else console.log('ADMIN_OTHER_ROLE');
  }else{
    assert.ok(await page.locator('#app h1').evaluate(n=>n.textContent==='Restricted'));
    console.log('ADMIN_RESTRICTED');
  }
  await visit('/avatar.html?district=city','#lobbyCanvas');
  const travel=page.locator('.al-guidebook summary');
  assert.equal(await page.locator('.al-districts').isVisible(),false);
  await travel.click();assert.equal(await page.locator('.al-districts').isVisible(),true);
  await travel.click();assert.equal(await page.locator('.al-districts').isVisible(),false);
  await page.locator('#lobbyCanvas').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('#lobbyCanvas')?.dataset.rbRenderState==='frame-rendered',{}, {timeout:90000});
  const city=await page.locator('#lobbyCanvas').evaluate(c=>({parts:Number(c.dataset.rbStaticParts),batches:Number(c.dataset.rbStaticBatches),pixels:c.width*c.height,district:c.dataset.rbDistrict}));
  assert.equal(city.district,'city');assert.ok(city.parts>=30&&city.batches>0&&city.batches<city.parts);
  assert.ok(city.pixels>0&&city.pixels<=560000);
  await page.keyboard.down('w');
  try{await page.waitForFunction(()=>document.querySelector('#lobbyCanvas')?.dataset.rbMoved==='true',{}, {timeout:30000});}
  finally{await page.keyboard.up('w');}
  console.log('LOBBY_MOVEMENT_PASS',city.parts,city.batches,city.pixels);
  console.log('Real Chromium authenticated smoke: Rich ID, Portal snapshot, eight destinations, bounded canvas, character frame');
 }else console.log('Authenticated gate NOT RUN: dedicated test identity not configured.');
 assert.deepEqual(errors,[],'Browser page exceptions');
 await context.close();
 if (local) {
   const {testAcademy} = await import('./browser-academy.mjs');
   await testAcademy(browser,url.origin);
 }
}finally{await browser.close();}
