// Isolated PostgreSQL + actual game UI. Install PGlite and Playwright into a
// temporary prefix, set RB_BROWSER_PREFIX and PLAYWRIGHT_BROWSERS_PATH, then run:
// node verification/spades-invites/verify.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';

const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite');
const {chromium}=require('playwright');
const actorA='10000000-0000-4000-8000-000000000001';
const actorB='20000000-0000-4000-8000-000000000002';
const outsider='30000000-0000-4000-8000-000000000003';
const fixtureA='40000000-0000-4000-8000-000000000004';
const fixtureB='50000000-0000-4000-8000-000000000005';
const db=new PGlite();
let browser;
const call=(who,action,code=null,value=null,revision=null)=>db.transaction(async t=>{
  await t.exec(who?'set local role authenticated':'set local role anon');
  await t.query("select set_config('request.jwt.claim.sub',$1,true)",[who??'']);
  const q=await t.query('select public.rb_spades_invite_v1($1,$2,$3,$4) as result',[action,code,value,revision]);
  return q.rows[0].result;
});
const keys=['bags','bids','code','counts','hand','handNo','lastTrick','lastWinner','legal','phase','revision','score','seats','trick','turn','won','you'].sort();
const shape=r=>assert.deepEqual(Object.keys(r).sort(),keys);
try{
  await db.exec(`create role anon;create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;`);
  await db.exec(readFileSync('supabase/recovery/20261219155522_spades_private_invite_tables.sql','utf8'));
  await assert.rejects(call(null,'ready'),/permission denied/);
  await assert.rejects(db.transaction(async t=>{
    await t.exec('set local role authenticated');await t.query('select * from rb_spades.tables');
  }),/permission denied/);
  const host=await call(actorA,'create'),code=host.code;
  shape(host);assert.equal(host.you,0);assert.equal(host.phase,'waiting');
  assert.equal((await call(actorA,'create')).code,code,'A lost create reply must not create a duplicate table');
  assert.deepEqual(await call(outsider,'read',code),{error:'Table unavailable'});
  const invited=await call(actorB,'join',code);
  shape(invited);assert.equal(invited.you,1);assert.equal(invited.phase,'bid');
  assert.deepEqual(invited.seats,['player','player','bot','bot']);
  assert.deepEqual(await call(outsider,'join',code),{error:'Table unavailable'});
  const second=await call(actorA,'read',code);
  assert.deepEqual([second.hand.length,invited.hand.length],[13,13]);
  assert.equal(new Set([...second.hand,...invited.hand]).size,26);
  assert.equal((await call(actorB,'join',code)).revision,invited.revision);
  const bidA=await call(actorA,'bid',code,2,second.revision);
  const conflict=await call(actorB,'bid',code,3,invited.revision);
  assert.equal(conflict.revision,bidA.revision);assert.equal(conflict.bids[1],-1);assert(conflict.notice);
  let turn=await call(actorB,'bid',code,3,conflict.revision);
  assert.equal(turn.phase,'play');
  const other=turn.turn===0?actorB:actorA;
  const bad=await call(other,'play',code,0,turn.revision);
  assert.equal(bad.revision,turn.revision);assert(bad.notice);
  for(let moves=0;turn.phase==='play';moves++){
    assert(moves<26);assert(turn.turn<2,'Bot turns are resolved on the server');
    const who=turn.turn===0?actorA:actorB;
    turn=await call(who,'read',code);
    const invalid=turn.hand.find(card=>!turn.legal.includes(card));
    if(invalid!==undefined){
      const denied=await call(who,'play',code,invalid,turn.revision);
      assert(denied.notice);assert.equal(denied.revision,turn.revision);
    }
    const card=turn.legal[0];assert.notEqual(card,undefined);
    const version=turn.revision;
    turn=await call(who,'play',code,card,version);
    assert.equal(turn.revision,version+1);
    assert.equal(turn.hand.includes(card),false);
    if(moves===0){
      const replay=await call(who,'play',code,card,version);
      assert.equal(replay.revision,turn.revision);assert(replay.notice);
    }
  }
  assert.equal(turn.phase,'complete');assert.deepEqual(turn.counts,[0,0,0,0]);assert.equal(turn.won.reduce((s,x)=>s+x,0),13);
  const guestNext=await call(actorB,'next',code,null,turn.revision);
  assert.equal(guestNext.phase,'complete');assert(guestNext.notice);
  const next=await call(actorA,'next',code,null,turn.revision);
  assert.equal(next.handNo,2);assert.deepEqual(next.score,turn.score);
  await db.query("update rb_spades.tables set expires_at=statement_timestamp()-interval '1 second' where code=$1",[code]);
  assert.deepEqual(await call(actorB,'read',code),{error:'Table unavailable'});
  console.log('SPADES_DATABASE_PASS: two users and two bots, isolated hands, authorization, stale/illegal moves, scored hand and expiry');

  const output=await build({entryPoints:['apps/web/src/pages/games/rich-spades-royale.page.ts'],bundle:true,write:false,format:'esm',
    loader:{'.css':'empty'},plugins:[{name:'isolated-spades-test',setup(b){
      b.onResolve({filter:/supabase\/client$|auth\/auth-store$|^\.\/arcade-persistence$/},args=>({path:args.path,namespace:'test'}));
      b.onLoad({filter:/.*/,namespace:'test'},args=>({contents:args.path.endsWith('arcade-persistence')?`
        export const createArcadePersistence=()=>({begin(){},complete(score,mode,result){if(window.fixtureActor)throw Error('Unexpected scoring write');window.fixtureCompleted=(window.fixtureCompleted??[]).concat({score,mode,result});return Promise.resolve('local')}});
        export const readArcadeSave=k=>{try{return JSON.parse(localStorage.getItem(k)??"{}")}catch{return {}}};
        export const writeArcadeSave=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
      `:`
        const user=window.fixtureActor?{id:window.fixtureActor}:null;
        export const getAuthSnapshot=()=>({user});
        export const supabase={
          auth:{getSession:async()=>({data:{session:user?{user}:null}})},
          from(){return {select(){return this},eq(){return this},order(){return this},
            async limit(){return {data:[]}},async maybeSingle(){return {data:null}}}},
          rpc(name,payload){if(name!=='rb_spades_invite_v1')throw Error('Unexpected game RPC');
            return {abortSignal:signal=>fetch('/__spades_fixture',{method:'POST',body:JSON.stringify(payload),signal})
              .then(async r=>r.ok?{data:await r.json(),error:null}:{error:true})}}
        };
      `}));
    }}]});
  const productionCss=readFileSync('apps/web/src/pages/games/rich-spades-royale.css','utf8');
  const script=output.outputFiles[0].text;
  browser=await chromium.launch({headless:true,...(process.env.RB_CHROMIUM_EXECUTABLE?{executablePath:process.env.RB_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  const requests=[],errors=[];let dropFor=null;
  async function make(who,width=390){
    const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
    await ctx.addInitScript(id=>{window.fixtureActor=id;if(!id){let seed=963;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}},who);
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!=='http://spades-fixture.invalid')return route.abort();
      if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:script});
      if(url.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:productionCss});
      if(url.pathname==='/__spades_fixture'){
        const {p_action,p_code,p_value,p_revision}=req.postDataJSON();
        requests.push({who,action:p_action});
        try{
          const json=await call(who,p_action,p_code,p_value,p_revision);
          if(dropFor===who&&p_action==='play'){dropFor=null;return route.fulfill({status:503,json:{message:'Fixture lost the reply after commit'}});}
          return await route.fulfill({json});
        }
        catch(e){return route.fulfill({status:400,json:{message:String(e.message)}});}
      }
      if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body><main id="app"></main><script type="module" src="/app.js"></script>'});
      return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://spades-fixture.invalid/rich-spades-royale.html');
    await page.locator('#hand0 button').first().waitFor();
    return {ctx,page};
  }
  const guest=await make(null,320);
  assert.equal(await guest.page.locator('#hand0 button').count(),13);
  await guest.page.getByRole('button',{name:/^Invite table$/i}).tap();
  await guest.page.getByRole('link',{name:'Tap In to play'}).waitFor();
  assert.equal(await guest.page.getByRole('button',{name:'Create table'}).isDisabled(),true);
  await guest.page.getByRole('button',{name:'Return to Solo'}).tap();
  await guest.page.locator('#bidPanel [data-bid="2"]').tap();
  assert.equal(requests.length,0,'Solo/guest may never touch the invite backend');
  await guest.ctx.close();
  // Native touch, visible legal-state controls, 13 genuine tricks, and next hand.
  for(const width of [320,390]){
    const {ctx,page:p}=await make(null,width);
    await p.clock.install();
    assert.equal(await p.locator('#hand0 button:disabled').count(),13);
    assert.equal(await p.locator('#bidPanel [data-bid]').count(),14);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const geometry=await p.evaluate(()=>({north:document.querySelector('.rsr-seat.north').getBoundingClientRect().bottom,center:document.querySelector('.rsr-center').getBoundingClientRect().top}));assert.ok(geometry.north<=geometry.center,'partner must not overlap trick center '+JSON.stringify(geometry));
    if(process.env.RB_SPADES_CAPTURE&&width===390)await p.screenshot({path:process.env.RB_SPADES_CAPTURE+'-bidding.png',fullPage:true});
    await p.locator('#bidPanel [data-bid="2"]').tap();
    let denied=0;
    for(let i=0;i<13;i++){
      for(let n=0;n<5&&!(await p.locator('#hand0 button:enabled').count());n++)await p.clock.runFor(1700);
      assert.equal(await p.locator('#hand0 button').count(),13-i);
      const enabled=p.locator('#hand0 button:enabled');assert.ok(await enabled.count()>0);
      const lead=await p.locator('#suitRule').textContent();
      const all=await p.locator('#hand0 button').evaluateAll(nodes=>nodes.map(n=>({suit:n.dataset.suit,disabled:n.disabled})));
      const suit=lead.startsWith('FOLLOW ')?lead.slice(7).toLowerCase():null;
      if(suit&&all.some(c=>c.suit.toLowerCase()===suit))assert.ok(all.every(c=>c.disabled===(c.suit.toLowerCase()!==suit)),'must follow actual lead');
      denied+=all.filter(c=>c.disabled).length;
      if(lead==='SPADES UNBROKEN'&&all.some(c=>c.suit!=='Spades'))assert.ok(all.every(c=>c.disabled===(c.suit==='Spades')));
      if(process.env.RB_SPADES_CAPTURE&&width===390&&i===2)await p.screenshot({path:process.env.RB_SPADES_CAPTURE+'-play.png',fullPage:true});
      await enabled.first().tap();
      assert.equal(await p.locator('#hand0 button').count(),12-i);
      if(i===0&&width===390){
        await p.locator('[data-mode="online"]').tap();
        const saved=await p.evaluate(()=>localStorage.getItem('rb-rich-spades-royale'));
        const visibleTrick=await p.locator('#trick').innerHTML();
        await p.clock.runFor(3000);
        assert.equal(await p.locator('#trick').innerHTML(),visibleTrick,'hidden Solo must not advance');
        assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-spades-royale')),saved);
        await p.locator('#spadesExit').tap();
      }
      await p.clock.runFor(2400);
    }
    for(let n=0;n<5&&!(await p.locator('#nextHand').isVisible());n++)await p.clock.runFor(1500);
    assert.ok(denied>0,'real follow-suit restrictions tested');
    assert.equal(await p.locator('#hand0 button').count(),0);
    const won=(await p.locator('#tricks').textContent()).split('-').map(Number);assert.equal(won[0]+won[1],13);
    assert.equal(await p.locator('#handSummary').isVisible(),true);
    assert.equal(await p.evaluate(()=>window.fixtureCompleted.length),1);
    assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');
    if(process.env.RB_SPADES_CAPTURE&&width===390)await p.screenshot({path:process.env.RB_SPADES_CAPTURE+'-results.png',fullPage:true});
    const score=await p.locator('#teamScoreLive').textContent();
    await p.locator('#nextHand').tap();assert.equal(await p.locator('#hand0 button:disabled').count(),13);assert.equal(await p.locator('#handNo').textContent(),'2');assert.equal(await p.locator('#teamScoreLive').textContent(),score);
    await ctx.close();
  }
  // Championship is local-only; human seat privacy and saved score remain isolated.
  {
    const {ctx,page:p}=await make(null,390);await p.clock.install();
    const soloSave=await p.evaluate(()=>localStorage.getItem('rb-rich-spades-royale'));
    await p.locator('#champHumans').selectOption('4');await p.locator('#champTarget').selectOption('500');await p.locator('#champStart').tap();
    assert.equal(await p.locator('#hand0 button').count(),0);
    assert.equal(await p.locator('#spadesCurtain').isVisible(),true);
    const revealed=[];
    for(let i=0;i<4;i++){
      assert.match(await p.locator('#curtainText').textContent(),new RegExp('PLAYER '+(i+1)));
      await p.locator('#revealHand').tap();assert.equal(await p.locator('#hand0 button:disabled').count(),13);
      revealed.push(...await p.locator('#hand0 button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))));
      if(process.env.RB_SPADES_CAPTURE&&i===0)await p.screenshot({path:process.env.RB_SPADES_CAPTURE+'-championship.png',fullPage:true});
      await p.locator('#bidPanel [data-bid="2"]').tap();
      assert.equal(await p.locator('#hand0 button').count(),0,'previous hand removed after bid');
    }
    assert.equal(new Set(revealed).size,52,'all four private hands deal unique cards');
    for(let i=0;i<52;i++){
      for(let n=0;n<5&&!(await p.locator('#revealHand').isVisible());n++)await p.clock.runFor(500);
      assert.equal(await p.locator('#hand0 button').count(),0,'unrevealed hand must not exist in DOM');
      await p.locator('#revealHand').tap();
      const enabled=p.locator('#hand0 button:enabled');assert.ok(await enabled.count()>0);
      await enabled.first().tap();
      assert.equal(await p.locator('#hand0 button').count(),0,'hand removed after each human play');
      await p.clock.runFor(500);
    }
    for(let n=0;n<5&&!(await p.locator('#nextHand').isVisible());n++)await p.clock.runFor(500);
    assert.equal(await p.locator('#handSummary').isVisible(),true);
    assert.equal((await p.locator('#tricks').textContent()).split('-').map(Number).reduce((a,b)=>a+b),13);
    const record=await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-spades-championship-v1')));
    assert.equal(record.handNo,2);assert.equal(record.history.length,1);assert.deepEqual(record.history[0].scores,record.scores);
    assert.equal(await p.evaluate(()=>window.fixtureCompleted??null),null,'championship cannot award solo or account rewards');
    assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-spades-royale')),soloSave);
    await p.reload();await p.locator('#champResume').tap();
    assert.equal(await p.locator('#handNo').textContent(),'2');
    assert.equal(await p.locator('#teamScoreLive').textContent(),String(record.scores[0]));
    assert.equal(await p.locator('#hand0 button').count(),0);
    await p.locator('[data-mode="solo"]').tap();assert.equal(await p.locator('#hand0 button:disabled').count(),13);
    assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-spades-royale')),soloSave);
    await p.evaluate(()=>{const old=JSON.parse(localStorage.getItem('rb-spades-championship-v1'));localStorage.setItem('rb-spades-championship-v1',JSON.stringify({...old,goal:100,scores:[110,90]}));});
    await p.reload();await p.locator('#champResume').tap();
    assert.match(await p.locator('#champStatus').textContent(),/EMERALD TEAM WINS/);assert.equal(await p.locator('#nextHand').isVisible(),false);
    await ctx.close();
  }
  for(const humans of [1,2,3]){
    const {ctx,page:p}=await make(null,320);await p.clock.install();
    await p.locator('#champHumans').selectOption(String(humans));await p.locator('#champTarget').selectOption('100');await p.locator('#champStart').tap();
    if(humans===1){assert.equal(await p.locator('#hand0 button:disabled').count(),13);const hand=await p.locator('#hand0 button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));await p.locator('[data-bid="2"]').tap();assert.deepEqual(await p.locator('#hand0 button').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),hand);}
    else {assert.equal(await p.locator('#hand0 button').count(),0);await p.locator('#revealHand').tap();assert.equal(await p.locator('#hand0 button:disabled').count(),13);}
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await ctx.close();
  }
  console.log('SPADES_CHAMPIONSHIP_BROWSER_PASS: four private human hands, 52 real taps, 13 tricks, one score, saved next hand, finished result, 1/2/3/4 local player setup, no account rewards');
  assert.equal(requests.length,0,'Solo and championship cannot touch invite backend');
  console.log('SPADES_SOLO_BROWSER_PASS: 320/390, real bid, legal locked cards, thirteen touch tricks, one score, next hand, no invite writes');
  const {page:a}=await make(fixtureA,320),{page:b}=await make(fixtureB);
  const oldSave=await a.evaluate(()=>localStorage.getItem('rb-rich-spades-royale'));
  for(const p of [a,b])await p.getByRole('button',{name:/^Invite table$/i}).tap();
  await a.getByRole('button',{name:'Create table'}).tap();
  await a.getByText('Share this code. Waiting for your friend to join.',{exact:true}).waitFor();
  const room=(await a.locator('#spadesCode').textContent()).slice(-8);
  await b.getByRole('textbox',{name:'Invite code'}).fill(room.toLowerCase());
  await b.getByRole('button',{name:'Join table'}).tap();
  for(const p of [a,b]){
    await p.locator('#spadesHand button').first().waitFor();
    assert.equal(await p.locator('#spadesHand button').count(),13);
    assert.equal(await p.locator('#spadesSeats li').count(),4);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  const handA=await a.locator('#spadesHand button').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')));
  const handB=await b.locator('#spadesHand button').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')));
  assert.equal(new Set([...handA,...handB]).size,26);
  await a.locator('[data-invite-bid="2"]').tap();
  await a.getByText('Bid saved. Waiting for your friend.',{exact:true}).waitFor();
  await b.waitForFunction(()=>document.querySelector('#spadesSeats li')?.textContent.includes('bid 2'));
  await b.locator('[data-invite-bid="3"]').tap();
  await b.getByText('Your turn.',{exact:true}).waitFor();
  if(process.env.RB_SPADES_CAPTURE)await b.screenshot({path:process.env.RB_SPADES_CAPTURE+'-online.png',fullPage:true});
  assert.equal(await b.locator('#spadesTrickCards .rsr-empty, #spadesTrickCards .rsr-played').count(),4);
  assert.equal(await a.locator('#spadesHand button:enabled').count(),0);
  await b.reload();
  await b.getByRole('button',{name:'Reconnect',exact:true}).tap();
  await b.getByText('Your turn.',{exact:true}).waitFor();
  assert.deepEqual(await b.locator('#spadesHand button').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label'))),handB);
  dropFor=fixtureB;
  await b.locator('#spadesHand button:enabled').first().tap();
  await b.getByText('Connection interrupted. Check the table before trying a move again.',{exact:true}).waitFor();
  assert.equal(await b.locator('#spadesHand button:enabled').count(),0);
  await b.getByRole('button',{name:'Check table',exact:true}).tap();
  await b.waitForFunction(()=>document.querySelectorAll('#spadesHand button').length===12);
  assert.equal(requests.filter(r=>r.who===fixtureB&&r.action==='play').length,1);
  await a.getByText('Your turn.',{exact:true}).waitFor();
  assert.equal(await b.locator('#spadesHand button').count(),12);
  await a.locator('#spadesHand button:enabled').first().tap();
  await a.waitForFunction(()=>document.querySelectorAll('#spadesHand button').length===12);
  assert.equal(await a.evaluate(()=>localStorage.getItem('rb-rich-spades-royale')),oldSave);
  assert.deepEqual(errors,[]);
  console.log('SPADES_INVITE_BROWSER_PASS: distinct accounts bid and play the same hand, reconnect retains seat and cards, lost reply without a duplicate play, mobile width, Solo untouched');
}finally{
  await browser?.close();
  await db.close();
}
