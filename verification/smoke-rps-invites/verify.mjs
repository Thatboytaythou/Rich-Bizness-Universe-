import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite'),{chromium}=require('playwright');
const db=new PGlite();
const [alice,ben,outsider,mobileA,mobileB]=[11,12,13,14,15].map(n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'));
let browser;
const call=(id,op,code=null,move=null,round=null,claims='{}')=>db.transaction(async tr=>{
 await tr.exec(id?'set local role authenticated':'set local role anon');
 await tr.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id??'',claims]);
 return (await tr.query('select public.rb_smoke_rps_invite_v1($1,$2,$3,$4) result',[op,code,move,round])).rows[0].result;
});
async function edit(code,fn){const s=(await db.query('select state from rb_smoke_rps.rooms where code=$1',[code])).rows[0].state;fn(s);await db.query('update rb_smoke_rps.rooms set state=$2 where code=$1',[code,JSON.stringify(s)]);}
const start=code=>edit(code,s=>{s.start=Date.now()-100;s.deadline=Date.now()+20000;});
const next=async(code,a=alice,b=ben)=>{const s=await call(a,'state',code);await call(a,'ready',code,null,s.round);const n=await call(b,'ready',code,null,s.round);await start(code);return n;};
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;`);
 await db.exec(readFileSync('supabase/recovery/20261225210500_smoke_rps_private_duels.sql','utf8'));
 await assert.rejects(call(null,'health'),/permission denied/);
 assert.deepEqual(await call(alice,'health',null,null,null,'{"is_anonymous":true}'),{ok:false,reason:'sign-in'});
 assert.deepEqual(await call(alice,'health'),{ok:true,ready:true});
 const grants=(await db.query("select has_schema_privilege('authenticated','rb_smoke_rps','usage') schema,has_table_privilege('authenticated','rb_smoke_rps.rooms','select,insert,update,delete,truncate') tbl,relrowsecurity rls from pg_class where oid='rb_smoke_rps.rooms'::regclass")).rows[0];assert.deepEqual(grants,{schema:false,tbl:false,rls:true});
 await assert.rejects(db.transaction(async tr=>{await tr.exec('set local role authenticated');return tr.query('select * from rb_smoke_rps.rooms');}),/permission denied/);
 // Compare every online technique matchup to the offline engine. This guards
 // against client/server math drift including the nine-by-nine matrix.
 const js=await build({entryPoints:['apps/web/src/pages/games/smoke-rps-engine.ts'],bundle:true,write:false,format:'esm'});
 const engine=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].text).toString('base64'));
 const initial={status:'choose',rev:1,round:1,score:[0,0],energy:[2,2],moves:[null,null],ready:[false,false],start:1,deadline:10,last:null,winner:null};
 for(const p of Object.keys(engine.TECHNIQUES))for(const r of Object.keys(engine.TECHNIQUES)){
  const result=(await db.query('select rb_smoke_rps.resolve($1::jsonb,20) result',[JSON.stringify({...initial,moves:[p,r]})])).rows[0].result;
  const m=engine.createMatch('duel'),expected=engine.applyTechniqueRound(m,p,r);
  assert.deepEqual(result.score,[m.player,m.rival]);assert.deepEqual(result.energy,[m.playerEnergy,m.rivalEnergy]);
  assert.equal(result.last.winner,expected.winner==='player'?0:expected.winner==='rival'?1:-1);
  assert.equal(result.last.seals,expected.seals);assert.equal(result.last.blocked,expected.blocked);
 }
 const host=await call(alice,'create'),code=host.code;
 assert.match(code,/^[A-F0-9]{16}$/);assert.equal(host.seat,0);assert.equal(host.status,'waiting');
 assert.equal((await call(alice,'create')).code,code);assert.equal((await call(alice,'join',code)).seat,0);
 assert.equal((await call(alice,'state',code)).joined,false);
 assert.deepEqual(await call(outsider,'state',code),{ok:false,reason:'unavailable'});
 const guest=await call(ben,'join',code);assert.equal(guest.seat,1);assert.equal(guest.status,'choose');
 assert.deepEqual(await call(outsider,'join',code),{ok:false,reason:'unavailable'});
 assert.equal((await call(alice,'move',code,'meteor-crush',1)).locked[0],false,'countdown rejects early input');
 await start(code);
 const sealed=await call(alice,'move',code,'meteor-crush',1);assert.deepEqual(sealed.locked,[true,false]);assert.deepEqual(sealed.energy,[2,2]);assert.equal(sealed.last,null);
 const opponent=await call(ben,'state',code);assert.equal(opponent.last,null);assert.ok(!JSON.stringify(opponent).includes('meteor-crush'),'server cannot disclose sealed choice');
 assert.deepEqual((await call(alice,'move',code,'solar-shroud',1)).locked,[true,false],'first choice immutable');
 const result=await call(ben,'move',code,'razor-flash',1);assert.equal(result.status,'reveal');assert.deepEqual(result.score,[2,0]);assert.deepEqual(result.energy,[0,3]);assert.deepEqual(result.last.moves,['meteor-crush','razor-flash']);
 assert.deepEqual((await call(ben,'move',code,'razor-flash',1)).score,[2,0],'duplicate result cannot award again');
 assert.deepEqual((await call(alice,'resume')).score,[2,0]);
 await next(code);
 assert.deepEqual((await call(alice,'move',code,'meteor-crush',2)).locked,[false,false],'unaffordable surge denied');
 await call(alice,'move',code,'granite-fist',2);await call(ben,'move',code,'silk-spiral',2);
 await next(code);const left=await call(alice,'move',code,'obsidian-fort',3);assert.deepEqual(left.locked,[true,false]);
 const guarded=await call(ben,'move',code,'solar-shroud',3);assert.equal(guarded.last.blocked,true);assert.deepEqual(guarded.score,[2,2]);
 await next(code);await call(alice,'move',code,'granite-fist',4);
 await edit(code,s=>{s.deadline=Date.now()-1;});
 const timed=await call(ben,'state',code);assert.equal(timed.last.winner,0);assert.equal(timed.last.seals,1);
 assert.deepEqual((await call(ben,'move',code,'silk-spiral',4)).score,[3,2]);
 await next(code);await call(alice,'move',code,'granite-fist',5);
 const abandoned=await call(ben,'leave',code);assert.equal(abandoned.status,'complete');assert.equal(abandoned.winner,0);assert.deepEqual(abandoned.last.moves,[null,null]);
 assert.equal((await call(alice,'state',code)).winner,0);
 await db.query("update rb_smoke_rps.rooms set expires_at=clock_timestamp()-interval '1 second' where code=$1",[code]);
 assert.deepEqual(await call(alice,'state',code),{ok:false,reason:'unavailable'});
 console.log('SMOKE_RPS_ONLINE_DATABASE_PASS: all 81 parity cases, private schema, real seats, sealed choices and hidden costs, early/late rejection, idempotency, recharge, ward, round readiness, reconnect, forfeit and expiry');
 const bundle=await build({entryPoints:['apps/web/src/pages/games/smoke-burst-arena.page.ts'],bundle:true,write:false,format:'esm',loader:{'.css':'empty'},plugins:[{name:'rps-fixture',setup(p){
  p.onResolve({filter:/supabase\/client$/},args=>({path:args.path,namespace:'fixture'}));p.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
  const user=window.fixtureActor?{id:window.fixtureActor}:null;
  export const supabase={auth:{getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
   rpc(name,payload){if(name!=='rb_smoke_rps_invite_v1')throw Error('Unexpected RPC '+name);return {async abortSignal(signal){const r=await fetch('/fixture-rps',{method:'POST',body:JSON.stringify(payload),signal});return r.ok?{data:await r.json(),error:null}:{data:null,error:true}}}}};`}));
 }}]});
 const css=readFileSync('apps/web/src/pages/games/smoke-rps.css','utf8'),origin='https://rps-fixture.invalid',path='/smoke-burst-arena.html',errors=[],requests=[];
 let drop=null;
 const launchOptions=process.env.RB_RPS_CHROMIUM?{headless:true,executablePath:process.env.RB_RPS_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{headless:true};
 browser=await chromium.launch(launchOptions);
 async function load(id,width=390,initial=path){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.addInitScript(who=>{window.fixtureActor=who;},id);
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
   if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
   if(u.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:css});
   if(u.pathname==='/fixture-rps'){const {p_op,p_code,p_move,p_round}=req.postDataJSON();requests.push({actor:id,op:p_op,move:p_move,round:p_round});
    try{const result=await call(id,p_op,p_code,p_move,p_round);if(drop===id&&p_op==='move'){drop=null;return route.fulfill({status:503,json:{message:'lost after commit'}});}return route.fulfill({json:result});}
    catch(e){return route.fulfill({status:400,json:{message:String(e.message)}});}}
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body><div id="app"></div><script type="module" src="/app.js"></script>'});
   return route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+initial);await page.locator('#rpsStage').waitFor();return {page,ctx};
 }
 const guestBrowser=await load(null,320);await guestBrowser.page.locator('#rpsOnlineOpen').tap();await guestBrowser.page.locator('#rpsOnlineSignin').waitFor();assert.equal(requests.length,0);await guestBrowser.page.locator('#rpsOnlineBack').tap();await guestBrowser.page.locator('#rpsStart').tap();assert.equal(await guestBrowser.page.locator('#rpsStage').getAttribute('data-phase'),'choose');assert.equal(requests.length,0);await guestBrowser.ctx.close();
 const x=await load(mobileA,320);await x.page.locator('#rpsOnlineOpen').tap();await x.page.locator('#rpsOnlineCreate').tap();await x.page.locator('#rpsShareCode').waitFor();const invite=await x.page.locator('#rpsShareCode').inputValue();assert.match(invite,/^[A-F0-9]{16}$/);
 const y=await load(mobileB,390,path+'?mode=rps-invite&code='+invite);await y.page.locator('#rpsOnlineJoin').tap();
 await start(invite);
 for(const obj of [x,y]){await obj.page.waitForFunction(()=>!document.querySelector('[data-technique=meteor-crush]').disabled);assert.ok(await obj.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));}
 // Drop the response after the database commits. The host must recover rather
 // than re-submit or award a second move.
 drop=mobileA;await x.page.locator('[data-technique=meteor-crush]').tap();
 await x.page.waitForFunction(()=>document.querySelector('#rpsOnlineStatus').textContent.includes('sealed'));
 assert.equal(await y.page.locator('#rTechnique').textContent(),'');
 assert.match(await y.page.locator('#rEnergy').textContent(),/2\/4/);
 await y.page.locator('[data-technique=razor-flash]').tap();
 await x.page.waitForFunction(()=>document.querySelector('#pScore').textContent==='2');
 await y.page.waitForFunction(()=>document.querySelector('#rScore').textContent==='2');
 assert.equal(await x.page.locator('#pTechnique').textContent(),'Meteor Crush');
 assert.equal(await y.page.locator('#rTechnique').textContent(),'Meteor Crush');
 await x.page.locator('#rpsReplay').tap();assert.equal(await x.page.locator('#pScore').textContent(),'2');assert.equal(await x.page.locator('#rpsArena').getAttribute('data-cinema-replay'),'true');
 if(process.env.RB_RPS_SCREENSHOT){await x.page.locator('#rpsStage').screenshot({path:process.env.RB_RPS_SCREENSHOT});}
 assert.equal(requests.filter(a=>a.actor===mobileA&&a.op==='move').length,1);
 await x.page.reload({waitUntil:'domcontentloaded'});await x.page.locator('#rpsOnlineOpen').tap();await x.page.waitForFunction(()=>document.querySelector('#pScore').textContent==='2');
 assert.equal(await x.page.locator('#rpsShareCode').inputValue(),invite);
 await x.page.locator('#rpsNext').tap();await y.page.locator('#rpsNext').tap();await start(invite);
 await x.page.waitForFunction(()=>document.querySelector('#rpsRound').textContent==='ROUND 02'&&!document.querySelector('[data-technique=granite-fist]').disabled);
 assert.equal(await x.page.locator('[data-technique=meteor-crush]').isDisabled(),true);
 await y.page.locator('#rpsOnlineLeave').tap();await y.page.getByRole('button',{name:'CONFIRM LEAVE'}).waitFor();await y.page.getByRole('button',{name:'CONFIRM LEAVE'}).tap();await y.page.waitForFunction(()=>document.querySelector('#rpsStage').dataset.phase==='complete');await x.page.waitForFunction(()=>document.querySelector('#rpsOverlay strong').textContent==='VICTORY');
 assert.equal(await x.page.evaluate(()=>localStorage.getItem('rb-smoke-rps-v1')),null);assert.deepEqual(errors,[]);
 await x.ctx.close();await y.ctx.close();
 console.log('SMOKE_RPS_ONLINE_BROWSER_PASS: two actual isolated devices, signed-out fallback, invite link, sealed technique and energy, lost-response recovery, shared reveal, reload, ready, resource rejection and forfeit without rewards');
}finally{await browser?.close();await db.close();}
