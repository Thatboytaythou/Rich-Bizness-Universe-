// Fresh local PostgreSQL (PGlite), two real browser sessions, no production traffic.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite'),{chromium}=require('playwright');
const db=new PGlite();
const [alice,ben,outsider,mobileA,mobileB]=[1,2,3,4,5].map(n=>'00000000-0000-4000-8000-00000000000'+n);
let browser;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const call=(id,op,code=null,fighter=null,action=null,seq=null,claims='{}')=>db.transaction(async tr=>{
 await tr.exec(id?'set local role authenticated':'set local role anon');
 await tr.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[id??'',claims]);
 return (await tr.query('select public.rb_smoke_duel_invite_v1($1,$2,$3,$4,$5) result',[op,code,fighter,action,seq])).rows[0].result;
});
const testRoom=async(code,edit)=>{
 const state=(await db.query('select state from rb_smoke_duel.rooms where code=$1',[code])).rows[0].state;
 edit(state);
 await db.query('update rb_smoke_duel.rooms set state=$2 where code=$1',[code,JSON.stringify(state)]);
};
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}') $$;`);
 await db.exec(readFileSync('supabase/recovery/20261219170400_smoke_burst_private_invite_duels.sql','utf8'));
 await assert.rejects(call(null,'ready'),/permission denied/);
 assert.deepEqual(await call(alice,'ready',null,null,null,null,'{"is_anonymous":true}'),{ok:false,reason:'sign-in'});
 assert.deepEqual(await call(alice,'ready'),{ok:true,ready:true});
 const permission=(await db.query(`select has_schema_privilege('authenticated','rb_smoke_duel','usage') schema,
    has_table_privilege('authenticated','rb_smoke_duel.rooms','select,insert,update,delete') table,
    relrowsecurity rls from pg_class where oid='rb_smoke_duel.rooms'::regclass`)).rows[0];
 assert.deepEqual(permission,{schema:false,table:false,rls:true});
 await assert.rejects(db.transaction(async tr=>{await tr.exec('set local role authenticated');return tr.query('select code from rb_smoke_duel.rooms');}),/permission denied/);
 const host=await call(alice,'create',null,'cloud-prince'),code=host.code;
 assert.match(code,/^[A-F0-9]{12}$/);assert.equal(host.seat,0);assert.equal(host.status,'waiting');
 assert.equal((await call(alice,'create',null,'cloud-prince')).code,code,'repeat create recovers the waiting invite');
 assert.ok(!JSON.stringify(host).includes(alice),'player identifiers must not be projected');
 assert.equal(host.actors[1],null);
 assert.equal((await call(alice,'join',code,'storm-daughter')).seat,0,'host cannot claim both seats');
 assert.deepEqual(await call(outsider,'state',code),{ok:false,reason:'unavailable'});
 const [guest,rejected]=await Promise.all([call(ben,'join',code,'golden-smoke'),call(outsider,'join',code,'mist-reaper')]);
 assert.deepEqual(rejected,{ok:false,reason:'unavailable'},'two join attempts cannot share the second seat');
 assert.equal(guest.seat,1);assert.equal(guest.actors[1].fighter,'golden-smoke');
 assert.deepEqual(await call(outsider,'join',code,'mist-reaper'),{ok:false,reason:'unavailable'});
 assert.equal((await call(alice,'move',code,null,'dash',1)).seq,0,'countdown should reject moves');
 await testRoom(code,s=>{s.start=Date.now()-100;s.deadline=Date.now()+90000;});
 assert.equal((await call(ben,'move',code,null,'dash',3)).seq,0,'sequence cannot jump');
 const stepped=await call(alice,'move',code,null,'dash',1);
 assert.equal(stepped.seq,1);assert.equal(stepped.actors[0].pos,40);
 assert.equal((await call(alice,'move',code,null,'dash',1)).actors[0].pos,40,'dropped response replay must not dash twice');
 assert.equal((await call(ben,'state',code)).actors[0].pos,40,'rival must see same position');
 await testRoom(code,s=>{s.a[0].busy=0;s.a[1].busy=0;s.a[1].pos=57;});
 const windup=await call(alice,'move',code,null,'heavy',2);
 assert.equal(windup.actors[0].pose,'heavy');assert.equal(windup.actors[1].hp,100);
 await delay(95);await call(ben,'move',code,null,'sidestep',1);
 await delay(255);
 const evaded=await call(alice,'state',code);
 assert.equal(evaded.event.kind,'evade');assert.equal(evaded.actors[1].hp,100);
 await testRoom(code,s=>{s.a[0].busy=0;s.a[1].busy=0;s.a[1].dodge=Date.now()+1500;});
 const sweep=await call(alice,'move',code,null,'technique',3);
 assert.equal(sweep.actors[0].pose,'technique');await delay(260);
 const connected=await call(ben,'state',code);
 assert.equal(connected.event.kind,'hit');assert.ok(connected.actors[1].hp<100);
 await testRoom(code,s=>{
  const t=Date.now();s.a[0].busy=0;s.a[1].busy=0;s.a[1].guard=t+1200;s.a[1].guard_at=t-220;
  s.a[1].block_at=t;s.a[1].pressure=87;s.a[1].dodge=0;
 });
 await call(alice,'move',code,null,'technique',4);await delay(260);
 assert.equal((await call(ben,'state',code)).event.kind,'guard-break');
 await testRoom(code,s=>{
  const t=Date.now();s.a[0].busy=0;s.a[1].busy=0;s.a[1].hp=4;s.a[1].guard=0;s.a[1].dodge=0;
 });
 await call(alice,'move',code,null,'light',5);await delay(140);
 assert.equal((await call(alice,'state',code)).winner,0);assert.equal((await call(ben,'state',code)).status,'complete');
 await db.query("update rb_smoke_duel.rooms set expires_at=clock_timestamp()-interval '1 second' where code=$1",[code]);
 assert.deepEqual(await call(alice,'state',code),{ok:false,reason:'unavailable'});
 console.log('SMOKE_DUEL_DATABASE_PASS: private roles, real seats, countdown, sequencing, evasion, sweep, guard break, knockout and expiry');

 const codeBundle=await build({entryPoints:['apps/web/src/pages/games/smoke-burst-arena.page.ts'],bundle:true,write:false,format:'esm',
  loader:{'.css':'empty'},plugins:[{name:'smoke-duel-isolation',setup(p){
   p.onResolve({filter:/supabase\/client$|^\.\/arcade-persistence$/},args=>({path:args.path,namespace:'fixture'}));
   p.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path.endsWith('arcade-persistence')?`
    export const createArcadePersistence=()=>({begin(){},complete(){throw Error('Unexpected score or XP write')}});
    export const readArcadeSave=()=>({});
    export const writeArcadeSave=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
   `:`const user=window.fixtureActor?{id:window.fixtureActor}:null;
    export const supabase={
     auth:{getUser:async()=>({data:{user}}),onAuthStateChange(){}},
     from(){return {select(){return this},eq(){return this},order(){return this},async limit(){return {data:[]}},async maybeSingle(){return {data:null}}}},
     rpc(name,payload){if(name!=='rb_smoke_duel_invite_v1')throw Error('Unexpected RPC '+name);
      return {async abortSignal(signal){const r=await fetch('/fixture-duel',{method:'POST',body:JSON.stringify(payload),signal});
       return r.ok?{data:await r.json(),error:null}:{error:true}}}}
    };`}));
  }}]});
 const css=['smoke-burst-arena.css','fighter-combat.css','smoke-burst-invite.css'].map(n=>readFileSync('apps/web/src/pages/games/'+n,'utf8')).join('\n');
 const origin='https://smoke-fixture.invalid',path='/smoke-burst-arena.html',errors=[],requests=[];let drop=null;
 browser=await chromium.launch({headless:true});
 async function load(id,width=390,initial=path){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await ctx.addInitScript(who=>{window.fixtureActor=who;},id);
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();
   if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:codeBundle.outputFiles[0].text});
   if(u.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:css});
   if(u.pathname==='/fixture-duel'){
    const {p_op,p_code,p_fighter,p_action,p_seq}=req.postDataJSON();
    requests.push({actor:id,op:p_op,cmd:p_action,seq:p_seq});
    try{
     const data=await call(id,p_op,p_code,p_fighter,p_action,p_seq);
     if(drop===id&&p_op==='move'){drop=null;return route.fulfill({status:503,json:{message:'response lost after commit'}});}
     return route.fulfill({json:data});
    }catch(e){return route.fulfill({status:400,json:{message:String(e.message)}});}
   }
   if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body><div id="app"></div><script type="module" src="/app.js"></script>'});
   return route.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(13000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+(initial===path?path+'?mode=legacy':initial));await page.locator('#openSmokeInvite').first().waitFor({state:initial===path?'visible':'attached'});return {page,ctx};
 }
 const g=await load(null,320);
 await g.page.locator('#openSmokeInvite').tap();await g.page.getByRole('link',{name:'Tap In to play'}).waitFor();
 assert.equal(requests.length,0);
 await g.page.getByRole('button',{name:'Back to Solo'}).tap();
 await g.page.locator('#mode').selectOption('training');await g.page.locator('#start').tap();
 assert.match(await g.page.locator('#fightCue').textContent(),/Training Lab/);
 assert.equal(requests.length,0);await g.ctx.close();

 const {page:x}=await load(mobileA,320);
 await x.locator('#openSmokeInvite').tap();await x.getByRole('button',{name:'Create invite'}).tap();
 await x.getByText('Waiting for one friend. Share your private invite link.').waitFor();
 const invite=await x.locator('#smokeDuelShare').inputValue();assert.match(invite,/^[A-F0-9]{12}$/);
 const {page:y}=await load(mobileB,390,path+'?mode=invite&code='+invite.toLowerCase());
 assert.equal(await y.locator('#smokeInviteCode').inputValue(),invite);
 await y.locator('#smokeInviteFighter').selectOption('mist-reaper');await y.getByRole('button',{name:'Join match'}).tap();
 for(const page of [x,y]){
  await page.waitForFunction(()=>!document.querySelector('[data-duel-move=dash]').disabled);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }
 const progressKey='rb-smoke-burst-arena';
 const before=await x.evaluate(k=>localStorage.getItem(k),progressKey);
 drop=mobileA;await x.locator('[data-duel-move=dash]').tap();
 await x.waitForFunction(()=>document.querySelector('[data-duel-actor="0"]').style.left==='40%');
 await y.waitForFunction(()=>document.querySelector('[data-duel-actor="0"]').style.left==='40%');
 assert.equal(requests.filter(a=>a.actor===mobileA&&a.op==='move'&&a.cmd==='dash').length,1);
 await y.locator('[data-duel-move=dash]').tap();
 await x.waitForFunction(()=>document.querySelector('[data-duel-actor="1"]').style.left==='60%');
 await x.locator('[data-duel-move=heavy]').tap();
 await y.waitForFunction(()=>document.querySelector('[data-duel-player="1"] span').textContent.includes('HP 85'));
 await x.reload({waitUntil:'domcontentloaded'});await x.locator('#openSmokeInvite').tap();
 await x.waitForFunction(()=>document.querySelector('[data-duel-player="1"] span').textContent.includes('HP 85'));
 assert.equal(await x.locator('#smokeDuelShare').inputValue(),invite);
 await y.getByRole('button',{name:'Leave match'}).tap();
 await y.getByRole('button',{name:'Confirm leave'}).tap();
 await x.getByText('You won the duel.').waitFor();await y.getByText('Round over. Your rival won.').waitFor();
 assert.equal(await x.evaluate(k=>localStorage.getItem(k),progressKey),before);
 assert.deepEqual(errors,[]);
 console.log('SMOKE_DUEL_BROWSER_PASS: two independent players, mobile moves, lost-response recovery, shared HP, reload, forfeit and offline isolation');
}finally{await browser?.close();await db.close();}
