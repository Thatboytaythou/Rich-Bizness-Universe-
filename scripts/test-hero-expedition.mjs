import assert from 'node:assert/strict';
import {build} from 'esbuild';
const b=await build({entryPoints:['apps/web/src/pages/games/hero-expedition-engine.ts'],bundle:true,write:false,format:'esm'});const w=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
const eBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-engine.ts'],bundle:true,write:false,format:'esm'});const e=await import('data:text/javascript;base64,'+Buffer.from(eBundle.outputFiles[0].text).toString('base64'));
const {createMap,initialQuest,openTile,moveWorld,pathTo,currentSite,nextObjective,interact,eligible,completeEncounter,readExpedition,expeditionBattle,claimQuestXP}=w;
function walk(map,q,site){const path=pathTo(map,q,map.sites[site]);for(const d of path){const next=moveWorld(map,q,d);assert.notEqual(next,q);q=next;}assert.equal(currentSite(map,q),site);return q;}
for(let zone=0;zone<20;zone++){
 const map=createMap(zone);assert.equal(map.tiles.length,63);let q=initialQuest(map);assert.equal(nextObjective(q),'quest');
 for(const name of ['quest','relic','wild','dungeon','boss']){const p=pathTo(map,q,map.sites[name]);assert.ok(p.length>0,'each landmark reachable');}
 const blocked=map.tiles.find(t=>!openTile(map,t.x,t.y));assert.ok(blocked);assert.equal(pathTo(map,q,blocked).length,0);
 q=walk(map,q,'boss');assert.equal(eligible('boss',q),false);assert.equal(interact(map,q).encounter,undefined);
 q=walk(map,q,'quest');q=interact(map,q).state;assert.ok(q.accepted);assert.equal(nextObjective(q),'relic');
 q=walk(map,q,'relic');q=interact(map,q).state;assert.ok(q.relic);assert.equal(nextObjective(q),'wild');assert.equal(interact(map,q).state,q);
 q=walk(map,q,'dungeon');assert.equal(interact(map,q).encounter,undefined);
 q=walk(map,q,'wild');assert.equal(interact(map,q).encounter,'wild');assert.equal(completeEncounter(map,q,'wild',false),q);q=completeEncounter(map,q,'wild',true);assert.ok(q.wild);assert.equal(nextObjective(q),'dungeon');
 q=walk(map,q,'dungeon');assert.equal(interact(map,q).encounter,'dungeon');q=completeEncounter(map,q,'dungeon',true);assert.equal(nextObjective(q),'boss');
 q=walk(map,q,'boss');assert.equal(interact(map,q).encounter,'boss');q=completeEncounter(map,q,'boss',true);assert.ok(q.boss);assert.equal(nextObjective(q),'quest');
 q=walk(map,q,'quest');const claimed=interact(map,q);assert.ok(claimed.claim);assert.ok(claimed.state.claimed);assert.equal(nextObjective(claimed.state),null);assert.equal(interact(map,claimed.state).claim,undefined);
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
  const chosen=z===0&&i===0?'move:1':null;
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
assert.equal(earned.xp['gold-sentinel'],15);assert.equal(e.stageFor(earned.xp['gold-sentinel']),0);assert.deepEqual(earned.party,[...e.STARTERS]);assert.equal(earned.wins,6);
// Earn the remaining stages through actual victories, never premature form unlock.
for(let wins=0;earned.xp['gold-sentinel']<90&&wins<50;wins++){let b=e.createBattle(earned,0);for(let t=0;t<100&&b.outcome==='playing';t++)b=e.resolveTurn(b,e.canAct(b,'bind')?'bind':e.canAct(b,'signature')?'signature':'strike');assert.equal(b.outcome,'won');earned=e.settle(earned,b).progress;}assert.equal(e.stageFor(earned.xp['gold-sentinel']),4);
let mega=e.createBattle(earned,0);for(let i=0;i<2;i++)mega=e.resolveTurn(mega,'guard');assert.ok(e.canAct(mega,'art:3'));mega=e.resolveTurn(mega,'art:3');assert.equal(mega.ally[0].megaUsed,true);assert.equal(e.canAct(mega,'art:3'),false);assert.deepEqual(e.readProgress(JSON.parse(JSON.stringify(earned))),earned);
console.log('HERO_EVOLUTION_NATURAL_JOURNEY_PASS six initial victories, one quest receipt, continued natural training to all five stages, Mega cast and save roundtrip');
console.log('HERO_EXPEDITION_ENGINE_PASS 20 explorable maps, walkable paths, terrain collision, quest/relic/wild/dungeon/boss gates, actual battles, save validation and one-time XP');
const sharp=(await import('sharp')).default;
for(const file of ['realm-terrain.webp','realm-landmarks.webp']){const asset='apps/web/public/images/hero-evolution/'+file,meta=await sharp(asset).metadata();assert.equal(meta.width,640);assert.equal(meta.height,768);if(file==='realm-landmarks.webp'){assert.ok(meta.hasAlpha);const raw=await sharp(asset).ensureAlpha().raw().toBuffer();for(let r=0;r<6;r++)for(let c=0;c<5;c++){let ink=0;for(let y=r*128;y<(r+1)*128;y++)for(let x=c*128;x<(c+1)*128;x++)if(raw[(y*640+x)*4+3]>96)ink++;assert.ok(ink>600,'every landmark is illustrated');}}}
for(const biome of ['dawn','tidal','ember','verdant','astral']){const file='apps/web/public/images/hero-evolution/expedition-'+biome+'.webp',meta=await sharp(file).metadata();assert.equal(meta.width,768);assert.ok(meta.height>=341&&meta.height<=342);assert.ok((await sharp(file).toBuffer()).length<150000);}
console.log('HERO_EXPEDITION_ART_PASS five continuous illustrated landscapes, terrain sets and 30 unique landmarks');
for(const starter of e.MONSTER_STARTERS){
 const p=e.chooseStarter(starter),wild=expeditionBattle(p,0,'wild'),id=wild.rival[0].id;assert.notEqual(starter,id);
 let capture=wild;for(let turns=0;turns<30&&capture.outcome==='playing';turns++)capture=e.resolveTurn(capture,e.canAct(capture,'bind')?'bind':'strike');
 assert.equal(capture.outcome,'won');assert.deepEqual(e.settle(p,capture).recruited,[id]);
 let defeat=wild;for(let turns=0;turns<30&&defeat.outcome==='playing';turns++){const a=defeat.ally[defeat.active];defeat=e.resolveTurn(defeat,a.hp<a.maxHp*.58&&e.canAct(defeat,'card:mend')?'card:mend':e.canAct(defeat,'signature')?'signature':'strike');}
 assert.equal(defeat.outcome,'won');assert.deepEqual(e.settle(p,defeat).recruited,[]);
 const map=createMap(0),q={...initialQuest(map),...map.sites.wild,accepted:true,wild:true};assert.equal(interact(map,q).encounter,'wild');assert.equal(completeEncounter(map,q,'wild',true),q);
}
console.log('HERO_WILD_RECRUITMENT_PASS all three starters can deliberately capture a new creature, knockouts award no recruit, wild encounter remains available');

// All 60 species are deliberately trackable in real wild habitats, no extra
// account fields, no duplicate quest receipts, and no locked encounter bypass.
const {habitatTargets,habitatBattle,chooseLead,CHAPTERS}=w;
const discoveries=new Set();
assert.equal(new Set(CHAPTERS).size,20);
for(let z=0;z<20;z++){
 const map=createMap(z),p=e.starterProgress();
 const unvisited=initialQuest(map);
 assert.ok(habitatTargets(p,z,unvisited).every(t=>!t.available));
 assert.equal(habitatBattle(p,map,unvisited,1),null);
 let q={...unvisited,...map.sites.wild,accepted:true,wild:true};
 assert.deepEqual(habitatTargets(p,z,q).map(x=>x.available),[true,false,false]);
 assert.equal(habitatBattle(p,map,q,2),null);
 q={...q,relic:true,dungeon:true};
 assert.deepEqual(habitatTargets(p,z,q).map(x=>x.available),[true,true,false]);
 q={...q,boss:true};
 for(const t of habitatTargets(p,z,q)){
  discoveries.add(t.id);const b=habitatBattle(p,map,q,t.rank);
  assert.equal(b.rival.length,1);assert.equal(b.rival[0].id,t.id);assert.equal(b.zone,z);
  if(t.rank===1)assert.equal(b.focus,4);
  if(t.rank===2)assert.ok(b.rival[0].shield>0);
  if(t.rank===3){assert.equal(b.rival[0].echo,2);assert.equal(b.enemyFocus,4);}
  assert.equal(completeEncounter(map,q,'wild',true),q);
 }
}
assert.equal(discoveries.size,60);assert.deepEqual([...discoveries].sort(),e.ROSTER.map(s=>s.id).sort());
const lead=e.starterProgress(),changed=chooseLead(lead,'storm-heir');assert.deepEqual(changed.party,['storm-heir','gold-sentinel','pyre-drake']);assert.deepEqual(changed.xp,lead.xp);assert.equal(chooseLead(lead,'not-owned'),lead);assert.equal(e.createBattle(changed,0).ally[0].id,'storm-heir');
const hunter=e.chooseStarter('aqua-wyvern'),map0=createMap(0),q0={...initialQuest(map0),...map0.sites.wild,accepted:true,wild:true};let hunt=habitatBattle(hunter,map0,q0,1);
for(let i=0;i<40&&hunt.outcome==='playing';i++){const a=hunt.ally[hunt.active];hunt=e.resolveTurn(hunt,e.canAct(hunt,'bind')?'bind':a.hp<a.maxHp*.58&&e.canAct(hunt,'card:mend')?'card:mend':'strike');}
assert.equal(hunt.outcome,'won');assert.deepEqual(e.settle(hunter,hunt).recruited,['pyre-drake']);
console.log('HERO_HABITAT_HUNT_PASS all 60 tracked species, quest gates, ranked battle modifiers, deliberate recruitment and field team order');
for(const name of ['dawn','tidal','ember','verdant','astral','wild']){
 const file='apps/web/public/images/hero-evolution/arena-'+name+'.webp';
 const meta=await sharp(file).metadata();assert.ok(meta.width>=800&&meta.height>=280);
 assert.ok((await import('node:fs')).statSync(file).size<160000,'mobile art stays within budget');
}
console.log('HERO_CINEMATIC_ARENA_ASSETS_PASS six illustrated backgrounds, bounded image payloads');
const {changePartySlot,removePartySlot,changeDeckSlot,removeDeckSlot}=w;
let roster={...e.starterProgress(),wins:6,cards:['arc','aegis','mend','rupture','drain','rush','ward'],xp:{'gold-sentinel':2,'storm-heir':2,'pyre-drake':2,'iron-vesper':27}};
const initial=roster;roster=changePartySlot(roster,1,'iron-vesper');assert.equal(roster.party[1],'iron-vesper');assert.equal(roster.xp['iron-vesper'],27);assert.equal(changePartySlot(roster,1,'gold-sentinel'),roster);assert.equal(changePartySlot(roster,1,'storm-heir',['storm-heir']),roster);
roster=removePartySlot(roster,2);assert.deepEqual(roster.party,['gold-sentinel','iron-vesper']);roster=changePartySlot(roster,2,'storm-heir');assert.deepEqual(roster.party,['gold-sentinel','iron-vesper','storm-heir']);
const solo=e.chooseStarter('pyre-drake');assert.equal(removePartySlot(solo,0),solo);assert.equal(changePartySlot(solo,2,'gold-sentinel'),solo);
roster=changeDeckSlot(roster,4,'drain');assert.equal(roster.deck.length,5);assert.equal(changeDeckSlot(roster,4,'nova'),roster);assert.equal(changeDeckSlot(roster,2,'arc'),roster);
roster=changeDeckSlot(roster,0,'rush');const b5=e.createBattle(roster,0);assert.equal(b5.hand[0],'rush');assert.equal(b5.deck.length,5);roster=removeDeckSlot(roster,4);assert.equal(roster.deck.length,4);assert.equal(removeDeckSlot(roster,0),roster);
assert.deepEqual(roster.xp,initial.xp);assert.deepEqual(e.readProgress(roster),roster);
const high={...e.chooseStarter('aqua-wyvern'),xp:{'aqua-wyvern':99}},legendQ={...initialQuest(map0),...map0.sites.wild,accepted:true,wild:true,relic:true,dungeon:true,boss:true};
const veteran=habitatBattle(high,map0,legendQ,3),less=habitatBattle({...high,xp:{'aqua-wyvern':64}},map0,legendQ,3);
assert.ok(veteran.rival[0].maxHp>less.rival[0].maxHp&&veteran.rival[0].attack>less.rival[0].attack);assert.ok(e.masteryFor(veteran.rival[0],'master:3'));
console.log('HERO_FIELD_LOADOUT_AND_VETERAN_HUNT_PASS bounded owned roster and card swaps, active deck hand, unchanged progression, scaled veteran legend');
// All 20 chapter topologies and landmark routes differ; old saved cells stay valid.
const oldPath=[[1,5],[2,5],[3,5],[4,5],[5,5],[5,4],[5,3],[3,4],[3,3],[4,3],[6,3],[7,3],[7,2],[7,1],[1,4],[2,4],[2,3],[3,2],[4,2],[5,2],[6,2],[6,1],[7,4],[7,5],[6,5]];
const topology=new Set(),landmarks=new Set();
for(let z=0;z<20;z++){
 const map=createMap(z);topology.add(map.tiles.map(t=>openTile(map,t.x,t.y)?1:0).join(''));landmarks.add(JSON.stringify(map.sites));
 for(let y=0;y<7;y++)for(let x=0;x<9;x++){
  const old=oldPath.some(([a,b])=>x===(z%2?8-a:a)&&y===(z%4>=2?6-b:b))||(x>=1&&x<=7&&y>=1&&y<=5&&(x*73+y*47+z*113+x*y*13)%13<4);
  if(old)assert.ok(openTile(map,x,y),'legacy saved cell remains legal');
  if(openTile(map,x,y)&&!(x===map.sites.camp.x&&y===map.sites.camp.y))assert.ok(pathTo(map,map.sites.camp,{x,y}).length,'walkable destination connected');
 }
}
assert.equal(topology.size,20);assert.equal(landmarks.size,20);
console.log('HERO_CHAPTER_LAYOUTS_PASS all 20 chapters have unique connected routes, every legacy cell preserved');
const recoveryBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-recovery.ts'],bundle:true,write:false,format:'esm'});
const {newBattleJournal,recoverBattle}=await import('data:text/javascript;base64,'+Buffer.from(recoveryBundle.outputFiles[0].text).toString('base64'));
const recoverProgress=e.chooseStarter('pyre-drake'),recoverWorld={version:1,records:{}};
let match=e.createBattle(recoverProgress,0),journal=newBattleJournal(recoverProgress,recoverWorld,0,null);
for(const cmd of ['guard','signature','strike']){assert.ok(e.canAct(match,cmd));match=e.resolveTurn(match,cmd);journal.commands.push(cmd);}
journal.paused=true;assert.deepEqual(recoverBattle(JSON.parse(JSON.stringify(journal)),recoverProgress,recoverWorld).battle,match);
assert.equal(recoverBattle({...journal,commands:['master:3']},recoverProgress,recoverWorld),null);
assert.equal(recoverBattle(journal,{...recoverProgress,wins:1},recoverWorld),null);
const q={...initialQuest(createMap(0)),...createMap(0).sites.wild,accepted:true,wild:true};const inWorld={version:1,records:{0:q}},origin={zone:0,kind:'wild',rank:1};
let huntJournal=newBattleJournal(recoverProgress,inWorld,0,origin);huntJournal.commands.push('guard');
const expected=e.resolveTurn(habitatBattle(recoverProgress,createMap(0),q,1),'guard');assert.deepEqual(recoverBattle(huntJournal,recoverProgress,inWorld).battle,expected);
console.log('HERO_BATTLE_RECOVERY_PASS exact turn replay, pause, rank, focus and stale/illegal journal rejection');
let terminal=e.createBattle(recoverProgress,0),terminalJournal=newBattleJournal(recoverProgress,recoverWorld,0,null);
while(terminal.outcome==='playing'){const cmd=e.canAct(terminal,'signature')?'signature':'strike';terminalJournal.commands.push(cmd);terminal=e.resolveTurn(terminal,cmd);}
assert.equal(terminal.outcome,'won');
const terminalRestored=recoverBattle(terminalJournal,recoverProgress,recoverWorld);assert.equal(terminalRestored.battle.outcome,'won');
const rewarded=e.settle(recoverProgress,terminalRestored.battle).progress;assert.equal(rewarded.wins,recoverProgress.wins+1);assert.equal(recoverBattle(terminalJournal,rewarded,recoverWorld),null,'the same terminated fight cannot give rewards twice');
console.log('HERO_TERMINAL_RECOVERY_PASS terminal move recovered before settlement; completed reward invalidates journal');
for(let z=0;z<20;z++){
 const map=createMap(z),point=w.secretPoint(map);assert.ok(openTile(map,point.x,point.y));assert.ok(!currentSite(map,point));assert.ok(pathTo(map,map.sites.camp,point).length);
 const quest={...initialQuest(map),...point,accepted:true,relic:true,wild:true,dungeon:true,boss:true,claimed:true};
 const p=e.starterProgress();p.zone=z;assert.equal(w.habitatBattle(p,map,{...quest,claimed:false},4),null);assert.ok(w.atSecret(map,quest));
 const b=w.habitatBattle(p,map,quest,4);assert.ok(b);assert.equal(b.realmRule,w.realmRule(z));assert.equal(b.rival[0].id,w.secretTarget(p,z,quest).id);
 const world={version:1,records:{[z]:quest}},j=newBattleJournal(p,world,z,{zone:z,kind:'wild',rank:4});j.commands.push('guard');assert.deepEqual(recoverBattle(j,p,world).battle,e.resolveTurn(b,'guard'));
}
for(const zone of [1,4,8,12,16]){
 const b=expeditionBattle(e.starterProgress(),zone,'dungeon');assert.equal(b.realmRule,w.realmRule(zone));b.turn=e.REALM_RULES[b.realmRule].period;b.ally[0].hp-=20;b.rival[0].hp-=20;
 const n=e.resolveTurn(b,b.realmRule==='ember'?'strike':'guard');assert.ok(n.visualBeats.some(x=>x.command==='field-tick'),b.realmRule+' executes actual field beat');
}
console.log('HERO_SECRET_REALMS_PASS 20 hidden sanctums, five active dungeon rules, exact journal recovery, locked before claim');
