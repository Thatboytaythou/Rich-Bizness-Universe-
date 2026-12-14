import assert from 'node:assert/strict';
import { GAMES, GAME_BY_SLUG } from '../packages/config/src/games.ts';

const upgradedSlugs=['rich-court-king','portal-dash','cash-rain-catcher','money-road-runner','dj-radio-run'];
const upgradeRoutes=upgradedSlugs.map(slug=>GAME_BY_SLUG[slug].route);

// Exercise the compiled routes. Only the public catalog responds. No account, writes or external traffic.
export async function testPublicSections(browser,origin){
 for(const width of [390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
  const errors=[],privateCalls=[],reads=[];
  const games=GAMES.map(({slug,title},index)=>({slug,title,id:String(index+1),game_type:index?'arcade':'strategy',runtime_status:'production_ready',is_playable:true,visual:{tone_a:'#ffdd21',symbol:'♛'}}));
  let offline=true;
  try{
   await ctx.routeWebSocket(/.*/,socket=>socket.close());
   await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin)return route.continue();
    if(/rb_(gaming|gallery|sports|game)_/.test(url.pathname))privateCalls.push(url.pathname);
    if(url.pathname!=='/rest/v1/games')return route.abort();
    reads.push({method:route.request().method(),active:url.searchParams.get('is_active'),fields:url.searchParams.get('select')});
    const options={headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, OPTIONS'}};
    if(route.request().method()==='OPTIONS')return route.fulfill({...options,status:204});
    return route.fulfill({...options,status:offline?403:200,json:offline?{message:'fixture private error'}:[...games,games[0],{slug:'non-canonical'}]});
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(7000);
   page.on('pageerror',e=>errors.push(e.message));
   const checkWidth=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflows at '+width+' on '+page.url());
   const navigate=async(file)=>{const response=await page.goto(origin+'/'+file);assert.ok(response.ok());};
   const checkReturn=async(selector,target)=>{
    await page.locator(selector).click();
    await page.locator('#authForm').waitFor({state:'visible'});
    const url=new URL(page.url());
    assert.equal(url.pathname,'/tap-in.html');assert.equal(url.searchParams.get('next'),target);
   };
   await navigate('gaming.html?game=rich-chess');
   await page.locator('.gv-retry').waitFor();
   assert.doesNotMatch(await page.locator('body').innerText(),/fixture private error/);
   offline=false;
   await page.locator('.gv-retry').click();
   await page.locator('#gvGrid a').first().waitFor();
   assert.equal(await page.locator('#gvGrid a').count(),28);
   const shelf=page.locator('#gvUpgraded');
   assert.equal(await shelf.locator('h2').textContent(),'Just Upgraded');
   assert.equal(await shelf.locator('[data-upgraded-game]').count(),5);
   assert.deepEqual(await shelf.locator('[data-upgraded-game]').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),upgradeRoutes);
   assert.ok(await shelf.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('#gvGrid'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   await page.waitForFunction(()=>[...document.querySelectorAll('#gvUpgraded use')].every(el=>el.getBBox().width>0));
   if(width===390)assert.ok(await shelf.locator('ul').evaluate(el=>el.scrollWidth>el.clientWidth),'mobile row must scroll internally');
   assert.deepEqual(await page.locator('#gvGrid a').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),GAMES.map(game=>game.route));
   assert.ok(reads.some(r=>r.method==='GET'&&r.active==='eq.true'&&r.fields.includes('slug')&&!r.fields.includes('*')),JSON.stringify(reads));
   await checkWidth();
   await page.waitForFunction(()=>{const art=[...document.querySelectorAll('#gvGrid use')];return art.length===28&&art.every(el=>el.getBBox().width>0)});
   assert.deepEqual(await page.locator('#gvGrid use').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),GAMES.map(g=>'/images/arcade.svg#'+g.slug));
   for(const [step,game] of [[-1,GAMES.at(-1)],[1,GAMES[0]],[1,GAMES[1]]]){
    await page.locator('[data-step="'+step+'"]').click();
    assert.equal(await page.locator('#gvHero h2').innerText(),game.title);
    assert.equal(new URL(page.url()).searchParams.get('game'),game.slug);
    assert.equal(await page.locator('#gvHero .primary').evaluate(a=>new URL(a.href).searchParams.get('next')),game.route);
    await checkWidth();
   }
   await page.locator('#gvSearch').fill('chess');
   assert.equal(await page.locator('#gvGrid a').count(),1);
   await checkReturn('#gvGrid a','/rich-chess');
   await navigate('gaming.html');
   await page.locator('[data-upgraded-game="dj-radio-run"]').waitFor();
   await checkReturn('[data-upgraded-game="dj-radio-run"]','/dj-radio-run');
   await navigate('gallery.html?id=post-one');
   await page.locator('#originals[open]').waitFor();
   assert.equal(await page.locator('[data-print]').count(),17);
   await checkWidth();
   await page.locator('[data-print]').first().click();
   await page.locator('#rb-print[open]').waitFor();
   await page.locator('[aria-label="Close artwork"]').click();
   await checkReturn('[data-gallery-login]','/gallery.html?id=post-one');
   await navigate('sports.html?lane=teams');
   await page.locator('#content a').waitFor();
   assert.match(await page.locator('#content').innerText(),/LEAGUES/);
   await page.locator('[data-lane="picks"]').click();
   await checkWidth();
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await checkReturn('#content a','/sports.html?lane=picks');
   assert.deepEqual(privateCalls,[]);assert.deepEqual(errors,[]);
   console.log('PUBLIC_SECTIONS_PASS',width,'28 canonical game links, retry, 17 originals, sports lane, Tap In return, no private requests');
  }finally{await ctx.close();}
  await checkMemberSelection(browser,origin,width,games);
 }
}

// A filtered list must never rebind the hero button to the first matching card.
async function checkMemberSelection(browser,origin,width,games){
 const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width===390,isMobile:width===390});
 try{
  const user={id:'11111111-1111-4111-8111-111111111111',role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
  await ctx.addInitScript(data=>localStorage.setItem('rich-bizness-auth',JSON.stringify(data)),{
   user,access_token:'local-fixture',refresh_token:'local-fixture',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600
  });
  const launches=[];let openFeatured=false;
  await ctx.routeWebSocket(/.*/,ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===origin){
    // The loopback static server has no Vercel clean-URL rewrite.
    if(openFeatured&&url.pathname==='/money-road-runner')return route.fulfill({response:await route.fetch({url:origin+url.pathname+'.html'})});
    return route.continue();
   }
   if(!/^\/(auth|rest)\/v1\//.test(url.pathname))return route.abort();
   const name=url.pathname.split('/').pop();
   if(name==='rb_game_action'&&route.request().method()==='POST')launches.push(route.request().postDataJSON().p_game_slug);
   const json=({user,profiles:{id:user.id},rb_gaming_snapshot:{games},rb_game_action:openFeatured?{session_key:'upgraded-fixture-session'}:{}})[name]??[];
   return route.fulfill({headers:{'access-control-allow-origin':'*'},json});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(origin+'/gaming.html?game=rich-chess');
  await page.locator('#gvGrid [data-id]').first().waitFor();
  await page.locator('#gvSearch').fill('chess');
  await page.locator('[data-step="1"]').click();
  await page.locator('[data-lane=rooms]').click();
  await page.locator('[data-lane=games]').click();
  assert.equal(await page.locator('#gvHero h2').innerText(),games[1].title);
  // Return no session key so the fixture stays on the catalog.
  for(const selector of ['#gvHero .primary','#gvInspector [data-launch-game]']){
   if(selector.startsWith('#gvInspector'))await page.locator('#gvGrid [data-id]').press('Enter');
   await page.locator(selector).click();
   await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));
  }
  const upgradeLinks=page.locator('#gvUpgraded [data-upgraded-game]');
  assert.deepEqual(await upgradeLinks.evaluateAll(links=>links.map(a=>new URL(a.href).pathname)),upgradeRoutes);
  await page.locator('[data-upgraded-game="rich-court-king"]').click();
  await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));
  assert.deepEqual(launches,[games[1].slug,'rich-chess','rich-court-king']);
  openFeatured=true;
  await page.locator('[data-upgraded-game="money-road-runner"]').click();
  await page.waitForURL(u=>u.pathname==='/money-road-runner');
  assert.equal(new URL(page.url()).searchParams.get('session'),'upgraded-fixture-session');
  assert.equal(new URL(page.url()).searchParams.get('game'),'money-road-runner');
  await page.locator('#app h1').first().waitFor();
  assert.equal(launches.at(-1),'money-road-runner');
  console.log('MEMBER_GAME_SELECTION_PASS',width,'upgraded rail launches the selected game directly');
 }finally{await ctx.close()}
}
