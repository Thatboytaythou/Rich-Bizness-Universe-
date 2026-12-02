import assert from 'node:assert/strict';

const slug='money-road-runner';
const fixtureOrigin='https://rb-browser-fixture.invalid';

export async function testRunnerRoom(browser,origin){
 const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222';
 const room={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',room_code:'RACE01',game_key:slug,game_state:{scores:{}}};
 const contexts=[],members=new Set(),calls=[],errors=[];
 async function player(id,verifiedId=id){
   const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   contexts.push(ctx);
   const page=await ctx.newPage();
   const observed=new Set();
   page.on('pageerror',error=>errors.push(error.message));
   const user={id,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
   const exp=Math.floor(Date.now()/1000)+3600;
   const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
   const token=[encode({alg:'HS256',typ:'JWT'}),encode({sub:id,role:'authenticated',exp}),Buffer.from('fixture').toString('base64url')].join('.');
   await page.addInitScript(({user,token,exp})=>{
     localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));
   },{user,token,exp});
   await ctx.routeWebSocket('**/*',socket=>socket.close());
   let release,requested;
   const hold=new Promise(resolve=>release=resolve);
   const verifying=new Promise(resolve=>requested=resolve);
   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===origin)return route.continue();
     observed.add(req.method()+' '+url.origin+url.pathname);
     if(url.origin!==fixtureOrigin)return route.abort();
     const reply=(data,status=200)=>route.fulfill({status,json:data,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
     if(req.method()==='OPTIONS')return reply({});
     if(url.pathname==='/auth/v1/user'){
       if(req.headers().authorization!=='Bearer '+token){errors.push('Wrong verification token');return reply({},401);}
       requested();await hold;return reply({...user,id:verifiedId});
     }
     const fn=url.pathname.split('/').pop();
     if(!url.pathname.startsWith('/rest/v1/rpc/')){
       if(fn==='game_rooms')errors.push('Direct room table request');
       return reply([]);
     }
     const args=req.postDataJSON()??{};
     if(fn==='rb_game_save_action')return reply({ok:true,game_slug:slug,exists:false});
     if(fn==='rb_game_action')return reply({ok:true,session_key:'session-'+id});
     if(fn!=='rb_game_room_action')return reply({});
     if(req.headers().authorization!=='Bearer '+token||args.p_game_slug!==slug){errors.push('Room identity mismatch');return reply({},403);}
     const {p_action:action,p_payload:payload}=args;
     calls.push({id,action,payload});
     if(action==='create')members.add(id);
     else if(action==='join'&&payload.room_code===room.room_code)members.add(id);
     else if(action==='score'&&members.has(id)&&payload.room_id===room.id)room.game_state.scores[id]=payload.score;
     else if(action!=='snapshot'){errors.push('Unexpected room action '+action);return reply({},400);}
     return reply({ok:true,room});
   });
   await page.goto(origin+'/'+slug+'.html',{waitUntil:'commit',timeout:15000});
   const timeout=AbortSignal.timeout(10000);
   try{
     await Promise.race([verifying,new Promise((_,reject)=>timeout.addEventListener('abort',()=>reject(Error('Missing auth verification')),{once:true}))]);
     assert.equal(await page.locator('#game').count(),0,'controller evaluated before Rich ID verification');
   }catch(error){
     const stage=await page.locator('#app').getAttribute('data-rb-game-entry');
     const auth=await page.locator('#app').getAttribute('data-rb-game-auth');
     throw Error('Runner Rich ID assertion failed ('+stage+', '+auth+', '+[...observed].join(', ')+'): '+error.message);
   }finally{release();}
   if(verifiedId!==id){
     await page.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='reconnect');
     assert.equal(await page.locator('#game').count(),0);
     return page;
   }
   await page.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted');
   assert.equal(await page.locator('#app').getAttribute('data-rb-game-auth'),'account');
   return page;
 }
 try{
   await player(host,guest);
   assert.deepEqual(calls,[],'mismatched verified owner must never enter a room');
   const [a,b]=await Promise.all([player(host),player(guest)]);
   await a.locator('#createRoom').click();
   await a.waitForFunction(()=>document.querySelector('#roomCode').value==='RACE01');
   await a.locator('#start').click();
   await a.waitForFunction(()=>Number(document.querySelector('#score').textContent.replaceAll(',',''))>0);
   await a.waitForResponse(r=>r.url().endsWith('/rpc/rb_game_room_action')&&r.request().postDataJSON()?.p_payload?.score>0);
   await b.locator('#roomCode').fill('race01');await b.locator('#joinRoom').click();
   await b.waitForFunction(()=>Number(document.querySelector('#rival').textContent.replaceAll(',',''))>0);
   await b.locator('#start').click();
   await b.waitForFunction(()=>Number(document.querySelector('#score').textContent.replaceAll(',',''))>0);
   await Promise.all([a.locator('#end').click(),b.locator('#end').click()]);
   const value=async page=>Number((await page.locator('#score').textContent()).replaceAll(',',''));
   const finalA=await value(a),finalB=await value(b);
   const until=Date.now()+5000;
   while((room.game_state.scores[host]!==finalA||room.game_state.scores[guest]!==finalB)&&Date.now()<until)await new Promise(r=>setTimeout(r,25));
   assert.ok(finalA>0&&finalB>0);
   assert.deepEqual(room.game_state.scores,{[host]:finalA,[guest]:finalB});
   assert.deepEqual(calls.filter(x=>['create','join'].includes(x.action)).map(x=>[x.id,x.action]),[[host,'create'],[guest,'join']]);
   for(const {payload} of calls.filter(x=>x.action==='score'))assert.deepEqual(Object.keys(payload).sort(),['room_id','score']);
   assert.deepEqual(errors,[]);
   console.log('Runner compiled two-account fixture PASS: verified Rich ID before controller import, create, join, rival score and both final score payloads.');
 }finally{await Promise.all(contexts.map(ctx=>ctx.close()));}
}
