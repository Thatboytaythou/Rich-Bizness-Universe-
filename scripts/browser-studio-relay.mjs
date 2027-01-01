import assert from 'node:assert/strict';
export async function testStudioRelay(browser,origin){
 const slug='studio-showdown',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',code='STUD01';
 const contexts=[],members=new Set(),peers=new Map(),calls=[],errors=[],sent=[];let room=null;
 function presence(){const state={};for(const [id,peer] of peers)if(peer.tracked)state[id]={metas:[{...peer.tracked,phx_ref:peer.ref}]};
  state[outsider]={metas:[{ready:true,phx_ref:'outsider'}]};
  for(const peer of peers.values())if(peer.topic)peer.ws.send(JSON.stringify([peer.joinRef,null,peer.topic,'presence_state',state]));
 }
 async function player(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600}));localStorage.setItem('rb-studio-showdown-v1',JSON.stringify({chapter:1,best:999999,fans:9000,xp:100,level:1,maxCombo:75,upgrades:[],legacyMarker:'untouched'}));},{user,token,exp});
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
   const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();
   if(fn==='profiles')return reply({display_name:'Studio Fixture',username:'fixture'});
   if(fn==='rb_game_save_action'){const a=req.postDataJSON();assert.notEqual(a.p_action,'save','relay cannot update practice save');return reply({ok:true,game_slug:slug,exists:false});}
   if(fn==='rb_game_action'||(fn==='game_moves'&&req.method()!=='GET')){errors.push('Relay attempted persistent score/reward');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();assert.equal(a.p_game_slug,slug);assert.equal(req.headers().authorization,'Bearer '+token);calls.push([uid,a.p_action]);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);assert.equal(a.p_payload.room_type,'studio_score_relay');assert.equal(a.p_payload.metadata.contract,'studio-score-relay-v1');room={id:rid,room_code:code,game_key:slug,host_user_id:host,max_players:2,room_type:'studio_score_relay',metadata:{contract:'studio-score-relay-v1'},status:'waiting'};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code===code){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_rooms'){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(u.searchParams.get('id'),'eq.'+rid);return reply(room);}
   if(fn==='game_room_members'){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(u.searchParams.get('room_id'),'eq.'+rid);return reply([...members].map(id=>({user_id:id,role:id===host?'host':'player',status:'active'})));}
   return reply([]);
  });
  await p.clock.install();await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE SYNC READY');
  return p;
 }

 const active=p=>p.locator('#app').getAttribute('data-gameplay-active'),ready=p=>p.locator('#app').getAttribute('data-studio-room-ready'),saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-studio-showdown-v1')));
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),send=(target,payload)=>{const f=peers.get(target);f.ws.send(JSON.stringify([f.joinRef,null,f.topic,'broadcast',{type:'broadcast',event:'score',payload}]));};
 const touch=async(p,sel)=>{const hit=await p.locator(sel).evaluate(b=>{b.scrollIntoView({block:'nearest',behavior:'instant'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return{x,y,ok:!b.disabled&&b.contains(document.elementFromPoint(x,y))}});assert.ok(hit.ok,'physical unobstructed control '+sel);await p.touchscreen.tap(hit.x,hit.y);};
 try{
  const [a,b]=await Promise.all([player(host,390),player(guest,320)]);const beforeA=await saved(a),beforeB=await saved(b);
  await a.locator('#mode').selectOption('online');await touch(a,'#start');assert.notEqual(await active(a),'true');assert.match(await a.locator('#log').textContent(),/AUTHORIZED FRIEND/);
  await touch(a,'#createRoom');await a.waitForFunction(()=>document.querySelector('#roomCode').value==='STUD01');await touch(a,'#start');assert.notEqual(await active(a),'true');assert.notEqual(await ready(a),'true');
  await b.locator('#roomCode').fill(code);await touch(b,'#joinRoom');await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.dataset.studioRoomReady==='true',null,{timeout:15000})));
  await a.locator('#difficulty').selectOption('1');await b.locator('#difficulty').selectOption('1');await Promise.all([a,b].map(async p=>p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+1000))));await touch(a,'#start');await touch(b,'#start');assert.equal(await active(a),'true');assert.equal(await active(b),'true');
  // A real first chart note, rather than an injected score, uses an unobstructed mobile pad.
  for(const ms of [700,700,400]){await Promise.all([a.clock.fastForward(ms),b.clock.fastForward(ms)]);await wait(100);}await touch(b,'[data-lane="0"]');assert.equal(await b.locator('#app').getAttribute('data-studio-hits'),'1');assert.ok(Number(await b.locator('#score').textContent())>0);
  await Promise.all([a.clock.fastForward(700),b.clock.fastForward(700)]);await wait(300);assert.match(await a.locator('#roomState').textContent(),/UNVERIFIED FRIEND SCORE/);assert.ok(sent.some(s=>s.id===guest&&s.score>0),'actual friend score broadcast');
  assert.ok(!(await a.locator('#roomState').textContent()).endsWith(' 0'));
  send(host,{id:outsider,score:7654321});await wait(100);assert.ok(!(await a.locator('#roomState').textContent()).includes('7,654,321'),'outsider packet ignored');
  send(host,{id:guest,score:-17});await wait(100);assert.ok(!(await a.locator('#roomState').textContent()).includes('-17'),'invalid score ignored');
  // Continuous real chart processing eventually loses after missed notes; maintain fresh room checks in short virtual-time increments.
  for(let i=0;i<35&&await active(a)==='true';i++){await Promise.all([a.clock.fastForward(500),b.clock.fastForward(500)]);await wait(150);}
  assert.notEqual(await active(a),'true');assert.match(await a.locator('#title').textContent(),/UNRANKED SET COMPLETE/);assert.match(await a.locator('#result').textContent(),/No rewards/);assert.deepEqual(await saved(a),beforeA);assert.deepEqual(await saved(b),beforeB);
  assert.equal(await ready(a),'true');assert.equal(await ready(b),'true');
  await touch(a,'#start');assert.equal(await active(a),'true');await touch(b,'#leaveRoom');await wait(300);assert.notEqual(await active(a),'true');assert.match(await a.locator('#title').textContent(),/RELAY ENDED/);assert.match(await a.locator('#result').textContent(),/No rewards/);assert.notEqual(await ready(a),'true');await touch(a,'#start');assert.notEqual(await active(a),'true');
  assert.deepEqual(await saved(a),beforeA);assert.deepEqual(await saved(b),beforeB);assert.deepEqual(errors,[]);assert.ok(calls.some(c=>c[0]===host&&c[1]==='create')&&calls.some(c=>c[0]===guest&&c[1]==='join')&&calls.some(c=>c[0]===guest&&c[1]==='leave'));
  console.log('STUDIO_RELAY_BROWSER_PASS: canonical two-seat room, no-room and outsider denied, native timed hit, actual friend score broadcast, invalid packets ignored, no-reward completion, disconnect abort and preserved saves');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
