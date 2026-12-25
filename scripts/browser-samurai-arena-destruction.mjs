import assert from 'node:assert/strict';
// Exercises actual touch input, physics, delayed power contact and reset.
export async function testSamuraiArenaDestruction(ctx,origin){
 const p=await ctx.newPage(),board=p.locator('#fightCanvas'),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try {
 await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
 await p.locator('#havocLoadout').tap();await p.locator('#discipline').selectOption('earth');
 await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
 await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});
 const step=p.clock.runFor.bind(p.clock),action=k=>p.locator('[data-action='+k+']');
 const read=()=>p.evaluate(()=>{const b=document.querySelector('#fightCanvas').dataset;const hp=Number(document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow'))+100*Number(document.querySelector('#p2Reserve').dataset.stocks);return {x:+b.p1X,y:+b.p1Y,r:+b.p2X,ry:+b.p2Y,right:+b.rightGate,left:+b.leftGate,fractures:+b.floorFractures,pose:b.p1Pose,rpose:b.p2Pose,hp,aura:parseFloat(document.querySelector('#aura1').style.width),cue:document.querySelector('#fightCue').textContent,active:document.querySelector('#app').dataset.gameplayActive}});
 async function approachWall(){
  await step(48);
  let a;
  for(let i=0;i<150;i++){
   a=await read();if(a.cue==='Wall rebound · High Strike to juggle')return a;if(a.active!=='true')break;
   const gap=a.r-a.x;if(Math.abs(gap)>20){const key=gap>0?'d':'a';await p.keyboard.down(key);await step(80);await p.keyboard.up(key);}
   a=await read();
   if(a.y>2||a.ry>2){if(a.y===0)await p.keyboard.press('w');await action('quick').tap({force:true});await step(130);}
   else {const dir=a.r>a.x?'d':'a';await p.keyboard.down(dir);await action('heavy').tap({force:true});await step(152);await p.keyboard.up(dir);}
  }
  throw Error('no wall rebound '+JSON.stringify(a));
 }
 const bounce=await approachWall();assert.equal(bounce.right,1);

 await action('quick').tap({force:true});let follow=await read();
 for(let i=0;i<15&&follow.hp>=bounce.hp;i++){await step(16);follow=await read();}
 assert.ok(follow.hp<bounce.hp&&follow.pose==='air-follow');
 await action('heavy').tap({force:true});let finish=await read();
 for(let i=0;i<22&&finish.hp>=follow.hp;i++){await step(16);finish=await read();}
 assert.ok(finish.hp<follow.hp);assert.match(finish.cue,/Skyfall/);

 for(let i=0;i<25&&!(await read()).fractures;i++)await step(16);
 const fracture=await read();assert.ok(fracture.fractures>0,'Confirmed Skyfall landing creates fracture');console.log('HAVOC_FLOOR_LANDING_PASS',fracture);
 await p.locator('#reset').evaluate(el=>el.click());await step(48);
 assert.equal((await read()).fractures,0,'New round restores floor');
 const second=await approachWall();assert.equal(second.right,1);

 for(let i=0;i<65;i++){let a=await read();if(a.y<2&&a.ry<2&&(a.pose==='idle'||a.pose==='walk')&&a.r>=301&&a.aura>=60){break;}await step(16);}
 const beforePower=await read();await action('special').tap({force:true});const start=await read();assert.equal(start.hp,beforePower.hp,'Power no early damage');
 let destroyed=null;
 for(let i=0;i<28;i++){await step(16);const a=await read();if(a.right===0){destroyed=a;break;}}
assert.ok(destroyed&&destroyed.hp<beforePower.hp,'Clean power pushes through gate and breaks it');
 console.log('HAVOC_POWER_GATE_PASS',JSON.stringify({beforePower,destroyed}));
 assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
