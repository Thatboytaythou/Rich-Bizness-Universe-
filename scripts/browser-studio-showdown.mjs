import assert from 'node:assert/strict';
import {testStudioRelay} from './browser-studio-relay.mjs';
import {studioRelayPeer,studioRelayScore} from '../apps/web/src/pages/games/studio-showdown-relay.ts';
import {makeChart} from '../apps/web/src/pages/games/studio-showdown-engine.ts';
export async function testStudioShowdown(browser,origin,{width=390,capture}={}){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];
 try{
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());p.on('pageerror',e=>errors.push(e.message));
 const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));
 await p.addInitScript(()=>{if(!localStorage.getItem('rb-studio-showdown-v1'))localStorage.setItem('rb-studio-showdown-v1',JSON.stringify({chapter:1,best:999999,fans:9000,xp:100,level:1,maxCombo:75,upgrades:[],legacyMarker:'untouched'}));});
 await p.goto(origin+'/studio-showdown.html',{waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rb-studio-showdown-v1')));
 const num=async s=>Number((await p.locator(s).textContent()).replace(/[^0-9]/g,''));
 const touch=async s=>{const hit=await p.locator(s).evaluate(b=>{const before=b.getBoundingClientRect();if(before.top<0||before.bottom>innerHeight)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return{x,y,ok:!b.disabled&&b.contains(document.elementFromPoint(x,y))};});assert.ok(hit.ok,'actual unobstructed pad '+s);await p.touchscreen.tap(hit.x,hit.y);};
 assert.equal(await num('#careerCombo'),75);if(capture)await capture(p,'launch');
 const owner='owner',friend='friend',members=[{user_id:owner,role:'host',status:'active'},{user_id:friend,role:'player',status:'ready'}];
 assert.equal(studioRelayPeer(owner,members,[owner,friend]),friend);assert.equal(studioRelayPeer(owner,members,[owner,'outsider']),null);assert.equal(studioRelayPeer(owner,members,[friend]),null);assert.equal(studioRelayPeer(owner,[members[0],{...members[1],status:'left'}],[owner,friend]),null);assert.equal(studioRelayPeer(owner,[...members,{user_id:'third',role:'player',status:'active'}],[owner,friend]),null);assert.equal(studioRelayScore(-1),false);assert.equal(studioRelayScore('99'),false);assert.equal(studioRelayScore(99),true);
 const beforeRelay=await saved();await p.locator('#mode').selectOption('online');await touch('#start');assert.match(await p.locator('#log').textContent(),/AUTHORIZED FRIEND/);assert.notEqual(await p.locator('#app').getAttribute('data-gameplay-active'),'true');assert.deepEqual(await saved(),beforeRelay);await p.locator('#mode').selectOption('campaign');
 await touch('[data-up=timing]');assert.equal((await saved()).fans,5000);await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.ok((await saved()).upgrades.includes('timing'));
 await p.locator('#difficulty').selectOption('1');await touch('#start');
 const mini=p.locator('#rb-omni-mini');await mini.waitFor({state:'hidden'});assert.ok(await p.locator('#finisher').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+1&&document.querySelector('.ss-hud').getBoundingClientRect().top>=0),'portrait HUD and controls must fit');assert.ok(await p.locator('#arena').evaluate(b=>b.width*b.height<=1100000));
 const chart=makeChart(1,1,'campaign'),data=async key=>Number(await p.locator('#app').getAttribute('data-studio-'+key));
 await p.clock.fastForward(1000);if(capture)await capture(p,'active');
 await touch('#pause');await mini.waitFor({state:'visible'});const frozen=await data('time');await p.clock.fastForward(4000);assert.equal(await data('time'),frozen);await touch('#resume');await mini.waitFor({state:'hidden'});
 let t=frozen,aura=false,gold=false;
 for(const [i,n] of chart.notes.entries()){
  if(n.at<t)continue;await p.clock.fastForward(n.at-t);t=n.at;
  if(i===1)await p.keyboard.press(['a','s','k','l'][n.lane]);else await touch('[data-lane="'+n.lane+'"]');
  assert.equal(await data('hits'),i+1,'real timing input scores exactly once on chart note '+i);
  if(i===0){const score=await num('#score');await touch('[data-lane="'+n.lane+'"]');assert.equal(await num('#score'),score);}
  if(i===3){await touch('#ability');aura=true;assert.ok(await num('#energy')<45);if(capture)await capture(p,'aura');}
  if(!gold&&i>3&&await p.locator('#finisher').isEnabled()){await touch('#finisher');gold=true;if(capture)await capture(p,'gold');}
 }
 assert.ok(aura&&gold);await p.clock.fastForward(chart.duration-t+32);await p.locator('#start').waitFor();await mini.waitFor({state:'visible'});
 assert.equal((await saved()).chapter,2);assert.equal((await saved()).best,999999);assert.equal((await saved()).maxCombo,75);assert.equal((await saved()).legacyMarker,'untouched');if(capture)await capture(p,'result');
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#start').waitFor();assert.match(await p.locator('#title').textContent(),/SMOKE SYNDICATE/);assert.equal(await num('#careerCombo'),75);
 const prior=await saved();await touch('#start');await p.clock.fastForward(700);await touch('#pause');await touch('#abort');assert.deepEqual(await saved(),prior);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
 console.log('STUDIO_SHOWDOWN_BROWSER_PASS',width,'real touch, keyboard, frame-independent chart, duplicate rejection, powers, pause/reload, career preserved');
 }finally{await ctx.close()}
 await testStudioRelay(browser,origin);
}
