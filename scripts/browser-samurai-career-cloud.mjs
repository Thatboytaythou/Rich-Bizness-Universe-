import assert from 'node:assert/strict';
import {newCareer,completeCareerBattle,careerSchool,learnCareerSkill,equipCareerSkill} from '../apps/web/src/pages/games/samurai-career.ts';
const fixture='https://rb-browser-fixture.invalid',a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
export async function testSamuraiCareerCloudBrowser(browser,origin){
 const contexts=[],rows=new Map([[a,{state:{version:1,focus:'fire',schools:{fire:{battles:9,skills:0,slot:-1}}},revision:9}]]),events=new Set(),errors=[];
 let dropReply=true;
 async function connect(uid,mobile){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});contexts.push(ctx);
  const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const user={id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}},exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:uid,role:'authenticated',exp}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.fixture';
  await p.addInitScript(({user,token,exp})=>localStorage.setItem('rich-bizness-auth',JSON.stringify({user,access_token:token,token_type:'bearer',refresh_token:'offline-fixture',expires_at:exp,expires_in:3600})),{user,token,exp});
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===origin)return route.continue();if(u.origin!==fixture)return route.abort();
   const reply=(json,status=200)=>route.fulfill({json,status,headers:{'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
   if(req.method()==='OPTIONS')return reply({});if(u.pathname==='/auth/v1/user')return reply(user);
   const fn=u.pathname.split('/').pop();if(fn==='profiles')return reply({id:uid,username:'fixture',display_name:'Fixture'});
   if(fn!=='rb_samurai_career_sync'){if(req.method()!=='GET')errors.push('unexpected write '+fn);return reply([]);}
   const q=req.postDataJSON();assert.equal(q.p_owner,uid);assert.equal(req.headers().authorization,'Bearer '+token);
   const row=rows.get(uid)??{state:newCareer(),revision:0};rows.set(uid,row);let accepted=true;
   if(q.p_action!=='read'&&!events.has(uid+q.p_event_id)){
    accepted=q.p_action==='battle'?completeCareerBattle(row.state,q.p_school):q.p_action==='learn'?learnCareerSkill(row.state,q.p_school,q.p_node):equipCareerSkill(row.state,q.p_school,q.p_node);
    if(accepted){events.add(uid+q.p_event_id);row.revision++;}
    if(dropReply&&q.p_action==='battle'){dropReply=false;return reply({message:'lost reply after commit'},503);}
   }
   return reply({owner:uid,...row,accepted,reason:accepted?'':'Conflict'});
  });
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted');
  await p.locator('#havocLoadout').evaluate(e=>e.click());await p.locator('#discipline').selectOption('fire');
  await p.waitForFunction(()=>document.querySelector('#careerCloudStatus').textContent.includes('synced'));
  return p;
 }
 const click=(p,id)=>p.locator(id).evaluate(e=>e.click());
 try{
  const phone=await connect(a,true),pc=await connect(a,false),other=await connect(b,true);
  assert.match(await phone.locator('#careerProgress').textContent(),/9 completed battles/);assert.match(await other.locator('#careerProgress').textContent(),/0 completed battles/);
  await phone.clock.install();await phone.clock.pauseAt(await phone.evaluate(()=>Date.now()+1000));const step=phone.clock.runFor.bind(phone.clock);
  await phone.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});await step(48);await phone.locator('[data-action=special]').tap({force:true});await step(760);
  assert.ok(Number(await phone.locator('#p2Life').evaluate(e=>parseFloat(e.style.width)))<100);
  for(let i=0;i<160&&!(await phone.locator('#havocBattleMenu').isVisible());i++)await step(1000);
  assert.ok(await phone.locator('#havocBattleMenu').isVisible());await phone.clock.resume();await phone.waitForFunction(()=>document.querySelector('#careerCloudStatus').textContent.includes('waiting to sync'));
  assert.equal(careerSchool(rows.get(a).state,'fire').battles,10);await click(phone,'#havocExit');
  await click(phone,'#careerSync');await phone.waitForFunction(()=>document.querySelector('#careerCloudStatus').textContent.includes('synced'));
  assert.equal(careerSchool(rows.get(a).state,'fire').battles,10,'Retry after lost response cannot duplicate battle');
  await click(pc,'#careerSync');await pc.waitForFunction(()=>document.querySelector('#disciplinePoints').textContent.includes('1 available'));
  assert.match(await pc.locator('#careerProgress').textContent(),/10 completed battles/);
  await click(pc,'#quickHavoc');await pc.locator('#skillDeckOpen').click();await pc.locator('#skillDeckTree').click();await pc.locator('[data-career-node="0"]').click();
  await pc.waitForFunction(()=>document.querySelector('#careerCloudStatus').textContent.includes('synced'));
  assert.equal(careerSchool(rows.get(a).state,'fire').skills,1);
  await click(phone,'#careerSync');await phone.waitForFunction(()=>document.querySelector('#disciplinePoints').textContent.includes('1/10 · 0 available'));
  assert.equal(await phone.locator('#activeSkillSlot').inputValue(),'0');
  await click(other,'#careerSync');await other.waitForFunction(()=>document.querySelector('#careerCloudStatus').textContent.includes('synced'));assert.match(await other.locator('#disciplinePoints').textContent(),/0\/10 · 0 available/);
  assert.deepEqual(errors,[]);console.log('SAMURAI_CAREER_CROSS_DEVICE_PASS actual phone tenth battle, lost response retry, PC learns, phone receives earned equipment, separate Rich ID isolated');
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
