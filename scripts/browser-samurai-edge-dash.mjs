import assert from 'node:assert/strict';
export async function testSamuraiEdgeDash(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  const launch=p.locator('#quickAscendant'),stick=p.locator('#stick'),board=p.locator('#fightCanvas');
  const high=p.locator('[data-action=quick]'),pose=()=>board.getAttribute('data-p1-pose');
  const startBox=await launch.boundingBox();assert.ok(startBox&&startBox.height>=44&&startBox.y+startBox.height<=p.viewportSize().height,'Duel shortcut fits without scrolling');
  for(const id of ['start','reset','quickAscendant','quickHavoc','quickPrivate','havocLoadout']){
   const box=await p.locator('#'+id).boundingBox();
   assert.ok(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.y>=0&&box.x+box.width<=p.viewportSize().width&&box.y+box.height<=p.viewportSize().height,'Portrait lobby shortcut fits: '+id+' '+JSON.stringify(box));
  }
  await launch.tap();assert.equal(await p.locator('#mode').inputValue(),'ascendant');
  assert.equal(await p.locator('#start').isDisabled(),true);
  assert.ok(await launch.isHidden()); 
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));
  const step=p.clock.runFor.bind(p.clock),cd=await ctx.newCDPSession(p),r=await stick.boundingBox();assert.ok(r);
  const at=dir=>({x:r.x+r.width*(dir>0?.89:.11),y:r.y+r.height*.5,id:1});
  async function down(dir){await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at(dir)]});}
  async function up(type='touchEnd'){await cd.send('Input.dispatchTouchEvent',{type,touchPoints:[]});}
  const location=()=>board.getAttribute('data-p1-x').then(Number);
  async function reset(){
   await p.evaluate(()=>document.querySelector('#reset').click());await step(48);
  }
  await reset();
  await down(1);await step(48);assert.equal(await stick.getAttribute('data-motion'),'forward');await up();
  assert.notEqual(await pose(),'dash');await step(75);
  await down(1);assert.equal(await stick.getAttribute('data-motion'),'dash');
  assert.equal(await high.getAttribute('data-dash-strike'),'');
  await up();const begin=await location();await step(140);assert.ok((await location())>begin+26);
  assert.equal(await stick.getAttribute('data-motion'),'');
  await reset();
  await down(-1);await up();await step(72);
  await down(-1);assert.equal(await stick.getAttribute('data-motion'),'dash');
  assert.equal(await high.getAttribute('data-dash-strike'),null,'Backdash does not open a forward strike');await up();
  await reset();
  await down(1);await step(175);await up();await step(25);await down(1);
  assert.notEqual(await stick.getAttribute('data-motion'),'dash','A hold is not a tap');await up();
  await reset();
  await down(1);await up('touchCancel');await step(35);await down(1);
  assert.notEqual(await stick.getAttribute('data-motion'),'dash','Canceled touch does not arm a gesture');await up();
  await reset();
  await down(1);await up();await step(35);await down(-1);
  assert.notEqual(await stick.getAttribute('data-motion'),'dash','Changing direction does not dash');await up();
  console.log('Samurai edge dash PASS: instant duel entry, directional dash, backdash, hold, cancel and opposite tap.');
 }finally{await p.close();}
}
