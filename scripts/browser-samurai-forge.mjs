import assert from 'node:assert/strict';
import {forgeWireId} from '../apps/web/src/pages/games/samurai-forge-wire.ts';
export async function testSamuraiForge(ctx,origin){
 for(const [width,height] of [[320,568],[390,844],[1366,768]]){
  const p=await ctx.newPage();
  try{
   await p.setViewportSize({width,height});await p.goto(origin+'/rich-samurais-son-ninja.html');
   // A fighter created in the original (solo) Forge must be available in the duel lobby after reload.
   await p.locator('#rosterCard summary').click();await p.locator('#fighterName').fill('Local Forge '+width);
   const fields={appearance:'element:water',style:'comet',palette:'shadow',form:'bare hands',skinTone:'amber'};
   for(const [selector,key] of [['#fightAppearance','appearance'],['#fightStyle','style'],['#fightPalette','palette'],['#fightForm','form'],['#fightSkinTone','skinTone']])await p.locator(selector).selectOption(fields[key]);
   const portrait=await p.locator('#forgePortrait').evaluate(c=>c.toDataURL());await p.locator('#saveFighter').click();
   const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('rb-samurai-pixel-roster-v1')).at(-1));assert.equal(saved.name,'Local Forge '+width);
   await p.reload();await p.locator('#quickPrivate').click();await p.locator('#pixelForgePanel summary').click();await p.locator('#pixelSavedFighter').selectOption(saved.id);
   assert.equal(await p.locator('#pixelFighter').inputValue(),forgeWireId(fields));
   assert.equal(await p.locator('#pixelPortrait').evaluate(c=>c.toDataURL()),portrait);
   assert.equal(await p.locator('#pixelForgePortrait').evaluate(c=>c.toDataURL()),portrait);
   assert.equal(await p.locator('#pixelForgeName').inputValue(),saved.name);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const school=await p.locator('#pixelSchool').inputValue();await p.locator('#pixelForgePalette').selectOption('lime');
   const modified=await p.locator('#pixelForgePortrait').evaluate(c=>c.toDataURL());assert.notEqual(modified,portrait);
   await p.locator('#pixelForgeUse').click();assert.equal(await p.locator('#pixelFighter').inputValue(),forgeWireId({...fields,palette:'lime'}));
   assert.equal(await p.locator('#pixelSchool').inputValue(),school,'Fighter changes do not overwrite elemental school');
   assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('rb-samurai-pixel-roster-v1')).find(x=>x.id===id).palette,saved.id),'shadow','Equipping a draft does not overwrite local saved fighter');
   console.log('SAMURAI_FORGE_BROWSER_PASS',width,height,'saved roster, reload, same portraits, draft, selected school preserved');
  }finally{await p.close();}
 }
}
