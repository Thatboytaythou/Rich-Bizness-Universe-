import assert from 'node:assert/strict';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
import {CAREER_KEY,newCareer} from '../apps/web/src/pages/games/samurai-career.ts';
import {CAREER_CLOUD_KEY} from '../apps/web/src/pages/games/samurai-career-cloud.ts';
import {validSchoolLoadout} from '../apps/web/src/pages/games/samurai-loadouts.ts';
const fixture='https://rb-browser-fixture.invalid',a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
export async function testSamuraiAccountLoadouts(browser,origin){
 const contexts=[],rows=new Map(),careerRows=new Map(),errors=[],calls=[];let fail=false,hold=null;
 async function connect(uid,phone){
  const ctx=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:768},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'});contexts.push(ctx);
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.Zml4dHVyZQ';
  // Seed the initial signed-in document only; an identity reload must not restore this fixture session.
   await page.addInitScript(({user,token,exp})=>{if(sessionStorage.getItem('rb-loadout-fixture-seeded'))return;sessionStorage.setItem('rb-loadout-fixture-seeded','yes');localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600}));},{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method();
   if(u.origin===origin)return route.continue();if(u.origin!==fixture)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(method==='OPTIONS')return reply({});
   if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(fn==='rb_samurai_career_sync'){const args=req.postDataJSON();assert.equal(args.p_owner,uid);assert.equal(args.p_action,'read');const row=careerRows.get(uid)??{state:newCareer(),revision:0};return reply({owner:uid,...row,accepted:true,reason:''});}if(fn==='profiles')return reply({id:uid,username:'fixture',display_name:'Fixture'});
   if(fn!=='rb_samurai_account_loadouts'){if(method!=='GET')errors.push('Unexpected write '+fn);return reply([]);}
   assert.equal(req.headers().authorization,'Bearer '+token);
   if(method==='POST'){
    const v=req.postDataJSON();assert.equal(v.user_id,uid);assert.ok(validSchoolLoadout(v.mode,v));assert.equal(u.searchParams.get('on_conflict'),'user_id,mode,school');
    calls.push([uid,'save',v.mode,v.school]);if(fail){fail=false;return reply({message:'fixture offline'},503);}
    rows.set([uid,v.mode,v.school].join(':'),v);return reply(v);
   }
   assert.equal(method,'GET');assert.equal(u.searchParams.get('user_id'),'eq.'+uid);
   const mode=u.searchParams.get('mode').slice(3),school=u.searchParams.get('school').slice(3);calls.push([uid,'load',mode,school]);
   if(hold)await hold;const row=rows.get([uid,mode,school].join(':'));return reply(row?[row]:[]);
  });
  await page.goto(origin+'/rich-samurais-son-ninja.html');await page.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted');
  assert.equal(await page.locator('#app').getAttribute('data-rb-game-auth'),'account');return page;
 }
 const click=(p,id)=>p.locator(id).evaluate(e=>e.click()),choose=async(p,mode,school)=>{if(mode==='havoc'){await click(p,'#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});}else await p.locator('#mode').selectOption(mode==='private'?'match':mode);await p.locator(mode==='private'?'#pixelSchool':'#discipline').selectOption(school);await p.locator(mode==='private'?'#pixelSkillTree':'#disciplineBranch').evaluate(e=>e.open=true);};
 const status=(p,kind,pattern)=>p.waitForFunction(({kind,pattern})=>new RegExp(pattern).test(document.querySelector('#'+kind+'AccountStatus').textContent),{kind,pattern},{timeout:8000});
 try{
  const phone=await connect(a,true),pc=await connect(a,false),other=await connect(b,true);
  await choose(phone,'havoc','fire');await click(phone,'#masterHavocSkills');await phone.locator('#activeSkillSlot').selectOption('9');
  await phone.locator('#soloAccountSave').tap();await status(phone,'solo','Saved Fire to Rich ID');
  await choose(pc,'havoc','fire');await pc.locator('#soloAccountLoad').click();await status(pc,'solo','Loaded Fire from Rich ID');
  assert.equal(await pc.locator('#activeSkillSlot').inputValue(),'9');assert.match(await pc.locator('#disciplinePoints').textContent(),/10\/10/);
  assert.equal(await pc.evaluate(()=>localStorage.getItem('rb-samurai-elemental-loadouts-v1')),null,'No device save overwritten');
  await click(pc,'#start');assert.equal(await pc.locator('#techniqueName').textContent(),activeSkill('fire',1023,9).name);assert.ok(await pc.locator('#soloAccountLoad').isDisabled());
  await click(pc,'#havocPause');await click(pc,'#havocExit');
  await choose(other,'havoc','fire');await click(other,'#soloAccountLoad');await status(other,'solo','No Rich ID build');assert.match(await other.locator('#disciplinePoints').textContent(),/0\/10/);
  await choose(phone,'private','water');await click(phone,'#pixelAllSkills');await phone.locator('#pixelSkillSlot').selectOption('4');await click(phone,'#privateAccountSave');await status(phone,'private','Saved Water to Rich ID');
  await choose(pc,'private','water');await click(pc,'#privateAccountLoad');await status(pc,'private','Loaded Water from Rich ID');assert.equal(await pc.locator('#pixelSkillSlot').inputValue(),'4');
  await click(pc,'#pixelClearSkills');fail=true;await click(pc,'#privateAccountSave');await status(pc,'private','unavailable');assert.match(await pc.locator('#pixelSkillCount').textContent(),/0\/10/);
  await click(pc,'#privateAccountSave');await status(pc,'private','Saved Water');await click(phone,'#privateAccountLoad');await status(phone,'private','Loaded Water');assert.match(await phone.locator('#pixelSkillCount').textContent(),/0\/10/);
  let release;hold=new Promise(resolve=>release=resolve);await click(phone,'#privateAccountLoad');await status(phone,'private','Loading');await phone.locator('#pixelSchool').selectOption('earth');release();hold=null;await phone.waitForFunction(()=>!document.querySelector('#privateAccountLoad').disabled);
  assert.equal(await phone.locator('#pixelSchool').inputValue(),'earth');assert.match(await phone.locator('#pixelSkillCount').textContent(),/0\/10/);
  // A real auth-store cross-tab notification must exit the old career and
  // never award its active round or let its controls modify the next identity.
  const accountKey=CAREER_CLOUD_KEY+':'+a,guestKey=CAREER_KEY+':guest';
  careerRows.set(a,{state:{version:1,focus:'fire',schools:{fire:{battles:10,skills:0,slot:-1}}},revision:10});
  await phone.locator('#mode').selectOption('solo');
  await phone.evaluate(({accountKey,guestKey})=>{
   localStorage.removeItem(accountKey);
   localStorage.removeItem(guestKey);
  },{accountKey,guestKey});
  await click(phone,'#havocLoadout');await phone.locator('#discipline').selectOption('fire');await phone.waitForFunction(()=>document.querySelector('#disciplinePoints').textContent.includes('1 available'));await click(phone,'#quickHavoc');
  assert.ok(await phone.locator('#quickLearnEquip').isVisible());
  assert.ok(await phone.locator('#quickLearnEquip').isEnabled());
  assert.equal(await phone.locator('#app').getAttribute('data-gameplay-active'),'true');
  await phone.evaluate(()=>{
   const stale=document.querySelector('#quickLearnEquip');
   // The standalone auth boundary hides the old root and disposes it before reloading.
   // Attempt the old action in that document AFTER its registered cleanup.
   window.addEventListener('pagehide',()=>{
    const root=document.querySelector('#app');
    stale.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    sessionStorage.setItem('rb-loadout-stale-click',JSON.stringify({inert:root.inert,hidden:root.hidden,active:root.dataset.gameplayActive}));
   },{once:true});
   localStorage.removeItem('rich-bizness-auth');
   const c=new BroadcastChannel('rich-bizness-auth');c.postMessage({event:'SIGNED_OUT',session:null});c.close();
  });
  await phone.waitForFunction(()=>{const app=document.querySelector('#app'),mode=document.querySelector('#mode');return app?.dataset.rbGameEntry==='mounted'&&app.dataset.rbGameAuth==='guest'&&app.dataset.gameplayActive==='false'&&!app.hidden&&!app.inert&&!app.hasAttribute('data-havoc-screen')&&mode&&!mode.disabled&&mode.getBoundingClientRect().width>0;},null,{timeout:15000});
  assert.ok(await phone.locator('#mode').isVisible());
  assert.deepEqual(await phone.evaluate(()=>JSON.parse(sessionStorage.getItem('rb-loadout-stale-click'))),{inert:true,hidden:true,active:'false'});
  assert.equal(await phone.evaluate(()=>localStorage.getItem('rich-bizness-auth')),null);
  const career=await phone.evaluate(({accountKey,guestKey})=>({account:JSON.parse(localStorage.getItem(accountKey)),guest:localStorage.getItem(guestKey)}),{accountKey,guestKey});
  assert.deepEqual(career.account.base.schools.fire,{battles:10,skills:0,slot:-1});assert.equal(career.guest,null);
  await click(phone,'#havocLoadout');await phone.locator('#discipline').selectOption('fire');
  assert.match(await phone.locator('#disciplinePoints').textContent(),/0\/10 · 0 available/);
  console.log('SAMURAI_CAREER_SCOPE_PASS auth change stops active fight and prevents stale skill writes');
  assert.equal(errors.length,0,errors.join(';'));assert.ok(calls.some(c=>c[0]===b&&c[1]==='load'));console.log('SAMURAI_ACCOUNT_BROWSER_PASS phone→PC same account, actual equipped art at fight start, private loadout, owner isolation, empty reset, lost request and stale school response');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
