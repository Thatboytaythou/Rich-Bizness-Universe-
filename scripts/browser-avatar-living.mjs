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
export async function testAvatarLiving(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:1});const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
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
 const a=await state(),joy=await p.locator('#joystick').boundingBox();assert.ok(joy);
 await p.mouse.move(joy.x+joy.width/2,joy.y+joy.height/2);await p.mouse.down();await p.mouse.move(joy.x+joy.width/2+20,joy.y+joy.height/2+25);await p.waitForTimeout(550);await p.mouse.up();
 const b=await state();assert.ok(Math.hypot(Number(b.x)-Number(a.x),Number(b.y)-Number(a.y))>20,'analog drag moves character');
 await p.keyboard.down('ArrowRight');await p.waitForTimeout(400);await p.keyboard.up('ArrowRight');assert.notEqual((await state()).x,b.x);
 await tap('[data-act="dash"]');await p.waitForTimeout(100);assert.ok(Number((await state()).energy)<95);await tap('[data-act="power"]');
 await tap('#pause');assert.equal(await active(),'false');const stop=await state();await p.waitForTimeout(350);assert.deepEqual(await state(),stop);await tap('#pause');assert.equal(await active(),'true');
 assert.ok(await p.locator('#abort').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+2),'combat controls fit portrait screen');
 assert.ok(await p.locator('#world').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some(v=>v>150)}));
 await tap('#abort');assert.equal(await active(),'false');assert.equal(await p.locator('#best').textContent(),'20');assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-afr-v1')).portalShards),0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));assert.deepEqual(errors,[]);
 console.log('AVATAR_LIVING_BROWSER_PASS',width,'native touch, linked beacon, real hits, analog joystick, keyboard, dash, aura, pause, safe abort and career preservation');
 }finally{await ctx.close()}
}
