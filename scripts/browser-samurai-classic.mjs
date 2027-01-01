import assert from 'node:assert/strict';
export async function testSamuraiClassic(browser,origin){
 const slug='rich-samurais-son-ninja',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',outsider='33333333-3333-4333-8333-333333333333',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',code='DOJO01',contract='samurai-classic-unranked-v1';
 const contexts=[],members=new Set(),peers=new Map(),calls=[],errors=[],sent=[];let room=null;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 function presence(){const state={};for(const [id,peer] of peers)if(peer.tracked)state[id]={metas:[{...peer.tracked,phx_ref:peer.ref}]};state[outsider]={metas:[{ready:true,contract,phx_ref:'outsider'}]};for(const peer of peers.values())if(peer.topic)peer.ws.send(JSON.stringify([peer.joinRef,null,peer.topic,'presence_state',state]));}
 const send=(target,payload)=>{const p=peers.get(target);p.ws.send(JSON.stringify([p.joinRef,null,p.topic,'broadcast',{type:'broadcast',event:'classic-action',payload}]));};
 async function player(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600}));localStorage.setItem('rb-rich-samurai-best','987654');},{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>{const peer={ws,topic:'',joinRef:null,tracked:null,ref:''};peers.set(uid,peer);ws.onMessage(raw=>{
   let joinRef,ref,topic,event,payload;if(typeof raw==='string'){[joinRef,ref,topic,event,payload]=JSON.parse(raw);}else{const b=Buffer.from(raw);if(b[0]!==3||b[6]!==1){errors.push('Unknown broadcast frame');return;}let off=7;const str=n=>{const v=b.subarray(off,off+n).toString();off+=n;return v;};joinRef=str(b[1]);ref=str(b[2]);topic=str(b[3]);const userEvent=str(b[4]);str(b[5]);event='broadcast';payload={event:userEvent,payload:JSON.parse(b.subarray(off).toString())};}
   const reply=()=>ws.send(JSON.stringify([joinRef,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[]}}]));
   if(event==='phx_join'){peer.topic=topic;peer.joinRef=joinRef;reply();presence();}
   else if(event==='presence'&&payload.event==='track'){assert.ok(members.has(uid));peer.tracked=payload.payload;peer.ref=String(ref);reply();presence();}
   else if(event==='phx_leave'){peer.tracked=null;reply();presence();}
   else if(event==='heartbeat'||event==='access_token')reply();
   else if(event==='broadcast'&&payload.event==='classic-action'){assert.equal(payload.payload.id,uid);sent.push(payload.payload);for(const [id,f] of peers)if(id!==uid&&f.tracked)send(id,payload.payload);if(ref)reply();}
  });ws.onClose(()=>{if(peers.get(uid)===peer)peers.delete(uid);presence();});});
  await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);const fn=u.pathname.split('/').pop();
   if(fn==='profiles')return reply({display_name:'Dojo Fixture',username:'fixture'});
   if(fn==='rb_game_save_action'){const a=req.postDataJSON();assert.notEqual(a.p_action,'save','classic may not update save');return reply({ok:true,game_slug:slug,exists:false});}
   if(fn==='rb_game_action'||(['game_rooms','game_room_members','game_moves'].includes(fn)&&req.method()!=='GET')){errors.push('Classic attempted reward/direct room or move write');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();assert.equal(a.p_game_slug,slug);assert.equal(req.headers().authorization,'Bearer '+token);calls.push([uid,a.p_action]);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);assert.equal(a.p_payload.room_type,'private');assert.equal(a.p_payload.metadata.contract,contract);room={id:rid,room_code:code,game_key:slug,host_user_id:host,max_players:2,room_type:'private',metadata:{contract},status:'waiting'};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code===code){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_rooms'){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(u.searchParams.get('id'),'eq.'+rid);return reply(room);}
   if(fn==='game_room_members'){assert.equal(req.headers().authorization,'Bearer '+token);assert.equal(u.searchParams.get('room_id'),'eq.'+rid);return reply([...members].map(id=>({user_id:id,role:id===host?'host':'player',status:'active'})));}return reply([]);
  });
  await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='GAMING SYNCED',null,{timeout:15000});return p;
 }
 const active=p=>p.locator('#app').getAttribute('data-gameplay-active'),ready=p=>p.locator('#app').getAttribute('data-classic-room-ready'),saved=p=>p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best'));
 const life=async(p,n)=>Number(await p.locator('#p'+n+'Life').evaluate(e=>parseFloat(e.style.width)));
 const click=async(p,sel)=>{const b=p.locator(sel);await b.scrollIntoViewIfNeeded();await b.tap();};
 try{
  const [a,b]=await Promise.all([player(host,390),player(guest,320)]);const beforeA=await saved(a),beforeB=await saved(b);
  await a.locator('#mode').selectOption('online');assert.ok(await a.locator('#start').isDisabled());assert.notEqual(await active(a),'true');
  await click(a,'#create');await a.waitForFunction(()=>document.querySelector('#roomCode').value==='DOJO01');assert.ok(await a.locator('#start').isDisabled());assert.notEqual(await ready(a),'true');
  await b.locator('#mode').selectOption('online');await b.locator('#roomCode').fill(code);await click(b,'#join');await Promise.all([a,b].map(p=>p.waitForFunction(()=>document.querySelector('#app')?.dataset.classicRoomReady==='true',null,{timeout:15000})));
  assert.ok(await a.locator('#start').isEnabled());assert.ok(await b.locator('#start').isDisabled(),'only host starts');await click(a,'#start');await b.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');assert.equal(await active(a),'true');assert.equal(await life(a,1),100);assert.equal(await life(b,1),100);
  await click(a,'[data-action=quick]');await b.waitForFunction(()=>parseFloat(document.querySelector('#p1Life').style.width)===93);assert.equal(await life(a,2),93);assert.equal(await life(b,2),100);
  await click(b,'[data-action=guard]');await a.waitForFunction(()=>document.querySelector('#log').textContent.includes('guard stance'));await click(a,'[data-action=heavy]');await b.waitForFunction(()=>parseFloat(document.querySelector('#p1Life').style.width)===88);assert.equal(await life(a,2),88);
  await click(b,'[data-action=heavy]');await a.waitForFunction(()=>parseFloat(document.querySelector('#p1Life').style.width)===87);assert.equal(await life(b,2),87);
  const current=sent.find(s=>s.action==='start');assert.ok(current);send(host,{...current,id:outsider,sequence:99,action:'heavy'});send(host,{...current,id:guest,round:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sequence:99,action:'heavy'});await wait(180);assert.equal(await life(a,1),87);
  for(let i=0;i<7;i++){await click(a,'[data-action=heavy]');await wait(120);}
  await b.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='false');assert.equal(await active(a),'false');assert.match(await a.locator('#log').textContent(),/no score, career or XP rewards/);assert.match(await b.locator('#log').textContent(),/no score, career or XP rewards/);assert.equal(await saved(a),beforeA);assert.equal(await saved(b),beforeB);
  await click(a,'#start');await b.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='true');await click(b,'#classicLeave');await a.waitForFunction(()=>document.querySelector('#app').dataset.gameplayActive==='false');assert.match(await a.locator('#log').textContent(),/abandoned without rewards/);assert.ok(await a.locator('#start').isDisabled());assert.equal(await saved(a),beforeA);assert.equal(await saved(b),beforeB);assert.deepEqual(errors,[]);
  assert.ok(calls.some(c=>c[0]===host&&c[1]==='create')&&calls.some(c=>c[0]===guest&&c[1]==='join')&&calls.some(c=>c[0]===guest&&c[1]==='leave'));
  console.log('SAMURAI_CLASSIC_BROWSER_PASS: private admission, authorized peer, mirrored hit and guard, outsider and wrong round rejected, real completion and disconnect without rewards');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
