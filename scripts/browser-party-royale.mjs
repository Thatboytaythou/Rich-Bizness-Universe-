import assert from 'node:assert/strict';
export async function testPartyRoyaleBrowser(browser,origin){
 for(const width of [320,390]){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='rb-browser-fixture.invalid')return r.abort();return r.fulfill({status:200,contentType:'application/json',body:'null',headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}})});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});await p.locator('.pr-title h1').waitFor();
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await p.locator('#pr-humans').selectOption('4');await p.locator('[data-pr=begin]').tap();assert.equal(await p.locator('.pr-player').count(),4);
 for(let i=0;i<4;i++){await p.locator('[data-pr=roll]').tap();if(await p.locator('[data-pr=skip]').count())await p.locator('[data-pr=skip]').tap();}
 await p.locator('[data-pr=play]').tap();await p.locator('.pr-cell.lit.bonus').tap();assert.ok(parseInt(await p.locator('#pr-score').textContent())>0);
 await p.locator('[data-pr=quit]').tap();assert.equal(await p.locator('.pr-title h1').count(),1);
 await p.locator('[data-pr=legacy]').tap();assert.ok(await p.locator('#start').isVisible());await p.locator('.pr-back').tap();assert.ok(await p.locator('.pr-title h1').isVisible());assert.deepEqual(errors,[]);
 console.log('PARTY_ROYALE_BROWSER_PASS',width,'4 human turns, native minigame score, exit, legacy tour');
 }finally{await ctx.close()}
 }
}

import {newRoom,roomAction,roomView,restoreBoard} from '../apps/web/src/games/bizness-party-room/party-royale-room.ts';
import {validBody} from '../api/games/party-royale.js';
export async function testPartyRoyaleOnline(browser,origin,{capture,capacity=4,tagMode=false}={}){
 const contexts=[],errors=[],pages=[],code='AABBCCDDEEFF';let state=null,version=0,submitted=0;
 for(let i=0;i<capacity;i++){
 const mobile=i!==3,ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});contexts.push(ctx);
 const uid='a0000000-0000-4000-8000-00000000000'+i,user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
 await ctx.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.origin===origin&&u.pathname==='/api/games/party-royale'){
  const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
  const reply=(json,status=200)=>route.fulfill({json,status});try{
  const before=JSON.stringify(state);
  if(q.action==='create'){assert.equal(i,0);state=newRoom(uid,q.name,q.turns,q.world,q.relaxed,q.teams??false,q.capacity??4,q.tagMode??false)}
  else{if(q.code!==code)return reply({ok:false,error:'room_unavailable'},404);if(!['read','join','submit'].includes(q.action)&&q.version!==version)return reply({ok:false,error:'room_updated'},409);state=roomAction(state,uid,q,Date.now(),42);if(q.action==='submit')submitted++}
  if(before!==JSON.stringify(state))version++;
  return reply({ok:true,code,version,...roomView(state,uid,Date.now())});
  }catch(e){return reply({ok:false,error:e.message},409)}
 }
 if(u.origin===origin)return route.continue();if(u.hostname!=='rb-browser-fixture.invalid')return route.abort();
 const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);return reply([]);
 });
 const p=await ctx.newPage();pages.push(p);p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});await p.locator('#pr-name').fill('Family '+(i+1));
 if(i===0){await p.locator('#pr-world').selectOption('3');if(tagMode)await p.locator('#pr-capacity').selectOption(String(capacity));await p.locator('#pr-teams').selectOption(tagMode?'2':'1');await p.locator('#pr-relaxed').selectOption('1');await p.locator('#pr-name').fill('Family 1');await p.locator('[data-pr=online-create]').click();}
 else{await p.locator('#pr-code').fill(code);await p.locator('[data-pr=online-join]').click()}
 await p.locator('.pr-online-banner').waitFor();
 }
 try{
 const host=pages[0];await host.bringToFront();await host.locator('.pr-lobby b').filter({hasText:'Family '+capacity}).waitFor();if(capture)await capture(host,'lobby');
 await host.locator('[data-pr=online-start]').click();
 for(const p of pages){await p.locator('.pr-roster').waitFor();assert.equal(await p.locator('.pr-player').count(),capacity);assert.equal(await p.locator('.pr-turn-clock').count(),1);assert.match(await p.locator('#pr-turn-clock-value').innerText(),/^\d+s$/);assert.equal(await p.locator('.pr-you').count(),1);const names=await p.locator('.pr-character').allTextContents();assert.equal(new Set(names.map(n=>n.split(' · ')[0])).size,capacity);assert.equal(await p.locator('[data-pawn]').count(),capacity);const rects=await p.locator('[data-pawn]').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));assert.equal(new Set(rects.map(r=>r.slice(0,2).join(','))).size,capacity);if(await p.evaluate(()=>innerWidth<=520)){assert.ok(await p.locator('.pr-board-controls').evaluate(e=>e.getBoundingClientRect().top<window.innerHeight));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2))}}if(capture)await capture(host,'board');
 // An invited member can reload and reconnect to the exact same shared state.
 await pages[2].reload();await pages[2].locator('#pr-code').waitFor();assert.equal(await pages[2].locator('#pr-code').inputValue(),code);await pages[2].locator('[data-pr=online-join]').click();await pages[2].locator('.pr-roster').waitFor();
 for(let i=0;i<capacity;i++){
  const p=pages[i];await p.bringToFront();await p.locator('[data-pr=roll]').waitFor();await p.locator('[data-pr=roll]').click();
  // current server state checked to avoid racing asynchronous room response
  await p.waitForFunction(()=>!document.querySelector('[data-pr=roll]')||document.querySelector('[data-pr=skip]'));
  if(await p.locator('[data-pr=skip]').count())await p.locator('[data-pr=skip]').click();
 }
 for(const p of pages){await p.locator(tagMode?'.pr-tag-stage':'.pr-cell.lit.bonus').waitFor({timeout:15000});assert.equal(await p.locator('#pr-trial-fill').count(),1);assert.equal(await p.locator('#pr-hit-count').count(),1);}
 if(capture)await capture(host,'challenge');
 if(tagMode){
   // Two roles have complementary windows inside the same scored lap.
   // Use actual click/touch controls on every separate browser context.
   const scored=Array(capacity).fill(false);
   for(let attempt=0;attempt<10&&!scored.every(Boolean);attempt++){
    for(let index=0;index<pages.length;index++){
     if(scored[index])continue;const p=pages[index];await p.bringToFront();
     const target=p.locator('.pr-cell.lit:not(:disabled)');
     try{await target.click({force:true,timeout:650});const score=await p.locator('#pr-score').textContent({timeout:500});scored[index]=parseInt(score)>0}catch{}
    }
   }
   assert.ok(scored.every(Boolean),JSON.stringify(scored));
 }else for(let index=0;index<pages.length;index++){
  const p=pages[index];await p.bringToFront();
  // A moving target may disappear before the generic stability check. The
  // forced native touch/click is still checked through visible game points.
  let scored=false;
  for(let attempts=0;attempts<6;attempts++){
   const target=p.locator('.pr-cell.lit.bonus');
   try{if(index<3)await target.tap({force:true,timeout:1200});else await target.click({force:true,timeout:1200})}catch{}
   const score=await p.locator('#pr-score').textContent({timeout:500}).catch(()=>null);
   if(score&&parseInt(score)>0){scored=true;break}
  }
  assert.ok(scored,'visible online points for player '+index);
 }
 await Promise.all(pages.map(p=>p.locator('.pr-result').waitFor({timeout:33000})));
 assert.equal(submitted,capacity);assert.equal(state.board.phase,'results');assert.equal(state.board.teams,true);assert.equal(await host.locator('.pr-crew-results article').count(),capacity/2);if(tagMode){assert.ok(state.marks.every(m=>m.length>0));assert.ok(state.board.seats.some(s=>s.last>0),'at least one real paired lap');}else assert.ok(state.board.seats.every(s=>s.last>0),JSON.stringify(state.board.seats.map(s=>s.last)));
 assert.deepEqual(errors,[]);if(capture)await capture(host,'results');
 console.log(tagMode?'PARTY_ROYALE_TAG_BROWSER_PASS: eight sessions, four pairs, complementary input and shared results':'PARTY_ROYALE_ONLINE_BROWSER_PASS: 4 separate sessions, invite, reconnect, ordered rolls, simultaneous challenge, verified group results');
 }finally{for(const ctx of contexts)await ctx.close()}
}
export async function testPartyRoyaleVariety(browser,origin,{capture}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
  await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='rb-browser-fixture.invalid')return r.abort();return r.fulfill({status:200,contentType:'application/json',body:'null',headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}})});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install();await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});
  await p.locator('#pr-world').selectOption('2');await p.locator('#pr-turns').selectOption('10');await p.locator('#pr-relaxed').selectOption('1');if(capture)await capture(p,'frost');
  // Isolate all eight real challenge windows from CI wall-clock scheduling.
  await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1000));
  // Seed this isolated board only; its game engine, controls and score remain unchanged.
  await p.evaluate(()=>{const original=crypto.getRandomValues;crypto.getRandomValues=function(array){if(array instanceof Uint32Array&&array.length===1){array[0]=0x52425926;crypto.getRandomValues=original;return array}return original.call(crypto,array)}});
  await p.locator('[data-pr=begin]').tap();
  for(let k=0;k<8;k++){
   await p.locator('[data-pr=roll]').tap();if(await p.locator('[data-pr=skip]').count())await p.locator('[data-pr=skip]').tap();
   await p.clock.runFor(5000);
   await p.locator('[data-pr=play]').tap();assert.equal(await p.locator('.pr-challenge-'+k).count(),1);
   if(k===0||k===1||k===5)await p.locator(k===0?'.pr-cell.lit.bonus':'.pr-cell.lit').tap();
   else if(k===2){const beat=p.locator('[data-trial="4"]');for(let i=0;i<36&&!(await beat.evaluate(el=>el.classList.contains('lit')));i++)await p.clock.runFor(50);assert.ok(await beat.evaluate(el=>el.classList.contains('lit')),'Beat timing cue must be visible');await beat.tap();}
   else if(k===3){
    const crown=p.locator('[data-trial="4"]'),score=p.locator('#pr-score');
    let charged=false;
    for(let i=0;i<165;i++){
     if(await crown.evaluate(el=>el.classList.contains('lit'))){
      // Let real wall time pass while the simulated game clock stays still.
      const cue=await p.locator('#pr-timer').textContent();
      await new Promise(r=>setTimeout(r,750));
      assert.equal(await p.locator('#pr-timer').textContent(),cue,'Crown cue advanced during scheduler delay');
      await crown.focus();await p.keyboard.down('Space');await p.clock.runFor(150);await p.keyboard.up('Space');await p.clock.runFor(32);
      if(parseInt(await score.textContent())>0){charged=true;break}
     }
     await p.clock.runFor(75);
    }
    assert.ok(charged,'Crown Hold must score from a genuine safe-window key hold');
    assert.equal(await p.locator('#pr-hit-count').textContent(),'RELEASED');
   }
   else if(k===4||k===6){const tile=await p.locator('.pr-cell.lit').getAttribute('data-trial');await p.clock.runFor(1800);await p.locator('[data-trial="'+tile+'"]').tap();}
   else if(k===7){const clue=await p.locator('#pr-clue').textContent();const ix=['●','◆','▲'].findIndex(x=>clue.includes(x));await p.locator('[data-trial="'+ix+'"]').tap();}
   assert.ok(Number.parseInt(await p.locator('#pr-score').textContent())>0,'visible score in challenge '+k);
   if(capture&&[2,3,5].includes(k))await capture(p,'challenge-'+k);
   await p.clock.runFor(20000);await p.clock.runFor(2000);await p.locator('[data-pr=next]').tap();
  }
  assert.deepEqual(errors,[]);console.log('PARTY_ROYALE_VARIETY_BROWSER_PASS: eight playable challenges, three scene types, family timing, visible points');
 }finally{await ctx.close()}
}

export async function testPartyRoyaleExpansion(browser,origin,{capture}={}){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='rb-browser-fixture.invalid')return r.abort();return r.fulfill({status:200,contentType:'application/json',body:'null',headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}})});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install();await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});
 await p.locator('#pr-world').selectOption('3');await p.locator('#pr-teams').selectOption('1');await p.locator('#pr-relaxed').selectOption('1');assert.equal(await p.locator('#pr-practice option').count(),16);assert.equal(await p.locator('.pr-world-3').count(),1);
 if(capture)await capture(p,'harbor');
 for(let k=8;k<12;k++){
  await p.locator('#pr-practice').selectOption(String(k));
  // Workshop's three short flashes depend on the game's animation clock.
  // Pause before entering the challenge so browser/CI scheduling cannot skip a cue.
  if(k===11)await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1000));
  await p.locator('[data-pr=practice]').tap();assert.equal(await p.locator('.pr-challenge-'+k).count(),1);
  if(k===8){
   for(let n=0;n<7;n++){
    const current=Number(await p.locator('.pr-cell.courier').getAttribute('data-trial')),goal=Number(await p.locator('.pr-cell.lit').getAttribute('data-trial'));
    const neighbors=await p.locator('.pr-cell.reachable').evaluateAll(nodes=>nodes.map(x=>Number(x.dataset.trial)));
    const next=neighbors.sort((a,b)=>Math.abs(a%3-goal%3)+Math.abs(Math.floor(a/3)-Math.floor(goal/3))-(Math.abs(b%3-goal%3)+Math.abs(Math.floor(b/3)-Math.floor(goal/3))))[0];
    assert.ok(next!==current);await p.clock.runFor(170);await p.locator('[data-trial="'+next+'"]').tap();
    if(parseInt(await p.locator('#pr-score').textContent())>0)break;
   }
  }else if(k===9){const left=await p.locator('#pr-action-target').evaluate(x=>parseFloat(x.style.left));const lane=Math.round((left-16.67)/33.33);await p.locator('[data-trial="'+(6+lane)+'"]').tap();await p.clock.runFor(2300);}
  else if(k===10){await p.clock.runFor(1500);await p.locator('.pr-cell.lit').tap();}
  else {
   const sequence=[];
   const clue=p.locator('#pr-clue');
   const advanceTo=async label=>{
    for(let step=0;step<60;step++){
     if((await clue.textContent())===label)return;
     await p.clock.runFor(50);
    }
    assert.equal(await clue.textContent(),label,'Workshop must reach each visible cue in order');
   };
   for(let i=1;i<=3;i++){
    await advanceTo('WATCH '+i+' / 3');
    const lit=p.locator('.pr-cell.lit');assert.equal(await lit.count(),1,'one visible memory cue');
    assert.equal(await lit.isDisabled(),true,'memory input locked during reveal');
    const symbol=await lit.getAttribute('data-trial');sequence.push(symbol);
    if(i===2){
     // Reproduce the runner scheduling delay that previously skipped WATCH 2.
     await new Promise(resolve=>setTimeout(resolve,750));
     assert.equal(await clue.textContent(),'WATCH 2 / 3');
     assert.equal(await lit.getAttribute('data-trial'),symbol);
    }
   }
   await advanceTo('REPEAT 0 / 3');
   for(let i=0;i<sequence.length;i++){
    const pad=p.locator('[data-trial="'+sequence[i]+'"]');assert.equal(await pad.isEnabled(),true);
    await pad.tap();await p.clock.runFor(180);
    assert.equal(await clue.textContent(),'REPEAT '+(i+1)+' / 3','accepted memory input '+(i+1));
   }
   assert.equal(parseInt(await p.locator('#pr-score').textContent()),300,'all three remembered symbols earn exactly 300 points');
   assert.equal(await p.locator('[data-trial]:enabled').count(),0,'completed sequence cannot score twice');
  }
  assert.ok(parseInt(await p.locator('#pr-score').textContent())>0,'new practice score '+k);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(capture)await capture(p,'new-'+k);
  await p.clock.runFor(21000);await p.locator('.pr-result').waitFor();assert.match(await p.locator('.pr-result p').textContent(),/No match coins/);
  await p.locator('[data-pr=quit]').last().tap();
 }
 assert.deepEqual(errors,[]);console.log('PARTY_ROYALE_EXPANSION_BROWSER_PASS: Sunset Harbor, four new interactive practice arenas, touch scoring, isolated results');
 }finally{await ctx.close()}
}
export async function testPartyRoyaleTagPractice(browser,origin,{capture}={}){
 const ctx=await browser.newContext({viewport:{width:320,height:780},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='rb-browser-fixture.invalid')return r.abort();return r.fulfill({status:200,contentType:'application/json',body:'null',headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}})});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.clock.install();await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});
 await p.locator('#pr-relaxed').selectOption('1');
 for(const kind of [12,13,14,15]){
  await p.locator('#pr-practice').selectOption(String(kind));await p.locator('[data-pr=practice]').tap();assert.ok(await p.locator('.pr-tag-stage').isVisible());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  if(kind===15){const index=await p.locator('.pr-cell.lit').getAttribute('data-trial');await p.clock.runFor(2000);await p.locator('[data-trial="'+index+'"]').tap()}
  else {await p.clock.runFor(kind===12?600:kind===13?1900:1020);await p.locator('.pr-cell.lit:not(:disabled)').tap()}
  assert.ok(parseInt(await p.locator('#pr-score').textContent())>0,'tag practice '+kind);if(capture)await capture(p,'practice-'+kind);
  await p.locator('.pr-header [data-pr=quit]').tap();
 }
 assert.deepEqual(errors,[]);console.log('PARTY_ROYALE_TAG_PRACTICE_BROWSER_PASS: four actual role mechanics, visible scores, narrow portrait');
 }finally{await ctx.close()}
}

// Test the actual player-facing result, independently of database mutations.
// The API fixtures deliberately vary the server response; the browser must
// never treat match points, a pending reply, or a losing seat as credited XP.
export async function testPartyRoyaleAccountDesign(browser,origin,{capture}={}){
 for(const width of [320,390]){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 const uid='a0000000-0000-4000-8000-000000000000',user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
 await ctx.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
 const code='AABBCCDDEEFF';let reward={status:'pending',xp:0},scenario='lobby',reads=0,version=0;
 let state=newRoom(uid,'Family 1',5,3,true,true,4,true);
 for(let i=1;i<4;i++)state=roomAction(state,'a0000000-0000-4000-8000-00000000000'+i,{action:'join',name:'Family '+(i+1)},Date.now(),42);
 const finish=()=>{state=roomAction(state,uid,{action:'start'},Date.now(),42);state.board.phase='finished';state.board.round=5;state.board.seats.forEach((s,i)=>{s.crowns=i%2===0?2:0;s.coins=24;s.last=450});version++};
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.origin===origin&&u.pathname==='/api/games/party-royale'){
  assert.equal(req.headers().authorization,'Bearer '+token);const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(q.code,code);
  if(q.action==='read')reads++;
  return route.fulfill({json:{ok:true,code,version,...roomView(state,uid,Date.now()),reward:scenario==='finished'?reward:null}});
 }
 if(u.origin===origin)return route.continue();if(u.hostname!=='rb-browser-fixture.invalid')return route.abort();
 return route.fulfill({json:u.pathname==='/auth/v1/user'?user:[],headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 });
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const checkWidth=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 const rejoin=async()=>{await p.reload({waitUntil:'domcontentloaded'});await p.locator('#pr-code').fill(code);await p.locator('[data-pr=online-join]').tap();await p.locator('.pr-online-banner').waitFor();await checkWidth()};
 await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});await p.locator('[data-account-reward-state="rules"]').waitFor();assert.match(await p.locator('[data-account-reward-state="rules"]').innerText(),/shared Rich ID account level/);await checkWidth();if(capture&&width===390)await capture(p,'setup');
 await rejoin();await p.locator('[data-account-reward-state="eligible-lobby"]').waitFor();const hues=await p.locator('.pr-lobby>div').evaluateAll(el=>el.map(x=>x.style.getPropertyValue('--player')));assert.deepEqual(hues,['#4cf4a3','#acffb8','#ffcc53','#ffeab1']);if(capture&&width===390)await capture(p,'lobby');
 finish();scenario='finished';await rejoin();await p.locator('[data-account-reward-state="pending"]').waitFor();assert.ok(!(await p.locator('.pr-final-account').innerText()).includes('Credited to'));
 reward={status:'awarded',xp:100};await p.locator('[data-account-reward-state="awarded"]').waitFor({timeout:10000});assert.ok(reads>0);assert.match(await p.locator('.pr-final-account').innerText(),/Credited to your shared Rich ID account level/);assert.equal(await p.locator('.pr-standing').count(),4);await checkWidth();if(capture&&width===390)await capture(p,'awarded');
 for(const [status,expected] of [['ineligible','ineligible'],['rejected','limited'],['failed','failed']]){reward={status,xp:0};await rejoin();await p.locator('[data-account-reward-state="'+expected+'"]').waitFor();assert.doesNotMatch(await p.locator('.pr-final-account').innerText(),/Credited to/)}
 state.board.seats.forEach((s,i)=>s.crowns=i%2===1?2:0);version++;reward={status:'awarded',xp:100};await rejoin();await p.locator('[data-account-reward-state="not-winner"]').waitFor();
 state.board.seats.forEach(s=>s.crowns=0);version++;await rejoin();await p.locator('[data-account-reward-state="tie"]').waitFor();
 assert.deepEqual(errors,[]);
 console.log('PARTY_ROYALE_ACCOUNT_DESIGN_PASS',width,'shared XP rules, eligible lobby, server pending-to-awarded, ineligible, limited, failed, loser, tie, no horizontal overflow');
 }finally{await ctx.close()}
 }
}

// Both game modes are usable with one signed-in human. The browser drives a real
// round with the same server reducer, then checks the distinct account receipt.
export async function testPartyRoyaleSoloAI(browser,origin,{capture}={}){
 for(const teams of [false,true]){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 const uid='a0000000-0000-4000-8000-000000000000',user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
 await ctx.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
 let state=null,version=0,reward=null,submitted=0;const code='AABBCCDDEEFF';
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin===origin&&u.pathname==='/api/games/party-royale'){
   const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
   try{const before=JSON.stringify(state);if(q.action==='create')state=newRoom(uid,q.name,q.turns,q.world,q.relaxed,q.teams??false,q.capacity??4,q.tagMode??false);
    else{assert.equal(q.code,code);state=roomAction(state,uid,q,Date.now(),42);if(q.action==='submit')submitted++}
    if(before!==JSON.stringify(state))version++;
    return route.fulfill({json:{ok:true,code,version,...roomView(state,uid,Date.now()),reward}});
   }catch(e){return route.fulfill({status:409,json:{ok:false,error:e.message}})}
  }
  if(u.origin===origin)return route.continue();if(u.hostname!=='rb-browser-fixture.invalid')return route.abort();
  return route.fulfill({json:u.pathname==='/auth/v1/user'?user:[],headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 });
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});if(teams){await p.locator('#pr-capacity').selectOption('8');await p.locator('#pr-teams').selectOption('2')}else await p.locator('#pr-teams').selectOption('0');
 await p.locator('#pr-name').fill('Solo Player');await p.locator('[data-pr=online-create]').tap();
 const lobby=p.locator('[data-account-reward-state="eligible-lobby"]');await lobby.waitFor();assert.match(await lobby.innerText(),teams?/100 ACCOUNT XP/:/150 ACCOUNT XP/);
 if(capture)await capture(p,teams?'ai-tag-lobby':'solo-lobby');
 await p.locator('[data-pr=online-start]').tap();await p.locator('[data-pr=roll]').waitFor();
 assert.equal(state.board.seats.filter(s=>s.bot).length,teams?7:3);
 if(teams)assert.ok(state.board.seats[state.board.crewCount].bot);
 await p.locator('[data-pr=roll]').tap();await p.waitForFunction(()=>!document.querySelector('[data-pr=roll]')||document.querySelector('[data-pr=skip]'));if(await p.locator('[data-pr=skip]').count())await p.locator('[data-pr=skip]').tap();
 await p.locator(teams?'.pr-cell.lit:not(:disabled)':'.pr-cell.lit.bonus').waitFor({timeout:15000});
 if(teams)assert.match(await p.locator('.pr-partner').innerText(),/AI TEAMMATE/);
 let scored=false;for(let tries=0;tries<6;tries++){try{await p.locator(teams?'.pr-cell.lit:not(:disabled)':'.pr-cell.lit.bonus').tap({force:true,timeout:1000})}catch{};const txt=await p.locator('#pr-score').textContent({timeout:600}).catch(()=>null);if(txt&&parseInt(txt)>0){scored=true;break}}
 assert.ok(scored);await p.locator('.pr-result').waitFor({timeout:30000});assert.equal(submitted,1);assert.ok(state.board.seats.slice(1).every(s=>s.bot));assert.equal(state.participation[0],1);
 // The actual full five-round flow is tested by the reducer; this fixture checks the terminal UI separately.
 state.board.phase='finished';state.board.round=5;state.board.seats.forEach((s,i)=>{s.crowns=i===0?5:0;s.coins=20});state.board.message='Championship complete';version++;reward={status:'awarded',xp:teams?100:150};
 await p.locator('[data-account-reward-state="awarded"]').waitFor({timeout:10000});assert.match(await p.locator('.pr-final-account').innerText(),teams?/\+100 ACCOUNT XP/:/\+150 ACCOUNT XP/);
 if(capture)await capture(p,teams?'ai-tag-awarded':'solo-awarded');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 console.log('PARTY_ROYALE_SOLO_AI_BROWSER_PASS',teams?'AI tag teammate, 100 XP':'AI solo rivals, 150 XP');
 }finally{await ctx.close()}
 }
}
import {upcomingTournaments,newTournament,registerTournament,advanceTournament,createTournamentRoom,tournamentView,checkInTournament,allCheckedIn} from '../apps/web/src/games/bizness-party-room/party-royale-tournament.ts';
export async function testPartyRoyaleTournamentBrowser(browser,origin,{capture}={}){
 for(const width of [320,390]){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 try{
 const uid='a0000000-0000-4000-8000-000000000000',user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
 await ctx.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
 const initial=Date.now(),slots=upcomingTournaments(initial),slot=slots.find(s=>s.format==='tag');let time=initial,s=newTournament(),rooms=[],version=0,current=null;
 const codeFor=st=>st==='heat-a'?'AABBCCDDEEAA':st==='heat-b'?'AABBCCDDEEBB':'AABBCCDDEECC';
 const listed=()=>({ok:true,events:slots.map(x=>tournamentView(x,x.key===slot.key?s:newTournament(),x.key===slot.key?rooms:[],uid,time)),serverTime:time});
 function sync(){s=advanceTournament(s,slot,rooms,time)}
 await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.origin===origin&&u.pathname==='/api/games/party-royale'){
  const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
  try{
   if(q.action==='tournament_list'){sync();return route.fulfill({json:listed()})}
   if(q.action==='tournament_register'||q.action==='tournament_withdraw'){assert.equal(q.event,slot.key);s=registerTournament(s,slot,uid,q.name,time,q.action==='tournament_withdraw');return route.fulfill({json:{ok:true,event:tournamentView(slot,s,rooms,uid,time)}})}
   if(q.action==='tournament_enter'){
    sync();let stage=s.stages.find(x=>x.key===q.stage);assert.ok(stage.entrants.some(m=>m.id===uid));current=rooms.find(x=>x.stage===q.stage);
    if(!current){s=checkInTournament(s,q.stage,uid,time);stage=s.stages.find(x=>x.key===q.stage);
     if(!allCheckedIn(stage))return route.fulfill({json:{ok:true,waiting:true,event:tournamentView(slot,s,rooms,uid,time)}});
     current={stage:q.stage,code:codeFor(q.stage),state:createTournamentRoom(slot,stage,time,42,'fixture-'+q.stage),expiresAt:time+4*3600000};rooms.push(current)}
    return route.fulfill({json:{ok:true,code:current.code,event:tournamentView(slot,s,rooms,uid,time)}});
   }
   assert.ok(current);assert.equal(q.code,current.code);current.state=roomAction(current.state,uid,q,time,42);version++;return route.fulfill({json:{ok:true,code:current.code,version,...roomView(current.state,uid,time),reward:current.state.board.phase==='finished'?(current.stage==='final'?{status:'awarded',xp:500}:{status:'qualifier',xp:0}):null}});
  }catch(e){return route.fulfill({status:409,json:{ok:false,error:e.message}})}
 }
 if(u.origin===origin)return route.continue();if(u.hostname!=='rb-browser-fixture.invalid')return route.abort();
 return route.fulfill({json:u.pathname==='/auth/v1/user'?user:[],headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 });
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});await p.locator('[data-pr=tournaments]').tap();
 const card=p.locator('.pr-tournament-card').filter({hasText:slot.title}).first();await card.locator('[data-pr=tournament-register]:not(:disabled)').waitFor();
 assert.equal(await p.locator('.pr-tournament-card').count(),6);assert.match(await card.locator('.pr-tourney-prize').innerText(),/500 ACCOUNT XP/);assert.match(await p.locator('.pr-tournament-card.solo').first().locator('.pr-tourney-prize').innerText(),/750 ACCOUNT XP/);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 if(capture&&width===390)await capture(p,'calendar');
 await p.locator('#pr-tournament-name').fill('Crown Leader');await card.locator('[data-pr=tournament-register]').tap();await card.locator('[data-pr=tournament-withdraw]').waitFor();assert.equal(s.members[0].name,'Crown Leader');if(capture&&width===390)await capture(p,'registered');
 await card.locator('[data-pr=tournament-withdraw]').tap();await card.locator('[data-pr=tournament-register]').waitFor();assert.equal(s.members.length,0);
 await card.locator('[data-pr=tournament-register]').tap();await card.locator('[data-pr=tournament-withdraw]').waitFor();
 for(let i=1;i<8;i++)s=registerTournament(s,slot,'test'+i,'Player '+(i+1),initial);
 time=slot.startsAt;await p.locator('[data-pr=tournament-refresh]').tap();await card.locator('[data-stage="heat-a"]').waitFor();assert.equal(await card.locator('.pr-bracket-stage').count(),2);if(capture&&width===390)await capture(p,'heats');
 await card.locator('[data-stage="heat-a"]').tap();await card.getByText('1 / 4 checked in',{exact:true}).waitFor();
 assert.equal(rooms.length,0);assert.equal(await p.locator('[data-pr=roll]').count(),0);
 const heat=s.stages[0];for(let i=1;i<heat.entrants.length;i++){time=slot.startsAt+(i===1?90000:i===2?300000:360000);s=checkInTournament(s,'heat-a',heat.entrants[i].id,time);}
 await p.locator('[data-pr=tournament-refresh]').tap();await p.locator('#pr-cup-countdown').waitFor();
 assert.equal(await p.locator('[data-pr=roll]').count(),0);time=current.state.startedAt;await p.locator('[data-pr=roll]').waitFor();assert.match(await p.locator('.pr-header').innerText(),/QUALIFIER A/);assert.equal(current.state.board.seats.length,4);if(capture&&width===390)await capture(p,'heat-match');
 // Full matches were replayed by the server unit test. Here finish fixtures are
 // used only to exercise player-facing progression and the final entry button.
 const finish=(r)=>{r.state.board=restoreBoard(r.state.board);r.state.board.phase='finished';r.state.board.round=r.state.board.turns;r.state.board.seats.forEach((x,i)=>{x.crowns=i%2===0?3:0;x.coins=40;x.last=400});r.state.participation=[5,5,5,5];r.state.finishedAt=r.state.startedAt+120000;return r};
 finish(current);let other=s.stages[1];for(const member of other.entrants)s=checkInTournament(s,'heat-b',member.id,time);other=s.stages[1];rooms.push(finish({stage:'heat-b',code:codeFor('heat-b'),state:createTournamentRoom(slot,other,time,42,'fixture-b'),expiresAt:time+4*3600000}));
 time+=120000;version++;await p.locator('[data-pr=tournaments]').waitFor({timeout:10000});await p.locator('[data-account-reward-state=qualifier]').waitFor();await p.locator('[data-pr=tournaments]').tap();await p.locator('[data-stage="final"]').waitFor();if(capture&&width===390)await capture(p,'final-bracket');
 for(const m of s.stages.find(x=>x.key==='final').entrants.filter(m=>m.id!==uid))s=checkInTournament(s,'final',m.id,time);await p.locator('[data-stage="final"]').tap();await p.locator('#pr-cup-countdown').waitFor();time=current.state.startedAt;await p.locator('[data-pr=roll]').waitFor();assert.match(await p.locator('.pr-header').innerText(),/GRAND FINAL/);assert.equal(current.state.board.turns,10);assert.ok(current.state.members.some(m=>m.id===uid));
 finish(current);current.state.participation=[10,10,10,10];current.state.finishedAt=current.state.startedAt+220000;time+=220000;version++;await p.locator('[data-account-reward-state=awarded]').waitFor({timeout:10000});assert.match(await p.locator('[data-account-reward-state=awarded]').innerText(),/500 ACCOUNT XP/);if(capture&&width===390)await capture(p,'cup-reward');
 assert.deepEqual(errors,[]);
 console.log('PARTY_ROYALE_TOURNAMENT_BROWSER_PASS',width,'calendar, register, withdraw, scheduled bracket, enter heat, qualify, enter final, no horizontal overflow');
 }finally{await ctx.close()}
 }
}

// Four independent authenticated browser fixtures arrive at different times.
// Nobody should lose a turn before all reserved humans have checked in.
export async function testPartyRoyaleStaggeredCheckIn(browser,origin){
 const contexts=[],pages=[],ids=Array.from({length:4},(_,i)=>'b0000000-0000-4000-8000-00000000000'+i);
 const base=Date.now(),slot=upcomingTournaments(base).find(s=>s.format==='tag');let time=slot.startsAt,s=newTournament(),rooms=[],version=0;
 for(let i=0;i<ids.length;i++)s=registerTournament(s,slot,ids[i],'Rival '+(i+1),base);
 s=advanceTournament(s,slot,rooms,time);
 try{
  for(let i=0;i<4;i++){
   const uid=ids[i],user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(base/1000)+3600;
   const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
   const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);
   await ctx.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
   await ctx.routeWebSocket('**/*',ws=>ws.close());await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===origin&&u.pathname==='/api/games/party-royale'){
     const q=req.postDataJSON();assert.equal(req.headers().authorization,'Bearer '+token);assert.ok(validBody(q));
     try{
      s=advanceTournament(s,slot,rooms,time);
      if(q.action==='tournament_list')return route.fulfill({json:{ok:true,events:[tournamentView(slot,s,rooms,uid,time)],serverTime:time}});
      if(q.action==='tournament_enter'){
       let room=rooms[0];if(!room){s=checkInTournament(s,'final',uid,time);const stage=s.stages[0];
        if(!allCheckedIn(stage))return route.fulfill({json:{ok:true,waiting:true,event:tournamentView(slot,s,rooms,uid,time)}});
        room={stage:'final',code:'C0FFEE123456',state:createTournamentRoom(slot,stage,time,42,'staggered'),expiresAt:time+4*3600000};rooms.push(room);
       }
       return route.fulfill({json:{ok:true,code:room.code,event:tournamentView(slot,s,rooms,uid,time)}});
      }
      const room=rooms[0];assert.ok(room);assert.equal(q.code,room.code);room.state=roomAction(room.state,uid,q,time,42);version++;
      return route.fulfill({json:{ok:true,version,code:room.code,...roomView(room.state,uid,time)}});
     }catch(e){return route.fulfill({status:409,json:{ok:false,error:e.message}})}
    }
    if(u.origin===origin)return route.continue();if(u.hostname!=='rb-browser-fixture.invalid')return route.abort();
    return route.fulfill({json:u.pathname==='/auth/v1/user'?user:[],headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   });
   const page=await ctx.newPage();pages.push(page);await page.goto(origin+'/bizness-party-room.html',{waitUntil:'domcontentloaded'});await page.locator('[data-pr=tournaments]').tap();await page.locator('[data-stage="final"]').waitFor();
  }
  for(let i=0;i<4;i++){
   time=slot.startsAt+[0,90000,300000,360000][i];
   await pages[i].locator('[data-stage="final"]').tap();
   if(i<3){await pages[i].getByText((i+1)+' / 4 checked in',{exact:true}).waitFor();assert.equal(rooms.length,0);assert.equal(await pages[i].locator('[data-pr=roll]').count(),0);}
   if(i===1){await pages[0].reload();await pages[0].locator('[data-pr=tournaments]').tap();await pages[0].getByText('2 / 4 checked in',{exact:true}).waitFor();await pages[0].locator('[data-stage="final"]').tap();await pages[0].getByText('2 / 4 checked in',{exact:true}).waitFor();assert.equal(rooms.length,0);}
  }
  for(const p of pages){await p.locator('#pr-cup-countdown').waitFor();assert.equal(await p.locator('[data-pr=roll]').count(),0);assert.match(await p.locator('.pr-header').innerText(),/ROUND 1/);}
  assert.equal(rooms.length,1);assert.equal(rooms[0].state.board.active,0);assert.equal(rooms[0].state.board.round,1);assert.equal(rooms[0].state.startedAt,time+15000);assert.deepEqual(rooms[0].state.members.map(m=>m.id),[ids[0],ids[2],ids[1],ids[3]]);
  time=rooms[0].state.startedAt;
  await pages[0].locator('[data-pr=roll]').waitFor();assert.ok(await pages[0].locator('[data-pr=roll]').isEnabled());
  for(const p of pages.slice(1))assert.equal(await p.locator('[data-pr=roll]').count(),0);
  assert.equal(rooms[0].state.board.active,0);
  console.log('PARTY_ROYALE_CHECKIN_BROWSER_PASS: four isolated sessions at 0/90/300/360 seconds, all round one, shared countdown, reconnect, exact tag seating, first turn intact');
 }finally{for(const ctx of contexts)await ctx.close()}
}
