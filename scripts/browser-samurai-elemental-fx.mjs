import assert from 'node:assert/strict';
// Play the actual signature casts, rather than injecting synthetic FX.
// Run with a mobile portrait viewport and offline browser fixture.
export async function testSamuraiElementalFx(ctx,origin){
 for(const reduced of [false,true]){
  const page=await ctx.newPage(),board=page.locator('#fightCanvas'),frames=new Set(),errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  const hp=()=>page.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const read=()=>board.evaluate(c=>({width:c.width,height:c.height,cameraWidth:Number(c.dataset.cameraWidth),raster:Number(c.dataset.rasterScale),p1:Number(c.dataset.p1X),p2:Number(c.dataset.p2X),fx:c.dataset.elementFx,png:c.toDataURL()}));
  try{
   await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
   for(const school of ['earth','water','air','fire','light','dark','necromancer','summoner']){
    await page.goto(origin+'/rich-samurais-son-ninja.html');await page.locator('#quickHavoc').waitFor({state:'attached'});
    await page.locator('#havocLoadout').tap();await page.locator('#discipline').selectOption(school);
    await page.clock.install();await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));const step=page.clock.runFor.bind(page.clock);
    await page.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();document.querySelector('#quickHavoc').click();});await step(48);
    const prior=await read();assert.equal(prior.raster,2);assert.equal(prior.width,prior.cameraWidth*2);assert.ok(prior.height<=960,'Bounded portrait raster');
    await page.keyboard.down('d');
    for(let t=0;t<550;t+=16){const v=await read();if(Math.abs(v.p1-v.p2)<=24)break;await step(16);}await page.keyboard.up('d');
    const before=await hp();await page.locator('[data-action=special]').tap({force:true});
    assert.equal(await hp(),before,'Power cannot hit on input');
    await step(64);const initial=await read();assert.ok(initial.fx.includes(school),'Active discipline FX rendered');assert.notEqual(initial.png,prior.png);
    let impact=null;
    for(let t=0;t<1200;t+=16){await step(16);if(await hp()<before){impact=await read();break;}}
    assert.ok(impact,school+' deals real delayed contact damage');assert.notEqual(initial.png,impact.png,'Actual cast and contact frames differ');frames.add(impact.png);
    console.log('FX_BROWSER_PASS',school,'reduced='+reduced,'raster='+initial.width+'x'+initial.height,'damage='+(before-await hp()));
    await page.clock.resume();
   }
   assert.equal(frames.size,8,'Each school is distinct on the actual canvas');assert.deepEqual(errors,[]);
  }finally{await page.close();}
 }
}
