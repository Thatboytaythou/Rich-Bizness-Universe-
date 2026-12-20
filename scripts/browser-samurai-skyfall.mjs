import assert from 'node:assert/strict';
export async function testSamuraiSkyfall(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideComboDrill').tap();
  assert.equal(await p.locator('#mode').inputValue(),'training');
  assert.equal(await p.locator('#bossDrill').inputValue(),'combo');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cue=p.locator('#fightCue'),canvas=p.locator('#fightCanvas');
  const attr=async name=>Number(await canvas.getAttribute('data-'+name));
  const gap=async()=>Math.abs(await attr('p1-x')-await attr('p2-x'));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const tap=async action=>{
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  };
  async function until(label,ms){
   for(let t=0;t<ms;t+=16){if(await cue.textContent()===label)return;await step(16);}
   assert.equal(await cue.textContent(),label);
  }
  async function prepare(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let i=0;i<90&&(await gap())>22;i++)await step(16);
   await p.keyboard.up('d');assert.ok(await gap()<=24);
  }
  async function launch(){
   await tap('low-strike');await until('Low strike hit',180);
   await tap('heavy');await until('Launch · follow with High Strike',230);
   assert.ok((await attr('p2-y'))>0);
   await tap('quick');await until('Air strike · High Kick for Skyfall',230);
   assert.equal(await hp(),'74');
  }
  await prepare();await launch();await tap('heavy');await until('Skyfall · 4 hits',220);
  assert.equal(await hp(),'60','Fourth hit is an actual 14-damage finisher');
  const air=await attr('p2-y');assert.ok(air>0,'Finisher contacts the airborne rival');
  await step(160);assert.equal(await attr('p2-y'),0,'Skyfall brings the rival down');
  await prepare();await launch();await step(360);await tap('heavy');
  assert.doesNotMatch(await cue.textContent(),/Skyfall startup/,'An expired chain cannot activate the finisher');
  await prepare();await tap('heavy');assert.equal(await cue.textContent(),'High kick startup','An unearned kick does not become a finisher');
  assert.equal(await p.evaluate(()=>localStorage.getItem('rb-rich-samurai-best')),null);
  console.log('Samurai Skyfall PASS: four real touch hits, downward finish, timeout, no raw finisher or ranked record.');
 }finally{await p.close();}
}
