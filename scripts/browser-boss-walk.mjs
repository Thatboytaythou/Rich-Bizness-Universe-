import assert from 'node:assert/strict';
export async function testBossWalk(p){
 await p.locator('#mode').selectOption('local');await p.locator('#start').click();
 const arena=p.locator('#arena'),hp=()=>p.locator('#eHp').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
 const before=await hp(),x=Number(await arena.getAttribute('data-player-x'));await p.locator('[data-action=jab]').tap();await p.waitForTimeout(350);assert.equal(await hp(),before,'miss cannot damage far-away rival');
 const stick=await p.locator('#stick').boundingBox();assert.ok(stick);const touch=await p.context().newCDPSession(p);
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width*.88,y:stick.y+stick.height*.5,id:1}]});
 await p.waitForFunction(()=>Number(document.querySelector('#arena').dataset.enemyX)-Number(document.querySelector('#arena').dataset.playerX)<13);await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok(Number(await arena.getAttribute('data-player-x'))>x+20,'held joystick moves fighter into range');const img=await p.locator('#battleCanvas').evaluate(c=>c.toDataURL());await p.locator('[data-action=jab]').tap();await p.waitForFunction(h=>Number(document.querySelector('#eHp').parentElement.getAttribute('aria-valuenow'))<h,before);
 assert.notEqual(await p.locator('#battleCanvas').evaluate(c=>c.toDataURL()),img,'real contact changes rendered frame');await p.waitForTimeout(220);await p.locator('[data-action=hook]').tap();await p.waitForFunction(()=>document.querySelector('#combo').textContent.startsWith('2 '));
 await p.locator('#pause').tap();assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');const time=await p.locator('#clock').textContent();await p.waitForTimeout(1100);assert.equal(await p.locator('#clock').textContent(),time);await p.locator('#again').tap();
 for(const [width,height] of [[320,568],[390,844]]){await p.setViewportSize({width,height});await p.waitForTimeout(80);const bounds=await p.evaluate(()=>[...document.querySelectorAll('#stick,.bwb-actions button,.bwb-left .bwb-row button,#resign')].map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,height:r.height}}));assert.ok(bounds.every(r=>r.left>=0&&r.right<=width+1&&r.bottom<=height+1&&r.height>=44),JSON.stringify(bounds));}
 assert.equal(await p.locator('[data-action=finisher]').getAttribute('data-ready'),'false');await p.locator('#resign').tap();assert.equal(await p.locator('#app').getAttribute('data-gameplay-active'),'false');assert.ok(await p.locator('#lobby').isVisible());console.log('BOSS_WALK_BROWSER_PASS held touch movement, actual range, contact FX, live combo, pause, compact portrait controls and exit');
}
