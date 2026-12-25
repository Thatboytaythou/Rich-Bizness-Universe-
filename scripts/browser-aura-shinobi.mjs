import assert from 'node:assert/strict';
export async function testAuraShinobi(p){
 const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));
 await p.locator('#mode').selectOption('local');await p.locator('#start').dispatchEvent('click');
 const arena=p.locator('#arena'),clash=p.locator('#clashPanel'),seals=()=>Promise.all([arena.getAttribute('data-own-seals').then(Number),arena.getAttribute('data-rival-seals').then(Number)]);
 assert.equal(await p.locator('[data-action],[data-p2],#pHp,#eHp,#stick').count(),0,'pure clash has no ordinary fighting controls or health bars');
 await p.clock.runFor(100);assert.ok(await p.locator('#battleCanvas').evaluate(c=>c.width>1&&c.height>1&&c.width*c.height<=650000));const before=Number(await arena.getAttribute('data-player-x'));assert.equal(await p.locator('#battleCanvas').getAttribute('data-arena-theme'),'jade');
 await p.clock.runFor(500);assert.ok(Number(await arena.getAttribute('data-player-x'))>before,'fighters automatically rush toward contact');assert.ok(await clash.isVisible(),'collision is automatic, not a menu button');assert.equal(await clash.getAttribute('data-phase'),'ready');
 assert.ok(await p.locator('#clashTap').isDisabled(),'ready window denies early taps');
 const act=async(id)=>{const b=await p.locator(id).boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.clock.runFor(100);};
 await p.clock.runFor(1000);assert.equal(await clash.getAttribute('data-phase'),'tapping');
 for(const [width,height] of [[320,568],[390,844]]){await p.setViewportSize({width,height});await p.clock.runFor(80);const layout=await p.evaluate(()=>[...document.querySelectorAll('#clashTap,#clashTap2,#pause,#resign')].map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,h:r.height}}));assert.ok(layout.every(r=>r.x>=0&&r.y>=0&&r.r<=width+1&&r.b<=height+1&&r.h>=44),JSON.stringify(layout));}
 const canvasBefore=await p.locator('#battleCanvas').evaluate(c=>c.toDataURL());const box=await clash.boundingBox();assert.ok(box);await p.touchscreen.tap(box.x+box.width*.2,box.y+box.height*.50);await p.clock.runFor(100);
 for(let i=0;i<8;i++)await act('#clashTap');for(let i=0;i<3;i++)await act('#clashTap2');assert.equal(await clash.getAttribute('data-own'),'9');assert.equal(await clash.getAttribute('data-rival'),'3');assert.deepEqual(await seals(),[0,0],'winner seal cannot be awarded before contest ends');assert.match(await p.locator('#clashLead').textContent(),/P1 LEADS/);assert.ok(Number(await p.locator('#battleCanvas').getAttribute('data-clash-pressure'))>0);assert.ok(Number(await p.locator('#battleCanvas').getAttribute('data-surge-count'))<=12);assert.notEqual(await p.locator('#battleCanvas').evaluate(c=>c.toDataURL()),canvasBefore,'accepted taps change actual rendered power geometry');
 // A held key is not a rapid tap cheat. Pause also freezes the contest clock.
 await p.keyboard.down('Space');await p.clock.runFor(250);await p.keyboard.down('Space');await p.clock.runFor(100);await p.keyboard.up('Space');assert.equal(await clash.getAttribute('data-own'),'10');
 await p.locator('#pause').dispatchEvent('click');const time=await p.locator('#clashClock').textContent();await p.clock.runFor(1700);assert.equal(await p.locator('#clashClock').textContent(),time);assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');await p.locator('#again').dispatchEvent('click');await p.clock.runFor(50);
 await p.clock.runFor(4100);assert.deepEqual(await seals(),[1,0]);assert.ok(await p.locator('#pSeals .earned').count()===1);
 // Continue playing the actual arena, not a separate menu: next collisions
 // automatically happen and three won power locks end the series.
 for(let round=2;round<=3;round++){for(let n=0;n<60&&await clash.getAttribute('data-phase')!=='tapping';n++)await p.clock.runFor(100);assert.equal(await clash.getAttribute('data-phase'),'tapping');assert.equal(await p.locator('#battleCanvas').getAttribute('data-arena-theme'),round===2?'ember':'astral');assert.ok(Number(await p.locator('#battleCanvas').getAttribute('data-cached-realms'))<=4);for(let j=0;j<6;j++)await act('#clashTap');await p.clock.runFor(5100);assert.deepEqual(await seals(),[round,0]);}
 assert.ok(await p.locator('#roundScreen').isVisible());assert.match(await p.locator('#roundTitle').textContent(),/P1 WINS/);assert.equal(await p.locator('#roundSigil .earned').count(),3);assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');await p.clock.resume();await p.locator('#backLobby').click();
 // Preserve previous progress keys, and ensure the four legacy mastery flags
 // unlock visual effects only, never a competing stroke or health control.
 await p.evaluate(()=>localStorage.setItem('rb-aura-shinobi-clash',JSON.stringify({stage:2,wins:1,skillPoints:12,unlocked:[],fighter:'aura-heir',bestCombo:2,best:900})));
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#skillBalance').waitFor();assert.equal(await p.locator('#skillBalance').textContent(),'12 SP');
 for(const key of ['power','aura','guard','ultimate'])await p.locator('[data-skill='+key+']').click();assert.equal(await p.locator('#skillBalance').textContent(),'0 SP');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#skillBalance').waitFor();assert.equal(await p.locator('[data-skill]:disabled').count(),4);await p.locator('#start').click();assert.equal(await p.locator('[data-action],#pHp,#eHp').count(),0);await p.locator('#resign').click();
 console.log('AURA_SHINOBI_CLASH_BROWSER_PASS automatic collision, whole-arena rapid taps, no early award, equal tap controls, three-seal match and actual winner');
 console.log('AURA_REALM_BROWSER_PASS actual tap-controlled canvas pixels, live pressure feedback, three realm changes, bounded cache and surge particles, victory seals');
 console.log('AURA_SHINOBI_BROWSER_PASS tap-only portrait 320/390, frame cap, pause, held-key protection, saved cosmetic mastery and exit');
}
