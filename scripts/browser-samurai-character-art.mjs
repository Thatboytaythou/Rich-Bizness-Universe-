import assert from 'node:assert/strict';
import {starter,challenger,stylePresets,elementalPresets,familyFighterRole,styles} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
import {forgeWireId,forgeWireProfile} from '../apps/web/src/pages/games/samurai-forge-wire.ts';
export async function testSamuraiCharacterArt(ctx,origin){
 const p=await ctx.newPage();
 try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#quickHavoc').waitFor({state:'attached'});
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+1500));await p.evaluate(()=>{Math.random=()=>.5});
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),png=id=>p.locator(id).evaluate(el=>el.toDataURL());
  const profiles=[starter,challenger,...stylePresets,...elementalPresets],portraits=new Map(),battle=new Set();
  const family={
   'element:water':['Jadah','Sister','balanced','ice','aura edge'],
   'element:air':['Avia','Sister','comet','mint','pulse gloves'],
   'element:summoner':['Reagan','Sister','comet','rose','orbit staff'],
   'element:fire':['Ashton','Brother','flash','ember','aura edge']
  };
  for(const [id,[name,role,style,palette,form]] of Object.entries(family)){
   const f=profiles.find(p=>p.id===id);assert.ok(f);
   assert.deepEqual([f.name,familyFighterRole(f.id),f.style,f.palette,f.form],[name,role,style,palette,form]);
   const wire=forgeWireProfile(forgeWireId(f));
   assert.deepEqual([wire.appearance,wire.style,wire.palette,wire.form],[id,style,palette,form],'Existing wire recipe stays stable');
  }
  await click('#havocLoadout');await p.locator('#havocTrial').evaluate(e=>{if(!e.checked)e.click()});
  for(const profile of profiles){
   await p.locator('#fighterA').selectOption(profile.id);assert.equal(await p.locator('#fighterPortraitNameA').textContent(),profile.name);
   portraits.set(profile.id,await png('#fighterPortraitA'));await click('#quickHavoc');await step(48);
   assert.equal(await p.locator('#fightCanvas').getAttribute('data-p1-fighter'),profile.id);
   assert.equal(await p.locator('#playerName').textContent(),profile.name,'Named fighter appears in the arena HUD');
   battle.add(await png('#fightCanvas'));await click('#havocPause');await click('#havocExit');await step(16);
  }
  assert.equal(new Set(portraits.values()).size,13,'Every actual portrait has distinct pixels');assert.equal(battle.size,13,'Every fighter has distinct actual battle rendering');
  await p.locator('#rosterCard details summary').tap();await p.locator('#fighterName').fill('Forge Test');
  const before=await png('#forgePortrait');
  await p.locator('#fightStyle').selectOption('sentinel');await p.locator('#fightPalette').selectOption('ice');await p.locator('#fightAppearance').selectOption('element:fire');await p.locator('#fightSkinTone').selectOption('deep');await p.locator('#fightForm').selectOption('bare hands');
  const after=await png('#forgePortrait');assert.notEqual(after,before);
  await p.locator('#saveFighter').tap();const id=await p.locator('#fighterA').inputValue();assert.ok(id&&id!=='original');assert.equal(await png('#fighterPortraitA'),after,'Saved live fighter uses the same preview');
  await p.reload();await p.locator('#fighterA').selectOption(id);assert.equal(await png('#fighterPortraitA'),after,'Custom appearance persists after reload');
  await click('#quickPrivate');
  for(const profile of profiles){await p.locator('#pixelFighter').selectOption(profile.id);assert.equal(await png('#pixelPortrait'),portraits.get(profile.id),'Private roster uses the same rig: '+profile.name);if(family[profile.id]){assert.equal(await p.locator('#pixelFighter option:checked').textContent(),profile.name+' · '+styles[profile.style].label);assert.ok((await p.locator('#pixelPortraitDetail').textContent()).startsWith(family[profile.id][1]+' · '));}}
  console.log('SAMURAI_CHARACTER_BROWSER_PASS 13 real battle silhouettes, 13 consistent private portraits, custom wardrobe and skin preview/persistence');
 }finally{await p.close();}
}

export async function testFusionMotion(ctx,origin){
 for(const branch of ['sky','ground']){
  const p=await ctx.newPage();
  try{
  await p.goto(origin+'/rich-samurais-son-ninja.html');await p.locator('#samuraiGuideOpen').tap();await p.locator('#guideAccuracyDrill').tap();
  await p.locator('#discipline').selectOption('earth');await p.locator('#accuracyPose').selectOption('stand');
  await p.clock.install();await p.clock.pauseAt(await p.evaluate(()=>Date.now()+220));
  const step=p.clock.runFor.bind(p.clock),click=id=>p.locator(id).evaluate(el=>el.click()),board=p.locator('#fightCanvas'),png=()=>board.evaluate(el=>el.toDataURL());
  await click('#start');await step(48);await click('#havocPause');await click('#battleSetup');await click('#masterHavocSkills');await click('#fillAura');await click('#battleSetupBack');await click('#havocResume');await step(48);
  await p.keyboard.down('d');for(let t=0;t<1000;t+=16){const gap=await board.evaluate(e=>Math.abs(Number(e.dataset.p1X)-Number(e.dataset.p2X)));if(gap<=23)break;await step(16);}await p.keyboard.up('d');
  await p.keyboard.press('f');await p.locator('[data-fusion-school="water"]').tap();await step(32);assert.equal(await board.getAttribute('data-p1-pose'),'fusion-cast');const pre=await png();await step(190);const hit=await png();assert.notEqual(pre,hit,'Cast actual anticipation and release differ');
  await step(450);assert.equal(await board.getAttribute('data-fusion-ready'),'true');
  await p.locator('[data-action='+(branch==='sky'?'heavy':'low-kick')+']').tap();await step(32);assert.equal(await board.getAttribute('data-p1-pose'),'fusion-'+branch);
  const coil=await png();await step(125);const extend=await png();assert.notEqual(coil,extend);await step(190);assert.notEqual(extend,await png());
  const hp=await p.locator('#p2Life').evaluate(el=>Number(el.parentElement.getAttribute('aria-valuenow')));assert.equal(hp,branch==='sky'?42:46,'Actual animation preserves finisher damage');
  console.log('FUSION_MOTION_BROWSER_PASS',branch,'3 visible combat frames, original hit rules');
  }finally{await p.close();}
 }
}
