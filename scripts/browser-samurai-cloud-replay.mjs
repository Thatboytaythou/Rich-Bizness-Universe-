import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {normalizeReplay,validReplayBody} from '../api/games/samurai-cloud-replays.js';

const fixture='https://rb-browser-fixture.invalid',owner='98fa0222-1111-4111-8111-111111111111',other='98fa0333-1111-4111-8111-111111111111';
export async function testSamuraiCloudReplay(browser,origin){
 const {PGlite}=createRequire(resolve(process.env.RB_SQL_PREFIX??process.env.RB_BROWSER_PREFIX??'.','package.json'))('@electric-sql/pglite');
 const db=new PGlite(),contexts=[],errors=[];
 await db.exec(`create role anon; create role authenticated; create schema auth; create schema rb_samurai_net;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('is_anonymous',false)$$;`);
 await db.exec(readFileSync('supabase/recovery/20261225004500_samurai_cloud_replays.sql','utf8'));
 let capture=null;
 async function connect(uid,mobile,hash=''){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  if(uid)await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/api/games/samurai-cloud-replays'){
    const body=req.postDataJSON();assert.ok(validReplayBody(body));assert.equal(req.method(),'POST');
    let answer;
    if(body.action==='shared'){
     assert.equal(req.headers().authorization,undefined);
     answer=await db.transaction(async tx=>{await tx.exec('set local role anon');return (await tx.query('select public.rb_samurai_shared_replay($1) as r',[body.token])).rows[0].r});
    }else{
     assert.equal(req.headers().authorization,'Bearer '+token);assert.ok(uid);
     if(body.action==='save'){capture=normalizeReplay(body.payload);assert.ok(capture.canonical.frames.length>=2);}
     answer=await db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[uid]);return (await tx.query('select public.rb_samurai_cloud_replays($1,$2,$3,$4,$5) as r',[body.action,body.id??(body.action==='save'?capture.canonical.id:null),body.action==='save'?capture.payload:null,body.action==='save'?capture.duration:null,body.action==='save'?capture.canonical.partial:null])).rows[0].r});
    }
    if(answer.payload)answer.payload=normalizeReplay(answer.payload).payload;
    return route.fulfill({json:{ok:!answer.error,...answer},status:answer.error==='unavailable'?404:answer.error==='quota'?409:answer.error?400:200});
   }
   if(u.origin===origin)return route.continue();if(u.origin!==fixture)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});
   if(u.pathname==='/auth/v1/user')return uid?reply(user):reply({},401);
   const fn=u.pathname.split('/').pop();
   if(fn==='profiles')return reply({id:uid,username:'fixture',display_name:'Fixture'});
   if(fn==='rb_samurai_career_sync')return reply({owner:uid,state:{version:1,schools:{},focus:'fire'},revision:0,accepted:true});
   return reply([]);
  });
  await p.goto(origin+'/rich-samurais-son-ninja.html'+hash);await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted');
  return p;
 }
 const click=(p,selector)=>p.locator(selector).click();
 try{
  const phone=await connect(owner,true);
  await phone.locator('#quickHavoc').waitFor({state:'attached'});
  await phone.clock.install();await phone.clock.pauseAt(await phone.evaluate(()=>Date.now()+1000));
  await phone.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click()});
  const step=phone.clock.runFor.bind(phone.clock);
  const state=()=>phone.evaluate(()=>{const d=document.querySelector('#fightCanvas').dataset;return {a:+d.p1X,b:+d.p2X};});
  await step(200);
  for(let i=0;i<260&&await phone.locator('#havocBattleMenu').isHidden();i++){
   const v=await state(),key=v.b>v.a?'d':'a';
   if(Math.abs(v.a-v.b)>23){await phone.keyboard.down(key);await step(180);await phone.keyboard.up(key);}
   await phone.locator('[data-action='+(['quick','heavy','low-kick','special','low-strike'][i%5])+']').evaluate(el=>el.click());
   await step(420);
  }
  assert.equal(await phone.locator('#havocBattleMenu').isHidden(),false);
  await phone.clock.resume();
  await click(phone,'#replayRoundOpen');const local=phone.locator('[data-replay-id]').first();await local.waitFor({timeout:10000});await local.click();
  await click(phone,'[data-cloud-save]');
  await phone.waitForFunction(()=>document.querySelector('[data-cloud-action-status]').textContent.includes('Saved privately'),{},{timeout:15000});
  assert.ok(capture.duration>1000);assert.ok(capture.canonical.frames.length>15);
  const localEnd=capture.canonical.frames.at(-1).hp;
  await phone.waitForFunction(()=>document.querySelector('[data-cloud-share]')&&!document.querySelector('[data-cloud-share]').hidden);
  const pc=await connect(owner,false);await click(pc,'#replayOpen');
  const fromCloud=pc.locator('[data-cloud-replay-id]').first();await fromCloud.waitFor({timeout:10000});await fromCloud.click();
  await pc.locator('[data-replay-seek]').waitFor({state:'visible'});
  await pc.locator('[data-replay-seek]').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await pc.locator('[data-replay-hp]').textContent(),'HP '+localEnd.map(Math.round).join(' / '));
  assert.equal(await pc.locator('[data-replay-delete]').isHidden(),true);
  await click(pc,'[data-cloud-share]');await pc.locator('[data-cloud-link]').waitFor({state:'visible'});
  const link=new URL(await pc.locator('[data-cloud-link]').inputValue());assert.equal(link.origin,origin);assert.equal(link.search,'');assert.match(link.hash,/^#replay=[a-f0-9]{64}$/);
  const guest=await connect(null,true,link.hash);
  await guest.locator('[data-replay-seek]').waitFor({state:'visible',timeout:12000});assert.equal(await guest.locator('[data-cloud-actions]').isHidden(),true);
  assert.equal(await guest.evaluate(()=>location.hash),'');
  await guest.locator('[data-replay-seek]').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal(await guest.locator('[data-replay-hp]').textContent(),'HP '+localEnd.map(Math.round).join(' / '));
  const otherPage=await connect(other,false);await click(otherPage,'#replayOpen');
  await otherPage.waitForFunction(()=>document.querySelector('[data-cloud-status]').textContent.includes('No cloud'));
  assert.equal(await otherPage.locator('[data-cloud-replay-id]').count(),0);
  await click(pc,'[data-cloud-revoke]');await pc.waitForFunction(()=>document.querySelector('[data-cloud-action-status]').textContent.includes('revoked'));
  await guest.goto(origin+'/rich-samurais-son-ninja.html'+link.hash);
  await guest.waitForFunction(()=>document.querySelector('[data-replay-shared-status]')?.textContent.includes('revoked'));
  await click(pc,'[data-cloud-delete]');await pc.waitForFunction(()=>document.querySelector('[data-cloud-status]').textContent.includes('No cloud'));
  assert.equal((await db.query('select count(*) as n from rb_samurai_net.cloud_replays')).rows[0].n,0);
  assert.deepEqual(errors,[]);console.log('HAVOC_CLOUD_REPLAY_BROWSER_PASS actual phone fight → cloud → PC final health → shared guest visual replay → revoke → delete; distinct account isolated.');
 }finally{await Promise.all(contexts.map(c=>c.close()));await db.close();}
}
