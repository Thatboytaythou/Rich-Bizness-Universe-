import assert from 'node:assert/strict';
const fixture='https://rb-browser-fixture.invalid',a='95111111-1111-4111-8111-111111111111',b='95222222-2222-4222-8222-222222222222';
const start={version:1,xp:{'gold-sentinel':7,'storm-heir':7,'pyre-drake':7,'iron-vesper':0},party:['gold-sentinel','storm-heir','pyre-drake'],wins:2,zone:1,cards:['arc','aegis','mend','rupture','drain'],deck:['arc','aegis','mend','rupture'],questAwards:[]};
const canonical=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export async function testHeroEvolutionCloudBrowser(browser,origin){
 const contexts=[],rows=new Map(),offline=new Set(),errors=[],trainedOps=[];
 async function connect(uid,mobile,device,legacy=false){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  await p.addInitScript(({user,token,exp,legacy,start})=>{
   localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));
   if(!sessionStorage.getItem('rb-evo-test-init')){if(legacy){localStorage.setItem('rb-hero-evolution-v1:'+user.id,JSON.stringify(start));localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify({...start,wins:9,zone:7}));}sessionStorage.setItem('rb-evo-test-init','yes');}
  },{user,token,exp,legacy,start});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==fixture)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({id:uid,username:'fixture',display_name:'Fixture'});
   if(fn==='rb_evolution_duel_v1'){
    const q=req.postDataJSON();trainedOps.push([uid,q.p_op]);
    if(q.p_op==='trained-health')return reply({ok:true,ready:true});
    if(q.p_op==='trained-resume')return reply({ok:false,reason:'unavailable'});
    errors.push('unexpected trained duel operation '+q.p_op);return reply({ok:false,reason:'invalid'});
   }
   if(fn!=='rb_evolution_cloud_sync'){if(req.method()!=='GET')errors.push('unexpected write '+fn);return reply([]);}
   const q=req.postDataJSON();assert.equal(q.p_owner,uid);assert.equal(req.headers().authorization,'Bearer '+token);
   if(offline.has(device))return reply({message:'offline fixture'},503);
   let row=rows.get(uid)??{state:null,revision:0,blocked_species:[]};let accepted=true,reason='';
   if(q.p_state!==null){if(q.p_expected_revision!==row.revision){accepted=false;reason='Another device updated your save';}else if(canonical(q.p_state)!==canonical(row.state)){row={...row,state:structuredClone(q.p_state),revision:row.revision+1};rows.set(uid,row);}}
   return reply({owner:uid,...row,accepted,reason});
  });
  await p.goto(origin+'/hero-villain-showdown.html');await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted');if(uid===b){await p.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='pending');assert.equal(rows.has(b),false,'no account checkpoint before starter selection');await p.locator('[data-starter=aqua-wyvern]').click();}
  await p.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='saved');return p;
 }
 const click=async(p,id)=>{const el=p.locator(id);if(await el.evaluate(n=>!!n.closest('details:not([open])#evoCampDetails')))await p.locator('#evoCampDetails summary').click();await el.click();};
 const sync=async p=>{await click(p,'#evoCloudSync');await p.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='saved');};
 const position=p=>p.locator('#expeditionPlayer').evaluate(el=>[+el.dataset.x,+el.dataset.y]);
 const state=(p,uid)=>p.evaluate(id=>JSON.parse(localStorage.getItem('rb-hero-evolution-v1:'+id)),uid);
 try{
  const phone=await connect(a,true,'phone',true),pc=await connect(a,false,'desktop'),other=await connect(b,true,'other');
  assert.equal(rows.get(a).state.progress.wins,2,'old account checkpoint imports');assert.equal(rows.get(a).state.progress.levelCurve,2);assert.equal(rows.get(a).state.progress.xp['pyre-drake'],32,'legacy Champion retains earned form on new curve');assert.equal((await state(pc,a)).wins,2,'fresh signed-in PC restores');
  assert.match(await pc.locator('[data-party-slot="0"]').textContent(),/Champion/);assert.match(await other.locator('[data-party-slot="0"]').textContent(),/Rookie/);assert.equal(rows.get(b).state.progress.wins,0);assert.deepEqual(rows.get(b).state.progress.party,['aqua-wyvern']);
  assert.equal(await phone.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-evolution-v1:guest')).wins),9,'guest save remains separate');
  const entry=await phone.evaluate(()=>['#start','#expOpen','#evoZone'].map(id=>{const el=document.querySelector(id),r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
  assert.deepEqual(entry,[true,true,true],'signed-in entry is usable without scrolling past save status');
  const beforeEntry=canonical(rows.get(a).state.progress);
  await phone.locator('#start').tap();assert.equal(await phone.locator('#evoArena').getAttribute('data-phase'),'battle');
  await phone.locator('#rpgExit').tap();assert.equal(canonical(rows.get(a).state.progress),beforeEntry,'training entry and exit do not overwrite account progress');
  console.log('HERO_SIGNED_IN_ENTRY_PASS restored account, portrait entry visible, no saved progression changed');

  await phone.locator('#evoZone').selectOption('0');await click(phone,'#expOpen');assert.deepEqual(await position(phone),[1,5]);
  await click(phone,'[data-world-move=right]');await click(phone,'#expInteract');await click(phone,'#expExit');await sync(phone);
  assert.equal(rows.get(a).state.expedition.records[0].accepted,true);assert.equal(rows.get(a).state.expedition.records[0].x,2);
  await sync(pc);await pc.locator('#evoZone').selectOption('0');await click(pc,'#expOpen');assert.deepEqual(await position(pc),[2,5]);assert.match(await pc.locator('#expHint').textContent(),/quest is active/);
  offline.add('desktop');await click(pc,'[data-world-move=up]');assert.deepEqual(await position(pc),[2,4]);await click(pc,'#expExit');await pc.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='unavailable');
  await phone.locator('#evoZone').selectOption('0');await click(phone,'#expOpen');await click(phone,'[data-world-move=right]');assert.deepEqual(await position(phone),[3,5]);await click(phone,'#expExit');await sync(phone);
  offline.delete('desktop');await click(pc,'#evoCloudSync');await pc.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='conflict');
  assert.equal(await pc.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-expedition-v1:'+JSON.parse(localStorage.getItem('rich-bizness-auth')).user.id)).records[0].y),4,'unsynced device position retained on conflict');
  pc.once('dialog',d=>d.accept());await click(pc,'#evoCloudRestore');await pc.waitForFunction(()=>document.querySelector('#evoCloud')?.dataset.state==='saved');assert.ok(await pc.locator('#evoCloudBackup').isVisible());
  assert.equal(await pc.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-evolution-device-backup-v1:'+JSON.parse(localStorage.getItem('rich-bizness-auth')).user.id)).checkpoint.expedition.records[0].y),4,'explicit restore keeps a complete device backup');
  const readyDownload=pc.waitForEvent('download');await click(pc,'#evoCloudBackup');const download=await readyDownload;assert.equal(download.suggestedFilename(),'evolution-device-backup.json');const stream=await download.createReadStream();let backup='';for await(const chunk of stream)backup+=chunk.toString();assert.equal(JSON.parse(backup).checkpoint.expedition.records[0].y,4,'backup download is an actual retrievable checkpoint');
  await pc.locator('#evoZone').selectOption('0');await click(pc,'#expOpen');assert.deepEqual(await position(pc),[3,5]);await click(pc,'#expExit');
  await sync(other);assert.equal(rows.get(b).state.progress.wins,0);assert.deepEqual(rows.get(b).state.expedition.records,{});
  // Earn an alternate evolution on the signed-in phone, then restore it on PC.
  for(let win=0;win<2;win++){await phone.locator('#evoZone').selectOption('0');await phone.clock.pauseAt(new Date(await phone.evaluate(()=>Date.now())+2000));await click(phone,'#start');
   for(let turn=0;turn<100&&await phone.locator('#evoArena').getAttribute('data-phase')==='battle';turn++){const [hp,max]=(await phone.locator('#evoAllyValues').textContent()).match(/^(\d+)\/(\d+)/).slice(1).map(Number);const can=async c=>await phone.locator('[data-command="'+c+'"]').count()===1&&await phone.locator('[data-command="'+c+'"]').isEnabled();const action=await can('bind')?'bind':hp<max*.58&&await can('card:mend')?'card:mend':await can('signature')?'signature':'strike';await phone.locator('[data-command="'+action+'"]').dispatchEvent('click');await phone.clock.runFor(1600);}
   assert.equal(await phone.locator('#evoResultTitle').textContent(),'REALM CONQUERED');
   if(win===1){const branch=phone.locator('#evoRewards [data-awaken=pyre-drake]');await branch.dispatchEvent('click');assert.match(await branch.textContent(),/CONFIRM/);await branch.dispatchEvent('click');assert.equal((await state(phone,a)).paths['pyre-drake'],'guardian');}
   await phone.locator('#evoContinue').dispatchEvent('click');await phone.clock.resume();await sync(phone);
  }
  assert.equal(rows.get(a).state.progress.paths['pyre-drake'],'guardian');await sync(pc);await click(pc,'[data-party-slot="2"]');assert.match(await pc.locator('#evoGrowth').textContent(),/Obsidian Warden/);assert.equal((await state(pc,a)).paths['pyre-drake'],'guardian');
  // Camp team formation uses the same account checkpoint (no separate save).
  await phone.locator('#evoZone').selectOption('0');await click(phone,'#expOpen');assert.deepEqual(await position(phone),[3,5]);
  await click(phone,'[data-world-move=left]');await click(phone,'[data-world-move=left]');assert.deepEqual(await position(phone),[1,5]);
  await click(phone,'[data-camp-lead=pyre-drake]');
  await phone.locator('#campPartySlot').selectOption('1');await phone.locator('#campReserveSelect').selectOption('iron-vesper');await click(phone,'#campAssign');assert.equal((await state(phone,a)).party[1],'iron-vesper');
  await phone.locator('#campDeckSlot').selectOption('0');await phone.locator('#campCardSelect').selectOption('drain');await click(phone,'#campEquip');assert.equal((await state(phone,a)).deck[0],'drain');
  await click(phone,'#expExit');await sync(phone);
  await sync(pc);assert.equal((await state(pc,a)).party[0],'pyre-drake');assert.equal((await state(pc,a)).party[1],'iron-vesper');assert.equal((await state(pc,a)).deck[0],'drain');assert.equal((await state(pc,a)).paths['pyre-drake'],'guardian');assert.match(await pc.locator('[data-party-slot="0"]').textContent(),/Obsidian Warden/);
  console.log('HERO_CAMP_FORMATION_ACCOUNT_PASS phone camp lead restored on desktop without altering evolved form');
  // Actual compiled page, not the isolated online module: roster and
  // preview are restored through the signed-in cloud checkpoint on desktop.
  const before=canonical(rows.get(a));
  await click(pc,'#evoTrainedDuel');await pc.locator('#eoCreate').waitFor();
  await pc.waitForFunction(()=>!document.querySelector('#eoCreate')?.disabled);
  assert.equal(await pc.locator('#eoTeam0').inputValue(),'pyre-drake');
  assert.match(await pc.locator('#eoTeam0 option:checked').textContent(),/Obsidian Warden.*Lv/);
  assert.equal(await pc.locator('#eoTeam1').inputValue(),'iron-vesper');
  assert.ok(trainedOps.some(([uid,op])=>uid===a&&op==='trained-health'));
  assert.ok(trainedOps.some(([uid,op])=>uid===a&&op==='trained-resume'));
  assert.equal(await pc.locator('#app').getAttribute('data-gameplay-active'),'true');
  await click(pc,'#eoBack');assert.ok(await pc.locator('#evoCampaign').isVisible());assert.equal(canonical(rows.get(a)),before);
  console.log('HERO_TRAINED_ENTRY_BROWSER_PASS actual compiled Rich ID cloud roster, Guardian name, mode RPC and restored campaign');
  assert.deepEqual(errors,[]);console.log('HERO_EVOLUTION_ACCOUNT_BROWSER_PASS legacy account import, phone expedition actions, PC checkpoint restore, separate owner and guest isolated, offline conflict, downloadable backup and earned Guardian phone-to-PC restore');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
