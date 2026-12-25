import assert from 'node:assert/strict';
export async function testSamuraiButtonWiring(ctx,origin){
 const p=await ctx.newPage();
 try{
  // Record actual event registration on the rendered entry; don't infer
  // wiring from HTML labels or from the presence of a function in source.
  await p.addInitScript(()=>{
   const registrations=new WeakMap();
   window.__samuraiButtonEvents=registrations;
   const add=EventTarget.prototype.addEventListener;
   EventTarget.prototype.addEventListener=function(type,listener,options){
    const events=registrations.get(this)??[];events.push(type);registrations.set(this,events);return add.call(this,type,listener,options);
   };
  });
  const read=()=>p.evaluate(()=>{
   const all=[...document.querySelectorAll('#app button')];
   const unwired=all.filter(e=>{
    const handler=typeof e.onclick==='function'||(window.__samuraiButtonEvents.get(e)??[]).some(x=>['click','pointerdown','pointerup'].includes(x));
    const native=(e.type==='submit'&&e.form?.method==='dialog')||e.hasAttribute('commandfor');
    return !handler&&!native;
   }).map(e=>e.id||[...e.attributes].filter(a=>a.name.startsWith('data-')).map(a=>a.name+'='+a.value).join(' ')||e.textContent.trim().slice(0,80));
   return{count:all.length,unwired};
  });
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.locator('#havocLoadout').evaluate(e=>e.click());const lobby=await read();assert.ok(lobby.count>=170);assert.deepEqual(lobby.unwired,[]);
  await p.locator('#quickHavoc').evaluate(e=>e.click());await p.locator('#skillDeckOpen').tap();await p.locator('#skillDeckTree').tap();const arena=await read();assert.deepEqual(arena.unwired,[]);
  await p.locator('#skillDeckClose').tap();await p.locator('#havocPause').evaluate(e=>e.click());await p.locator('#havocExit').evaluate(e=>e.click());
  await p.locator('#quickPrivate').evaluate(e=>e.click());await p.locator('#pixelSchool').selectOption('water');const privateLobby=await read();assert.deepEqual(privateLobby.unwired,[]);
  console.log('SAMURAI_BUTTON_WIRING_PASS',JSON.stringify({lobby:lobby.count,arena:arena.count,privateLobby:privateLobby.count,unwired:0}));
 }finally{await p.close();}
}
