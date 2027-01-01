import assert from 'node:assert/strict';
import {createRift,GLYPHS} from '../apps/web/src/pages/games/portal-rift-engine.ts';
const directions=[[-11,'up'],[11,'down'],[-1,'left'],[1,'right']];
const arrows={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
export function routeRift(state,from,to){const q=[[from,[]]],seen=new Set([from]);for(const [i,path] of q){if(i===to)return path;for(const [d,k] of directions){const n=i+d;if(n<0||n>=121||state.map[n]!==0||seen.has(n))continue;seen.add(n);q.push([n,[...path,k]])}}throw Error('No route')}
export async function testPortalRift(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 try{
  const tap=s=>p.locator(s).tap({timeout:8000}),save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-portal-rift-run'))?.state),active=()=>p.locator('#app').getAttribute('data-gameplay-active');
  await p.addInitScript(()=>{const old=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=20261227;return a}return old(a)}});await p.goto(origin+'/portal-room-rush.html',{waitUntil:'domcontentloaded'});await p.locator('#riftStart').waitFor();await p.locator('#riftDifficulty').selectOption('1');
  assert.ok(await p.locator('#riftStart').evaluate(el=>el.getBoundingClientRect().bottom<innerHeight));assert.ok(await p.locator('#prrClassic').isHidden());
  // Classic online is an entry into genuine private Rift co-op, never a local AI receipt.
  await tap('#classicToggle');await p.locator('#roomCode').fill('RFT123');await p.locator('#mode').selectOption('online');await tap('#start');
  assert.ok(await p.locator('#prrClassic').isHidden());assert.ok(await p.locator('#riftNetwork').isVisible());assert.equal(await p.locator('#riftMode').inputValue(),'coop');assert.equal(await p.locator('#riftRoomCode').inputValue(),'RFT123');
  assert.notEqual(await active(),'true');await tap('#riftStart');assert.match(await p.locator('#riftNetState').textContent(),/create or join a private room first/i);assert.notEqual(await active(),'true');
  await tap('#classicToggle');assert.ok(await p.locator('#riftNetwork').isHidden());await tap('#joinRoom');assert.ok(await p.locator('#prrClassic').isHidden());assert.ok(await p.locator('#riftNetwork').isVisible());
  await p.locator('#riftMode').selectOption('expedition');assert.ok(await p.locator('#riftNetwork').isHidden());await tap('#riftStart');
  assert.equal(await active(),'true');assert.ok(await p.locator('#riftCanvas').evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return a.some(v=>v>100)}));
  if(capture)await capture(p,'entry');let snap=await save();let dir=routeRift(snap,snap.players.host,snap.shards[0])[0];await tap('[data-rift-dir="'+dir+'"]');let now=await save();assert.notEqual(now.players.host,snap.players.host,'native touch moves player');
  const nextDir=routeRift(now,now.players.host,snap.shards[0])[0];if(nextDir){const b=await p.locator('#riftJoystick').boundingBox();const dx=nextDir==='left'?-28:nextDir==='right'?28:0,dy=nextDir==='up'?-28:nextDir==='down'?28:0;await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2+dx,b.y+b.height/2+dy);await p.mouse.up();assert.notEqual((await save()).players.host,now.players.host,'direct analog stick drag moves the explorer');}
  await tap('#riftPause');const frozen=await save();await p.waitForTimeout(1050);assert.deepEqual(await save(),frozen);assert.equal(await active(),'false');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#riftResume').waitFor();assert.deepEqual(await save(),frozen);await tap('#riftResume');assert.equal(await active(),'true');
  for(let stage=1;stage<=5;stage++){
   const snap=await save();assert.equal(snap.stage,stage);for(const dest of [...snap.shards,snap.gate]){let current=await save();if(current.collected.includes(dest)&&dest!==snap.gate)continue;for(const d of routeRift(current,current.players.host,dest))await p.keyboard.press(arrows[d]);}
   assert.equal(await p.locator('#riftShards').textContent(),'3/3');for(const glyph of snap.code)await tap('[data-rift-glyph="'+glyph+'"]');assert.equal(await p.locator('#riftRelayProgress').textContent(),'3/3');if(capture&&stage>=2)await capture(p,'stage-'+stage);
   await tap('#riftGate');if(stage<5)assert.equal(await p.locator('#riftExpedition').getAttribute('data-stage'),String(stage+1));
  }
  assert.equal(await active(),'false');assert.match(await p.locator('#riftOverlay').textContent(),/DIMENSION ESCAPED/);assert.equal(await p.locator('#riftClears').textContent(),'1');assert.ok(Number((await p.locator('#riftBest').textContent()).replaceAll(',',''))>5000);
  await p.locator('#riftMode').selectOption('trial');await tap('#riftStart');assert.ok(Number(await p.locator('#riftTime').textContent())<60);const beforePhase=await save();await tap('#riftPhase');assert.equal((await save()).players.host,beforePhase.players.host+2);assert.ok(Number(await p.locator('#riftPower').textContent())<=85);await tap('#riftPulse');assert.match(await p.locator('#riftFeedback').textContent(),/FROZEN/);await tap('#riftAbort');assert.equal(await active(),'false');assert.equal(await p.locator('#riftClears').textContent(),'1');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2));
  assert.deepEqual(errors,[]);console.log('PORTAL_RIFT_BROWSER_PASS',width,'natural five-dimension escape, touch/keyboard, pause/reload, glyphs, trial, pulse, and safe abort');
 }finally{await ctx.close()}
}
