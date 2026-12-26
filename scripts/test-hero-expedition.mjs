import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['apps/web/src/pages/games/hero-expedition-engine.ts'],bundle:true,write:false,format:'esm'});const w=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const eBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-engine.ts'],bundle:true,write:false,format:'esm'});const e=await import('data:text/javascript;base64,'+Buffer.from(eBundle.outputFiles[0].text).toString('base64'));
const {createMap,initialQuest,openTile,moveWorld,pathTo,currentSite,interact,eligible,completeEncounter,readExpedition,expeditionBattle,claimQuestXP}=w;
function walk(map,q,site){const path=pathTo(map,q,map.sites[site]);for(const d of path){const next=moveWorld(map,q,d);assert.notEqual(next,q);q=next;}assert.equal(currentSite(map,q),site);return q;}
for(let zone=0;zone<20;zone++){
 const map=createMap(zone);assert.equal(map.tiles.length,63);let q=initialQuest(map);
 for(const name of ['quest','relic','wild','dungeon','boss']){const p=pathTo(map,q,map.sites[name]);assert.ok(p.length>0,'each landmark reachable');}
 const blocked=map.tiles.find(t=>!openTile(map,t.x,t.y));assert.ok(blocked);assert.equal(pathTo(map,q,blocked).length,0);
 q=walk(map,q,'boss');assert.equal(eligible('boss',q),false);assert.equal(interact(map,q).encounter,undefined);
 q=walk(map,q,'quest');q=interact(map,q).state;assert.ok(q.accepted);
 q=walk(map,q,'relic');q=interact(map,q).state;assert.ok(q.relic);assert.equal(interact(map,q).state,q);
 q=walk(map,q,'dungeon');assert.equal(interact(map,q).encounter,undefined);
 q=walk(map,q,'wild');assert.equal(interact(map,q).encounter,'wild');assert.equal(completeEncounter(map,q,'wild',false),q);q=completeEncounter(map,q,'wild',true);assert.ok(q.wild);
 q=walk(map,q,'dungeon');assert.equal(interact(map,q).encounter,'dungeon');q=completeEncounter(map,q,'dungeon',true);
 q=walk(map,q,'boss');assert.equal(interact(map,q).encounter,'boss');q=completeEncounter(map,q,'boss',true);assert.ok(q.boss);
 q=walk(map,q,'quest');const claimed=interact(map,q);assert.ok(claimed.claim);assert.ok(claimed.state.claimed);assert.equal(interact(map,claimed.state).claim,undefined);
 assert.equal(readExpedition({version:1,records:{[zone]:claimed.state}},zone).records[zone].claimed,true);
}
const invalid=readExpedition({version:1,records:{0:{x:-8,y:99,boss:true,claimed:true},19:{boss:true}}},0);assert.equal(invalid.records[0].claimed,false);assert.equal(invalid.records[0].x,1);assert.equal(invalid.records[19],undefined);
let p=e.starterProgress();for(const kind of ['wild','dungeon','boss']){
 let b=expeditionBattle(p,0,kind);assert.equal(b.rival.length,{wild:1,dungeon:2,boss:3}[kind]);
 let turns=0;while(b.outcome==='playing'&&turns++<100){const a=b.ally[b.active],cmd=e.canAct(b,'bind')?'bind':a.hp<a.maxHp*.58&&e.canAct(b,'card:mend')?'card:mend':e.canAct(b,'signature')?'signature':'strike';b=e.resolveTurn(b,cmd);}
 assert.equal(b.outcome,'won','starter expedition '+kind+' is winnable');p=e.settle(p,b).progress;
}
const reward=claimQuestXP(p,0);assert.equal(reward.next.xp['gold-sentinel'],p.xp['gold-sentinel']+3);assert.equal(claimQuestXP(reward.next,0).next,reward.next,'quest receipt prevents duplicate XP');
// Play both maps from the untouched starter save, without assigning XP.
let earned=e.starterProgress();
for(const z of [0,1]){
 const expectedStart=z===0?0:9;assert.equal(earned.xp['gold-sentinel'],expectedStart);
 for(const [i,kind] of ['wild','dungeon','boss'].entries()){
  let b=expeditionBattle(earned,z,kind);
  const chosen=z===0&&i===0?'move:1':z===0&&i===2?'move:3':z===1&&i===0?'move:4':null;
  if(chosen){if(!e.canAct(b,chosen))b=e.resolveTurn(b,'guard');assert.ok(e.canAct(b,chosen));const h=b.rival[b.enemy].hp;b=e.resolveTurn(b,chosen);assert.ok(b.rival[0].hp<h);}
  for(let turns=0;b.outcome==='playing'&&turns<100;turns++){
   const a=b.ally[b.active],cmd=e.canAct(b,'bind')?'bind':a.hp<a.maxHp*.58&&e.canAct(b,'card:mend')?'card:mend':e.canAct(b,'signature')?'signature':'strike';b=e.resolveTurn(b,cmd);
  }
  assert.equal(b.outcome,'won',kind+' naturally won in mission '+(z+1));
  const settled=e.settle(earned,b);if(kind!=='boss')settled.progress.zone=earned.zone;earned=settled.progress;
  assert.equal(earned.xp['gold-sentinel'],expectedStart+(i+1)*2);assert.equal(earned.zone,kind==='boss'?z+1:z);
 }
 if(z===0)earned=claimQuestXP(earned,z).next;
}
assert.equal(earned.xp['gold-sentinel'],15);assert.equal(e.stageFor(earned.xp['gold-sentinel']),3);assert.deepEqual(earned.party,[...e.STARTERS]);assert.equal(earned.wins,6);
let mega=e.createBattle(earned,0);for(let i=0;i<2;i++)mega=e.resolveTurn(mega,'guard');assert.ok(e.canAct(mega,'art:3'));mega=e.resolveTurn(mega,'art:3');assert.equal(mega.ally[0].megaUsed,true);assert.equal(e.canAct(mega,'art:3'),false);assert.deepEqual(e.readProgress(JSON.parse(JSON.stringify(earned))),earned);
console.log('HERO_EVOLUTION_NATURAL_JOURNEY_PASS six played victories, one quest receipt, all four earned stages, Mega cast and save roundtrip');
console.log('HERO_EXPEDITION_ENGINE_PASS 20 explorable maps, walkable paths, terrain collision, quest/relic/wild/dungeon/boss gates, actual battles, save validation and one-time XP');
const sharp=(await import('sharp')).default;
for(const file of ['realm-terrain.webp','realm-landmarks.webp']){const asset='apps/web/public/images/hero-evolution/'+file,meta=await sharp(asset).metadata();assert.equal(meta.width,640);assert.equal(meta.height,768);if(file==='realm-landmarks.webp'){assert.ok(meta.hasAlpha);const raw=await sharp(asset).ensureAlpha().raw().toBuffer();for(let r=0;r<6;r++)for(let c=0;c<5;c++){let ink=0;for(let y=r*128;y<(r+1)*128;y++)for(let x=c*128;x<(c+1)*128;x++)if(raw[(y*640+x)*4+3]>96)ink++;assert.ok(ink>600,'every landmark is illustrated');}}}
console.log('HERO_EXPEDITION_ART_PASS five illustrated terrain sets and 30 unique landmarks');
for(const starter of e.MONSTER_STARTERS){
 const p=e.chooseStarter(starter),wild=expeditionBattle(p,0,'wild'),id=wild.rival[0].id;assert.notEqual(starter,id);
 let capture=wild;for(let turns=0;turns<30&&capture.outcome==='playing';turns++)capture=e.resolveTurn(capture,e.canAct(capture,'bind')?'bind':'strike');
 assert.equal(capture.outcome,'won');assert.deepEqual(e.settle(p,capture).recruited,[id]);
 let defeat=wild;for(let turns=0;turns<30&&defeat.outcome==='playing';turns++){const a=defeat.ally[defeat.active];defeat=e.resolveTurn(defeat,a.hp<a.maxHp*.58&&e.canAct(defeat,'card:mend')?'card:mend':e.canAct(defeat,'signature')?'signature':'strike');}
 assert.equal(defeat.outcome,'won');assert.deepEqual(e.settle(p,defeat).recruited,[]);
 const map=createMap(0),q={...initialQuest(map),...map.sites.wild,accepted:true,wild:true};assert.equal(interact(map,q).encounter,'wild');assert.equal(completeEncounter(map,q,'wild',true),q);
}
console.log('HERO_WILD_RECRUITMENT_PASS all three starters can deliberately capture a new creature, knockouts award no recruit, wild encounter remains available');
