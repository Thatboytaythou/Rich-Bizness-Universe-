import assert from 'node:assert/strict';
export async function testPortalDashRelay(browser,origin){
 const slug='portal-dash',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',code='FLIGHT';
 const contexts=[],members=new Set(),peers=new Map(),calls=[],errors=[],sent=[];let room=null;
 function presence(){const state={};for(const [id,peer] of peers)if(peer.tracked)state[id]={metas:[{...peer.tracked,phx_ref:peer.ref}]};
  state[outsider]={metas:[{ready:true,phx_ref:'outsider'}]};
  for(const peer of peers.values())if(peer.topic)peer.ws.send(JSON.stringify([peer.joinRef,null,peer.topic,'presence_state',state]));
 }
 async function player(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600}));localStorage.setItem('rb-portal-dash-v1',JSON.stringify({best:987,wins:7,xp:500,cash:5,legacyMarker:'keep'}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>{
   const peer={ws,topic:'',joinRef:null,tracked:null,ref:''};peers.set(uid,peer);
   ws.onMessage(raw=>{
    let joinRef,ref,topic,event,payload;
    if(typeof raw==='string'){[joinRef,ref,topic,event,payload]=JSON.parse(raw);}
    else{
     const b=Buffer.from(raw);if(b[0]!==3||b[6]!==1){errors.push('Unknown broadcast frame');return;}
     let offset=7;const str=n=>{const v=b.subarray(offset,offset+n).toString();offset+=n;return v;};
     joinRef=str(b[1]);ref=str(b[2]);topic=str(b[3]);const userEvent=str(b[4]);str(b[5]);event='broadcast';payload={event:userEvent,payload:JSON.parse(b.subarray(offset).toString())};
    }
    const reply=()=>ws.send(JSON.stringify([joinRef,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[]}}]));
    if(event==='phx_join'){peer.topic=topic;peer.joinRef=joinRef;reply();presence();}
    else if(event==='presence'&&payload.event==='track'){assert.ok(members.has(uid));peer.tracked=payload.payload;peer.ref=String(ref);reply();presence();}
    else if(event==='phx_leave'){peer.tracked=null;reply();presence();}
    else if(event==='heartbeat'||event==='access_token')reply();
    else if(event==='broadcast'&&payload.event==='score'){assert.equal(payload.payload.id,uid);sent.push(payload.payload);for(const [id,f] of peers)if(id!==uid&&f.tracked)f.ws.send(JSON.stringify([f.joinRef,null,f.topic,'broadcast',{type:'broadcast',event:'score',payload:payload.payload}]));if(ref)reply();}
   });ws.onClose(()=>{if(peers.get(uid)===peer)peers.delete(uid);presence();});
  });
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===origin&&u.pathname==='/api/games/portal-starfall-ranked'){const body=req.postDataJSON();if(body.action!=='career')errors.push('Unranked relay attempted a ranked ticket or submit');return route.fulfill({json:{ok:true,career:{best:0,flights:0,wins:0,kills:0},board:[]}});}if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();
   if(fn==='profiles')return reply({display_name:'Flight Fixture',username:'fixture'});
   if(fn==='rb_game_save_action'){const a=req.postDataJSON();assert.notEqual(a.p_action,'save','relay cannot update practice save');return reply({ok:true,game_slug:slug,exists:false});}
   if(fn==='rb_game_action'||(fn==='game_moves'&&req.method()!=='GET')){errors.push('Relay attempted persistent score/reward');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();assert.equal(a.p_game_slug,slug);assert.equal(req.headers().authorization,'Bearer '+token);calls.push([uid,a.p_action]);if(a.p_action==='create'&&uid===host){room={id:rid,room_code:code,game_key:slug,host_user_id:host,max_players:2,room_type:'portal_dash_score_relay',metadata:{contract:'portal-dash-score-relay-v1',flight:a.p_payload.metadata.flight},status:'waiting'};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code===code){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_rooms')return reply(room);
   if(fn==='game_room_members'){assert.equal(u.searchParams.get('room_id'),'eq.'+rid);return reply([...members].map(id=>({user_id:id,role:id===host?'host':'player',status:'active'})));}
   return reply([]);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE');
  return p;
 }
 const active=p=>p.locator('#app').getAttribute('data-gameplay-active'),ready=p=>p.locator('#app').getAttribute('data-portal-dash-relay-ready'),saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-portal-dash-v1')));
 try{
  const [a,b]=await Promise.all([player(host,390),player(guest,320)]);const beforeA=await saved(a),beforeB=await saved(b);
  for(const mode of ['online','combat-online']){
   await a.locator('#mode').selectOption(mode);await a.locator('#start').tap();assert.notEqual(await active(a),'true');
   await a.locator('#createRoom').tap();await a.waitForFunction(()=>document.querySelector('#roomCode').value==='FLIGHT');await a.locator('#start').tap();assert.notEqual(await active(a),'true');assert.notEqual(await ready(a),'true');
   await b.locator('#roomCode').fill(code);await b.locator('#joinRoom').tap();
   await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.dataset.portalDashRelayReady==='true',null,{timeout:15000})));
   assert.equal(await b.locator('#mode').inputValue(),mode,'Joining must select the same flight mode');
   await a.locator('#start').tap();await b.locator('#start').tap();assert.equal(await active(a),'true');assert.equal(await active(b),'true');
   await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('UNVERIFIED FRIEND SCORE')||document.querySelector('#roomState')?.textContent.includes('FRIEND SCORE'));assert.ok(sent.length,'Actual friend score broadcasts happened');
   await b.locator('#exit').tap();await b.locator('#leaveRoom').tap();await a.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='false');assert.match(await a.locator('#log').textContent(),/NO REWARDS/);assert.notEqual(await ready(a),'true');assert.deepEqual(await saved(a),beforeA);assert.deepEqual(await saved(b),beforeB);
   await a.locator('#leaveRoom').tap();await a.waitForFunction(()=>document.querySelector('#leaveRoom').disabled);assert.deepEqual(errors,[]);
  }
  assert.ok(calls.filter(c=>c[0]===guest&&c[1]==='leave').length===2);
  console.log('PORTAL_DASH_RELAY_BROWSER_PASS both Rift and Starfall unranked modes, no-room/outsider denied, canonical peer, leave abort, no ranked ticket or reward');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
