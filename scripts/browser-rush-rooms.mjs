import assert from 'node:assert/strict';

const slug='portal-room-rush';
const fixtureOrigin='https://rb-browser-fixture.invalid';

export async function testRushRooms(browser,origin){
 const host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222';
 const room={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',room_code:'RUSH12',game_key:slug,max_players:2};
 const contexts=[],members=new Set(),moves=[],calls=[],errors=[];
 async function player(id){
   const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   contexts.push(ctx);
   const page=await ctx.newPage();

   page.on('pageerror',error=>errors.push(error.message));
   const user={id,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
   const exp=Math.floor(Date.now()/1000)+3600;
   const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
   const token=[encode({alg:'HS256',typ:'JWT'}),encode({sub:id,role:'authenticated',exp}),Buffer.from('fixture').toString('base64url')].join('.');
   await page.addInitScript(({user,token,exp})=>{
     localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));
   },{user,token,exp});
   await ctx.routeWebSocket('**/*',socket=>socket.close());

   await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===origin)return route.continue();
     if(url.origin!==fixtureOrigin)return route.abort();
     const reply=(data,status=200)=>route.fulfill({status,json:data,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
     if(req.method()==='OPTIONS')return reply({});
     if(url.pathname==='/auth/v1/user')return reply(user);
     const fn=url.pathname.split('/').pop();
     if(fn==='game_rooms'||fn==='game_room_members')errors.push('Unexpected direct room access');
     if(fn==='rb_game_action')return reply({ok:true,session_key:'session-'+id});
     if(fn!=='rb_game_room_action'&&fn!=='game_moves')return reply([]);
     if(req.headers().authorization!=='Bearer '+token)return reply({},403);
     const args=req.postDataJSON();
     if(fn==='game_moves'){
       if(!members.has(id)||args.user_id!==id||args.room_id!==room.id)return reply({},403);
       moves.push(args);
       return reply([],201);
     }
     const {p_action:action,p_payload:payload}=args;
     calls.push({id,action,payload});
     if(args.p_game_slug!==slug)return reply({},400);
     if(action==='create'&&id===host&&payload.max_players===2)members.add(id);
     else if(action==='join'&&members.has(host)&&payload.room_code===room.room_code)members.add(id);
     else return reply({message:'Room unavailable'},400);
     return reply({ok:true,room});
   });
   await page.goto(origin+'/portal-room-rush.html');
   await page.waitForFunction(()=>document.querySelector('#net')?.textContent==='SIGNED IN');await page.tap('#classicToggle');
   return page;
 }
 try{
   const a=await player(host),b=await player(guest);
   await a.tap('#createRoom');
   await a.waitForFunction(()=>document.querySelector('#roomCode').value==='RUSH12');
   await a.tap('#start');
   await b.fill('#roomCode','BAD123');
   await b.tap('#joinRoom');
   await b.waitForFunction(()=>document.querySelector('#roomState').textContent.includes('Could not join'));
   assert.equal(members.size,1);
   await b.fill('#roomCode','rush12');
   await b.tap('#joinRoom');
   await b.waitForFunction(()=>document.querySelector('#roomState').textContent==='JOINED RUSH12');
   for(const page of [a,b]){
     await page.tap('[data-room="20"]');
     const sent=page.waitForResponse(r=>r.url().endsWith('/game_moves')&&r.request().method()==='POST');
     await page.tap('[data-action="scan"]');
     assert.equal((await sent).status(),201);
   }
   assert.deepEqual(calls.map(c=>c.action),['create','join','join']);
   assert.deepEqual(moves.map(m=>[m.user_id,m.game_key,m.move_number,m.move_data.state.turn]),[[host,slug,2,2],[guest,slug,2,2]]);
   assert.deepEqual(errors,[]);
   console.log('RUSH_ROOMS_PASS: isolated host, rejected code, guest join and both move requests');
 }finally{await Promise.all(contexts.map(c=>c.close()))}
}
