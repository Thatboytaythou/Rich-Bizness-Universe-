import assert from 'node:assert/strict';
export async function testPixelMatch(browser,origin){
 const sockets=new Map(),count={input:0,snapshot:0};
 const fixtureCode='A12B34C56DEF';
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
   await page.goto(origin+'/rich-samurais-son-ninja.html');
   await page.locator('#mode').selectOption('match');
  }
  await host.locator('#pixelCreate').click();
  await host.waitForFunction(code=>document.querySelector('#pixelCode').value===code,fixtureCode);
  await guest.locator('#pixelCode').fill(fixtureCode);await guest.locator('#pixelJoin').click();
  await host.getByText('Both players connected.').waitFor();
  assert.equal(await guest.locator('#start').isDisabled(),true,'Guest cannot start a round');
  await host.locator('#start').click();
  await guest.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');
  const initialX=Number(await host.locator('#fightCanvas').getAttribute('data-p2-x'));
  await guest.evaluate(()=>document.activeElement.blur());await guest.keyboard.down('a');
  await host.waitForFunction(x=>Number(document.querySelector('#fightCanvas').dataset.p2X)<x,initialX-20);
  await guest.keyboard.up('a');
  const firstHp=await host.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  await guest.keyboard.down('a');
  await host.waitForFunction(()=>Number(document.querySelector('#fightCanvas').dataset.p2X)-Number(document.querySelector('#fightCanvas').dataset.p1X)<=27);
  await guest.keyboard.up('a');await guest.keyboard.press('j');
  await host.waitForFunction(hp=>Number(document.querySelector('[aria-label="Rich Ninja health"]').getAttribute('aria-valuenow'))<Number(hp),firstHp);
  const after=await host.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  await guest.waitForFunction(hp=>document.querySelector('[aria-label="Rich Ninja health"]').getAttribute('aria-valuenow')===hp,after);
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
