import assert from 'node:assert/strict';
export async function testSamuraiAscendant(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const play=p.locator('#app'),skills=p.locator('#disciplinePoints'),tree=p.locator('#disciplineBranch'),select=p.locator('#discipline');
  const rival=async()=>Number(await p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow'));
  const health=async()=>Number(await p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow'));
  const cue=p.locator('#fightCue'),arena=p.locator('#fightCanvas'),gap=async()=>Math.abs(Number(await arena.getAttribute('data-p1-x'))-Number(await arena.getAttribute('data-p2-x')));
  const saved=await p.evaluate(()=>[localStorage.getItem('rb-rich-samurai-best'),localStorage.getItem('rb-samurai-rush-best'),localStorage.getItem('rb-samurai-chaos-best-wave')]);
  await p.locator('#samuraiGuideOpen').tap();
  await p.locator('[data-guide-mode="ascendant"]').tap();
  assert.equal(await p.locator('#mode').inputValue(),'ascendant');
  assert.equal(await play.getAttribute('data-gameplay-active'),'false');
  assert.equal(await select.locator('option').count(),9,'Eight schools plus classic Aura');
  await select.selectOption('fire');await tree.locator('summary').tap();
  for(const n of [0,1,3]){
   await tree.locator('[data-skill="'+n+'"]').tap();
   await p.locator('#learnSkill').tap();
  }
  assert.match(await skills.textContent(),/3\/10 · 0 available/);
  await tree.locator('[data-skill="2"]').tap();assert.ok(await p.locator('#learnSkill').isDisabled());
  await tree.locator('summary').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function wait(pred,ms,label){
   for(let t=0;t<ms;t+=16){if(await pred())return;await step(16);}
   assert.ok(await pred(),label+' '+(await cue.textContent())+' gap '+await gap()+' health '+await rival());
  }
  await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#start').click();});
  await step(48);
  assert.equal(await p.locator('#aura1').evaluate(e=>e.style.width),'75%');
  assert.match(await skills.textContent(),/3\/10 · 0 available/);
  assert.ok(await select.isDisabled());
  await p.keyboard.down('d');await wait(async()=>await gap()<=38,1150,'close in for Cinder Rush');await p.keyboard.up('d');
  await tap('special');await wait(async()=>await rival()<90,540,'Fire skill hits in the duel');
  await step(165);
  await p.keyboard.down('d');await wait(async()=>await gap()<=23,780,'close the distance after cast');await p.keyboard.up('d');
  await tap('low-strike');await step(132);
  await tap('heavy');
  const mark=p.locator('#bossMark');
  await wait(async()=>await mark.getAttribute('data-eclipse')==='true',1850,'A real combo pushes the Master below half health');
  assert.ok(await rival()<=50);assert.ok(await mark.isVisible());assert.match(await p.locator('#mapTitle').textContent(),/ECLIPSE GATE/);
  const before=await health();
  // The launcher still has its normal recovery at the start of Phase II.
  await step(480);await tap('flight');
  assert.equal(await cue.textContent(),'Air step','Flight must trigger before the warned floor hit');
  await wait(async()=>/Eclipse Surge evaded/.test(await cue.textContent()),450,'Flight avoids actual Eclipse Surge contact');
  assert.equal(await health(),before);assert.ok(await mark.isHidden());
  await wait(async()=>await play.getAttribute('data-gameplay-active')==='false',24000,'Unranked duel completes');
  assert.match(await p.locator('#log').textContent(),/No score or XP awarded/);
  assert.deepEqual(await p.evaluate(()=>[localStorage.getItem('rb-rich-samurai-best'),localStorage.getItem('rb-samurai-rush-best'),localStorage.getItem('rb-samurai-chaos-best-wave')]),saved);
  console.log('Samurai Ascendant Browser PASS: three-point Fire loadout, actual phase change, evasive flight and no ranked record.');
 }finally{await p.close();}
}
