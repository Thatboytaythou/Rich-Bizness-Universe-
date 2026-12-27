import assert from 'node:assert/strict';
import {FW,FH,index,coord} from '../apps/web/src/pages/games/empire-frontiers-engine.ts';
export async function testEmpireFrontiers(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'no-preference'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  await p.clock.install();await p.goto(origin+'/empire-builder.html',{waitUntil:'domcontentloaded'});const mini=p.locator('#rb-omni-mini'),tap=s=>p.locator(s).tap({timeout:8000});
  await p.locator('#difficulty').selectOption('1');await tap('#start');await p.locator('#efMap').waitFor();await mini.waitFor({state:'hidden'});
  const map=p.locator('#efMap'),saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-empire-frontiers-v1:guest')||'null'));
  await p.waitForFunction(()=>document.querySelector('#efMap')?.dataset.artReady==='12'&&document.querySelector('#efMap')?.dataset.unitArtReady==='10');assert.ok(await map.evaluate(el=>el.width*el.height<=520000));assert.equal((await saved()).tiles.length,192);
  const selectTile=async i=>{
   await map.scrollIntoViewIfNeeded();const box=await map.boundingBox(),camera=JSON.parse(await map.getAttribute('data-camera')),v=coord(i),x=box.width/2+(v.x-camera.x-(v.y-camera.y))*41*camera.zoom,y=box.height/2+(v.x-camera.x+v.y-camera.y)*21.5*camera.zoom;
   assert.ok(x>3&&x<box.width-3&&y>3&&y<box.height-3,'target visible '+i+' '+JSON.stringify([x,y,box.width,box.height,camera]));
   await p.touchscreen.tap(box.x+x,box.y+y);await p.waitForFunction(i=>document.querySelector('#efMap')?.dataset.selectedTile===String(i),i);
  };
  const action=async id=>tap('[data-ef-order="'+id+'"]');
  await selectTile(index(3,8));await action('build:tower');assert.equal((await saved()).tiles[index(3,8)].building,'tower');if(capture)await capture(p,'construction',1300);
  await p.clock.runFor(5500);assert.ok((await saved()).tiles[index(3,8)].buildUntil<=(await saved()).tick);
  if(capture)await capture(p,'city');
  const start=await saved(),inf=start.squads.find(u=>u.team===0&&u.kind==='infantry');
  await tap('[data-ef-unit="'+inf.id+'"]');await tap('#efSplit');assert.equal((await saved()).squads.filter(u=>u.team===0&&u.kind==='infantry').length,3);assert.equal((await saved()).squads.filter(u=>u.team===0&&u.kind==='infantry').reduce((n,u)=>n+u.count,0),6);
  await tap('#efAllArmy');await selectTile(index(3,7));await tap('#efMove');await tap('#efCenter');const marchCamera=await map.getAttribute('data-camera');if(capture)await capture(p,'march',2000);await p.clock.runFor(3200);assert.notEqual(await map.getAttribute('data-camera'),marchCamera,'camera follows moving squad');await tap('#efCenter');const moved=await saved();assert.ok(moved.squads.some(u=>u.team===0&&u.kind!=='worker'&&u.tile===index(3,7)));
  await tap('#efWorkers');await selectTile(index(4,8));await tap('#efGather');const ore=(await saved()).tiles[index(4,8)].deposit;await p.clock.runFor(8000);assert.ok((await saved()).tiles[index(4,8)].deposit<ore);
  await tap('[data-ef-tray=train]');await action('train:infantry');const n=moved.squads.filter(u=>u.team===0).length;await p.clock.runFor(3600);assert.ok((await saved()).squads.filter(u=>u.team===0).length>n);
  // Real map pan and zoom remain touch-controlled; world overview lets the army cross the bridge.
  const beforeCam=await map.getAttribute('data-camera');await tap('#efZoomOut');assert.notEqual(await map.getAttribute('data-camera'),beforeCam);
  await tap('#efWorld');await p.clock.runFor(500);const cam=JSON.parse(await map.getAttribute('data-camera'));assert.ok(cam.zoom<0.7);if(capture)await capture(p,'world');
  const current=await saved();await tap('#efAllArmy');await selectTile(current.capitals[1]);await tap('#efAttack');
  if(capture){await tap('#efCenter');for(let i=0;i<5;i++)await tap('#efZoomIn');await capture(p,'assault',7000);}
  await p.clock.runFor(18000);
  const battle=await saved();console.log('FRONTIER_BATTLE_EVIDENCE',battle.tick,battle.squads.filter(u=>u.team===0).map(u=>[u.kind,u.tile,u.target,u.stance,u.strikeTick,u.lastHit,u.hp]),battle.tiles.filter(t=>t.lastHit>0).length);if(capture)await capture(p,'battle');assert.ok(battle.squads.some(u=>u.team===0&&u.strikeTick>0)||battle.tiles.some(t=>t.lastHit>0),'actual rival fight resolved');
  await tap('#efPause');await mini.waitFor({state:'visible'});const pause=await saved();await p.clock.runFor(3000);assert.equal((await saved()).tick,pause.tick);
  await p.reload({waitUntil:'domcontentloaded'});await tap('#start');await p.locator('#efResume').waitFor();assert.deepEqual(await saved(),pause,'real-time checkpoint survives reload exactly');
  await tap('#efResume');await mini.waitFor({state:'hidden'});await tap('#efExit');await mini.waitFor({state:'visible'});assert.equal(await p.locator('#empireFrontiers').count(),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
  console.log('FRONTIER_BROWSER_PASS',width,'12 loaded buildings and 10 original 3D unit pose sprites, map control, real build timer, squad split, march, harvest, recruit, battle, pause, exact reload and exit');
 }finally{await ctx.close();}
}
