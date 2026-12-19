// Runs the proposal in fresh PGlite and the actual game in two isolated browser
// sessions. No live requests. See README.md for the temporary test dependencies.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const require=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'));
const {PGlite}=require('@electric-sql/pglite'),{chromium}=require('playwright');
const ids=[1,2,3,4,5].map(n=>`00000000-0000-4000-8000-00000000000${n}`);
const [a,b,outsider,browserA,browserB]=ids;
const db=new PGlite();
let browser;
const call=(actor,action,code=null,card=null,color=null,revision=null)=>db.transaction(async tr=>{
  await tr.exec(actor?'set local role authenticated':'set local role anon');
  await tr.query("select set_config('request.jwt.claim.sub',$1,true)",[actor??'']);
  const result=await tr.query('select public.rb_color_clash_invite_v1($1,$2,$3,$4,$5) result',[action,code,card,color,revision]);
  return result.rows[0].result;
});
const board=(code,hands,top=0,color=0,pile=[31,32,33,34,35,36,37,38],discard=[])=>db.query(
  `update rb_color_clash.matches set phase='play',winner=null,turn=0,hands=$2,top=$3,color=$4,pile=$5,discard=$6,
   revision=revision+1,last_action=null,last_seat=null,last_count=0 where code=$1`,
  [code,JSON.stringify(hands),top,color,pile,discard]);
const projected=m=>assert.deepEqual(Object.keys(m).sort(),['code','revision','phase','roundNo','you','waitingForFriend','hand','counts','legal','top','color','turn','winner','lastAction','lastSeat','lastCount'].sort());
try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$
   select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
  await db.exec(readFileSync('supabase/recovery/20261219160212_color_clash_private_invite_matches.sql','utf8'));
  await assert.rejects(call(null,'ready'),/permission denied/);
  await assert.rejects(db.transaction(async t=>{await t.exec('set local role authenticated');return t.query('select * from rb_color_clash.matches');}),/permission denied/);
  const host=await call(a,'create'),code=host.code;projected(host);
  assert.equal(host.phase,'waiting');assert.equal((await call(a,'create')).code,code);
  assert.deepEqual(await call(outsider,'read',code),{error:'Match unavailable'});
  const friend=await call(b,'join',code),my=await call(a,'read',code);projected(friend);projected(my);
  assert.equal(friend.you,1);assert.deepEqual(my.counts,[7,7]);assert.equal(new Set([...my.hand,...friend.hand]).size,14);
  assert.deepEqual(await call(outsider,'join',code),{error:'Match unavailable'});
  assert.equal((await call(b,'join',code)).revision,friend.revision);
  await board(code,[[100,27,2],[25,26]]);
  let state=await call(a,'read',code);
  assert.equal((await call(b,'draw',code,null,null,state.revision)).revision,state.revision,'wrong turn cannot change state');
  assert.equal((await call(a,'play',code,27,null,state.revision)).revision,state.revision,'mismatched card must fail');
  assert.equal((await call(a,'play',code,100,4,state.revision)).revision,state.revision,'wild requires valid color');
  const version=state.revision;
  state=await call(a,'play',code,100,1,version);
  assert.equal(state.color,1);assert.equal(state.turn,1);assert.equal(state.top,100);
  assert.equal((await call(a,'play',code,100,1,version)).revision,state.revision,'stale retry cannot play twice');
  assert.deepEqual((await call(b,'read',code)).legal,[25,26]);
  for(const [card,added] of [[19,0],[21,0],[23,2],[104,4]]){
    await board(code,[[card,2],[25,26]]);
    const before=await call(a,'read',code);
    const after=await call(a,'play',code,card,card>=100?3:null,before.revision);
    assert.equal(after.turn,0);
    assert.deepEqual(after.counts,[1,2+added]);assert.equal(after.lastCount,added);
    assert.equal(after.color,card>=100?3:0);
  }
  await board(code,[[5],[30]],0,0,[],[3,4]);
  state=await call(a,'read',code);
  state=await call(a,'draw',code,null,null,state.revision);
  assert.deepEqual(state.counts,[2,1]);assert.equal(state.lastCount,1);assert.equal(state.turn,1);assert.equal(state.top,0);
  assert.equal(state.hand.filter(c=>c===3||c===4).length,1);
  await board(code,[[35],[60]],0,0,[],[]);
  state=await call(a,'read',code);
  state=await call(a,'draw',code,null,null,state.revision);
  assert.equal(state.phase,'complete');assert.equal(state.winner,null);
  await board(code,[[2],[25,26]]);
  state=await call(a,'read',code);
  state=await call(a,'play',code,2,null,state.revision);
  assert.equal(state.phase,'complete');assert.equal(state.winner,0);
  assert.equal((await call(b,'next',code,null,null,state.revision)).phase,'complete');
  state=await call(a,'next',code,null,null,state.revision);
  assert.equal(state.roundNo,2);assert.equal(state.turn,1);assert.deepEqual(state.counts,[7,7]);
  await db.query("update rb_color_clash.matches set expires_at=statement_timestamp()-interval '1 second' where code=$1",[code]);
  assert.deepEqual(await call(b,'read',code),{error:'Match unavailable'});
  console.log('COLOR_CLASH_DATABASE_PASS: private projection; authorized actions; wild, draw penalties, Skip and Reverse; discard recycle; ties/wins, rematch, expiry');

  const compiled=await build({entryPoints:['apps/web/src/pages/games/rich-color-clash.page.ts'],bundle:true,write:false,format:'esm',loader:{'.css':'empty'},
    plugins:[{name:'isolated-color-fixture',setup(p){
      p.onResolve({filter:/supabase\/client$|auth\/auth-store$|^\.\/arcade-persistence$/},args=>({path:args.path,namespace:'fixture'}));
      p.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path.endsWith('arcade-persistence')?`
        export const createArcadePersistence=()=>({begin(){},complete(){throw Error('Unexpected ranking write')}});
        export const readArcadeSave=()=>null;
        export const writeArcadeSave=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
      `:`const user=window.fixtureActor?{id:window.fixtureActor}:null;
        export const getAuthSnapshot=()=>({user});
        export const supabase={
          auth:{getSession:async()=>({data:{session:user?{user}:null}})},
          from(){return {select(){return this},eq(){return this},order(){return this},async limit(){return {data:[]}},async maybeSingle(){return {data:null}}}},
          rpc(name,payload){if(name!=='rb_color_clash_invite_v1')throw Error('Unexpected RPC');
            return {abortSignal:signal=>fetch('/fixture-color',{method:'POST',body:JSON.stringify(payload),signal})
              .then(async r=>r.ok?{data:await r.json(),error:null}:{error:true})}}
        };
      `}));
    }}]});
  const js=compiled.outputFiles[0].text,css=readFileSync('apps/web/src/pages/games/rich-color-clash.css','utf8');
  browser=await chromium.launch({headless:true});
  const errors=[],requests=[];let loseFor=null;
  const origin='https://color-fixture.invalid';
  async function pageFor(who,width=390){
    const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    await ctx.addInitScript(id=>{window.fixtureActor=id;},who);
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin)return route.abort();
      if(u.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:js});
      if(u.pathname==='/app.css')return route.fulfill({contentType:'text/css',body:css});
      if(u.pathname==='/fixture-color'){
        const {p_action,p_code,p_card,p_color,p_revision}=req.postDataJSON();
        requests.push({actor:who,action:p_action,card:p_card,color:p_color});
        try{
          const json=await call(who,p_action,p_code,p_card,p_color,p_revision);
          if(loseFor===who&&p_action==='play'){loseFor=null;return route.fulfill({status:503,json:{message:'Lost after commit'}});}
          return route.fulfill({json});
        }catch(e){return route.fulfill({status:400,json:{message:String(e.message)}});}
      }
      if(req.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><body><main id="app"></main><script type="module" src="/app.js"></script>'});
      return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/rich-color-clash.html');await page.locator('#hand button').first().waitFor();
    return {page,ctx};
  }
  const g=await pageFor(null,320);
  await g.page.getByRole('button',{name:/^Invite Match$/i}).tap();
  await g.page.getByRole('link',{name:'Tap In to play'}).waitFor();
  assert.equal(await g.page.getByRole('button',{name:'Create match'}).isDisabled(),true);
  await g.page.getByRole('button',{name:'Return to Solo'}).tap();
  await g.page.locator('#draw').tap();
  assert.equal(requests.length,0);
  await g.ctx.close();
  const {page:x}=await pageFor(browserA,320),{page:y}=await pageFor(browserB);
  const solo=await x.evaluate(()=>localStorage.getItem('rb-rich-color-clash'));
  for(const page of [x,y])await page.getByRole('button',{name:/^Invite Match$/i}).tap();
  await x.getByRole('button',{name:'Create match'}).tap();
  await x.getByText('Waiting for your friend to join.',{exact:true}).waitFor();
  const joinCode=(await x.locator('#ccRoomCode').textContent()).slice(-8);
  await y.getByRole('textbox',{name:'Invite code'}).fill(joinCode.toLowerCase());
  await y.getByRole('button',{name:'Join match'}).tap();
  for(const page of [x,y]){
    await page.locator('#ccInviteHand button').first().waitFor();
    assert.equal(await page.locator('#ccInviteHand button').count(),7);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  const own=await x.locator('#ccInviteHand button').evaluateAll(xs=>xs.map(el=>el.dataset.inviteCard));
  const other=await y.locator('#ccInviteHand button').evaluateAll(xs=>xs.map(el=>el.dataset.inviteCard));
  assert.equal(new Set([...own,...other]).size,14);
  await board(joinCode,[[100,2],[25,26]]);
  await x.getByRole('button',{name:'Check match',exact:true}).tap();
  await x.getByRole('button',{name:'Wild',exact:true}).tap();
  await x.getByRole('button',{name:'Cancel',exact:true}).tap();
  assert.equal(requests.filter(r=>r.action==='play').length,0,'opening or cancelling Wild is not a move');
  await x.getByRole('button',{name:'Wild',exact:true}).tap();
  loseFor=browserA;
  await x.getByRole('button',{name:'blue',exact:true}).tap();
  await x.getByText('Connection interrupted. Check the match before trying another move.',{exact:true}).waitFor();
  await x.getByRole('button',{name:'Check match',exact:true}).tap();
  await x.getByText('Active color: blue',{exact:true}).waitFor();
  assert.equal(requests.filter(r=>r.actor===browserA&&r.action==='play').length,1);
  await y.getByText('Your turn.',{exact:true}).waitFor();
  await y.reload();
  await y.getByRole('button',{name:'Reconnect',exact:true}).tap();
  await y.getByText('Your turn.',{exact:true}).waitFor();
  assert.deepEqual(await y.locator('#ccInviteHand button').evaluateAll(xs=>xs.map(el=>el.dataset.inviteCard)),['25','26']);
  await y.locator('#ccInviteHand button:enabled').first().tap();
  await x.getByText('Your turn.',{exact:true}).waitFor();
  assert.equal(await x.evaluate(()=>localStorage.getItem('rb-rich-color-clash')),solo);
  assert.deepEqual(errors,[]);
  console.log('COLOR_CLASH_INVITE_BROWSER_PASS: two accounts, no hidden opponent card IDs, wild selection, lost reply, reconnect, mobile width and unaffected Solo');
}finally{await browser?.close();await db.close();}
