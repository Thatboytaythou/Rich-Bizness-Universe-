import assert from 'node:assert/strict';
const slug='boss-walk-battle',db='https://rb-browser-fixture.invalid';
const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export async function testBossWalkInvite(browser,origin){
 const contexts=[],rows=[],members=new Set(),errors=[],calls=[];let room;
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  // Disable websocket deliberately: the actual REST fallback must recover the shared state.
  await ctx.routeWebSocket('**/*',s=>s.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(!['game_moves','game_room_members','rb_game_room_action','rb_game_action'].includes(fn))return reply([]);
   if(req.headers().authorization!=='Bearer '+token)return reply({},403);
   if(fn==='rb_game_action'){errors.push('Invite must not write ranked or XP sessions');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(a.p_game_slug,slug);
    if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'BOSS12',game_key:slug,host_user_id:host,max_players:2,status:'waiting',game_state:a.p_payload.game_state};members.add(uid);return reply({ok:true,room});}
    if(a.p_action==='join'&&room&&a.p_payload.room_code==='BOSS12'){members.add(uid);room.status='active';return reply({ok:true,room});}
    if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);
   }
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){
    assert.ok(members.has(uid),'only room members write');const incoming=req.postDataJSON();const row=Array.isArray(incoming)?incoming[0]:incoming;assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647);assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));
    assert.equal(row.move_data.v,6);if(uid===guest)assert.ok(['hello','forfeit','action','move','heartbeat'].includes(row.move_data.kind));else assert.equal(row.move_data.kind,'state');rows.push({...row,created_at:new Date().toISOString()});return reply({},201);
   }
   if(fn==='game_moves'){let result=rows.filter(r=>r.room_id===rid);for(const key of ['user_id','move_number','created_at']){const filter=u.searchParams.get(key);if(!filter)continue;const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r[key]===v:op==='neq'?r[key]!==v:op==='gt'?r[key]>Number(v):op==='gte'?r[key]>=v:true);}result.sort((a,b)=>(u.searchParams.get('order')?.includes('desc')?-1:1)*(a.move_number-b.move_number));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));}
   return reply([],400);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }
 try{
  const [a,b]=await Promise.all([connect(host,390),connect(guest,1024)]);
  await a.locator('#createRoom').click();await a.waitForFunction(()=>document.querySelector('#roomCode')?.value==='BOSS12');assert.ok(await a.locator('#fight').isHidden(),'host cannot fight a nonexistent rival');
  await b.locator('#roomCode').fill('BOSS12');await b.locator('#joinRoom').click();
  await Promise.all([a.locator('#fight').waitFor({state:'visible'}),b.locator('#fight').waitFor({state:'visible'})]);
  // Two independent real browser clients. No AI before a player sends input.
  const hp=()=>a.locator('#pHp').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
  let before=await hp(); await a.waitForTimeout(450);assert.equal(await hp(),before);
  await b.keyboard.down('ArrowLeft');await a.waitForFunction(()=>Number(document.querySelector('#arena').dataset.enemyX)-Number(document.querySelector('#arena').dataset.playerX)<13);await b.keyboard.up('ArrowLeft');await b.keyboard.press('j');
  await a.waitForFunction(h=>Number(document.querySelector('#pHp').parentElement.getAttribute('aria-valuenow'))<h,before,{timeout:7000});let after=await hp();
  await b.waitForFunction(h=>Number(document.querySelector('#eHp').parentElement.getAttribute('aria-valuenow'))===h,after,{timeout:6000});
  assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.kind==='action'&&r.move_data.action==='jab'));
  assert.ok(rows.some(r=>r.user_id===host&&r.move_data.state?.actors?.[0]?.hp===after));
  await b.locator('#resign').click();await a.locator('#result').waitFor({state:'visible',timeout:6000});assert.match(await a.locator('#resultTitle').textContent(),/VICTORY/);
  assert.ok(rows.some(r=>r.user_id===host&&r.move_data.state?.end));assert.deepEqual(calls.slice(0,2),[[host,'create'],[guest,'join']]);assert.deepEqual(errors,[]);
  console.log('BOSS_WALK_INVITE_FIXTURE_PASS independent phone/PC clients, no phantom AI, guest movement and real host hit, synchronized health and forfeit, REST fallback and no ranked writes');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
