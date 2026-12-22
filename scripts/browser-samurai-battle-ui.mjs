// The same real training settings now live in the paused battle sheet.
// Use the actual controls and return to the exact prior fight, never inject state.
export async function withBattleSettings(page,action){
 const active=await page.locator('#app').getAttribute('data-gameplay-active')==='true';
 const sheet=active&&await page.locator('#havocBattleHead').isVisible();
 if(sheet){await page.locator('#havocPause').tap();await page.locator('#battleSetup').tap();}
 try{return await action();}
 finally{if(sheet){await page.locator('#battleSetupBack').tap();await page.locator('#havocResume').tap();}}
}
export async function selectBattleSetting(page,selector,value){
 return withBattleSettings(page,()=>page.locator(selector).selectOption(value));
}
export async function tapBattleSetting(page,selector){
 return withBattleSettings(page,()=>page.locator(selector).tap());
}
export async function restartBattle(page){
 if(await page.locator('#havocPause').isVisible())await page.locator('#havocPause').tap();
 if(await page.locator('#havocRematch').isVisible())await page.locator('#havocRematch').tap();
 else await page.locator('#reset').tap();
}
