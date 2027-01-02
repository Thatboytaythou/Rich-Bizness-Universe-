import {testCrownSpectator} from './browser-crown-spectator.mjs';
import assert from 'node:assert/strict';
import {newRoom,roomAction,roomView} from '../apps/web/src/pages/games/connect-four.engine.ts';
import {validBody} from '../api/games/crown-connect-four.js';
const db='https://rb-browser-fixture.invalid',host='41111111-1111-4111-8111-111111111111',guest='42222222-2222-4222-8222-222222222222',code='A1B2C3D4E5F6';
const col=(p,i)=>p.locator('#columns [data-col="'+i+'"]'), turn=(p,t)=>p.waitForFunction(t=>document.querySelector('#turn')?.textContent===t,t,{timeout:10000});
export async function testCrownConnectFour(browser,origin,{capture}={}){
 let room=null,version=0,writes=0,reject=false,holdJoin=null;const contexts=[],errors=[];
 async function open(uid,width){
  const ctx=await browser.newContext({viewport:{width,height:width===320?650:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  if(uid)await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.routeWebSocket('**/*',s=>s.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/api/games/crown-connect-four'){
    const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
    const reply=(json,status=200)=>route.fulfill({json,status});
    if(q.action==='join'&&holdJoin){const held=holdJoin;holdJoin=null;await held;}
    try{
     if(q.action==='create'){room??=newRoom(uid,q.arena??'classic')}
     else {assert.equal(q.code,code);if(q.action==='rematch'&&q.round!==room.round)return reply({ok:false,error:'round_updated'},409);if(!['read','join','rematch'].includes(q.action)&&q.version!==version)return reply({ok:false,error:'room_updated'},409);
      if(reject&&q.action==='move'){reject=false;return reply({ok:false,error:'room_updated'},409)}
      const n=roomAction(room,uid,q.action,q.column,q.technique);if(JSON.stringify(n)!==JSON.stringify(room)){version++;room=n;writes++}}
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
  await p.goto(origin+'/crown-connect-four.html',{waitUntil:'domcontentloaded'});await p.locator('.court-ready #board').waitFor();
  if(uid)await p.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE READY');
  return p;
 }
 try{
  const tap=async(p,c)=>{await col(p,c).tap();await p.waitForFunction(()=>!document.querySelector('#board .falling'))};
  const connected=(p)=>p.waitForFunction(()=>document.querySelector('#net')?.textContent==='PRIVATE ONLINE'&&document.querySelector('#roomState')?.textContent?.includes('Connected')&&!document.querySelector('#joinRoom')?.disabled,null,{timeout:10000});
  const playSequence=async(p,seq)=>{for(const c of seq){const n=await p.locator('#board .ccf-disc').count();await tap(p,c);assert.equal(await p.locator('#board .ccf-disc').count(),n+1)}};
  for(const width of [320,390]){
   const p=await open(null,width);const geometry=await p.locator('#board').evaluate(el=>({top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,width:el.getBoundingClientRect().width,vw:innerWidth,vh:innerHeight,scroll:document.documentElement.scrollWidth}));
   assert.ok(geometry.top>=0&&geometry.bottom<=geometry.vh&&geometry.width>=geometry.vw*.85&&geometry.scroll<=geometry.vw,JSON.stringify(geometry));
   assert.ok(await p.locator('#columns button').evaluateAll(xs=>xs.every(x=>x.getBoundingClientRect().height>=44)));
   for(const [level,expected] of [['boss',4],['grandmaster',3]]){
    await p.locator('#newGame').tap();await p.locator('#difficulty').selectOption(level);await col(p,2).tap();await turn(p,'GOLD CROWN TURN');
    assert.equal(await p.locator('#board .ccf-disc').count(),2);assert.equal(await p.locator('#board [data-i="'+(35+expected)+'"] .p2').count(),1);
    await p.locator('#undo').tap();assert.equal(await p.locator('#board .ccf-disc').count(),0);
   }
   await p.locator('[data-mode="local"]').tap();
   await playSequence(p,[0,1,0,1]);await p.reload({waitUntil:'domcontentloaded'});await turn(p,'GOLD CROWN TURN');assert.equal(await p.locator('#board .ccf-disc').count(),4);
   await col(p,0).focus();await col(p,0).press('ArrowRight');assert.equal(await p.evaluate(()=>document.activeElement.dataset.col),'1');
   await playSequence(p,[0,1,0]);await turn(p,'GOLD CROWN WINS');assert.equal(await p.locator('#board .win').count(),4);if(capture&&width===390)await capture(p,'gold-victory');
   await p.locator('#newGame').tap();await playSequence(p,[0,1,0,1,2,1,2,1]);await turn(p,'GREEN EMPIRE WINS');assert.equal(await p.locator('#board .win').count(),4);assert.equal(await p.locator('#board .ccf-seat-mark').allTextContents().then(a=>new Set(a).size),2);
   if(capture&&width===390)await capture(p,'green-victory');
   assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');console.log('CROWN_CONNECT_FOUR_LOCAL_BROWSER_PASS '+width);await p.context().close();
  }
  const a=await open(host,390),b=await open(guest,320);await a.locator('#createRoom').tap();await turn(a,'WAITING FOR OPPONENT');assert.equal(await col(a,0).getAttribute('aria-disabled'),'true');await a.locator('#board [data-i="0"]').tap();assert.equal(writes,0);
  await b.locator('#roomCode').fill(code.toLowerCase());await b.locator('#joinRoom').tap();await connected(b);await Promise.all([turn(a,'GOLD CROWN TURN'),turn(b,'GOLD CROWN TURN')]);
  assert.equal(await col(b,1).getAttribute('aria-disabled'),'true');await b.locator('#board [data-i="1"]').tap();assert.equal(writes,1);console.log('CROWN_CONNECT_FOUR_PRIVATE_SEATS_PASS');
  reject=true;await col(a,0).tap();await a.waitForFunction(()=>document.querySelector('#log')?.textContent?.includes('Move not confirmed'));assert.equal(writes,1);
  await a.waitForFunction(()=>document.querySelector('#roomState')?.textContent?.includes('Connected'));await col(a,0).tap();await Promise.all([turn(a,'GREEN EMPIRE TURN'),turn(b,'GREEN EMPIRE TURN')]);assert.equal(await b.locator('#board .p1').count(),1);
  await b.reload({waitUntil:'domcontentloaded'});await b.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE READY');assert.equal(await b.locator('#roomCode').inputValue(),code);await b.locator('[data-mode="online"]').tap();assert.equal(await b.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('rb.connect-four.invite.')&&localStorage.getItem(k)==='A1B2C3D4E5F6')),true);await b.locator('#joinRoom').tap();await connected(b);await turn(b,'GREEN EMPIRE TURN');
  assert.equal(await b.locator('#board .p1').count(),1);await col(b,1).tap();await Promise.all([turn(a,'GOLD CROWN TURN'),turn(b,'GOLD CROWN TURN')]);assert.equal(await a.locator('#board .p2').count(),1);
  if(capture)await capture(b,'private-duel-reconnect');
  await b.locator('#resign').tap();await Promise.all([turn(a,'GOLD CROWN WINS'),turn(b,'GOLD CROWN WINS')]);
  await a.locator('#newGame').tap();await a.waitForFunction(()=>document.querySelector('#newGame')?.disabled===true);assert.equal(await a.locator('#board .ccf-disc').count(),2);await b.locator('#newGame').tap();
  await Promise.all([turn(a,'GOLD CROWN TURN'),turn(b,'GOLD CROWN TURN')]);assert.equal(await a.locator('#board .ccf-disc').count(),0);
  await a.locator('#leaveRoom').tap();assert.equal(await a.locator('#board .ccf-disc').count(),0);assert.equal(errors.length,0,errors.join('; '));
  console.log('CROWN_CONNECT_FOUR_BROWSER_PASS 320/390: actual taps, distinct Boss/Grandmaster, undo, reload, both local winners, keyboard, private seats, rejection recovery, reconnect, resign, mutual rematch');
  await a.context().close();await b.context().close();room=null;version=0;writes=0;reject=false;
  const settle=async(p)=>p.waitForFunction(()=>!document.querySelector('#board .falling,#board .fx-active'));
  const drop=async(p,c)=>{await col(p,c).tap();await settle(p)};
  const power=async(p,t,c)=>{await p.locator('[data-power="'+t+'"]').tap();await col(p,c).tap();await settle(p)};
  for(const width of [320,390]){
   const p=await open(null,width);await p.locator('[data-mode="local"]').tap();await drop(p,0);
   await p.locator('[data-arena="extreme"]').tap();assert.equal(await p.locator('#board .ccf-cell').count(),63);assert.equal(await p.locator('#columns button').count(),9);
   await p.evaluate(()=>window.scrollTo(0,0));const geometry=await p.locator('#board').evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,bottom:r.bottom,vw:innerWidth,vh:innerHeight,scroll:document.documentElement.scrollWidth}});assert.ok(geometry.width>=geometry.vw*.85&&geometry.bottom<=geometry.vh&&geometry.scroll<=geometry.vw,JSON.stringify(geometry));
   await drop(p,0);await drop(p,1);await p.locator('[data-power="laser"]').tap();assert.equal(await col(p,0).getAttribute('aria-disabled'),'true');await col(p,1).tap();await settle(p);
   assert.match(await p.locator('#effectNotice').textContent(),/LASER.*1 CROWN CLEARED/);assert.equal(await p.locator('#board .ccf-disc').count(),1);
   if(capture&&width===390)await capture(p,'extreme-laser');
   await drop(p,2);await drop(p,1);await power(p,'nova',1);assert.equal(await p.locator('#board .ccf-disc').count(),0);assert.match(await p.locator('#effectNotice').textContent(),/NOVA BOOM.*3 CROWNS CLEARED/);
   if(capture&&width===390)await capture(p,'extreme-nova');
   await drop(p,4);await drop(p,5);await power(p,'vortex',4);assert.equal(await p.locator('#board [data-i="58"] .p2').count(),1);assert.equal(await p.locator('#board [data-i="59"] .p1').count(),1);
   await p.reload({waitUntil:'domcontentloaded'});await p.locator('.court-ready #board').waitFor();assert.equal(await p.locator('.ccf-shell').getAttribute('data-arena'),'extreme');assert.equal(await p.locator('#board [data-i="58"] .p2').count(),1);
   await p.locator('#undo').tap();assert.equal(await p.locator('#board [data-i="58"] .p1').count(),1);await power(p,'vortex',4);
   await p.locator('[data-arena="classic"]').tap();assert.equal(await p.locator('#board .ccf-cell').count(),42);assert.equal(await p.locator('#board .ccf-disc').count(),1);
   await p.locator('[data-arena="extreme"]').tap();assert.equal(await p.locator('#board [data-i="58"] .p2').count(),1);
   await p.locator('[data-power="gravity"]').tap();await settle(p);assert.match(await p.locator('#gravityStatus').textContent(),/UP/);assert.equal(await p.locator('#board [data-i="4"] .p2').count(),1);assert.equal(await p.locator('#board [data-i="5"] .p1').count(),1);assert.match(await p.locator('#effectNotice').textContent(),/GRAVITY UP.*SHIFTED/);
   if(capture&&width===390)await capture(p,'extreme-gravity');await drop(p,4);assert.equal(await p.locator('#board [data-i="13"] .p1').count(),1);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.court-ready #board').waitFor();assert.match(await p.locator('#gravityStatus').textContent(),/UP/);await p.locator('#undo').tap();await p.locator('#undo').tap();assert.match(await p.locator('#gravityStatus').textContent(),/DOWN/);assert.equal(await p.locator('#board [data-i="58"] .p2').count(),1);
   await p.locator('[data-mode="solo"]').tap();await p.locator('#difficulty').selectOption('grandmaster');await drop(p,4);await turn(p,'GOLD CROWN TURN');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-crown-connect-four-extreme')).actions.length),2);
   await p.context().close();console.log('CROWN_CONNECT_FOUR_EXTREME_LOCAL_BROWSER_PASS '+width);
  }
  const exa=await open(host,390),exb=await open(guest,320);await exa.locator('[data-arena="extreme"]').tap();await exa.locator('#createRoom').tap();await turn(exa,'WAITING FOR OPPONENT');
  await exb.locator('#roomCode').fill(code);await exb.locator('#joinRoom').tap();await connected(exb);await Promise.all([turn(exa,'GOLD CROWN TURN'),turn(exb,'GOLD CROWN TURN')]);assert.equal(await exb.locator('#board .ccf-cell').count(),63);
  await col(exa,8).tap();await Promise.all([turn(exa,'GREEN EMPIRE TURN'),turn(exb,'GREEN EMPIRE TURN')]);await col(exb,7).tap();await Promise.all([turn(exa,'GOLD CROWN TURN'),turn(exb,'GOLD CROWN TURN')]);
  await exa.locator('[data-power="laser"]').tap();await col(exa,7).tap();await Promise.all([turn(exa,'GREEN EMPIRE TURN'),turn(exb,'GREEN EMPIRE TURN')]);assert.equal(await exb.locator('#board [data-i="61"] .p2').count(),0);
  await exb.locator('[data-power="gravity"]').tap();await Promise.all([turn(exa,'GOLD CROWN TURN'),turn(exb,'GOLD CROWN TURN')]);assert.match(await exa.locator('#gravityStatus').textContent(),/UP/);assert.equal(await exa.locator('#board [data-i="8"] .p1').count(),1);
  await exb.reload({waitUntil:'domcontentloaded'});await exb.waitForFunction(()=>document.querySelector('#net')?.textContent==='ONLINE READY');assert.equal(await exb.locator('#roomCode').inputValue(),code);
  // Hold the real reconnect response: the offline practice turn must never look like a confirmed online turn.
  let releaseJoin;holdJoin=new Promise(resolve=>{releaseJoin=resolve});const beforeReconnect=writes;
  try{const joinRequest=exb.waitForRequest(r=>r.url().endsWith('/api/games/crown-connect-four')&&r.postDataJSON()?.action==='join');await exb.locator('#joinRoom').tap();await joinRequest;await turn(exb,'CONNECTING TO ROOM');assert.equal(await col(exb,0).getAttribute('aria-disabled'),'true');assert.ok(await exb.locator('#newGame').isDisabled());assert.ok(await exb.locator('#joinRoom').isDisabled());assert.equal(await exb.locator('#board .ccf-disc').count(),0);}finally{releaseJoin()}
  await connected(exb);assert.equal(writes,beforeReconnect,'Reconnect must not mutate the existing board');await turn(exb,'GOLD CROWN TURN');assert.equal(await exb.locator('#board .ccf-disc').count(),1);assert.equal(await exb.locator('#board [data-i="8"] .p1').count(),1);assert.match(await exb.locator('#gravityStatus').textContent(),/UP/);if(capture)await capture(exb,'extreme-reconnect');
  await exb.locator('#resign').tap();await Promise.all([turn(exa,'GOLD CROWN WINS'),turn(exb,'GOLD CROWN WINS')]);await exa.locator('#newGame').tap();await exb.locator('#newGame').tap();await Promise.all([turn(exa,'GOLD CROWN TURN'),turn(exb,'GOLD CROWN TURN')]);assert.equal(await exa.locator('#board .ccf-cell').count(),63);assert.match(await exa.locator('#chargeSummary').textContent(),/5.*5/);
  assert.equal(errors.length,0,errors.join('; '));assert.match(await exa.locator('#gravityStatus').textContent(),/DOWN/);console.log('CROWN_CONNECT_FOUR_GRAVITY_BROWSER_PASS 320/390: actual flip, shifted crowns, upward drop, reload undo, private persisted gravity and charge reset');console.log('CROWN_CONNECT_FOUR_EXTREME_BROWSER_PASS 320/390: 63 cells, real power moves, independent saves, undo, CPU, private duel and power reconnect, rematch');

 }finally{for(const c of contexts)await c.close().catch(()=>{})}
 await testCrownSpectator(browser,origin);
}
