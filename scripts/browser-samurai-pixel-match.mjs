import {spellPlan} from '../apps/web/src/pages/games/samurai-disciplines.ts';
import {fighterUltimate} from '../apps/web/src/pages/games/samurai-fighter-ultimate.ts';
import {elementalPresets} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {tideSchools,tideEffects} from '../apps/web/src/pages/games/samurai-tide.ts';
import {forgeWireId} from '../apps/web/src/pages/games/samurai-forge-wire.ts';
import {FUSION_SCHOOLS,fusionPlan} from '../apps/web/src/pages/games/samurai-fusions.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import assert from 'node:assert/strict';
import {createRankingFixture} from './browser-samurai-ranking-fixture.mjs';
export async function testPixelMatch(browser,origin,styleTest=false){
 const sockets=new Map(),count={input:0,snapshot:0};let previousGuestAction=null,latestHostFrame=null;
 const familyInputs=new Map();
 const fixtureCode='A12B34C56DEF',fixtureId='98fa0111-1111-4111-8111-111111111111';
 const elementTest=typeof styleTest==='object'&&styleTest!==null?styleTest:null;
 const ranking=elementTest?.action==='rankings'?await createRankingFixture(origin,fixtureId,fixtureCode):null;
 const swapped=typeof styleTest==='string'&&styleTest.endsWith('-guest');
 const comet=typeof styleTest==='string'&&styleTest.startsWith('comet');
 const styleId=comet?'style:comet':'style:flash';
 const transport=`
  export async function openPixelTransport(action,code,receive,status){
    const seat=action==='create'?'host':action==='seat'?(sessionStorage.getItem('rb-fixture-seat')||'guest'):action==='matchmake'?sessionStorage.getItem('rb-fixture-role'):'guest';sessionStorage.setItem('rb-fixture-seat',seat);if(action!=='seat')sessionStorage.setItem('rb-fixture-source',action==='matchmake'?'public':'private');
    if(action!=='matchmake'&&seat==='guest'&&code!=='${fixtureCode}')throw Error('Invite unavailable');
    const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/__samurai_fixture?seat='+seat);
    ws.onmessage=e=>{const x=JSON.parse(e.data);if('ready' in x)status(x.ready,x.detail);else receive(new Uint8Array(x.bytes),x.sender);};
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    return {seat,id:'${fixtureId}',code:'${fixtureCode}',source:sessionStorage.getItem('rb-fixture-source')||'private',ownerId:seat==='host'?'98fa0222-1111-4111-8111-111111111111':'98fa0333-1111-4111-8111-111111111111',send:async (bytes,reliable)=>ws.send(JSON.stringify({bytes:Array.from(bytes),reliable})),close:async()=>ws.close()};
  }
  export async function cancelPixelMatchmaking(){return {ok:true,cancelled:true};}
  export async function leavePixelMatchmaking(){return {ok:true,left:true};}`;
 const [hostBrowser,guestBrowser]=await Promise.all([browser.browserType().launch(),browser.browserType().launch()]);
 const width=elementTest?.phoneWidth===320?320:390,height=width===320?568:844;
 const ctxA=await hostBrowser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const ctxB=await guestBrowser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'});
 try{
  for(const [i,ctx] of [ctxA,ctxB].entries()){
   await ctx.route('**/*',async r=>{
    if(ranking){const url=new URL(r.request().url());if(url.pathname==='/api/games/samurai-pixel-results'||url.origin==='https://rb-browser-fixture.invalid')return ranking.route(r,i);}
    const u=new URL(r.request().url());
    if(u.origin!==origin)return r.abort();
    if(/samurai-pixel-transport-.*\.js$/.test(u.pathname))return r.fulfill({contentType:'text/javascript',body:transport});
    return r.continue();
   });
   await ctx.routeWebSocket(/__samurai_fixture\?seat=/,ws=>{
    const seat=new URL(ws.url()).searchParams.get('seat');
    const peer=seat==='host'?'guest':'host';sockets.set(seat,ws);
    for(const socket of sockets.values())socket.send(JSON.stringify({ready:sockets.size===2}));
    ws.onMessage(bytes=>{
     const sent=JSON.parse(bytes);let body=sent.bytes;
     if(elementTest?.action==='version'){const packet=JSON.parse(Buffer.from(body).toString('utf8'));body=Array.from(Buffer.from(JSON.stringify({...packet,v:15})));}
     if(elementTest?.action==='forge'){const json=Buffer.from(body).toString('utf8');assert.ok(!json.includes('DEVICE ONLY HOST')&&!json.includes('DEVICE ONLY GUEST'),'Private fighter names never travel in transport');}
     assert.equal(sent.reliable,seat==='guest','Guest input uses ordered reliable data; snapshots remain replaceable');
     if(seat==='host')count.snapshot++;else count.input++;
     if(['family','mobility','chain'].includes(elementTest?.action)){const packet=JSON.parse(Buffer.from(body).toString('utf8'));if(seat==='host')latestHostFrame=packet;else for(const a of packet.actions??[])familyInputs.set(a.action,(familyInputs.get(a.action)??0)+1);}
     if(elementTest?.action==='reconnect'||elementTest?.action==='public-recovery'){
      const packet=JSON.parse(Buffer.from(body).toString('utf8'));
      if(seat==='host')latestHostFrame=packet;
      if(seat==='guest'&&packet.actions?.length)previousGuestAction=[...body];
     }
     sockets.get(peer)?.send(JSON.stringify({sender:seat,bytes:body}));
    });
    ws.onClose(()=>{if(sockets.get(seat)===ws)sockets.delete(seat);sockets.get(peer)?.send(JSON.stringify({ready:false}));});
   });
  }
  const [host,guest]=await Promise.all([ctxA.newPage(),ctxB.newPage()]);
  if(['family','mobility','chain'].includes(elementTest?.action))await host.clock.install();
  for(const [i,page] of [host,guest].entries()){
   if(ranking)await ranking.seed(page,i);
   await page.addInitScript(i=>{Math.random=()=>.5;sessionStorage.setItem('rb-fixture-role',i===0?'host':'guest');},i);
   await page.goto(origin+'/rich-samurais-son-ninja.html');
   if(elementTest){await page.locator('#quickPrivate').click();assert.equal(await page.locator('#mode').inputValue(),'match');assert.equal(await page.locator('#pixelSchool').inputValue(),'fire');assert.match(await page.locator('#pixelSkillCount').textContent(),/10\/10/);}else await page.locator('#mode').selectOption('match');
  }
  if(!elementTest){for(const page of [host,guest])await page.locator('#pixelSchool').selectOption('none');}
  if(elementTest){
   for(const [i,page] of [host,guest].entries()){
    const school=elementTest.schools[i];
    await page.locator('#pixelFighter').selectOption('element:'+school);
    assert.equal(await page.locator('#pixelSchool').inputValue(),school);
    await page.locator('#pixelSkillCount').click();
    if(school==='fire'){assert.match(await page.locator('#pixelSkillCount').textContent(),/10\/10/,'Default prepared school survives fighter selection');await page.locator('#pixelClearSkills').click();}
    else assert.match(await page.locator('#pixelSkillCount').textContent(),/0\/10/,'New school starts empty');
    await page.locator('[data-pixel-node="0"]').click();
    assert.match(await page.locator('#pixelSkillCount').textContent(),/1\/10/);
    await page.locator('#pixelAllSkills').click();
    assert.match(await page.locator('#pixelSkillCount').textContent(),/10\/10/);
    if(elementTest.slots&&!elementTest.direct)await page.locator('#pixelSkillSlot').selectOption(String(elementTest.slots[i]));
    if(elementTest.action==='forge'){
     const profile=elementTest.profiles[i],name=i===0?'DEVICE ONLY HOST':'DEVICE ONLY GUEST';
     await page.locator('#pixelForgePanel summary').click();
     for(const [id,key] of [['pixelForgeAppearance','appearance'],['pixelForgeStyle','style'],['pixelForgePalette','palette'],['pixelForgeForm','form'],['pixelForgeSkin','skinTone']])await page.locator('#'+id).selectOption(profile[key]??'');
     await page.locator('#pixelForgeName').fill(name);
     const portrait=await page.locator('#pixelForgePortrait').evaluate(c=>c.toDataURL());
     await page.locator('#pixelForgeSave').click();
     assert.equal(await page.locator('#pixelFighter').inputValue(),forgeWireId(profile));
     assert.equal(await page.locator('#pixelPortrait').evaluate(c=>c.toDataURL()),portrait,'Draft and equipped fighter have same art');
     assert.match(await page.locator('#pixelForgeStatus').textContent(),/Saved a copy/);
     const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('rb-samurai-pixel-roster-v1')));
     assert.equal(stored.length,1);assert.equal(stored[0].name,name);
     await page.locator('#pixelFighter').selectOption('original');await page.locator('#pixelSavedFighter').selectOption(stored[0].id);
     assert.equal(await page.locator('#pixelFighter').inputValue(),forgeWireId(profile));
    }
   }
  }
  if(styleTest&&!elementTest){await host.locator('#pixelFighter').selectOption(swapped?'style:iron':styleId);await guest.locator('#pixelFighter').selectOption(swapped?styleId:'style:iron');}
  if(elementTest?.action==='public-recovery'||ranking){
   await Promise.all([host.locator('#pixelFind').click(),guest.locator('#pixelFind').click()]);
   await Promise.all([host,guest].map(p=>p.waitForFunction(code=>document.querySelector('#pixelCode').value===code,fixtureCode)));
   console.log('MATCH_PUBLIC_UI_PASS both accounts use Find without entering an invite');
  }else{
   await host.locator('#pixelCreate').click();
   await host.waitForFunction(code=>document.querySelector('#pixelCode').value===code,fixtureCode);
   await guest.locator('#pixelCode').fill(fixtureCode);await guest.locator('#pixelJoin').click();
  }
  if(elementTest?.action==='version'){
   for(const p of [host,guest]){await p.getByText('Game version mismatch. Both players must refresh to the same Havoc build before fighting.').waitFor();assert.equal(await p.locator('#start').isDisabled(),true);assert.notEqual(await p.locator('#app').getAttribute('data-gameplay-active'),'true');}
   console.log('MATCH_VERSION_PASS both seats reject obsolete packet before battle starts');return;
  }
  await host.getByText('Both players connected.').waitFor();
  assert.equal(await guest.locator('#start').isDisabled(),true,'Guest cannot start a round');
  await host.locator('#start').click();
  await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');
  // The first live snapshot can still be paused during the round fence handshake.
  // Inputs are intentionally discarded until the neutral fresh acknowledgement.
  // Wait for both sides' actual resumed state before testing held movement.
  await guest.waitForFunction(()=>document.querySelector('#pixelStatus').textContent==='Connected · live fight');
  if(ranking){
   // Actual game runtime, no simulated health/KO/phase or direct body edits.
   const health=(page,side)=>page.locator('#p'+side+'Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   await guest.evaluate(()=>document.activeElement.blur());
   for(let strike=0;strike<18&&await health(host,1)>0;strike++){
    await host.waitForTimeout(650);
    const direction=await host.locator('#fightCanvas').evaluate(c=>+c.dataset.p1X<+c.dataset.p2X?'a':'d');
    await guest.keyboard.down(direction);
    await host.waitForFunction(()=>Math.abs(+document.querySelector('#fightCanvas').dataset.p1X-+document.querySelector('#fightCanvas').dataset.p2X)<=22);
    await guest.keyboard.up(direction);
    const before=await health(host,1);await guest.keyboard.press('k');
    await host.waitForFunction(before=>+document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow')<before,before,{timeout:3000});
   }
   assert.equal(await health(host,1),0,'Actual guest KO');
   await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='false');
   assert.equal(await health(guest,1),0);
   for(const page of [host,guest]){
    const control=page.locator('[data-rank-confirm]');
    await control.waitFor({state:'visible'});assert.ok(await control.isEnabled());
    assert.match(await page.locator('[data-rank-receipt]').textContent(),/0–100/);
   }
   await host.locator('[data-rank-confirm]').click();
   await host.waitForFunction(()=>document.querySelector('[data-rank-confirm-status]').textContent.includes('Waiting for the other player'));
   await guest.locator('[data-rank-confirm]').click();
   await guest.waitForFunction(()=>document.querySelector('[data-rank-confirm-status]').textContent.includes('Both agreed'));
   await host.locator('[data-rank-confirm]').click();
   await host.waitForFunction(()=>document.querySelector('[data-rank-confirm-status]').textContent.includes('Both agreed'));
   for(const [i,page] of [host,guest].entries()){
    await page.locator('#pixelRankOpen').click();
    await page.waitForFunction(()=>document.querySelector('[data-rank-status]').textContent.includes('Your standing:'));
    assert.match(await page.locator('[data-rank-status]').textContent(),i===0?/#2 · 0 points/:/#1 · 3 points/);
    assert.match(await page.locator('[data-rank-board]').textContent(),/1W 0L 0D/);
    assert.match(await page.locator('[data-rank-history]').textContent(),i===0?/LOSS.*0–100.*Counted/:/WIN.*100–0.*Counted/);
   }
   await ranking.verify();
   console.log('MATCH_RANKINGS_BROWSER_PASS actual two-account public KO, both confirmation controls visible, pending then agreed, exact 0–100 evidence, winner #1 and loser #2, personal histories from isolated SQL');
   for(const [i,page] of [host,guest].entries()){
    await page.locator('#pixelReplayOpen').click();
    const replay=page.locator('[data-replay-id]').first();await replay.waitFor({state:'visible'});await replay.click();
    const seek=page.locator('[data-replay-seek]');await seek.waitFor({state:'visible'});
    const stored=await page.evaluate(()=>new Promise((resolve,reject)=>{
     const db=indexedDB.open('rb-havoc-replay-v1',1);db.onerror=()=>reject(db.error);db.onsuccess=()=>{
      const owner=JSON.parse(localStorage.getItem('rich-bizness-auth')).user.id,req=db.result.transaction('replays').objectStore('replays').get(owner);
      req.onsuccess=()=>{const replay=req.result[0],last=replay.frames.at(-1);db.result.close();resolve({hp:last.hp,at:last.at,frames:replay.frames.length});};req.onerror=()=>reject(req.error);
     };
    }));
    assert.deepEqual(stored.hp,[0,100],'Actual KO final persisted frame');
    const max=Number(await seek.getAttribute('max'));assert.ok(max>0);
    await seek.evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));},max);
    assert.ok(Math.abs(Number(await seek.inputValue())-max)<.001,'Seek can reach the exact final recorded tick');
    const hp=await page.locator('[data-replay-hp]').textContent();
    assert.match(hp,/HP 0 \/ 100/,'Actual KO final replay health');
    console.log('MATCH_RANKINGS_REPLAY_PASS',i===0?'host phone':'guest PC',max,hp);
   }
   return;
  }
  if(styleTest&&!elementTest){
   for(const page of [host,guest]){
    assert.equal(await page.locator('#fightCanvas').getAttribute('data-p1-fighter'),swapped?'style:iron':styleId);
    assert.equal(await page.locator('#fightCanvas').getAttribute('data-p2-fighter'),swapped?styleId:'style:iron');
    assert.equal(await page.locator('#pixelFighter').isDisabled(),true,'Roster locked during the fight');
   }
  }
  if(elementTest?.action==='forge'){
   const board=page=>page.locator('#fightCanvas'),hp=async(page,side)=>Number(await page.locator('#p'+side+'Life').evaluate(e=>e.parentElement.getAttribute('aria-valuenow')));
   for(const [i,profile] of elementTest.profiles.entries()){
    const side=i+1,wire=forgeWireId(profile);
    for(const page of [host,guest]){
     await page.waitForFunction(({side,wire})=>document.querySelector('#fightCanvas').dataset['p'+side+'Fighter']===wire,{side,wire});
     for(const [key,field] of [['Style','style'],['Gear','form'],['Appearance','appearance'],['Palette','palette'],['Skin','skinTone']])assert.equal(await board(page).getAttribute('data-p'+side+'-'+key.toLowerCase()),profile[field]??'');
     assert.ok(await page.locator('#pixelForgeUse').isDisabled());assert.ok(await page.locator('#pixelForgeStyle').isDisabled());
    }
   }
   // Attempt to change the equipped fighter from a disabled dropdown. The existing
   // host-authoritative round retains its original canonical fighter recipe.
   await guest.locator('#pixelFighter').evaluate(e=>{e.value='original';e.dispatchEvent(new Event('change',{bubbles:true}));});
   assert.equal(await guest.locator('#pixelFighter').inputValue(),forgeWireId(elementTest.profiles[1]));
   const touch=await ctxA.newCDPSession(host);
   const press=async(page,kind)=>{
    if(page===host){const b=await page.locator('[data-action='+kind+']').boundingBox();await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:1}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    else await page.keyboard.press({quick:'j',heavy:'k','low-strike':'u'}[kind]);
   };
   for(const [i,page] of [host,guest].entries()){
    const side=i+1,target=i===0?2:1;await page.evaluate(()=>document.activeElement.blur());await host.waitForTimeout(1200);
    await page.keyboard.down(i===0?'d':'a');
    await host.waitForFunction(()=>Math.abs(+document.querySelector('#fightCanvas').dataset.p1X-+document.querySelector('#fightCanvas').dataset.p2X)<=21);
    await page.keyboard.up(i===0?'d':'a');const before=await hp(host,target);
    await press(page,'quick');
    await host.waitForFunction(({side,target,before})=>+document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow')<before&&document.querySelector('#fightCanvas').dataset['p'+side+'Pose']==='quick',{side,target,before});
    if(elementTest.profiles[i].form==='bare hands'){
     await page.waitForFunction(()=>document.querySelector('[data-action=quick] span').textContent==='Twin Palm');
     await press(page,'quick');
     await page.waitForFunction(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Pose']==='twin-palm',side);
     await page.waitForFunction(()=>document.querySelector('[data-action=heavy] span').textContent==='Comet Heel');
     await press(page,'heavy');
     await host.waitForFunction(({side,target})=>document.querySelector('#fightCanvas').dataset['p'+side+'Pose']==='comet-heel'&&document.querySelector('#fightCanvas').dataset['p'+target+'Pose']==='knockdown',{side,target});
     await guest.waitForFunction(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Pose']==='comet-heel',side);
     assert.ok(await hp(host,target)<=before-25);
     assert.ok(Number(await page.locator("#combo").textContent())>=3,"Bare hands combo count reflects actual three clean contacts");
    }
    console.log('MATCH_FORGE_PASS',elementTest.profiles[i].style,elementTest.profiles[i].form,'seat',side,'synced outfit and actual damage');
   }
   assert.equal(await host.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),null);return;
  }
  if(elementTest){
   const hp=async(page,side)=>Number(await page.locator('#p'+side+'Life').evaluate(e=>e.parentElement.getAttribute('aria-valuenow')));
   const aura=async(page,side)=>Number(await page.locator('#aura'+side).evaluate(e=>parseFloat(e.style.width)));
   const both=async(fn,arg)=>{await Promise.all([host,guest].map(p=>p.waitForFunction(fn,arg,{timeout:3500})));};
   const close=async(page,side)=>{await host.waitForFunction(()=>{const d=document.querySelector('#fightCanvas').dataset;return Number(d.p1Y)===0&&Number(d.p2Y)===0;},undefined,{timeout:4500});const pos=await host.locator('#fightCanvas').evaluate(e=>[Number(e.dataset.p1X),Number(e.dataset.p2X)]);if(Math.abs(pos[0]-pos[1])<=22)return;const key=pos[side-1]<pos[side===1?1:0]?'d':'a';await page.keyboard.down(key);await host.waitForFunction(()=>Math.abs(Number(document.querySelector('#fightCanvas').dataset.p2X)-Number(document.querySelector('#fightCanvas').dataset.p1X))<=22,undefined,{timeout:4000});await page.keyboard.up(key);};
   const touch=await ctxA.newCDPSession(host);
   async function press(page,kind){
    if(page===host){const b=await page.locator('[data-action='+kind+']').boundingBox();assert.ok(b&&b.y>=0&&b.y+b.height<=height,'In-arena power control fits the phone');await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:2}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    else await page.keyboard.press({special:'i',technique:'p',ultimate:'y',awaken:'b',quick:'j',heavy:'k','low-strike':'u','low-kick':'o',dash:'Shift',throw:'t',guard:'l',flight:'g'}[kind]);
   }
   const railTap=(page,id)=>page===host?page.locator(id).tap():page.locator(id).click();
   async function railArt(page,slot){
    const desired=slot<0?'skill-standard':'skill-'+slot,cast=page.locator('#quickArtCast');
    for(let tries=0;tries<11&&await cast.getAttribute('data-cast')!==desired;tries++){
     const before=await cast.getAttribute('data-cast');await railTap(page,'#quickArtCycle');
     await page.waitForFunction(before=>document.querySelector('#quickArtCast').dataset.cast!==before,before);
    }
    assert.equal(await cast.getAttribute('data-cast'),desired);await railTap(page,'#quickArtCast');assert.ok(await page.locator('#skillDeck').isHidden());
   }
   async function railFusion(page,plan){
    const name=page.locator('#quickFusionName');
    for(let tries=0;tries<7&&await name.textContent()!==plan.name;tries++){
     const before=await name.textContent();await railTap(page,'#quickFusionCycle');
     await page.waitForFunction(before=>document.querySelector('#quickFusionName').textContent!==before,before);
    }
    assert.equal(await name.textContent(),plan.name);await railTap(page,'#quickFusionCast');assert.ok(await page.locator('#skillDeck').isHidden());
   }
   if(elementTest.action==='reconnect'||elementTest.action==='public-recovery'){
    const board=page=>page.locator('#fightCanvas');
    const state=async()=>({p1:await hp(host,1),p2:await hp(host,2),a1:await aura(host,1),a2:await aura(host,2),timer:await host.locator('#timer').textContent(),x1:await board(host).getAttribute('data-p1-x'),x2:await board(host).getAttribute('data-p2-x'),terrain:await board(host).getAttribute('data-terrain')});
    const awaitLive=async()=>{await host.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true'&&!document.querySelector('#pixelStatus').textContent.includes('Waiting'),undefined,{timeout:5000});await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true'&&document.querySelector('#pixelStatus').textContent.includes('live'),undefined,{timeout:5000});};
    await awaitLive();await close(guest,2);const before=await hp(host,1);await press(guest,'quick');await both(before=>+document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow')<before,before);
    await host.waitForTimeout(500);const oldAction=previousGuestAction,oldLink=latestHostFrame.link.slice(0,3);assert.ok(oldAction&&oldLink);
    for(const socket of sockets.values())socket.send(JSON.stringify({ready:false,detail:'reconnecting'}));
    await host.waitForTimeout(180);const paused=await state();
    if(process.env.RB_HAVOC_RECONNECT_ART)await host.screenshot({path:process.env.RB_HAVOC_RECONNECT_ART+'/Paused.png'});
    await host.keyboard.down('d');await guest.keyboard.press('j');await host.waitForTimeout(1300);await host.keyboard.up('d');
    assert.deepEqual(await state(),paused,'Transport loss freezes health, Aura, terrain, timer and position; no queued outage input');
    for(const socket of sockets.values())socket.send(JSON.stringify({ready:true,detail:'connected'}));
    await awaitLive();assert.notDeepEqual(latestHostFrame.link.slice(0,3),oldLink,'New fence on reconnect');
    sockets.get('host').send(JSON.stringify({sender:'guest',bytes:oldAction}));await host.waitForTimeout(360);
    assert.equal(await hp(host,1),paused.p1,'Previously accepted packet cannot hit again after reconnect');
    const afterRecover=await hp(host,1);await close(guest,2);await press(guest,'quick');await both(before=>+document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow')<before,afterRecover);
    console.log('MATCH_RECONNECT_FENCE_PASS actual round paused; replay rejected; fresh input connects');
    await host.waitForTimeout(420);
    const saved=await state(),runRound=latestHostFrame.link.slice(0,2);
    // Reload the guest browser and reclaim its existing code. Host never resets.
    await guest.reload();await guest.locator('#quickResume').click();
    await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true',undefined,{timeout:8000});await awaitLive();
    assert.deepEqual(latestHostFrame.link.slice(0,2),runRound,'Guest reload preserves host run and round');
    for(const i of [1,2]){assert.equal(await hp(guest,i),i===1?saved.p1:saved.p2);assert.equal(await aura(guest,i),i===1?saved.a1:saved.a2);}
    assert.equal(await board(guest).getAttribute('data-terrain'),saved.terrain);
    if(process.env.RB_HAVOC_RECONNECT_ART)await guest.screenshot({path:process.env.RB_HAVOC_RECONNECT_ART+'/Recovered.png'});
    console.log('MATCH_GUEST_RELOAD_PASS fresh browser recovered same health, Aura, terrain and round');
    // Terminal loss on the host: reissue a seat grant through the visible recovery button,
    // but retain the host authority and simulation in the open page.
    const beforeSeat=await state();sockets.get('host').send(JSON.stringify({ready:false,detail:'disconnected'}));
    await host.locator('#pixelReconnect').waitFor({state:'visible'});
    await host.locator('#pixelReconnect').tap();await awaitLive();
    assert.deepEqual(latestHostFrame.link.slice(0,2),runRound);assert.equal(await hp(host,1),beforeSeat.p1);assert.equal(await hp(host,2),beforeSeat.p2);
    console.log('MATCH_SEAT_RECOVERY_PASS host reconnect button preserves same run, round and damage');
    const stable=await state(),oldFence=latestHostFrame.link[2],seqBefore=latestHostFrame.seq;
    await host.reload();await host.locator('#quickResume').waitFor({state:'visible',timeout:8000});
    // The original guest must pause until the same host resumes, without a new round.
    const checkpoint=await host.evaluate(()=>JSON.parse(sessionStorage.getItem('rb-havoc-seat-recovery-v1')));
    assert.equal(checkpoint.seat,'host');assert.equal(checkpoint.host.p1,stable.p1);assert.equal(checkpoint.host.p2,stable.p2);assert.equal(checkpoint.host.energy1,stable.a1);assert.equal(checkpoint.host.energy2,stable.a2);
    assert.equal(checkpoint.source,elementTest.action==='public-recovery'?'public':'private');assert.equal(checkpoint.host.link[0],runRound[0]);
    const waiting=await guest.locator('#timer').textContent();await guest.waitForTimeout(1100);assert.equal(await guest.locator('#timer').textContent(),waiting);
    if(elementTest.action==='public-recovery'){
     await host.locator('#quickPrivate').click();await host.locator('#pixelFind').click();
    }else await host.locator('#quickResume').click();
    await awaitLive();
    assert.deepEqual(latestHostFrame.link.slice(0,2),runRound,'Host reload resumes original run and round');
    assert.ok(latestHostFrame.link[2]>oldFence&&latestHostFrame.seq>seqBefore,'Reload preserves sequence and fences old inputs');
    assert.equal(await hp(host,1),stable.p1);assert.equal(await hp(host,2),stable.p2);assert.equal(await aura(host,1),stable.a1);assert.equal(await aura(host,2),stable.a2);assert.equal(await board(host).getAttribute('data-terrain'),stable.terrain);
    sockets.get('host').send(JSON.stringify({sender:'guest',bytes:oldAction}));await host.waitForTimeout(250);assert.equal(await hp(host,1),stable.p1);
    console.log('MATCH_HOST_RELOAD_PASS exact host checkpoint, same seat, round, Aura, health, terrain and sequence');
    // Save an already committed elemental attack before its first impact.
    await close(host,1);await host.waitForTimeout(300);
    const initialAura=await aura(host,1),initialHp=await hp(host,2),cost=spellPlan(elementTest.schools[0],{skills:1023,points:0,milestones:0}).cost;assert.ok(initialAura>=cost);
    await host.evaluate(()=>{document.querySelector('[data-action=special]').click();location.reload();});
    await host.locator('#quickResume').waitFor({state:'visible',timeout:8000});
    const midCast=await host.evaluate(()=>JSON.parse(sessionStorage.getItem('rb-havoc-seat-recovery-v1')));
    assert.equal(midCast.host.energy1,initialAura-cost);assert.equal(midCast.host.p2,initialHp);assert.ok(midCast.host.powers[0].pulses.length>0,'Committed pulses preserved, not discarded or replayed');
    await host.locator('#quickResume').click();await awaitLive();
    await both(before=>+document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow')<before,initialHp);
    await host.waitForTimeout(1100);assert.equal(await aura(host,1),initialAura-cost,'Restored attack paid once');
    console.log('MATCH_HOST_MID_CAST_RELOAD_PASS committed pulse resumed and spent Aura once');

    // Finish via actual normal combat, then both sides must consent to a rematch.
    for(let i=0;i<20&&await hp(host,1)>0;i++){
     await close(guest,2);const previous=await hp(host,1);await press(guest,'quick');
     await both(previous=>+document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow')<previous,previous);
     await host.waitForTimeout(370);
    }
    assert.equal(await hp(host,1),0,'Actual play reaches round completion');
    await guest.getByRole('button',{name:'Ready for rematch',exact:true}).waitFor();
    assert.equal(await host.locator('#start').isDisabled(),true,'Host cannot force a rematch');
    if(process.env.RB_HAVOC_RECONNECT_ART){await guest.locator('#start').scrollIntoViewIfNeeded();await guest.screenshot({path:process.env.RB_HAVOC_RECONNECT_ART+'/Rematch.png'});}
    const priorRound=latestHostFrame.link[1];await guest.locator('#start').click();
    await host.getByRole('button',{name:'Start rematch',exact:true}).waitFor();await host.locator('#start').click();await awaitLive();
    assert.equal(await hp(host,1),100);assert.equal(await hp(host,2),100);assert.equal(await hp(guest,1),100);assert.ok(latestHostFrame.link[1]>priorRound);
    sockets.get('host').send(JSON.stringify({sender:'guest',bytes:oldAction}));await host.waitForTimeout(300);assert.equal(await hp(host,1),100);
    console.log('MATCH_MUTUAL_REMATCH_PASS real KO, guest ready, same invite fresh health and old actions rejected');
    return;
   }
   if(elementTest.action==='evolution'){
    for(const [i,page] of [host,guest].entries()){
     const side=i+1,target=i===0?2:1;
     await page.evaluate(()=>document.activeElement.blur());
     for(let j=0;j<3;j++){await close(page,side);const before=await hp(host,target);await press(page,'quick');await both(({target,before})=>+document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow')<before,{target,before});await host.waitForTimeout(410);}
     const pre=await aura(host,side);assert.ok(pre>=90,'Actual melee builds evolution Aura');
     await press(page,'awaken');await both(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Awake']!=='',side);await host.waitForTimeout(700);
     const first=await aura(host,side);assert.equal(first,pre-60);
     await press(page,'awaken');await both(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Evolution']==='true',side);
     assert.equal(await aura(host,side),first-30);assert.equal(await aura(guest,side),first-30);
     console.log('MATCH_EVOLUTION_PASS',side,elementTest.schools[i],'host/guest form and 30 Aura cost');
     await host.waitForTimeout(350);
    }
    return;
   }
   if(elementTest.action==='precision-footwork'){
    for(const [i,defender] of [host,guest].entries()){
     const attacker=i===0?guest:host,side=i+1,target=i===0?2:1;
     await host.waitForTimeout(1200);await close(attacker,target);
     const before=await hp(host,side),counterHp=await hp(host,target);
     const coords=await host.locator('#fightCanvas').evaluate(e=>[+e.dataset.p1X,+e.dataset.p2X]);
     const away=coords[i]<coords[1-i]?'a':'d';
     await attacker.evaluate(()=>document.activeElement.blur());await defender.evaluate(()=>document.activeElement.blur());
     await press(attacker,'heavy');
     await host.waitForFunction(target=>document.querySelector('#fightCanvas').dataset['p'+target+'Pose']==='wind',target);
     await defender.keyboard.down(away);await press(defender,'dash');await defender.keyboard.up(away);
     await both(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Backstep']==='true',side);
     assert.equal(await hp(host,side),before,'Actually stepped out of the strike, no chip or health loss');
     assert.equal(await defender.locator('[data-action=quick] span').textContent(),'Return Strike');
     await press(defender,'quick');
     try{await both(({target,counterHp})=>+document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow')<counterHp,{target,counterHp});}
     catch(err){console.log('RETURN_STRIKE_FAILURE',side,await host.locator('#fightCanvas').evaluate(e=>({p1X:e.dataset.p1X,p2X:e.dataset.p2X,p1Pose:e.dataset.p1Pose,p2Pose:e.dataset.p2Pose,backstep1:e.dataset.p1Backstep,backstep2:e.dataset.p2Backstep,cue:document.querySelector('#fightCue')?.textContent})));throw err;}
     assert.equal(counterHp-await hp(host,target),11,'Real chase counter damage');
     assert.equal(await host.locator('#fightCanvas').getAttribute('data-p'+side+'-backstep'),'false','Single use');
     console.log('MATCH_PRECISION_FOOTWORK_PASS',side,'dodge and return counter synchronized');
    }
    return;
   }
   if(elementTest.action==='tide'){
    for(const [i,page] of [host,guest].entries()){
     const side=i+1,target=i===0?2:1,school=elementTest.schools[i];
     await page.evaluate(()=>document.activeElement.blur());await close(page,side);
     await press(page,'low-kick');
     await both(i=>JSON.parse(document.querySelector('#fightCanvas').dataset.tides||'[]').some(s=>s[0]===i&&s[1]>0),i);
     await host.waitForTimeout(440);await close(page,side);const before=await hp(host,target);
     await press(page,'technique');
     await both(({i,kind})=>JSON.parse(document.querySelector('#fightCanvas').dataset.tides||'[]').some(s=>s[0]===i&&s[1]===0&&s[2]===kind),{i,kind:tideSchools.indexOf(school)});
     await both(({target,before})=>+document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow')<before,{target,before});
     const delta=before-await hp(host,target);assert.ok(delta>=tideEffects[school].bonus+1);
     console.log('MATCH_TIDE_PASS',school,'seat',side,'damage',delta);
     await host.waitForTimeout(1300);
    }
    return;
   }
   if(elementTest.action==='puppet-reload'){
    await close(host,1);await press(host,'technique');
    await both(()=>JSON.parse(document.querySelector('#fightCanvas').dataset.puppets||'[]').some(s=>s[0]===0&&s[1]===4&&s[3].length===4));
    await host.reload();await host.locator('#quickResume').waitFor({state:'visible',timeout:8000});
    const saved=await host.evaluate(()=>JSON.parse(sessionStorage.getItem('rb-havoc-seat-recovery-v1')));
    const squad=saved.host.puppets.find(s=>s.side===0);assert.equal(squad.count,4);assert.equal(squad.puppets.length,4);assert.ok(squad.until>saved.host.tick);
    const before=saved.host.p2;await host.locator('#quickResume').click();
    await both(()=>JSON.parse(document.querySelector('#fightCanvas').dataset.puppets||'[]').some(s=>s[0]===0&&s[1]===4&&s[3].length===4));
    await both(before=>+document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow')<before,before);
    console.log('MATCH_PUPPET_RELOAD_PASS four original active summons restored and continue dealing real damage');return;
   }
   if(elementTest.action==='puppets'){
    const verify=async(side,count)=>both(({side,count})=>JSON.parse(document.querySelector('#fightCanvas').dataset.puppets||'[]').some(s=>s[0]===side&&s[1]===count&&s[3].length===count),{side,count});
    await close(host,1);const beforeGuest=await hp(host,2);await press(host,'technique');await verify(0,2);
    await both(before=>+document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow')<before,beforeGuest);
    await host.waitForTimeout(1800);
    await close(guest,2);const beforeHost=await hp(host,1);
    for(let i=0;i<3;i++){await press(guest,'technique');await guest.waitForTimeout(280);if(await guest.locator('#fightCanvas').evaluate(e=>JSON.parse(e.dataset.puppets||'[]').some(s=>s[0]===1)))break;}
    await verify(1,4);
    await both(before=>+document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow')<before,beforeHost);
    await both(()=>!JSON.parse(document.querySelector('#fightCanvas').dataset.puppets||'[]').some(s=>s[0]===0));
    await verify(1,4);console.log('MATCH_PUPPETS_PASS host 2 and guest 4, shared real damage, five-second expiry and persistent four-army state');return;
   }
   const costs={earth:54,water:52,air:53,fire:53,light:55,dark:54,necromancer:53,summoner:53};
   const techCosts={earth:25,water:25,air:25,fire:30,light:25,dark:25,necromancer:25,summoner:30};
   for(const [i,page] of [host,guest].entries()){
    const side=i+1,other=i===0?2:1,school=elementTest.schools[i],action=elementTest.action;
    for(const p of [host,guest]){
     assert.equal(await p.locator('#fightCanvas').getAttribute('data-p'+side+'-fighter'),'element:'+school);
     assert.equal(await p.locator('#pixelSchool').isDisabled(),true);
     for(const k of ['special','technique','ultimate','awaken','throw'])assert.ok(await p.locator('[data-action='+k+']').isVisible(),'Actual '+k+' action visible on one screen');
    }
    await page.evaluate(()=>document.activeElement.blur());
    await host.waitForTimeout(elementTest.action==='awaken'?450:1500);
    if(action==='ultimate'){
     for(let j=0;j<2;j++){
      await close(page,side);const before=await hp(host,other);
      await press(page,'quick');await both(({other,before})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))<before,{other,before});
      await host.waitForTimeout(500);
     }
    }
    await close(page,side);
    const beforeAura=await aura(host,side),beforeHp=await hp(host,other),beforeSelf=await hp(host,side);
    if(action==='physical-contact'){
     const kind=i===0?'quick':'low-kick',shape=i===0?'high-hand':'low-kick',damage=i===0?7:10;
     const expected=i===0?1:-1;
     await press(page,kind);
     await both(({other,beforeHp,damage,shape,expected})=>{
      const d=document.querySelector('#fightCanvas').dataset,p=JSON.parse(d['p'+other+'Physical']);
      return Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===beforeHp-damage&&p?.[2]===expected&&p?.[3]===shape;
     },{other,beforeHp,damage,shape,expected});
     const a=await host.locator('#fightCanvas').getAttribute('data-p'+other+'-physical');
     assert.equal(await guest.locator('#fightCanvas').getAttribute('data-p'+other+'-physical'),a,'Both screens show the same real contact location');
     console.log('MATCH_PHYSICAL_CONTACT_PASS',school,'seat',side,a);
     await host.waitForTimeout(540);
     await press(page,'flight');
     await host.waitForFunction(side=>+document.querySelector('#fightCanvas').dataset['p'+side+'Y']>=25,side);
     const away=expected===1?'a':'d';
     // Record actual rendered frames before the input. Waiting for the short
     // wind pose only after the touch/keyboard round trip can miss it entirely.
     // Keep the original wind, airborne and >=3 world-unit steering assertions.
     await host.evaluate(({side,expected})=>{
      const c=document.querySelector('#fightCanvas'),d=c.dataset;
      const trace={windX:null,moved:false,frames:[]};
      const sample=()=>{
       const pose=d['p'+side+'Pose'],x=+d['p'+side+'X'],y=+d['p'+side+'Y'];
       if(trace.frames.length<120&&(['wind','quick'].includes(pose)||trace.windX!==null))trace.frames.push({pose,x,y});
       if(trace.windX===null&&pose==='wind'&&y>0)trace.windX=x;
       if(trace.windX!==null&&y>0&&['wind','quick'].includes(pose)&&(x-trace.windX)*-expected>=3)trace.moved=true;
      };
      const observer=new MutationObserver(sample);
      observer.observe(c,{attributes:true,attributeFilter:['data-p'+side+'-pose','data-p'+side+'-x','data-p'+side+'-y']});
      window.__airSteerTrace=trace;window.__airSteerObserver=observer;
     },{side,expected});
     try{
      await page.keyboard.down(away);
      await press(page,'quick');
      await host.waitForFunction(()=>window.__airSteerTrace?.windX!==null&&window.__airSteerTrace?.moved===true,undefined,{timeout:3500});
      const trace=await host.evaluate(()=>window.__airSteerTrace);
      assert.ok(Number.isFinite(trace.windX)&&trace.moved,'Actual airborne windup followed by committed world-axis steering');
     }catch(err){console.log('AIR_STEER_TRACE',side,await host.evaluate(()=>window.__airSteerTrace));throw err;}
     finally{await page.keyboard.up(away);await host.evaluate(()=>{window.__airSteerObserver?.disconnect();delete window.__airSteerObserver;delete window.__airSteerTrace;});}
     console.log('MATCH_AIR_STEER_PASS',school,'seat',side,'world-axis movement during committed airborne strike');continue;
    }
    if(action==='buffered-power'){
     const slot=elementTest.slots[i],art=activeSkill(school,1023,slot);
     await host.evaluate(side=>{
      const c=document.querySelector('#fightCanvas'),key='data-p'+side+'-power-queued';
      window.__bufferedPowerSeen=false;
      const observer=new MutationObserver(()=>{if(c.getAttribute(key))window.__bufferedPowerSeen=true;});
      observer.observe(c,{attributes:true,attributeFilter:[key]});
     },side);
     // Precompute actual touch coordinates before the strike, rather than
     // spending a second locator round trip inside the shortened Overdrive
     // startup window. Press both inputs as a real two-thumb sequence.
     if(page===host){
      const targets=await Promise.all(['low-strike','technique'].map(kind=>page.locator('[data-action='+kind+']').boundingBox()));
      for(const b of targets)assert.ok(b&&b.y>=0&&b.y+b.height<=height);
      // Two contacts in the same input sample preserve their order without
      // depending on the remote runner's per-command scheduling latency.
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:targets.map((b,i)=>({x:b.x+b.width/2,y:b.y+b.height/2,id:i+2}))});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     }else{
      const keys=await ctxB.newCDPSession(guest);
      // Ordered keyboard events on the same DevTools connection, without
      // awaiting a renderer acknowledgement between the two keydowns.
      const low={key:'u',code:'KeyU',windowsVirtualKeyCode:85},power={key:'p',code:'KeyP',windowsVirtualKeyCode:80};
      await Promise.all([keys.send('Input.dispatchKeyEvent',{type:'keyDown',...low}),keys.send('Input.dispatchKeyEvent',{type:'keyDown',...power})]);
      await Promise.all([keys.send('Input.dispatchKeyEvent',{type:'keyUp',...power}),keys.send('Input.dispatchKeyEvent',{type:'keyUp',...low})]);
      await keys.detach();
     }
     try{await host.waitForFunction(()=>window.__bufferedPowerSeen===true,undefined,{timeout:2500});}catch(error){console.log('BUFFER DEBUG',school,side,await host.locator('#fightCue').textContent(),await host.locator('#fightCanvas').evaluate(e=>({...e.dataset})));throw error;}
     await both(({side,beforeAura,cost})=>Number.parseFloat(document.querySelector('#aura'+side).style.width)===Math.min(100,beforeAura+14)-cost,{side,beforeAura,cost:art.cost});
     await both(({side,other,beforeHp,school})=>{const c=document.querySelector('#fightCanvas');return Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))<beforeHp-6&&c.dataset.elementFx.split(',').includes(school);},{side,other,beforeHp,school});
     console.log('MATCH_BUFFERED_POWER_PASS',school,'seat',side,'real queued strike-to-art and shared damage, Aura spent once');continue;
    }
    if(action==='family'){
     const foe=i===0?guest:host;
     // Keep the actual host simulation on a controlled clock through this
     // timing-sensitive sequence. All movement/attacks still enter through
     // the genuine touch or keyboard controls and normal peer transport.
     const waitPacket=async(kind,prior)=>{for(let n=0;n<120&&(familyInputs.get(kind)??0)===prior;n++)await new Promise(r=>setTimeout(r,10));assert.ok((familyInputs.get(kind)??0)>prior,`Actual guest ${kind} input reached transport`);};
     const input=async(p,kind,axis)=>{
      const prior=familyInputs.get(kind)??0;
      if(axis)await p.keyboard.down(axis);
      await press(p,kind);
      if(p===guest)await waitPacket(kind,prior);
      if(axis)await p.keyboard.up(axis);
      await new Promise(r=>setTimeout(r,20));
     };
     const stepUntil=async(predicate,description,limit=80)=>{
      for(let n=0;n<limit;n++){
       if(await predicate())return;
       await host.clock.runFor(16);
       await new Promise(r=>setTimeout(r,10));
      }
      assert.ok(await predicate(),description);
     };
     const label=(kind,name)=>stepUntil(async()=>await page.locator('[data-action='+kind+'] span').textContent()===name,'Visible follow-up: '+name);
     const direction=async(toward)=>{const pos=await host.locator('#fightCanvas').evaluate(e=>[+e.dataset.p1X,+e.dataset.p2X]);return ((pos[side-1]<pos[other-1])===toward)?'d':'a';};
     const contact=async(kind,variant,amount,axis)=>{
      const before=await hp(host,other);
      // Capture both real painted windup/impact states, not synthetic combat events.
      await Promise.all([host,guest].map(p=>p.evaluate(({side,other,before,variant,amount,school})=>{
       const board=document.querySelector('#fightCanvas'),meter=document.querySelector('#p'+other+'Life').parentElement;
       window.__familyContactObserver?.disconnect();
       window.__familyContactSeen={wind:false,impact:false};
       const sample=()=>{
        const d=board.dataset,seen=window.__familyContactSeen;
        if(d['p'+side+'Wind']===variant)seen.wind=true;
        if(seen.wind&&d['p'+side+'Pose']===variant&&d.elementFx.split(',').includes(school)&&Number(meter.getAttribute('aria-valuenow'))===before-amount)seen.impact=true;
        if(seen.impact)window.__familyContactObserver.disconnect();
       };
       window.__familyContactObserver=new MutationObserver(sample);
       window.__familyContactObserver.observe(board,{attributes:true});window.__familyContactObserver.observe(meter,{attributes:true});
      },{side,other,before,variant,amount,school})));
      await input(page,kind,axis);
      try{await stepUntil(async()=> (await Promise.all([host,guest].map(p=>p.evaluate(()=>window.__familyContactSeen?.wind&&window.__familyContactSeen?.impact)))).every(Boolean),'Both screens show windup and exact damage for '+variant);}
      catch(e){console.log('MATCH_FAMILY_CONTACT_FAILURE',school,side,variant,await Promise.all([host,guest].map(p=>p.evaluate(()=>({seen:window.__familyContactSeen,board:{...document.querySelector('#fightCanvas').dataset},cue:document.querySelector('#fightCue').textContent})))));throw e;}
      finally{await Promise.all([host,guest].map(p=>p.evaluate(()=>window.__familyContactObserver?.disconnect())));}
     };
     await host.clock.pauseAt(new Date(await host.evaluate(()=>Date.now()+150)));
     try{
      if(school==='fire'){
       await contact('quick','ember-draw',9,await direction(true));
       await label('low-strike','Flame Cleave');await contact('low-strike','flame-cleave',13);
      }else if(school==='air'){
       await input(page,'low-strike');await label('heavy','Comet Rise');
       await input(page,'heavy');await label('quick','Gale Rush');
       await contact('quick','gale-rush',10);await label('heavy','Typhoon Drop');await contact('heavy','typhoon-drop',19);
      }else if(school==='summoner'){
       const reserve=await aura(host,side);assert.ok(reserve>=18);
       await contact('heavy','spirit-clash',15,await direction(false));
       assert.equal(await aura(host,side),Math.min(100,reserve-18+14));
       await label('quick','Astral Echo');await contact('quick','astral-echo',12);
      }else if(school==='water'){
       const own=await hp(host,side),reserve=await aura(host,side);
       latestHostFrame=null;
       await input(foe,'heavy');
       await stepUntil(()=>{
        const tell=latestHostFrame?.frame?.actors?.[other-1];
        return tell?.wind==='heavy'&&tell.progress>=.5&&tell.progress<1;
       },'Authoritative heavy windup entered the actual guard window',22);
       assert.equal(await host.locator('#fightCanvas').getAttribute('data-p'+other+'-wind'),'heavy','Heavy is still visibly winding');
       await input(page,'guard');
       await label('low-strike','Tide Riposte');
       assert.equal(await hp(host,side),own,'Perfect guard takes no damage');
       assert.equal(await aura(host,side),Math.min(100,reserve+12));
       await contact('low-strike','tide-riposte',11);
       await label('quick','Undertow Lift');await contact('quick','undertow-lift',14);
      }
     }finally{await host.clock.resume();}
     console.log('MATCH_FAMILY_PASS',school,'seat',side,'both screens show signature windup, impact and identical damage');continue;
    }
    if(action==='mobility'){
     // Drive the real authoritative simulation in 60Hz increments rather than
     // spending the combo window on the test runner's remote CDP round trips.
     // The inputs, guest WebSocket packets, both HUDs and contact damage are real.
     const stepUntil=async(predicate,description,limit=100)=>{
      for(let n=0;n<limit;n++){if(await predicate())return;await host.clock.runFor(16);await new Promise(r=>setTimeout(r,10));}
      assert.ok(await predicate(),description);
     };
     const waitLabel=(kind,label)=>stepUntil(async()=>await page.locator('[data-action='+kind+'] span').textContent()===label,'Visible '+label+' for seat '+side);
     const react=async()=>{for(let n=0;n<(elementTest.reactionDelay??0);n+=16){await host.clock.runFor(16);await new Promise(r=>setTimeout(r,10));}};
     const waitPacket=async(kind,prior)=>{for(let n=0;n<120&&(familyInputs.get(kind)??0)===prior;n++)await new Promise(r=>setTimeout(r,10));assert.ok((familyInputs.get(kind)??0)>prior,'Guest '+kind+' reaches ordered transport');};
     const input=async(kind)=>{const prior=familyInputs.get(kind)??0;await press(page,kind);if(page===guest)await waitPacket(kind,prior);};
     const dashToward=async()=>{
      const pos=await host.locator('#fightCanvas').evaluate(e=>[+e.dataset.p1X,+e.dataset.p2X]);const forward=pos[side-1]<pos[other-1],key=forward?'d':'a';
      if(page===host){
       const a=await page.locator('#stick').boundingBox(),b=await page.locator('[data-action=dash]').boundingBox();
       const thumb={x:a.x+a.width*(forward?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
       await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
       await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
       await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else{const prior=familyInputs.get('dash')??0;await page.keyboard.down(key);await page.keyboard.press('Shift');await waitPacket('dash',prior);await page.keyboard.up(key);}
     };
     const contact=async(pose,life,knockdown=false)=>stepUntil(async()=>(await Promise.all([host,guest].map(p=>p.evaluate(({side,other,pose,life,knockdown})=>{
      const d=document.querySelector('#fightCanvas').dataset,h=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));
      return d['p'+side+'Pose']===pose&&h===life&&(!knockdown||d['p'+other+'Pose']==='knockdown');
     },{side,other,pose,life,knockdown})))).every(Boolean),'Both screens confirm '+pose+' and exact damage');
     await host.clock.pauseAt(new Date(await host.evaluate(()=>Date.now()+150)));
     try{
      await input('low-strike');await waitLabel('quick','Rift Elbow');await input('heavy');await waitLabel('quick','Air Strike');await react();await input('quick');
      await waitLabel('low-kick','Crosswind');await react();await input('low-kick');await waitLabel('dash','Crosswind Chase');await react();
      await dashToward();await waitLabel('quick','Chase Strike');await react();await input('quick');
      await contact('chase-strike',beforeHp-46);
      assert.equal(await page.locator('#combo').textContent(),'5');
      assert.match(await page.locator('#playerRushMeter').textContent(),/RUSH (CHARGED|READY)/);
     }finally{await host.clock.resume();}
     await host.waitForTimeout(1250);await close(page,side);
     await host.clock.pauseAt(new Date(await host.evaluate(()=>Date.now()+150)));
     try{
      await waitLabel('dash','Phantom Rush');const prior=await hp(host,other);
      await dashToward();await waitLabel('low-strike','Phantom Low');await input('low-strike');await waitLabel('heavy','Phantom Kick');await input('heavy');
      await contact('rush-finish',prior-38,true);
      assert.equal(await page.locator('#playerRushMeter').textContent(),'RUSH 0/3');
      assert.equal(await page.locator('#combo').textContent(),'3');
     }finally{await host.clock.resume();}
     console.log('MATCH_MOBILITY_PARITY_PASS',school,'seat',side,'46-damage chase and 38-damage charged rush, synchronized poses and charge; reaction delay',elementTest.reactionDelay??0);continue;
    }
    if(action==='power-chain'){
     const waitLabel=(kind,label)=>page.waitForFunction(({kind,label})=>document.querySelector('[data-action='+kind+'] span').textContent===label,{kind,label},{timeout:2800});
     await press(page,'low-strike');await waitLabel('quick','Rift Elbow');await press(page,'quick');await waitLabel('heavy','Launch');
     const art=activeSkill(school,1023,elementTest.slots[i]),before=await aura(host,side);
     await page.waitForFunction(()=>document.querySelector('[data-action=technique]').hasAttribute('data-power-link'));
     await press(page,'technique');
     await waitLabel('heavy','Rift Lift');
     assert.equal(await aura(host,side),before-art.cost,'Authoritative art spend');
     const actual=art.pulses[0].damage;
     await press(page,'low-kick');
     await both(({side,other,beforeHp,actual})=>{const d=document.querySelector('#fightCanvas').dataset,h=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));return h===beforeHp-15-actual-14&&d['p'+other+'Pose']==='knockdown';},{side,other,beforeHp,actual});
     assert.equal(await page.locator('#combo').textContent(),'4');
     console.log('MATCH_POWER_CHAIN_PASS',school,art.name,'seat',side,'four real hits and spend');continue;
    }
    if(action==='chain'){
     const stepUntil=async(predicate,description,limit=100)=>{
      for(let n=0;n<limit;n++){if(await predicate())return;await host.clock.runFor(16);await new Promise(r=>setTimeout(r,10));}
      assert.ok(await predicate(),description);
     };
     const waitLabel=(kind,label)=>stepUntil(async()=>await page.locator('[data-action='+kind+'] span').textContent()===label,'Visible '+label+' for seat '+side);
     const waitPacket=async(kind,prior)=>{for(let n=0;n<120&&(familyInputs.get(kind)??0)===prior;n++)await new Promise(r=>setTimeout(r,10));assert.ok((familyInputs.get(kind)??0)>prior,'Guest '+kind+' reaches ordered transport');};
     const input=async(kind)=>{const prior=familyInputs.get(kind)??0;await press(page,kind);if(page===guest)await waitPacket(kind,prior);};
     const bothFrames=(fn,arg,description)=>stepUntil(async()=>(await Promise.all([host,guest].map(p=>p.evaluate(fn,arg)))).every(Boolean),description);
     await host.clock.pauseAt(new Date(await host.evaluate(()=>Date.now()+150)));
     try{
      await input('low-strike');await waitLabel('quick','Rift Elbow');await input('quick');
      // Launch is also offered after the first low strike. Require the actual elbow contact.
      await stepUntil(()=>page.evaluate(({side,other,beforeHp})=>{const d=document.querySelector('#fightCanvas').dataset,h=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));return d['p'+side+'Pose']==='rift-elbow'&&h===beforeHp-15;},{side,other,beforeHp}),'Confirmed elbow and exact damage');
      await waitLabel('heavy','Launch');
      await input('heavy');await waitLabel('quick','Air Strike');await input('quick');await waitLabel('quick','Rift Volley');
      await input('quick');await waitLabel('quick','High strike');
      if(elementTest.extend){
       await waitLabel('low-strike','Sky Rift Elbow');
       await bothFrames(side=>document.querySelector('#fightCanvas').dataset['p'+side+'AirExtend']==='true',side,'Both players see aerial extension');
       await input('low-strike');
       await bothFrames(({side,other,beforeHp})=>{const d=document.querySelector('#fightCanvas').dataset,h=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));return d['p'+side+'Pose']==='rift-elbow'&&h===beforeHp-53&&d['p'+side+'AirExtend']==='false';},{side,other,beforeHp},'Both confirm extension hit and exact damage');
      }
      const end=i===0?'skyfall':'crosswind';await input(i===0?'heavy':'low-kick');
      await bothFrames(({side,other,beforeHp,end,extra})=>{
       const d=document.querySelector('#fightCanvas').dataset,hp=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));
       return d['p'+side+'Pose']===end&&hp===beforeHp-(end==='skyfall'?57:52)-extra;
      },{side,other,beforeHp,end,extra:elementTest.extend?10:0},'Both confirm actual finisher and exact damage');
      assert.equal(await page.locator('#combo').textContent(),elementTest.extend?'7':'6');
      console.log(elementTest.extend?'MATCH_SKY_RIFT_PASS':'MATCH_CHAIN_EXPANSION_PASS',school,'seat',side,end,elementTest.extend?'seven actual hits on both screens':'six actual hits on both screens');
      if(elementTest.extend&&i===1){
       await waitLabel('dash','Crosswind Chase');
       const pos=await host.locator('#fightCanvas').evaluate(e=>[+e.dataset.p1X,+e.dataset.p2X]);const key=pos[side-1]<pos[other-1]?'d':'a';
       const prior=familyInputs.get('dash')??0;await page.keyboard.down(key);await page.keyboard.press('Shift');await waitPacket('dash',prior);await page.keyboard.up(key);
       await waitLabel('quick','Chase Strike');await input('quick');
       await bothFrames(({side,other,beforeHp})=>{const d=document.querySelector('#fightCanvas').dataset,h=Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'));return d['p'+side+'Pose']==='chase-strike'&&h===beforeHp-73;},{side,other,beforeHp},'Both confirm chase finisher and exact damage');
       assert.equal(await page.locator('#combo').textContent(),'8');
       console.log('MATCH_SKY_RIFT_CHASE_PASS',school,'seat',side,'eight actual hits and identical damage on both screens');
      }
     }finally{await host.clock.resume();}
     continue;
    }
    if(action==='directional'){
     const art=elementTest.arts[i],kind=art==='dragon-upper'?'quick':art==='cyclone-heel'?'heavy':'low-strike',amount=art==='dragon-upper'?10:art==='cyclone-heel'?16:9;
     if(page===host){
      const a=await page.locator('#stick').boundingBox(),b=await page.locator('[data-action='+kind+']').boundingBox();
      const thumb={x:a.x+a.width*(art==='fade-palm'?.12:.5),y:a.y+a.height*(art==='fade-palm'?.5:.87),id:1};
      const attack={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,attack]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     }else{
      const key=art==='fade-palm'?'d':'s';await page.keyboard.down(key);await page.keyboard.press(kind==='quick'?'j':kind==='heavy'?'k':'u');await page.keyboard.up(key);
     }
     await both(({side,art})=>document.querySelector('#fightCanvas').dataset['p'+side+'Pose']===art,{side,art});
     await both(({other,beforeHp,amount})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===beforeHp-amount,{other,beforeHp,amount});
     if(art==='dragon-upper')await both(other=>Number(document.querySelector('#fightCanvas').dataset['p'+other+'Y'])>5,other);
     if(art==='cyclone-heel')await both(other=>document.querySelector('#fightCanvas').dataset['p'+other+'Pose']==='knockdown',other);
     await page.waitForFunction(()=>document.querySelector('#combo').textContent==='1');
     console.log('MATCH_DIRECTIONAL_ART_PASS',art,'seat',side,'actual damage',amount);continue;
    }
    if(action==='throw'){
     await press(page===host?guest:host,'guard');await press(page,'throw');
     await both(({other,beforeHp})=>{const d=document.querySelector('#fightCanvas').dataset;return Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===beforeHp-16&&d['p'+other+'Pose']==='knockdown';},{other,beforeHp});
     console.log('MATCH_THROW_PASS guard-breaking throw seat',side);continue;
    }
    const equipped=elementTest.slots?activeSkill(school,1023,elementTest.slots[i]):null;
    if(equipped){if(!elementTest.direct)assert.equal(await page.locator('#techniqueName').textContent(),equipped.name);assert.ok(await page.locator('#pixelSkillSlot').isDisabled());}
    const fusion=action==='fusion'?fusionPlan(school,elementTest.catalysts[i]):null;
    const cost=fusion?fusion.cost:action==='special'?costs[school]:action==='technique'?(equipped?.cost??techCosts[school]):action==='ultimate'?80:60;
    assert.ok(beforeAura>=cost,'Aura earned for '+action);
    if(fusion){
      // Observe the named remote cue from the start of the actual cast.
      // Pose, the short-lived cue, and damage may arrive in separate
      // animation/snapshot frames before the next runner round trip.
      await guest.evaluate(name=>{
       const cue=document.querySelector('#fightCue');
       window.__fusionCueSeen=false;
       const observer=new MutationObserver(()=>{
        if(cue.textContent?.includes(name)){window.__fusionCueSeen=true;observer.disconnect();}
       });
       observer.observe(cue,{childList:true,subtree:true,characterData:true});
      },fusion.name);
      await Promise.all([host,guest].map(peer=>peer.evaluate(side=>{
       const board=document.querySelector('#fightCanvas'),key='data-p'+side+'-pose';
       window.__fusionCastSeen=false;
       const observer=new MutationObserver(()=>{
        if(board.getAttribute(key)==='fusion-cast'){window.__fusionCastSeen=true;observer.disconnect();}
       });
       observer.observe(board,{attributes:true,attributeFilter:[key]});
      },side)));
      const catalyst=elementTest.catalysts[i];
      if(elementTest.rail)await railFusion(page,fusion);
      else if(page===host){await page.locator('#skillDeckOpen').tap();await page.locator('#skillDeckFusion').tap();await page.locator('[data-fusion-school="'+catalyst+'"]').tap();}
      else {await page.keyboard.press('f');await page.keyboard.press(String(FUSION_SCHOOLS.filter(x=>x!==school).indexOf(catalyst)+1));}
    }else if(elementTest.direct){
      const slot=elementTest.slots[i];
      if(elementTest.rail)await railArt(page,slot);
      else if(page===host){await page.locator('#skillDeckOpen').tap();await page.locator('[data-live-skill="'+slot+'"]').tap();}
      else await page.keyboard.press(String((slot+1)%10));
    }else await press(page,action);
    if(elementTest.verifyMotion&&action==='technique'&&equipped){await both(({side,slot})=>document.querySelector('#fightCanvas').dataset['p'+side+'CastSlot']===String(slot),{side,slot:elementTest.slots[i]});console.log('MATCH_CAST_MOTION_PASS',school,elementTest.slots[i],'seat',side);}
    await both(({side,amount})=>parseFloat(document.querySelector('#aura'+side).style.width)===amount,{side,amount:beforeAura-cost});
    await both(school=>document.querySelector('#fightCanvas').dataset.elementFx.split(',').includes(school),school);
    if(action==='ultimate'&&elementTest.verifyCinematic){
     const index=['earth','water','air','fire','light','dark','necromancer','summoner'].indexOf(school);
     await both(({i,index})=>JSON.parse(document.querySelector('#fightCanvas').dataset.finishers||'[]').some(w=>w[0]===i&&w[1]===index&&w[5]>0),{i,index});
     await both(()=>Array.isArray(JSON.parse(document.querySelector('#fightCanvas').dataset.terrain||'null')));
     const signature=fighterUltimate(elementalPresets.find(f=>f.id==='element:'+school));
     await both(({i,name,motif})=>JSON.parse(document.querySelector('#fightCanvas').dataset.fighterFinishers||'[]').some(w=>w[0]===i&&w[1]===name&&w[2]===motif&&w[3]>0),{i,name:signature.name,motif:signature.motif});
     console.log('MATCH_CINEMATIC_RECEIPT_PASS',school,'seat',side,signature.motif);

    }
    if(action==='technique'&&equipped)await both(({school,slot})=>document.querySelector('#fightCanvas').dataset.artFx.split(',').some(x=>x===school+':'+slot+':cast'||x===school+':'+slot+':resolve'),{school,slot:elementTest.slots[i]});
    if(fusion){
     await both(()=>window.__fusionCastSeen===true);
     await guest.waitForFunction(()=>window.__fusionCueSeen===true,undefined,{timeout:3500});
     await both(catalyst=>document.querySelector('#fightCanvas').dataset.elementFx.split(',').includes(catalyst),elementTest.catalysts[i]);
     await both(({other,beforeHp})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))<beforeHp,{other,beforeHp});
     if(elementTest.finishers){
      const branch=elementTest.finishers[i],kind=branch==='sky'?'heavy':'low-kick',amount=branch==='sky'?22:18;
      await page.waitForFunction(()=>document.querySelector('#fightCanvas').dataset.fusionReady==='true',undefined,{timeout:3500});
      assert.equal(await page.locator('[data-action='+kind+'] span').textContent(),branch==='sky'?'Sky Break':'Ground Break');
      const beforeFinish=await hp(host,other);await press(page,kind);
      await both(({side,branch})=>document.querySelector('#fightCanvas').dataset['p'+side+'Pose']==='fusion-'+branch,{side,branch});
      await both(({other,beforeFinish,amount})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===beforeFinish-amount,{other,beforeFinish,amount});
      assert.equal(await page.locator('#fightCanvas').getAttribute('data-fusion-ready'),'false');
      assert.ok(Number(await page.locator('#combo').textContent())>=3,'Actual fusion and finisher contacts contribute to unranked combo count');
      console.log(elementTest.rail?'MATCH_QUICK_FUSION_RAIL_PASS':'MATCH_FUSION_FINISH_PASS',school,branch,'seat',side,'actual damage',amount);continue;
     }
     await page.keyboard.press('f');
     assert.ok(await page.locator('[data-fusion-school="'+elementTest.catalysts[i]+'"]').isDisabled(),'Host-authoritative fusion cooldown');
     await page.keyboard.press(String(FUSION_SCHOOLS.filter(x=>x!==school).indexOf(elementTest.catalysts[i])+1));
     await host.waitForTimeout(140);assert.equal(await aura(host,side),beforeAura-cost,'Repeated direct fusion cannot spend twice');
     console.log('MATCH_FUSION_PASS',school,'+',elementTest.catalysts[i],'seat',side,'damage and dual synchronized FX');continue;
    }
    if(elementTest.direct)await page.waitForFunction(name=>document.querySelector('#techniqueName').textContent===name,equipped.name);
    if(action==='awaken')await both(({side,school})=>document.querySelector('#fightCanvas').dataset['p'+side+'Awake']===school,{side,school});
    else if(action==='special'||action==='ultimate'||action==='technique'&&(equipped?equipped.pulses.length>0:['earth','fire','necromancer','summoner'].includes(school))){
     try{await both(({other,beforeHp})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))<beforeHp,{other,beforeHp});}catch(e){console.log('ELEMENT DEBUG',school,action,await host.locator('#fightCue').textContent(),await host.locator('#fightCanvas').evaluate(x=>({...x.dataset})));throw e;}
    }
    if(elementTest.verifyContact&&action==='technique'&&equipped){
     const slot=elementTest.slots[i];
     await both(({school,slot})=>JSON.parse(document.querySelector('#fightCanvas').dataset.artContacts).some(c=>c[0]===school&&c[1]===slot&&c[6]===true),{school,slot});
     const contact=page=>page.locator('#fightCanvas').evaluate((c,{school,slot})=>JSON.parse(c.dataset.artContacts).filter(x=>x[0]===school&&x[1]===slot&&x[6]),{school,slot});
     const hostHits=await contact(host),guestHits=await contact(guest);
     assert.ok(hostHits.some(a=>guestHits.some(b=>JSON.stringify(a)===JSON.stringify(b))),JSON.stringify({hostHits,guestHits}));
     await both(({school,slot})=>JSON.parse(document.querySelector('#fightCanvas').dataset.artSpent).some(c=>c[0]===school&&c[1]===slot&&c[2]>0),{school,slot});
     console.log('MATCH_ELEMENT_CONTACT_PASS',school,slot,'seat',side,'shared impact anchor, pulse identity and consumed mask',JSON.stringify(hostHits));
    }
    if(action==='technique'&&school==='water'&&(!equipped||equipped.heal)&&beforeSelf<100)assert.ok(await hp(host,side)>beforeSelf,'Water recovery heals actual health');
    if(elementTest.verifySupport&&action==='technique'&&equipped?.heal&&!equipped.pulses.length){
     assert.ok(beforeSelf<100,'Support test must take real damage first');assert.equal(await hp(host,side),Math.min(100,beforeSelf+equipped.heal),'Actual recovery amount');
     console.log('MATCH_SUPPORT_PASS',equipped.name,'restored health',equipped.heal);
    }
    if(action==='technique'&&school==='light'&&(!equipped||equipped.parry)){
     const rival=page===host?guest:host,me=await hp(host,side),them=await hp(host,other);
     await press(rival,'quick');
     await both(({other,them})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===them-12,{other,them});
     assert.equal(await hp(host,side),me,'Halo Counter absorbs the strike and deals actual return damage');
     if(equipped)console.log('MATCH_SUPPORT_PASS',equipped.name,'parried and countered 12 damage');
    }
    if(elementTest.direct){
     const initialSlot=elementTest.slots[i],nextSlot=elementTest.secondSlots[i],second=activeSkill(school,1023,nextSlot);
     if(elementTest.rail){
      await host.waitForTimeout(690);const beforeSecond=await aura(host,side);await railArt(page,nextSlot);
      await both(({side,amount})=>parseFloat(document.querySelector('#aura'+side).style.width)===amount,{side,amount:beforeSecond-second.cost});
      await page.waitForFunction(name=>document.querySelector('#techniqueName').textContent===name,second.name);
      console.log('MATCH_QUICK_ART_RAIL_PASS',school,'seat',side,'two direct casts without menus');continue;
     }
     await page.locator('#skillDeckOpen').click();assert.ok(await page.locator('[data-live-skill="'+initialSlot+'"]').isDisabled(),'Used skill is cooling');
     await page.locator('#skillDeckClose').click();
     await host.waitForTimeout(690);
     await page.locator('#skillDeckOpen').click();assert.ok(await page.locator('[data-live-skill="'+initialSlot+'"]').isDisabled(),'Original remains cooling');assert.ok(await page.locator('[data-live-skill="'+nextSlot+'"]').isEnabled(),'Different skill recovers independently');
     const beforeSecond=await aura(host,side);
     if(page===host)await page.locator('[data-live-skill="'+nextSlot+'"]').tap();else await page.keyboard.press(String((nextSlot+1)%10));
     await both(({side,amount})=>parseFloat(document.querySelector('#aura'+side).style.width)===amount,{side,amount:beforeSecond-second.cost});
     await page.waitForFunction(name=>document.querySelector('#techniqueName').textContent===name,second.name);
     console.log('MATCH_LIVE_ARSENAL_PASS',school,'seat',side,'two distinct direct casts',beforeSecond-second.cost);
     continue;
    }
    if(action==='technique'){
     const left=await aura(host,side);await press(page,action);await host.waitForTimeout(150);
     assert.equal(await aura(host,side),left,'Cooldown prevents double Aura spending');
    }
    if(action==='awaken'&&(school==='fire'||school==='summoner'||school==='water'&&i===1&&elementTest.schools[0]==='earth')){
     await host.waitForTimeout(300);await close(page,side);const hp0=await hp(host,other);
     const hit=school==='fire'?10:school==='summoner'?11:5;
     await press(page,'quick');await both(({other,hp0,hit})=>Number(document.querySelector('#p'+other+'Life').parentElement.getAttribute('aria-valuenow'))===hp0-hit,{other,hp0,hit});
    }
    console.log('MATCH_ELEMENT_PASS',school,action,'seat',side,'paid',cost,'synchronized FX');
   }
   assert.equal(await host.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),null);
   return;
  }
  const initialX=Number(await host.locator('#fightCanvas').getAttribute('data-p2-x'));
  await guest.evaluate(()=>document.activeElement.blur());await guest.keyboard.down('a');
  await host.waitForFunction(x=>Number(document.querySelector('#fightCanvas').dataset.p2X)<x,initialX-20);
  await guest.waitForFunction(()=>{const d=document.querySelector('#fightCanvas').dataset;const gap=Math.abs(Number(d.p2RenderX)-Number(d.p2X));return gap>0&&gap<=15;},undefined,{timeout:3000});
  await guest.keyboard.up('a');
  await guest.waitForFunction(()=>{const d=document.querySelector('#fightCanvas').dataset;return Number(d.p2RenderX)===Number(d.p2X);},undefined,{timeout:3000});

  const firstHp=await host.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  await guest.keyboard.down('a');
  await host.waitForFunction(()=>Number(document.querySelector('#fightCanvas').dataset.p2X)-Number(document.querySelector('#fightCanvas').dataset.p1X)<=27);
  await guest.keyboard.up('a');await guest.keyboard.press('j');
  await host.waitForFunction(hp=>Number(document.querySelector('[aria-label="Rich Ninja health"]').getAttribute('aria-valuenow'))<Number(hp),firstHp);
  const after=await host.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  await guest.waitForFunction(hp=>document.querySelector('[aria-label="Rich Ninja health"]').getAttribute('aria-valuenow')===hp,after);
  const touch=await ctxA.newCDPSession(host);
  async function prepareDirectionAction(page,side,forward,kind){
   if(page===host){
    const a=await host.locator('#stick').boundingBox(),b=await host.locator('[data-action='+kind+']').boundingBox();
    assert.ok(a&&b&&a.y+a.height<=844&&b.y+b.height<=844,'Both control targets fit phone screen');
    const right=(side===1)===forward;
    const thumb={x:a.x+a.width*(right?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
    return async()=>{
     await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
     await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
     await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
   }else{
    const key=(side===1)===forward?'d':'a';
    return async()=>{await page.keyboard.down(key);await page.keyboard.press(kind==='dash'?'Shift':kind==='heavy'?'k':'o');await page.keyboard.up(key);};
   }
  }
  async function directionAction(page,side,forward,kind){return (await prepareDirectionAction(page,side,forward,kind))();}
  const hp=async(page,side)=>Number(await page.locator(side===1?'#p1Life':'#p2Life').evaluate(e=>e.parentElement.getAttribute('aria-valuenow')));
  const aura=async(page,side)=>Number(await page.locator('#aura'+side).evaluate(e=>parseFloat(e.style.width)));
  const close=async(page,side)=>{
   const key=side===1?'d':'a';
   await page.keyboard.down(key);
   await host.waitForFunction(()=>Math.abs(Number(document.querySelector('#fightCanvas').dataset.p2X)-Number(document.querySelector('#fightCanvas').dataset.p1X))<=22);
   await page.keyboard.up(key);
  };
  const synchronize=async(side,life,pose)=>{
   await Promise.all([host,guest].map(page=>page.waitForFunction(({side,life,pose})=>{
    const b=document.querySelector('#fightCanvas');
    return Number(document.querySelector('#p'+side+'Life').parentElement.getAttribute('aria-valuenow'))===life&&(!pose||b.dataset['p'+side+'Pose']===pose);
   },{side,life,pose},{timeout:3000})));
  };
  if(styleTest){
   const attacker=swapped?guest:host,defender=swapped?host:guest,side=swapped?2:1,target=swapped?1:2;
   const ironSide=target,ironTarget=side;
   const waitHealth=async(page,side,life)=>page.waitForFunction(({side,life})=>Number(document.querySelector('#p'+side+'Life').parentElement.getAttribute('aria-valuenow'))===life,{side,life},{timeout:3000});
   await host.waitForTimeout(550);await close(attacker,side);const before=await hp(host,target);
   if(!comet){
    await attacker.keyboard.press('j');await waitHealth(attacker,target,before-7);
    assert.match(await attacker.locator('#fusionRoute').textContent(),/Slip Cut/);
    await attacker.keyboard.press('o');await waitHealth(attacker,target,before-15);
    assert.match(await attacker.locator('#fusionRoute').textContent(),/Flash Return/);
    await attacker.keyboard.press('j');await synchronize(target,before-27,'knockdown');
    console.log('MATCH_STYLE_PASS Flash Fist 27 damage from slip and return, seat '+side);
   }else{
    await attacker.keyboard.press('u');await waitHealth(attacker,target,before-6);
    assert.match(await attacker.locator('#fusionRoute').textContent(),/Comet Rise/);
    await attacker.keyboard.press('k');await waitHealth(attacker,target,before-20);
    await attacker.keyboard.press('j');await waitHealth(attacker,target,before-27);
    assert.match(await attacker.locator('#fusionRoute').textContent(),/Comet Crash/);
    await attacker.keyboard.press('k');await synchronize(target,before-45);
    console.log('MATCH_STYLE_PASS Comet Step 45 damage from aerial rise and crash, seat '+side);
   }
   for(let i=0;i<(swapped?3:2);i++){
    await host.waitForTimeout(550);await close(defender,ironSide);const before=await hp(host,ironTarget);
    await defender.keyboard.press('j');await synchronize(ironTarget,before-7);
   }
   await host.waitForTimeout(550);await close(defender,ironSide);
   const beforeIron=await hp(host,ironTarget),auraIron=await aura(host,ironSide);
   assert.ok(auraIron>=30);await attacker.keyboard.press('l');
   // Observe the short live combo window from the recipient before the
   // input is sent. Separate round trips after health confirmation can
   // otherwise consume the very window this real follow-up is testing.
   const wind=guest.waitForFunction(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Wind']==='iron-break',ironSide,{timeout:3000});
   const ironHealth=synchronize(ironTarget,beforeIron-17);
   const ironAura=guest.waitForFunction(({side,target,life})=>Number(document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow'))===life?{value:parseFloat(document.querySelector('#aura'+side).style.width)}:false,{side:ironSide,target:ironTarget,life:beforeIron-17},{timeout:3000});
   const orbitRoute=defender.waitForFunction(({target,life})=>Number(document.querySelector('#p'+target+'Life').parentElement.getAttribute('aria-valuenow'))===life?{route:document.querySelector('#fusionRoute').textContent}:false,{target:ironTarget,life:beforeIron-17},{timeout:3000}).then(async handle=>{
    const observed=await handle.jsonValue();assert.match(observed.route,/Orbit Slam/);
    await defender.keyboard.press('o');
   });
   await directionAction(defender,ironSide,true,'heavy');
   const [, , observedAura]=await Promise.all([wind,ironHealth,ironAura,orbitRoute]);
   assert.equal((await observedAura.jsonValue()).value,auraIron-30+14);
   await synchronize(ironTarget,beforeIron-35,'knockdown');
   console.log('MATCH_STYLE_PASS Iron Orbit 35 damage through guard, 30 Aura cost, synchronized windup and knockdown, seat '+ironSide);
   assert.equal(await host.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),null);
   if(styleTest==='flash'){
    // Finish a real fight, choose another roster, then start a clean rematch.
    for(let i=0;i<9&&await hp(host,2)>0;i++){
     await host.waitForTimeout(650);await close(host,1);const before=await hp(host,2);
     await host.keyboard.press('k');await synchronize(2,Math.max(0,before-13));
    }
    await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='false');
    await guest.locator('#pixelFighter').selectOption('style:comet');
    await host.waitForFunction(()=>document.querySelector('#fightCanvas').dataset.p2Fighter==='style:comet');
    await host.locator('#pixelFighter').selectOption('rival');
    await guest.locator('#start').click();
    await host.locator('#start').click();
    await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');
    for(const p of [host,guest]){
     assert.equal(await hp(p,1),100);assert.equal(await hp(p,2),100);
     assert.equal(await aura(p,1),0);assert.equal(await aura(p,2),0);
     assert.equal(await p.locator('#fightCanvas').getAttribute('data-p1-contact'),'');
     assert.equal(await p.locator('#fightCanvas').getAttribute('data-p2-contact'),'');
     assert.equal(await p.locator('#fightCanvas').getAttribute('data-p2-fighter'),'style:comet');
    }
    console.log('MATCH_REMATCH_PASS roster change, fresh health/Aura, no stale effects or input');
   }
   return;
  }
  async function sweep(page,side){
   const defender=side===1?2:1;
   await host.waitForTimeout(500);await close(page,side);
   const before=await hp(host,defender),oldAura=await aura(host,side);
   const sweepInput=await prepareDirectionAction(page,side,true,'low-kick');
   const hit=synchronize(defender,before-7);
   // Press direction and button on the actual confirmed hit, then release
   // both before the next network cadence; geometry is already measured.
   const sweep=page.waitForFunction(({defender,before})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===before-7,{defender,before},{timeout:3000}).then(sweepInput);
   await page.keyboard.press('j');await Promise.all([hit,sweep]);
   try{await synchronize(defender,before-19,'knockdown');}catch(error){console.log('SWEEP DEBUG',side,await hp(host,defender),await host.locator('#fightCue').textContent(),await host.locator('#fightCanvas').getAttribute('data-p2-pose'));throw error;}
   assert.equal(await aura(host,side),Math.min(100,oldAura+28));
   assert.equal(await aura(guest,side),Math.min(100,oldAura+28));
   console.log('MATCH_SWEEP_PASS seat='+side+' both screens show 19 damage, knockdown and Aura');
  }
  await sweep(guest,2);await sweep(host,1);
  // Charge host Aura without using a dummy or setting the game state.
  await host.waitForTimeout(500);await close(host,1);
  const beforeCharge=await hp(host,2);
  await host.keyboard.press('j');await synchronize(2,beforeCharge-7);
  assert.ok(await aura(host,1)>=32&&await aura(host,2)>=32);
  async function escape(attacker,defender,side){
   const attackSide=side===1?2:1;
   await host.waitForTimeout(500);await close(attacker,attackSide);
   const before=await hp(host,side),oldAura=await aura(host,side);
   // Arm both confirmed-health checks before striking, then send the
   // actual dodge input as soon as the defending screen receives the hit.
   const dodgeInput=await prepareDirectionAction(defender,side,false,'dash');
   const hit=synchronize(side,before-7);
   const dodge=defender.waitForFunction(({side,life})=>Number(document.querySelector('#p'+side+'Life').parentElement.getAttribute('aria-valuenow'))===life,{side,life:before-7},{timeout:3000}).then(dodgeInput);
   await attacker.keyboard.press('j');await Promise.all([hit,dodge]);
   for(const page of [host,guest])await page.waitForFunction(({side,amount})=>parseFloat(document.querySelector('#aura'+side).style.width)===amount,{side,amount:oldAura-32});
   await attacker.keyboard.press('u');
   await host.waitForTimeout(450);
   assert.equal(await hp(host,side),before-7,'Escape cancelled immediate chain');
   assert.equal(await hp(guest,side),before-7);
   console.log('MATCH_ESCAPE_PASS seat='+side+' 32 Aura spent once, no immediate follow-up damage');
  }
  await escape(host,guest,2);await escape(guest,host,1);
  async function pursuit(page,side){
   const defender=side===1?2:1;
   await host.waitForTimeout(500);await close(page,side);
   const before=await hp(host,defender);
   const oldAura=Math.min(100,await aura(host,side)+28),dash=await prepareDirectionAction(page,side,true,'dash');
   const lowHit=synchronize(defender,before-6);
   const launchInput=page.waitForFunction(({defender,life})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===life,{defender,life:before-6},{timeout:3000}).then(()=>page.keyboard.press('k'));
   const launched={side,defender,life:before-19,amount:oldAura};
   const launchHit=synchronize(defender,before-19);
   const launchAura=page.waitForFunction(({side,defender,life,amount})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===life&&parseFloat(document.querySelector('#aura'+side).style.width)===amount,launched,{timeout:3000}).then(dash);
   const chaseSpent=Promise.all([host,guest].map(p=>p.waitForFunction(({side,defender,life,amount})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===life&&parseFloat(document.querySelector('#aura'+side).style.width)===amount,{...launched,amount:oldAura-14},{timeout:3000})));
   const chaseInput=page.waitForFunction(({side,defender,life,amount})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===life&&parseFloat(document.querySelector('#aura'+side).style.width)===amount,{...launched,amount:oldAura-14},{timeout:3000}).then(()=>page.keyboard.press('j'));
   const chaseHit=synchronize(defender,before-29);
   const finalInput=page.waitForFunction(({defender,life})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===life,{defender,life:before-29},{timeout:3000}).then(()=>page.keyboard.press('k'));
   await page.keyboard.press('u');await Promise.all([lowHit,launchInput,launchHit,launchAura,chaseSpent,chaseInput,chaseHit,finalInput]);
   await synchronize(defender,before-43);
   console.log('MATCH_SKY_CHASE_PASS seat='+side+' 43 damage and 14 Aura cost synchronized');
  }
  await pursuit(host,1);await pursuit(guest,2);

  assert.ok(count.input>5&&count.snapshot>5,'Actual match sends movement and snapshot messages');
  await guest.locator('#pixelLeave').click();
  await host.getByText('Waiting for the other player.').waitFor();
  const still=await host.locator('#fightCanvas').getAttribute('data-p1-x');
  await host.keyboard.down('d');await host.waitForTimeout(250);await host.keyboard.up('d');
  assert.equal(await host.locator('#fightCanvas').getAttribute('data-p1-x'),still,'Host physics pauses after peer disconnect');
  assert.equal(await host.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),null,'Unranked matches never save ranked scores');
  console.log('SAMURAI_PIXEL_MATCH_FIXTURE_PASS: isolated phone host + desktop guest, movement, hit, synchronized health, disconnect pause, no ranked record.');
 }finally{await Promise.allSettled([hostBrowser.close(),guestBrowser.close()]);if(ranking)await ranking.close();}
}
