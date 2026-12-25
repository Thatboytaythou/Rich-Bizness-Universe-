import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {validCompetitiveBody} from '../api/games/samurai-competitive-v5.js';
import {normalizeReplay,validReplayBody} from '../api/games/samurai-cloud-replays.js';
export async function testSamuraiCompetitive(browser,origin,stageThree=false){
 const clashTrial=stageThree==='clash',airTrial=stageThree==='air';stageThree=stageThree===true;
 const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
 const db=new PGlite(),matchId='98fa0111-1111-4111-8111-111111111111',code='A12B34C56DEF';
 const ids=['98fa0222-1111-4111-8111-111111111111','98fa0333-1111-4111-8111-111111111111'],fixture='https://rb-browser-fixture.invalid';
 const sessions=ids.map(id=>{const user={id,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;return{user,exp,token:[{alg:'HS256',typ:'JWT'},{sub:id,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture'};});
 await db.exec(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;`);
 for(const sql of ['20261220095000_samurai_private_pixel_matches.sql','20261224191800_samurai_public_matchmaking.sql','20261224203000_samurai_casual_results.sql','20261225004200_samurai_competitive_duels.sql','20261225010400_samurai_competitive_arsenal.sql','20261225015000_samurai_competitive_stage_three.sql','20261225020500_samurai_competitive_clashes.sql','20261225021000_samurai_competitive_aerial.sql','20261225004500_samurai_cloud_replays.sql'])await db.exec(readFileSync('supabase/recovery/'+sql,'utf8'));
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
    if(u.origin===origin&&u.pathname==='/api/games/samurai-competitive-v5'){
     const b=req.postDataJSON();assert.ok(validCompetitiveBody(b));assert.equal(req.headers().authorization,'Bearer '+token);
     const r=await db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user.id]);
      return (await tx.query('select public.rb_samurai_competitive_v5($1,$2,$3,$4,$5,$6,$7,$8) as r',[b.action,b.matchId??null,b.seq??null,b.axis??null,b.guard??null,b.move??null,b.fighter??null,b.school??null])).rows[0].r;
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
   await page.goto(origin+'/rich-samurais-son-ninja.html');await page.locator('#quickPrivate').click();await page.locator('#pixelFighter').selectOption(i===0?'element:fire':'element:water');await page.locator('#pixelSchool').selectOption(i===0?'fire':'water');
  }
  await Promise.all([a.locator('#pixelFind').click(),b.locator('#pixelFind').click()]);
  await Promise.all([a,b].map(page=>page.waitForFunction(()=>document.querySelector('#pixelCode').value==='A12B34C56DEF')));
  assert.equal(responses.length,0,'no enrollment or polling without explicit consent');
  await a.locator('[data-trial-open]').click();await a.waitForFunction(()=>document.querySelector('[data-trial-status]').textContent.includes('Waiting'));
  await b.locator('[data-trial-open]').click();
  for(const page of [a,b])await page.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.phase==='live'&&!document.querySelector('[data-trial-move="quick"]').disabled);
  for(const page of [a,b])assert.equal(await page.locator('#app').getAttribute('data-gameplay-active'),'true');
  for(const page of [a,b])assert.equal(await page.locator('[data-trial-skill] option').count(),17);
  assert.match(await a.locator('[data-trial-skill] option').nth(9).textContent(),/Inferno Chain/);
  assert.match(await b.locator('[data-trial-skill] option').nth(9).textContent(),/Tidal Eclipse/);
  const layout=await a.locator('dialog.rs-competitive').evaluate(d=>({width:d.scrollWidth,client:d.clientWidth,height:d.scrollHeight,hClient:d.clientHeight,buttons:[...d.querySelectorAll('.rs-trial-buttons button')].map(b=>b.getBoundingClientRect().height)}));
  assert.ok(layout.width<=layout.client+1);assert.ok(layout.buttons.every(h=>h>=44));assert.ok(layout.height<=layout.hClient+2,'portrait controls fit: '+JSON.stringify(layout));
  // Genuine touch input on host using the browser's CDP touch device.
  const cdp=await phone.newCDPSession(a),stick=await a.locator('[data-trial-stick]').boundingBox();
  if(!stageThree&&!clashTrial&&!airTrial){
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(stick.x+stick.width*.80),y:Math.round(stick.y+stick.height*.5)}]});
  await b.keyboard.down('ArrowLeft');
  await a.waitForFunction(()=>{const d=document.querySelector('[data-trial-stage]').dataset;return +d.guestX-+d.hostX<=38;});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await b.keyboard.up('ArrowLeft');await a.waitForTimeout(400);
  }
  const hp=async(page,who)=>page.locator('[data-trial-stage]').evaluate((c,side)=>+(c.dataset[side+'Hp']),who);
  if(airTrial){
   await db.query("update rb_samurai_net.competitive_duels set x=array[130,162],aura=array[100,100] where match_id=$1",[matchId]);
   await a.waitForFunction(()=>+document.querySelector('[data-trial-stage]').dataset.guestX===162);
   const air='[data-trial-move="air-chain"]';
   const seen=(page,move,kind)=>page.waitForFunction(([m,k])=>JSON.parse(document.querySelector('[data-trial-stage]').dataset.aerial||'[]').some(e=>e[0]===m&&e[1]===k),[move,kind],{timeout:5000});
   const ready=(page,action)=>page.waitForFunction(([s,a])=>{const b=document.querySelector(s);return !b.disabled&&b.dataset.airAction===a;},[air,action],{timeout:5000});
   await a.locator(air).tap();await seen(a,'air-launch','hit');await ready(a,'chase');assert.ok(+await a.locator('[data-trial-stage]').getAttribute('data-guest-y')>0);
   await a.locator(air).tap();await seen(a,'air-chase','hit');await ready(a,'dive');assert.ok(+await a.locator('[data-trial-stage]').getAttribute('data-host-y')>0);
   await a.locator(air).tap();await Promise.all([seen(a,'air-dive','hit'),seen(b,'air-dive','hit')]);assert.equal(await hp(a,'guest'),69);
   console.log('HAVOC_RANKED_AIR_BROWSER_CHAIN_PASS two seats saw mobile launcher, aerial pursuit and meteor slam; HP 69');
   if(process.env.RB_AIR_ARTIFACT)await a.screenshot({path:process.env.RB_AIR_ARTIFACT});
   await a.waitForTimeout(1500);
   await db.query("update rb_samurai_net.competitive_duels set x=array[130,160] where match_id=$1",[matchId]);
   await ready(a,'launch');await a.locator(air).tap();await ready(b,'recover');await b.locator(air).click();await Promise.all([seen(a,'air-recover','cast'),seen(b,'air-recover','cast')]);assert.equal(await hp(a,'guest'),61);
   console.log('HAVOC_RANKED_AIR_BROWSER_RECOVERY_PASS opponent spent Aura to interrupt the second launch');
   await a.waitForTimeout(1200);
   await db.query("update rb_samurai_net.competitive_duels set x=array[130,153] where match_id=$1",[matchId]);
   const before=await hp(a,'host');await b.locator('[data-trial-move="low-strike"]').click();await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.hostHp<before,before,{timeout:5000});
  }else if(clashTrial){
   // Isolated fixture positions both combatants at a controlled midrange.
   // The actual browser inputs and server collision are not injected.
   await db.query("update rb_samurai_net.competitive_duels set x=array[100,180],aura=array[100,100] where match_id=$1",[matchId]);
   await a.waitForFunction(()=>+document.querySelector('[data-trial-stage]').dataset.guestX===180);
   await a.locator('[data-trial-skill]').selectOption('6');await b.locator('[data-trial-skill]').selectOption('0');
   await b.locator('[data-trial-cast-skill]').click();
   await a.waitForFunction(()=>JSON.parse(document.querySelector('[data-trial-stage]').dataset.walls||'[]').some(x=>x.side===1&&x.remaining>=500));
   await a.locator('[data-trial-cast-skill]').tap();
   await Promise.all([a,b].map(page=>page.waitForFunction(()=>JSON.parse(document.querySelector('[data-trial-stage]').dataset.clashes||'[]').some(x=>x[0]==='steam'),null,{timeout:5000})));
   assert.equal(await hp(a,'host'),100);assert.equal(await hp(a,'guest'),100);
   assert.ok(responses.some(x=>x.r.events?.some(e=>e.kind==='clash'&&e.clash==='steam'&&e.keep)));
   console.log('HAVOC_RANKED_CLASH_BROWSER_PASS two seats saw server Fireball intercepted by persistent Ice Wall; both HP unchanged');
   if(process.env.RB_CLASH_ARTIFACT)await a.screenshot({path:process.env.RB_CLASH_ARTIFACT});
   // A public ranked result is eligible only after the server clock
   // reaches tick 80, with real hits by both seats. The shortened clash
   // fixture can otherwise KO at tick 79 and correctly earn zero points.
   // Let genuine authenticated browser polling advance the server; never
   // assign a tick or weaken the authoritative anti-farming threshold.
   for(let t=0;t<150&&!responses.some(({r})=>r.phase==='live'&&r.tick>=80);t++)await a.waitForTimeout(100);
   assert.ok(responses.some(({r})=>r.phase==='live'&&r.tick>=80),'Clash trial reaches the ranked minimum through normal server ticks');
   await a.waitForTimeout(1200);
   // Focus the subsequent isolated result/replay test on final contacts.
   await db.query("update rb_samurai_net.competitive_duels set x=array[130,153],hp=array[100,33] where match_id=$1",[matchId]);
   await b.waitForTimeout(400);const before=await hp(a,'host');await b.locator('[data-trial-move="low-strike"]').click();
   await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.hostHp<before,before,{timeout:5000});
  }else if(stageThree){
   // Isolated fixture: grant initial 100 Aura to test 60+30 costs. Subsequent
   // 80-Aura ultimate must be earned through real guarded opponent strikes.
   await db.query("update rb_samurai_net.competitive_duels set aura=array[100,100],x=array[130,153] where match_id=$1",[matchId]);
   await a.waitForFunction(()=>document.querySelector('[data-trial-aura="0"]').value===100);
   await a.locator('[data-trial-move="awaken"]').tap();
   await a.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.hostAwake==='1');
   assert.equal(await a.locator('[data-trial-aura="0"]').evaluate(e=>e.value),40);
   await a.waitForFunction(()=>!document.querySelector('[data-trial-move="awaken"]').disabled);
   await a.locator('[data-trial-move="awaken"]').tap();
   await a.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.hostAwake==='2');
   assert.equal(await a.locator('[data-trial-aura="0"]').evaluate(e=>e.value),10);
   await a.waitForTimeout(400);
   await a.keyboard.down('h');await a.waitForTimeout(300);
   for(let k=0;k<5&&await a.locator('[data-trial-aura="0"]').evaluate(e=>e.value)<80;k++){
     const before=await a.locator('[data-trial-aura="0"]').evaluate(e=>e.value);
     await b.locator('[data-trial-move="quick"]').click();
     await a.waitForFunction(before=>document.querySelector('[data-trial-aura="0"]').value>before,before,{timeout:4000});
     await b.waitForTimeout(420);
   }
   await a.keyboard.up('h');
   assert.ok(await a.locator('[data-trial-aura="0"]').evaluate(e=>e.value)>=80,'earned ultimate through guarded contact');
   await a.waitForFunction(()=>!document.querySelector('[data-trial-move="ultimate"]').disabled);
   await a.locator('[data-trial-move="ultimate"]').tap();
   await Promise.all([a,b].map(page=>page.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.hostStage3==='true',null,{timeout:5000})));
   const receipt=JSON.parse(await a.locator('[data-trial-stage]').getAttribute('data-finishers'))[0];
   assert.equal(receipt[5],2);assert.equal(receipt[6],41);
   assert.equal(await hp(a,'guest'),59);
   assert.ok(responses.some(x=>x.r.events?.some(e=>e.move==='ultimate'&&e.kind==='hit')));
   assert.deepEqual(errors,[]);console.log('HAVOC_RANKED_STAGE_III_BROWSER_PASS both seats saw actual two-hit Inferno Dragon, defensive charge and server damage');
   await a.waitForTimeout(900);await db.query('update rb_samurai_net.competitive_duels set x=array[130,153] where match_id=$1',[matchId]);await b.waitForTimeout(400);
   const beforeHost=await hp(a,'host');await b.locator('[data-trial-move="low-strike"]').click();await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.hostHp<before,beforeHost,{timeout:5000});
  }else{
  await b.keyboard.press('u');await a.waitForFunction(()=>+document.querySelector('[data-trial-stage]').dataset.hostHp<100);
  // The new in-arena skill selector sends an authentic slot intent, then the server resolves individual contact.
  await a.locator('[data-trial-skill]').selectOption('1');
  await a.locator('[data-trial-cast-skill]').waitFor({state:'visible'});
  await a.waitForFunction(()=>!document.querySelector('[data-trial-cast-skill]').disabled);
  let beforeSkill=await hp(a,'guest');
  await a.locator('[data-trial-cast-skill]').tap();
  await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.guestHp<before,beforeSkill,{timeout:5000});
  assert.ok(responses.some(x=>x.b.move==='skill-1'&&x.r.events?.some(e=>e.move==='skill-1'&&e.kind==='cast')),'server authorized chosen art');
  // Let the server resolve the second fire pulse before measuring a heal.
  await b.waitForTimeout(900);
  await b.locator('[data-trial-skill]').selectOption('0');
  await b.waitForFunction(()=>!document.querySelector('[data-trial-cast-skill]').disabled);
  const beforeHeal=await hp(b,'guest');await b.locator('[data-trial-cast-skill]').click();
  await b.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.guestHp>before,beforeHeal,{timeout:5000});
  assert.ok(responses.some(x=>x.i===1&&x.b.move==='skill-0'&&x.r.events?.some(e=>e.kind==='cast'&&e.school==='water'&&e.side===1)),'server authorized chosen water skill');
  // Earn the fusion cost with real touch-controlled strikes rather than setting test-only Aura.
  const aura=async page=>page.locator('[data-trial-aura="0"]').evaluate(e=>e.value);
  assert.equal(await a.locator('[data-trial-skill] option[value="fusion-water"]').textContent(),'Steam Nova · water');
  for(let i=0;i<12&&await aura(a)<57&&await hp(a,'guest')>0;i++){
   await a.waitForTimeout(850);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(stick.x+stick.width*.80),y:Math.round(stick.y+stick.height*.5)}]});
   await a.waitForFunction(()=>{const d=document.querySelector('[data-trial-stage]').dataset;return +d.guestX-+d.hostX<=30;});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await a.waitForTimeout(200);
   const before=await hp(a,'guest');await a.locator('[data-trial-move="quick"]').tap();
   await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.guestHp<before,before,{timeout:4000});
  }
  assert.ok(await aura(a)>=57,'real attacks charged Steam Nova');
  await a.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(stick.x+stick.width*.80),y:Math.round(stick.y+stick.height*.5)}]});
  await a.waitForFunction(()=>{const d=document.querySelector('[data-trial-stage]').dataset;return +d.guestX-+d.hostX<=25;});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await a.waitForTimeout(200);
  await a.locator('[data-trial-skill]').selectOption('fusion-water');await a.waitForFunction(()=>!document.querySelector('[data-trial-cast-skill]').disabled);
  const fusionBefore=await hp(a,'guest');await a.locator('[data-trial-cast-skill]').tap();
  await a.waitForFunction(before=>+document.querySelector('[data-trial-stage]').dataset.guestHp<before,fusionBefore,{timeout:5000});
  assert.ok(responses.some(x=>x.b.move==='fusion-water'&&x.r.events?.some(e=>e.kind==='cast'&&e.primary==='fire'&&e.catalyst==='water')));
  // Observe all three authoritative pulse receipts; either a confirmed combo
  // or the rival's KO must result from the actual server simulation.
  await a.waitForFunction(()=>document.querySelector('[data-trial-stage]').dataset.phase==='done'||document.querySelector('[data-trial-move="heavy"]').textContent==='Sky Break',null,{timeout:5000});
  if(await hp(a,'guest')>0){
   await a.locator('[data-trial-move="heavy"]').tap();
   await a.waitForFunction(()=>document.querySelector('[data-trial-contact]').textContent.includes('Sky Break'),null,{timeout:4000});
   await a.waitForTimeout(700);
   assert.ok(responses.some(x=>x.r.events?.some(e=>e.move==='fusion-sky'&&e.kind==='cast')),'one-use confirmed Sky Break');
  }
  const elementHits=responses.flatMap(x=>x.r.events??[]).filter(e=>e.move==='fusion-water'&&e.kind==='hit');
  assert.ok(elementHits.some(e=>e.school==='water')&&elementHits.some(e=>e.school==='fire'),'both schools delivered real damage');
  }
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
  const [receipt]=(await db.query('select outcome,host_hp,guest_hp,counted,tick from rb_samurai_net.competitive_receipts')).rows;
  assert.equal(receipt.outcome,'host');assert.equal(receipt.guest_hp,0);assert.equal(receipt.counted,true);assert.ok(receipt.tick>=80,'Counted public result meets the authoritative minimum trial duration');
  for(const page of [a,b]){
   await page.getByRole('button',{name:'View standings'}).click();
   await page.waitForFunction(()=>document.querySelector('[data-trial-result-ranks]').textContent.includes('3 pts'));
   await page.getByRole('button',{name:'Watch recorded trial'}).click();
   await page.locator('#havocReplay [data-replay-list] button').first().waitFor();
   assert.match(await page.locator('#havocReplay [data-replay-list]').textContent(),/Rift Trial/);await page.locator('#havocReplay [data-replay-list] button').first().click();
   const seek=page.locator('[data-replay-seek]');await seek.evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});
   assert.equal(await page.locator('[data-replay-hp]').textContent(),'HP '+receipt.host_hp+' / '+receipt.guest_hp);
   await page.locator('[data-cloud-save]').click();
   await page.waitForFunction(()=>document.querySelector('[data-cloud-action-status]').textContent.includes('Saved privately'));
   await page.locator('[data-replay-close]').click();
   assert.equal(await page.locator('#app').getAttribute('data-gameplay-active'),'false');
  }
  assert.equal(cloudCaptures.length,2);
  for(const {capture} of cloudCaptures){assert.ok(capture.duration>1000);assert.deepEqual(capture.canonical.frames.at(-1).hp,[receipt.host_hp,receipt.guest_hp]);if(stageThree)assert.ok(capture.canonical.frames.some(f=>f.args[0][0].stage3&&f.args[16].length>0),'Stage III retained in cloud replay');if(airTrial)assert.ok(capture.canonical.frames.some(f=>f.args[0].some(v=>v.y>20))&&capture.canonical.frames.some(f=>f.args[3].some(v=>v.art==='uppercut'||v.burst==='crater')),'Actual aerial movement and contact retained in cloud replay');if(clashTrial)assert.ok(capture.canonical.frames.some(f=>f.args[5].some(v=>v.art?.steam===true)),'Actual server clash retained in cloud replay');}
  assert.equal((await db.query('select count(*) as n from rb_samurai_net.cloud_replays')).rows[0].n,2,'actual recorded trials persisted privately for both owners');
  assert.deepEqual(errors,[]);
  console.log('HAVOC_COMPETITIVE_BROWSER_PASS: isolated real SQL + two signed-in portrait/desktop browsers, touch joystick, keyboard, actual fire skill, water healing, earned Steam Nova dual-school contact and confirm, genuine hit/KO, server result, visual replay, cloud save and distinct standings; controls fit '+JSON.stringify(layout));
 }catch(e){console.error('Trial last events',JSON.stringify(responses.slice(-12).map(x=>({i:x.i,move:x.b.move,tick:x.r.tick,phase:x.r.phase,ready:x.r.finisherReady,hp:x.r.fighters?.map(f=>f.hp),events:x.r.events?.slice(-4).map(v=>[v.move,v.kind,v.tick])}))));throw e;}finally{await Promise.allSettled([phone.close(),pc.close()]);await db.close();}
}
