import assert from 'node:assert/strict';
export async function testPortalStarfall(browser,origin,{width=390,height=844,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
 const s=()=>p.evaluate(()=>{const d=document.querySelector('#app').dataset;return{x:+d.starX,y:+d.starY,score:+d.starScore,health:+d.starHealth,wave:+d.starWave,kills:+d.starKills,contacts:+d.starContacts,rocks:+d.starRocks,shots:+d.starShots,energy:+d.starEnergy,time:+d.starTime,ship:d.starShip,special:+d.starSpecial,shield:+d.starShield,state:d.starState,sector:+d.starSector,targets:+d.starTargets};});
 const tap=async sel=>{const b=await p.locator(sel).evaluate(e=>{e.scrollIntoView({block:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return{x,y,ok:!e.disabled&&e.contains(document.elementFromPoint(x,y))}});assert.ok(b.ok,'native visible '+sel);await p.touchscreen.tap(b.x,b.y);};
 const media=async name=>{if(capture)await capture(p,name)};
 try{
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));
 await p.addInitScript(()=>{localStorage.setItem('rb-portal-dash-v1',JSON.stringify({best:888,wins:3,xp:42,level:1,tokens:2,legacy:'preserve',unlocked:[]}));const old=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=1729;return a;}return old(a);};});
 await p.goto(origin+'/portal-dash.html',{waitUntil:'domcontentloaded'});await p.locator('#rb-omni-mini').waitFor({state:'visible'});assert.equal(await p.locator('#mode').inputValue(),'combat');assert.equal(await p.locator('[data-ship]').count(),3);await media('hangar');
 const cdp=await ctx.newCDPSession(p);const touch=(type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id}))});
 const center=async sel=>{const b=await p.locator(sel).boundingBox();assert.ok(b,sel);return[b.x+b.width/2,b.y+b.height/2]};
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-portal-dash-v1')));
 await p.locator('#mode').selectOption('combat-practice');await p.locator('#difficulty').selectOption('1');
 for(const ship of ['phantom','nova','titan']){
  await tap('[data-ship='+ship+']');await tap('#start');await p.clock.runFor(80);assert.equal((await s()).ship,ship);assert.ok(await p.locator('[data-act=burst]').isDisabled());assert.ok(await p.locator('#arena').evaluate(el=>{const b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&el.width*el.height<=1100000;}));
  const [fx,fy]=await center('#shoot');await touch('touchStart',[[fx,fy,1]]);await p.clock.runFor(90);assert.equal((await s()).shots,ship==='nova'?3:1);assert.equal((await s()).score,0);await p.clock.runFor(3200);assert.ok((await s()).score>0&&(await s()).kills>0&&(await s()).rocks>0);await media(ship+'-fire');
  await touch('touchCancel');await p.clock.runFor(100);const fireStopped=(await s()).shots;await p.clock.runFor(400);assert.equal((await s()).shots,fireStopped);
  if(ship==='phantom'){const old=await s();const j=await p.locator('#joystick').boundingBox();assert.ok(j);await touch('touchStart',[[fx,fy,1],[j.x+j.width*.85,j.y+j.height/2,2]]);await p.clock.runFor(500);assert.ok((await s()).shots>old.shots);assert.ok((await s()).x>old.x+80,'simultaneous joystick plus firing');await touch('touchEnd');await p.clock.runFor(80);const after=await s();await p.clock.runFor(400);assert.equal((await s()).shots,after.shots);}
  if((await s()).energy>=55){await tap('[data-act=burst]');assert.ok((await s()).special>0);assert.ok(await p.locator('[data-act=burst]').isDisabled());await media(ship+'-special');}
  await tap('#pause');const t=(await s()).time;await p.clock.runFor(800);assert.equal((await s()).time,t);await p.locator('#rb-omni-mini').waitFor({state:'visible'});await tap('#resume');await tap('#exit');assert.deepEqual(await save(),{best:888,wins:3,xp:42,level:1,tokens:2,legacy:'preserve',unlocked:[]});
 }
 await p.locator('#mode').selectOption('combat');await tap('[data-ship=nova]');await tap('#start');const [fx,fy]=await center('#shoot');await touch('touchStart',[[fx,fy,1]]);await p.clock.runFor(9500);await touch('touchEnd');assert.ok((await s()).kills>0);assert.ok((await s()).wave>=2,'actual first wave cleared');await media('carrier-wave');
 await p.clock.runFor(121000);assert.equal((await s()).state,'result');const rec=await save();assert.ok(rec.starfallBest>0);assert.equal(rec.best,888);assert.equal(rec.legacy,'preserve');await p.clock.runFor(1500);assert.deepEqual(await save(),rec);await media('report');
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);console.log('PORTAL_STARFALL_BROWSER_PASS',width,height,'three selectable ships, actual native fire and asteroids, continuous touch cancel, simultaneous joystick, special energy, pause, real wave clear, safe career save');
 }finally{await ctx.close();}
}
