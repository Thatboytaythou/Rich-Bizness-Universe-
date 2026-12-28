import assert from 'node:assert/strict';
import {GLYPHS,stageFor} from '../apps/web/src/pages/games/vault-heist-engine.ts';
export async function testVaultEclipse(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  const tap=s=>p.locator(s).tap({timeout:8000}),saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-vault-unlock-run'))),active=()=>p.locator('#app').getAttribute('data-gameplay-active');
  await p.goto(origin+'/vault-unlock.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();await p.locator('#difficulty').selectOption('1');
  assert.ok(await p.locator('#start').evaluate(el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<innerHeight;}));
  await tap('#start');assert.equal(await active(),'true');if(capture)await capture(p,'entry');
  let crownCheckpoint;for(let round=1;round<=5;round++){
   const st=stageFor(round),pattern=(await p.locator('#sequence').textContent()).split(' · ').map(Number);assert.ok(pattern.length>=4&&pattern.every(n=>n>=1&&n<=16),'live pattern '+round);
   assert.equal(await p.locator('#chapterName').textContent(),st.name);
   assert.ok(await p.locator('#vault').evaluate(el=>{const door=el.querySelector('.vu-door').getBoundingClientRect(),keys=el.querySelector('#grid').getBoundingClientRect();return door.bottom<=keys.top||door.right<=keys.left;}));
   for(const key of pattern)await tap('[data-node="'+(key-1)+'"]');
   const target=Number((await p.locator('#alignment').textContent()).split(' / ')[1]);
   if(round===1){const wheel=p.locator('#door');await wheel.scrollIntoViewIfNeeded();const b=await wheel.boundingBox();await p.mouse.move(b.x+b.width*.25,b.y+b.height*.5);await p.mouse.down();await p.mouse.move(b.x+b.width*.75,b.y+b.height*.5,{steps:4});await p.mouse.up();assert.match(await p.locator('#alignment').textContent(),/^2 \/ /,'direct wheel swipe rotates the virtual ring');}
   const current=Number((await p.locator('#alignment').textContent()).split(' / ')[0]);for(let i=0;i<(target-current+8)%8;i++)await tap('#rotateR');
   if(st.relay){await tap('#submit');assert.match(await p.locator('#feedback').textContent(),st.pulse?/Stabilize/:/glyph relay/);const text=(await p.locator('#relayCode').textContent()).replace(' • REVERSE','').trim();const glyphs=text.split(/\s+/);if(st.reverse)glyphs.reverse();for(const glyph of glyphs)await tap('[data-relay="'+GLYPHS.indexOf(glyph)+'"]');assert.match(await p.locator('#relayProgress').textContent(),/VERIFIED/);}
   if(st.pulse){if(!st.relay){await tap('#submit');assert.match(await p.locator('#feedback').textContent(),/Stabilize/);}await p.locator('#phaseLock').scrollIntoViewIfNeeded();for(let attempt=0;attempt<4;attempt++){await p.waitForFunction(()=>document.querySelector('#pulsePanel')?.dataset.safe==='true',{},{timeout:8000});await tap('#phaseLock');if(await p.locator('#phaseLock').isDisabled())break;}assert.ok(await p.locator('#phaseLock').isDisabled(),'physical timing window must lock');assert.equal(await p.locator('#pulseStatus').textContent(),'ENERGY LOCKED');}
   if(round===2){await tap('#pause');assert.equal(await active(),'false');const f=await saved();await p.waitForTimeout(1300);assert.deepEqual(await saved(),f);await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.deepEqual(await saved(),f,'saved pause frame must survive reload');await tap('#resumeRun');assert.equal(await active(),'true');assert.deepEqual((await saved()).input,f.input);assert.equal((await saved()).pulseDone,true);}
   if(capture&&round>=2)await capture(p,'sector-'+round);if(round===5)crownCheckpoint=await saved();
   await tap('#submit');if(round<5)assert.equal(await p.locator('#round').textContent(),(round+1)+'/5');
  }
  assert.equal(await active(),'false');assert.match(await p.locator('#result').textContent(),/CROWN VAULT CLEARED/);assert.ok(Number(await p.locator('#xp').textContent())>0);assert.equal(await p.evaluate(()=>localStorage.getItem('rb-vault-unlock-run')),null);
  // Recover the actual final sector from the natural run in endless mode.
  await p.addInitScript(f=>{if(sessionStorage.getItem('vault-survival-fixture'))return;sessionStorage.setItem('vault-survival-fixture','1');localStorage.setItem('rb-vault-unlock-run',JSON.stringify({...f,mode:'survival',paused:true}));},crownCheckpoint);await p.reload({waitUntil:'domcontentloaded'});await tap('#resumeRun');await tap('#submit');assert.equal(await p.locator('#round').textContent(),'6/∞');assert.equal(await active(),'true');assert.equal(await p.locator('#chapterName').textContent(),'OBSIDIAN ENTRY');await tap('#abort');
  await p.locator('#mode').selectOption('local');await tap('#start');assert.ok(Number(await p.locator('#time').textContent())<60,'time trial is a different, shorter timer');await tap('#clear');assert.equal(await p.locator('#dial').textContent(),'00');await tap('#abort');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
  console.log('VAULT_ECLIPSE_BROWSER_PASS',width,'five natural sectors, swipe/ring, relay, real timing window, exact pause/reload, endless progression, time trial and mobile geometry');
 }finally{await ctx.close();}
}
export async function testVaultGadgets(browser,origin){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{await p.addInitScript(()=>localStorage.setItem('rb-vault-unlock',JSON.stringify({tokens:20})));await p.goto(origin+'/vault-unlock.html');const tap=s=>p.locator(s).tap({timeout:8000});await tap('#start');const seq=(await p.locator('#sequence').textContent()).split(' · ').map(Number);await tap('[data-tool=scanner]');assert.equal(await p.locator('[data-node="'+(seq[0]-1)+'"]').evaluate(el=>el.classList.contains('vu-hint')),true);
 await tap('[data-tool=decoder]');assert.equal(await p.locator('.vu-node.locked').count(),2);await tap('[data-tool=ghost]');assert.equal(await p.locator('#tokens').textContent(),'8');assert.ok(await p.locator('[data-tool=ghost]').isDisabled());const falseNode=await p.locator('.vu-node:not(.locked)').evaluateAll((nodes,seq)=>nodes.map(n=>Number(n.getAttribute('data-node'))+1).find(n=>!seq.includes(n)),seq);for(const n of [falseNode,...seq].slice(0,seq.length))await tap('[data-node="'+(n-1)+'"]');const target=Number((await p.locator('#alignment').textContent()).split(' / ')[1]);for(let i=1;i<target;i++)await tap('#rotateR');await tap('#submit');assert.match(await p.locator('#feedback').textContent(),/Ghost Protocol absorbed/);assert.equal(await p.locator('#round').textContent(),'1/5');await tap('#abort');assert.equal(await p.locator('#xp').textContent(),'0');assert.deepEqual(errors,[]);
 console.log('VAULT_GADGET_BROWSER_PASS scanner, decoder, ghost cost and mitigation, voluntary abort no score');
 }finally{await ctx.close();}
}
