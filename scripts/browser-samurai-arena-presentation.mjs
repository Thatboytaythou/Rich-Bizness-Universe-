import assert from 'node:assert/strict';
export async function testSamuraiArenaPresentation(ctx,origin){
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.setViewportSize({width:390,height:844});await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'visible'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+500));
  // Model a high-refresh display with the actual arena's own callback,
  // input and physics path. Count top-level canvas paints, not an estimate.
  await p.evaluate(()=>{
   window.__arenaRaf=0;window.__arenaPaints=0;
   window.requestAnimationFrame=cb=>setTimeout(()=>{window.__arenaRaf++;cb(performance.now());},8);
   window.cancelAnimationFrame=id=>clearTimeout(id);
   const save=CanvasRenderingContext2D.prototype.save,restore=CanvasRenderingContext2D.prototype.restore;
   let depth=0;
   CanvasRenderingContext2D.prototype.save=function(){if(this.canvas.id==='fightCanvas'){if(depth===0)window.__arenaPaints++;depth++;}return save.call(this);};
   CanvasRenderingContext2D.prototype.restore=function(){if(this.canvas.id==='fightCanvas')depth=Math.max(0,depth-1);return restore.call(this);};
   Math.random=()=>.5;document.querySelector('#quickHavoc').click();
  });
  await p.clock.runFor(64);
  const capture=()=>p.evaluate(()=>({frames:window.__arenaRaf,paints:window.__arenaPaints,x:+document.querySelector('#fightCanvas').dataset.p1X,active:document.querySelector('#app').dataset.gameplayActive}));
  const start=await capture();await p.keyboard.down('d');await p.clock.runFor(1000);await p.keyboard.up('d');const end=await capture();
  assert.equal(end.active,'true');assert.ok(end.x>start.x,'Actual movement continues at full input/simulation cadence');
  const frames=end.frames-start.frames,paints=end.paints-start.paints;
  assert.ok(frames>=100&&frames<=130,'High refresh callbacks '+frames);
  assert.ok(paints>=55&&paints<=65,'Canvas paints capped near 60 FPS '+paints);
  await p.locator('#havocPause').evaluate(x=>x.click());const paused=await capture();await p.clock.runFor(1000);
  assert.equal((await capture()).paints,paused.paints,'Paused arena does not allocate new frames');
  await p.locator('#havocResume').evaluate(x=>x.click());await p.clock.runFor(300);
  assert.ok((await capture()).paints>paused.paints,'Render resumes after pause without stale cadence');
  assert.deepEqual(errors,[]);
  console.log('SAMURAI_ARENA_HIGH_REFRESH_PASS',frames,'simulation/input callbacks',paints,'actual canvas paints, movement/pause/resume');
 }finally{await p.close();}
}
