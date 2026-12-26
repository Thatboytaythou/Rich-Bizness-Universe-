import assert from 'node:assert/strict';
export async function testHeroEvolution(p){
 const tap=sel=>p.locator(sel).tap();
 const click=sel=>p.locator(sel).dispatchEvent('click');
 const mini=p.locator('#rb-omni-mini');
 const phase=()=>p.locator('#evoArena').getAttribute('data-phase');
 const save=()=>p.evaluate(()=>localStorage.getItem('rb-hero-evolution-v1:guest'));
 const advance=()=>p.clock.runFor(1600);
 await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});assert.equal(await mini.count(),1);
 assert.match(await p.locator('#evoCodexCount').textContent(),/60 ORIGINAL RECRUITS.*240 FORMS/);
 assert.match(await p.locator('#evoCloudStatus').textContent(),/Guest adventure stays on this device/);
 assert.equal(await p.locator('#evoCloudSync').isVisible(),false);
 await tap('#evoTrainerDuel');await p.locator('#eoStatus').filter({hasText:'Tap In with Rich ID'}).waitFor({state:'visible'});assert.equal(await p.locator('#evoCampaign').isVisible(),false);assert.ok(await p.locator('#eoCreate').isDisabled());await tap('#eoBack');assert.ok(await p.locator('#evoCampaign').isVisible());
 await tap('#evoTrainerTrade');await p.locator('#eoStatus').filter({hasText:'Tap In with Rich ID'}).waitFor({state:'visible'});assert.ok(await p.locator('#eoCreate').isDisabled());await tap('#eoBack');await mini.waitFor({state:'visible'});

 const sprite=async(sel,stage)=>{const node=p.locator(sel);const href=await node.getAttribute('data-sprite-atlas');assert.ok(href?.includes('/'+stage+'-'));assert.ok(await node.locator('image').count());const dims=await p.evaluate(async url=>{const image=new Image();image.src=url;await image.decode();return [image.naturalWidth,image.naturalHeight];},href);assert.deepEqual(dims,[960,1152]);};
 await sprite('#evoAllyArt .evo-unit-art','rookie');
 const all=new Set();for(let i=0;i<7;i++){for(const id of await p.locator('#evoCodex [data-species]').evaluateAll(nodes=>nodes.map(n=>n.dataset.species)))all.add(id);if(i<6)await tap('#evoNext');}
 assert.equal(all.size,60,'every character is reachable in the codex');
 await p.locator('#evoSearch').fill('pyre');assert.equal(await p.locator('#evoCodex [data-species]').count(),1);await tap('[data-species=pyre-drake]');
 const rookie=await p.locator('#evoDetail .evo-unit-art').innerHTML();
 await p.locator('#evoPreviewStage').selectOption('3');assert.equal(await p.locator('#evoDetail .evo-unit-art').getAttribute('data-evolution'),'3');assert.notEqual(await p.locator('#evoDetail .evo-unit-art').innerHTML(),rookie);assert.match(await p.locator('#evoDetail').textContent(),/Mega PREVIEW/);await sprite('#evoDetail .evo-unit-art','mega');
 await p.locator('#evoSearch').fill('');
 const before=await save();await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));
 await tap('#start');await mini.waitFor({state:'hidden'});assert.equal(await phase(),'battle');
 assert.match(await p.locator('#evoMovesTitle').textContent(),/Rookie · 4 MOVES/);
 assert.ok(await p.locator('[data-command="move:1"]').isEnabled());assert.ok(await p.locator('[data-command="move:2"]').isEnabled());assert.ok(await p.locator('[data-command="move:3"]').isDisabled());assert.ok(await p.locator('[data-command="move:4"]').isDisabled());
 const hp=()=>p.locator('#evoRivalHP').getAttribute('data-hp');
 const first=await hp();await tap('[data-command=signature]');assert.ok(await p.locator('#evoFx [data-element-fx=light]').count(),'actual elemental cast renders authored effect');assert.ok(await p.locator('#evoFx .evo-beat[data-actor=ally][data-motion=shield]').count(),'signature animates the real shield action');assert.ok(await p.locator('#evoFx .evo-beat[data-actor=rival]').count(),'the rival counter has its own resolved beat');await advance();assert.ok(Number(await hp())<Number(first));assert.equal(await p.locator('#evoFx .evo-beat').count(),0);assert.ok(await p.locator('[data-command=strike]').isEnabled());
 await tap('[data-command=guard]');await advance();assert.match(await p.locator('#evoNotice').textContent(),/guards/);
 await tap('[data-command="card:aegis"]');await advance();assert.match(await p.locator('#evoNotice').textContent(),/Aegis/);assert.equal(await p.locator('[data-command="card:aegis"]').count(),0);assert.ok(await p.locator('[data-command="card:rupture"]').count(),'played card is discarded and next card drawn');
 await tap('[data-command="swap:1"]');await advance();assert.match(await p.locator('#evoAllyName').textContent(),/Storm Heir/);
 await tap('#rpgPause');await mini.waitFor({state:'visible'});assert.equal(await phase(),'paused');assert.ok(await p.locator('[data-command=strike]').isDisabled());
 await tap('#rpgPause');await mini.waitFor({state:'hidden'});await tap('#rpgExit');await mini.waitFor({state:'visible'});assert.equal(await save(),before,'abandoning a battle does not write rewards');await p.clock.resume();
 for(let win=0;win<2;win++){
  await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
  for(let t=0;t<76&&await phase()==='battle';t++){
   const current=await p.locator('#evoAllyValues').textContent(),[health,max]=current.match(/^(\d+)\/(\d+)/).slice(1).map(Number);
   const can=async sel=>await p.locator(sel).count()===1&&await p.locator(sel).isEnabled();
   let action='[data-command=strike]';
   if(await can('[data-command=bind]'))action='[data-command=bind]';
   else if(health<max*.58&&await can('[data-command="card:mend"]'))action='[data-command="card:mend"]';
   else if(await can('[data-command=signature]'))action='[data-command=signature]';
   await click(action);await advance();
  }
  assert.equal(await phase(),'result');assert.match(await p.locator('#evoResultTitle').textContent(),/CONQUERED/);
  const progress=JSON.parse(await save());assert.equal(progress.wins,win+1);assert.equal(progress.xp['gold-sentinel'],(win+1)*2);assert.ok(Object.keys(progress.xp).length>3);
  if(win===1){assert.match(await p.locator('#evoRewards').textContent(),/Champion/);assert.match(await p.locator('#evoRewards').textContent(),/Card unlocked/);}
  await click('#evoContinue');await p.clock.resume();
 }
 const final=JSON.parse(await save());await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 assert.equal(JSON.parse(await save()).wins,2);assert.match(await p.locator('[data-party-slot="0"]').textContent(),/Champion/);
 await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
 await sprite('#evoAllyArt .evo-unit-art','champion');assert.match(await p.locator('#evoMovesTitle').textContent(),/Champion · 6 MOVES/);assert.ok(await p.locator('[data-command="move:3"]').isEnabled());assert.ok(await p.locator('[data-command="art:1"]').isDisabled(),'Champion art needs four focus');
 assert.ok(await p.locator('[data-command="art:2"]').isDisabled(),'Ultimate remains locked');
 await tap('[data-command=guard]');await advance();assert.ok(await p.locator('[data-command="art:1"]').isEnabled());
 const beforeArt=Number(await p.locator('#evoRivalHP').getAttribute('data-hp'));await tap('[data-command="art:1"]');await advance();
 assert.match(await p.locator('#evoNotice').textContent(),/Radiance/);assert.ok(Number(await p.locator('#evoRivalHP').getAttribute('data-hp'))<beforeArt);
 await tap('#rpgExit');await mini.waitFor({state:'visible'});await p.clock.resume();assert.equal(JSON.parse(await save()).wins,2);

 await p.locator('#evoFilter').selectOption('owned');const recruit=Object.keys(final.xp).find(id=>!final.party.includes(id));assert.ok(recruit);
 await tap('[data-species="'+recruit+'"]');await tap('#evoAssign');assert.ok(JSON.parse(await save()).party.includes(recruit));
 await tap('[data-card-id="arc"]');await tap('[data-card-id="drain"]');assert.ok(JSON.parse(await save()).deck.includes('drain'));assert.equal(JSON.parse(await save()).deck.length,4);
 // Isolated earned-state fixture exercises the later UI without asking the
 // browser to grind eight additional campaign victories in every release run.
 const actual=await save();
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['moon-veil']=15;state.party[0]='moon-veil';localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
 assert.match(await p.locator('#evoAllyStage').textContent(),/Mega/);await sprite('#evoAllyArt .evo-unit-art','mega');assert.match(await p.locator('#evoMovesTitle').textContent(),/Mega · 9 MOVES/);
 await click('[data-command=guard]');await advance();await click('[data-command=guard]');await advance();
 assert.ok(await p.locator('[data-command="art:3"]').isEnabled());await tap('[data-command="art:3"]');
 assert.equal(await p.locator('#evoFx [data-effect=mega] [data-element-fx=spirit]').count(),1,'real Mega cast renders its spirit effect');await advance();
 assert.match(await p.locator('#evoNotice').textContent(),/Cosmic Legion/);
 assert.equal(await p.locator('#evoAllyArt').getAttribute('data-echo'),'true','spirit art summons an active echo');assert.equal(await p.locator('#evoAllyArt .evo-echo-creature').count(),1,'summon has its own creature artwork');
 for(let i=0;i<3;i++){await click('[data-command=guard]');await advance();}
 assert.ok(await p.locator('[data-command="art:3"]').isDisabled(),'Mega cannot repeat even with restored focus');
 assert.match(await p.locator('[data-command="art:3"]').textContent(),/SPENT THIS BATTLE/);
 assert.ok(await p.locator('[data-command="art:2"]').isEnabled());await click('[data-command="art:2"]');await advance();assert.match(await p.locator('#evoNotice').textContent(),/Astral Host/);
 await click('#rpgExit');await p.clock.resume();
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['pyre-drake']=8;state.party=['pyre-drake','gold-sentinel','storm-heir'];localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');assert.match(await p.locator('#evoMovesTitle').textContent(),/Ultimate · 8 MOVES/);
 await tap('[data-command="guard"]');await advance();
 const newBefore=Number(await hp());await tap('[data-command="move:4"]');assert.equal(await p.locator('#evoFx [data-technique="4"] [data-element-fx=fire]').count(),1);await advance();assert.match(await p.locator('#evoNotice').textContent(),/Phoenix Descent/);assert.ok(Number(await hp())<newBefore);
 await tap('#rpgExit');await p.clock.resume();await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',raw),actual);await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'portrait no horizontal overflow');
 console.log('HERO_EVOLUTION_BROWSER_PASS 60 selectable codex entries, decoded illustrated Rookie/Champion/Mega sprites, real tactical turns, cards, swap, pause, abandon, two won battles, recruitment, Champion evolution and persistent party/deck, actual hand draw, unlocked Champion art, Mega/Ultimate and real spirit echo fixture');
}
