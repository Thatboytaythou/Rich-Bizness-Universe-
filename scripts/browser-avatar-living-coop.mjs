import assert from 'node:assert/strict';
import {moveCity} from '../apps/web/src/pages/games/avatar-living-world.ts';
const slug='avatar-free-roam',db='https://rb-browser-fixture.invalid',host='11111111-1111-4111-8111-111111111111',guest='22222222-2222-4222-8222-222222222222',rid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export async function testAvatarLivingCoop(browser,origin){
 const contexts=[],rows=[],members=new Set(),errors=[],calls=[];let room,holdHostFrame=false,releaseFrame,frameHeld;
 async function connect(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));const key='rb-afr-v1:owner:'+encodeURIComponent(user.id);if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({score:0,best:9000,xp:100,level:1,mission:1,missionsDone:4,coins:10,portalShards:7,upgrades:[],x:640,y:400}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({status,json,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':req.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({display_name:'Fixture',username:'fixture'});if(!['game_moves','game_room_members','rb_game_room_action','rb_game_action','rb_game_save_action'].includes(fn))return reply([]);
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(fn==='rb_game_action'||fn==='rb_game_save_action'){errors.push('Private practice attempted XP or cloud save');return reply({},400);}
   if(fn==='rb_game_room_action'){const a=req.postDataJSON();calls.push([uid,a.p_action]);assert.equal(a.p_game_slug,slug);if(a.p_action==='create'&&uid===host){assert.equal(a.p_payload.max_players,2);room={id:rid,room_code:'CITY1',game_key:slug,host_user_id:host,max_players:2,status:'waiting',game_state:{},metadata:{contract:'avatar-living-universe-practice-v1'}};members.add(uid);return reply({ok:true,room});}if(a.p_action==='join'&&room&&a.p_payload.room_code==='CITY1'){members.add(uid);room.status='active';return reply({ok:true,room});}if(a.p_action==='leave'&&room){members.delete(uid);return reply({ok:true,room});}return reply({message:'Room unavailable'},400);}
   if(fn==='game_room_members'){const member=u.searchParams.get('user_id')?.slice(3);return reply(members.has(member)?{user_id:member,role:member===host?'host':'player',status:'active'}:null);}
   if(fn==='game_moves'&&method==='POST'){if(uid===host&&holdHostFrame){holdHostFrame=false;await new Promise(resolve=>{releaseFrame=resolve;frameHeld=true});}assert.ok(members.has(uid),'No move POST may arrive after the sender leaves');const incoming=req.postDataJSON(),row=Array.isArray(incoming)?incoming[0]:incoming;assert.equal(row.room_id,rid);assert.equal(row.user_id,uid);assert.equal(row.game_key,slug);assert.ok(Number.isInteger(row.move_number)&&row.move_number<=2147483647&&row.move_number>0);assert.ok(!rows.some(r=>r.user_id===uid&&r.move_number===row.move_number));assert.equal(row.move_data.kind,uid===host?'frame':'order');rows.push({...row,created_at:new Date().toISOString()});return reply({},201);}
   if(fn==='game_moves'){let result=rows.filter(r=>r.room_id===rid);const filter=u.searchParams.get('user_id');if(filter){const [op,...rest]=filter.split('.'),v=rest.join('.');result=result.filter(r=>op==='eq'?r.user_id===v:r.user_id!==v);}result.sort((a,b)=>u.searchParams.get('order')?.startsWith('move_number')?b.move_number-a.move_number:b.created_at.localeCompare(a.created_at));return reply(result.slice(0,Number(u.searchParams.get('limit')||100)));}
   return reply([],400);
  });await p.goto(origin+'/'+slug+'.html');await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE SYNC READY');return p;
 }
 try{
 const [a,b]=await Promise.all([connect(host,390),connect(guest,320)]);const tap=(p,s)=>p.locator(s).tap({timeout:8000});
 for(const p of [a,b])await p.locator('#mode').selectOption('online');
 await tap(a,'#createRoom');await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('HOST'));
 await b.locator('#roomCode').fill('CITY1');await tap(b,'#joinRoom');await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('PARTNER'));
 assert.ok(await b.locator('#start').isDisabled());await a.evaluate(()=>{Math.random=()=>.5});await tap(a,'#start');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='true');
 const before=rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').at(-1).move_data;
 await tap(a,'[data-act="interact"]');await b.waitForFunction(()=>document.querySelector('#world')?.dataset.visited==='1');
 const hpSum=before.enemies.reduce((n,e)=>n+e.hp,0);
 await tap(b,'[data-act="power"]');
 await a.waitForFunction(()=>Number(document.querySelector('#world')?.dataset.combo)>0,{},{timeout:10000});for(let i=0;i<20&&rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').at(-1).move_data.enemies.reduce((n,e)=>n+e.hp,0)>=hpSum;i++)await a.waitForTimeout(150);assert.ok(rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').at(-1).move_data.enemies.reduce((n,e)=>n+e.hp,0)<hpSum,'Guest attack damages the shared enemies');
 const directions=[[0,1,'ArrowDown'],[0,-1,'ArrowUp'],[1,0,'ArrowRight'],[-1,0,'ArrowLeft']];const guestStart=await b.locator('#world').evaluate(c=>({x:Number(c.dataset.x),y:Number(c.dataset.y)}));const direction=directions.find(([dx,dy])=>{const end={...guestStart};moveCity(end,dx*110,dy*110);return Math.hypot(end.x-guestStart.x,end.y-guestStart.y)>60});assert.ok(direction,'Guest has a navigable street');const [dx,dy,key]=direction;await b.keyboard.down(key);
 try{await b.waitForFunction(({guestStart,dx,dy})=>{const d=document.querySelector('#world')?.dataset;return d&&(dx*(Number(d.x)-guestStart.x)+dy*(Number(d.y)-guestStart.y))>20},{guestStart,dx,dy},{timeout:15000})}finally{await b.keyboard.up(key)}
 await a.waitForFunction(x=>Math.abs(Number(document.querySelector('#world')?.dataset.x)-x)<1,before.host.x);
 await tap(a,'#pause');await b.waitForFunction(()=>document.querySelector('#app')?.dataset.gameplayActive==='false');
 const last=rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').at(-1).move_data;assert.ok(last.paused);assert.ok(rows.filter(r=>r.user_id===host&&r.move_data.kind==='frame').every(r=>r.move_data.enemies.every(e=>e.windup>=0)),'Stepped enemy windup always stays in the valid network range, including completed attacks');
 await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE SYNC READY');await b.locator('#mode').selectOption('online');await b.locator('#roomCode').fill('CITY1');await tap(b,'#joinRoom');await b.waitForFunction(()=>document.querySelector('#world')?.dataset.visited==='1');assert.equal(Number(await b.locator('#world').getAttribute('data-y')),Number(last.guest.y.toFixed(1)));
 await a.reload({waitUntil:'domcontentloaded'});await a.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE SYNC READY');await a.locator('#mode').selectOption('online');await a.locator('#roomCode').fill('CITY1');await tap(a,'#joinRoom');await a.waitForFunction(()=>document.querySelector('#world')?.dataset.visited==='1');assert.equal(await a.locator('#app').getAttribute('data-gameplay-active'),'false');
 await tap(b,'#leaveRoom');await b.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('ROOM LEFT'));assert.equal(await b.locator('#best').textContent(),'9000');
 // Force a real pending host frame to overlap Leave. The membership must
 // remain valid until that acknowledged network write is drained.
 holdHostFrame=true;await tap(a,'#pause');
 try{for(let i=0;i<80&&!frameHeld;i++)await a.waitForTimeout(50);assert.ok(frameHeld,'Host frame is intentionally in flight');
 const leavesBefore=calls.filter(([uid,action])=>uid===host&&action==='leave').length;
 await tap(a,'#leaveActive');await a.waitForTimeout(250);
 assert.equal(calls.filter(([uid,action])=>uid===host&&action==='leave').length,leavesBefore,'Leave must wait for the in-flight move');
 assert.ok(members.has(host));}finally{releaseFrame?.()}
 await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent.includes('ROOM LEFT'));assert.equal(await a.locator('#best').textContent(),'9000');assert.equal(members.size,0);assert.ok(rows.some(r=>r.user_id===guest&&r.move_data.action==='move'));assert.deepEqual(errors,[]);
 console.log('AVATAR_LIVING_COOP_PASS two accounts, host world snapshots, guest traversal, shared damage and beacon, pause and two-sided reconnect, drained in-flight leave, preserved career without XP writes');
 }catch(e){console.error('AVATAR_LIVING_COOP_DIAGNOSTIC',rows.slice(-4).map(r=>({user:r.user_id,kind:r.move_data.kind,frame:r.move_data.frame,paused:r.move_data.paused,action:r.move_data.action,invalidWindup:r.move_data.enemies?.filter(x=>x.windup<0).length})));throw e}finally{releaseFrame?.();await Promise.all(contexts.map(c=>c.close()))}
}
