import assert from 'node:assert/strict';
export async function testSamuraiFootworkCounter(ctx,origin,artifacts){
 const p=await ctx.newPage();try{
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideGuardDrill').tap();await p.locator('#discipline').selectOption('fire');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas'),read=p.locator('#roundRead');
  const h1=()=>p.getByRole('meter',{name:'Rich Ninja health'}).getAttribute('aria-valuenow').then(Number),h2=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const tap=kind=>p.locator('[data-action='+kind+']').tap();
  await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();document.querySelector('#reset').click();});await step(48);await p.keyboard.down('d');
  for(let i=0;i<120;i++){if(await read.getAttribute('data-read')==='high')break;await step(16);}
  for(let i=0;i<10;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X)<=25))break;await step(16);}await p.keyboard.up('d');
  for(let i=0;i<40;i++){if(await board.getAttribute('data-p2-pose')==='wind')break;await step(16);}
  assert.equal(await board.getAttribute('data-p2-pose'),'wind');
  await step(80);await p.keyboard.down('a');await tap('dash');await p.keyboard.up('a');
  for(let i=0;i<24;i++){if(await board.getAttribute('data-p1-backstep')==='true')break;await step(16);}
  assert.equal(await board.getAttribute('data-p1-backstep'),'true','Timed away dash earned real counter');
  assert.equal(await h1(),100);assert.equal(await p.locator('[data-action=quick] span').textContent(),'Return Strike');
  if(artifacts)await p.screenshot({path:artifacts+'/Backstep.png'});
  const before=await h2();await tap('quick');for(let i=0;i<30&&(await h2())===before;i++)await step(16);
  assert.equal(before-await h2(),11);assert.equal(await board.getAttribute('data-p1-backstep'),'false');
  if(artifacts)await p.screenshot({path:artifacts+'/Return-Strike.png'});
  console.log('PRECISION_FOOTWORK_BROWSER_PASS actual guard-drill enemy miss, no damage, 11 damage return strike and one-use.');
 }finally{await p.close();}
}
