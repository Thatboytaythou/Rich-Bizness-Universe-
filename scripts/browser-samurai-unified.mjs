import assert from 'node:assert/strict';
export async function testSamuraiUnified(ctx,origin){
for(const width of [390,320]){
 const height=width===390?844:568;
 const p=await ctx.newPage();
 try{await p.setViewportSize({width,height});
 const modeNames={solo:'PIXEL ARENA',local:'LOCAL VERSUS',training:'PRACTICE LAB',chaos:'CHAOS RUN',rush:'BOSS RUSH',ascendant:'ASCENDANT DUEL'};
 for(const [mode,name] of Object.entries(modeNames)){
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#mode').waitFor({state:'attached'});await p.locator('#mode').selectOption(mode);
  if(['training','chaos','rush','ascendant'].includes(mode))await p.locator('#discipline').selectOption('fire');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
  await p.locator('#start').tap();await p.clock.runFor(48);
  assert.equal(await p.locator('#battleName').textContent(),name);
  assert.ok(await p.locator('.rs-side').isHidden());
  const layout=await p.evaluate(()=>{const ar=document.querySelector('#arena'),stage=ar.querySelector('.rs-stage').getBoundingClientRect();const arr=[document.querySelector('#stick'),...ar.querySelectorAll('[data-action]:not([hidden])')].map(e=>{const r=e.getBoundingClientRect();return {id:e.id||e.dataset.action,x:r.x,y:r.y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}});return {arr,h:stage.height,view:{w:innerWidth,h:innerHeight}}});
  assert.ok(layout.h>=125,JSON.stringify(layout));
  for(const c of layout.arr)assert.ok(c.w>=44&&c.h>=44&&c.x>=0&&c.y>=0&&c.x+c.w<=width&&c.y+c.h<=height&&c.hit,JSON.stringify(c));
  if(mode==='training'){
   await p.locator('#havocPause').tap();await p.locator('#battleSetup').tap();
   assert.ok(await p.locator('#practiceLab').isVisible());
   await p.locator('#sparring').uncheck();await p.locator('#fillAura').tap();
   await p.locator('#battleSetupBack').tap();await p.locator('#havocResume').tap();
   assert.equal(await p.locator('#aura1').evaluate(e=>e.style.width),'100%');
   await p.locator('[data-action=awaken]').tap();
   assert.match(await p.locator('#fightCue').textContent(),/Inferno Form/);
   assert.equal(await p.locator('#aura1').evaluate(e=>e.style.width),'40%');
   assert.equal(await p.locator('#timer').textContent(),'∞');
   // Actual practice attack: wait for awakening startup, approach the stationary
   // rival, link a low strike into Flashpoint and observe health decrease.
   await p.clock.runFor(300);
   const board=p.locator('#fightCanvas'),health=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
   const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
   await p.keyboard.down('d');for(let t=0;t<2300&&(await gap())>22;t+=16)await p.clock.runFor(16);await p.keyboard.up('d');
   assert.ok(await gap()<=23);
   await p.locator('[data-action=low-strike]').tap();
   for(let t=0;t<240&&await health()===100;t+=16)await p.clock.runFor(16);
   const before=await health();assert.ok(before<100);
   assert.match(await p.locator('#battleHint').textContent(),/LINK NOW/);
   await p.locator('[data-action=technique]').tap();
   for(let t=0;t<500&&await health()===before;t+=16)await p.clock.runFor(16);
   assert.ok(await health()<before,'Actual linked Flashpoint deals damage in Training');
  }
  await p.locator('#havocPause').tap();
  const time=await p.locator('#timer').textContent(), x=await p.locator('#fightCanvas').getAttribute('data-p1-x');
  await p.clock.runFor(2800);assert.equal(await p.locator('#timer').textContent(),time);assert.equal(await p.locator('#fightCanvas').getAttribute('data-p1-x'),x);
  await p.locator('#havocResume').tap();assert.ok(await p.locator('#havocBattleMenu').isHidden());
  await p.locator('#havocPause').tap();await p.locator('#havocExit').tap();assert.ok(await p.locator('#mode').isVisible());
  console.log('PASS',width,mode,layout.arr.length,'targets',layout.h,'stage');
  await p.clock.resume();
 }
 await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor();
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
 await p.evaluate(()=>{window.requestAnimationFrame=()=>0;});
 await p.locator('#quickHavoc').tap();
 assert.equal(await p.locator('#timer').textContent(),'150');
 for(let i=1;i<=3;i++){
  assert.equal(await p.locator('#seriesScore').textContent(),'R'+i+'/3 · 0–0');
  await p.clock.runFor(150000);
  if(i<3){assert.equal(await p.locator('#start').textContent(),'Next round');await p.locator('#start').tap();assert.equal(await p.locator('#timer').textContent(),'150');}
 }
 assert.equal(await p.locator('#havocBattleTitle').textContent(),'Draw');
 await p.locator('#battleSetup').tap();await p.locator('#discipline').selectOption('air');await p.locator('#battleSetupBack').tap();await p.locator('#havocRematch').tap();
 assert.equal(await p.locator('#techniqueName').textContent(),'Gale Step');assert.equal(await p.locator('#timer').textContent(),'150');
 await p.locator('#havocPause').tap();await p.locator('#battleSetup').tap();
 assert.ok(await p.locator('#discipline').isDisabled(),'Cannot swap powers during a live match');
 await p.locator('#battleChangeBuild').tap();
 assert.ok(await p.locator('#discipline').isEnabled());
 await p.locator('#discipline').selectOption('summoner');await p.locator('#battleSetupBack').tap();await p.locator('#havocRematch').tap();
 assert.equal(await p.locator('#techniqueName').textContent(),'Wisp Screen');
 console.log('PASS',width,'Havoc 3 rounds and in-arena school change');
 }finally{await p.close();}
}
}
