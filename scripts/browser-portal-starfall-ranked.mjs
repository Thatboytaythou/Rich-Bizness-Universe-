import assert from 'node:assert/strict';
import {replayRank} from '../apps/web/src/pages/gaming/portal-starfall-ranked.ts';
import {validBody} from '../api/games/portal-starfall-ranked.js';
const fixture='https://rb-browser-fixture.invalid',a='95111111-1111-4111-8111-111111111111',b='95222222-2222-4222-8222-222222222222',ticket='95333333-3333-4333-8333-333333333333';
export async function testStarfallRankedBrowser(browser,origin,{capture}={}){
 const contexts=[],errors=[],receipts=new Map();let failed=false,submits=0;
 async function open(uid,mobile){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  await p.addInitScript(({user,token,exp})=>{localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'fixture',expires_at:exp,expires_in:3600}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/api/games/portal-starfall-ranked'){
    const q=req.postDataJSON();assert.ok(validBody(q));assert.equal(req.headers().authorization,'Bearer '+token);
    const reply=(json,status=200)=>route.fulfill({json,status});
    if(q.action==='career'){const r=receipts.get(uid);return reply({ok:true,career:{best:r?.score||0,flights:r?1:0,wins:r?.won?1:0,kills:r?.kills||0},board:[...receipts.values()].map(v=>({pilot_tag:'Pilot-fixture',ship:'nova',score:v.score}))});}
    if(q.action==='start')return reply({ok:true,id:ticket,seed:1729,ship:q.ship,version:1});
    submits++;if(!failed){failed=true;return reply({ok:false,error:'offline fixture'},503);}
    assert.equal(uid,a);const verified=replayRank(1729,'nova',q.inputs);receipts.set(uid,verified);return reply({ok:true,finished:true,...verified});
   }
   if(u.origin===origin)return route.continue();if(u.origin!==fixture)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   if(u.pathname.endsWith('/profiles'))return reply({id:uid,username:'fixture',display_name:'Fixture'});return reply([]);
  });
  await p.goto(origin+'/portal-dash.html',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelector('#rankCareer')?.textContent?.includes('CLOUD BEST'));return p;
 }
 try{
  const phone=await open(a,true);
  await phone.locator('#mode').selectOption('combat-ranked');assert.ok(await phone.locator('#difficulty').isDisabled());
  const epoch=new Date();await phone.clock.install({time:epoch});await phone.clock.pauseAt(new Date(epoch.getTime()+200));
  await phone.locator('[data-ship=nova]').tap();await phone.locator('#start').tap();await phone.locator('#flight').waitFor({state:'visible'});
  const shoot=phone.locator('#shoot');await shoot.evaluate(el=>el.scrollIntoView({block:'nearest'}));const r=await shoot.boundingBox(),cdp=await phone.context().newCDPSession(phone);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
  await phone.clock.runFor(5000);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});assert.ok(await phone.evaluate(()=>Number(document.querySelector('#app').dataset.starScore)>0));
  if(capture)await capture(phone,'ranked-arena');
  await phone.clock.runFor(125000);await phone.clock.resume();await phone.locator('#rankSubmit').waitFor({state:'visible'});assert.equal(submits,1);
  const score=await phone.evaluate(()=>+document.querySelector('#app').dataset.starScore);
  await phone.reload({waitUntil:'domcontentloaded'});await phone.locator('#rankRecover').waitFor({state:'visible'});await phone.locator('#rankRecover').click();
  await phone.waitForFunction(()=>document.querySelector('#rankCareer')?.textContent?.includes('1 flights'));assert.equal(receipts.get(a).score,score);assert.equal(submits,2);
  assert.ok(await phone.locator('#rankRecover').isHidden());
  if(capture)await capture(phone,'cloud-career');
  const desktop=await open(a,false),other=await open(b,true);assert.match(await desktop.locator('#rankCareer').textContent(),new RegExp('CLOUD BEST '+score));assert.match(await other.locator('#rankCareer').textContent(),/CLOUD BEST 0 • 0 flights/);
  assert.ok(await other.locator('#rankRecover').isHidden());assert.equal(errors.length,0,errors.join('; '));
  console.log('STARFALL_RANK_BROWSER_PASS actual touch combat, deterministic receipt, offline save recovery after reload, second-device career, separate account');
 }finally{for(const ctx of contexts)await ctx.close();}
}
