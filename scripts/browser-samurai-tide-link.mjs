import assert from 'node:assert/strict';
export async function testSamuraiTideLink(ctx,origin){
 const p=await ctx.newPage();try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('stand');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click()),board=p.locator('#fightCanvas'),hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const close=async()=>{await p.evaluate(()=>document.activeElement.blur());await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=21)break;await step(16);}await p.keyboard.up('d');};
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await p.locator('#activeSkillSlot').selectOption('-1');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await close();await p.locator('[data-action=low-kick]').tap();for(let i=0;i<45&&(await hp())===100;i++)await step(16);assert.ok(await hp()<100);
  await step(420);await close();const afterKick=await hp();
  await p.locator('[data-action=quick]').tap();for(let i=0;i<40&&(await hp())===afterKick;i++)await step(16);
  assert.ok(await hp()<afterKick);assert.ok(await p.locator('#quickArtCast').getAttribute('data-power-link')!==null);
  const before=await hp();await p.locator('#quickArtCast').tap();
  for(let i=0;i<34&&(await hp())===before;i++)await step(16);
  assert.equal(before-await hp(),13,'Coal Heart + Steam Break');
  assert.ok(await board.evaluate(e=>+e.dataset.p1Y>0&&+e.dataset.p2Y>0),'Linked reaction lifts both fighters');
  const launched=await hp();await p.locator('[data-action=quick]').tap();
  for(let i=0;i<45&&(await hp())===launched;i++)await step(16);
  assert.ok(await hp()<launched,'Real air follow-up lands after reaction');
  console.log('TIDE_AIR_LINK_BROWSER_PASS kick, fist, dragon-element reaction and real air follow-up');
 }finally{await p.close();}
}
