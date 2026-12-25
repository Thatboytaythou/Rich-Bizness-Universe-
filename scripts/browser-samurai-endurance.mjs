import assert from 'node:assert/strict';
export async function testSamuraiEndurance(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');
  await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1000));
  await p.evaluate(()=>{Math.random=()=>.5;document.querySelector('#quickHavoc').click()});
  const step=p.clock.runFor.bind(p.clock),board=p.locator('#fightCanvas');
  const action=k=>p.locator('[data-action='+k+']');
  const values=()=>p.evaluate(()=>{
   const read=(i)=>Number(document.querySelector('#p'+i+'Life').parentElement.getAttribute('aria-valuenow'))+100*Number(document.querySelector('#p'+i+'Reserve').dataset.stocks);
   const b=document.querySelector('#fightCanvas');
   return {p1:read(1),p2:read(2),x:+b.dataset.p1X,y:+b.dataset.p1Y,rivalX:+b.dataset.p2X,rivalY:+b.dataset.p2Y,pose:b.dataset.p1Pose,rivalPose:b.dataset.p2Pose,round:document.querySelector('#seriesScore').textContent,active:document.querySelector('#app').dataset.gameplayActive};
  });
  await step(48);assert.deepEqual([(await values()).p1,(await values()).p2],[300,300]);
  // Watch real rendered frames during a touch strike. The two startup frames
  // must differ, but damage must not happen until authoritative contact.
  await p.keyboard.down('d');
  for(let i=0;i<24&&Math.abs((await values()).rivalX-(await values()).x)>22;i++)await step(16);
  await p.keyboard.up('d');
  const beforeStrike=await values(),pixels=()=>board.evaluate(c=>c.toDataURL());
  await action('quick').tap({force:true});
  await step(16);const chamber=await pixels();
  assert.equal((await values()).p2,beforeStrike.p2,'Chamber is not a damage event');
  await step(32);const release=await pixels();
  assert.notEqual(chamber,release,'Visible canvas moves during strike startup');
  assert.equal((await values()).p2,beforeStrike.p2,'No pre-contact damage');
  for(let i=0;i<14&&(await values()).p2===beforeStrike.p2;i++)await step(16);
  assert.ok((await values()).p2<beforeStrike.p2,'The real animated touch strike connects');
  console.log('HAVOC_RENDERED_CONTACT_PASS');
  await p.locator('#reset').evaluate(el=>el.click());await step(48);
  const startRound=(await values()).round;let previous=await values(),contacts=0,barBreak=false;
  for(let i=0;i<210;i++){
   const before=await values(),gap=before.rivalX-before.x;
   if(before.active!=='true'||before.round!==startRound)break;
   const key=gap>0?'d':'a';
   if(Math.abs(gap)>23){await p.keyboard.down(key);await step(120);await p.keyboard.up(key);}
   const move=i%7===0?'special':i%7===3?'heavy':i%7===4?'low-kick':i%7===2?'low-strike': 'quick';
   if(before.rivalY>4&&before.y===0)await p.keyboard.press('w');
   await action(move).tap({force:true});await step(176);
   const current=await values();
   if(current.p1<previous.p1||current.p2<previous.p2)contacts++;
   if(!barBreak&&Math.min(current.p1,current.p2)<200){
    assert.equal(current.active,'true');assert.equal(current.round,startRound);
    assert.ok(await p.locator('#havocBattleMenu').isHidden(),'A depleted health bar does not pause or end the fight');
    barBreak=true;
   }
   previous=current;
   if(barBreak&&contacts>=12&&Math.min(current.p1,current.p2)<175)break;
  }
  assert.ok(barBreak,'Combat must cross a 100-point health boundary using normal controls');
  assert.ok(contacts>=12,'A sustained battle requires at least 12 separate damage confirmations; got '+contacts);
  assert.equal(previous.round,startRound);assert.equal(previous.active,'true');
  console.log('HAVOC_ENDURANCE_PASS',JSON.stringify({contacts,remaining:[previous.p1,previous.p2],round:previous.round}));
  // Allow the opponent to earn Aura and exercise the next-bar repertoire
  // against a human-controlled actor. No injected HP or artificial AI state.
  assert.ok(previous.p2<200,'Rival must lose its first reserve in the fixture');
  assert.match(await p.locator('#p2Reserve').textContent(),/FOCUS/);
  const aura=()=>p.locator('#aura2').evaluate(e=>parseFloat(e.style.width));
  const read=()=>p.locator('#roundRead').getAttribute('data-read');
  for(let i=0;i<600&&await aura()<60;i++){
   const v=await values();if(v.active!=='true')break;
   const gap=v.rivalX-v.x;
   if(Math.abs(gap)>25){await p.keyboard.down(gap>0?'d':'a');await step(64);await p.keyboard.up(gap>0?'d':'a');}else await step(64);
  }
  assert.ok(await aura()>=60,'Rival earns enough Aura through legitimate combat');
  // Draw it out of close range so it chooses the telegraphed ranged strike.
  let warned=false;
  for(let i=0;i<160;i++){
   const v=await values(),gap=v.rivalX-v.x,dist=Math.abs(gap);
   if(await read()==='rival-aura'){warned=true;break;}
   if(dist<42){const key=gap>0?'a':'d';await p.keyboard.down(key);await step(48);await p.keyboard.up(key);}else await step(32);
  }
  assert.ok(warned,'Second-bar rival visibly telegraphs a paid Aura attack');
  const hpBefore=(await values()).p1,auraBefore=await aura();
  let sawWind=false,paid=false,damage=false;
  for(let i=0;i<65;i++){
   await step(16);
   if(await board.getAttribute('data-p2-wind')==='special')sawWind=true;
   if(await aura()<=auraBefore-46)paid=true;
   if((await values()).p1<hpBefore)damage=true;
   if(sawWind&&paid&&damage)break;
  }
  assert.ok(sawWind&&paid&&damage,'Actual enemy windup, Aura spent and contact damage must all occur');
  console.log('HAVOC_LATE_RIVAL_PASS',JSON.stringify({before:hpBefore,after:(await values()).p1,auraBefore,auraAfter:await aura()}));
  let rivalFinisher=false;const beforeChain=(await values()).p1;
  for(let i=0;i<375;i++){
   const v=await values(),gap=v.rivalX-v.x;
   if(v.active!=='true'||v.round!==startRound)break;
   if((await p.locator('#fightCue').textContent())==='Rival Crosswind · air finisher'){rivalFinisher=true;break;}
   if(Math.abs(gap)>23&&v.y<2){const key=gap>0?'d':'a';await p.keyboard.down(key);await step(64);await p.keyboard.up(key);}else await step(32);
  }
  assert.ok(rivalFinisher&&(await values()).p1<beforeChain,'Rival chains confirmed melee into a real airborne Crosswind hit');
  console.log('HAVOC_RIVAL_CHAIN_PASS',JSON.stringify({before:beforeChain,after:(await values()).p1}));
  await p.locator('#havocPause').tap();await p.locator('#havocExit').tap();
  await p.locator('#quickHavoc').tap();await step(16);
  assert.deepEqual([(await values()).p1,(await values()).p2],[300,300],'Rematch restores both reserves');
 }finally{await p.close();}
}
