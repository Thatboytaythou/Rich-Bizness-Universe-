import assert from 'node:assert/strict';
const slug='vault-unlock',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export async function testVaultCoop(browser,origin){
 const contexts=[],rows=[],members=new Set(),errors=[],calls=[];let room,holdUid=null,held=false,releaseWrite,failHostLeave=false;
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));const key='rb-vault-unlock:owner:'+encodeURIComponent(user.id);if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({level:4,best:9000,xp:350,tokens:12,streak:1,inventory:['scanner']}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(!['game_moves','game_room_members','rb_game_room_action','rb_game_action','rb_game_save_action'].includes(fn))return reply([]);
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(fn==='rb_game_action'||fn==='rb_game_save_action'){errors.push('Private practice attempted XP or cloud save');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(a.p_game_slug,slug);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'VAULT1',game_key:slug,host_user_id:host,max_players:2,status:'waiting',game_state:{},metadata:{contract:'vault-eclipse-practice-v1'}};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code==='VAULT1'){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){if(uid===host&&failHostLeave){failHostLeave=false;return reply({message:'Leave unconfirmed'},503);}members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){if(holdUid===uid){holdUid=null;await new Promise(resolve=>{releaseWrite=resolve;held=true});}assert.ok(members.has(uid),'No move may arrive after its sender leaves');const incoming=req.postDataJSON(),row=Array.isArray(incoming)?incoming[0]:incoming;assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647&&row.move_number>0);assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));assert.equal(row.move_data.action,uid===host?'vault-frame':'vault-order');rows.push({...row,created_at:new Date().toISOString()});return reply({},201);}
   if(fn==='game_moves'){let result=rows.filter(r=>r.room_id===rid);const filter=u.searchParams.get('user_id');if(filter){const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r.user_id===v:r.user_id!==v);}result.sort((a,b)=>u.searchParams.get('order')?.startsWith('move_number')?b.move_number-a.move_number:b.created_at.localeCompare(a.created_at));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));}
   return reply([],400);
  });await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }
 try{
  const [a,b]=await Promise.all([connect(host,390),connect(guest,320)]);const tap=(p,s)=>p.locator(s).tap({timeout:8000});assert.equal(await a.locator('#tokens').textContent(),'12');
  await tap(a,'#createRoom');await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('private practice ready'));await b.locator('#roomCode').fill('VAULT1');await tap(b,'#joinRoom');await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('private practice ready'));assert.ok(await b.locator('#start').isDisabled());assert.equal(await a.locator('#tokens').textContent(),'6');assert.equal(await b.locator('#tokens').textContent(),'6');
  await tap(a,'#start');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='true');
  const seq=(await a.locator('#sequence').textContent()).split(' · ').map(Number);assert.deepEqual((await b.locator('#sequence').textContent()).split(' · ').map(Number),seq,'both agents see the same generated puzzle');
  // Guest enters the entire code; host owns state, ring and clock.
  for(let i=0;i<seq.length;i++){await tap(b,'[data-node="'+(seq[i]-1)+'"]');await a.waitForFunction(n=>document.querySelector('#dial')?.textContent===String(n).padStart(2,'0'),i+1);await b.waitForFunction(n=>document.querySelector('#dial')?.textContent===String(n).padStart(2,'0'),i+1);}
  const target=Number((await a.locator('#alignment').textContent()).split(' / ')[1]);for(let i=1;i<target;i++)await tap(a,'#rotateR');await b.waitForFunction(()=>document.querySelector('#alignment')?.textContent.includes('Aligned'));
  await tap(b,'#submit');await a.waitForFunction(()=>document.querySelector('#round')?.textContent==='2/5');await b.waitForFunction(()=>document.querySelector('#round')?.textContent==='2/5');
  await tap(a,'#pause');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='false');const frozen=await a.locator('#time').textContent();await a.waitForTimeout(1200);assert.equal(await a.locator('#time').textContent(),frozen);
  await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');assert.equal(await b.locator('#tokens').textContent(),'12');await b.locator('#roomCode').fill('VAULT1');await tap(b,'#joinRoom');await b.waitForFunction(()=>document.querySelector('#round')?.textContent==='2/5');assert.equal(await b.locator('#time').textContent(),frozen);
  await a.reload({waitUntil:'domcontentloaded'});await a.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');await a.locator('#roomCode').fill('VAULT1');await tap(a,'#joinRoom');await a.waitForFunction(()=>document.querySelector('#round')?.textContent==='2/5');assert.equal(await a.locator('#time').textContent(),frozen);await tap(a,'#pause');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='true');// Force a guest order to remain in flight while Leave is pressed.
  async function leaveWithPending(page,uid,action){
   holdUid=uid;held=false;releaseWrite=undefined;await tap(page,action);
   for(let i=0;i<80&&!held;i++)await page.waitForTimeout(50);
   assert.ok(held,'A room move must be held before Leave');
   const leavesBefore=calls.filter(([who,kind])=>who===uid&&kind==='leave').length;
   try{await tap(page,'#leaveRoom');await page.getByText('Finishing pending room updates…').waitFor();await page.waitForTimeout(1150);
    assert.ok(members.has(uid));assert.equal(calls.filter(([who,kind])=>who===uid&&kind==='leave').length,leavesBefore,'Leave must wait for the pending move');
    assert.ok(await page.locator('#rotateR').isDisabled(),'No new input while leave drains');
   }finally{releaseWrite?.()}
  }
  await leaveWithPending(b,guest,'#rotateR');await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('career unchanged'));assert.equal(await b.locator('#tokens').textContent(),'12');assert.equal(await b.locator('#xp').textContent(),'350');
  // Host frame in flight, then simulated failed leave. No clock/frame updates
  // may race an ambiguous membership removal; retry must restore local career.
  failHostLeave=true;await leaveWithPending(a,host,'#pause');
  await a.getByText('Leave unconfirmed. Retry.').waitFor();
  const writesAfter=rows.filter(r=>r.user_id===host).length;
  await a.waitForTimeout(1400);assert.equal(rows.filter(r=>r.user_id===host).length,writesAfter);assert.ok(await a.locator('#rotateR').isDisabled());
  await tap(a,'#leaveRoom');await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('career unchanged'));assert.equal(await a.locator('#tokens').textContent(),'12');assert.equal(await a.locator('#xp').textContent(),'350');assert.equal(members.size,0);assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.order.type==='submit'));assert.deepEqual(errors,[]);
  console.log('VAULT_COOP_BROWSER_PASS two independent accounts shared puzzle, validated guest actions, real host ring/clock, pause/reconnect, drained guest and host moves, failed leave retry, unchanged career, no ranked XP');
 }finally{releaseWrite?.();await Promise.all(contexts.map(c=>c.close()));}
}
