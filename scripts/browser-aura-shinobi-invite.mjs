import assert from 'node:assert/strict';
const slug='aura-shinobi-clash',db='https://rb-browser-fixture.invalid';
const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export async function testAuraShinobiInvite(browser,origin){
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
    if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'AURA12',game_key:slug,host_user_id:host,max_players:2,status:'waiting'};members.add(uid);return reply({ok:true,room});}
    if(a.p_action==='join'&&room&&a.p_payload.room_code==='AURA12'){members.add(uid);room.status='active';return reply({ok:true,room});}
    if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);
   }
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){
    assert.ok(members.has(uid),'only room members write');const incoming=req.postDataJSON();const row=Array.isArray(incoming)?incoming[0]:incoming;assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647);assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));
    assert.equal(row.move_data.v,3);if(uid===guest)assert.ok(['hello','axis','command','forfeit','clash-taps'].includes(row.move_data.kind));else assert.equal(row.move_data.kind,'state');rows.push({...row,created_at:new Date().toISOString()});return reply({},201);
   }
   if(fn==='game_moves'){let result=rows.filter(r=>r.room_id===rid);for(const key of ['user_id','move_number','created_at']){const filter=u.searchParams.get(key);if(!filter)continue;const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r[key]===v:op==='neq'?r[key]!==v:op==='gt'?r[key]>Number(v):op==='gte'?r[key]>=v:true);}result.sort((a,b)=>(u.searchParams.get('order')?.includes('desc')?-1:1)*(a.move_number-b.move_number));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));}
   return reply([],400);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }
 try{
  const [a,b]=await Promise.all([connect(host,390),connect(guest,1024)]);
  await a.locator('#createRoom').click();await a.waitForFunction(()=>document.querySelector('#roomCode')?.value==='AURA12');assert.ok(await a.locator('#fight').isHidden(),'host cannot fight a nonexistent rival');
  await b.locator('#roomCode').fill('AURA12');await b.locator('#joinRoom').click();
  await Promise.all([a.locator('#fight').waitFor({state:'visible'}),b.locator('#fight').waitFor({state:'visible'})]);
  // Record actual rendered guard transitions before sending the input. A
  // polling response may contain both the guard and expiry frames in one batch.
  await Promise.all([[a,'data-enemy-pose'],[b,'data-player-pose']].map(([page,attribute])=>page.evaluate(attribute=>{const node=document.querySelector('#arena');window.auraGuardSeen=false;new MutationObserver(records=>{if(node.getAttribute(attribute)==='guard'||records.some(r=>r.oldValue==='guard'))window.auraGuardSeen=true;}).observe(node,{attributes:true,attributeFilter:[attribute],attributeOldValue:true});},attribute)));
  await b.locator('[data-action=guard]').tap();await Promise.all([a,b].map(p=>p.waitForFunction(()=>window.auraGuardSeen,undefined,{timeout:5000})));
  const before=await b.locator('#arena').getAttribute('data-enemy-hp').then(Number);await b.locator('[data-action=technique]').tap();
  await b.waitForFunction(h=>Number(document.querySelector('#arena')?.dataset.enemyHp)<h,before,{timeout:6000});
  const after=await b.locator('#arena').getAttribute('data-enemy-hp');await a.waitForFunction(h=>document.querySelector('#arena')?.dataset.playerHp===h,after,{timeout:6000});
  // Two actual independent players approach, collide, and compete on their own screens.
  await Promise.all([a,b].map(p=>p.evaluate(()=>document.activeElement?.blur())));
  await Promise.all([a.keyboard.down('ArrowRight'),b.keyboard.down('ArrowLeft')]);
  await Promise.all([a,b].map(p=>p.locator('#clashPanel').waitFor({state:'visible',timeout:8000})));
  await Promise.all([a.keyboard.up('ArrowRight'),b.keyboard.up('ArrowLeft')]);
  await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#clashPanel')?.dataset.phase==='tapping',undefined,{timeout:5000})));
  const preClash=await a.locator('#arena').getAttribute('data-player-hp').then(Number);
  // Use real touchscreen events at the already-visible pad, without a fresh
  // locator actionability wait on every rapid tap. This models an actual tapping duel.
  const [aPad,bPad]=await Promise.all([a.locator('#clashTap').boundingBox(),b.locator('#clashTap').boundingBox()]);assert.ok(aPad&&bPad);
  const taps=async(page,box,count)=>{for(let i=0;i<count;i++){await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);await page.waitForTimeout(95);}};
  await Promise.all([taps(a,aPad,2),taps(b,bPad,10)]);
  assert.ok(Number(await b.locator('#clashPanel').getAttribute('data-own'))>=6,'guest must get immediate tap feedback: '+await b.locator('#clashPanel').getAttribute('data-own'));
  await Promise.all([a,b].map(p=>p.locator('#clashPanel').waitFor({state:'hidden',timeout:8000})));
  const final=await a.locator('#arena').getAttribute('data-player-hp');assert.ok(Number(final)<preClash,'guest tapping win applies host-authoritative damage');
  await b.waitForFunction(h=>document.querySelector('#arena')?.dataset.enemyHp===h,final,{timeout:5000});
  assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.kind==='clash-taps'&&r.move_data.total>=6));assert.ok(rows.some(r=>r.user_id===host&&r.move_data.state?.clash?.taps[1]>r.move_data.state?.clash?.taps[0]));
  console.log('AURA_SHINOBI_ONLINE_CLASH_FIXTURE_PASS: both screens collide, rapid guest taps batch, one authoritative winner and damage, no ranked writes');
  await b.locator('#resign').click();await a.locator('#roundScreen').waitFor({state:'visible',timeout:5000});assert.match(await a.locator('#roundTitle').textContent(),/VICTORY/);
  assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.command==='guard'));assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.command==='technique'));assert.ok(rows.some(r=>r.user_id===host&&r.move_data.state?.end));
  assert.deepEqual(calls.slice(0,2),[[host,'create'],[guest,'join']]);assert.deepEqual(errors,[]);
  console.log('AURA_SHINOBI_INVITE_FIXTURE_PASS: independent verified identities, no bot, invite join, synchronized guard, technique impact, forfeit; REST recovery with websocket disconnected; no ranked/XP writes');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
