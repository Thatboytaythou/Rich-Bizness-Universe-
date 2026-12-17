// Isolated real-browser component verification. No session, credentials, database, or deployed test route.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {chromium}=require('playwright'),ts=require('typescript');
const root='apps/web/src/pages/portal/';
const files={'/shell':root+'portal.shell.ts','/portal.dial':root+'portal.dial.ts','/motion':root+'portal.motion.ts','/cinematic-energy':root+'cinematic-energy.ts','/portal.projection':root+'portal.projection.ts','/core/experience/render-scheduler':'apps/web/src/core/experience/render-scheduler.ts','/routes':'packages/config/src/routes.ts','/games.ts':'packages/config/src/games.ts','/route-registry.ts':'packages/config/src/route-registry.ts'};
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/portal.css"></head><body data-page="portal"><div id="app"></div><script type="module" src="/fixture"></script></body></html>';
const fixture="import {renderPortalShell,bindPortalDestinations} from '/shell';import {mountPortalMotion} from '/motion';const app=document.querySelector('#app');renderPortalShell(app);const life=new AbortController();bindPortalDestinations(app,life,()=>true);const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;app.querySelector('.portal-command').dataset.motion=reduced?'reduced':'full';const cleanup=mountPortalMotion({reduced});window.rbFixtureCleanup=()=>{life.abort();cleanup();};";
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;let type='text/javascript',body;if(p==='/'){type='text/html';body=html;}else if(p==='/fixture')body=fixture;else if(p==='/portal.css'){type='text/css';body=readFileSync(root+'portal.command.css');}else if(p==='/images/brand/portal-command-city.svg'){type='image/svg+xml';body=readFileSync('apps/web/public'+p);}else if(/^\/images\/brand\/rb-universe-(mobile|hd|4k)\.webp$/.test(p)){type='image/webp';body=readFileSync('apps/web/public'+p);}else if(files[p]){body=ts.transpileModule(readFileSync(files[p],'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replaceAll("'@rb/config/routes'","'/routes'").replaceAll('"@rb/config/routes"','"/routes"');}else {res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(500);res.end('fixture error');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{browser=await chromium.launch({headless:true,...(process.env.RB_BROWSER_EXECUTABLE?{executablePath:process.env.RB_BROWSER_EXECUTABLE}:{}),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [width,height,motion] of [[320,700,'reduce'],[390,844,'no-preference'],[430,932,'reduce'],[820,900,'no-preference'],[1440,900,'no-preference'],[1920,1080,'no-preference']]){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:3,reducedMotion:motion,hasTouch:width<600,isMobile:width<600});
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&r.request().resourceType()==='script')errors.push('Module HTTP '+r.status()+' '+new URL(r.url()).pathname);});
 await page.goto(origin);try{await page.waitForSelector('.portal-world[data-rb-canvas-state="painted"]',{timeout:10000});}catch(error){throw new Error('Portal fixture '+width+'px '+motion+'; module/page errors: '+JSON.stringify(errors)+'; '+error.message,{cause:error});}
 if(motion==='no-preference')assert.equal(await page.locator('.portal-world').getAttribute('data-rb-gpu-state'),'painted','GPU energy layer did not render');
 const layout=await page.evaluate(()=>{const world=document.querySelector('.portal-world'),r=world.getBoundingClientRect(),c=document.querySelector('canvas'),nodes=[...document.querySelectorAll('.portal-route-layer a')];const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let painted=false;for(let i=3;i<pixels.length;i+=4){if(pixels[i]>0){painted=true;break;}}return {square:Math.abs(r.width-r.height)<2,overflow:document.documentElement.scrollWidth>innerWidth+2,painted,pixels:c.width*c.height,nodes:nodes.map(n=>{const q=n.getBoundingClientRect();return {href:n.getAttribute('href'),fits:q.left>=r.left-1&&q.right<=r.right+1&&q.top>=r.top-1&&q.bottom<=r.bottom+1,target:q.width>=44&&q.height>=44};})};});
 const image=await page.evaluate(async()=>{const raw=getComputedStyle(document.querySelector('.portal-command')).getPropertyValue('--rb-universe-art');const src=raw.match(/url\(["']?([^"')]+)["']?\)/)?.[1];if(!src)return 0;const art=new Image();art.src=src;await art.decode();return art.naturalWidth;});assert.equal(image,width<=600?1080:width>=1601?3840:1920,'Portal artwork variant');
 if(process.env.RB_VISUAL_DIR && (width===390||width===1440)){
   await page.screenshot({path:process.env.RB_VISUAL_DIR+'/portal-'+width+'.png',scale:'css',animations:'disabled'});
 }
 assert.ok(layout.square,'Non-square Portal '+width);assert.equal(layout.overflow,false);assert.ok(layout.painted);assert.ok(layout.pixels<=(width<=860?900000:1800000));assert.equal(layout.nodes.length,8);assert.equal(new Set(layout.nodes.map(n=>n.href)).size,8);assert.ok(layout.nodes.every(n=>n.fits&&n.target),'Clipped/undersized navigation at '+width);
 await page.locator('.portal-route-layer [data-portal-focus="gaming"]').focus();assert.equal(await page.locator('#rbPortalSelectedTitle').textContent(),'Gaming');assert.equal(await page.locator('#rbPortalSelectedLink').getAttribute('href'),'/gaming.html');assert.equal(await page.locator('.portal-world').getAttribute('data-destination'),'gaming');
 await page.locator('#rbPortalPreviewSelect').selectOption('music');assert.equal(await page.locator('#rbPortalSelectedTitle').textContent(),'Music');assert.equal(await page.locator('#rbPortalSelectedLink').getAttribute('href'),'/music.html');assert.equal(await page.locator('.portal-world').getAttribute('data-destination'),'music');
 const directory=page.locator('.pc-directory'),tiles=directory.locator('[data-directory-link]');
 const expected=['/avatar-characters.html','/avatar.html','/meta.html','/profile.html','/settings.html','/live.html','/music.html','/gaming.html','/watch.html','/podcast.html','/radio.html','/sports.html','/creator.html','/creator-dimensions.html','/feed.html','/upload.html','/gallery.html','/store.html'];
 const links=await tiles.evaluateAll(items=>items.map(a=>a.getAttribute('href')));
 assert.deepEqual(links,expected,'Every original section has one tile in the directory');
 assert.equal(new Set(links).size,18,'No repeated Upload or Sports tiles');
 const directoryBounds=await tiles.evaluateAll(items=>items.every(a=>{const r=a.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=window.innerWidth+1}));
 assert.ok(directoryBounds,'Directory tile clipped or touch target too small');
 await directory.locator('[data-directory-filter="entertainment"]').click();
 assert.equal(await directory.locator('[data-directory-link]:visible').count(),7);
 assert.equal(await directory.locator('[data-directory-filter="entertainment"]').getAttribute('aria-pressed'),'true');
 await directory.locator('input[type=search]').fill('wardrobe');
 assert.ok(await directory.locator('#rbDirectoryEmpty').isVisible(),'Category and search must compose');
 await directory.getByRole('button',{name:'Clear filters'}).click();
 assert.equal(await directory.locator('[data-directory-link]:visible').count(),18);
 await directory.locator('input[type=search]').fill('wardrobe face');
 assert.deepEqual(await directory.locator('[data-directory-link]:visible').evaluateAll(items=>items.map(a=>a.getAttribute('href'))),['/avatar-characters.html']);
 await directory.locator('[data-directory-link]:visible').press('Enter');
 await page.waitForURL(origin+'/avatar-characters.html');
 await page.goBack();
 await page.waitForSelector('.portal-world[data-rb-canvas-state="painted"]');
 if(process.env.RB_VISUAL_DIR&&width===390){await directory.screenshot({path:process.env.RB_VISUAL_DIR+'/portal-directory-390.png',scale:'css',animations:'disabled'});}
 if(width===390){
   const stage=page.locator('.portal-world');
   await stage.scrollIntoViewIfNeeded();
   const box=await stage.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,radius=box.width*.38;
   const point=degrees=>({x:cx+Math.cos(degrees*Math.PI/180)*radius,y:cy+Math.sin(degrees*Math.PI/180)*radius});
   // An actual touch sequence starts on a route and transfers capture to the wheel.
   const cdp=await context.newCDPSession(page);
   const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
   await touch('touchStart',[point(-100)]);
   for(const deg of [-94,-84,-72,-58])await touch('touchMove',[point(deg)]);
   await touch('touchEnd',[]);
   assert.equal(await stage.evaluate(el=>el.style.getPropertyValue('--dial-angle')),'45deg');
   assert.equal(await stage.getAttribute('data-dial-detent'),'7');
   assert.equal(await page.locator('#rbPortalSelectedTitle').textContent(),'Gallery');
   assert.equal(new URL(page.url()).pathname,'/','a swipe should not follow a route');
   await page.locator('.portal-route-layer [data-portal-focus="gallery"]').press('ArrowLeft');
   assert.equal(await stage.evaluate(el=>el.style.getPropertyValue('--dial-angle')),'0deg');
   assert.equal(await page.locator('#rbPortalSelectedTitle').textContent(),'Live');
 }
 await page.getByRole('link',{name:'Browse directory'}).click();
 assert.equal(new URL(page.url()).hash,'#rbDirectoryTitle');
 await page.evaluate(()=>window.rbFixtureCleanup());assert.equal(await page.locator('.portal-world').getAttribute('data-rb-canvas-state'),'stopped');assert.deepEqual(errors,[]);await context.close();console.log('Real Chromium isolated Portal PASS: '+width+'px, painted canvas, eight dial routes, 18 unique directory tiles, filter/search/navigation and cleanup');
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
