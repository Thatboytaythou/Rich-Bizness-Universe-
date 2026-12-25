import assert from 'node:assert/strict';
import {arsenalNodes,specs,arsenalPulseCount} from '../apps/web/src/pages/games/samurai-strikes.ts';
import {activeSkill} from '../apps/web/src/pages/games/samurai-active-skills.ts';
// Real touch casts through the shipped portrait arena, with a stationary sparring dummy.
export async function testSamuraiStrikes(ctx,origin){
 const p=await ctx.newPage();
 try {
 for(const [school,nodes] of Object.entries(arsenalNodes))for(const [index,name] of Object.entries(nodes)){
  const slot=Number(index);
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#mode').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+600));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click());
  await p.locator('#mode').selectOption('training');await p.locator('#discipline').selectOption(school);
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');
  await p.locator('#sparring').uncheck();await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  const board=p.locator('#fightCanvas'),health=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow').then(Number);
  const aura=()=>p.locator('#aura1').evaluate(e=>parseFloat(e.style.width));
  const gap=async()=>Math.abs(Number(await board.getAttribute('data-p1-x'))-Number(await board.getAttribute('data-p2-x')));
  const target=['Fire Spin','Ice Wall','Ice Kick'].includes(name)?21:65;
  await p.keyboard.down('d');for(let t=0;t<3000&&(await gap())>target;t+=32)await step(32);await p.keyboard.up('d');
  assert.ok(await gap()<=target+3,name+' target position');
  const before=await health(),energy=await aura();
  await p.locator('#skillDeckOpen').tap();await p.locator('[data-live-skill="'+slot+'"]').tap();
  assert.equal(await p.locator('#techniqueName').textContent(),name);
  assert.equal(await aura(),energy-activeSkill(school,1023,slot).cost);
  assert.equal(await health(),before,name+' no instant damage on button press');
  await step(48);
  assert.ok((await board.getAttribute('data-art-fx')).includes(school+':'+slot+':cast'));
  for(let t=48;t<specs[name][2]+100&&(await health())===before;t+=16)await step(16);
  assert.ok(await health()<before,name+' actual collision damage');
  const contacts=JSON.parse(await board.getAttribute('data-art-contacts'));
  assert.ok(contacts.some(([kind,idx,pulse,x,y,face,hit])=>kind===school&&idx===slot&&pulse>=0&&pulse<arsenalPulseCount(name)&&x>=0&&x<=384&&y>=0&&y<=176&&face===1&&hit===true),name+' authoritative visual contact '+JSON.stringify(contacts));
  const consumed=JSON.parse(await board.getAttribute('data-art-spent'));
  if(['Needle Spray','Ice Spikes','Fire Spin','Thunderstorm'].includes(name))assert.ok(consumed.some(([kind,idx,mask])=>kind===school&&idx===slot&&mask>0),name+' consumed pulse is shown');
  const after=await health();await step(specs[name][2]+100);
  assert.ok(await health()<=after);
  console.log('BROWSER_STRIKE_PASS',name,'damage',before-await health(),'portrait',p.viewportSize().width);
  await click('#havocPause');await click('#havocExit');await p.clock.resume();
 }
 }finally{await p.close();}
}
