import assert from 'node:assert/strict';
const slug='empire-builder',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export async function testEmpirePractice(browser,origin){
 const contexts=[],rows=[],members=new Set(),errors=[],calls=[];let room;
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();
   if(!['game_moves','game_room_members','rb_game_room_action','rb_game_action','rb_game_save_action'].includes(fn))return reply([]);
   if(req.headers().authorization!=='Bearer '+token)return reply({},403);
   if(fn==='rb_game_action'||fn==='rb_game_save_action'){errors.push('Practice must not write XP or cloud saves');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(a.p_game_slug,slug);
    if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'EMP123',game_key:slug,host_user_id:host,max_players:2,status:'waiting',game_state:{}};members.add(uid);return reply({ok:true,room});}
    if(a.p_action==='join'&&room&&a.p_payload.room_code==='EMP123'){members.add(uid);room.status='active';return reply({ok:true,room});}
    if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);
   }
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){
    assert.ok(members.has(uid),'only room members write');const incoming=req.postDataJSON();const row=Array.isArray(incoming)?incoming[0]:incoming;
    assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647&&row.move_number>0);
    assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));assert.equal(row.move_data.action,uid===host?'empire-frame':'empire-order');
    rows.push({...row,created_at:new Date().toISOString()});return reply({},201);
   }
   if(fn==='game_moves'){
    let result=rows.filter(r=>r.room_id===rid);const filter=u.searchParams.get('user_id');if(filter){const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r.user_id===v:r.user_id!==v);}
    result.sort((a,b)=>u.searchParams.get('order')?.startsWith('move_number')?b.move_number-a.move_number:b.created_at.localeCompare(a.created_at));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));
   }
   return reply([],400);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='RICH ID');await p.locator('#roomPanel summary').tap();return p;
 }
 try{
  const [a,b]=await Promise.all([connect(host,390),connect(guest,320)]);
  await a.locator('#createRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('private practice ready'));
  await b.locator('#roomCode').fill('EMP123');await b.locator('#joinRoom').tap();await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('private practice ready'));
  assert.ok(await b.locator('#start').isDisabled(),'guest cannot reset host session');await a.locator('#start').tap();
  await b.locator('#app[data-gameplay-active=true]').waitFor();await a.locator('[data-tile="21"]').tap();await a.locator('[data-build=farm]').tap();
  await b.locator('[data-tile="21"][data-building=farm]').waitFor();await b.locator('[data-tile="28"]').tap();await b.locator('[data-build=bank]').tap();await a.locator('[data-tile="28"][data-building=bank]').waitFor();await b.locator('[data-tile="28"][data-building=bank]').waitFor();
  const lastFrame=rows.filter(r=>r.user_id===host).at(-1);assert.equal(lastFrame.move_data.state.actions,1);assert.equal(lastFrame.move_data.state.board[21].type,'farm');assert.equal(lastFrame.move_data.state.board[28].type,'bank');
  await b.locator('#roomPanel summary').tap(); // close/open below as needed
  if(!await b.locator('#leaveRoom').isVisible())await b.locator('#roomPanel summary').tap();
  await b.locator('#leaveRoom').tap();await b.locator('#start').waitFor({state:'visible'});
  assert.equal(await b.locator('[data-tile="28"]').getAttribute('data-building'),'empty','shared room must not overwrite local city');
  assert.deepEqual(calls.slice(0,2),[[host,'create'],[guest,'join']]);assert.deepEqual(errors,[]);
  console.log('EMPIRE_PRACTICE_BROWSER_PASS real host and guest orders, host validation, bounded move numbers, REST fallback, leave restores local city, zero ranking or XP writes');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
