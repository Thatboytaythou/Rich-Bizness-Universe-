import assert from 'node:assert/strict';
export async function testHeroExpedition(p){
 const original=await p.evaluate(()=>[localStorage.getItem('rb-hero-evolution-v1:guest'),localStorage.getItem('rb-hero-expedition-v1:guest')]);
 await p.evaluate(()=>{localStorage.removeItem('rb-hero-evolution-v1:guest');localStorage.removeItem('rb-hero-expedition-v1:guest');});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#rb-omni-mini').waitFor({state:'visible'});
 const tap=s=>p.locator(s).tap(),click=s=>p.locator(s).dispatchEvent('click'),mini=p.locator('#rb-omni-mini');
 const position=()=>p.locator('#expeditionPlayer').evaluate(el=>[Number(el.dataset.x),Number(el.dataset.y)]);
 const world=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-expedition-v1:guest')));
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-evolution-v1:guest')||'null'));
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+150));await tap('#expOpen');await mini.waitFor({state:'hidden'});assert.equal(await p.locator('#expeditionPanel').isVisible(),true);assert.equal(await p.locator('#expMap [data-world-x]').count(),63);assert.equal(await p.locator('#expMap [data-site-icon]').count(),6);assert.equal(await p.locator('#expMap #expeditionPlayer image').count(),1);const textures=await p.evaluate(async()=>{const sources=[...document.querySelectorAll('#expMap defs image')].map(el=>el.getAttribute('href'));return await Promise.all(sources.map(async src=>{const im=new Image();im.src=src;await im.decode();return [im.naturalWidth,im.naturalHeight];}));});assert.deepEqual(textures,[[640,768],[640,768]]);
 assert.deepEqual(await position(),[1,5]);await tap('[data-world-move=up]');assert.deepEqual(await position(),[1,4]);await tap('[data-world-move=down]');assert.deepEqual(await position(),[1,5]);
 async function walk(site){
  const point=await p.locator('[data-site-icon="'+site+'"]').evaluate(el=>{const cell=el.parentElement.querySelector('[data-world-x]');return [Number(cell.dataset.worldX),Number(cell.dataset.worldY)];});
  await tap('[data-world-x="'+point[0]+'"][data-world-y="'+point[1]+'"]');await p.clock.runFor(2500);assert.deepEqual(await position(),point,site+' requires actual walking');
 }
 await walk('boss');await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/earlier quest/);assert.equal(await p.locator('#expeditionPanel').isVisible(),true,'locked gate cannot start battle');
 await walk('quest');await tap('#expInteract');assert.equal((await world()).records['0'].accepted,true);
 await walk('relic');await tap('#expInteract');assert.equal((await world()).records['0'].relic,true);await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/already collected/);
 async function win(kind,count){
  await walk(kind);await tap('#expInteract');assert.equal(await p.locator('#expeditionPanel').isVisible(),false);assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'battle');
  for(let i=0;i<100&&(await p.locator('#evoArena').getAttribute('data-phase'))==='battle';i++){const [hp,max]=(await p.locator('#evoAllyValues').textContent()).match(/^(\d+)\/(\d+)/).slice(1).map(Number);
   const can=async s=>await p.locator(s).count()===1&&await p.locator(s).isEnabled();
   const c=await can('[data-command=bind]')?'[data-command=bind]':hp<max*.58&&await can('[data-command="card:mend"]')?'[data-command="card:mend"]':await can('[data-command=signature]')?'[data-command=signature]':'[data-command=strike]';
   await click(c);await p.clock.runFor(450);
  }
  assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'result');
  assert.match(await p.locator('#evoResultTitle').textContent(),/CONQUERED/);
  assert.equal((await world()).records['0'][kind],true);
  assert.equal((await save()).wins,count);assert.equal((await save()).zone,kind==='boss'?1:0,'only boss opens the next realm');
  await click('#evoContinue');assert.equal(await p.locator('#expeditionPanel').isVisible(),true);await mini.waitFor({state:'hidden'});
 }
 await win('wild',1);await win('dungeon',2);await win('boss',3);
 await walk('quest');const before=(await save()).xp['gold-sentinel'];await tap('#expInteract');assert.equal((await save()).xp['gold-sentinel'],before+3);assert.deepEqual((await save()).questAwards,[0]);assert.ok((await world()).records['0'].claimed);
 await tap('#expInteract');assert.equal((await save()).xp['gold-sentinel'],before+3,'quest reward cannot be duplicated');
 await p.locator('#expZone').selectOption('1');assert.match(await p.locator('#expTitle').textContent(),/02/);assert.deepEqual(await position(),[7,5]);await tap('#expExit');await mini.waitFor({state:'visible'});
 await p.clock.resume();await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});await p.locator('#evoZone').selectOption('0');await tap('#expOpen');assert.ok((await world()).records['0'].claimed);assert.equal((await save()).xp['gold-sentinel'],before+3);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'adventure portrait fits');
 await tap('#expExit');await p.evaluate(([progress,world])=>{for(const [k,v] of [['rb-hero-evolution-v1:guest',progress],['rb-hero-expedition-v1:guest',world]]){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}},original);await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 console.log('HERO_EXPEDITION_BROWSER_PASS movement, illustrated 63-tile realm, locked guardian, quest, relic, actual wild/dungeon/boss victories, return to guide, duplicate XP rejection, realm travel and saved position');
}
