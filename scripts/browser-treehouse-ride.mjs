import assert from 'node:assert/strict';
export async function testTreehouseRide(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());p.on('pageerror',e=>errors.push(e.message));
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-treehouse-ride-v1')));
 const snap=()=>p.evaluate(()=>{const d=document.querySelector('#app').dataset;return {x:+d.rideX,speed:+d.rideSpeed,distance:+d.rideDistance,kills:+d.rideKills,route:d.rideRoute,active:d.gameplayActive};});
 // Use the actual touch hit target, not a requestAnimationFrame-based actionability
 // wait on a simulation clock that is deliberately paused. Never click through overlays.
 const tap=async s=>{
  const hit=await p.locator(s).evaluate(b=>{
   b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
   const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   return {x,y,ok:!b.disabled&&r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&b.contains(document.elementFromPoint(x,y))};
  });
  assert.ok(hit.ok,'Physical tap target must be visible and unobstructed: '+s+' '+JSON.stringify(hit));
  await p.touchscreen.tap(hit.x,hit.y);
 };
 try{
 await p.addInitScript(()=>{if(!localStorage.getItem('rb-treehouse-ride-v1'))localStorage.setItem('rb-treehouse-ride-v1',JSON.stringify({xp:100,level:1,best:123,chapter:2,cash:25,shards:20,upgrades:['armor'],legacyMarker:'preserve'}));});
 await p.bringToFront();const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));await p.goto(origin+'/treehouse-ride.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();
 assert.equal(await p.locator('#chapter').textContent(),'2');assert.equal(await p.locator('#best').textContent(),'123');
 if(capture)await capture(p,'launch');
 const untouched=await saved();await p.locator('#mode').selectOption('online');await tap('#start');assert.equal((await snap()).active,'false');assert.match(await p.locator('#log').textContent(),/wait for a verified rider/);assert.deepEqual(await saved(),untouched);await p.locator('#mode').selectOption('campaign');
 await tap('[data-up=ultimate]');assert.equal((await saved()).shards,12);assert.equal((await saved()).legacyMarker,'preserve');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.ok((await saved()).upgrades.includes('ultimate'));
 await p.locator('#difficulty').selectOption('1');await tap('#start');
 const mini=p.locator('#rb-omni-mini');await mini.waitFor({state:'hidden',timeout:8000});
 await p.clock.runFor(300);
 // Fire a real projectile down the center at the opening raider.
 await tap('[data-act=fire]');await p.clock.runFor(1250);assert.ok((await snap()).kills>=1,'opening raider must be destroyed by a real blast '+JSON.stringify(await snap()));
 if(capture)await capture(p,'combat');
 const cdp=await ctx.newCDPSession(p);const stick=await p.locator('#joystick').boundingBox();const x=stick.x+stick.width/2,y=stick.y+stick.height/2;
 assert.ok(stick.y+stick.height<=844,'joystick must remain in portrait view');assert.ok(await p.locator('[data-act=ultimate]').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+1),'all controls must fit');
 const before=await snap();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+24,y:y-22,id:1}]});await p.clock.runFor(600);const moved=await snap();assert.ok(moved.x>before.x+.2&&moved.speed>before.speed+7,'native diagonal steering and throttle '+JSON.stringify([before,moved]));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await p.clock.runFor(850);const stop=await snap();await p.clock.runFor(450);const stopped=await snap();assert.ok(Math.abs(stop.x-stopped.x)<.04,'touch cancel stops drift');assert.ok(stopped.distance>before.distance);
 if(capture)await capture(p,'road');
 // Freeze the clock for the hit test. The physical tap must reach the actual button.
 const nitro=p.locator('[data-act=dash]');
 const hit=await nitro.evaluate(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,ok:document.elementFromPoint(x,y)===b&&r.bottom<=innerHeight,boost:parseInt(document.querySelector('#boostText').textContent)}});
 assert.ok(hit.ok,'nitro button hit test '+JSON.stringify(hit));await p.touchscreen.tap(hit.x,hit.y);assert.ok(parseInt(await p.locator('#boostText').textContent())<=hit.boost-21);assert.ok(await nitro.isDisabled());
 await p.clock.runFor(900);if(capture)await capture(p,'nitro');
 const gas=await snap();await p.keyboard.down('ArrowDown');await p.clock.runFor(2500);await p.keyboard.up('ArrowDown');const braked=await snap();assert.ok(braked.speed<gas.speed-20,'real brake '+JSON.stringify([gas,braked]));
 // Crown button uses actual banked garage upgrade and boost. Wait until charged.
 await p.clock.runFor(2600);assert.ok(await p.locator('[data-act=ultimate]').isEnabled());await tap('[data-act=ultimate]');assert.ok(await p.locator('[data-act=ultimate]').isDisabled());await p.clock.runFor(180);if(capture)await capture(p,'crown');
 await p.keyboard.down('ArrowUp');for(let i=0;i<15&&!(await p.locator('#fork').isVisible());i++)await p.clock.runFor(600);await p.keyboard.up('ArrowUp');
 assert.ok(await p.locator('#fork').isVisible(),'fork visible on real course '+JSON.stringify(await snap()));await tap('[data-route=storm]');assert.equal((await snap()).route,'storm');if(capture)await capture(p,'storm');
 await tap('#pause');await mini.waitFor({state:'visible',timeout:8000});const frozen=await snap();await p.clock.runFor(750);assert.equal((await snap()).distance,frozen.distance);await tap('#resume');await mini.waitFor({state:'hidden'});await tap('#pause');await tap('#abort');assert.equal((await saved()).shards,12);assert.equal((await saved()).chapter,2);assert.equal((await saved()).legacyMarker,'preserve');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 console.log('TREEHOUSE_CROWN_BROWSER_PASS',width,'native diagonal touch/cancel, physical nitro, brake, equipped crown, actual route fork, pause/resume, abort and legacy reload');
 }finally{await ctx.close();}
 await testTreehouseConvoy(browser,origin);
}

export async function testTreehouseConvoy(browser,origin){
 const slug='treehouse-ride',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const contexts=[],members=new Set(),peers=new Map(),calls=[],errors=[];let room=null;
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 function presence(){const state={};for(const [id,peer] of peers){if(peer.tracked)state[id]={metas:[{...peer.tracked,phx_ref:peer.ref}]};}
 // A forged unrelated presence may join the socket but cannot satisfy canonical membership.
 state[outsider]={metas:[{room:rid,contract:'treehouse-score-relay-v1',session:'33333333-3333-4333-8333-333333333333',sequence:100,score:999,phx_ref:'outsider'}]};
 for(const peer of peers.values())if(peer.topic)peer.ws.send(JSON.stringify([peer.joinRef,null,peer.topic,'presence_state',state]));}
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{Math.random=()=>0;localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));if(!localStorage.getItem('rb-treehouse-ride-v1'))localStorage.setItem('rb-treehouse-ride-v1',JSON.stringify({best:987,chapter:2,cash:25,shards:20,xp:500,level:1,legacyMarker:'keep'}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>{const peer={ws,topic:'',joinRef:null,tracked:null,ref:''};peers.set(uid,peer);ws.onMessage(raw=>{if(typeof raw!=='string'){errors.push('unexpected binary realtime payload');return;}const [joinRef,ref,topic,event,payload]=JSON.parse(raw);const reply=()=>ws.send(JSON.stringify([joinRef,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[]}}]));
    if(event==='phx_join'){peer.topic=topic;peer.joinRef=joinRef;reply();presence();}else if(event==='presence'&&payload.event==='track'){assert.ok(members.has(uid));peer.tracked=payload.payload;peer.ref=String(ref);reply();presence();}else if(event==='phx_leave'){peer.tracked=null;reply();presence();}else if(event==='heartbeat'||event==='access_token'){reply();}});ws.onClose(()=>{if(peers.get(uid)===peer)peers.delete(uid);presence();});});
  await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({display_name:'Fixture',username:'fixture'});
    if(['rb_game_action','rb_game_save_action'].includes(fn)){errors.push('Unranked relay sent a reward/save receipt');return reply({},400);}
    if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(a.p_game_slug,slug);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,6);room={id:rid,room_code:'SKY001',game_key:slug,host_user_id:host,room_type:'private',max_players:6,status:'waiting',metadata:{contract:'treehouse-score-relay-v1'}};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code==='SKY001'){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
    if(fn==='game_room_members'){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(u.searchParams.get('room_id'),'eq.'+rid);return reply([...members].map(id=>({user_id:id,role:id===host?'host':'player',status:'active'})));}return reply([]);});
  await p.clock.install();await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }

 const tap=(p,id)=>p.locator(id).tap(),ready=p=>p.locator('#app').getAttribute('data-ride-convoy-ready'),active=p=>p.locator('#app').getAttribute('data-gameplay-active'),saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-treehouse-ride-v1')));
 try{
  const [a,b]=await Promise.all([connect(host,390),connect(guest,320)]);const sa=await saved(a),sb=await saved(b);
  await a.locator('#mode').selectOption('online');await tap(a,'#start');assert.equal(await active(a),'false');assert.match(await a.locator('#log').textContent(),/wait for a verified rider/);
  await tap(a,'#createRoom');await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('WAITING FOR VERIFIED RIDER'));await tap(a,'#start');assert.equal(await active(a),'false');assert.notEqual(await ready(a),'true');
  await b.locator('#roomCode').fill('SKY001');await tap(b,'#joinRoom');await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.dataset.rideConvoyReady==='true',null,{timeout:15000})));
  await a.locator('#difficulty').selectOption('3');await b.locator('#difficulty').selectOption('3');await tap(a,'#start');await tap(b,'#start');assert.equal(await active(a),'true');assert.equal(await active(b),'true');
  // Seed zero, no upgrades and no input naturally crashes a difficulty-three ride
  // after about 33 simulated seconds. Every 250ms jump executes the real fixed steps.
  for(let i=0;i<180&&await active(a)==='true';i++){await Promise.all([a.clock.fastForward(250),b.clock.fastForward(250)]);if(i%4===0)await pause(50);}
  assert.equal(await active(a),'false');assert.match(await a.locator('#log').textContent(),/UNRANKED CONVOY COMPLETE/);assert.deepEqual(await saved(a),sa);assert.deepEqual(await saved(b),sb);assert.deepEqual(errors,[]);
  // If the other rider finished too, the same room can launch a fresh ride.
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.dataset.rideConvoyReady==='true')));await tap(a,'#start');await tap(b,'#leaveRoom');await a.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='false');assert.match(await a.locator('#log').textContent(),/CONVOY CONNECTION LOST/);await tap(a,'#start');assert.equal(await active(a),'false');assert.deepEqual(await saved(a),sa);assert.deepEqual(errors,[]);
  assert.ok(calls.some(c=>c[0]===host&&c[1]==='create')&&calls.some(c=>c[0]===guest&&c[1]==='join')&&calls.some(c=>c[0]===guest&&c[1]==='leave'));
  console.log('TREEHOUSE_CONVOY_BROWSER_PASS: canonical six-seat convoy admission, two signed-in riders, guest/no-room and one-seat denial, outsider presence ignored, natural ride completion without career or cloud reward, disconnect abandonment');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
