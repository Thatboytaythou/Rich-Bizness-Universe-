import assert from 'node:assert/strict';
import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';
export async function testSamuraiSkyRift(ctx,origin,artifacts){
 for(const width of [320,390]){
 const p=await ctx.newPage();
 try{
  await p.setViewportSize({width,height:width===320?568:844});await p.emulateMedia({reducedMotion:'no-preference'});await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption('fire');await p.locator('#accuracyPose').selectOption('stand');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas'),cue=p.locator('#fightCue'),hp=()=>p.locator('#p2Life').evaluate(e=>Number(e.parentElement.getAttribute('aria-valuenow')));
  const pose=()=>board.getAttribute('data-p1-pose'),label=k=>p.locator('[data-action='+k+'] span').textContent(),air=()=>board.getAttribute('data-p1-air-extend'),png=()=>board.evaluate(e=>e.toDataURL());
  const tap=async k=>{const b=await p.locator('[data-action='+k+']').boundingBox();assert.ok(b&&b.width>=44&&b.height>=44);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
  const until=async(fn,expected,max=600)=>{for(let t=0;t<max&&await fn()!==expected;t+=16)await step(16);assert.equal(await fn(),expected,await cue.textContent()+' | '+await board.evaluate(e=>JSON.stringify({pose:e.dataset.p1Pose,y:e.dataset.p1Y,otherY:e.dataset.p2Y,x:e.dataset.p1X,otherX:e.dataset.p2X,extend:e.dataset.p1AirExtend})));};
  async function prep(id='original',gap=21){
   await selectBattleSetting(p,'#fighterA',id);
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();document.querySelector('#reset').click();});
   await step(48);await p.keyboard.down('d');for(let i=0;i<120;i++){if(await board.evaluate(e=>Math.abs(+e.dataset.p1X-+e.dataset.p2X))<=gap)break;await step(16);}await p.keyboard.up('d');
  }
  async function volcano(){
   await tap('low-strike');await until(hp,94);await tap('quick');await until(pose,'rift-elbow');await tap('heavy');await until(pose,'launcher');await tap('quick');await until(pose,'air-follow');await tap('quick');
  }
  await prep();await volcano();await until(pose,'air-volley');assert.equal(await hp(),57);assert.equal(await label('low-strike'),'Sky Rift Elbow');assert.equal(await air(),'true');
  const before=await png();await tap('low-strike');await until(hp,47);assert.equal(await pose(),'rift-elbow');assert.notEqual(await png(),before);assert.match(await cue.textContent(),/Sky Rift Elbow/);assert.equal(await air(),'false');assert.notEqual(await label('low-strike'),'Sky Rift Elbow','One extra extension only');
  if(artifacts)await p.screenshot({path:artifacts+'/sky-rift-'+width+'.png'});
  await tap('heavy');await until(pose,'skyfall');assert.equal(await hp(),33);assert.equal(await p.locator('#combo').textContent(),'7');await step(300);assert.equal(Number(await board.getAttribute('data-p2-y')),0);
  // Prepare during the volley, not after it. A clean hit commits one
  // extension input; a second press cannot stack the move or damage.
  await prep();await volcano();await until(()=>board.getAttribute('data-p1-wind'),'air-volley');await tap('low-strike');await tap('low-strike');
  await until(hp,47);assert.match(await cue.textContent(),/Sky Rift Elbow/);assert.equal(await air(),'false');
  await tap('low-kick');await until(pose,'crosswind');assert.equal(await hp(),38);assert.equal(await p.locator('#combo').textContent(),'7');
  // Existing Crosswind Chase remains available after the longer route.
  // The eighth hit is manually timed and uses actual bounded movement.
  await p.keyboard.down('d');await tap('dash');await p.keyboard.up('d');
  assert.equal(await cue.textContent(),'Crosswind Chase');await step(16);assert.equal(await label('quick'),'Chase Strike');
  await tap('quick');await until(hp,27);assert.equal(await p.locator('#combo').textContent(),'8');assert.equal(await cue.textContent(),'Chase Strike hit');
  // Expired aerial branches cannot be recreated by a neutral low strike.
  await prep();await volcano();await until(pose,'air-volley');await step(480);assert.equal(await air(),'false');assert.notEqual(await label('low-strike'),'Sky Rift Elbow');await tap('low-strike');await step(220);assert.ok(!(await cue.textContent()).startsWith('Sky Rift Elbow'));
  // Avia retains her signature Typhoon Drop after the same optional extension.
  await prep('element:air');await tap('low-strike');await until(hp,94);await tap('heavy');await until(pose,'launcher');await tap('quick');await until(pose,'gale-rush');
  assert.equal(await label('low-strike'),'Sky Rift Elbow');const life=await hp();await tap('low-strike');await until(hp,life-10);assert.equal(await label('heavy'),'Typhoon Drop');await tap('heavy');await until(pose,'typhoon-drop');assert.equal(await hp(),life-29);assert.equal(await air(),'false');
  // No new branch exists from an unconfirmed, distant strike.
  await prep('original',70);await tap('low-strike');await step(260);assert.equal(await hp(),100);assert.equal(await air(),'false');
  console.log('SKY_RIFT_BROWSER_PASS',width,'seven-hit slam and eight-hit chase, early input, Avia optional extension, expiry and whiff rejection');
 }finally{await p.close();}
 }
}
