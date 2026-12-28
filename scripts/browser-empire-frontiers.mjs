import assert from 'node:assert/strict';
import {FW,FH,index,coord} from '../apps/web/src/pages/games/empire-frontiers-engine.ts';

// A check of the actual host, computed display, layout box and game state avoids
// RAF-based locator polling starvation on a busy parallel browser. It is stricter
// than checking only the active flag or attribute.
async function checkMini(p,playing){
 const actual=await p.evaluate(()=>{const app=document.querySelector('#app'),host=document.querySelector('#rb-omni-mini');if(!host)return {mounted:false,active:app?.dataset.gameplayActive};const b=host.getBoundingClientRect();return {mounted:true,active:app?.dataset.gameplayActive,hidden:host.hidden,display:getComputedStyle(host).display,width:b.width,height:b.height};});
 assert.equal(actual.mounted,true,'Mini Omni must exist');
 assert.equal(actual.active,String(playing),'actual game state '+JSON.stringify(actual));
 if(playing)assert.ok(actual.hidden&&actual.display==='none'&&actual.width===0&&actual.height===0,'Mini Omni must be genuinely invisible during gameplay '+JSON.stringify(actual));
 else assert.ok(!actual.hidden&&actual.display!=='none'&&actual.width>0&&actual.height>0,'Mini Omni must be visible outside gameplay '+JSON.stringify(actual));
}
/** Exercise exact default start in shared reduced-motion context before classic.
 * Both modes retain actual Mini Omni, start, pause, resume and exit assertions. */
export async function testEmpireFrontiersLaunch(p){
 await p.bringToFront();
 await p.locator('#start').waitFor({state:'visible'});await p.locator('#rb-omni-mini').waitFor({state:'visible'});await checkMini(p,false);
 assert.equal(await p.locator('#mode').inputValue(),'frontiers','Frontiers is the default game');
 assert.equal(await p.evaluate(()=>localStorage.getItem('rb-empire-frontiers-v1:guest')),null,'fresh launch fixture must not start from a checkpoint');
 await p.locator('#start').click({timeout:5000});
 await p.locator('#empireFrontiers').waitFor({state:'visible'});await checkMini(p,true);
 await p.waitForFunction(()=>Number(document.querySelector('#efMap')?.dataset.tick)>0);
 await p.locator('#efPause').tap();await checkMini(p,false);
 await p.locator('#efResume').tap();await checkMini(p,true);
 await p.locator('#efExit').tap();await checkMini(p,false);
 assert.equal(await p.locator('#empireFrontiers').count(),0);await p.locator('#start').waitFor({state:'visible'});
 console.log('FRONTIER_DEFAULT_LAUNCH_PASS default mouse launch, actual real-time tick, Mini Omni computed layout on pause/resume/exit, restored classic launcher');
}

export async function testEmpireFrontiers(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  await p.goto(origin+'/empire-builder.html',{waitUntil:'domcontentloaded'});const mini=p.locator('#rb-omni-mini'),tap=s=>p.locator(s).tap({timeout:8000});
  await mini.waitFor({state:'visible'});await p.locator('#difficulty').selectOption('1');await tap('#start');await p.locator('#efMap').waitFor();await checkMini(p,true);
  const map=p.locator('#efMap'),saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-empire-frontiers-v1:guest')||'null'));
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const advance=async ms=>{const from=(await saved()).tick,target=from+Math.ceil(ms/100),deadline=Date.now()+Math.max(20000,ms*4);while(Date.now()<deadline){const s=await saved();if(s.tick>=target||s.phase!=='live')return;await sleep(150);}throw Error('Actual Frontiers simulation did not reach tick '+target);};
  const assetDeadline=Date.now()+15000;while(Date.now()<assetDeadline&&(await map.getAttribute('data-art-ready')!=='12'||await map.getAttribute('data-unit-art-ready')!=='10'))await sleep(100);assert.equal(await map.getAttribute('data-art-ready'),'12');assert.equal(await map.getAttribute('data-unit-art-ready'),'10');const painted=Number(await map.getAttribute('data-frames'));await advance(350);assert.ok(Number(await map.getAttribute('data-frames'))>painted,'loaded original models must actually paint in the live canvas');assert.ok(await map.evaluate(el=>el.width*el.height<=520000));assert.equal((await saved()).tiles.length,192);
  const selectTile=async i=>{
   await map.scrollIntoViewIfNeeded();const box=await map.boundingBox(),camera=JSON.parse(await map.getAttribute('data-camera')),v=coord(i),x=box.width/2+(v.x-camera.x-(v.y-camera.y))*41*camera.zoom,y=box.height/2+(v.x-camera.x+v.y-camera.y)*21.5*camera.zoom;
   assert.ok(x>3&&x<box.width-3&&y>3&&y<box.height-3,'target visible '+i+' '+JSON.stringify([x,y,box.width,box.height,camera]));
   await p.touchscreen.tap(box.x+x,box.y+y);await p.waitForFunction(i=>document.querySelector('#efMap')?.dataset.selectedTile===String(i),i);
  };
  const action=async id=>tap('[data-ef-order="'+id+'"]');
  await selectTile(index(3,8));await action('build:tower');assert.equal((await saved()).tiles[index(3,8)].building,'tower');if(capture)await capture(p,'construction',1300);
  await advance(5500);assert.ok((await saved()).tiles[index(3,8)].buildUntil<=(await saved()).tick);
  if(capture)await capture(p,'city');
  const start=await saved(),inf=start.squads.find(u=>u.team===0&&u.kind==='infantry');
  await tap('[data-ef-unit="'+inf.id+'"]');await tap('#efSplit');assert.equal((await saved()).squads.filter(u=>u.team===0&&u.kind==='infantry').length,3);assert.equal((await saved()).squads.filter(u=>u.team===0&&u.kind==='infantry').reduce((n,u)=>n+u.count,0),6);
  await tap('#efAllArmy');await selectTile(index(3,7));await tap('#efMove');await tap('#efCenter');const marchCamera=await map.getAttribute('data-camera');if(capture)await capture(p,'march',2000);await advance(3200);assert.notEqual(await map.getAttribute('data-camera'),marchCamera,'camera follows moving squad');await tap('#efCenter');const moved=await saved();assert.ok(moved.squads.some(u=>u.team===0&&u.kind!=='worker'&&u.tile===index(3,7)));
  // Recruit before the rival raids begin; verify the actual new squad identity,
  // not a total troop count that can simultaneously decrease due to combat.
  await tap('[data-ef-tray=train]');const prior=(await saved()).squads.map(u=>u.id);await action('train:infantry');const queued=(await saved()).queue.find(j=>j.team===0&&j.kind==='infantry');assert.ok(queued,'training job must be paid and queued');await advance(3600);const trained=await saved();assert.ok(trained.squads.some(u=>u.team===0&&u.kind==='infantry'&&!prior.includes(u.id)),'new trained squad must be created');
  const oreTarget=index(4,8);await tap('#efWorkers');await selectTile(oreTarget);const ore=(await saved()).tiles[oreTarget].deposit;assert.ok(ore>0,'ore deposit available before gather order');await tap('#efGather');let harvesting=await saved();assert.ok(harvesting.squads.some(u=>u.team===0&&u.kind==='worker'&&u.stance==='gather'&&u.gatherTile===oreTarget),'real worker gather order accepted');
  // Loaded workers first walk home, deliver their old load, then walk to the
  // selected deposit. Check the actual route/event rather than an arbitrary 8s.
  const harvestEnd=harvesting.tick+220;while(harvesting.phase==='live'&&harvesting.tick<harvestEnd&&harvesting.tiles[oreTarget].deposit>=ore){await advance(800);harvesting=await saved();}
  assert.ok(harvesting.tiles[oreTarget].deposit<ore,'ore consumed after the real worker delivery and travel '+JSON.stringify(harvesting.squads.filter(u=>u.team===0&&u.kind==='worker').map(u=>({tile:u.tile,carry:u.carry,returning:u.returning,resource:u.gatherResource,next:u.next}))));
  // Check exact mid-game persistence before the all-out assault. A genuine
  // battle later is allowed to end in defeat; a finished campaign cannot resume.
  await tap('#efPause');await checkMini(p,false);const pause=await saved();await sleep(3000);assert.equal((await saved()).tick,pause.tick);
  await p.reload({waitUntil:'domcontentloaded'});await tap('#start');await p.locator('#efResume').waitFor();assert.deepEqual(await saved(),pause,'real-time checkpoint survives reload exactly');await tap('#efResume');await checkMini(p,true);
  // Real map pan and zoom remain touch-controlled; world overview lets the army cross the bridge.
  const beforeCam=await map.getAttribute('data-camera');await tap('#efZoomOut');assert.notEqual(await map.getAttribute('data-camera'),beforeCam);
  await tap('#efWorld');await advance(500);const cam=JSON.parse(await map.getAttribute('data-camera'));assert.ok(cam.zoom<0.7);if(capture)await capture(p,'world');
  const current=await saved();await tap('#efAllArmy');await selectTile(current.capitals[1]);await tap('#efAttack');
  if(capture){await tap('#efCenter');for(let i=0;i<5;i++)await tap('#efZoomIn');await capture(p,'assault',7000);}
  await advance(18000);
  const battle=await saved();console.log('FRONTIER_BATTLE_EVIDENCE',battle.tick,battle.squads.filter(u=>u.team===0).map(u=>[u.kind,u.tile,u.target,u.stance,u.strikeTick,u.lastHit,u.hp]),battle.tiles.filter(t=>t.lastHit>0).length);if(capture)await capture(p,'battle');assert.ok(battle.squads.some(u=>u.team===0&&u.strikeTick>0)||battle.tiles.some(t=>t.lastHit>0),'actual rival fight resolved');
  if(battle.phase==='live'){await tap('#efPause');await checkMini(p,false);}else await checkMini(p,false);
  await tap('#efExit');await checkMini(p,false);assert.equal(await p.locator('#empireFrontiers').count(),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
  console.log('FRONTIER_BROWSER_PASS',width,'12 loaded buildings and 10 original 3D unit pose sprites, map control, real build timer, squad split, march, harvest, recruit, battle, pause, exact reload and exit');
 }finally{await ctx.close();}
}
