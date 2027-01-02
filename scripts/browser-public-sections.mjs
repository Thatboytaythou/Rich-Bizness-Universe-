import assert from 'node:assert/strict';
import {testStoreSeller} from './browser-store-seller.mjs';
import {testStoreDownloads} from './browser-store-downloads.mjs';
import {testStoreShowroom} from './browser-store-showroom.mjs';
import { GAMES, GAME_BY_SLUG } from '../packages/config/src/games.ts';

const upgradedSlugs=['rich-court-king','portal-dash','cash-rain-catcher','money-road-runner','dj-radio-run'];
const upgradeRoutes=upgradedSlugs.map(slug=>GAME_BY_SLUG[slug].route);


// Hit test every advertised control in a real viewport, including controls below
// the fold and inside the recent-upgrade rail. Decorative art must never intercept.
async function visibleControls(page,selector){
 const failures=await page.locator(selector).evaluateAll(nodes=>nodes.flatMap(node=>{
  node.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  const r=node.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return r.width<24||r.height<43||!hit||!node.contains(hit)?[{text:node.textContent?.trim(),width:r.width,height:r.height,hit:hit?.className||hit?.tagName}]:[];
 }));
 assert.deepEqual(failures,[],'Hidden, undersized or covered arcade controls');
}

// Check the real rendered hit point, including two identical layout samples.
// Chromium's locator stability wait timed out on desktop even though controls
// remained visible, uncovered and at the same coordinates. This is a real
// mouse click/touch tap, never force or DOM event dispatch. The test asserts
// a trusted click on the exact control; navigation cases assert the new URL.
async function clickControl(page,locator,width,navigates=false){
 const button=await locator.elementHandle();assert.ok(button,'control must be mounted');
 try{
  await button.evaluate(el=>{
   el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
   window.__rbControlPoint=null;window.__rbControlTrusted=false;
   el.addEventListener('click',event=>{window.__rbControlTrusted=event.isTrusted&&el.contains(event.target)},{once:true,capture:true});
  });
  const receipt=await page.waitForFunction(el=>{
   if(!el.isConnected||el.disabled||el.getAttribute('aria-disabled')==='true')return false;
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const hit=document.elementFromPoint(x,y);
   if(r.width<24||r.height<43||!hit||!el.contains(hit)){window.__rbControlPoint=null;return false}
   const point={x,y,width:r.width,height:r.height},previous=window.__rbControlPoint;
   window.__rbControlPoint=point;
   return previous&&previous.x===x&&previous.y===y&&previous.width===r.width&&previous.height===r.height?point:false;
  },button,{polling:100,timeout:7000});
  const {x,y}=await receipt.jsonValue();await receipt.dispose();
  if(width<=390)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  if(!navigates)assert.equal(await page.evaluate(()=>window.__rbControlTrusted),true,'expected a trusted pointer event on '+locator);
 }finally{await button.dispose().catch(()=>{});}
}
async function clickCategory(page,category,width){
 const locator=page.locator('[data-cat="'+category+'"]');
 await clickControl(page,locator,width);
 assert.equal(await locator.getAttribute('aria-pressed'),'true','pointer must activate '+category);
}
// Exercise the compiled routes. Only the public catalog responds. No account, writes or external traffic.
export async function testPublicSections(browser,origin){
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:width<=390?844:900},hasTouch:width<=390,isMobile:width<=390,reducedMotion:'reduce'});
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
    if(selector==='[data-gallery-login]'||selector==='#content a')await page.locator(selector).click();else await clickControl(page,page.locator(selector),width,true);
    await page.locator('#authForm').waitFor({state:'visible'});
    const url=new URL(page.url());
    assert.equal(url.pathname,'/tap-in.html');assert.equal(url.searchParams.get('next'),target);
   };
   await navigate('gaming.html?game=rich-chess');
   await page.locator('.gv-retry').waitFor();
   assert.doesNotMatch(await page.locator('body').innerText(),/fixture private error/);
   offline=false;
   await clickControl(page,page.locator('.gv-retry'),width);
   await page.locator('#gvGrid a').first().waitFor();
   assert.equal(await page.locator('#gvGrid a').count(),28);
   const shelf=page.locator('#gvUpgraded');
   assert.equal(await shelf.locator('h2').textContent(),'Just Upgraded');
   assert.equal(await shelf.locator('[data-upgraded-game]').count(),5);
   assert.deepEqual(await shelf.locator('[data-upgraded-game]').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),upgradeRoutes);
   assert.ok(await shelf.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('#gvGrid'))&Node.DOCUMENT_POSITION_FOLLOWING)));
   await page.waitForFunction(()=>[...document.querySelectorAll('#gvUpgraded use')].every(el=>el.getBBox().width>0));
   if(width<=390)assert.ok(await shelf.locator('ul').evaluate(el=>el.scrollWidth>el.clientWidth),'mobile row must scroll internally');
   assert.deepEqual(await page.locator('#gvGrid a').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),GAMES.map(game=>game.route));
   assert.ok(reads.some(r=>r.method==='GET'&&r.active==='eq.true'&&r.fields.includes('slug')&&!r.fields.includes('*')),JSON.stringify(reads));
   await checkWidth();
   await page.waitForFunction(()=>{const art=[...document.querySelectorAll('#gvGrid use')];return art.length===28&&art.every(el=>el.getBBox().width>0)});
   assert.deepEqual(await page.locator('#gvGrid use').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),GAMES.map(g=>'/images/arcade.svg#'+g.slug));
   for(const [step,game] of [[-1,GAMES.at(-1)],[1,GAMES[0]],[1,GAMES[1]]]){
    await clickControl(page,page.locator('[data-step="'+step+'"]'),width);
    assert.equal(await page.locator('#gvHero h2').innerText(),game.title);
    assert.equal(new URL(page.url()).searchParams.get('game'),game.slug);
    assert.equal(await page.locator('#gvHero .primary').evaluate(a=>new URL(a.href).searchParams.get('next')),game.route);
    await checkWidth();
   }
   assert.equal(await page.locator('#gvSocial [data-pilot-launch]').count(),2);
   assert.deepEqual(await page.locator('#gvSocial [data-pilot-launch]').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),['/portal-room-rush','/crown-connect-four']);
   assert.equal(await page.locator('.gv-network a').count(),5);
   assert.equal(await page.locator('#gvGrid .gv-capture').count(),28);
   await visibleControls(page,'#gvGrid a,#gvUpgraded [data-upgraded-game],#gvSocial [data-pilot-launch],.gv-network a,#gvRefresh,.gv-deck button,.gv-mode-switch button,#gvSort');
   const atlas=await page.request.get(origin+'/images/games/arcade-captures.webp');assert.equal(atlas.status(),200);
   const previousReads=reads.length;await clickControl(page,page.locator('#gvRefresh'),width);await page.waitForFunction(()=>!document.querySelector('#gvRefresh').disabled);assert.ok(reads.length>previousReads);
   await page.locator('#gvSearch').fill('nonexistent-fixture-world');
   assert.equal(await page.locator('#gvGrid a').count(),0);
   await clickControl(page,page.locator('#gvReset'),width);
   assert.equal(await page.locator('#gvGrid a').count(),28);
   const allFilter=await page.locator('[data-cat=all]').elementHandle();
   const strategyFilter=await page.locator('[data-cat=strategy]').elementHandle();
   const chessCard=await page.locator('#gvGrid a[data-id="1"]').elementHandle();
   for(let repeat=0;repeat<(width===1440?5:2);repeat++){
    await clickCategory(page,'strategy',width);
    assert.deepEqual(await page.locator('#gvGrid a').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),['/rich-chess','/smoke-burst-arena']);
    assert.ok(await page.evaluate(el=>document.querySelector('[data-cat=all]')===el,allFilter),'all filter button was replaced');
    assert.ok(await page.evaluate(el=>document.querySelector('#gvGrid a[data-id="1"]')===el,chessCard),'same chess card must survive filtering');
    await clickCategory(page,'all',width);
    assert.equal(await page.locator('#gvGrid a').count(),28);
    assert.ok(await page.evaluate(el=>document.querySelector('[data-cat=strategy]')===el,strategyFilter),'strategy filter button was replaced');
    assert.ok(await page.evaluate(el=>document.querySelector('#gvGrid a[data-id="1"]')===el,chessCard),'returning card must retain the same DOM node');
   }
   console.log('GAMING_FILTER_STABILITY_PASS',width,'real category clicks retain both controls and canonical game nodes');
   await clickControl(page,page.locator('[data-deck=friends]'),width);
   assert.equal(await page.locator('#gvGrid a').count(),21);
   assert.equal(await page.locator('[data-play-filter=friends]').getAttribute('aria-pressed'),'true');
   await clickControl(page,page.locator('[data-deck=games]'),width);
   assert.equal(await page.locator('#gvGrid a').count(),28);
   await page.locator('#gvSort').selectOption('alphabetical');
   assert.deepEqual(await page.locator('#gvGrid h3').allTextContents(),[...games].map(g=>g.title).sort((a,b)=>a.localeCompare(b)));
   await page.locator('#gvSort').selectOption('canonical');
   await page.locator('#gvSearch').fill('chess');
   assert.equal(await page.locator('#gvGrid a').count(),1);
   await checkReturn('#gvGrid a','/rich-chess');
   await navigate('gaming.html');
   await page.locator('[data-upgraded-game="dj-radio-run"]').waitFor();
   await checkReturn('[data-upgraded-game="dj-radio-run"]','/dj-radio-run');
   await navigate('gaming.html');await page.locator('#gvGrid a').first().waitFor();
   await checkReturn('[data-deck=tournaments]','/gaming.html?lane=tournaments');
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
 await testStoreShowroom(browser,origin);
 await testStoreSeller(browser,origin);
 await testStoreDownloads(browser,origin);
}

// A filtered list must never rebind the hero button to the first matching card.
async function checkMemberSelection(browser,origin,width,games){
 const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<=390,isMobile:width<=390});
 try{
  const user={id:'11111111-1111-4111-8111-111111111111',role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{provider:'email'}};
  await ctx.addInitScript(data=>localStorage.setItem('rich-bizness-auth',JSON.stringify(data)),{
   user,access_token:'local-fixture',refresh_token:'local-fixture',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600
  });
  const launches=[];let openFeatured=false;
  const fixtureClip='44444444-4444-4444-8444-444444444444';
  const snapshot={games,tournaments:[{id:'tournament-1',game_id:games[0].id,title:'Fixture cup',status:'open',prize_pool_cents:0}],missions:[{id:'mission-1',game_slug:games[1].slug,title:'Fixture mission',xp_reward:100,status:'active'}],rooms:[{id:'room-1',game_key:games[2].slug,status:'open',room_code:'DO_NOT_DISPLAY'}],clips:[{id:fixtureClip,title:'Fixture highlight',clip_url:'https://fixture.invalid/clip',view_count:4}],progress:[{id:'progress-1',game_id:games[3].id,best_score:123,total_play_seconds:180,last_played_at:'2027-01-01T20:00:00Z',status:'saved'}]};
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
   const json=({user,profiles:{id:user.id},rb_gaming_snapshot:snapshot,rb_game_action:openFeatured?{session_key:'upgraded-fixture-session'}:{}})[name]??[];
   return route.fulfill({headers:{'access-control-allow-origin':'*'},json});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(origin+'/gaming.html?game=rich-chess');
  await page.locator('#gvGrid [data-id]').first().waitFor();
  assert.equal(await page.locator('#gvGrid [data-card-launch]').count(),28);
  assert.equal(await page.locator('#gvGrid [data-card-details]').count(),28);
  assert.equal(await page.locator('#gvPlayer a').getAttribute('href'),'/profile.html');
  await visibleControls(page,'#gvGrid [data-card-launch],#gvGrid [data-card-details],.gv-lanes button,#gvSocial [data-pilot-launch],#gvPlayer a,#gvRefresh,.gv-deck button,.gv-mode-switch button,#gvSort,#gvRecent [data-recent-launch]');
  await clickControl(page,page.locator('#gvRefresh'),width);await page.waitForFunction(()=>!document.querySelector('#gvRefresh').disabled);
  assert.equal(await page.locator('#gvRecent [data-recent-launch]').getAttribute('data-recent-launch'),games[3].slug);
  assert.match(await page.locator('#gvRecent').innerText(),/3 min played/);
  await page.locator('#gvSort').selectOption('recent');
  assert.equal(await page.locator('#gvGrid [data-card-launch]').first().getAttribute('data-card-launch'),games[3].slug);
  await page.locator('#gvSort').selectOption('canonical');
  await clickControl(page,page.locator('[data-deck=friends]'),width);
  assert.equal(await page.locator('#gvGrid [data-card-launch]').count(),21);
  await clickControl(page,page.locator('[data-deck=games]'),width);
  assert.equal(await page.locator('#gvGrid [data-card-launch]').count(),28);
  await clickControl(page,page.locator('[data-deck=tournaments]'),width);assert.equal(new URL(page.url()).searchParams.get('lane'),'tournaments');
  assert.equal(await page.locator('#gvLaneSpotlight [data-lane-launch]').getAttribute('data-lane-launch'),'bizness-party-room');
  await clickControl(page,page.locator('#gvLaneSpotlight [data-lane-launch]'),width);
  await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));assert.equal(launches.at(-1),'bizness-party-room');
  await clickControl(page,page.locator('[data-deck=progress]'),width);assert.equal(new URL(page.url()).searchParams.get('lane'),'progress');
  await clickControl(page,page.locator('[data-deck=games]'),width);
  await clickControl(page,page.locator('#gvRecent [data-recent-launch]'),width);
  await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));assert.equal(launches.at(-1),games[3].slug);
  if(width===390){
   const before=launches.length;
   for(const game of GAMES){
    await clickControl(page,page.locator('#gvGrid [data-card-launch="'+game.slug+'"]'),width);
    await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY')&&!document.querySelector('#app')?.dataset.gameLaunching);
   }
   assert.deepEqual(launches.slice(before),GAMES.map(g=>g.slug));
   console.log('GAMING_HUB_ALL_LAUNCHES_PASS',width,'28 actual click-to-session RPCs without live writes');
  }
  launches.length=0;
  assert.deepEqual(await page.locator('#gvGrid [data-card-launch]').evaluateAll(links=>links.map(a=>new URL(a.href).pathname)),GAMES.map(g=>g.route));
  assert.deepEqual(await page.locator('.gv-lanes [data-lane]').evaluateAll(el=>el.map(b=>b.getAttribute('aria-pressed'))),['true','false','false','false','false','false']);
  await clickControl(page,page.locator('#gvGrid [data-card-launch]').first(),width);
  await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));
  assert.equal(launches.at(-1),games[0].slug);
  assert.ok(await page.locator('.gv-launch-feedback').first().isVisible());
  for(const [lane,slug] of [['tournaments',games[0].slug],['missions',games[1].slug],['rooms',games[2].slug],['clips',null],['progress',games[3].slug]]){
   await clickControl(page,page.locator('[data-lane='+lane+']'),width);
   assert.equal(await page.locator('#gvGrid [data-id]').count(),1);
   assert.equal(await page.locator('[data-lane='+lane+']').getAttribute('aria-pressed'),'true');
   if(lane==='rooms'){assert.equal(await page.locator('#gvLaneSpotlight [data-lane-launch]').count(),3);await visibleControls(page,'#gvLaneSpotlight [data-lane-launch]');}
   if(slug){assert.equal(await page.locator('#gvGrid [data-card-launch]').getAttribute('data-card-launch'),slug)}
   else assert.equal(await page.locator('#gvGrid [data-watch-clip]').getAttribute('href'),'/watch.html?lane=gaming&type=game_clip&id='+fixtureClip);
   await clickControl(page,page.locator('#gvGrid [data-card-details]'),width);
   assert.ok(await page.locator('#gvInspector h3').isVisible());
   if(width<=390){await clickControl(page,page.locator('#gvInspector .gv-inspector-close'),width);assert.equal(await page.locator('#gvInspector').isVisible(),false);}
   assert.doesNotMatch(await page.locator('#gvGrid').innerText(),/DO_NOT_DISPLAY/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await clickControl(page,page.locator('[data-all-worlds]'),width);
  assert.equal(await page.locator('[data-lane=games]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#gvGrid [data-card-launch]').count(),28);
  await page.locator('#gvSearch').fill('chess');
  await clickControl(page,page.locator('[data-step="1"]'),width);
  await clickControl(page,page.locator('[data-lane=rooms]'),width);
  await clickControl(page,page.locator('[data-lane=games]'),width);
  assert.equal(await page.locator('#gvHero h2').innerText(),games[1].title);
  // Return no session key so the fixture stays on the catalog.
  for(const selector of ['#gvHero .primary','#gvInspector [data-launch-game]']){
   if(selector.startsWith('#gvInspector'))await page.locator('#gvGrid [data-card-details]').press('Enter');
   await clickControl(page,page.locator(selector),width);
   await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));
  }
  const upgradeLinks=page.locator('#gvUpgraded [data-upgraded-game]');
  assert.deepEqual(await upgradeLinks.evaluateAll(links=>links.map(a=>new URL(a.href).pathname)),upgradeRoutes);
  await clickControl(page,page.locator('[data-upgraded-game="rich-court-king"]'),width);
  await page.waitForFunction(()=>document.querySelector('#gvStatus').textContent.includes('MISSING SESSION KEY'));
  assert.deepEqual(launches,[games[0].slug,games[1].slug,'rich-chess','rich-court-king']);
  openFeatured=true;
  await clickControl(page,page.locator('[data-upgraded-game="money-road-runner"]'),width,true);
  await page.waitForURL(u=>u.pathname==='/money-road-runner');
  assert.equal(new URL(page.url()).searchParams.get('session'),'upgraded-fixture-session');
  assert.equal(new URL(page.url()).searchParams.get('game'),'money-road-runner');
  await page.locator('#app h1').first().waitFor();
  assert.equal(launches.at(-1),'money-road-runner');
  console.log('MEMBER_GAME_SELECTION_PASS',width,'upgraded rail launches the selected game directly');
  await page.goto(origin+'/gaming.html?lane=progress');await page.locator('#gvGrid [data-card-launch]').first().waitFor();assert.equal(await page.locator('[data-lane=progress]').getAttribute('aria-pressed'),'true');
  console.log('GAMING_HUB_CONTROLS_PASS',width,'28 play/detail buttons, six lanes, real linked game targets, search reset, no room code exposure and failed launch recovery');
 }finally{await ctx.close()}
}
