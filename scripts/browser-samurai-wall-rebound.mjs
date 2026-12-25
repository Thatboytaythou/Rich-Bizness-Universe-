import assert from 'node:assert/strict';

// Drive the real arena with movement and touch buttons; no debug state,
// HP injection, or direct simulation calls.
export async function testSamuraiWallRebound(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click();});
  const step=p.clock.runFor.bind(p.clock),action=k=>p.locator('[data-action='+k+']');
  const read=()=>p.evaluate(()=>{
   const b=document.querySelector('#fightCanvas').dataset;
   const hp=Number(document.querySelector('#p2Life').parentElement.getAttribute('aria-valuenow'))+100*Number(document.querySelector('#p2Reserve').dataset.stocks);
   return {x:+b.p1X,y:+b.p1Y,r:+b.p2X,ry:+b.p2Y,right:+b.rightGate,left:+b.leftGate,pose:b.p1Pose,rpose:b.p2Pose,hp,cue:document.querySelector('#fightCue').textContent,active:document.querySelector('#app').dataset.gameplayActive};
  });
  await step(48);
  let bounce=null;
  for(let i=0;i<110;i++){
   let a=await read();
   if(a.cue==='Wall rebound · High Strike to juggle'){bounce=a;break;}
   if(a.active!=='true')break;
   const gap=a.r-a.x;
   if(Math.abs(gap)>20){const key=gap>0?'d':'a';await p.keyboard.down(key);await step(80);await p.keyboard.up(key);}
   a=await read();
   if(a.y>2||a.ry>2){if(a.y===0)await p.keyboard.press('w');await action('quick').tap({force:true});await step(130);}
   else{
    const dir=a.r>a.x?'d':'a';
    await p.keyboard.down(dir);await action('heavy').tap({force:true});await step(152);await p.keyboard.up(dir);
   }
  }
  assert.ok(bounce,'A grounded advancing high kick against the gate triggers a real wall rebound');
  assert.equal(bounce.right,1,'Rival collision cracks, not destroys, the gate');
  assert.equal(bounce.left,2);
  assert.ok(bounce.y>0&&bounce.ry>0&&bounce.hp<300,'Both fighters are airborne after a genuine damaging contact');
  assert.equal(bounce.rpose,'hit');
  await action('quick').tap({force:true});
  let follow=await read();
  for(let i=0;i<15&&follow.hp>=bounce.hp;i++){await step(16);follow=await read();}
  assert.ok(follow.hp<bounce.hp&&follow.pose==='air-follow','Wall rebound connects into a real aerial strike');
  assert.match(follow.cue,/Skyfall \/ Low Kick: Crosswind/);
  await action('heavy').tap({force:true});
  let finish=await read();
  for(let i=0;i<22&&finish.hp>=follow.hp;i++){await step(16);finish=await read();}
  assert.ok(finish.hp<follow.hp,'The airborne finisher applies additional damage');
  assert.match(finish.cue,/Skyfall/);
  assert.equal(finish.active,'true','A wall combo is not an instant kill or round reset');
  console.log('HAVOC_WALL_REBOUND_PASS',JSON.stringify({bounce,follow,finish}));
  // The rival has the same wall attack, but the player's existing paid
  // Aura Break remains a real defensive answer to the launch.
  await p.locator('#reset').evaluate(el=>el.click());await step(48);
  const own=()=>p.evaluate(()=>{
   const b=document.querySelector('#fightCanvas').dataset;
   return {x:+b.p1X,y:+b.p1Y,ry:+b.p2Y,left:+b.leftGate,pose:b.p1Pose,wind:b.p2Wind,
    cue:document.querySelector('#fightCue').textContent,aura:parseFloat(document.querySelector('#aura1').style.width),
    hp:Number(document.querySelector('#p1Life').parentElement.getAttribute('aria-valuenow'))+100*Number(document.querySelector('#p1Reserve').dataset.stocks)};
  });
  await p.keyboard.down('a');await step(590);await p.keyboard.up('a');
  let rivalBounce=null;
  for(let i=0;i<600;i++){
   const a=await own();
   if(a.cue==='Rival wall rebound · Guard to break'){rivalBounce=a;break;}
   if(a.left===0)break;
   if((a.wind==='low-kick'||a.wind==='low-strike')&&a.pose!=='guard-low'&&a.pose!=='hit'){
    await p.keyboard.down('s');await step(16);await action('guard').tap({force:true});await p.keyboard.up('s');
   }
   await step(16);
  }
  assert.ok(rivalBounce&&rivalBounce.left===1&&rivalBounce.y>0&&rivalBounce.hp<300,'CPU can rebound the player using actual contact');
  await action('guard').tap({force:true});await step(16);
  const escaped=await own();
  assert.equal(escaped.cue,'Aura Break · 24 Aura spent');
  assert.equal(escaped.aura,rivalBounce.aura-24);
  assert.equal(escaped.hp,rivalBounce.hp,'Guard escape spends Aura, not health');
  console.log('HAVOC_WALL_ESCAPE_PASS',JSON.stringify({before:rivalBounce,after:escaped}));

 }finally{await p.close();}
}
