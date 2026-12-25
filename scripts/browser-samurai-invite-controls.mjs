import assert from 'node:assert/strict';
export async function testSamuraiInviteControls(browser,origin){
 const contexts=[];
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});contexts.push(ctx);const p=await ctx.newPage();
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const stub=`export async function openPixelTransport(action,code,receive,status,signal,stage){
    stage('Requesting an invite code…');
    let kind=window.__inviteMode||'wait';window.__inviteCalls=(window.__inviteCalls||0)+1;
    if(kind==='fail')throw Error('The arena service is unavailable. Try again in a moment.');
    if(kind==='wait'){await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true}));}
    stage('Connecting to the fight server…');status(false);
    return {seat:'host',id:'fixture',code:'A12B34C56DEF',ownerId:'98fa0222-1111-4111-8111-111111111111',source:'private',send:async()=>{},close:async()=>{}};
   }`;
   await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(/samurai-pixel-transport-.*\.js$/.test(u.pathname))return r.fulfill({contentType:'text/javascript',body:stub});return r.continue();});
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
   await click('#quickPrivate');await p.locator('#pixelSchool').selectOption('fire');assert.ok(await p.locator('#samuraiScores').isHidden());
   const create=p.locator('#pixelCreate');await create.tap();await p.waitForFunction(()=>window.__inviteCalls===1);assert.equal(await create.textContent(),'Creating invite…');assert.ok(await create.isDisabled());assert.match(await p.locator('#pixelStatus').textContent(),/Requesting/);
   await step(21000);assert.equal(await create.isDisabled(),false);assert.match(await p.locator('#pixelStatus').textContent(),/Connection timed out/);
   await p.evaluate(()=>window.__inviteMode='fail');await create.tap();await p.locator('#pixelStatus').filter({hasText:'arena service is unavailable'}).waitFor({state:'visible',timeout:5000});assert.match(await p.locator('#pixelStatus').textContent(),/arena service is unavailable/);assert.ok(await create.isEnabled());
   await p.evaluate(()=>window.__inviteMode='wait');await create.tap();await p.locator('#pixelLeave').filter({hasText:'Cancel connection'}).waitFor({state:'visible',timeout:5000});assert.equal(await p.locator('#pixelLeave').textContent(),'Cancel connection');await click('#pixelLeave');assert.ok(await create.isEnabled());assert.equal(await p.locator('#pixelStatus').textContent(),'Match closed.');
   await p.evaluate(()=>window.__inviteMode='ready');await create.tap();await p.waitForFunction(()=>document.querySelector('#pixelCode').value==='A12B34C56DEF');assert.equal(await p.locator('#pixelCode').inputValue(),'A12B34C56DEF');assert.equal(await p.locator('#start').textContent(),'Waiting for opponent');assert.ok(await p.locator('#start').isDisabled());assert.ok(await p.locator('#pixelCopy').isEnabled());
   // A private seat is copyable; assert the actual copy action and payload.
   await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copiedInvite=value;}}}));await p.locator('#pixelCopy').tap();assert.equal(await p.evaluate(()=>window.__copiedInvite),'A12B34C56DEF');assert.match(await p.locator('#pixelStatus').textContent(),/Invite code copied/);
   await click('#pixelLeave');await p.locator('#pixelFighter').selectOption('element:fire');await p.locator('#pixelForgePanel').evaluate(e=>e.open=true);await p.locator('#pixelForgeStyle').selectOption('comet');await p.locator('#pixelForgePalette').selectOption('lime');await p.locator('#pixelForgeForm').selectOption('bare hands');await click('#pixelForgeUse');
   await p.locator('#pixelSkillTree').evaluate(e=>e.open=true);await click('#pixelAllSkills');await p.locator('#pixelSkillSlot').selectOption('0');await click('#pixelSpar');await step(48);
   assert.equal(await p.locator('#mode').inputValue(),'training');assert.ok(await p.locator('#app').evaluate(e=>e.hasAttribute('data-havoc-screen')));assert.equal(await p.locator('#techniqueName').textContent(),'Coal Heart');const canvas=p.locator('#fightCanvas');
   assert.equal(await canvas.getAttribute('data-p1-style'),'comet');assert.equal(await canvas.getAttribute('data-p1-appearance'),'element:fire');assert.equal(await canvas.getAttribute('data-p1-palette'),'lime');assert.equal(await canvas.getAttribute('data-p1-gear'),'bare hands');
   for(const k of ['quick','heavy','low-strike','low-kick','technique','ultimate','awaken','special','dash'])assert.ok(await p.locator('[data-action='+k+']').isVisible(),k);
   await click('#havocPause');await click('#havocExit');await p.locator('#mode').selectOption('match');assert.match(await p.locator('#pixelSkillCount').textContent(),/10\/10/);assert.equal(await p.locator('#pixelSkillSlot').inputValue(),'0');assert.match(await p.locator('#pixelFighter').inputValue(),/^forge:/);
   assert.deepEqual(errors,[]);console.log('SAMURAI_INVITE_CONTROLS_PASS',width,'visible pending, timeout, error, cancel, retry, actual selected custom fighter and powers in CPU practice, private build preserved');
  }
 }finally{await Promise.all(contexts.map(c=>c.close()));}
}
