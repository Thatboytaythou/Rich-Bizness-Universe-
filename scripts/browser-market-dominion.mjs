import assert from 'node:assert/strict';
export async function testMarketDominion(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  const key='rb-market-flip',saved=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)||'null'),key),tap=s=>p.locator(s).tap({timeout:8000});
  const load=()=>p.goto(origin+'/market-flip.html',{waitUntil:'domcontentloaded'}),active=()=>p.locator('#app').getAttribute('data-gameplay-active');
  await load();await p.locator('#start').waitFor();await p.waitForFunction(()=>document.querySelector('#chart')?.dataset.rendered==='true');
  assert.equal(await p.locator('#buy1').isDisabled(),true);assert.ok(await p.locator('#chart').evaluate(el=>el.width*el.height<=600000));assert.ok(Number(await p.locator('#chart').getAttribute('data-candles'))>=10);
  await p.locator('#mode').selectOption('local');await tap('#start');assert.equal(await active(),'true');
  await tap('#buy5');assert.equal((await saved()).holdings.smoke.qty,5);await tap('#mfLine');assert.equal(await p.locator('#mfLine').getAttribute('aria-pressed'),'true');await tap('#mfCandles');
  await p.locator('#mfQty').fill('2');await p.locator('#mfTrigger').fill('4');await tap('#mfPlace');let state=await saved();assert.equal(state.orders.length,1);await tap('[data-cancel-order="'+state.orders[0].id+'"]');assert.equal((await saved()).orders.length,0);
  await p.locator('#mfTrigger').fill('500');await p.locator('#mfQty').fill('2');await tap('#mfPlace');await tap('#next');state=await saved();assert.equal(state.orders.length,0);assert.equal(state.holdings.smoke.qty,7);assert.ok(state.rivals.every(r=>r.moves>0));
  await p.locator('#mfOrderType').selectOption('stop');await p.locator('#mfQty').fill('3');await p.locator('#mfTrigger').fill('500');await tap('#mfPlace');await tap('#next');state=await saved();assert.equal(state.holdings.smoke.qty,4);assert.equal(state.orders.length,0);assert.ok(state.feesPaid>0);assert.ok(state.events.some(e=>e.title==='ORDER EXECUTED'));
  if(capture)await capture(p,'live');
  await tap('#mfPause');assert.equal(await active(),'false');const paused=await saved();await p.waitForTimeout(1800);assert.deepEqual(await saved(),paused,'paused simulation must not advance or mutate');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.equal(await p.locator('#mode').inputValue(),'local');assert.deepEqual(await saved(),paused,'exact checkpoint must persist across reload');await tap('#start');assert.equal(await active(),'true');assert.equal(await p.locator('#ownedQty').textContent(),'4 shares held');
  // Natural duel rounds; real buttons execute each session day, not injected state.
  const first=(await saved()).day;for(let day=first;day<=15;day++)await tap('#next');assert.equal(await active(),'false');assert.ok((await saved()).finished);assert.ok((await saved()).best>0);const best=(await saved()).best;await tap('#mfNew');state=await saved();assert.equal(state.cash,10000);assert.equal(state.day,1);assert.equal(state.finished,false);assert.equal(state.best,best);assert.equal(await p.locator('#start').isDisabled(),false);
  // Restore a valid saved near-close desk and exercise the real interval, not the next-day button.
  await p.addInitScript(key=>{if(sessionStorage.getItem('mf-near-close'))return;sessionStorage.setItem('mf-near-close','1');const checkpoint=JSON.parse(localStorage.getItem(key));checkpoint.dayTicks=17;checkpoint.mode='campaign';localStorage.setItem(key,JSON.stringify(checkpoint));},key);await p.reload({waitUntil:'domcontentloaded'});await tap('#start');await p.waitForFunction(()=>document.querySelector('#day')?.textContent==='2',{},{timeout:10000});await tap('#mfPause');
  // A survival loss is a real automatic terminal condition.
  await p.addInitScript(key=>{if(sessionStorage.getItem('mf-survival-loss'))return;sessionStorage.setItem('mf-survival-loss','1');const checkpoint=JSON.parse(localStorage.getItem(key));checkpoint.mode='survival';checkpoint.cash=4999;checkpoint.holdings={};checkpoint.dayTicks=0;checkpoint.finished=false;localStorage.setItem(key,JSON.stringify(checkpoint));},key);await p.reload({waitUntil:'domcontentloaded'});await tap('#start');await p.waitForFunction(()=>document.querySelector('#start')?.textContent==='MARKET CLOSED',{},{timeout:10000});assert.equal(await active(),'false');assert.ok((await saved()).finished);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
  console.log('MARKET_DOMINION_BROWSER_PASS',width,'native controls, live AI desks, limit/stop fill and cancel, exact pause/reload, 15-day duel completion, new campaign and pixel budget');
 }finally{await ctx.close();}
}
