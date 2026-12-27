import assert from 'node:assert/strict';
const slug='market-flip',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',room={id:rid,room_code:'CAP123',game_key:slug,host_user_id:host,max_players:2,game_state:{scores:{}}};
export async function testMarketRace(browser,origin){
 const contexts=[],members=new Set(),calls=[],errors=[];
 async function connect(uid,width,cash){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp,cash})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));const key='rb-market-flip:owner:'+encodeURIComponent(user.id);if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({cash,day:4,best:880,intel:3}));},{user,token,exp,cash});
  // Force a real transport fallback, not a simulated Realtime success status.
  await ctx.routeWebSocket('**/*',s=>s.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user'){assert.equal(req.headers().authorization,'Bearer '+token);return reply(user);}
   const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({username:'test',display_name:'Test Trader'});if(fn==='game_scores'&&method==='GET')return reply([]);
   if(fn==='rb_game_action'||fn==='rb_game_save_action'||fn==='game_moves'||fn==='game_rooms'){errors.push('Unranked race attempted direct writes or XP');return reply({},400);}
   if(fn!=='rb_game_room_action')return reply([]);
   assert.equal(req.headers().authorization,'Bearer '+token);const a=req.postDataJSON();assert.equal(a.p_game_slug,slug);const payload=a.p_payload;calls.push({uid,action:a.p_action,payload});
   if(a.p_action==='create'&&uid===host){assert.equal(payload.max_players,2);members.add(uid);}
   else if(a.p_action==='join'&&payload.room_code==='CAP123')members.add(uid);
   else if(a.p_action==='score'&&members.has(uid)){assert.equal(payload.room_id,rid);assert.ok(Number.isInteger(payload.score)&&payload.score>=0&&payload.score<=2147483647);room.game_state.scores[uid]=payload.score;}
   else if(a.p_action==='snapshot'&&members.has(uid)){assert.equal(payload.room_id,rid);}
   else if(a.p_action==='leave'&&members.has(uid)){assert.equal(payload.room_id,rid);members.delete(uid);}
   else return reply({message:'Room unavailable'},400);
   return reply({ok:true,room});
  });
  await p.goto(origin+'/'+slug+'.html',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');assert.equal(await p.locator('#app').getAttribute('data-rb-game-auth'),'account');return p;
 }
 try{
  const [a,b]=await Promise.all([connect(host,390,12345),connect(guest,320,11223)]);assert.equal(await a.locator('#cashValue').textContent(),'12,345');assert.equal(await b.locator('#cashValue').textContent(),'11,223');
  await a.locator('#createRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomCode')?.value==='CAP123');
  await b.locator('#roomCode').fill('cap123');await b.locator('#joinRoom').tap();await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('CAP123'));
  assert.equal(await a.locator('#cashValue').textContent(),'10,000');assert.equal(await b.locator('#cashValue').textContent(),'10,000','race cannot overwrite or inherit campaign cash');
  await a.locator('#start').tap();await b.locator('#start').tap();await a.locator('#buy5').tap();await b.locator('#buy1').tap();await a.locator('#next').tap();await b.locator('#next').tap();
  await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('RIVAL SCORE'),{},{timeout:12000});await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('RIVAL SCORE'),{},{timeout:12000});assert.ok(room.game_state.scores[host]>0&&room.game_state.scores[guest]>0);
  const own=(p,id)=>p.evaluate(id=>JSON.parse(localStorage.getItem('rb-market-flip-race:cccccccc-cccc-4ccc-8ccc-cccccccccccc:owner:'+id)),id);
  assert.equal((await own(a,host)).holdings.smoke.qty,5);assert.equal((await own(b,guest)).holdings.smoke.qty,1);
  // Reconnect from a genuinely reloaded client, then verify the separate race checkpoint.
  await b.locator('#mfPause').tap();const raceSave=await own(b,guest);await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');assert.equal(await b.locator('#cashValue').textContent(),'11,223');
  await b.locator('#roomCode').fill('CAP123');await b.locator('#joinRoom').tap();await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('CAP123'));assert.deepEqual(await own(b,guest),raceSave);assert.equal(await b.locator('#ownedQty').textContent(),'1 shares held');await b.locator('#start').tap();
  await b.locator('#leaveRoom').tap();await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('local desk restored'));assert.equal(await b.locator('#cashValue').textContent(),'11,223');assert.equal(await b.locator('#day').textContent(),'4');
  await a.locator('#leaveRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('local desk restored'));assert.equal(await a.locator('#cashValue').textContent(),'12,345');assert.equal(members.size,0);assert.ok(calls.some(c=>c.action==='snapshot')||calls.filter(c=>c.action==='score').length>=3);assert.deepEqual(errors,[]);
  console.log('MARKET_SCORE_RACE_PASS isolated two-account room state, shared canonical score RPC, transport fallback, bounded scores, local saves restored, zero XP writes');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
