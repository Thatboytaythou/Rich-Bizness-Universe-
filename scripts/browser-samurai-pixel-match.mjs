import assert from 'node:assert/strict';
export async function testPixelMatch(browser,origin,styleTest=false){
 const sockets=new Map(),count={input:0,snapshot:0};
 const fixtureCode='A12B34C56DEF';
 const swapped=typeof styleTest==='string'&&styleTest.endsWith('-guest');
 const comet=typeof styleTest==='string'&&styleTest.startsWith('comet');
 const styleId=comet?'style:comet':'style:flash';
 const transport=`
  export async function openPixelTransport(action,code,receive,status){
    const seat=action==='create'?'host':'guest';
    if(seat==='guest'&&code!=='${fixtureCode}')throw Error('Invite unavailable');
    const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/__samurai_fixture?seat='+seat);
    ws.onmessage=e=>{const x=JSON.parse(e.data);if('ready' in x)status(x.ready);else receive(new Uint8Array(x.bytes),x.sender);};
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    return {seat,id:'private-pixel-test',code:'${fixtureCode}',send:async bytes=>ws.send(JSON.stringify(Array.from(bytes))),close:async()=>ws.close()};
  }`;
 const [hostBrowser,guestBrowser]=await Promise.all([browser.browserType().launch(),browser.browserType().launch()]);
 const ctxA=await hostBrowser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const ctxB=await guestBrowser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'});
 try{
  for(const ctx of [ctxA,ctxB]){
   await ctx.route('**/*',r=>{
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
     const body=JSON.parse(bytes);
     if(seat==='host')count.snapshot++;else count.input++;
     sockets.get(peer)?.send(JSON.stringify({sender:seat,bytes:body}));
    });
    ws.onClose(()=>{if(sockets.get(seat)===ws)sockets.delete(seat);sockets.get(peer)?.send(JSON.stringify({ready:false}));});
   });
  }
  const [host,guest]=await Promise.all([ctxA.newPage(),ctxB.newPage()]);
  for(const page of [host,guest]){
   await page.addInitScript(()=>{Math.random=()=>.5;});
   await page.goto(origin+'/rich-samurais-son-ninja.html');
   await page.locator('#mode').selectOption('match');
  }
  if(styleTest){await host.locator('#pixelFighter').selectOption(swapped?'style:iron':styleId);await guest.locator('#pixelFighter').selectOption(swapped?styleId:'style:iron');}
  await host.locator('#pixelCreate').click();
  await host.waitForFunction(code=>document.querySelector('#pixelCode').value===code,fixtureCode);
  await guest.locator('#pixelCode').fill(fixtureCode);await guest.locator('#pixelJoin').click();
  await host.getByText('Both players connected.').waitFor();
  assert.equal(await guest.locator('#start').isDisabled(),true,'Guest cannot start a round');
  await host.locator('#start').click();
  await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');
  if(styleTest){
   for(const page of [host,guest]){
    assert.equal(await page.locator('#fightCanvas').getAttribute('data-p1-fighter'),swapped?'style:iron':styleId);
    assert.equal(await page.locator('#fightCanvas').getAttribute('data-p2-fighter'),swapped?styleId:'style:iron');
    assert.equal(await page.locator('#pixelFighter').isDisabled(),true,'Roster locked during the fight');
   }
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
  async function directionAction(page,side,forward,kind){
   if(page===host){
    const a=await host.locator('#stick').boundingBox(),b=await host.locator('[data-action='+kind+']').boundingBox();
    assert.ok(a&&b&&a.y+a.height<=844&&b.y+b.height<=844,'Both control targets fit phone screen');
    const right=(side===1)===forward;
    const thumb={x:a.x+a.width*(right?.88:.12),y:a.y+a.height*.5,id:1},button={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{
    const key=(side===1)===forward?'d':'a';
    await page.keyboard.down(key);await page.keyboard.press(kind==='dash'?'Shift':kind==='heavy'?'k':'o');await page.keyboard.up(key);
   }
  }
  const hp=async(page,side)=>Number(await page.locator(side===1?'#p1Life':'#p2Life').evaluate(e=>e.parentElement.getAttribute('aria-valuenow')));
  const aura=async(page,side)=>Number(await page.locator('#aura'+side).evaluate(e=>parseFloat(e.style.width)));
  const close=async(page,side)=>{
   const key=side===1?'d':'a';
   await page.keyboard.down(key);
   await host.waitForFunction(()=>Math.abs(Number(document.querySelector('#fightCanvas').dataset.p2X)-Number(document.querySelector('#fightCanvas').dataset.p1X))<=22);
   await page.keyboard.up(key);
  };
  const synchronize=async(side,life,pose)=>{
   for(const page of [host,guest])await page.waitForFunction(({side,life,pose})=>{
    const b=document.querySelector('#fightCanvas');
    return Number(document.querySelector('#p'+side+'Life').parentElement.getAttribute('aria-valuenow'))===life&&(!pose||b.dataset['p'+side+'Pose']===pose);
   },{side,life,pose},{timeout:3000});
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
   await directionAction(defender,ironSide,true,'heavy');
   await guest.waitForFunction(side=>document.querySelector('#fightCanvas').dataset['p'+side+'Wind']==='iron-break',ironSide,{timeout:3000});
   await synchronize(ironTarget,beforeIron-17);
   assert.equal(await aura(guest,ironSide),auraIron-30+14);
   assert.match(await defender.locator('#fusionRoute').textContent(),/Orbit Slam/);
   await defender.keyboard.press('o');await synchronize(ironTarget,beforeIron-35,'knockdown');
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
   await page.keyboard.press('j');
   if(page===host)await host.waitForFunction(({defender,before})=>Number(document.querySelector('#p'+defender+'Life').parentElement.getAttribute('aria-valuenow'))===before-7,{defender,before});else await synchronize(defender,before-7);
   // Press direction and button, then release both before the next network cadence.
   await directionAction(page,side,true,'low-kick');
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
   await attacker.keyboard.press('j');await synchronize(side,before-7);
   await directionAction(defender,side,false,'dash');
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
   await page.keyboard.press('u');await synchronize(defender,before-6);
   await page.keyboard.press('k');await synchronize(defender,before-19);
   const oldAura=await aura(host,side);
   await directionAction(page,side,true,'dash');
   for(const p of [host,guest])await p.waitForFunction(({side,amount})=>parseFloat(document.querySelector('#aura'+side).style.width)===amount,{side,amount:oldAura-14});
   await page.keyboard.press('j');await synchronize(defender,before-29);
   await page.keyboard.press('k');await synchronize(defender,before-43);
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
 }finally{await Promise.allSettled([hostBrowser.close(),guestBrowser.close()]);}
}
