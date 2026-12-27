import assert from 'node:assert/strict';
export async function testHeroEvolution(p){
 const tap=async sel=>{const el=p.locator(sel),closed=await el.evaluate(n=>!!n.closest('details:not([open])#evoCampDetails'));if(closed)await p.locator('#evoCampDetails summary').tap();await el.tap();};
 const click=sel=>p.locator(sel).dispatchEvent('click');
 const mini=p.locator('#rb-omni-mini');
 const phase=()=>p.locator('#evoArena').getAttribute('data-phase');
 const save=()=>p.evaluate(()=>localStorage.getItem('rb-hero-evolution-v1:guest'));
 const advance=()=>p.clock.runFor(1600);
 // Verify the complete fresh-player journey before legacy interoperability checks.
 await p.evaluate(()=>localStorage.removeItem('rb-hero-evolution-v1:guest'));
 await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});assert.equal(await mini.count(),1);
 assert.equal(await p.locator('[data-starter]').count(),3);assert.equal(await p.locator('#start').isVisible(),false);
 await tap('[data-starter=pyre-drake]');assert.deepEqual(JSON.parse(await save()).party,['pyre-drake']);assert.deepEqual(JSON.parse(await save()).xp,{'pyre-drake':0});
 assert.match(await p.locator('#evoGrowth').textContent(),/Ember Hatchling/);
 for(let w=0;w<12;w++){
  if(w>=9){await p.evaluate(xp=>{const key="rb-hero-evolution-v1:guest",pr=JSON.parse(localStorage.getItem(key));pr.xp["pyre-drake"]=xp;localStorage.setItem(key,JSON.stringify(pr));},[34,62,88][w-9]);await p.reload({waitUntil:"domcontentloaded"});}
  await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
  assert.equal(await p.locator('#evoReserve button').count(),1);
  if(w===10){assert.match(await p.locator('#evoAllyName').textContent(),/Obsidian Warden/);assert.match(await p.locator('[data-command="art:2"]').textContent(),/Magma Fortress/);await click('[data-command=guard]');await advance();assert.ok(await p.locator('[data-command="art:2"]').isEnabled());await click('[data-command="art:2"]');await advance();assert.match(await p.locator('#evoNotice').textContent(),/Magma Fortress/);assert.match(await p.locator('#evoAllyValues').textContent(),/SHIELD/);}

  for(let t=0;t<80&&await phase()==='battle';t++){
   const [hp,max]=(await p.locator('#evoAllyValues').textContent()).match(/^(\d+)\/(\d+)/).slice(1).map(Number);
   const can=async sel=>await p.locator(sel).count()===1&&await p.locator(sel).isEnabled();
   const action=await can('[data-command=bind]')?'[data-command=bind]':hp<max*.58&&await can('[data-command="card:mend"]')?'[data-command="card:mend"]':await can('[data-command=signature]')?'[data-command=signature]':'[data-command=strike]';
   await click(action);await advance();
  }
  assert.equal(await phase(),'result');assert.equal(JSON.parse(await save()).xp['pyre-drake'],w<9?(w+1)*2:[36,64,90][w-9]);
  const evolved={8:[0,1],9:[1,2],10:[2,3],11:[3,4]}[w];
  if(evolved){const scene=p.locator('#evoTransformation .evo-transform-card');assert.ok(await scene.isVisible());assert.equal(await scene.getAttribute('data-from'),String(evolved[0]));assert.equal(await scene.getAttribute('data-to'),String(evolved[1]));if(evolved[1]!==4)assert.notEqual(await scene.locator('.evo-transform-old > svg.evo-unit-art').getAttribute('data-sprite-cell'),await scene.locator('.evo-transform-new > svg.evo-unit-art').getAttribute('data-sprite-cell'));else {assert.equal(await scene.locator('.evo-transform-new > svg.evo-unit-art').getAttribute('data-evolution'),'4');assert.match(await scene.locator('.evo-transform-new > svg.evo-unit-art').getAttribute('data-sprite-atlas'),/mastery-starters/);}if(process.env.RB_CAPTURE_EVOLUTION)await p.locator('#evoArena').screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-'+evolved[1]+'.png'});}
  else assert.equal(await p.locator('#evoTransformation').isVisible(),false);
  if(w===9){const branch=p.locator('#evoRewards [data-awaken=pyre-drake]');assert.ok(await branch.isVisible());const old=JSON.parse(await save());await branch.tap();assert.match(await branch.textContent(),/CONFIRM/);assert.equal(JSON.parse(await save()).paths,undefined);await branch.tap();const bonded=JSON.parse(await save());assert.equal(bonded.paths['pyre-drake'],'guardian');assert.deepEqual(bonded.xp,old.xp);assert.match(await p.locator('#evoTransformation').textContent(),/Obsidian Warden/);for(const side of ['old','new'])assert.equal(await p.locator('#evoTransformation .evo-transform-'+side+' .evo-unit-art').evaluate(el=>getComputedStyle(el).opacity),'1','both illustrated forms immediately visible');assert.match(await p.locator('#evoAllyArt .evo-unit-art').getAttribute('data-sprite-atlas'),/guardian-lineages/);if(process.env.RB_CAPTURE_EVOLUTION)await p.locator('#evoTransformation').screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-guardian.png'});}
  await click('#evoContinue');await p.clock.resume();
 }
 await p.reload({waitUntil:'domcontentloaded'});assert.match(await p.locator('#evoGrowth').textContent(),/Magma Citadel/);assert.match(await p.locator('#evoGrowth').textContent(),/GUARDIAN PATH BONDED/);assert.equal(JSON.parse(await save()).paths['pyre-drake'],'guardian');assert.deepEqual(JSON.parse(await save()).party,['pyre-drake']);
 assert.equal(await p.locator('#evoStarter').isVisible(),false);
 const savedMega=JSON.parse(await save());await tap('#evoRaiseRookie');assert.ok(await p.locator('[data-starter=pyre-drake]').isDisabled());await tap('[data-starter=aqua-wyvern]');const renewed=JSON.parse(await save());assert.deepEqual(renewed.party,['aqua-wyvern']);assert.equal(renewed.xp['pyre-drake'],savedMega.xp['pyre-drake']);assert.equal(renewed.paths['pyre-drake'],'guardian');assert.equal(renewed.wins,savedMega.wins);assert.equal(renewed.zone,savedMega.zone);
 console.log('HERO_ROOKIE_BROWSER_PASS actual Rookie selection, nine natural solo battles and exact boundary wins, earned Guardian choice, real guarded art, Mega reload and saved bonded lineage');
 // Existing three-member legacy saves stay playable with the exact prior tests.
 await p.evaluate(()=>localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify({version:1,xp:{'gold-sentinel':0,'storm-heir':0,'pyre-drake':0},party:['gold-sentinel','storm-heir','pyre-drake'],wins:0,zone:0,cards:['arc','aegis','mend','rupture'],deck:['arc','aegis','mend','rupture'],questAwards:[]})));
 await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 assert.match(await p.locator('#evoCodexCount').textContent(),/60 ORIGINAL RECRUITS.*300 FORMS/);
 assert.match(await p.locator('#evoCloudStatus').textContent(),/Guest adventure stays on this device/);
 assert.equal(await p.locator('#evoCloudSync').isVisible(),false);
 await tap('#evoTrainerDuel');await p.locator('#eoStatus').filter({hasText:'Tap In with Rich ID'}).waitFor({state:'visible'});assert.equal(await p.locator('#evoCampaign').isVisible(),false);assert.ok(await p.locator('#eoCreate').isDisabled());await tap('#eoBack');assert.ok(await p.locator('#evoCampaign').isVisible());
 await tap('#evoTrainerTrade');await p.locator('#eoStatus').filter({hasText:'Tap In with Rich ID'}).waitFor({state:'visible'});assert.ok(await p.locator('#eoCreate').isDisabled());await tap('#eoBack');await mini.waitFor({state:'visible'});

 const sprite=async(sel,stage)=>{const node=p.locator(sel);const href=await node.getAttribute('data-sprite-atlas');assert.ok(href?.includes('/'+stage+'-')||href?.includes('starter-lineages')&&await node.getAttribute('data-evolution')===String(['rookie','champion','ultimate','mega'].indexOf(stage)));assert.ok(await node.locator('image').count());const dims=await p.evaluate(async url=>{const image=new Image();image.src=url;await image.decode();return [image.naturalWidth,image.naturalHeight];},href);assert.deepEqual(dims,href.includes('starter-lineages')?[960,1280]:[960,1152]);};
 await sprite('#evoAllyArt .evo-unit-art','rookie');
 // Last-row Wardens were particularly susceptible to clipping at the top of
 // their source cells. Exercise the actual rendered SVG image and mapping.
 if(!await p.locator('#evoSearch').isVisible())await p.locator('#evoCampDetails summary').tap();
 await p.locator('#evoSearch').fill('verdant keeper');await tap('[data-species=verdant-keeper]');
 for(const tier of ['0','1','2','3','4']){
  await p.locator('#evoPreviewStage').selectOption(tier);
  const node=p.locator('#evoDetail .evo-unit-art');
  assert.equal(await node.getAttribute('data-sprite-cell'),'0,5');
  const actual=await node.locator('image').getAttribute('href');
  assert.match(actual,/heroes\.webp\?v=2$/);
  const safe=await p.evaluate(async url=>{const im=new Image();im.src=url;await im.decode();const c=document.createElement('canvas');c.width=192;c.height=192;const ctx=c.getContext('2d');ctx.drawImage(im,0,5*192,192,192,0,0,192,192);const a=ctx.getImageData(0,0,192,192).data;let ink=0,edge=0;for(let y=0;y<192;y++)for(let x=0;x<192;x++){const alpha=a[(y*192+x)*4+3];if(alpha>96)ink++;if(alpha>16&&(x<4||y<4||x>=188||y>=188))edge++;}return ink>4000&&edge===0;},actual);
  assert.ok(safe,'full Warden art has safe boundaries in actual browser, tier '+tier);
 }
 await p.locator('#evoPreviewStage').selectOption('0');
 await p.locator('#evoSearch').fill('');
 console.log('HERO_WARDEN_FULL_ART_PASS actual browser artwork for all five Warden stages');

 const all=new Set();for(let i=0;i<7;i++){for(const id of await p.locator('#evoCodex [data-species]').evaluateAll(nodes=>nodes.map(n=>n.dataset.species)))all.add(id);if(i<6)await tap('#evoNext');}
 assert.equal(all.size,60,'every character is reachable in the codex');
 await p.locator('#evoSearch').fill('pyre');assert.equal(await p.locator('#evoCodex [data-species]').count(),1);await tap('[data-species=pyre-drake]');
 const rookie=await p.locator('#evoDetail .evo-unit-art').innerHTML();
 await p.locator('#evoPreviewStage').selectOption('3');assert.equal(await p.locator('#evoDetail .evo-unit-art').getAttribute('data-evolution'),'3');assert.notEqual(await p.locator('#evoDetail .evo-unit-art').innerHTML(),rookie);assert.match(await p.locator('#evoDetail').textContent(),/Mega PREVIEW/);await sprite('#evoDetail .evo-unit-art','mega');
 await p.locator('#evoPreviewStage').selectOption('4');const masterArt=p.locator('#evoDetail .evo-unit-art');assert.match(await masterArt.getAttribute('data-sprite-atlas'),/mastery-starters/);assert.equal(await p.locator('#evoDetail [data-codex-mastery]').count(),3);assert.match(await p.locator('#evoDetail').textContent(),/Solfire Empyrean/);
 await p.locator('#evoPreviewStage').selectOption('0');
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
 const state=async()=>({turn:await p.locator('#evoTurn').textContent(),ally:await p.locator('#evoAllyValues').textContent(),rival:await p.locator('#evoRivalValues').textContent(),focus:await p.locator('#evoFocus').textContent(),name:await p.locator('#evoAllyName').textContent(),hand:await p.locator('#evoHand').textContent()});
 const snapshot=await state();await p.reload({waitUntil:'domcontentloaded'});assert.equal(await phase(),'paused');assert.deepEqual(await state(),snapshot);assert.match(await p.locator('#evoNotice').textContent(),/Battle recovered/);assert.equal(await save(),before);
 console.log('HERO_BATTLE_RELOAD_BROWSER_PASS paused battle, exact HP, focus, active partner and hand restored');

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
  if(win===1){assert.equal(await p.locator('#evoTransformation').isVisible(),false);assert.match(await p.locator('#evoRewards').textContent(),/Card unlocked/);}
  await click('#evoContinue');await p.clock.resume();
 }
 const final=JSON.parse(await save());await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 assert.equal(JSON.parse(await save()).wins,2);assert.match(await p.locator('[data-party-slot="0"]').textContent(),/Rookie/);await p.evaluate(()=>{const key='rb-hero-evolution-v1:guest',s=JSON.parse(localStorage.getItem(key));s.xp['gold-sentinel']=17;localStorage.setItem(key,JSON.stringify(s));});await p.reload({waitUntil:'domcontentloaded'});
 await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
 await sprite('#evoAllyArt .evo-unit-art','champion');assert.match(await p.locator('#evoMovesTitle').textContent(),/Champion · 6 MOVES/);assert.ok(await p.locator('[data-command="move:3"]').isEnabled());assert.ok(await p.locator('[data-command="art:1"]').isDisabled(),'Champion art needs four focus');
 assert.ok(await p.locator('[data-command="art:2"]').isDisabled(),'Ultimate remains locked');
 await tap('[data-command=guard]');await advance();assert.ok(await p.locator('[data-command="art:1"]').isEnabled());
 const beforeArt=Number(await p.locator('#evoRivalHP').getAttribute('data-hp'));await tap('[data-command="art:1"]');await advance();
 assert.match(await p.locator('#evoNotice').textContent(),/Radiance/);assert.ok(Number(await p.locator('#evoRivalHP').getAttribute('data-hp'))<beforeArt);
 await tap('#rpgExit');await mini.waitFor({state:'visible'});await p.clock.resume();assert.equal(JSON.parse(await save()).wins,2);

 if(await p.locator('#evoCampDetails').getAttribute('open')===null)await p.locator('#evoCampDetails summary').tap();await p.locator('#evoFilter').selectOption('owned');const recruit=Object.keys(final.xp).find(id=>!final.party.includes(id));assert.ok(recruit);
 await tap('[data-species="'+recruit+'"]');await tap('#evoAssign');assert.ok(JSON.parse(await save()).party.includes(recruit));
 await tap('[data-card-id="arc"]');await tap('[data-card-id="drain"]');assert.ok(JSON.parse(await save()).deck.includes('drain'));assert.equal(JSON.parse(await save()).deck.length,4);
 // Isolated earned-state fixture exercises the later UI without asking the
 // browser to grind eight additional campaign victories in every release run.
 const actual=await save();
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['moon-veil']=64;state.party[0]='moon-veil';localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);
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
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['pyre-drake']=36;state.party=['pyre-drake','gold-sentinel','storm-heir'];localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');assert.match(await p.locator('#evoMovesTitle').textContent(),/Ultimate · 8 MOVES/);
 await tap('[data-command="guard"]');await advance();
 const newBefore=Number(await hp());await tap('[data-command="move:4"]');assert.equal(await p.locator('#evoFx [data-technique="4"] [data-element-fx=fire]').count(),1);await advance();assert.match(await p.locator('#evoNotice').textContent(),/Phoenix Descent/);assert.ok(Number(await hp())<newBefore);
 await tap('#rpgExit');await p.clock.resume();await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',raw),actual);await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 // Start two XP below mastery; earn it through a real victory and cast it.
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['pyre-drake']=88;state.party=['pyre-drake'];localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);
 await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#evoGrowth [data-mastery-tier="1"]').getAttribute('data-earned'),'false');await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');assert.equal(await p.locator('[data-command="master:1"]').count(),0);
 for(let i=0;i<30&&await phase()==='battle';i++){await click(await p.locator('[data-command=signature]').isEnabled()?'[data-command=signature]':'[data-command=strike]');await advance();}
 assert.equal(await phase(),'result');assert.equal(JSON.parse(await save()).xp['pyre-drake'],90);assert.match(await p.locator('[data-mastery-earned="1"]').textContent(),/Razor Edge/);
 await click('#evoContinue');await p.clock.resume();await p.reload({waitUntil:'domcontentloaded'});assert.equal(await p.locator('#evoGrowth [data-mastery-tier="1"]').getAttribute('data-earned'),'true');await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
 assert.match(await p.locator('[data-command="master:1"]').textContent(),/Razor Edge/);assert.equal(await p.locator('[data-command="master:1"]').getAttribute('data-mastered'),'true');assert.match(await p.locator('#evoMovesTitle').textContent(),/Mastery Mega · 10 MOVES/);assert.ok(await p.locator('[data-command="master:2"]').isDisabled());assert.ok(await p.locator('[data-command="master:3"]').isDisabled());await click('[data-command=guard]');await advance();
 const targetHP=Number(await hp());await click('[data-command="master:1"]');assert.match(await p.locator('#evoFx .evo-beat[data-actor=ally] .evo-beat-label').textContent(),/Razor Edge/);await advance();assert.ok(Number(await hp())<targetHP);assert.match(await p.locator('#evoNotice').textContent(),/MASTERY · Razor Edge/);
 if(process.env.RB_CAPTURE_EVOLUTION)await p.locator('#evoArena').screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-mastery.png'});
 if(await phase()==='battle')await click('#rpgExit');else await click('#evoContinue');await p.clock.resume();await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',raw),actual);await p.reload({waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['pyre-drake']=99;state.party=['pyre-drake'];localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},actual);await p.reload({waitUntil:'domcontentloaded'});await p.locator('#evoZone').selectOption('0');await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');assert.match(await p.locator('#evoMovesTitle').textContent(),/Mastery Mega · 12 MOVES/);await click('[data-command=guard]');await advance();await click('[data-command=guard]');await advance();for(const t of [1,2,3])assert.ok(await p.locator('[data-command="master:'+t+'"]').isEnabled());await click('[data-command="master:3"]');assert.match(await p.locator('#evoFx .evo-beat[data-actor=ally] .evo-beat-label').textContent(),/Cataclysm Break/);await advance();assert.match(await p.locator('#evoNotice').textContent(),/Cataclysm Break/);if(await phase()==='battle')await click('#rpgExit');else await click('#evoContinue');await p.clock.resume();await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',raw),actual);await p.reload({waitUntil:'domcontentloaded'});
 console.log('HERO_POST_MEGA_MASTERY_BROWSER_PASS earned level 91 through real win, actual separate mastery ability damage and FX, persistence and retained nine original moves');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'portrait no horizontal overflow');
 // The user's portrait playtest must see the arena throughout every move.
 const viewport=p.viewportSize(),originalSave=await save();
 for(const dims of [{width:320,height:568},{width:390,height:844}]){
  await p.setViewportSize(dims);
  await p.evaluate(raw=>{const state=JSON.parse(raw);state.xp['pyre-drake']=99;state.party=['pyre-drake','gold-sentinel','storm-heir'];localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},originalSave);
  const url=p.url();await p.goto('about:blank');await p.goto(url,{waitUntil:'domcontentloaded'});await mini.waitFor({state:'visible'});
  const visible=sel=>p.locator(sel).evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=-1&&r.bottom<=innerHeight+1&&r.width>0&&r.height>0&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
  assert.equal(await p.evaluate(()=>scrollY),0,'first load starts at the top');
  for(const sel of ['#start','#expOpen','#evoZone'])assert.ok(await visible(sel),sel+' is reachable on first entry without scrolling '+dims.width);
  assert.equal(await p.locator('#evoArenaBanner').isVisible(),false,'no non-functional fight button');
  assert.equal(await p.locator('#evoFocus').isVisible(),false,'not presenting an active fight before it starts');
  assert.equal(await p.locator('#evoTurn').textContent(),'TRAINING PREVIEW');
  assert.ok(await p.locator('#evoJourneyHero').isVisible(),'real chapter/partner hero replaces false matchup');assert.ok(await p.locator('.evo-journey-title').evaluate(e=>e.getBoundingClientRect().height>=20),'chapter title actually rendered');
  assert.equal(await p.locator('#evoArena').isVisible(),false,'training scout is not an active match');
  assert.equal(await p.locator('#evoCampDetails').getAttribute('open'),null,'sanctuary is not a stacked menu');
  assert.match(await p.locator('#evoJourneyHero').textContent(),/Solfire Empyrean/);assert.equal(await p.locator('.evo-stage-track [data-earned=true]').count(),5);const beforeGrowth=await save();await tap('#evoGrowthShortcut');assert.ok(await p.locator('#evoGrowth').isVisible());assert.equal(await save(),beforeGrowth);await p.locator('#evoCampDetails summary').tap();
  await tap('#evoScout');assert.ok(await p.locator('#evoArena').isVisible());await tap('#evoScout');assert.equal(await p.locator('#evoArena').isVisible(),false);await p.evaluate(()=>scrollTo(0,0));
  if(process.env.RB_CAPTURE_EVOLUTION)await p.screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-entry-'+dims.width+'.png'});
  await p.locator('#evoZone').selectOption('0');
  const lineup=()=>Promise.all(['#evoAllyName','#evoRivalName','#evoAllyValues','#evoRivalValues'].map(sel=>p.locator(sel).textContent()));
  const matchup=await lineup(),checkpoint=await save();
  await tap('#expOpen');assert.ok(await p.locator('#expeditionPanel').isVisible());assert.equal(await p.locator('#evoEntry').isVisible(),false);
  await tap('#expExit');assert.ok(await visible('#start'));assert.equal(await save(),checkpoint,'opening the world preserves the party checkpoint');
  await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000));await tap('#start');
  assert.deepEqual(await lineup(),matchup,'training preview matches the actual starting opponents and HP');
  assert.equal(await p.locator('#evoEntry').isVisible(),false);assert.equal(await p.locator('#evoFocus').isVisible(),true);
  assert.ok(await p.locator('#evoRivalIntent').isVisible(),'real next rival action telegraphed');
  assert.ok(await p.locator('#evoRivalIntent').getAttribute('data-intent-command'));
  if(process.env.RB_CAPTURE_EVOLUTION)await p.screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-entry-battle-'+dims.width+'.png'});
  for(const sel of ['#evoArena','[data-command=strike]','[data-command=guard]','#rpgPause','#rpgExit'])assert.ok(await visible(sel),sel+' reachable in portrait '+dims.width);
  const contained=await p.evaluate(()=>{const a=document.querySelector('#evoArena').getBoundingClientRect(),f=document.querySelector('#evoFocus').getBoundingClientRect();return ['#evoAllyArt > svg.evo-unit-art','#evoRivalArt > svg.evo-unit-art'].every(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=a.top&&r.bottom<=f.top+1;});});
  assert.ok(contained,'illustrated fighters fully above the focus meter '+dims.width);

  const top=(await p.locator('#evoArena').boundingBox()).y;
  await p.locator('#evoMoveScroll').evaluate(el=>el.scrollTop=el.scrollHeight);
  assert.equal((await p.locator('#evoArena').boundingBox()).y,top,'arena remains visible while scrolling controls');
  for(const sel of ['[data-command=guard]','#rpgExit'])assert.ok(await visible(sel),sel+' stays reachable');
  await tap('[data-command=guard]');await tap('#rpgPause');assert.match(await p.locator('#rpgPause').textContent(),/QUEUED/);await advance();assert.equal(await phase(),'paused');await tap('#rpgPause');assert.equal(await phase(),'battle');await tap('[data-command=guard]');await advance();
  if(await phase()==='battle'){
   assert.ok(await p.locator('[data-command="master:3"]').isEnabled());
   const prev=Number(await hp());await tap('[data-command="master:3"]');assert.ok(await p.locator('#evoFx .evo-beat[data-actor=ally]').count());await advance();assert.ok(Number(await hp())<prev||await phase()==='result');
  }
  if(process.env.RB_CAPTURE_EVOLUTION&&await phase()==='battle')await p.screenshot({path:process.env.RB_CAPTURE_EVOLUTION+'-portrait-'+dims.width+'.png'});
  if(await phase()==='battle')await tap('#rpgExit');else await click('#evoContinue');
  await p.clock.resume();
 }
 console.log('HERO_ENTRY_GATEWAY_PASS first-screen portrait commands, real preview, adventure return and battle transition');
 await p.setViewportSize(viewport);
 // The lobby can manage the complete party and deck directly, with no data deletion.
 await p.evaluate(raw=>{const state=JSON.parse(raw);state.party=['gold-sentinel','storm-heir','pyre-drake'];state.deck=['arc','aegis','mend','rupture'];if(!state.cards.includes('drain'))state.cards.push('drain');localStorage.setItem('rb-hero-evolution-v1:guest',JSON.stringify(state));},originalSave);
 await p.reload({waitUntil:'domcontentloaded'});const ownedBefore=JSON.parse(await save()).xp;
 await tap('[data-party-slot="1"]');await tap('#evoLead');assert.deepEqual(JSON.parse(await save()).party,['storm-heir','gold-sentinel','pyre-drake']);
 await tap('[data-party-slot="2"]');await tap('#evoRemoveParty');assert.deepEqual(JSON.parse(await save()).party,['storm-heir','gold-sentinel']);assert.deepEqual(JSON.parse(await save()).xp,ownedBefore);
 await tap('#evoAddDeck');await tap('[data-card-id=drain]');assert.equal(JSON.parse(await save()).deck.length,5);assert.ok(JSON.parse(await save()).deck.includes('drain'));
 await tap('#evoRemoveDeck');assert.equal(JSON.parse(await save()).deck.length,4);assert.ok(JSON.parse(await save()).cards.includes('drain'));
 await p.evaluate(raw=>localStorage.setItem('rb-hero-evolution-v1:guest',raw),originalSave);await p.reload({waitUntil:'domcontentloaded'});
 console.log('HERO_PORTRAIT_COMMANDS_PASS real 320/390px taps, arena visible during arsenal scroll, mastery attack and direct non-destructive party/deck management');
 console.log('HERO_EVOLUTION_BROWSER_PASS 60 selectable codex entries, decoded illustrated Rookie/Champion/Mega sprites, real tactical turns, cards, swap, pause, abandon, two won battles, recruitment, Champion evolution and persistent party/deck, actual hand draw, unlocked Champion art, Mega/Ultimate and real spirit echo fixture');
}
