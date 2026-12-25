import assert from 'node:assert/strict';
export async function testAuraShinobi(p){
 const epoch=new Date('2026-01-01T00:00:00Z');await p.clock.install({time:epoch});await p.clock.pauseAt(new Date(epoch.getTime()+60000));
 await p.locator('#mode').selectOption('local');await p.locator('#start').dispatchEvent('click');
 const arena=p.locator('#arena'),hp=()=>arena.getAttribute('data-enemy-hp').then(Number),x=()=>arena.getAttribute('data-player-x').then(Number),cue=()=>p.locator('#fightCue').textContent();
 const tap=k=>p.locator('[data-action='+k+']').tap();
 await p.clock.runFor(100);const full=await hp();assert.equal(await p.locator('#battleCanvas').evaluate(c=>c.width>1&&c.height>1&&c.width*c.height<=650000),true);
 await tap('light');await p.clock.runFor(470);assert.equal(await hp(),full);assert.match(await cue(),/OUT OF REACH/);
 // The actual analog stick is a held pointer, not a decorative image.
 const stick=p.locator('#stick');const box=await stick.boundingBox();assert.ok(box);
 const before=await x();const touch=await p.context().newCDPSession(p),cx=box.x+box.width/2,cy=box.y+box.height/2;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy,id:0}]});
 await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx+box.width*.37,y:cy,id:0}]});
 await p.clock.runFor(1750);assert.ok(await x()>before+24,'joystick must advance');
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.clock.runFor(250);
 const stopped=await x();assert.ok(Number(await arena.getAttribute('data-enemy-x'))-stopped<=13,'joystick must close to melee range');await p.clock.runFor(250);assert.ok(Math.abs(await x()-stopped)<1,'release must stop movement');
 await tap('light');await p.clock.runFor(55);assert.equal(await hp(),full,'damage must follow windup');await p.clock.runFor(120);assert.ok(await hp()<full,'accurate close strike must land');const hit=await hp();await p.clock.runFor(230);await tap('low');await p.clock.runFor(235);assert.ok(await hp()<hit);assert.match(await cue(),/2 HIT COMBO/);await p.clock.runFor(260);
 await tap('jump');await p.clock.runFor(200);assert.ok(Number(await arena.getAttribute('data-player-y'))>3);
 await p.clock.runFor(900);await p.locator('#pause').dispatchEvent('click');const frozen=await p.locator('#clock').textContent();await p.clock.runFor(1500);assert.equal(await p.locator('#clock').textContent(),frozen);assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');await p.locator('#again').dispatchEvent('click');await p.clock.runFor(50);assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'true');
 for(const [width,height] of [[320,568],[390,844]]){await p.setViewportSize({width,height});await p.clock.runFor(100);const layout=await p.evaluate(()=>[...document.querySelectorAll('#stick,[data-action],#resign,#pause')].map(el=>{const b=el.getBoundingClientRect();return {id:el.id||el.getAttribute('data-action'),x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom}}));assert.ok(layout.every(b=>b.x>=0&&b.x+b.w<=width+1&&b.y>=0&&b.bottom<=height+1&&b.h>=44),JSON.stringify(layout));}
 await p.clock.resume();await p.locator('#resign').dispatchEvent('click');assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');assert.ok(await p.locator('#start').isVisible());
 // Existing guest progress remains readable; all four nodes spend exactly
 // their own cost and become real match attributes on reload.
 await p.evaluate(()=>localStorage.setItem('rb-aura-shinobi-clash',JSON.stringify({stage:2,wins:1,skillPoints:12,unlocked:[],fighter:'aura-heir',bestCombo:2,best:900})));
 await p.reload({waitUntil:'domcontentloaded'});await p.locator('#skillBalance').waitFor();assert.equal(await p.locator('#skillBalance').textContent(),'12 SP');
 await p.setViewportSize({width:390,height:844});
 for(const key of ['power','aura','guard','ultimate'])await p.locator('[data-skill='+key+']').click();
 assert.equal(await p.locator('#skillBalance').textContent(),'0 SP');await p.reload({waitUntil:'domcontentloaded'});await p.locator('#skillBalance').waitFor();assert.equal(await p.locator('[data-skill]:disabled').count(),4);
 await p.locator('#start').click();assert.match(await p.locator('#pHealth').textContent(),/123 \/ 123/);assert.match(await p.locator('#meter').textContent(),/138 \/ 138/);assert.equal(await p.locator('[data-action=ultimate]').isDisabled(),false);await p.locator('#resign').click();
 console.log('AURA_SHINOBI_BROWSER_PASS actual touch joystick, release, hit range, windup, high/low chain, aerial, pause, 320/390 portrait and exit');
}
