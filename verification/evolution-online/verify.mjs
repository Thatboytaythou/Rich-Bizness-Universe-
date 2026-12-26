import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite');
const db=new PGlite();
const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-'+String(i+101).padStart(12,'0'));
const [alice,bob,outsider,mobileA,mobileB]=ids;
const roster=['gold-sentinel','storm-heir','pyre-drake'],other=['azure-oath','iron-vesper','aqua-wyvern'];
let browser;
const rpc=async(id,name,args,claims='{}')=>db.transaction(async tr=>{
 await tr.exec(id?'set local role authenticated':'set local role anon');
 await tr.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id??'',claims]);
 const params=args.map((_,i)=>'$'+(i+1)).join(',');
 return (await tr.query('select public.'+name+'('+params+') result',args)).rows[0].result;
});
const duel=(id,op,code=null,team=null,move=null,rev=null,claims='{}')=>rpc(id,'rb_evolution_duel_v1',[op,code,team,move,rev],claims);
const trade=(id,op,code=null,offer=null,wanted=null,rev=null)=>rpc(id,'rb_evolution_trade_v1',[op,code,offer,wanted,rev]);
const save=(id,rev=null,state=null)=>rpc(id,'rb_evolution_cloud_sync',[id,rev,state]);
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key); insert into auth.users values ${ids.map(x=>"('"+x+"')").join(',')};
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;
 grant usage on schema auth to authenticated,anon;grant execute on all functions in schema auth to authenticated,anon;`);
 await db.exec(readFileSync('supabase/migrations/20261226034900_v1_evolution_cloud_saves.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261226035000_v1_evolution_online_duels_trades.sql','utf8'));
 for(const migration of ['20261226151000_v1_evolution_single_starter.sql','20261226192000_v1_evolution_guardian_paths.sql','20261226202926_v1_evolution_level_curve.sql']) await db.exec(readFileSync('supabase/migrations/'+migration,'utf8'));
 // Exact SQL catalog parity to full 60-character Mega arsenals.
 const js=await build({stdin:{contents:'export * from "./apps/web/src/pages/games/hero-evolution-engine.ts"; export * from "./apps/web/src/pages/games/hero-evolution-arts.ts";',resolveDir:process.cwd()},bundle:true,write:false,format:'esm'});
 const e=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].text).toString('base64'));
 const catalog=(await db.query('select id,meta from rb_evolution_online.catalog order by id')).rows;
 assert.equal(catalog.length,60);
 for(const row of catalog){
  const s=e.species(row.id);assert.ok(s);assert.deepEqual(row.meta.unit,e.makeUnit(s.id,3));assert.equal(Object.keys(row.meta.moves).length,10);
  for(const slot of e.TECHNIQUE_SLOTS){const m=e.techniqueFor(s,slot),x=row.meta.moves['move:'+slot];for(const k of ['cost','power','pierce','priority','effects'])assert.deepEqual(x[k],m[k]);assert.equal(x.name,m.shortName);}
  for(const tier of [1,2,3]){const m=e.artFor(s,tier),x=row.meta.moves['art:'+tier];for(const k of ['name','cost','power','pierce','priority','effects'])assert.deepEqual(x[k],m[k]);}
 }
 // Resolve every legal move on the actual private SQL executor, not just its
 // catalog. Normalize each actor to full focus and a living rival.
 const every=(await db.query(`with cases as (
 select c.id,k, jsonb_build_object('status','playing','rev',1,'turn',0,
 'teams',jsonb_build_array(jsonb_build_array(c.meta->'unit'),jsonb_build_array(r.meta->'unit')),
 'focus',jsonb_build_array(6,6),'active',jsonb_build_array(0,0),'deadline',999999,'winner',null,'last',null) as state,
 (r.meta#>>'{unit,hp}')::integer original_hp
 from rb_evolution_online.catalog c cross join lateral jsonb_object_keys(c.meta->'moves') k
 join rb_evolution_online.catalog r on r.id='gold-sentinel'),
 outcomes as materialized(select id,k,original_hp,rb_evolution_online.act(state,0,k,123456) x from cases)
 select id,k,(x->>'rev')::integer rev,(x#>>'{teams,0,0,guard}')::boolean guarded,(x#>>'{teams,0,0,megaUsed}')::boolean mega,
 (x#>>'{teams,1,0,hp}')::integer hp,original_hp from outcomes`)).rows;
 assert.equal(every.length,600);
 for(const row of every){assert.equal(row.rev,2,row.id+' '+row.k);if(row.k==='guard')assert.equal(row.guarded,true);else assert.ok(row.hp<row.original_hp,row.id+' '+row.k+' must actually damage');if(row.k==='art:3')assert.equal(row.mega,true);}
 for(const table of ['catalog','duels','trades']){
  const grants=(await db.query("select has_table_privilege('authenticated',$1,'select,insert,update,delete,truncate') tbl,relrowsecurity rls from pg_class where oid=$1::regclass",['rb_evolution_online.'+table])).rows[0];assert.deepEqual(grants,{tbl:false,rls:true});
 }
 for(const method of ['rb_evolution_duel_v1','rb_evolution_trade_v1']){
  const p=(await db.query('select prosecdef from pg_proc where proname=$1',[method])).rows[0];assert.equal(p.prosecdef,false);
 }
 await assert.rejects(duel(null,'health'),/permission denied/);await assert.rejects(trade(null,'health'),/permission denied/);
 assert.deepEqual(await duel(alice,'health',null,null,null,null,'{"is_anonymous":true}'),{ok:false,reason:'sign-in'});
 assert.deepEqual(await duel(alice,'create',null,[roster[0],roster[0],roster[1]]),{ok:false,reason:'invalid-team'});
 assert.deepEqual(await duel(alice,'create',null,[roster[0],roster[1],'forged-character']),{ok:false,reason:'invalid-team'});
 let a=await duel(alice,'create',null,roster),code=a.code;
 assert.match(code,/^[A-F0-9]{16}$/);assert.equal(a.status,'waiting');assert.equal((await duel(alice,'create',null,other)).code,code);
 assert.deepEqual(await duel(outsider,'state',code),{ok:false,reason:'unavailable'});
 let b=await duel(bob,'join',code,other);assert.equal(b.status,'playing');assert.equal(b.seat,1);
 assert.deepEqual(await duel(outsider,'join',code,other),{ok:false,reason:'unavailable'});
 const actor=b.turn===0?alice:bob,waiting=b.turn===0?bob:alice;
 const unchanged=await duel(waiting,'move',code,null,'strike',b.rev);assert.equal(unchanged.rev,b.rev);
 assert.equal((await duel(actor,'move',code,null,'art:3',b.rev)).rev,b.rev,'insufficient focus cannot use mega');
 assert.equal((await duel(actor,'move',code,null,'move:99',b.rev)).rev,b.rev,'forged move denied');
 assert.equal((await duel(actor,'move',code,null,'master:1',b.rev)).rev,b.rev,'campaign mastery unavailable in normalized duel');
 const first=await duel(actor,'move',code,null,'strike',b.rev);assert.equal(first.rev,b.rev+1);assert.equal(first.focus[b.turn],4);assert.equal(first.last.move,'strike');
 assert.equal(first.last.events[0].kind,'hit');assert.ok(first.last.events[0].damage>0);
 assert.equal((await duel(actor,'move',code,null,'strike',b.rev)).rev,first.rev,'stale/idempotent submission');
 assert.deepEqual((await duel(waiting,'resume')).teams,first.teams);
 const guarded=await duel(waiting,'move',code,null,'guard',first.rev);assert.equal(guarded.rev,first.rev+1);assert.equal(guarded.focus[1-b.turn],5);
 const swap=await duel(actor,'move',code,null,'swap:1',guarded.rev);assert.equal(swap.active[b.turn],1);assert.equal(swap.rev,guarded.rev+1);
 const leave=await duel(waiting,'leave',code);assert.equal(leave.status,'complete');assert.equal(leave.winner,b.turn);
 assert.equal((await duel(waiting,'leave',code)).rev,leave.rev);
 assert.equal((await duel(actor,'state',code)).winner,b.turn);
 const next=await duel(alice,'create',null,roster),joined=await duel(bob,'join',next.code,other);
 await db.query("update rb_evolution_online.duels set state=jsonb_set(state,'{deadline}','1') where code=$1",[next.code]);
 const expired=await duel(alice,'state',next.code);assert.equal(expired.status,'complete');assert.equal(expired.winner,1-joined.turn);
 const privateRead=()=>db.transaction(async tr=>{await tr.exec('set local role authenticated');await tr.query('select * from rb_evolution_online.duels');});
 await assert.rejects(privateRead(),/permission denied/);
 // Real cloud RPC and two independent authenticated account checkpoints.
 const payload=(id,xp)=>{const p=e.starterProgress();p.xp[id]=xp;return {progress:p,expedition:{version:1,records:{}}};};
 const originalA=payload('iron-vesper',36),originalB=payload('azure-oath',64);
 assert.equal((await save(alice,0,originalA)).revision,1);assert.equal((await save(bob,0,originalB)).revision,1);
 assert.deepEqual(await trade(alice,'create',null,'gold-sentinel','azure-oath'),{ok:false,reason:'ineligible'});
 assert.deepEqual(await trade(alice,'create',null,'azure-oath','iron-vesper'),{ok:false,reason:'ineligible'});
 let t=await trade(alice,'create',null,'iron-vesper','azure-oath');
 assert.equal(t.status,'waiting');assert.equal(t.offeredXp,36);assert.equal(t.requestedXp,null);assert.equal((await trade(alice,'confirm',t.code,null,null,t.rev)).status,'waiting');
 assert.deepEqual(await trade(outsider,'state',t.code),{ok:false,reason:'unavailable'});
 assert.deepEqual(await trade(outsider,'join',t.code),{ok:false,reason:'save-first'});
 t=await trade(bob,'join',t.code);assert.equal(t.status,'confirm');assert.equal(t.offeredXp,36);assert.equal(t.requestedXp,64);assert.deepEqual(t.confirmed,[false,false]);
 assert.equal((await trade(alice,'confirm',t.code,null,null,t.rev-1)).rev,t.rev,'stale confirmation');
 t=await trade(alice,'confirm',t.code,null,null,t.rev);assert.deepEqual(t.confirmed,[true,false]);
 assert.deepEqual((await save(alice)).state,originalA,'single confirmation must not transfer');
 t=await trade(bob,'confirm',t.code,null,null,t.rev);assert.equal(t.status,'complete');
 const afterA=await save(alice),afterB=await save(bob);assert.equal(afterA.revision,2);assert.equal(afterB.revision,2);
 assert.equal(afterA.state.progress.xp['azure-oath'],64);assert.equal(afterB.state.progress.xp['iron-vesper'],36);
 assert.equal(afterA.state.progress.xp['iron-vesper'],undefined);assert.equal(afterB.state.progress.xp['azure-oath'],undefined);
 assert.deepEqual(afterA.blocked_species,['iron-vesper']);assert.deepEqual(afterB.blocked_species,['azure-oath']);
 assert.equal((await trade(bob,'confirm',t.code,null,null,t.rev)).rev,t.rev);assert.equal((await save(bob)).revision,2);
 assert.equal((await save(alice,1,originalA)).accepted,false,'stale prior revision');
 const forged=structuredClone(afterA.state);forged.progress.xp['iron-vesper']=36;
 assert.equal((await save(alice,2,forged)).accepted,false,'fresh revision cannot resurrect traded creature');
 // A changed revision after first confirmation forces fresh mutual consent.
 let back=await trade(alice,'create',null,'azure-oath','iron-vesper');back=await trade(bob,'join',back.code);
 back=await trade(alice,'confirm',back.code,null,null,back.rev);
 const updated=structuredClone(afterA.state);updated.progress.xp['gold-sentinel']=2;assert.equal((await save(alice,2,updated)).revision,3);
 const reset=await trade(bob,'confirm',back.code,null,null,back.rev);assert.equal(reset.reason,'save-changed');assert.deepEqual(reset.confirmed,[false,false]);
 back=await trade(bob,'confirm',back.code,null,null,reset.rev);back=await trade(alice,'confirm',back.code,null,null,back.rev);
 assert.equal(back.status,'complete');assert.deepEqual((await save(alice)).blocked_species,['azure-oath']);assert.equal((await save(alice)).state.progress.xp['iron-vesper'],36);
 assert.equal((await save(alice)).state.progress.xp['gold-sentinel'],2);
 const cancelled=await trade(alice,'create',null,'iron-vesper','azure-oath');assert.equal((await trade(alice,'cancel',cancelled.code)).status,'cancelled');
 console.log('EVOLUTION_ONLINE_DB_PASS: 60 exact Mega rosters, 420 technique/art definitions and 600 executed attacks/guards, private RLS/ACL, two accounts, invalid moves, server-owned turns and HP, stale replay, reconnect, timeout, forfeit, mutual cloud trade, revision conflict, tombstones and trade-back');
 if(process.env.RB_EVO_ONLINE_DB_ONLY==='1')process.exitCode=0;
 else {
  // Real mobile module through two distinct browser contexts. HTTP routes
  // translate the existing Supabase contract to the same isolated DB.
  const {chromium}=require('playwright');
  const harness=`import {mountEvolutionOnline} from './apps/web/src/pages/games/hero-evolution-online.ts';import {starterProgress} from './apps/web/src/pages/games/hero-evolution-engine.ts';import './apps/web/src/pages/games/hero-evolution.css';let progress=starterProgress();const actor=window.fixtureActor;progress.xp[actor==='${mobileA}'?'iron-vesper':'azure-oath']=actor==='${mobileA}'?36:64;const host=document.querySelector('#evoOnline');mountEvolutionOnline(host,{getProgress:()=>progress,onEnter:()=>{},onExit:()=>{},beforeTrade:async()=>true,onTradeComplete:async()=>{const x=await fetch('/fixture-save',{method:'POST'}).then(r=>r.json());progress=x.state.progress;document.body.dataset.received=Object.keys(progress.xp).join(',');return true;}});`;
  const bundle=await build({stdin:{contents:harness,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',loader:{'.css':'empty'},plugins:[{name:'evo-rpc-fixture',setup(p){
   p.onResolve({filter:/supabase\/client$/},()=>({path:'fixture',namespace:'fixture'}));p.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
   export const supabase={auth:{getUser:async()=>{await new Promise(resolve=>setTimeout(resolve,120));return {data:{user:window.fixtureActor?{id:window.fixtureActor}:null}}},onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc(name,payload){return{async abortSignal(signal){const r=await fetch('/fixture-rpc',{method:'POST',body:JSON.stringify({name,payload}),signal});return r.ok?{data:await r.json(),error:null}:{data:null,error:true}}}}};`}));
  }}]});
  const css=['apps/web/src/pages/games/hero-evolution.css','apps/web/src/pages/games/hero-evolution-online.css'].map(p=>readFileSync(p,'utf8')).join('\n');
  const errors=[];const origin='https://evo-fixture.invalid';
  browser=await chromium.launch({headless:true,...(process.env.RB_EVO_CHROMIUM?{executablePath:process.env.RB_EVO_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  async function load(id,width,url='/hero-villain-showdown.html'){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
   await ctx.addInitScript(who=>{window.fixtureActor=who;},id);
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
    if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
    if(u.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:css});
    if(u.pathname==='/fixture-save')return route.fulfill({json:await save(id)});
    if(u.pathname==='/fixture-rpc'){const {name,payload:p}=req.postDataJSON();try{return route.fulfill({json:name==='rb_evolution_duel_v1'?await duel(id,p.p_op,p.p_code,p.p_team,p.p_move,p.p_revision):await trade(id,p.p_op,p.p_code,p.p_offer,p.p_request,p.p_revision)});}catch(err){return route.fulfill({status:400,json:{message:String(err.message)}});}}
    if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><main class="evo-shell"><div id="evoOnline"></div></main><script type="module" src="/app.js"></script>'});
    return route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+url);await page.locator('#evoTrainerDuel').waitFor();return {page,ctx};
  }
  await save(mobileA,0,originalA);await save(mobileB,0,originalB);
  const x=await load(mobileA,320),y=await load(mobileB,390);
  await x.page.locator('#evoTrainerDuel').tap();await x.page.locator('#eoCreate').tap();
  const dc=await x.page.locator('#eoShareCode').inputValue();assert.match(dc,/^[A-F0-9]{16}$/);
  await y.page.locator('#evoTrainerDuel').tap();await y.page.locator('#eoCode').fill(dc);await y.page.locator('#eoJoin').tap();
  await x.page.locator('.eo-moves').waitFor();await y.page.locator('.eo-moves').waitFor();
  const state=await duel(mobileA,'state',dc);const active=state.turn===0?x:y,passive=state.turn===0?y:x;
  await active.page.locator('[data-eo-move=strike]').tap();await active.page.locator('.eo-fx [data-motion=dash]').waitFor();await passive.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  assert.ok(await passive.page.locator('.eo-event').textContent().then(s=>s.includes('Strike')));
  await passive.page.reload();await passive.page.locator('#evoTrainerDuel').tap();await passive.page.locator('[data-eo-move=guard]').tap();await passive.page.locator('.eo-fx [data-motion=guard]').waitFor();
  await active.page.waitForFunction(()=>document.querySelector('.eo-battle-header b')?.textContent==='YOUR TURN');
  assert.ok(await active.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.ok(await passive.page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
  await active.page.locator('#eoLeave').tap();await passive.page.locator('#eoNew').waitFor();await active.page.locator('#eoBack').tap();await passive.page.locator('#eoBack').tap();
  await x.page.locator('#evoTrainerTrade').tap();await x.page.locator('#eoOffer').selectOption('iron-vesper');await x.page.locator('#eoRequest').selectOption('azure-oath');await x.page.locator('#eoCreate').tap();const tc=await x.page.locator('#eoShareCode').inputValue();
  await y.page.locator('#evoTrainerTrade').tap();await y.page.locator('#eoCode').fill(tc);await y.page.locator('#eoJoin').tap();
  await x.page.waitForFunction(()=>document.querySelector('#eoBody')?.textContent?.includes('Mega · 64 evolution XP'));
  try{await x.page.locator('#eoConfirm').tap();}catch(e){console.error('TRADE JOIN DIAGNOSTIC',await x.page.locator('#eoStatus').textContent(),await y.page.locator('#eoStatus').textContent(),await trade(mobileA,'state',tc),await x.page.locator('#eoBody').textContent(),await y.page.locator('#eoBody').textContent());throw e;}await y.page.waitForFunction(()=>document.querySelector('#eoBody')?.textContent?.includes('Friend confirmed ✓'));await y.page.locator('#eoConfirm').tap();
  await x.page.waitForFunction(()=>document.body.dataset.received?.includes('azure-oath'));await y.page.waitForFunction(()=>document.body.dataset.received?.includes('iron-vesper'));
  assert.equal(await x.page.locator('.eo-panel h4').textContent(),'Exchange committed');assert.equal(await y.page.locator('.eo-panel h4').textContent(),'Exchange committed');assert.deepEqual(errors,[]);
  await x.ctx.close();await y.ctx.close();
  console.log('EVOLUTION_ONLINE_BROWSER_PASS: two mobile identities create/join/play/guard/reload/resume/forfeit, then mutually confirm and receive their account creatures; 320/390px no overflow');
 }
}finally{await browser?.close();await db.close();}
