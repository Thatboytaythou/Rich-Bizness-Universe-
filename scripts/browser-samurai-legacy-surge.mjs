import assert from 'node:assert/strict';
import {CAREER_KEY} from '../apps/web/src/pages/games/samurai-career.ts';
import {treeNeeds} from '../apps/web/src/pages/games/samurai-skill-trees.ts';
export async function testSamuraiLegacySurge(ctx,origin){
 const key=CAREER_KEY+':guest',url=origin+'/rich-samurais-son-ninja.html';
 for(const width of [320,390]){
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.setViewportSize({width,height:width===320?568:844});await page.goto(url);await page.locator('#quickHavoc').waitFor({state:'attached'});
   await page.evaluate(key=>{localStorage.setItem(key,JSON.stringify({version:1,focus:'fire',schools:{fire:{battles:23,skills:1,slot:0}}}));},key);await page.reload();
   // Navigation completion precedes async standalone entry mounting. Wait for the real route before counting or touching fighters.
   await page.waitForFunction(()=>document.querySelector('#app')?.dataset.rbGameEntry==='mounted',null,{timeout:15000});
   const pick=page.locator('[data-family-fighter]');await pick.first().waitFor({state:'visible'});assert.equal(await pick.count(),4);
   for(const [id,name] of [['element:water','Jadah'],['element:air','Avia'],['element:summoner','Reagan'],['element:fire','Ashton']]){
    const button=page.locator('[data-family-fighter="'+id+'"]');await button.tap();assert.equal(await button.getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#fighterA').inputValue(),id);assert.equal(await page.locator('#fighterPortraitNameA').textContent(),name);assert.ok(await button.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)));
   }
   await page.clock.install();await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1500));const step=page.clock.runFor.bind(page.clock);
   await page.locator('#quickHavoc').tap();await step(48);assert.equal(await page.locator('#playerName').textContent(),'Ashton');
   await page.locator('#skillDeckOpen').tap();await page.locator('#skillDeckTree').tap();await step(48);
   if(process.env.RB_ASTRA_ART&&width===390)await page.screenshot({path:process.env.RB_ASTRA_ART+'/tree.png'});
   const meter=page.locator('#careerMilestoneMeter');assert.equal(await meter.getAttribute('aria-valuenow'),'3');assert.equal(await meter.locator('[data-lit]').count(),3);
   const edges=page.locator('#careerTreeNodes svg path');assert.equal(await edges.count(),treeNeeds.flat().length);
   const semantics=await edges.evaluateAll(paths=>paths.map(p=>({from:+p.dataset.from,to:+p.dataset.to,state:p.dataset.state,d:p.getAttribute('d')})));
   for(const edge of semantics){assert.ok(treeNeeds[edge.to].includes(edge.from));assert.ok(edge.d?.startsWith('M '));assert.equal(edge.state,edge.from===0?'ready':'locked');}
   const selected=page.locator('[data-career-node="1"]');await selected.tap();await step(16);assert.equal(await selected.getAttribute('aria-pressed'),'true');
   const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).schools.fire,key);assert.deepEqual(saved,{battles:23,skills:3,slot:1});assert.equal(await page.locator('#careerTreeNodes path[data-from="0"][data-to="1"]').getAttribute('data-state'),'learned');
   assert.ok(await page.locator('[data-career-node="3"]').isDisabled());
   assert.equal(await page.evaluate(()=>localStorage.getItem('rb-samurai-legacy-v1')),null,'Existing career is sole authority; no second save');
   await page.locator('#skillDeckClose').tap();await page.locator('#havocPause').tap();await page.locator('#havocExit').tap();
   assert.deepEqual(errors,[]);console.log('HAVOC_LEGACY_GRAPH_PASS',width,semantics.length,'connections, four fighter controls, actual earned point and one save');
  }finally{await page.evaluate(key=>localStorage.removeItem(key),key).catch(()=>{});await page.close();}
 }
 // Both reduced and detailed modes run the identical real move. Only the
 // derived visual decoration changes; no additional hit/credit or canvas.
 const detailedFrames=new Set();let normalFireDamage=0;
 for(const [school,reduced] of [['fire',false],['water',false],['earth',false],['air',false],['light',false],['dark',false],['necromancer',false],['summoner',false],['fire',true]]){
  const page=await ctx.newPage();try{
   await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});await page.setViewportSize({width:390,height:844});await page.goto(url);await page.locator('#mode').waitFor({state:'attached'});
   await page.locator('#mode').selectOption('training');await page.locator('#discipline').selectOption(school);
   // Combat damage includes a random multiplier. Use the same ordinary
   // sample in each run so the reduced-motion comparison tests rendering,
   // not unrelated variance in damage().
   await page.evaluate(()=>{Math.random=()=>.5;});
   await page.clock.install();await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1500));const step=page.clock.runFor.bind(page.clock),click=id=>page.locator(id).evaluate(e=>e.click());
   await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await page.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
   const board=page.locator('#fightCanvas'),health=()=>page.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number),aura=()=>page.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
   const prior=await board.evaluate(c=>c.toDataURL()),before=await health();await page.locator('[data-action=awaken]').tap();await step(96);
   const cast=await board.evaluate(c=>({crest:+c.dataset.surgeCrests,raster:+c.dataset.rasterScale,quality:+c.dataset.renderQuality,png:c.toDataURL(),canvasCount:document.querySelectorAll('.rs-stage canvas').length}));
   assert.equal(cast.crest,reduced?0:1);assert.equal(cast.canvasCount,1);assert.notEqual(cast.png,prior);assert.equal(await aura(),40);assert.equal(await health(),before);if(!reduced)detailedFrames.add(cast.png);
   if(process.env.RB_ASTRA_ART&&school==='fire'&&!reduced)await page.screenshot({path:process.env.RB_ASTRA_ART+'/crest.png'});
   await step(300);await page.keyboard.down('d');for(let t=0;t<2300;t+=16){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=22)break;await step(16);}await page.keyboard.up('d');
   const hp=await health();await page.locator('[data-action=quick]').tap();assert.equal(await health(),hp);for(let t=0;t<300&&await health()===hp;t+=16)await step(16);
   assert.ok(await health()<hp);const physical=await board.evaluate(c=>+c.dataset.surgeContacts);assert.equal(physical,reduced?0:1);assert.equal(await board.evaluate(c=>document.querySelectorAll('.rs-stage canvas').length),1);
   const damage=hp-await health();if(school==='fire'){if(reduced)assert.equal(damage,normalFireDamage,'Reduced motion must not change physical combat damage');else normalFireDamage=damage;}
   console.log('HAVOC_SURGE_PASS',JSON.stringify({school,reduced,crest:cast.crest,physical,raster:cast.raster,quality:cast.quality,damage}));
  }finally{await page.close();}
 }
 assert.equal(detailedFrames.size,8,'Eight real awakening frames retain distinct elemental art');
}
