import assert from 'node:assert/strict';

export async function testSamuraiImpactFx(ctx,origin){
 const p=await ctx.newPage();
 try{
  const board=p.locator('#fightCanvas'),cue=p.locator('#fightCue');
  await p.addInitScript(()=>{
   const painter=CanvasRenderingContext2D.prototype.drawImage;
   const clear=CanvasRenderingContext2D.prototype.clearRect;
   window.samuraiStageProbe={sources:new Set(),frames:new Map(),record:false,stamps:0,trailDraws:0};
   CanvasRenderingContext2D.prototype.clearRect=function(...args){
    if(this.canvas.width===96&&this.canvas.height===72)window.samuraiStageProbe.stamps++;
    return clear.apply(this,args);
   };
   CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
    const probe=window.samuraiStageProbe;
    if(this.canvas.id==='fightCanvas'&&source instanceof HTMLCanvasElement){
     const raster=Number(this.canvas.dataset.arenaRaster??1),backdrop=source.width===392*raster&&source.height>=184*raster&&source.height<=488*raster;
     if(source.width===96&&source.height===72)probe.trailDraws++;
     else if(backdrop){
      probe.sources.add(source);
      if(probe.record){const at=performance.now(),frame=probe.frames.get(at)??{base:0,extensions:0};if(args.length===4)frame.base++;else if(args.length===8)frame.extensions++;probe.frames.set(at,frame);}
     }
    }
    return painter.call(this,source,...args);
   };
  });
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#mode').selectOption('training');await p.locator('#sparring').uncheck();
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const pos=()=>NumberAttr(board,'data-p1-x'),rival=()=>NumberAttr(board,'data-p2-x');
  const hp=()=>p.getByRole('meter',{name:'Rival health'}).getAttribute('aria-valuenow');
  const sample=(x,y,w,h)=>board.evaluate((c,[x,y,w,h])=>{
   x-=Number(c.dataset.cameraLeft??0);y+=Number(c.dataset.cameraTop??0);const raster=Number(c.dataset.rasterScale??1);let hash=2166136261;for(const n of c.getContext('2d').getImageData(x*raster,y*raster,w*raster,h*raster).data)hash=Math.imul(hash^n,16777619);return hash>>>0;
  },[x,y,w,h]);
  const tap=async(key)=>{
   const b=await p.locator('[data-action='+key+']').boundingBox();assert.ok(b);
   await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  };
  async function replay(reduced){
   await p.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
   await p.evaluate(()=>{Math.random=()=>.5;document.activeElement.blur();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#reset').click();});
   await p.clock.runFor(64);
   const start=await pos();
   await p.evaluate(()=>{const probe=window.samuraiStageProbe;probe.stamps=0;probe.trailDraws=0;});
   await tap('dash');await p.clock.runFor(48);
   const early=await pos();
   assert.ok(early>start+16,'Dash starts fast, instead of waiting or teleporting');
   await p.clock.runFor(96);
   const final=await pos();
   const trail=await p.evaluate(()=>{const {stamps,trailDraws}=window.samuraiStageProbe;return {stamps,trailDraws};});
   if(reduced)assert.deepEqual(trail,{stamps:0,trailDraws:0},'Reduced motion skips both trail capture and drawing');
   else assert.ok(trail.stamps>=1&&trail.stamps<=4&&trail.trailDraws>trail.stamps,'One dash reuses a bounded set of rendered poses '+JSON.stringify(trail));
   assert.ok(final>early+5&&Math.abs(final-start-36)<=1,'Eased dash stops at the original travel distance '+JSON.stringify({start,early,final}));
   await p.keyboard.down('d');
   for(let t=0;t<2400&&(await rival())-(await pos())>25;t+=16)await p.clock.runFor(16);
   await p.keyboard.up('d');
   const cameraBefore=await sample(247,22,50,35),hitBefore=await sample(220,100,72,44);
   await p.evaluate(()=>{const probe=window.samuraiStageProbe;probe.frames.clear();probe.record=true;});
   await tap('heavy');assert.equal(await hp(),'100');
   for(let t=0;t<320&&(await hp())==='100';t+=16)await p.clock.runFor(16);
   assert.equal(await hp(),'87','Effects do not change contact damage');
   assert.match(await cue.textContent(),/High kick hit/);
   const render=await p.evaluate(()=>{
    const probe=window.samuraiStageProbe;probe.record=false;
    return {counts:[...probe.frames.values()],sizes:[...probe.sources].map(s=>[s.width,s.height]),raster:Number(document.querySelector('#fightCanvas').dataset.arenaRaster)};
   });
   assert.ok([1,2].includes(render.raster)&&render.sizes.length>0&&render.sizes.length<=7&&render.sizes.every(([w,h])=>w===392*render.raster&&h>=184*render.raster&&h<=488*render.raster),'Bounded cached padded backdrops across zoom sizes '+JSON.stringify(render.sizes));
   assert.ok(render.counts.length>=3&&render.counts.every(({base,extensions})=>base===1&&extensions<=2),'One background draw plus at most two edge extensions per combat frame');
   const after=await sample(247,22,50,35),impact=await sample(220,100,72,44);
   assert.notEqual(impact,hitBefore,'The hit changes arena pixels');
   if(reduced)assert.equal(after,cameraBefore,'Reduced motion leaves the camera still');
   else assert.notEqual(after,cameraBefore,'Heavy contact moves the staged camera, not the control deck');
   return final-start;
  }
  const motion=await replay(false);assert.ok(Math.abs(motion-await replay(true))<=1);
  console.log('Samurai Cinematic FX Browser PASS: front-loaded dash, original endpoint, heavy feedback and static reduced-motion camera, single backdrop draw and cache reuse.');
 }finally{await p.close();}
}
async function NumberAttr(locator,name){return Number(await locator.getAttribute(name));}
