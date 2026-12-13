import assert from 'node:assert/strict';
import { GAMES } from '../packages/config/src/games.ts';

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
   assert.deepEqual(await page.locator('#gvGrid a').evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get('next'))),GAMES.map(game=>game.route));
   assert.ok(reads.some(r=>r.method==='GET'&&r.active==='eq.true'&&r.fields.includes('slug')&&!r.fields.includes('*')),JSON.stringify(reads));
   await checkWidth();
   await page.locator('#gvSearch').fill('chess');
   assert.equal(await page.locator('#gvGrid a').count(),1);
   await checkReturn('#gvGrid a','/rich-chess');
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
 }
}
