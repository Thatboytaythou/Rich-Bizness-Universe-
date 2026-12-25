import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {validCompetitiveBody} from '../api/games/samurai-competitive.js';
import {normalizeReplay,validReplayBody} from '../api/games/samurai-cloud-replays.js';
export async function testSamuraiCompetitive(browser,origin){
 const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
 const db=new PGlite(),matchId='98fa0111-1111-4111-8111-111111111111',code='A12B34C56DEF';
 const ids=['98fa0222-1111-4111-8111-111111111111','98fa0333-1111-4111-8111-111111111111'],fixture='https://rb-browser-fixture.invalid';
 const sessions=ids.map(id=>{const user={id,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;return{user,exp,token:[{alg:'HS256',typ:'JWT'},{sub:id,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture'};});
 await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;`);
 for(const sql of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225004500_samurai_cloud_replays.sql'])await db.exec(readFileSync('supabase/recovery/'+sql,'utf8'));
 await db.query("insert into rb_samurai_net.matches(id,code,host_id,guest_id,queue_kind) values($1,$2,$3,$4,'public')",[matchId,code,...ids]);
 const transport=`export async function openPixelTransport(action,code,receive,status){
  const seat=sessionStorage.getItem('rb-trial-fixture-seat');
  const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/__trial-fixture?seat='+seat);
  ws.onmessage=e=>{const x=JSON.parse(e.data);if('ready' in x)status(x.ready,x.detail);else receive(new Uint8Array(x.bytes),x.sender);};
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  return {seat,id:'${matchId}',code:'${code}',source:'public',ownerId:seat==='host'?'${ids[0]}':'${ids[1]}',send:async(bytes,reliable)=>ws.send(JSON.stringify({bytes:Array.from(bytes),reliable})),close:async()=>ws.close()};
 };export async function cancelPixelMatchmaking(){return {ok:true,cancelled:true};} export async function leavePixelMatchmaking(){return {ok:true,left:true};}`;
 const sockets=new Map(),responses=[],errors=[],cloudCaptures=[];
 const [phone,pc]=await Promise.all([browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),browser.newContext({viewport:{width:1366,height:768},reducedMotion:'reduce'})]);
 try{
  for(const [i,context] of [phone,pc].entries()){
   const {user,token,exp}=sessions[i];
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===origin&&u.pathname==='/api/games/samurai-competitive'){
     const b=req.postDataJSON();assert.ok(validCompetitiveBody(b));assert.equal(req.headers().authorization,'Bearer '+token);
     const r=await db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id]);
      return (await tx.query('select public.rb_samurai_competitive($1,$2,$3,$4,$5,$6,$7,$8) as r',[b.action,b.matchId??null,b.seq??null,b.axis??null,b.guard??null,b.move??null,b.fighter??null,b.school??null])).rows[0].r;
     });responses.push({i,b,r});return route.fulfill({json:{ok:!r.error,...r},status:r.error?403:200});
    }
    if(u.origin===origin&&u.pathname==='/api/games/samurai-cloud-replays'){
     const body=req.postDataJSON();assert.ok(validReplayBody(body));assert.equal(req.headers().authorization,'Bearer '+token);
     const capture=body.action==='save'?normalizeReplay(body.payload):null;if(capture)cloudCaptures.push({i,capture});
     const r=await db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id]);return (await tx.query('select public.rb_samurai_cloud_replays($1,$2,$3,$4,$5) as r',[body.action,body.id??capture?.canonical.id??null,capture?.payload??null,capture?.duration??null,capture?.canonical.partial??null])).rows[0].r;});
     if(r.payload)r.payload=normalizeReplay(r.payload).payload;
     return route.fulfill({json:{ok:!r.error,...r},status:r.error?400:200});
    }
    if(u.origin===fixture){const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({id:user.id,username:'fixture',display_name:'Fixture'});if(fn==='rb_samurai_career_sync')return reply({owner:user.id,state:{version:1,schools:{},focus:'fire'},revision:0,accepted:true});return reply([]);}
    if(u.origin!==origin)return route.abort();
    if(/samurai-pixel-transport-.*\.js$/.test(u.pathname))return route.fulfill({contentType:'text/javascript',body:transport});
    return route.continue();
   });
   await context.routeWebSocket(/__trial-fixture\?seat=/,ws=>{
    const seat=new URL(ws.url()).searchParams.get('seat'),peer=seat==='host'?'guest':'host';sockets.set(seat,ws);
    for(const socket of sockets.values())socket.send(JSON.stringify({ready:sockets.size===2}));
    ws.onMessage(data=>{const x=JSON.parse(data);sockets.get(peer)?.send(JSON.stringify({sender:seat,bytes:x.bytes}));});
    ws.onClose(()=>{if(sockets.get(seat)===ws)sockets.delete(seat);sockets.get(peer)?.send(JSON.stringify({ready:false}));});
   });
  }
  const [a,b]=await Promise.all([phone.newPage(),pc.newPage()]);
  for(const [i,page] of [a,b].entries()){
   page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(({user,token,exp,side})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600}));sessionStorage.setItem('rb-trial-fixture-seat',side);},{...sessions[i],side:i===0?'host':'guest'});
   await page.goto(origin+'/rich-samurais-son-ninja.html');await page.locator('#quickPrivate').click();await page.locator('#pixelFighter').selectOption(i===0?'element:fire':'element:water');
  }
  await Promise.all([a.locator('#pixelFind').click(),b.locator('#pixelFind').click()]);
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>document.querySelector('#pixelCode').value==='A12B34C56DEF')));
  assert.equal(responses.length,0,'no enrollment or polling without explicit consent');
  await a.locator('[data-trial-open]').click();await a.waitForFunction(()=>document.querySelector('[data-trial-status]').textContent.includes('Waiting'));
  await b.locator('[data-trial-open]').click();
  for(const page of [a,b])await page.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.phase==='live'&&!document.querySelector('[data-trial-move="quick"]').disabled);
  for(const page of [a,b])assert.equal(await page.locator('#app').getAttribute('data-gameplay-active'),'true');
  const layout=await a.locator('dialog.rs-competitive').evaluate(d=>({width:d.scrollWidth,client:d.clientWidth,height:d.scrollHeight,hClient:d.clientHeight,buttons:[...d.querySelectorAll('.rs-trial-buttons button')].map(b=>b.getBoundingClientRect().height)}));
  assert.ok(layout.width<=layout.client+1);assert.ok(layout.buttons.every(h=>h>=44));assert.ok(layout.height<=layout.hClient+2,'portrait controls fit: '+JSON.stringify(layout));
  // Genuine touch input on host using the browser's CDP touch device.
  const cdp=await phone.newCDPSession(a),stick=await a.locator('[data-trial-stick]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(stick.x+stick.width*.80),y:Math.round(stick.y+stick.height*.5)}]});
  await b.keyboard.down('ArrowLeft');
  await a.waitForFunction(()=>{const d=document.querySelector('[data-trial-stage]').dataset;return +d.guestX-+d.hostX<=38;});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await b.keyboard.up('ArrowLeft');await a.waitForTimeout(400);
  const hp=async(page,who)=>page.locator('[data-trial-stage]').evaluate((c,side)=>+(c.dataset[side+'Hp']),who);
  await b.keyboard.press('u');await a.waitForFunction(()=>+document.querySelector('[data-trial-stage]').dataset.hostHp<100);
  // Tap actual attack controls on moving mobile arena. Both players must land.
  for(let i=0;i<10&&await hp(a,'guest')>0;i++){
   await a.waitForTimeout(850);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(stick.x+stick.width*.80),y:Math.round(stick.y+stick.height*.5)}]});
   await a.waitForFunction(()=>{const d=document.querySelector('[data-trial-stage]').dataset;return +d.guestX-+d.hostX<=38;});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await a.waitForTimeout(200);
   const before=await hp(a,'guest');await a.locator('[data-trial-move="heavy"]').tap();
   await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.guestHp<before,before,{timeout:4000});
  }
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.phase==='done')));
  assert.equal(await hp(a,'guest'),0);assert.equal(await hp(b,'guest'),0);
  for(const page of [a,b])await page.getByRole('button',{name:'Watch recorded trial'}).waitFor({state:'visible'});
  assert.match(await a.locator('[data-trial-status]').textContent(),/VICTORY · Server result counted/);
  assert.match(await b.locator('[data-trial-status]').textContent(),/DEFEAT · Server result counted/);
  const [receipt]=(await db.query('select outcome,host_hp,guest_hp,counted from rb_samurai_net.competitive_receipts')).rows;
  assert.equal(receipt.outcome,'host');assert.equal(receipt.guest_hp,0);assert.equal(receipt.counted,true);
  for(const page of [a,b]){
   await page.getByRole('button',{name:'Watch recorded trial'}).click();
   await page.locator('#havocReplay [data-replay-list] button').first().waitFor();
   assert.match(await page.locator('#havocReplay [data-replay-list]').textContent(),/Rift Trial/);await page.locator('#havocReplay [data-replay-list] button').first().click();
   const seek=page.locator('[data-replay-seek]');await seek.evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});
   assert.equal(await page.locator('[data-replay-hp]').textContent(),'HP '+receipt.host_hp+' / '+receipt.guest_hp);
   await page.locator('[data-cloud-save]').click();
   await page.waitForFunction(()=>document.querySelector('[data-cloud-action-status]').textContent.includes('Saved privately'));
   await page.locator('[data-replay-close]').click();
   await page.locator('#havocCompetitive details summary').click();await page.locator('[data-trial-board]').click();await page.waitForFunction(()=>document.querySelector('[data-trial-ranks]').textContent.includes('3 pts'));
   assert.equal(await page.locator('#app').getAttribute('data-gameplay-active'),'false');
  }
  assert.equal(cloudCaptures.length,2);
  for(const {capture} of cloudCaptures){assert.ok(capture.duration>1000);assert.deepEqual(capture.canonical.frames.at(-1).hp,[receipt.host_hp,receipt.guest_hp]);}
  assert.equal((await db.query('select count(*) as n from rb_samurai_net.cloud_replays')).rows[0].n,2,'actual recorded trials persisted privately for both owners');
  assert.deepEqual(errors,[]);
  console.log('HAVOC_COMPETITIVE_BROWSER_PASS: isolated real SQL + two signed-in portrait/desktop browsers, touch joystick, keyboard, genuine hit/KO, server result, visual replay, cloud save and distinct standings; controls fit '+JSON.stringify(layout));
 }finally{await Promise.allSettled([phone.close(),pc.close()]);await db.close();}
}
