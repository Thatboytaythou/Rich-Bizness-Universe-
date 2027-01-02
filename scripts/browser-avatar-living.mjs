import assert from 'node:assert/strict';
import {BEACONS,BLOCKS,canOccupy,moveCity,nearestStreet} from '../apps/web/src/pages/games/avatar-living-world.ts';
for(const b of BLOCKS){assert.equal(canOccupy(b.x+b.w/2,b.y+b.h/2),false);const p=nearestStreet(b.x+b.w/2,b.y+b.h/2);assert.ok(canOccupy(p.x,p.y))}
for(const b of BEACONS){assert.ok(canOccupy(b.x,b.y));const p={...b};for(const [dx,dy] of [[-120,0],[0,120],[120,0],[0,-120]]){moveCity(p,dx,dy);assert.ok(canOccupy(p.x,p.y))}}
// A 20-unit grid proves every district marker can be reached through streets.
const grid=20,cols=129,rows=89,index=(x,y)=>y*cols+x,ok=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&canOccupy(20+x*grid,20+y*grid);
const start=nearestStreet(640,400),initial=[Math.round((start.x-20)/grid),Math.round((start.y-20)/grid)];const queue=[initial],seen=new Set([index(...initial)]);
for(let i=0;i<queue.length;i++){const [x,y]=queue[i];for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,id=index(nx,ny);if(ok(nx,ny)&&!seen.has(id)){seen.add(id);queue.push([nx,ny])}}}
for(const b of BEACONS)assert.ok(queue.some(([x,y])=>Math.hypot(20+x*grid-b.x,20+y*grid-b.y)<80),'District beacon must be reachable by connected streets');
console.log('AVATAR_CITY_GEOMETRY_PASS',BLOCKS.length,'collision footprints, six reachable district beacons');
export async function testAvatarLiving(browser,origin,{width=390,capture,throttle=1}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 if(throttle>1){const cpu=await ctx.newCDPSession(p);await cpu.send('Emulation.setCPUThrottlingRate',{rate:throttle});}
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
 await p.addInitScript(()=>{Math.random=()=>.83;localStorage.setItem('rb-afr-v1',JSON.stringify({score:0,best:20,xp:0,level:1,mission:1,missionsDone:0,coins:0,portalShards:0,upgrades:[],x:640,y:400}))});
 await p.goto(origin+'/avatar-free-roam.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor({timeout:20000});
 const tap=s=>p.locator(s).tap({timeout:8000});const state=()=>p.locator('#world').evaluate(c=>({...c.dataset}));const active=()=>p.locator('#app').getAttribute('data-gameplay-active');
 assert.ok(await p.locator('#start').evaluate(e=>e.getBoundingClientRect().bottom<innerHeight));
 if(capture)await capture(p,'entry');
 await p.evaluate(()=>{let i=0;Math.random=()=>++i%2?.83:.55});await tap('#start');assert.equal(await active(),'true');await tap('[data-act="interact"]');assert.equal((await state()).visited,'1');
 await tap('[data-act="attack"]');await p.waitForFunction(()=>Number(document.querySelector('#world')?.dataset.combo)>0);assert.ok(Number((await state()).energy)<100);
 if(capture)await capture(p,'combat');
 // Plan an unobstructed diagonal from the actual post-strike position. The
 // previous fixed down-right vector could land on a closed building footprint.
 const pos=()=>state().then(s=>({x:Number(s.x),y:Number(s.y)}));
 function route(p,diagonal){const dirs=diagonal?[[1,-1],[-1,-1],[1,1],[-1,1]]:[[1,0],[-1,0],[0,1],[0,-1]];for(const [dx,dy] of dirs){const q={...p};moveCity(q,dx*85,dy*85);if((!dx||dx*(q.x-p.x)>65)&&(!dy||dy*(q.y-p.y)>65))return [dx,dy]}throw Error('No unobstructed test route from '+JSON.stringify(p))}
 const still=async(label)=>{await p.waitForFunction(()=>document.querySelector('#world')?.dataset.joyActive==='false',null,{timeout:5000});const snap=await state();const q={x:Number(snap.x),y:Number(snap.y)},t=Number(snap.simTime);await p.waitForFunction(t=>Number(document.querySelector('#world')?.dataset.simTime)>=t+.3,t,{timeout:10000});const r=await pos();assert.ok(Math.hypot(q.x-r.x,q.y-r.y)<.2,label+': no drift through 300ms of actual simulation '+JSON.stringify({q,r}));};
 const a=await pos(),[dx,dy]=route(a,true),joy=await p.locator('#joystick').boundingBox();assert.ok(joy);const touch=await ctx.newCDPSession(p),cx=joy.x+joy.width/2,cy=joy.y+joy.height/2;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:1}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+dx*28,y:cy+dy*28,id:1}]});
 try{await p.waitForFunction(({a,dx,dy})=>{const d=document.querySelector('#world')?.dataset;return d&&dx*(Number(d.x)-a.x)>24&&dy*(Number(d.y)-a.y)>24},{a,dx,dy},{timeout:10000});}finally{await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
 const b=await pos();assert.ok(Math.hypot(b.x-a.x,b.y-a.y)>33,'held native diagonal touch moves the character on both axes');await still('touch release');
 const c=await pos(),[kx,ky]=route(c,false),key=kx<0?'ArrowLeft':kx>0?'ArrowRight':ky<0?'ArrowUp':'ArrowDown';await p.keyboard.down(key);
 try{await p.waitForFunction(({c,kx,ky})=>{const d=document.querySelector('#world')?.dataset;return d&&(kx*(Number(d.x)-c.x)+ky*(Number(d.y)-c.y))>30},{c,kx,ky},{timeout:10000})}finally{await p.keyboard.up(key)}
 await still('keyboard release');
 const d=await pos(),[mx,my]=route(d,false);await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:2}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+mx*31,y:cy+my*31,id:2}]});
 try{await p.waitForFunction(({d,mx,my})=>{const a=document.querySelector('#world')?.dataset;return a&&(mx*(Number(a.x)-d.x)+my*(Number(a.y)-d.y))>20},{d,mx,my},{timeout:10000})}finally{await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})}await still('touch cancellation');await touch.detach();
 // Desktop pointers exercise the same capture/release path without touch emulation.
 const m=await pos(),[sx,sy]=route(m,false);await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx+sx*31,cy+sy*31);try{await p.waitForFunction(({m,sx,sy})=>{const d=document.querySelector('#world')?.dataset;return d&&(sx*(Number(d.x)-m.x)+sy*(Number(d.y)-m.y))>25},{m,sx,sy},{timeout:10000})}finally{await p.mouse.up()}await still('touch release');
 const charge=Number((await state()).energy);await tap('[data-act="dash"]');await p.waitForFunction(e=>Number(document.querySelector('#world')?.dataset.energy)<e-5,charge,{timeout:5000});await tap('[data-act="power"]');
 await tap('#pause');assert.equal(await active(),'false');const stop=await state();const pausedWrites=await p.locator('#world').evaluate(canvas=>new Promise(resolve=>{
   let writes=0;
   const observer=new MutationObserver(records=>{writes+=records.length});
   observer.observe(canvas,{attributes:true,attributeFilter:['data-sim-time']});
   setTimeout(()=>{observer.disconnect();resolve(writes)},350);
 }));
 assert.equal(pausedWrites,0,'Paused Free Roam must stop frame snapshots');
 assert.deepEqual(await state(),stop);await tap('#pause');assert.equal(await active(),'true');
 assert.ok(await p.locator('#abort').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+2),'combat controls fit portrait screen');
 assert.ok(await p.locator('#world').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some(v=>v>150)}));
 await tap('#abort');assert.equal(await active(),'false');assert.equal(await p.locator('#best').textContent(),'20');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-afr-v1')).portalShards),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
 console.log('AVATAR_LIVING_BROWSER_PASS',width,'native touch, linked beacon, real hits, held native diagonal joystick, cancellation/no drift, keyboard, dash, aura, pause, safe abort and career preservation');
 }finally{await ctx.close()}
}
