import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';

export async function testSamuraiStrikeSpacing(ctx,origin,{baseline=false}={}){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
  const health=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const pos=i=>board.getAttribute('data-p'+i+'-x').then(Number);
  const gap=async()=>Math.abs(await pos(1)-await pos(2));
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p);
  async function prep(stance,target){
   await selectBattleSetting(p,'#accuracyPose',stance);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');
   for(let t=0;t<1500&&(await gap())>target;t+=16)await step(16);
   await p.keyboard.up('d');
   const distance=await gap();assert.ok(distance<=target&&distance>target-2.3,'Controlled starting gap: '+distance);
  }
  async function strike(kind,expected,hp,withStick=false,limit=20){
   const action=p.locator('[data-action='+kind+']'),before=await pos(1);
   if(withStick){
    const a=await p.locator('#stick').boundingBox(),b=await action.boundingBox();
    assert.ok(a&&b);
    const thumb={x:a.x+a.width*.88,y:a.y+a.height*.5,id:1},button={x:b.x+b.width*.5,y:b.y+b.height*.5,id:2};
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]});
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,button]});
   }else await action.tap();
   for(let t=0;t<180&&await cue.textContent()!==expected;t+=16)await step(16);
   if(withStick)await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.equal(await cue.textContent(),expected,kind);
   assert.equal(await health(),hp,kind+' changes actual health');
   const advance=(await pos(1))-before;assert.ok(advance<=limit,'Strike never snaps to the rival: '+advance);
   return advance;
  }
  await prep('stand',36);await strike('quick',baseline?'Out of range':'High strike hit',baseline?'100':'93');
  await prep('stand',32);await strike('low-strike',baseline?'Out of range':'Low strike hit',baseline?'100':'94');
  if(baseline){console.log('Reproduced both close-range misses in the staged build.');return;}
  await prep('stand',44);assert.ok(await strike('quick','High strike hit','93',true,10.2)>5);
  await prep('stand',43);assert.ok(await strike('low-strike','Low strike hit','94',true,12.2)>5);
  await prep('stand',65);await strike('low-strike','Out of range','100',true,12.2);
  await prep('duck',34);await strike('quick','Ducked the high attack','100');
  await prep('low',32);await strike('low-strike','Blocked · chip damage','98');
  await prep('air',32);await strike('low-strike','Low attack missed airborne target','100');
  await prep('air',34);await strike('quick','High attack missed · rival above you','100');
  console.log('Samurai Strike Spacing PASS: neutral and advancing strikes, genuine whiffs, crouch, guard and vertical feedback.');
 }finally{await p.close();}
}
