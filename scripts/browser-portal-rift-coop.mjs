import assert from 'node:assert/strict';
const slug='portal-room-rush',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export async function testPortalRiftCoop(browser,origin){
 const contexts=[],rows=[],members=new Set(),errors=[],calls=[];let room;
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));const key='rb-portal-rift-career:owner:'+encodeURIComponent(user.id);if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({best:9000,clears:4}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(!['game_moves','game_room_members','rb_game_room_action','rb_game_action','rb_game_save_action'].includes(fn))return reply([]);
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(fn==='rb_game_action'||fn==='rb_game_save_action'){errors.push('Private practice attempted XP or cloud save');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(a.p_game_slug,slug);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'RIFT1',game_key:slug,host_user_id:host,max_players:2,status:'waiting',game_state:{},metadata:{contract:'portal-rift-expedition-v1'}};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code==='RIFT1'){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){assert.ok(members.has(uid));const incoming=req.postDataJSON(),row=Array.isArray(incoming)?incoming[0]:incoming;assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647&&row.move_number>0);assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));assert.equal(row.move_data.kind,uid===host?'frame':'order');rows.push({...row,created_at:new Date().toISOString()});return reply({},201);}
   if(fn==='game_moves'){let result=rows.filter(r=>r.room_id===rid);const filter=u.searchParams.get('user_id');if(filter){const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r.user_id===v:r.user_id!==v);}result.sort((a,b)=>u.searchParams.get('order')?.startsWith('move_number')?b.move_number-a.move_number:b.created_at.localeCompare(a.created_at));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));}
   return reply([],400);
  });await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }
 try{
 const [a,b]=await Promise.all([connect(host,390),connect(guest,320)]);const tap=(p,s)=>p.locator(s).tap({timeout:8000});
 for(const p of [a,b])await p.locator('#riftMode').selectOption('coop');
 await tap(a,'#riftCreate');await a.waitForFunction(()=>document.querySelector('#riftNetState')?.textContent.includes('HOST'));
 await b.locator('#riftRoomCode').fill('RIFT1');await tap(b,'#riftJoin');await b.waitForFunction(()=>document.querySelector('#riftNetState')?.textContent.includes('PARTNER'));
 assert.ok(await b.locator('#riftStart').isDisabled());await tap(a,'#riftStart');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='true');
 const f=rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').at(-1).move_data.state;
 assert.equal(await a.locator('#riftExpedition').getAttribute('data-seed'),await b.locator('#riftExpedition').getAttribute('data-seed'));
 const {routeRift}=await import('./browser-portal-rift.mjs');let current=f.players.guest;
 const path=routeRift(f,current,f.shards[0]);
 for(const dir of path){await tap(b,'[data-rift-dir="'+dir+'"]');current+=({up:-11,down:11,left:-1,right:1})[dir];await b.waitForFunction(v=>document.querySelector('#riftExpedition')?.dataset.position===String(v),current);}
 await a.waitForFunction(()=>document.querySelector('#riftShards')?.textContent==='1/3');
 assert.equal(await a.locator('#riftExpedition').getAttribute('data-position'),String(f.players.host),'guest does not move host');
 await tap(a,'#riftPause');await b.waitForFunction(()=>document.querySelector('#riftExpedition')?.dataset.status==='paused');let time=await b.locator('#riftTime').textContent();
 await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');await b.locator('#riftMode').selectOption('coop');await b.locator('#riftRoomCode').fill('RIFT1');await tap(b,'#riftJoin');await b.waitForFunction(()=>document.querySelector('#riftExpedition')?.dataset.status==='paused');assert.equal(await b.locator('#riftExpedition').getAttribute('data-position'),String(current));assert.equal(await b.locator('#riftTime').textContent(),time);
 await a.reload({waitUntil:'domcontentloaded'});await a.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');await a.locator('#riftMode').selectOption('coop');await a.locator('#riftRoomCode').fill('RIFT1');await tap(a,'#riftJoin');await a.waitForFunction(()=>document.querySelector('#riftExpedition')?.dataset.status==='paused');assert.equal(await a.locator('#riftShards').textContent(),'1/3');
 await tap(a,'#riftPause');await b.waitForFunction(()=>document.querySelector('#riftExpedition')?.dataset.status==='running');await tap(b,'#riftLeave');await b.waitForFunction(()=>document.querySelector('#riftNetState')?.textContent==='Room left.');assert.equal(await b.locator('#riftBest').textContent(),'9,000');await tap(a,'#riftLeave');await a.waitForFunction(()=>document.querySelector('#riftNetState')?.textContent==='Room left.');assert.equal(await a.locator('#riftBest').textContent(),'9,000');assert.equal(members.size,0);assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.action.type==='move'));assert.deepEqual(errors,[]);
 console.log('PORTAL_RIFT_COOP_BROWSER_PASS two accounts, natural guest traversal, shared shard, separate avatars, host clock and reconnect, career preserved, no XP writes');
 }finally{await Promise.all(contexts.map(c=>c.close()))}
}
