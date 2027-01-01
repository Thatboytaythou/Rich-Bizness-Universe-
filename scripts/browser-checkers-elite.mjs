import assert from 'node:assert/strict';
import {newRoom,roomAction,roomView} from '../apps/web/src/pages/games/checkers-engine.ts';
import {validBody} from '../api/games/checkers-elite.js';
const db='https://rb-browser-fixture.invalid',host='41111111-1111-4111-8111-111111111111',guest='42222222-2222-4222-8222-222222222222',code='A1B2C3D4E5F6';
const square=(p,i)=>p.locator('#board [data-i="'+i+'"]'), turn=(p,t)=>p.waitForFunction(t=>document.querySelector('#turn')?.textContent===t,t,{timeout:10000});
export async function testCheckersElite(browser,origin,{capture}={}){
 let room=null,version=0,writes=0,reject=false;const contexts=[],errors=[];
 async function open(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:width===320?650:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  if(uid)await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/api/games/checkers-elite'){
    const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
    const reply=(json,status=200)=>route.fulfill({json,status});
    try{
     if(q.action==='create'){room??=newRoom(uid)}
     else {assert.equal(q.code,code);if(!['read','join'].includes(q.action)&&q.version!==version)return reply({ok:false,error:'room_updated'},409);
      if(reject&&q.action==='move'){reject=false;return reply({ok:false,error:'room_updated'},409)}
      const n=roomAction(room,uid,q.action,q.from,q.to);if(JSON.stringify(n)!==JSON.stringify(room)){version++;room=n;writes++}}
     return reply({ok:true,code,version,...roomView(room,uid)});
    }catch(e){return reply({ok:false,error:e.message},409)}
   }
   if(u.origin===origin)return route.continue();if(u.origin!==db)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   if(u.pathname.endsWith('/profiles'))return reply({id:uid,username:'fixture',display_name:'Fixture'});
   if(u.pathname.endsWith('/rb_game_action'))return reply({ok:true,session_key:'fixture'});
   if(u.pathname.endsWith('/game_rooms')&&req.method()!=='GET')throw Error('Unexpected direct game_rooms write');
   return reply([]);
  });
  await p.goto(origin+'/rich-checkers-elite.html',{waitUntil:'domcontentloaded'});await p.locator('.court-ready #board').waitFor();
  if(uid)await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE READY');
  return p;
 }
 try{
  for(const width of [320,390]){
   const p=await open(null,width);assert.equal(await p.locator('.rce-piece').count(),24);
   const geometry=await p.locator('#board').evaluate(el=>({top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,width:el.getBoundingClientRect().width,vw:innerWidth,vh:innerHeight,scroll:document.documentElement.scrollWidth}));
   assert.ok(geometry.top>=0&&geometry.bottom<=geometry.vh&&geometry.width>=geometry.vw*.85&&geometry.scroll<=geometry.vw,JSON.stringify(geometry));
   await square(p,40).tap();if(capture&&width===390)await capture(p,'legal-move');await square(p,33).tap();await turn(p,'GOLD TO MOVE');await p.locator('#undo').tap();assert.equal(await square(p,40).locator('.gold').count(),1);
   await p.evaluate(()=>{const board=Array(64).fill(null);board[40]={side:'gold',king:false};for(const i of [3,19,33])board[i]={side:'green',king:false};localStorage.setItem('rb-rich-checkers-elite',JSON.stringify({board,mode:'local',turn:'gold',captures:{gold:0,green:0},gameOver:false}))});
   await p.reload({waitUntil:'domcontentloaded'});await square(p,40).locator('.gold').waitFor();await square(p,40).tap();await square(p,26).tap();assert.equal(await p.locator('#goldCaptures').textContent(),'1');
   if(capture&&width===390)await capture(p,'chain-jump');await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-i="26"][aria-pressed="true"]').waitFor();await square(p,12).tap();assert.equal(await p.locator('#goldCaptures').textContent(),'2');await turn(p,'GREEN TO MOVE');
   await p.locator('#flip').tap();assert.equal(await p.locator('#board button').first().getAttribute('data-i'),'63');
   await p.evaluate(()=>{const board=Array(64).fill(null);board[17]={side:'gold',king:false};board[10]={side:'green',king:false};localStorage.setItem('rb-rich-checkers-elite',JSON.stringify({board,mode:'local',turn:'gold',captures:{gold:0,green:0}}))});
   await p.reload({waitUntil:'domcontentloaded'});await square(p,17).tap();await square(p,3).tap();await turn(p,'GOLD WINS');assert.equal(await square(p,3).locator('.king').count(),1);if(capture&&width===390)await capture(p,'crown-victory');
   await p.context().close();
  }
  const a=await open(host,390),b=await open(guest,320);await a.locator('#createRoom').tap();await turn(a,'WAITING FOR OPPONENT');await square(a,40).tap();await square(a,33).tap();assert.equal(writes,0);
  await b.locator('#roomCode').fill(code.toLowerCase());await b.locator('#joinRoom').tap();await Promise.all([turn(a,'GOLD TO MOVE'),turn(b,'GOLD TO MOVE')]);
  await square(b,17).tap();await square(b,24).tap();assert.equal(writes,1);
  reject=true;await square(a,40).tap();await square(a,33).tap();await a.waitForFunction(()=>document.querySelector('#log')?.textContent?.includes('Move not confirmed'));assert.equal(writes,1);assert.equal(await square(a,40).locator('.gold').count(),1);
  await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent?.includes('Connected'));await square(a,40).tap();await square(a,33).tap();await Promise.all([turn(a,'GREEN TO MOVE'),turn(b,'GREEN TO MOVE')]);assert.equal(await square(b,33).locator('.gold').count(),1);
  await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE READY');assert.equal(await b.locator('#roomCode').inputValue(),code);await b.locator('#joinRoom').tap();await turn(b,'GREEN TO MOVE');assert.equal(await square(b,33).locator('.gold').count(),1);
  await square(b,17).tap();await square(b,24).tap();await Promise.all([turn(a,'GOLD TO MOVE'),turn(b,'GOLD TO MOVE')]);assert.equal(await square(a,24).locator('.green').count(),1);if(capture)await capture(b,'online-duel');
  await b.locator('#resign').tap();await Promise.all([turn(a,'GOLD WINS'),turn(b,'GOLD WINS')]);await a.locator('#newGame').tap();await Promise.all([turn(a,'GOLD TO MOVE'),turn(b,'GOLD TO MOVE')]);assert.equal(await a.locator('.rce-piece').count(),24);
  await a.locator('#leaveRoom').tap();assert.equal(await a.locator('.rce-piece').count(),24);assert.equal(errors.length,0,errors.join('; '));
  console.log('CHECKERS_ELITE_BROWSER_PASS 320/390, real tap, AI/undo, forced chain reload, flip, crown victory, private seats, rejection recovery, reconnect, resign, rematch and local recovery');
 }finally{for(const c of contexts)await c.close().catch(()=>{})}
}
