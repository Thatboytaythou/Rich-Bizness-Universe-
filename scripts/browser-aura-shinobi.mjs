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
 // A collision, not an extra menu button, opens the two-sided tap duel.
 await p.locator('#resign').dispatchEvent('click');await p.setViewportSize({width:390,height:844});await p.locator('#start').dispatchEvent('click');await p.clock.runFor(100);
 const clash=p.locator('#clashPanel');const rivalBefore=await hp();await p.evaluate(()=>document.activeElement?.blur());await p.keyboard.down('j');
 const stick2=await p.locator('#stick').boundingBox();assert.ok(stick2);const xx=stick2.x+stick2.width/2,yy=stick2.y+stick2.height/2;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xx,y:yy,id:0}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:xx+stick2.width*.37,y:yy,id:0}]});await p.clock.runFor(1150);
 assert.ok(await clash.isVisible(),'two moving fighters must collide and clash');assert.equal(await p.locator('#clashKind').textContent(),'COLLISION CLASH');await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.keyboard.up('j');
 await p.clock.runFor(950);assert.equal(await clash.getAttribute('data-phase'),'tapping');assert.ok(await p.locator('[data-action=heavy]').isDisabled());
 const tapClash=async id=>{const b=await p.locator(id).boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.clock.runFor(100);};
 await p.setViewportSize({width:320,height:568});await p.clock.runFor(80);
 const compact=await p.evaluate(()=>[...document.querySelectorAll('#clashTap,#clashTap2')].every(el=>{const r=el.getBoundingClientRect(),arena=document.querySelector('#arena').getBoundingClientRect();return r.height>=44&&r.left>=arena.left-1&&r.right<=arena.right+1&&r.bottom<=innerHeight;}));assert.ok(compact,'clash taps fit the compact portrait arena');
 await p.setViewportSize({width:390,height:844});await p.clock.runFor(80);
 // The arena itself accepts a tap in each player's half, not only its button.
 const cb=await clash.boundingBox();assert.ok(cb);await p.touchscreen.tap(cb.x+cb.width*.23,cb.y+cb.height*.50);await p.clock.runFor(100);
 for(let i=0;i<8;i++)await tapClash('#clashTap');await p.touchscreen.tap(cb.x+cb.width*.77,cb.y+cb.height*.50);await p.clock.runFor(100);for(let i=0;i<2;i++)await tapClash('#clashTap2');
 assert.equal(await clash.getAttribute('data-own'),'9');assert.equal(await clash.getAttribute('data-rival'),'3');assert.equal(await hp(),rivalBefore,'clash damage waits for the contest result');if(process.env.RB_AURA_CLASH_SCREENSHOT)await p.screenshot({path:process.env.RB_AURA_CLASH_SCREENSHOT});
 await p.clock.runFor(4000);assert.ok(await clash.isHidden());assert.ok(await hp()<rivalBefore);assert.match(await cue(),/WINS CLASH/);
 await p.locator('#resign').dispatchEvent('click');await p.locator('#start').dispatchEvent('click');await p.clock.runFor(50);
 await p.locator('[data-action=technique]').dispatchEvent('click');await p.locator('[data-p2=technique]').dispatchEvent('click');await p.clock.runFor(70);assert.ok(await clash.isVisible());assert.equal(await p.locator('#clashKind').textContent(),'AURA CLASH');
 await p.clock.resume();await p.locator('#resign').dispatchEvent('click');assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');assert.ok(await p.locator('#start').isVisible());console.log('AURA_SHINOBI_CLASH_BROWSER_PASS: two-sided collision, nine versus three actual touch taps, no premature damage, winner impact and competing power clash');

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
