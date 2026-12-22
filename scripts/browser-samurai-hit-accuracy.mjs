import {selectBattleSetting,tapBattleSetting,restartBattle} from './browser-samurai-battle-ui.mjs';
import assert from 'node:assert/strict';
export async function testSamuraiHitAccuracy(ctx,origin){
 for(const school of ['none','water','fire','necromancer']){
  const p=await ctx.newPage();
  try{
   await p.goto(origin+'/rich-samurais-son-ninja.html');
   await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#discipline').selectOption(school);
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
   const advance=p.clock.runFor.bind(p.clock),cue=p.locator('#fightCue'),board=p.locator('#fightCanvas');
   const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
   const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
   async function prep(stance,gapTarget=23){
    await selectBattleSetting(p,'#accuracyPose',stance);
    await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
    await advance(48);await p.keyboard.down('d');
    for(let t=0;t<1500&&(await gap())>gapTarget;t+=16)await advance(16);
    await p.keyboard.up('d');assert.ok(await gap()<=gapTarget+1);
    if(school!=='none')await tapBattleSetting(p,'#fillAura');
   }
   async function doAction(input,result,health,ms=800){
    await p.locator('[data-action='+input+']').tap();
    for(let t=0;t<ms&&await cue.textContent()!==result;t+=16)await advance(16);
    assert.equal(await cue.textContent(),result);
    assert.equal(await hp(),health);
   }
   if(school==='none'){
    await prep('duck');await doAction('quick','Ducked the high attack','100');
    await prep('duck');await doAction('low-strike','Low strike hit','94');
    await prep('air');await doAction('low-strike','Low attack missed airborne target','100');
   }else if(school==='water'){
    await prep('air',60);await doAction('special','Undertow missed · rival airborne','100');
    await prep('high',60);await doAction('special','Undertow hit','88');
    await prep('low',60);await doAction('special','Power blocked','96');
   }else if(school==='fire'){
    await prep('duck',52);await doAction('special','Cinder Rush missed · rival ducked','100');
    await advance(520);assert.equal(await hp(),'100','A whiff never applies burn');
    await prep('high',52);await doAction('special','Power blocked','94');
    await prep('stand',52);await doAction('special','Cinder Rush hit','84');
    await advance(500);assert.equal(await hp(),'78','Burn only follows a clean hit');
   }else{
    await prep('air',60);await doAction('special','Grave Echo missed · rival airborne','100');
    await prep('stand',60);await doAction('special','Grave Echo hit','76');
   }
   console.log('Samurai Hit Accuracy PASS:',school);
  }finally{await p.close();}
 }
}
