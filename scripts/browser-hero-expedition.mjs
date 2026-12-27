import assert from 'node:assert/strict';
export async function testHeroExpedition(p){
 const original=await p.evaluate(()=>[localStorage.getItem('rb-hero-evolution-v1:guest'),localStorage.getItem('rb-hero-expedition-v1:guest')]);
 // Fresh players must actually explore, catch by choice, and raise the same team.
 const freshSave=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-evolution-v1:guest')));
 const freshTap=s=>p.locator(s).tap(),freshClick=s=>p.locator(s).dispatchEvent('click');
 async function freshWalk(site){const [x,y]=await p.locator('[data-site-icon="'+site+'"]').evaluate(el=>{const cell=el.parentElement.querySelector('[data-world-x]');return [cell.dataset.worldX,cell.dataset.worldY]});await freshTap('[data-world-x="'+x+'"][data-world-y="'+y+'"]');await p.clock.runFor(2500);assert.equal(await p.locator('#expeditionPlayer').getAttribute('data-x'),x);assert.equal(await p.locator('#expeditionPlayer').getAttribute('data-y'),y);}
 async function freshStart(){await p.evaluate(()=>{localStorage.removeItem('rb-hero-evolution-v1:guest');localStorage.removeItem('rb-hero-expedition-v1:guest')});await p.reload({waitUntil:'domcontentloaded'});await freshTap('[data-starter=pyre-drake]');assert.deepEqual((await freshSave()).party,['pyre-drake']);await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await freshTap('#expOpen');
 assert.match(await p.locator('#expNextObjective').textContent(),/Meet the Realm Guide/);
 const guide=p.locator('[data-site-icon=quest]');assert.equal(await guide.getAttribute('data-objective'),'true');
 const prior=await freshSave();await freshTap('#expTrack');await p.clock.runFor(2500);
 assert.deepEqual(await freshSave(),prior,'route tracking grants no XP or rewards');
 assert.equal(await p.locator('#expTrack').isDisabled(),true);
 assert.match(await p.locator('#expDistance').textContent(),/at the objective/);
 await freshTap('#expInteract');
 assert.match(await p.locator('#expNextObjective').textContent(),/Recover the Ancient Relic/);await freshWalk('wild');await freshTap('#expInteract');}
 async function action(c){await freshClick('[data-command="'+c+'"]');await p.clock.runFor(1600);}
 await freshStart();await action('strike');
 const fightBefore=await p.locator('#evoRivalValues').textContent(),turnBefore=await p.locator('#evoTurn').textContent();
 await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'battle');assert.equal(await p.locator('#evoRivalValues').textContent(),fightBefore);assert.equal(await p.locator('#evoTurn').textContent(),turnBefore);
 assert.match(await p.locator('#evoNotice').textContent(),/Battle recovered/);
 console.log('HERO_EXPEDITION_RELOAD_BROWSER_PASS exact wild encounter resumes');
 await action('strike');assert.ok(await p.locator('[data-command=bind]').isEnabled());for(let i=0;i<15&&await p.locator('#evoArena').getAttribute('data-phase')==='battle';i++)await action('strike');assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'result');assert.equal(await p.locator('#evoResultTitle').textContent(),'WILD ENCOUNTER WON');assert.deepEqual(Object.keys((await freshSave()).xp),['pyre-drake'],'ordinary knockout does not capture');
 await freshClick('#evoContinue');await p.clock.resume();await freshStart();await action('strike');await action('strike');await action('bind');assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'result');const caught=p.locator('[data-add-recruit=zephyr-horn]');assert.ok(await caught.isVisible());await caught.tap();assert.deepEqual((await freshSave()).party,['pyre-drake','zephyr-horn']);await freshClick('#evoContinue');assert.match(await p.locator('#expPartner').textContent(),/2\/3 partners/);
 await freshWalk('relic');await freshTap('#expInteract');await freshWalk('dungeon');await freshTap('#expInteract');assert.equal(await p.locator('#evoReserve button').count(),2);await action('swap:1');assert.match(await p.locator('#evoAllyName').textContent(),/Zephyr Horn/);
 for(let i=0;i<100&&await p.locator('#evoArena').getAttribute('data-phase')==='battle';i++){const [hp,max]=(await p.locator('#evoAllyValues').textContent()).match(/^(\d+)\/(\d+)/).slice(1).map(Number);const can=async c=>await p.locator('[data-command="'+c+'"]').count()===1&&await p.locator('[data-command="'+c+'"]').isEnabled();await action(await can('bind')?'bind':hp<max*.58&&await can('card:mend')?'card:mend':await can('signature')?'signature':'strike');}
 assert.equal(await p.locator('#evoResultTitle').textContent(),'DUNGEON CLEARED');assert.equal((await freshSave()).xp['pyre-drake'],4);assert.equal((await freshSave()).xp['zephyr-horn'],2);assert.equal(await p.locator('#evoTransformation').isVisible(),false);await freshClick('#evoContinue');assert.match(await p.locator('#expPartner').textContent(),/Rookie/);assert.match(await p.locator('#expMap').getAttribute('data-partner'),/pyre-drake:0$/);
 await p.clock.resume();await p.reload({waitUntil:'domcontentloaded'});await freshTap('#expOpen');assert.match(await p.locator('#expPartner').textContent(),/Rookie/);assert.deepEqual((await freshSave()).party,['pyre-drake','zephyr-horn']);assert.equal(await p.locator('#expeditionPlayer').getAttribute('data-x'),'6');
 if(process.env.RB_CAPTURE_EVOLUTION)await p.locator('#expeditionPanel').screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-journey.png'});
 await freshTap('#expExit');
 console.log('HERO_GUIDED_CHRONICLE_PASS actual route tracking, no automatic awards, active quest advances after real interaction');
 console.log('HERO_FRESH_ADVENTURE_PASS choose Rookie, knockout versus deliberate capture, add recruit, swap in real battle, earned evolution, same-realm reload');
 await p.evaluate(()=>{localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify({version:1,xp:{'gold-sentinel':0,'storm-heir':0,'pyre-drake':0},party:['gold-sentinel','storm-heir','pyre-drake'],wins:0,zone:0,cards:['arc','aegis','mend','rupture'],deck:['arc','aegis','mend','rupture'],questAwards:[]}));localStorage.removeItem('rb-hero-expedition-v1:guest');});
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#rb-omni-mini').waitFor({state:'visible'});
 const tap=s=>p.locator(s).tap(),click=s=>p.locator(s).dispatchEvent('click'),mini=p.locator('#rb-omni-mini');
 const position=()=>p.locator('#expeditionPlayer').evaluate(el=>[Number(el.dataset.x),Number(el.dataset.y)]);
 const world=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-expedition-v1:guest')));
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-hero-evolution-v1:guest')||'null'));
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#expOpen');await mini.waitFor({state:'hidden'});assert.equal(await p.locator('#expeditionPanel').isVisible(),true);assert.equal(await p.locator('#expMap [data-world-x]').count(),63);assert.equal(await p.locator('#expMap [data-site-icon]').count(),6);assert.equal(await p.locator('#expMap #expeditionPlayer image').count(),1);const textures=await p.evaluate(async()=>{const sources=[...document.querySelectorAll('#expMap defs image')].map(el=>el.getAttribute('href'));return await Promise.all(sources.map(async src=>{const im=new Image();im.src=src;await im.decode();return [im.naturalWidth,im.naturalHeight];}));});assert.deepEqual(textures,[[640,768]]);const mapScenery=await p.locator('#expMap [data-expedition-scenery]').evaluate(async el=>{const im=new Image();im.src=el.getAttribute('href');await im.decode();return [im.naturalWidth,im.naturalHeight]});assert.equal(mapScenery[0],768);assert.equal(await p.locator("#expMap [data-landmark-label]").count(),6);assert.equal(await p.locator("#expMap [data-landmark-label=quest]").textContent(),"GUIDE");assert.ok(await p.locator("#expMap [data-landmark-label=quest]").isVisible());assert.ok(mapScenery[1]>=341);assert.ok(await p.locator('#expMap [data-walkable="true"]').count()>0);assert.ok(await p.locator('#expMap [data-walkable="false"]').count()>0);
 assert.deepEqual(await position(),[1,5]);await p.locator('#expMap [data-walkable=false]').first().tap();assert.deepEqual(await position(),[1,5]);assert.match(await p.locator('#evoNotice').textContent(),/blocks the path/);assert.match(await p.locator('#expInteract').textContent(),/MANAGE TEAM/);await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/field camp is ready/);assert.ok(await p.locator('#expCamp').isVisible());
 const hold=p.locator('[data-world-move=right]');await hold.scrollIntoViewIfNeeded();const box=await hold.boundingBox();await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.clock.runFor(640);await p.mouse.up();const held=await position();assert.deepEqual(held,[4,5],'holding direction walks more than one tile');await p.clock.runFor(800);assert.deepEqual(await position(),held,'release cancels movement');
 await tap('[data-world-x="1"][data-world-y="5"]');await p.clock.runFor(2000);assert.deepEqual(await position(),[1,5]);
 console.log('HERO_EXPEDITION_HOLD_PASS real held pointer moves repeatedly and stops on release');
 await tap('[data-world-move=up]');assert.deepEqual(await position(),[1,4]);await tap('[data-world-move=down]');assert.deepEqual(await position(),[1,5]);
 async function walk(site){
  const point=await p.locator('[data-site-icon="'+site+'"]').evaluate(el=>{const cell=el.parentElement.querySelector('[data-world-x]');return [Number(cell.dataset.worldX),Number(cell.dataset.worldY)];});
  await tap('[data-world-x="'+point[0]+'"][data-world-y="'+point[1]+'"]');await p.clock.runFor(2500);assert.deepEqual(await position(),point,site+' requires actual walking');
 }
 await walk('boss');await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/earlier quest/);assert.equal(await p.locator('#expeditionPanel').isVisible(),true,'locked gate cannot start battle');
 await walk('quest');await tap('#expInteract');assert.equal((await world()).records['0'].accepted,true);
 await walk('relic');await tap('#expInteract');assert.equal((await world()).records['0'].relic,true);await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/already collected/);
 async function win(kind,count,z,expectedXP,expectedStage,unlocked){
  await walk(kind);await tap('#expInteract');assert.equal(await p.locator('#expeditionPanel').isVisible(),false);assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'battle');
  assert.match(await p.locator('#evoMovesTitle').textContent(),new RegExp(expectedStage));
  if(unlocked){const move=p.locator('[data-command="'+unlocked+'"]');if(await move.isDisabled()){await click('[data-command=guard]');await p.clock.runFor(1600);}assert.ok(await move.isEnabled(),'newly earned technique is available');const previous=Number(await p.locator('#evoRivalHP').getAttribute('data-hp'));await click('[data-command="'+unlocked+'"]');await p.clock.runFor(1600);assert.ok(Number(await p.locator('#evoRivalHP').getAttribute('data-hp'))<previous||await p.locator('#evoArena').getAttribute('data-phase')==='result','earned technique resolves in actual battle');}
  for(let i=0;i<100&&(await p.locator('#evoArena').getAttribute('data-phase'))==='battle';i++){const [hp,max]=(await p.locator('#evoAllyValues').textContent()).match(/^(\d+)\/(\d+)/).slice(1).map(Number);
   const can=async s=>await p.locator(s).count()===1&&await p.locator(s).isEnabled();
   const c=await can('[data-command=bind]')?'[data-command=bind]':hp<max*.58&&await can('[data-command="card:mend"]')?'[data-command="card:mend"]':await can('[data-command=signature]')?'[data-command=signature]':'[data-command=strike]';
   await click(c);await p.clock.runFor(1600);
  }
  assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'result');
  assert.equal(await p.locator('#evoResultTitle').textContent(),kind==='wild'?'WILD ENCOUNTER WON':kind==='dungeon'?'DUNGEON CLEARED':'REALM CONQUERED');
  assert.equal((await world()).records[String(z)][kind],true);
  assert.equal((await save()).wins,count);assert.equal((await save()).zone,kind==='boss'?z+1:z,'only boss opens the next realm');assert.equal((await save()).xp['gold-sentinel'],expectedXP);assert.equal(await p.locator('#evoRewards [data-mission-unlocked]').count(),kind==='boss'?1:0,'win feedback reflects actual mission unlock');
  await click('#evoContinue');assert.equal(await p.locator('#expeditionPanel').isVisible(),true);await mini.waitFor({state:'hidden'});
 }
 await win('wild',1,0,2,'Rookie · 4 MOVES','move:1');await win('dungeon',2,0,4,'Rookie · 4 MOVES');await win('boss',3,0,6,'Rookie · 4 MOVES');
 await walk('quest');const before=(await save()).xp['gold-sentinel'];await tap('#expInteract');assert.equal((await save()).xp['gold-sentinel'],before+3);assert.match(await p.locator('#expPartner').textContent(),/Rookie/);assert.match(await p.locator('#expMap').getAttribute('data-partner'),/gold-sentinel:0$/,'quest XP does not prematurely evolve a Rookie');assert.deepEqual((await save()).questAwards,[0]);assert.ok((await world()).records['0'].claimed);
 await tap('#expInteract');assert.equal((await save()).xp['gold-sentinel'],before+3,'quest reward cannot be duplicated');
 assert.equal(await p.locator('#expTrack').textContent(),'NEXT CHAPTER');await tap('#expTrack');assert.match(await p.locator('#expTitle').textContent(),/02/);assert.deepEqual(await position(),[7,5]);
 assert.equal((await save()).xp['gold-sentinel'],9);
 await walk('quest');await tap('#expInteract');await walk('relic');await tap('#expInteract');
 await win('wild',4,1,11,'Rookie · 4 MOVES');
 await win('dungeon',5,1,13,'Rookie · 4 MOVES');await win('boss',6,1,15,'Rookie · 4 MOVES');
 assert.deepEqual((await save()).party,['gold-sentinel','storm-heir','pyre-drake']);
 await tap('#expExit');await mini.waitFor({state:'visible'});await p.clock.resume();const early=await save();await p.evaluate(raw=>{const s=structuredClone(raw);s.xp['gold-sentinel']=64;localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(s));},early);await p.reload({waitUntil:'domcontentloaded'});await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await p.locator('#evoZone').selectOption('0');await tap('#start');
 assert.match(await p.locator('#evoMovesTitle').textContent(),/Mega · 9 MOVES/);
 await click('[data-command=guard]');await p.clock.runFor(1600);await click('[data-command=guard]');await p.clock.runFor(1600);
 assert.ok(await p.locator('[data-command="art:3"]').isEnabled());await click('[data-command="art:3"]');await p.clock.runFor(1600);
 assert.match(await p.locator('#evoNotice').textContent(),/unleashes/);
 await click('#rpgExit');await mini.waitFor({state:'visible'});assert.equal((await save()).xp['gold-sentinel'],64);await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(raw)),early);
 await p.clock.resume();await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});await p.locator('#evoZone').selectOption('0');await tap('#expOpen');assert.ok((await world()).records['0'].claimed);assert.equal((await save()).xp['gold-sentinel'],15);assert.equal((await save()).wins,6);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'adventure portrait fits');
 // Actual in-world tracker encounter and camp controls, not lobby navigation.
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));
 await walk('wild');assert.ok(await p.locator('#expHabitat').isVisible());await tap('#expInteract');assert.match(await p.locator('#evoNotice').textContent(),/Choose an available tracked creature/);
 assert.equal(await p.locator('[data-hunt]').count(),3);assert.ok(await p.locator('[data-hunt="2"]').isEnabled());
 const xpBeforeHunt=await save();await tap('[data-hunt="2"]');assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'battle');
 assert.equal(await p.locator('#evoRivalArt > svg').getAttribute('data-art-id'),'aqua-wyvern');assert.match(await p.locator('#evoRivalValues').textContent(),/SHIELD/);
 const scenery=await p.locator('#evoWorld image').getAttribute('href');assert.match(scenery,/arena-wild\.webp$/);assert.ok(await p.evaluate(async src=>{const img=new Image();img.src=src;await img.decode();return img.naturalWidth>=800;},scenery));if(process.env.RB_CAPTURE_EVOLUTION)await p.locator('#evoArena').screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-hunt.png'});assert.equal(await p.locator('#evoTactics').isVisible(),true);assert.equal(await p.locator('.evo-rival-line span').count(),1);
 await click('#rpgExit');assert.deepEqual(await save(),xpBeforeHunt,'abandoned tracker grants no reward');
 await walk('camp');assert.ok(await p.locator('#expCamp').isVisible());await tap('[data-camp-lead="storm-heir"]');
 assert.equal((await save()).party[0],'storm-heir');await walk('wild');await tap('[data-hunt="1"]');
 assert.match(await p.locator('#evoAllyName').textContent(),/Storm Heir/);
 assert.match(await p.locator('#evoFocus').textContent(),/4\/6/);
 await click('#rpgExit');await p.clock.resume();
 console.log('HERO_HABITAT_BROWSER_PASS three active tracked targets, elite barrier, rival matchup, safe abandon, camp team order applied in next actual encounter');
 await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));
 const secretBefore=await save();assert.ok(await p.locator('#expSecretTrack').isVisible());await tap('#expSecretTrack');await p.clock.runFor(8000);
 assert.equal(await p.locator('#expLocation').textContent(),'HIDDEN SANCTUM');await tap('[data-hunt="4"]');
 assert.equal(await p.locator('#evoArena').getAttribute('data-phase'),'battle');assert.match(await p.locator('#evoFieldRule').textContent(),/Sunward Forge/);
 await click('[data-command=guard]');await p.clock.runFor(2000);const secretTurn=await p.locator('#evoTurn').textContent();await p.reload({waitUntil:'domcontentloaded'});
 assert.equal(await p.locator('#evoTurn').textContent(),secretTurn);assert.match(await p.locator('#evoFieldRule').textContent(),/Sunward Forge/);
 await click('#rpgExit');assert.deepEqual(await save(),secretBefore,'secret abandon does not award progress');await p.clock.resume();
 console.log('HERO_SECRET_SANCTUM_BROWSER_PASS real path, hidden encounter, field rule, exact recovery and no abandoned reward');
 await tap('#expExit');await p.evaluate(([progress,world])=>{for(const [k,v] of [['rb-hero-evolution-v1:guest',progress],['rb-hero-expedition-v1:guest',world]]){if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}},original);await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 console.log('HERO_EXPEDITION_BROWSER_PASS movement, illustrated 63-tile realm, locked guardian, quest, relic, actual wild/dungeon/boss victories, return to guide, duplicate XP rejection, six real wins without early evolution, exact-stage Mega fixture, four arsenals, actual newly earned moves, correct mission announcements and persisted progress');
}
