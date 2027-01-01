import assert from 'node:assert/strict';
import {testPortalRiftCoop} from './browser-portal-rift-coop.mjs';

export async function testRushRooms(browser,origin){
 // The old tactical grid remains playable locally. It must not generate
 // network moves; the actual private room begins in Rift Expedition.
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 try{
   await page.goto(origin+'/portal-room-rush.html',{waitUntil:'domcontentloaded'});
   await page.locator('#classicToggle').tap();
   assert.ok(await page.locator('#riftNetwork').isHidden());
   await page.locator('#mode').selectOption('campaign');
   await page.locator('#start').tap();
   assert.equal(await page.locator('#app').getAttribute('data-gameplay-active'),'true');
   assert.equal(await page.locator('#board [data-room]').count(),36);
   await page.locator('[data-room="20"]').tap();
   await page.locator('[data-action="scan"]').tap();
   assert.equal(await page.locator('#turn').textContent(),'2');
   assert.equal(await page.locator('#intel').textContent(),'2');
   assert.match(await page.locator('#log').textContent(),/ROOM SCANNED/);
   assert.ok(await page.evaluate(()=>Boolean(localStorage.getItem('rb-portal-room-rush'))));
   const classicSave=await page.evaluate(()=>localStorage.getItem('rb-portal-room-rush'));
   await page.locator('#mode').selectOption('online');
   await page.locator('#start').tap();
   assert.ok(await page.locator('#prrClassic').isHidden());
   assert.ok(await page.locator('#riftNetwork').isVisible());
   assert.notEqual(await page.locator('#app').getAttribute('data-gameplay-active'),'true');
   await page.locator('#riftStart').tap();
   assert.match(await page.locator('#riftNetState').textContent(),/create or join a private room first/i);
   assert.equal(await page.evaluate(()=>localStorage.getItem('rb-portal-room-rush')),classicSave);
   assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
 // Same canonical admission and gameplay fixture, entered by the Classic
 // create/join buttons rather than pretending the retired Classic protocol lives.
 await testPortalRiftCoop(browser,origin,{fromClassic:true});
 console.log('RUSH_ROOMS_PASS: Classic local grid and save preserved; Classic routes to real private Rift, rejected code, admission, two actual players, no ranked/XP writes');
}
