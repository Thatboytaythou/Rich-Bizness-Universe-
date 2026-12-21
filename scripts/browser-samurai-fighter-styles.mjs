import assert from 'node:assert/strict';
export async function testSamuraiFighterStyles(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas'),fighter=p.locator('#fighterA');
  const x=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await x(1)-await x(2));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const aura=()=>p.locator('#aura1').evaluate(e=>e.style.width);
  const caption=key=>p.locator('[data-action='+key+'] span').textContent();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function tap(action){
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  }
  async function until(label,ms=260){
   for(let t=0;t<ms&&await cue.textContent()!==label;t+=16)await step(16);
   assert.equal(await cue.textContent(),label);
  }
  async function stance(type){
   await p.locator('#accuracyPose').selectOption(type);
   await p.evaluate(()=>{document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});});await step(16);
  }
  async function prep(id){
   await fighter.selectOption(id);await stance('stand');
   await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#reset').click();});
   await step(48);
   const expected={'style:flash':'Flash Fist','style:iron':'Iron Orbit'}[id];
   if(expected)assert.equal(await p.locator('#playerName').textContent(),expected,'Reset labels the fighter actually in the ring');
   await p.keyboard.down('d');
   for(let t=0;t<2100&&(await gap())>20;t+=16)await step(16);
   await p.keyboard.up('d');assert.ok((await gap())<=21);
  }
  async function ironAttack(){
   const a=await p.locator('#stick').boundingBox(),b=await p.locator('[data-action=heavy]').boundingBox();assert.ok(a&&b);
   const thumb={x:a.x+a.width*.88,y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function earnAura(){
   for(const [i,result] of ['High strike hit','2-hit combo','3-hit combo'].entries()){
    await tap('quick');await until(result);assert.equal(await hp(),100-7*(i+1));await step(380);
   }
   assert.equal(await aura(),'42%');
  }
  await prep('style:flash');await tap('quick');await until('High strike hit');
  assert.equal(await caption('low-kick'),'Slip Cut');
  const start=await x(1);await tap('low-kick');await until('Slip Cut · retreat');
  assert.equal(await hp(),85);await step(125);
  assert.ok((await x(1))<start-15,'Flash Fist moves out rather than remaining point-blank');
  await prep('style:flash');await tap('quick');await tap('low-kick');await until('Slip Cut · retreat');
  assert.equal(await hp(),85,'A quick early tap still confirms the style move');
  await prep('original');await tap('quick');await until('High strike hit');assert.equal(await caption('low-kick'),'Low kick');
  await prep('style:iron');await stance('high');await ironAttack();assert.equal(await cue.textContent(),'High kick startup');
  await until('Blocked · chip damage',420);assert.equal(await hp(),95);
  await prep('style:iron');await earnAura();await stance('high');await ironAttack();
  assert.equal(await cue.textContent(),'Iron Break startup');assert.equal(await aura(),'12%');
  await step(240);assert.equal(await hp(),79,'Slow windup leaves time to react');
  await until('Iron Break · guard shattered',190);assert.equal(await hp(),62);
  await prep('style:iron');await earnAura();await stance('duck');await ironAttack();
  await until('Ducked the high attack',420);assert.equal(await hp(),79);assert.equal(await aura(),'12%','Ducking can waste the attacker’s Aura');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rb-samurai-pixel-roster-v1')),null,'Presets do not modify saved fighters');
  console.log('Samurai style PASS: Flash Fist confirm and retreat, Iron Orbit guarded target, slow windup, no-Aura fallback, and duck.');
 }finally{await p.close();}
}
