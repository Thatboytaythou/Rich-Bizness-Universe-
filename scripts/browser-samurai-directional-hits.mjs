import assert from 'node:assert/strict';
import {selectBattleSetting} from './browser-samurai-battle-ui.mjs';
export async function testSamuraiDirectionalHits(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'no-preference'});
  await p.addInitScript(()=>{Math.random=()=>.5;});await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();await p.locator('#discipline').selectOption('none');
  const board=p.locator('#fightCanvas'),read=()=>board.evaluate(c=>({x:+c.dataset.p1X,r:+c.dataset.p2X,y:+c.dataset.p1Y,face:+c.dataset.p1Face,rface:+c.dataset.p2Face,fighter:c.dataset.p1Fighter,contact:JSON.parse(c.dataset.p2Physical),p2:c.dataset.p2Contact,raster:+c.dataset.rasterScale}));
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+250));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(e=>e.click());
  const cd=await ctx.newCDPSession(p);
  async function stick(ratio,until){
   const b=await p.locator('#stick').boundingBox();assert.ok(b);
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width*ratio,y:b.y+b.height*.5,id:1}]});
   for(let i=0;i<160&&!until(await read());i++)await step(16);
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await step(16);
   assert.ok(until(await read()),JSON.stringify(await read()));
  }
  async function prep(right){
   await click('#reset');await step(64);await stick(.90,s=>s.r-s.x<=22);
   let state=await read();assert.equal(state.face,1);assert.equal(state.rface,-1);
   if(right){
    await p.locator('[data-action=flight]').tap();await step(48);
    await stick(.90,s=>s.x-s.r>=21);
    await step(1650);state=await read();assert.equal(state.y,0);assert.equal(state.face,-1);assert.equal(state.rface,1);assert.ok(state.x-state.r>=17&&state.x-state.r<=25);
   }
  }
  const shapes=[['quick','high-hand',93],['low-strike','low-hand',94],['heavy','high-kick',87],['low-kick','low-kick',90]];
  await click('#start');await step(64);
  async function verify(right,action,shape,health){
   await prep(right);const pre=await read();const b=await p.locator('[data-action='+action+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
   for(let i=0;i<50&&(await hp())==='100';i++)await step(16);
   assert.equal(Number(await hp()),health,action+' damage '+await p.locator('#fightCue').textContent());
   const hit=await read();assert.ok(hit.contact,JSON.stringify(hit));assert.equal(hit.contact[2],right?-1:1);assert.equal(hit.contact[3],shape);assert.ok(Math.abs(hit.contact[0]-pre.r)<=6,'Actual contact fixed to pre-knockback target edge');
   assert.equal(hit.rface,right?1:-1);assert.equal(hit.face,right?-1:1);
   console.log('MIRRORED_HIT_PASS',right?'right':'left',action,JSON.stringify(hit.contact),'health',health);
  }
  for(const right of [false,true])for(const [action,shape,health] of shapes)await verify(right,action,shape,health);
  for(const fighter of ['element:fire','element:water','element:air','element:summoner']){
   await selectBattleSetting(p,'#fighterA',fighter);
   await verify(false,'quick','high-hand',93);assert.equal((await read()).fighter,fighter);await verify(true,'low-strike','low-hand',94);assert.equal((await read()).fighter,fighter);
   console.log('FAMILY_MOBILITY_PASS',fighter,'both sides, high and low contact');
  }
 }finally{await p.close();}
}
