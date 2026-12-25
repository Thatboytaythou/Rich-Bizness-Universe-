import assert from 'node:assert/strict';
export async function testSamuraiLocomotion(ctx,origin){
 for(const [width,height] of [[390,844],[320,568]]){
 const p=await ctx.newPage();try{
 await p.setViewportSize({width,height});await p.emulateMedia({reducedMotion:'no-preference'});await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').waitFor({state:'attached'});
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
 await p.locator('#mode').selectOption('training');await p.locator('#fighterA').selectOption('element:air');await p.locator('#discipline').selectOption('air');await click('#start');await step(48);
 await click('#havocPause');await click('#battleSetup');await p.locator('#sparring').uncheck();await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
 const cd=await ctx.newCDPSession(p),board=p.locator('#fightCanvas'),read=()=>board.evaluate(c=>({x:+c.dataset.p1X,y:+c.dataset.p1Y,pose:c.dataset.p1Pose,fx:c.dataset.p1Footwork?JSON.parse(c.dataset.p1Footwork):null,raster:+c.dataset.rasterScale,pixels:c.width*c.height,detail:c.dataset.fighterDetail,camLeft:+c.dataset.cameraLeft,camWidth:+c.dataset.cameraWidth}));
 const box=await p.locator('#stick').boundingBox();assert.ok(box);
 const touch=async(type,ratio)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+box.width*ratio,y:box.y+box.height*.5,id:1}]});
 const first=await read();assert.equal(first.detail,'faceted-rig');assert.ok(first.raster>=2&&first.pixels<=540000,'Practice high-res bounded raster');
 await touch('touchStart',.88);const moves=[];
 for(let i=0;i<13;i++){await step(32);const f=await read();if(f.fx)moves.push(f);}
 await touch('touchEnd');await step(48);const arrived=await read();
 assert.ok(arrived.x>first.x+12,'Physical touch stick moves the fighter');assert.ok(moves.length>=5&&new Set(moves.map(f=>f.fx.phase)).size>=4,'Actual walking render phase advances');
 assert.ok(moves.every(f=>f.fx.plantA||f.fx.plantB),'At least one boot planted');
 let stable=0;for(let i=3;i<moves.length;i++){const a=moves[i-1].fx,b=moves[i].fx;if(a.plantA&&b.plantA&&Math.abs(a.footA-b.footA)<1.6)stable++;if(a.plantB&&b.plantB&&Math.abs(a.footB-b.footB)<1.6)stable++;}
 assert.ok(stable>=2,'Rendered stance foot remains planted in world space during movement');
 await step(160);assert.equal((await read()).x,arrived.x,'No movement after release');
 await touch('touchStart',.12);await step(320);await touch('touchEnd');await step(48);assert.ok((await read()).x<arrived.x-8,'Retreat works');
 await p.locator('[data-action=flight]').tap();await step(120);assert.ok((await read()).y>0,'Flight uses genuine vertical motion');
 const flightStart=await read();await touch('touchStart',.88);await step(160);await touch('touchEnd');await step(32);const flightMove=await read();assert.ok(flightMove.x>flightStart.x+5,'Flight permits faster directional steering');await p.locator('[data-action=dash]').tap();await step(80);const flightDash=await read();assert.ok(flightDash.x>flightMove.x+10&&flightDash.pose==='dash','Actual dash can break out of hovering flight');
 await step(1000);await touch('touchStart',.12);
 for(let i=0;i<100;i++){if((await read()).x<=16)break;await step(32);}
 await step(250);const wall=await read();assert.equal(wall.x,16);assert.ok(wall.fx?.plantA&&wall.fx?.plantB,'Both boots settle at the arena wall even with direction held');
 await touch('touchEnd');await step(48);
 const final=await read();assert.ok(final.pixels<=540000&&final.camLeft<=final.x&&final.x<=final.camLeft+final.camWidth,'Airborne fighter stays inside bounded camera');
 console.log('BROWSER_FOOTWORK_PASS',width,height,'forward, retreat, real planted boot, flight and bounded raster',final.raster,final.pixels);
 }finally{await p.close();}
 }
}
