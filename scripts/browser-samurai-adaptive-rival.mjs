import assert from 'node:assert/strict';
export async function testAdaptiveRival(ctx,origin,{screenshots}={}){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  const step=p.clock.runFor.bind(p.clock),read=p.locator('#roundRead'),board=p.locator('#fightCanvas');
  const hp=()=>p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow').then(Number);
  const state=()=>read.textContent();
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#havocLoadout').click();const trial=document.querySelector('#havocTrial');if(!trial.checked)trial.click();document.querySelector('#fighterA').value='original';document.querySelector('#fighterB').value='rival';document.querySelector('#quickHavoc').click();});
  await step(48);
  const button=p.locator('[data-action=guard]');
  const tap=async()=>{const b=await button.boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
  const seek=async(pattern,low,max=18000)=>{
   if(low)await p.keyboard.down('s');
   try{
    for(let t=0;t<max;t+=32){
     if(pattern.test(await state()))return true;
     if(t%352===0)await tap();
     await step(32);
    }
    return pattern.test(await state());
   }finally{if(low)await p.keyboard.up('s');}
  };
  assert.ok(await seek(/Rival reads high guard/ ,false),'rival learns actual high guard: '+await state());
  assert.equal(await read.getAttribute('data-read'),'low');
  const before=await hp();
  if(screenshots)await p.screenshot({path:screenshots+'/adapt-high-read.png'});
  // Maintain the learned mistake. An actual sweep should hit, not a label-only change.
  await tap();await step(240);await tap();await step(210);
  assert.ok(await hp()<before,'learned low sweep hits maintained high guard');
  if(screenshots)await p.screenshot({path:screenshots+'/adapt-sweep-contact.png'});
  await p.clock.runFor(350);
  assert.ok(await seek(/Rival reads low guard/,true),'rival changes selected tactic after the human switches: '+await state());
  assert.equal(await read.getAttribute('data-read'),'high');
  if(screenshots)await p.screenshot({path:screenshots+'/adapt-low-read.png'});
  const prior=await hp();await step(250);
  assert.equal(await board.getAttribute('data-p2-pose'),'wind','high counter is an actual attack animation');
  await step(300);assert.ok(await hp()<=prior);
  // Fresh fight forgets prior habit. No immediate learned reaction.
  await p.locator('#reset').evaluate(e=>e.click());await step(1000);
  assert.doesNotMatch(await state(),/Rival reads (high|low) guard/);
  console.log('HAVOC_ADAPTIVE_BROWSER_PASS: real high guard habit, low sweep damage, changed low guard habit, high strike windup, fresh-round reset');
 }finally{await p.close();}
}

export async function testAdaptiveStyles(ctx,origin){
 for(const [id,label] of [['style:flash','Flash Fist'],['style:iron','Iron Orbit'],['style:comet','Comet Step']]){
  const p=await ctx.newPage();try{await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  await p.evaluate(id=>{Math.random=()=>.5;document.querySelector('#havocLoadout').click();const t=document.querySelector('#havocTrial');if(!t.checked)t.click();document.querySelector('#fighterB').value=id;document.querySelector('#quickHavoc').click();},id);
  let found=false;const read=p.locator('#roundRead'),board=p.locator('#fightCanvas');for(let i=0;i<400;i++){
   if((await read.textContent()).startsWith(label+' ·')){found=true;break;}await p.clock.runFor(32);
  }
  assert.ok(found,label+' own authored tell');let wind='';for(let i=0;i<25;i++){await p.clock.runFor(32);const v=await board.getAttribute('data-p2-wind');if(v){wind=v;break;}}
  assert.ok(wind,label+' actual attack');console.log('ADAPTIVE_STYLE_BROWSER_PASS',id,wind);}finally{await p.close();}
 }
}
