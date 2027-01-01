import assert from 'node:assert/strict';
export async function testSmokeCityCrew(browser,origin){
 const slug='smoke-city-hustle',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',code='SMK123';
 const contexts=[],members=new Set(),peers=new Map(),calls=[],errors=[],sent=[];let room=null;const gameCalls=[],saveCalls=[];
 function presence(){const state={};for(const [id,peer] of peers)if(peer.tracked)state[id]={metas:[{...peer.tracked,phx_ref:peer.ref}]};
  state[outsider]={metas:[{ready:true,phx_ref:'outsider'}]};
  for(const peer of peers.values())if(peer.topic)peer.ws.send(JSON.stringify([peer.joinRef,null,peer.topic,'presence_state',state]));
 }
 async function player(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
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
    else if(event==='broadcast'&&payload.event==='position'){assert.equal(payload.payload.id,uid);sent.push(payload.payload);for(const [id,f] of peers)if(id!==uid&&f.tracked)f.ws.send(JSON.stringify([f.joinRef,null,f.topic,'broadcast',{type:'broadcast',event:'position',payload:payload.payload}]));if(ref)reply();}
   });ws.onClose(()=>{if(peers.get(uid)===peer)peers.delete(uid);presence();});
  });
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();
   if(fn==='profiles')return reply({display_name:'Smoke Fixture',username:'fixture'});
   if(fn==='rb_game_save_action'){const a=req.postDataJSON();saveCalls.push([uid,a]);assert.equal(a.p_game_slug,slug);return reply({ok:true,game_slug:slug,exists:false});}
   if(fn==='rb_game_action'){const a=req.postDataJSON();gameCalls.push([uid,a]);assert.equal(a.p_game_slug,slug);if(a.p_action==='finish_session')assert.equal(a.p_payload.mode,'campaign','crew job must remain solo');return reply({ok:true,session_id:uid,session:{id:uid},xp_awarded:0});}if(fn==='game_moves'&&req.method()!=='GET'){errors.push('Crew attempted persistent shared moves');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();assert.equal(a.p_game_slug,slug);assert.equal(req.headers().authorization,'Bearer '+token);calls.push([uid,a.p_action]);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,8);assert.equal(a.p_payload.room_type,'smoke_city_crew_presence');assert.equal(a.p_payload.metadata.contract,'smoke-city-crew-presence-v1');room={id:rid,room_code:code,game_key:slug,host_user_id:host,max_players:8,status:'waiting',room_type:'smoke_city_crew_presence',metadata:{contract:'smoke-city-crew-presence-v1'},game_state:{}};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code===code){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){assert.equal(a.p_payload.room_id,rid);members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_rooms'){assert.equal(u.searchParams.get('id'),'eq.'+rid);return reply(room);}if(fn==='game_room_members'){assert.equal(u.searchParams.get('room_id'),'eq.'+rid);return reply([...members].map(id=>({user_id:id,role:id===host?'host':'player',status:'active'})));}
   return reply([]);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='SYNC READY');
  return p;
 }
 try{
  const [a,b]=await Promise.all([player(host,390),player(guest,320)]);
  const ready=(p,value)=>p.waitForFunction(v=>document.querySelector('#app')?.dataset.schCrewReady===v,value,{timeout:15000});
  const count=(p,value)=>p.waitForFunction(v=>document.querySelector('#app')?.dataset.schCrewPeers===v,String(value),{timeout:15000});
  const inject=(uid,payload)=>{const f=peers.get(uid);f.ws.send(JSON.stringify([f.joinRef,null,f.topic,'broadcast',{type:'broadcast',event:'position',payload}]));};
  const position=id=>({id,x:500,y:300,dir:0,ride:true});
  const snap=p=>p.locator('#app').evaluate(e=>({...e.dataset}));
  await a.locator('#mode').selectOption('online');await a.locator('#start').tap();assert.equal((await snap(a)).schPhase,'idle');assert.match(await a.locator('#log').textContent(),/verified crew/);
  await a.locator('#createRoom').tap();await ready(a,'true');assert.match(await a.locator('#roomState').textContent(),/WAITING FOR CREW/);
  inject(host,position(outsider));await a.waitForTimeout(250);assert.equal((await snap(a)).schCrewPeers,'0','outsider present but not a room member');
  await b.locator('#mode').selectOption('online');await b.locator('#roomCode').fill(code);await b.locator('#joinRoom').tap();await ready(b,'true');
  await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('1 CREW PEER'),null,{timeout:15000});
  inject(host,{...position(guest),x:1201});inject(host,{...position(guest),dir:7});inject(host,{...position(guest),ride:'true'});await a.waitForTimeout(250);assert.equal((await snap(a)).schCrewPeers,'0','malformed member position ignored');
  await a.locator('#start').tap();await b.locator('#start').tap();await count(a,1);await count(b,1);assert.ok(sent.some(x=>x.id===host)&&sent.some(x=>x.id===guest));
  await a.bringToFront();await a.keyboard.down('ArrowRight');await a.waitForTimeout(500);await a.keyboard.up('ArrowRight');assert.ok(sent.some(x=>x.id===host&&x.x>210),'real movement broadcasts');
  // Disable and disconnect guest while host job continues; no team completion is emitted.
  await b.locator('#pause').tap();await b.locator('#abort').tap();await b.locator('#leaveRoom').tap();await ready(b,'false');await count(a,0);assert.equal((await snap(a)).schPhase,'route');assert.ok(calls.some(c=>c[0]===guest&&c[1]==='leave'));assert.equal(members.has(guest),false);
  peers.get(host).ws.close();await ready(a,'false');assert.equal((await snap(a)).schPhase,'route');assert.match(await a.locator('#log').textContent(),/solo job continues/);
  await a.locator('#pause').tap();await a.locator('#abort').tap();assert.equal((await snap(a)).schPhase,'idle');await a.locator('#leaveRoom').tap();await ready(a,'false');assert.equal(members.size,0);
  await a.locator('#mode').selectOption('campaign');await a.locator('#start').tap();assert.equal((await snap(a)).schPhase,'route','solo remains playable');
  assert.equal(gameCalls.filter(([,a])=>a.p_action==='finish_session').length,0,'no crew finish or reward on leave');assert.deepEqual(saveCalls,[]);assert.deepEqual(errors,[]);
  console.log('SMOKE_CITY_CREW_BROWSER_PASS authenticated two accounts, 8-seat canonical contract, active presence, outsider/malformed input denied, real positions, leave cleanup, solo continuity and no team reward on leave');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
