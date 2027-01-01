import assert from 'node:assert/strict';

export async function testSamuraiShare(browser,origin){
 const code='A12B34C56DEF',matchId='98fa0111-1111-4111-8111-111111111111',publicUrl='https://rich-bizness.com/rich-samurais-son-ninja';
 const sockets=new Map(),opens=[];
 const transport=`export async function openPixelTransport(action,code,receive,status){
  const seat=action==='join'?'guest':'host',source=action==='matchmake'?'public':'private';if(action==='join'&&code!=='${code}')throw Error('Invalid invite');
  const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/__share_fixture?seat='+seat+'&source='+source);
  ws.onmessage=e=>{const p=JSON.parse(e.data);if('ready' in p)status(p.ready);else receive(new Uint8Array(p.bytes),p.seat);};
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  return {seat,id:'${matchId}',code:'${code}',source,ownerId:seat==='host'?'98fa0222-1111-4111-8111-111111111111':'98fa0333-1111-4111-8111-111111111111',send:async bytes=>ws.send(JSON.stringify([...bytes])),close:async()=>ws.close()};
 };export async function cancelPixelMatchmaking(){return {ok:true,cancelled:true}};export async function leavePixelMatchmaking(){return {ok:true,left:true}};`;
 // Use independent browser processes for both live seats, matching the pixel-match transport fixture.
 const [hostBrowser,guestBrowser]=await Promise.all([browser.browserType().launch(),browser.browserType().launch()]);
 const [mobile,desktop]=await Promise.all([hostBrowser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),guestBrowser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'})]);
 try{
  for(const ctx of [mobile,desktop]){
   await ctx.addInitScript(()=>{
    window.shareFixture={mode:'native',shares:[],copies:[]};
    Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>window.shareFixture.mode==='native'||window.shareFixture.mode==='cancel'});
    Object.defineProperty(navigator,'share',{configurable:true,value:async payload=>{window.shareFixture.shares.push(payload);if(window.shareFixture.mode==='cancel')throw new DOMException('cancel','AbortError');}});
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(window.shareFixture.mode==='manual')throw Error('blocked');window.shareFixture.copies.push(value)}}});
   });
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
    if(/samurai-pixel-transport(?:-.*\.js|\.ts)$/.test(u.pathname))return r.fulfill({contentType:'text/javascript',body:transport});
    if(u.pathname==='/tap-in.html')return r.fulfill({contentType:'text/html',body:'<h1>Fixture sign-in return</h1>'});
    return r.continue();
   });
   await ctx.routeWebSocket(/__share_fixture\?seat=/,ws=>{
    const url=new URL(ws.url()),seat=url.searchParams.get('seat'),peer=seat==='host'?'guest':'host';
    opens.push({seat,source:url.searchParams.get('source')});sockets.set(seat,ws);
    for(const socket of sockets.values())socket.send(JSON.stringify({ready:sockets.size===2}));
    ws.onMessage(data=>sockets.get(peer)?.send(JSON.stringify({bytes:JSON.parse(data),seat})));
    ws.onClose(()=>{if(sockets.get(seat)===ws)sockets.delete(seat);sockets.get(peer)?.send(JSON.stringify({ready:false}));});
   });
  }
  const host=await mobile.newPage(),guest=await desktop.newPage(),path='/rich-samurais-son-ninja.html';
  await host.goto(origin+path);await host.locator('#shareGame').waitFor();
  const meta=await host.evaluate(()=>({url:document.querySelector('meta[property="og:url"]').content,image:document.querySelector('meta[property="og:image"]').content,canonical:document.querySelector('link[rel="canonical"]').href,referrer:document.querySelector('meta[name="referrer"]').content}));
  assert.equal(meta.url,publicUrl);assert.equal(meta.canonical,publicUrl);assert.equal(meta.referrer,'no-referrer');assert.equal(new URL(meta.image).pathname,'/images/games/samurai-havoc-share.jpg');
  assert.equal((await host.request.get(origin+new URL(meta.image).pathname)).status(),200);
  const header=await host.locator('.rs-head-tools').evaluate(el=>({right:el.getBoundingClientRect().right,controls:Array.from(el.querySelectorAll('button')).map(b=>({width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height,right:b.getBoundingClientRect().right}))}));
  assert.ok(header.right<=320.5);for(const b of header.controls)assert.ok(b.width>=44&&b.height>=44&&b.right<=320.5,JSON.stringify(b));
  await host.locator('#shareGame').click();assert.equal(await host.locator('#samuraiShareStatus').textContent(),'Share sheet opened.');
  assert.equal(await host.evaluate(()=>window.shareFixture.shares[0].url),publicUrl);
  await host.evaluate(()=>window.shareFixture.mode='cancel');await host.locator('#shareGame').click();assert.equal(await host.locator('#samuraiShareStatus').textContent(),'Sharing cancelled.');assert.equal(await host.evaluate(()=>window.shareFixture.copies.length),0);
  await guest.goto(origin+path);await guest.locator('#shareGame').waitFor();
  await guest.evaluate(()=>window.shareFixture.mode='copy');await guest.locator('#shareGame').click();assert.match(await guest.locator('#samuraiShareStatus').textContent(),/Link copied/);assert.equal(await guest.evaluate(()=>window.shareFixture.copies.at(-1)),publicUrl);
  await guest.evaluate(()=>window.shareFixture.mode='manual');await guest.locator('#shareGame').click();assert.ok(await guest.locator('#samuraiShareManual').isVisible());assert.equal(await guest.locator('#samuraiShareManual').inputValue(),publicUrl);
  await host.locator('#quickPrivate').click();assert.ok(await host.locator('#pixelShareInvite').isHidden());
  await host.locator('#pixelCreate').click();await host.locator('#pixelShareInvite').waitFor();
  await host.evaluate(()=>window.shareFixture.mode='manual');await host.locator('#pixelShareInvite').click();await host.locator('#pixelShareManual').waitFor();
  const invite=await host.locator('#pixelShareManual').inputValue();assert.equal(invite,origin+path+'#invite='+code,'Preview invites stay in the actual matching environment');
  const fresh=await desktop.newPage();await fresh.goto(invite);await fresh.locator('#pixelJoin').waitFor();assert.equal(await fresh.locator('#pixelCode').inputValue(),code);assert.equal(new URL(fresh.url()).hash,'');await fresh.close();
  await guest.goto(origin+path+'#invite=invalid');await guest.waitForFunction(()=>location.hash===''&&document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});assert.notEqual(await guest.locator('#mode').inputValue(),'match');assert.equal(opens.length,1);
  await guest.goto(invite);await guest.locator('#pixelJoin').waitFor();assert.equal(await guest.locator('#mode').inputValue(),'match');assert.equal(await guest.locator('#pixelCode').inputValue(),code);assert.equal(new URL(guest.url()).hash,'');assert.match(await guest.locator('#pixelStatus').textContent(),/Invite received/);assert.equal(opens.length,1,'Invite link never opens an online seat automatically');
  // Simulate the login return route without using a live user account or exposing the invite in Tap In's URL.
  await guest.locator('#pixelTapIn').click();await guest.waitForURL('**/tap-in.html?next=*');assert.ok(!guest.url().includes(code));await guest.goto(origin+path);await guest.locator('#pixelJoin').waitFor();assert.equal(await guest.locator('#pixelCode').inputValue(),code);
  await guest.locator('#pixelJoin').click();await host.getByText('Both players connected.').waitFor();assert.ok(await guest.locator('#pixelShareInvite').isHidden());
  await host.locator('#start').click();await Promise.all([host,guest].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.hasAttribute('data-havoc-screen')&&document.querySelector('#app')?.dataset.gameplayActive==='true',null,{timeout:5000})));
  for(const p of [host,guest]){assert.ok(await p.locator('#pixelShareInvite').isHidden());assert.ok(await p.locator('#pixelShareManual').isHidden());assert.ok(await p.locator('#shareGame').isHidden());}
  assert.equal(await host.locator('#pixelShareManual').inputValue(),'');
  // Public host seat must not reveal a new invite sharing action.
  await guest.close();await host.close();const p=await mobile.newPage();await p.goto(origin+path);await p.locator('#quickPrivate').click();await p.locator('#pixelFind').click();await p.waitForFunction(c=>document.querySelector('#pixelCode').value===c,code);assert.ok(await p.locator('#pixelShareInvite').isHidden());await p.locator('#pixelLeave').click();assert.ok(await p.locator('#pixelShareInvite').isHidden());
  console.log('SAMURAI_SHARE_BROWSER_PASS 320px share controls, native handoff/cancel, desktop copy/manual, actual direct-link lobby, explicit sign-in return/join, private host only, no links in live fight, static social card');
 }finally{await Promise.all([mobile.close(),desktop.close()]);await Promise.all([hostBrowser.close(),guestBrowser.close()]);}
}

export async function testSamuraiInviteAuthRecovery(browser,origin){
 const ctx=await browser.newContext(),code='A12B34C56DEF',path='/rich-samurais-son-ninja.html';
 try{
  const user={id:'98fa0222-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
  const other={...user,id:'98fa0333-1111-4111-8111-111111111111'};
  const exp=Math.floor(Date.now()/1000)+3600,encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const token=[encode({alg:'HS256',typ:'JWT'}),encode({sub:user.id,role:'authenticated',exp}),Buffer.from('fixture').toString('base64url')].join('.');
  await ctx.addInitScript(({user,token,exp})=>{if(!sessionStorage.getItem('share-recovery-fixture-seeded')){sessionStorage.setItem('share-recovery-fixture-seeded','1');localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));}},{user,token,exp});
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin){if(u.pathname==='/tap-in.html')return route.fulfill({contentType:'text/html',body:'<h1>Fixture sign-in</h1>'});return route.continue();}
   if(u.origin!=='https://rb-browser-fixture.invalid')return route.abort();
   const reply=data=>route.fulfill({json:data,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   return reply(route.request().method()==='OPTIONS'?{}:u.pathname==='/auth/v1/user'?other:[]);
  });
  const p=await ctx.newPage();await p.goto(origin+path+'#invite='+code);
  await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='reconnect');
  assert.equal(await p.locator('#pixelJoin').count(),0,'No controller mounted with mismatched identity');
  const access=p.getByRole('link',{name:'Return to Tap In'}),href=await access.getAttribute('href');assert.ok(!href.includes(code)&&!href.includes('invite='));
  await access.click();await p.waitForURL('**/tap-in.html?next=*');assert.ok(!p.url().includes(code));
  await p.evaluate(()=>localStorage.removeItem('rich-bizness-auth'));
  await p.goto(origin+path);await p.locator('#pixelJoin').waitFor();assert.equal(await p.locator('#pixelCode').inputValue(),code);
  console.log('SAMURAI_SHARE_AUTH_RECOVERY_PASS mismatched owner still blocks controller, code excluded from Tap In query, explicit sign-in return preserves invite');
 }finally{await ctx.close();}
}

// Like private invites, a shared replay capability must never be copied into
// the Tap In next-query when the standalone auth guard needs recovery.
export async function testSamuraiReplayAuthRecovery(browser,origin){
 const ctx=await browser.newContext(),token='d'.repeat(64),path='/rich-samurais-son-ninja.html';let requests=0;
 try{
  const user={id:'98fa0222-1111-4111-8111-111111111111',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
  const other={...user,id:'98fa0333-1111-4111-8111-111111111111'};
  const exp=Math.floor(Date.now()/1000)+3600,encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
  const auth=[encode({alg:'HS256',typ:'JWT'}),encode({sub:user.id,role:'authenticated',exp}),Buffer.from('fixture').toString('base64url')].join('.');
  await ctx.addInitScript(({user,auth,exp})=>{if(!sessionStorage.getItem('replay-recovery-fixture-seeded')){sessionStorage.setItem('replay-recovery-fixture-seeded','1');localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:auth,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));}},{user,auth,exp});
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url());
   assert.ok(!u.search.includes(token),'Capability must never become a query');
   if(u.origin===origin){
    if(u.pathname==='/tap-in.html')return route.fulfill({contentType:'text/html',body:'<h1>Fixture sign-in</h1>'});
    if(u.pathname==='/api/games/samurai-cloud-replays'){
     const body=route.request().postDataJSON();
     if(body?.action==='shared'){requests++;assert.equal(body.token,token);assert.equal(route.request().headers().authorization,undefined);return route.fulfill({status:404,json:{ok:false,error:'replay_unavailable'}});}
    }
    return route.continue();
   }
   if(u.origin!=='https://rb-browser-fixture.invalid')return route.abort();
   const reply=data=>route.fulfill({json:data,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   return reply(route.request().method()==='OPTIONS'?{}:u.pathname==='/auth/v1/user'?other:[]);
  });
  const p=await ctx.newPage();await p.goto(origin+path+'#replay='+token);
  await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='reconnect');
  assert.equal(await p.locator('#havocReplay').count(),0);assert.equal(requests,0);
  const access=p.getByRole('link',{name:'Return to Tap In'});assert.ok(!(await access.getAttribute('href')).includes(token));
  await access.click();await p.waitForURL('**/tap-in.html?next=*');assert.ok(!p.url().includes(token));
  await p.evaluate(()=>localStorage.removeItem('rich-bizness-auth'));
  await p.goto(origin+path);await p.locator('#havocReplay[open]').waitFor();
  await p.waitForFunction(()=>/unavailable|revoked/i.test(document.querySelector('[data-replay-shared-status]')?.textContent??''));
  assert.equal(requests,1);assert.equal(await p.evaluate(()=>sessionStorage.getItem('rb-samurai-replay-sign-in-v1')),null);
  await p.reload();await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});await p.locator('#replayOpen').waitFor();assert.equal(await p.locator('#havocReplay').count(),1);assert.equal(await p.locator('#havocReplay[open]').count(),0);assert.equal(requests,1);
  console.log('SAMURAI_REPLAY_AUTH_RECOVERY_PASS one-time capability recovery; no token in Tap In query, no account sent to shared viewer, no replay after reload');
 }finally{await ctx.close();}
}
