import assert from 'node:assert/strict';
export async function testSmokeBurstLegacyAdmission(browser,origin){
 const db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',code='ABCDEF123456';
 const ctxs=[],calls=[],errors=[];let created=false,joined=false,rev=0,seq=0,position=35,ended=false;
 const actor=(fighter,pos)=>({fighter,pos,hp:100,meter:100,guard:false,dodge:false,air:false,pose:null,busy:false});
 function state(uid){const now=Date.now();return {ok:true,code,seat:uid===host?0:1,seq:uid===host?seq:0,rev:++rev,status:ended?'complete':joined?'duel':'waiting',start:joined?now-1000:null,deadline:joined?now+60000:null,winner:ended?0:null,event:null,now,actors:[actor('cloud-prince',position),joined?actor('mist-reaper',65):null]};}
 async function player(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});ctxs.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();
   if(['game_rooms','game_room_members','game_moves','rb_game_room_action','rb_game_action','rb_game_save_action'].includes(fn)){errors.push('Unexpected legacy room or reward operation: '+fn);return reply({},400);}
   if(fn==='rb_smoke_duel_invite_v1'){const a=req.postDataJSON();assert.equal(req.headers().authorization,'Bearer '+token);calls.push([uid,a.p_op,a.p_code]);if(a.p_op==='create'&&uid===host){created=true;return reply(state(uid));}
     if(a.p_op==='join'&&uid===guest&&created&&a.p_code===code){joined=true;return reply(state(uid));}
     if(a.p_op==='state'&&created&&a.p_code===code&&(uid===host||joined))return reply(state(uid));
     if(a.p_op==='move'&&uid===host&&joined&&a.p_code===code){seq=a.p_seq;position+=4;return reply(state(uid));}
     if(a.p_op==='forfeit'&&joined&&a.p_code===code){ended=true;return reply(state(uid));}
     return reply({ok:false,reason:'unavailable'});}
   if(fn==='game_player_progress')return reply(null);return reply([]);
  });
  await p.goto(origin+'/smoke-burst-arena.html?mode=legacy');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');return p;
 }
 try{
  const [a,b]=await Promise.all([player(host,390),player(guest,320)]);
  await a.locator('#mode').selectOption('online');await a.locator('#start').tap();await a.locator('#smokeInviteTitle').waitFor();assert.equal(calls.length,0,'online start only opens authoritative private lobby');
  assert.notEqual(await a.locator('#app').getAttribute('data-gameplay-active'),'true');await a.locator('[data-duel=close]').tap();
  await a.locator('#createRoom').tap();await a.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent.includes('Waiting for one friend'));assert.equal(await a.locator('#smokeDuelShare').inputValue(),code);assert.equal(calls.filter(x=>x[1]==='create').length,1);
  await b.locator('#roomCode').fill('OLD123');await b.locator('#joinRoom').tap();await b.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent.includes('Older six-character'));assert.equal(calls.filter(x=>x[1]==='join').length,0);await b.locator('[data-duel=close]').tap();
  await b.locator('#roomCode').fill('111111111111');await b.locator('#joinRoom').tap();await b.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent.includes('unavailable'));assert.equal(joined,false);assert.equal(await b.locator('[data-duel=board]').isVisible(),false);await b.locator('[data-duel=close]').tap();
  await b.goto(origin+'/smoke-burst-arena.html?mode=invite&code='+code);await b.locator('#smokeInviteTitle').waitFor();assert.equal(await b.locator('#smokeInviteCode').inputValue(),code);await b.locator('[data-duel=join]').tap();await a.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent==='Fight!');await b.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent==='Fight!');
  assert.equal(joined,true);await a.locator('[data-duel-move=right]').tap();await a.waitForFunction(()=>document.querySelector('[data-duel-actor="0"]')?.style.left==='39%');await b.waitForFunction(()=>document.querySelector('[data-duel-actor="0"]')?.style.left==='39%');
  await b.locator('[data-duel=forfeit]').tap();await b.locator('[data-duel=confirm]').tap();await b.waitForFunction(()=>document.querySelector('#smokeInviteStatus')?.textContent.includes('rival won'));assert.equal(ended,true);
  assert.deepEqual(errors,[]);console.log('SMOKE_BURST_LEGACY_ADMISSION_PASS: explicit authoritative invite, old/wrong code denied, two authenticated peers, server move visible, leave; no direct writes or XP');
 }finally{await Promise.all(ctxs.map(c=>c.close()));}
}
