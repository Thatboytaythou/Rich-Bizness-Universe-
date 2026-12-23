import assert from 'node:assert/strict';
export async function testSamuraiDirectional(ctx,origin){
 for(const sample of [
  {art:'dragon-upper',key:'s',action:'quick',target:'stand',loss:10,pose:'hit'},
  {art:'cyclone-heel',key:'s',action:'heavy',target:'stand',loss:16,pose:'knockdown'},
  {art:'fade-palm',key:'a',action:'low-strike',target:'stand',loss:9,pose:'hit'},
  {art:'dragon-upper',key:'s',action:'quick',target:'high',loss:4},
  {art:'cyclone-heel',key:'s',action:'heavy',target:'duck',loss:0},
  {art:'fade-palm',key:'a',action:'low-strike',target:'air',loss:0}
 ]){
  const p=await ctx.newPage();
  try{
   await p.addInitScript(()=>{Math.random=()=>.5;});
   await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption(sample.target);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas');
   const hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
   await p.locator('#start').evaluate(e=>e.click());await step(48);
   await p.keyboard.down('d');for(let t=0;t<1500;t+=16){const gap=await board.evaluate(e=>Math.abs(Number(e.dataset.p1X)-Number(e.dataset.p2X)));if(gap<=21)break;await step(16);}await p.keyboard.up('d');
   await p.keyboard.down(sample.key);await step(16);
   const name={ 'dragon-upper':'Dragon Upper','cyclone-heel':'Cyclone Heel','fade-palm':'Fade Palm'}[sample.art];
   assert.equal(await p.locator('[data-action='+sample.action+'] span').textContent(),name);
   await p.locator('[data-action='+sample.action+']').tap();await p.keyboard.up(sample.key);await step(16);
   assert.equal(await board.getAttribute('data-p1-wind'),sample.art);
   assert.equal(await hp(),100,'No damage on button press');
   for(let t=0;t<300&&await board.getAttribute('data-p1-pose')==='wind';t+=16)await step(16);
   assert.equal(await board.getAttribute('data-p1-pose'),sample.art);
   assert.equal(await hp(),100-sample.loss,sample.art+' '+sample.target);
   if(sample.pose)assert.equal(await board.getAttribute('data-p2-pose'),sample.pose);
   if(sample.art==='dragon-upper'&&sample.target==='stand'){
    await step(64);assert.ok(Number(await board.getAttribute('data-p2-y'))>5,'Uppercut launches the rival');
    await p.locator('[data-action=quick]').tap();await step(145);assert.ok(await hp()<90,'Air Strike follow-up hits');
   }else if(sample.art==='dragon-upper'&&sample.target==='high')assert.equal(Number(await board.getAttribute('data-p2-y')),0,'Guard prevents the launch');
   console.log('DIRECTIONAL_ART_PASS',sample.art,sample.target,'damage',sample.loss);
  }finally{await p.close();}
 }
}
