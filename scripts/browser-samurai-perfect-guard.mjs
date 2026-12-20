import assert from 'node:assert/strict';

export async function testSamuraiPerfectGuard(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();
  await p.locator('#guideGuardDrill').tap();
  assert.equal(await p.locator('#mode').inputValue(),'training');
  assert.equal(await p.locator('#bossDrill').inputValue(),'guard');
  assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const cue=p.locator('#fightCue'),read=p.locator('#roundRead'),board=p.locator('#fightCanvas');
  const p1=()=>p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow');
  const p2=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  const sid=async(action)=>{
   const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  };
  const advance=p.clock.runFor.bind(p.clock);
  async function until(readValue,expected,ms){
   for(let t=0;t<ms;t+=16){if(await readValue()===expected)return;await advance(16);}
   assert.equal(await readValue(),expected,await cue.textContent());
  }
  const state=()=>read.getAttribute('data-read'),pose=()=>board.getAttribute('data-p2-pose');
  async function high(){
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await advance(48);await p.keyboard.down('d');
   await until(state,'high',1800);
   for(let t=0;t<160&&(await gap())>25;t+=16)await advance(16);
   await p.keyboard.up('d');
   assert.ok((await gap())<=32,'Guard test starts inside counter range');
   await until(pose,'wind',450);
  }
  await high();
  await advance(144);await sid('guard');
  await until(()=>cue.textContent(),'Perfect guard · +12 Aura',160);
  assert.equal(await p1(),'100','Perfect Guard removes chip damage');
  assert.equal(await state(),'punish');
  await sid('quick');await until(()=>cue.textContent(),'Guard counter · +4 damage',200);
  assert.equal(await p2(),'89','Timed counter adds four damage on top of High Strike');
  await until(state,'low',1600);
  await until(pose,'wind',450);
  await advance(112);await p.keyboard.down('s');await advance(16);await sid('guard');await p.keyboard.up('s');
  await until(()=>cue.textContent(),'Perfect guard · +12 Aura',160);
  assert.equal(await p1(),'100','Crouch and Guard correctly counters a sweep');
  await high();
  await sid('guard');await until(()=>cue.textContent(),'Blocked · chip damage',300);
  assert.equal(await p1(),'95','Early guard still blocks normally, without a free perfect counter');
  console.log('Samurai Perfect Guard Browser PASS: high and low touch guards, zero chip, one counter and early-block distinction.');
 }finally{await p.close();}
}
