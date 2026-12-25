import './test-browser-reduced-motion-ready.mjs';
// Exact compiled entry points, no live backend, desktop Linux browser engines with mobile emulation.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,statSync,readdirSync,readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {GAMES} from '../packages/config/src/games.ts';
import {waitForReducedMotionReady} from './browser-reduced-motion-ready.mjs';
const {chromium,webkit}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
const dist=resolve('apps/web/dist'),types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.glb':'model/gltf-binary','.woff2':'font/woff2'};
const server=createServer((req,res)=>{try{let path=resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname));if(path===dist)path=resolve(dist,'index.html');if(!path.startsWith(dist+sep)||!statSync(path).isFile())throw Error('missing');res.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream'});createReadStream(path).pipe(res);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const entries=readdirSync('apps/web').filter(f=>f.endsWith('.html')).sort();
const protectedPages=new Set(['home','portal','tap-in']);let admittedTransitions=0;for(const file of entries){const source=readFileSync(resolve('apps/web',file),'utf8'),owner=source.match(/<body\b[^>]*\bdata-page=["']([^"']+)["']/i)?.[1],built=readFileSync(resolve(dist,file),'utf8');const opted=built.includes('data-rb-section-transition="v1"');assert.equal(opted,!protectedPages.has(owner),'transition scope: '+file);if(opted)admittedTransitions++;}assert.equal(admittedTransitions,53);console.log('Section transition build coverage: 53 unlocked entries, 3 protected entries excluded.');
assert.equal(entries.length,56);
const games=new Set(GAMES.map(g=>g.slug+'.html'));
const privatePages=new Set(['portal','meta','creator','creator-dimensions','admin','edit-profile','settings','notifications','messages','upload','avatar','avatar-characters']);
const sizes=[{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:430,height:932},{width:844,height:390},{width:768,height:1024},{width:1024,height:768}];
const results=[];
const record=result=>{results.push(result);console.log('Device matrix route '+JSON.stringify(result));};
try{
 for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
  const browser=await engine.launch(name==='chromium'?{headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{headless:true});
  try{
   for(let offset=0;offset<entries.length;offset+=4)await Promise.all(entries.slice(offset,offset+4).map(async file=>{
    const context=await browser.newContext({viewport:sizes[0],deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const errors=[];let p;let phase='setup',viewport=null,checked=0;try{
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      p=await context.newPage();
      const guestCalls=[];
      p.on('request',r=>{if(/\/rpc\/rb_(music|feed|radio|podcast)_(action|snapshot)$/.test(new URL(r.url()).pathname))guestCalls.push(new URL(r.url()).pathname);});p.on('pageerror',e=>errors.push(e.message.slice(0,180)));
      const owner=readFileSync(resolve('apps/web',file),'utf8').match(/<body\b[^>]*\bdata-page=["']([^"']+)["']/i)?.[1];
      phase='navigation';
      const response=await p.goto(origin+'/'+file,{waitUntil:'domcontentloaded',timeout:20000});assert.ok(response?.ok(),'entry unavailable');
      phase='route readiness';
      if(owner==='profile'){
       // An anonymous visit to /profile.html without an ID intentionally enters Rich ID.
       await p.locator('#authForm').waitFor({state:'visible',timeout:18000});
       const redirected=new URL(p.url());assert.equal(redirected.pathname,'/tap-in.html');assert.equal(redirected.searchParams.get('next'),'/profile.html');assert.equal(await p.locator('body').getAttribute('data-rb-section-transition'),null,'protected Rich ID acquired transition layer');
      }else if(privatePages.has(owner))await p.locator('#authForm').waitFor({state:'visible',timeout:18000});
      else if(games.has(file))await p.locator('#app h1').first().waitFor({state:'visible',timeout:18000});
      else await p.locator('#app').waitFor({state:'visible',timeout:18000});
      if(!games.has(file))await p.waitForFunction(()=>document.querySelector('#app')?.childElementCount>0,{},{timeout:18000});
      if(owner!=='profile'&&!privatePages.has(owner)&&!protectedPages.has(owner)){
       // Read the same DOM state directly from the Node runner. Background
       // WebKit pages can throttle even interval-based page-side polling.
       // Keep the original 5-second deadline and exact overlay assertion.
       try{
        await waitForReducedMotionReady(p,5000);
       }catch(error){
        const state=await p.evaluate(()=>({transition:document.body.dataset.rbTransitionState??null,admitted:document.body.dataset.rbSectionTransition??null,owner:document.body.dataset.page,gameOwner:document.querySelector('#app')?.getAttribute('data-game-owner'),children:document.querySelector('#app')?.childElementCount,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,visibility:document.visibilityState,ready:document.readyState,overlays:document.querySelectorAll('.rb-section-reveal').length})).catch(()=>null);
        throw new Error('Reduced-motion readiness: '+JSON.stringify(state)+'; '+error.message,{cause:error});
       }
       assert.equal(await p.locator('.rb-section-reveal').count(),0,'reduced-motion overlay unexpectedly mounted');
      }
      if(['music','radio','podcast'].includes(owner)){
        const gate=p.locator('.rb-listen-in');await gate.waitFor({state:'visible'});
        const destination=new URL(await gate.getAttribute('href'),origin);
        assert.equal(destination.pathname,'/tap-in.html');assert.equal(destination.searchParams.get('next'),'/'+file);
        await p.locator('.rb-listen img').evaluate(img=>img.decode());
        assert.equal(await p.locator('.rb-listen nav a[aria-current]').count(),1);
      }
      if(owner==='rich-chess'){
        await p.locator('.rc-piece svg').first().waitFor({state:'attached'});
        assert.equal(await p.locator('.rc-piece svg').count(),32);
        assert.equal(await p.locator('.rc-square[aria-label]').count(),64);
      }
      phase='viewport layout';
      for(const size of sizes){
       viewport=size;
       await p.setViewportSize(size);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
       const bounds=await p.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,appWidth:document.querySelector('#app')?.getBoundingClientRect().width??0,children:document.querySelector('#app')?.childElementCount??0}));
       assert.ok(bounds.children>0&&bounds.appWidth>0,'blank application');
       assert.ok(bounds.overflow<=2,'overflow at '+size.width+'x'+size.height+': '+JSON.stringify(bounds));
       if(name==='chromium'&&size.width===390&&['gallery','sports','store','music','podcast','radio','rich-chess','watch','live','gaming','feed','secret-world'].includes(owner)){
         if(owner==='live')assert.equal(await p.locator('.live-network-rail,#rbLiveNetworkBridge').count(),1);
         await p.evaluate(()=>document.fonts.ready);
         await p.screenshot({path:resolve(process.env.RUNNER_TEMP??'tmp','district-renders',owner+'.png'),animations:'disabled',timeout:12000});
       }
       checked++;
      }
      if(['music','radio','podcast','feed'].includes(owner))assert.deepEqual(guestCalls,[],'Guest attempted member-only RPC');
      phase='public profile verification';
      if(owner==='profile'){
       // Test public identity-addressed Profile separately, with the isolated backend blocked.
       await p.goto(origin+'/profile.html?id=22222222-2222-4222-8222-222222222222',{waitUntil:'domcontentloaded',timeout:20000});
       await p.waitForFunction(()=>document.body.dataset.page==='profile'&&document.body.dataset.rbTransitionState==='skipped'&&document.querySelector('#app')?.childElementCount>0,{},{timeout:20000});
       assert.equal(new URL(p.url()).pathname,'/profile.html');assert.equal(await p.locator('.rb-section-reveal').count(),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
      }
      phase='uncaught exceptions';
      assert.deepEqual(errors,[],'uncaught page errors');
      record({engine:name,file,passed:true,viewports:checked});
    }catch(e){record({engine:name,file,passed:false,phase,viewport,viewports:checked,error:String(e.message).slice(0,900),errors});}finally{await context.close();}
   }));
   const normal=await browser.newContext({viewport:sizes[2],isMobile:true,hasTouch:true,reducedMotion:'no-preference'});try{await normal.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());const p=await normal.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>{window.rbTransitionEvidence=[];document.addEventListener('animationstart',event=>{const el=event.target;if(!(el instanceof Element)||!el.classList.contains('rb-section-reveal'))return;const s=getComputedStyle(el);window.rbTransitionEvidence.push({pointer:s.pointerEvents,animation:event.animationName,appVisible:!!document.querySelector('#app')?.getBoundingClientRect().width});},true);});for(const [i,file] of ['feed.html','rich-chess.html','on-the-go-dash.html'].entries()){if(i===0)await p.goto(origin+'/'+file);else{await p.evaluate(target=>{const a=document.createElement('a');a.id='rbTransitionTestLink';a.href='/'+target;a.textContent='Transition fixture link';a.style.cssText='position:fixed;top:0;left:0;z-index:10000;background:white;color:black;padding:8px';document.body.append(a);},file);await Promise.all([p.waitForURL(origin+'/'+file),p.locator('#rbTransitionTestLink').click()]);}await p.waitForFunction(()=>['complete','skipped'].includes(document.body.dataset.rbTransitionState??''),{},{timeout:18000});assert.equal(await p.locator('body').getAttribute('data-rb-transition-rendered'),'true','transition animation never started: '+file);const evidence=await p.evaluate(()=>window.rbTransitionEvidence);assert.ok(evidence.some(e=>e.pointer==='none'&&e.animation==='rb-section-arrival'&&e.appVisible),'transition effect was not rendered: '+file);assert.equal(await p.locator('.rb-section-reveal').count(),0);assert.equal(await p.locator('#app').isVisible(),true);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'transition caused horizontal overflow');}assert.deepEqual(errors,[]);console.log('Actual '+name+' section transitions PASS: feed, standalone game and dashboard; nonblocking effect and cleanup.');}finally{await normal.close();}
  }finally{await browser.close();}
 }
 const checkedViewports=results.reduce((sum,result)=>sum+result.viewports,0);
 console.log('Cross-engine viewport assertions completed: '+checkedViewports+'/'+(entries.length*2*sizes.length));
 console.log('Cross-engine mobile matrix: '+results.filter(r=>r.passed).length+'/'+(entries.length*2)+' entry-engine combinations, '+sizes.length+' viewport sizes each (guest/isolated only)');
 assert.equal(results.filter(r=>r.passed).length,entries.length*2,'device compatibility regression');
 assert.equal(checkedViewports,entries.length*2*sizes.length,'viewport assertion coverage regression');
}finally{await new Promise(r=>server.close(r));}
