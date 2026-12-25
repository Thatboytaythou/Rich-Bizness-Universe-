import assert from 'node:assert/strict';
import {forms} from '../apps/web/src/pages/games/samurai-stage-three.ts';
import {havocUltimates} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
export async function testStageThree(ctx,origin,artifacts){
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  for(const school of Object.keys(forms)){
   await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
   await p.locator('#fighterA').selectOption('element:'+school);await p.locator('#fighterB').selectOption('rival');
   await p.locator('#discipline').selectOption(school);await p.locator('#accuracyPose').selectOption('stand');
   await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
   const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas');
   const refill=async(master=false)=>{await click('#havocPause');await click('#battleSetup');if(master)await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);};
   await click('#start');await step(48);await refill(true);
   assert.equal(await board.getAttribute('data-p1-fighter'),'element:'+school);
   await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<140;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');
   await p.locator('[data-action=awaken]').tap();await step(700);
   await p.locator('[data-action=awaken]').tap();await step(32);
   assert.equal(await board.getAttribute('data-p1-evolution'),'true',school+' mastered Stage II');
   await refill();await step(260);
   await p.locator('[data-action=ultimate]').tap();
   for(let i=0;i<80;i++){await step(16);if(await board.getAttribute('data-p1-stage3')==='true')break;}
   const stage=await board.getAttribute('data-p1-stage3'),wires=await board.evaluate(e=>JSON.parse(e.dataset.finishers||'[]'));
   assert.equal(stage,'true',school+' activates Stage III on final confirmed hit '+JSON.stringify(wires));
   assert.ok(wires.some(w=>w[0]===0&&w[5]===havocUltimates[school].pulses.length),school+' every pulse confirmed');
   const hp=Number(await p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow'));
   assert.ok(hp<100,school+' actual health changed');
   if(artifacts)await p.screenshot({path:artifacts+'/stage3-'+school+'.png'});
   await step(1150);assert.equal(await board.getAttribute('data-p1-stage3'),'false','Stage III visual expires');
   console.log('STAGE_III_BROWSER_PASS',school,forms[school].name,hp);
   await p.clock.resume();
  }
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
