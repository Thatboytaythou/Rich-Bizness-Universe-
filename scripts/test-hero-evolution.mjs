import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-engine.ts'],bundle:true,write:false,format:'esm'});
const e=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const {ROSTER,STAGES,CARDS,ELEMENTS,THRESHOLDS,starterProgress,chooseStarter,MONSTER_STARTERS,readProgress,stageFor,makeUnit,createBattle,resolveTurn,canAct,settle,advantage}=e;
assert.equal(ROSTER.length,60);assert.equal(new Set(ROSTER.map(s=>s.id)).size,60);assert.equal(new Set(ROSTER.map(s=>s.signature)).size,60);
assert.equal(ROSTER.filter(s=>s.kind==='Hero').length,30);assert.equal(ROSTER.filter(s=>s.kind==='Monster').length,30);assert.equal(new Set(ROSTER.map(s=>s.shape)).size,12);
assert.equal(STAGES.length,5);assert.equal(ROSTER.length*STAGES.length,300);
for(const s of ROSTER){let preceding=makeUnit(s.id,0);for(let st=1;st<5;st++){const u=makeUnit(s.id,st);assert.ok(u.maxHp>preceding.maxHp&&u.attack>preceding.attack&&u.defense>preceding.defense&&u.speed>preceding.speed);assert.equal(stageFor(THRESHOLDS[st]),st);preceding=u;}const progress=starterProgress();progress.xp[s.id]=0;progress.party=[s.id,...progress.party.filter(id=>id!==s.id)].slice(0,3);
 const b=createBattle(progress,0);b.enemyFocus=0;const n=resolveTurn(b,'signature');assert.notEqual(n,b);assert.ok(n.messages.join(' ').includes(s.signature));assert.ok(n.focus<3);assert.equal(b.turn,1,'turn resolution is immutable');}
for(const a of ELEMENTS)for(const b of ELEMENTS){const n=advantage(a,b);assert.ok([.78,1,1.35].includes(n));}
const all=new Set();for(let i=0;i<20;i++)for(const u of createBattle(starterProgress(),i).rival)all.add(u.id);assert.equal(all.size,60);
const bad=readProgress({version:1,party:['fake','gold-sentinel','gold-sentinel'],xp:{fake:99999,'gold-sentinel':Infinity},zone:999,cards:['fake'],deck:['fake'],wins:-100});assert.equal(bad.party.length,1);assert.equal(bad.xp['gold-sentinel'],0);assert.ok(!Object.hasOwn(bad.xp,'fake'));assert.deepEqual(bad.deck,['arc','aegis','mend','rupture']);assert.equal(bad.zone,19);
for(let zone=0;zone<20;zone++){
 let battle=createBattle(starterProgress(),zone);for(let turn=0;turn<8&&battle.outcome==='playing';turn++){
  const snapshot=JSON.stringify(battle),intent=e.rivalIntent(battle);assert.ok(intent);assert.equal(JSON.stringify(battle),snapshot);
  const next=resolveTurn(battle,'guard'),beat=next.visualBeats.find(v=>v.actor==='rival'&&!['burn-tick','echo-tick'].includes(v.command));if(beat)assert.equal(beat.command,intent.command,'visible telegraph is the actual resolved rival action');battle=next;
 }
}
console.log('HERO_RIVAL_INTENT_PASS 20 realms telegraph actual enemy choices without mutating battle');
let b=createBattle(starterProgress(),0);assert.ok(!canAct(b,'bind'));b.focus=0;assert.equal(resolveTurn(b,'signature'),b);assert.equal(resolveTurn(b,'card:nova'),b);
b.focus=3;const guards=resolveTurn(b,'guard');assert.ok(guards.focus>=5);assert.ok(guards.ally[0].hp<=b.ally[0].hp);
const swap=resolveTurn(guards,'swap:1');assert.equal(swap.active,1);
let capture=createBattle(starterProgress(),0);capture.rival[0].hp=1;const name=capture.rival[0].id;capture=resolveTurn(capture,'bind');assert.ok(capture.captured.includes(name));assert.equal(capture.enemy,1);
let p=starterProgress();
for(let wins=0;wins<45;wins++){
 let match=createBattle(p,0),max=80;
 while(match.outcome==='playing'&&max-->0){let a=match.ally[match.active],cmd=canAct(match,'bind')?'bind':a.hp<a.maxHp*.58&&canAct(match,'card:mend')?'card:mend':canAct(match,'signature')?'signature':'strike';match=resolveTurn(match,cmd);}
 assert.equal(match.outcome,'won','initial realm remains beatable');const result=settle(p,match);p=result.progress;assert.equal(p.wins,wins+1);
}
assert.equal(stageFor(p.xp['gold-sentinel']),4);assert.equal(p.cards.length,8);assert.ok(Object.keys(p.xp).length>3);assert.equal(settle(p,{...b,outcome:'lost'}).progress,p);
console.log('HERO_EVOLUTION_ENGINE_PASS 60 unique recruits, 300 stage stats, all signatures, elemental matchups, 20 realms, bounded save, focus, cards, swaps, capture, victory and Mega progression');
const trained=starterProgress();trained.zone=19;trained.wins=24;trained.cards=CARDS.map(c=>c.id);trained.deck=['mend','nova','drain','ward','arc'];for(const s of ROSTER)trained.xp[s.id]=64;
for(const [zone,party] of [[18,['umbra-coil','verdant-keeper','coral-seer']],[19,['solar-seraph','jade-beetle','tide-guardian']]]){
 trained.party=party;let m=createBattle(trained,zone);while(m.outcome==='playing'){const a=m.ally[m.active],c=canAct(m,'bind')?'bind':a.hp<a.maxHp*.46&&canAct(m,'card:mend')?'card:mend':canAct(m,'art:3')?'art:3':a.megaUsed&&canAct(m,'art:2')?'art:2':a.megaUsed&&canAct(m,'card:nova')?'card:nova':m.focus<6?'guard':'strike';m=resolveTurn(m,c);}assert.equal(m.outcome,'won','trained tactical party can conquer final realms');
}
const artBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-art.ts'],bundle:true,write:false,format:'esm'});const {evolutionArt,spriteFor,SPRITE_CELL}=await import('data:text/javascript;base64,'+Buffer.from(artBundle.outputFiles[0].text).toString('base64'));
const arts=new Set();for(const s of ROSTER)for(let stage=0;stage<4;stage++){const art=evolutionArt(s,stage,'test');assert.match(art,/<svg/);assert.match(art,/<image href="\/images\/hero-evolution\//);assert.ok(spriteFor(s,stage));arts.add(art.replace(/aria-label="[^"]+"|data-art-id="[^"]+"|data-evolution="[^"]+"/g,""));}
assert.equal(arts.size,240);
const sharp=(await import('sharp')).default;const paths=new Set();for(const s of ROSTER)for(let stage=0;stage<4;stage++)paths.add(spriteFor(s,stage).url);assert.equal(paths.size,9);
for(const url of paths){const file='apps/web/public'+url,meta=await sharp(file).metadata(),starter=url.includes('starter-lineages'),cell=starter?320:SPRITE_CELL,cols=starter?3:5,rows=starter?4:6;assert.equal(meta.width,cell*cols);assert.equal(meta.height,cell*rows);assert.ok(meta.hasAlpha);const raw=await sharp(file).ensureAlpha().raw().toBuffer();for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){let visible=0;for(let y=row*cell;y<(row+1)*cell;y++)for(let x=col*cell;x<(col+1)*cell;x++)if(raw[(y*meta.width+x)*4+3]>96)visible++;assert.ok(visible>1800,'sprite cell contains actual image '+url+' '+row+','+col);}}
console.log('HERO_EVOLUTION_ART_PASS 240 illustrated form sprites across nine transparent atlases; final realms beatable by trained parties');
const artRulesBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-arts.ts'],bundle:true,write:false,format:'esm'});const {artFor,techniqueFor,moveCount,TECHNIQUE_SLOTS}=await import('data:text/javascript;base64,'+Buffer.from(artRulesBundle.outputFiles[0].text).toString('base64'));
const activeArts=new Set(ROSTER.map(s=>s.signature));
for(const s of ROSTER)for(const tier of [1,2,3]){
 const progress=starterProgress();progress.xp[s.id]=THRESHOLDS[tier];progress.party=[s.id,...progress.party.filter(id=>id!==s.id)].slice(0,3);
 let battle=createBattle(progress,0),a=battle.ally[0],r=battle.rival[0];
 battle.focus=6;battle.enemyFocus=0;r.hp=r.maxHp=1000;r.attack=0;r.speed=100;a.hp-=45;a.burn=1;a.mark=1;
 const art=artFor(s,tier);activeArts.add(art.name);assert.equal(canAct(battle,'art:'+tier),true);
 const next=resolveTurn(battle,'art:'+tier);assert.match(next.messages.join(' '),new RegExp(art.name.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&')));
 assert.equal(next.focus,6-art.cost);assert.ok(next.rival[0].hp<r.hp,'advanced art actually attacks');
 if(art.effects.includes('burn'))assert.equal(next.rival[0].burn,1);
 if(art.effects.includes('mark'))assert.ok(next.rival[0].mark>=1);
 if(art.effects.includes('shield'))assert.ok(next.ally[0].shield>0);
 if(art.effects.includes('evade'))assert.ok(next.ally[0].evade===1||next.messages.join(' ').includes('evades part of the hit'));
 if(art.effects.includes('echo'))assert.ok(next.ally[0].echo>=1);
 if(art.effects.includes('stagger'))assert.ok(next.rival[0].stagger||next.messages.join(' ').includes('was staggered'));
 if(art.effects.includes('cleanse'))assert.equal(next.ally[0].burn,0);
 if(art.effects.includes('heal')||art.effects.includes('drain'))assert.ok(next.ally[0].hp>a.hp-10,'recovery effects actually restore health');
 if(tier===3){assert.ok(next.ally[0].megaUsed);next.focus=6;assert.equal(canAct(next,'art:3'),false,'Mega art is single-use per creature each battle');}
}
assert.equal(activeArts.size,240);
let cardsBattle=createBattle(starterProgress(),0);assert.deepEqual(cardsBattle.hand,['arc','aegis','mend']);assert.deepEqual(cardsBattle.pile,['rupture']);assert.equal(canAct(cardsBattle,'card:rupture'),false);
cardsBattle=resolveTurn(cardsBattle,'card:aegis');assert.ok(cardsBattle.hand.includes('rupture'));assert.ok(cardsBattle.discard.includes('aegis'));assert.ok(!cardsBattle.hand.includes('aegis'));
cardsBattle.focus=6;cardsBattle=resolveTurn(cardsBattle,'card:rupture');assert.ok(cardsBattle.hand.includes('aegis'));assert.equal(new Set([...cardsBattle.hand,...cardsBattle.pile,...cardsBattle.discard]).size,cardsBattle.deck.length);
const locked=createBattle(starterProgress(),0);locked.focus=6;assert.equal(canAct(locked,'art:1'),false);assert.equal(resolveTurn(locked,'art:3'),locked);
const fireProgress=starterProgress();fireProgress.party=['pyre-drake','gold-sentinel','storm-heir'];fireProgress.xp['pyre-drake']=17;
let fb=createBattle(fireProgress,0);fb.focus=6;fb.rival[0].hp=fb.rival[0].maxHp=1000;fb.rival[0].attack=0;fb=resolveTurn(fb,'art:1');assert.equal(fb.rival[0].burn,1);const beforeBurn=fb.rival[0].hp;fb=resolveTurn(fb,'guard');assert.equal(fb.rival[0].burn,0);assert.equal(beforeBurn-fb.rival[0].hp,8);
console.log('HERO_EVOLUTION_ARTS_PASS 240 named active arts, tier and focus gating, single-use Mega, eight elemental effects, duration, real four-card draw and recycle');
const fxBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-fx.ts'],bundle:true,write:false,format:'esm'});const {elementalFx,echoSprite}=await import('data:text/javascript;base64,'+Buffer.from(fxBundle.outputFiles[0].text).toString('base64'));
const fxShapes=new Set();for(const element of ELEMENTS){const normal=elementalFx(element,false,'rival'),mega=elementalFx(element,true,'ally');assert.match(normal,new RegExp('data-element-fx="'+element+'"'));assert.equal((normal.match(/class="fx-spark"/g)||[]).length,9);assert.equal((mega.match(/class="fx-spark"/g)||[]).length,20);assert.match(mega,/translate\(360 0\) scale\(-1 1\)/);fxShapes.add(normal.replace(/data-element-fx="[^"]+"|style="[^"]+"/g,''));assert.match(echoSprite(element),/evo-echo-creature/);}assert.equal(fxShapes.size,8);
console.log('HERO_EVOLUTION_ELEMENTAL_FX_PASS eight distinct authored effects, bounded particles, mirrored Mega and visible summon artwork');

const allMoves=new Set();
for(const s of ROSTER) for(let stage=0;stage<4;stage++){
 const pr=starterProgress();pr.party=[s.id,...pr.party.filter(id=>id!==s.id)].slice(0,3);pr.xp[s.id]=THRESHOLDS[stage];
 const b=createBattle(pr,0);b.focus=6;b.enemyFocus=0;b.rival[0].hp=b.rival[0].maxHp=1000;b.rival[0].attack=0;b.rival[0].speed=100;b.ally[0].hp-=30;
 const actions=['strike','signature','move:1','move:2','move:3','move:4','art:1','art:2','art:3'];
 assert.equal(actions.filter(c=>canAct(b,c)).length,[4,6,8,9][stage]);assert.equal(moveCount(stage),[4,6,8,9][stage]);
 for(const slot of TECHNIQUE_SLOTS){const m=techniqueFor(s,slot);allMoves.add(m.name);const cmd='move:'+slot;
  if(stage<m.stage){assert.equal(resolveTurn(b,cmd),b);continue;}
  const n=resolveTurn(b,cmd);assert.notEqual(n,b);assert.match(n.messages.join(' '),new RegExp(m.shortName));assert.equal(n.focus,6-m.cost);assert.ok(n.rival[0].hp<b.rival[0].hp);
  const low={...b,focus:m.cost-1};assert.equal(resolveTurn(low,cmd),low);
 }
}
assert.equal(allMoves.size,240);console.log('HERO_EVOLUTION_MOVES_PASS all 60 species have 4/6/8/9 real tier-gated moves, 240 additional named techniques, focus and damage verified');

// The renderer consumes engine-confirmed beats in initiative order, not a
// guessed player effect or net HP delta. Every school/tier has a unique
// silhouette and motion recipe irrespective of the palette.
const {choreographyFor,choreographedFx}=await import('data:text/javascript;base64,'+Buffer.from(fxBundle.outputFiles[0].text).toString('base64'));
const recipes=new Set(),schoolsSeen=new Map();
for(const s of ROSTER){
 const progress=starterProgress();progress.party=[s.id,...progress.party.filter(id=>id!==s.id)].slice(0,3);progress.xp[s.id]=64;
 for(const cmd of ['signature','move:1','move:2','move:3','move:4','art:1','art:2','art:3']){
  const battle=createBattle(progress,0);battle.focus=6;battle.enemyFocus=0;battle.rival[0].hp=battle.rival[0].maxHp=1000;
  const after=resolveTurn(battle,cmd),player=after.visualBeats.find(v=>v.actor==='ally'&&v.command===cmd);
  assert.ok(player&&!player.skipped);const recipe=choreographyFor(player);
  assert.ok(recipe.impact>0&&recipe.impact<recipe.duration);
  const svg=choreographedFx(recipe,'ally');assert.match(svg,/data-motion=/);assert.match(svg,/data-element-fx=/);
  const mirrored=choreographedFx(recipe,'rival');assert.match(mirrored,/translate\(360 0\) scale\(-1 1\)/);
  if(cmd!=='signature'){
   if(!schoolsSeen.has(s.element))schoolsSeen.set(s.element,new Map());
   schoolsSeen.get(s.element).set(cmd,recipe.motion);
  }
  recipes.add(recipe.motion);
  assert.equal(after.visualBeats[0].before.ally.hp,battle.ally[0].hp);
  for(let i=1;i<after.visualBeats.length;i++)assert.deepEqual(after.visualBeats[i-1].after,after.visualBeats[i].before);
 }
}
assert.ok(recipes.size>=20);assert.equal(schoolsSeen.size,8);for(const [school,moves] of schoolsSeen)assert.equal(new Set(moves.values()).size,7,school+' has 7 distinct tier motions');
const initiative=createBattle(starterProgress(),0);initiative.ally[0].speed=1;initiative.rival[0].speed=100;initiative.enemyFocus=0;
const exchange=resolveTurn(initiative,'strike');assert.equal(exchange.visualBeats[0].actor,'rival');assert.equal(exchange.visualBeats[1].actor,'ally');
assert.equal(exchange.visualBeats[1].before.ally.hp,exchange.visualBeats[0].after.ally.hp);
const guarded=resolveTurn(initiative,'guard');assert.equal(guarded.visualBeats[0].actor,'ally');assert.equal(choreographyFor(guarded.visualBeats[0]).motion,'guard');
const staggered=createBattle(starterProgress(),0);staggered.ally[0].stagger=true;const miss=resolveTurn(staggered,'strike').visualBeats.find(b=>b.actor==='ally');assert.ok(miss.skipped);assert.equal(choreographyFor(miss).motion,'stagger');assert.equal(miss.before.rival.hp,miss.after.rival.hp);
const noCounter=createBattle(starterProgress(),0);noCounter.rival[0].hp=1;noCounter.ally[0].speed=100;noCounter.rival[0].speed=1;
assert.equal(resolveTurn(noCounter,'strike').visualBeats.filter(v=>v.actor==='rival').length,0);
console.log('HERO_EVOLUTION_CHOREOGRAPHY_PASS all 480 species/tier techniques resolve into ordered snapshots; 56 distinct school-tier combinations, '+recipes.size+' motion families; counters, guard, stagger, and defeated-actor exclusion verified');
// A completed trade must not be undone by capturing a tombstoned creature again.
{const prior=starterProgress(),won=createBattle(prior,0),blocked=won.rival[0].id;won.outcome='won';won.captured=[blocked];const result=settle(prior,won,[blocked]);assert.ok(!Object.hasOwn(result.progress.xp,blocked));assert.ok(!result.recruited.includes(blocked));assert.equal(result.recruited.length,0);}
console.log('HERO_EVOLUTION_TRADE_CAPTURE_GUARD_PASS traded-away species cannot be recaptured by campaign settlement');

for(const id of MONSTER_STARTERS){
 let p=chooseStarter(id);assert.deepEqual(Object.keys(p.xp),[id]);assert.deepEqual(p.party,[id]);assert.deepEqual(readProgress(p),p);
 let seen=[0];
 for(let wins=0;wins<45;wins++){
  let b=createBattle(p,0);assert.equal(b.ally.length,1);assert.equal(b.rival.length,1);let turns=80;
  while(b.outcome==='playing'&&turns-->0){const a=b.ally[b.active];const c=canAct(b,'bind')?'bind':a.hp<a.maxHp*.58&&canAct(b,'card:mend')?'card:mend':canAct(b,'signature')?'signature':'strike';b=resolveTurn(b,c);}
  assert.equal(b.outcome,'won',id+' solo encounter '+wins);const r=settle(p,b);p=readProgress(r.progress);assert.equal(p.xp[id],(wins+1)*2);assert.deepEqual(p.party,[id]);if(r.evolved.includes(id))seen.push(stageFor(p.xp[id]));
 }
 assert.deepEqual(seen,[0,1,2,3,4]);assert.equal(stageFor(p.xp[id]),4);
}
console.log('HERO_ROOKIE_JOURNEY_PASS all three single-start lineages, 135 actual solo wins, no auto-fill, four earned transformations each');

{const p=chooseStarter("pyre-drake"), b=createBattle(p,0), id=b.rival[0].id; const knocked={...b,outcome:"won",captured:[]};assert.equal(settle(p,knocked).recruited.length,0);assert.deepEqual(settle(p,{...knocked,captured:[id]}).recruited,[id]);}

for(const id of MONSTER_STARTERS){
 let p=chooseStarter(id);assert.equal(e.canAwaken(p,id),false);assert.equal(e.awakenGuardian(p,id),p);const rookie=e.makePartnerUnit(p,id);
 p.xp[id]=2;assert.ok(e.makePartnerUnit(p,id).maxHp>rookie.maxHp,'level growth between forms is real');
 p.xp[id]=36;const original=e.makePartnerUnit(p,id);assert.ok(e.canAwaken(p,id));const alt=e.awakenGuardian(p,id);assert.equal(alt.xp[id],36);assert.equal(e.canAwaken(alt,id),false);const guardian=e.makePartnerUnit(alt,id);assert.ok(guardian.maxHp>original.maxHp&&guardian.defense>original.defense&&guardian.attack<original.attack&&guardian.speed<original.speed);
 assert.deepEqual(readProgress(JSON.parse(JSON.stringify(alt))),alt);
 let b=createBattle(alt,0);b.focus=6;b.ally[0].burn=2;const after=resolveTurn(b,'art:2');assert.ok(after.ally[0].shield>0);assert.equal(after.ally[0].burn,0);assert.ok(after.messages.some(m=>/unleashes/.test(m)));
 alt.xp[id]=64;const mega=createBattle(alt,0);mega.focus=6;const resolved=resolveTurn(mega,'art:3');assert.equal(resolved.ally[0].megaUsed,true);assert.ok(resolved.ally[0].shield>0);assert.equal(canAct(resolved,'art:3'),false);
 assert.equal(readProgress({...alt,xp:{[id]:0}}).paths,undefined,'early or invalid paths rejected');
}
console.log('HERO_GUARDIAN_PATH_ENGINE_PASS all three starters alternate forms, earned-level stats, real shield and cleanse, no early bonding, preserved XP and Mega gate');
{const guardian=new Set();for(const id of MONSTER_STARTERS)for(const stage of [2,3]){const s=e.species(id),alt=spriteFor(s,stage,'guardian'),base=spriteFor(s,stage);assert.notEqual(alt.url,base.url);guardian.add(alt.col+','+alt.row);}assert.equal(guardian.size,6);const file='apps/web/public/images/hero-evolution/guardian-lineages.webp',m=await sharp(file).metadata();assert.equal(m.width,960);assert.equal(m.height,640);assert.ok(m.hasAlpha);const raw=await sharp(file).ensureAlpha().raw().toBuffer();for(let r=0;r<2;r++)for(let c=0;c<3;c++){let ink=0,clear=0;for(let y=r*320;y<(r+1)*320;y++)for(let x=c*320;x<(c+1)*320;x++){const a=raw[(y*960+x)*4+3];if(a>96)ink++;if(a<5)clear++;}assert.ok(ink>12000&&clear>20000,'each Guardian form has visible artwork and a truly transparent background');}}
console.log('HERO_GUARDIAN_ART_PASS six distinct transparent Guardian forms');

// Every species keeps its existing nine Mega moves; mastery requires earned
// levels and compounds role-specific mechanics, never bypasses focus or Mega use.
const checkedRoles=new Set();
for(const s of e.ROSTER){
 const cmds=e.MASTERY_COMMANDS;
 for(let i=0;i<3;i++){
  const threshold=e.MASTERY_XP[i],cmd=cmds[i],p={...e.starterProgress(),xp:{[s.id]:threshold-1},party:[s.id]};
  assert.equal(e.masteryFor(e.makePartnerUnit(p,s.id),cmd),undefined);
  p.xp[s.id]=threshold;
  const b=e.createBattle(p,0);b.focus=6;b.enemyFocus=0;b.turn=2;b.rival[0].hp=b.rival[0].maxHp=1000;b.rival[0].shield=95;b.rival[0].speed=0;
  b.ally[0].hp=b.ally[0].maxHp-80;b.ally[0].burn=2;b.ally[0].mark=2;
  const art=e.masteryFor(b.ally[0],cmd);assert.ok(art);assert.equal(e.masteryFor(e.makeUnit(s.id,3),cmd),undefined);
  const after=e.resolveTurn(b,cmd),beat=after.visualBeats.find(v=>v.actor==='ally'&&v.command===cmd);assert.ok(beat&&!beat.skipped);
  assert.ok(beat.messages.some(m=>m.includes('MASTERY · '+art.name)));assert.match(choreographyFor(beat).name,new RegExp(art.name));
  if(s.role==='striker'&&i>=1)assert.ok(beat.after.rival.hp<beat.before.rival.hp&&beat.after.rival.shield===beat.before.rival.shield,'mastered pierce bypasses barrier');
  if(s.role==='guardian'){assert.ok(beat.after.ally.shield>beat.before.ally.shield);assert.equal(beat.after.ally.burn,0);assert.equal(beat.after.ally.mark,0);}
  if(s.role==='mystic'){assert.ok(beat.after.ally.hp>beat.before.ally.hp);if(i>=1)assert.ok(beat.after.ally.echo>=i+1);}
  if(s.role==='swift'){assert.equal(after.visualBeats[0].actor,'ally');assert.equal(beat.after.ally.evade,1);}
  assert.ok(after.focus<6);assert.ok(after.ally[0].masterUsed.includes(i+1));after.focus=6;assert.equal(e.canAct(after,cmd),false);assert.equal(e.canAct(after,'art:3'),true,'original Mega ability remains independently available');
  assert.deepEqual(e.readProgress(JSON.parse(JSON.stringify(p))),p);
 }
 checkedRoles.add(s.role);
}
assert.equal(checkedRoles.size,4);
console.log('HERO_POST_MEGA_MASTERY_PASS all 180 earned mastery abilities, four disciplines, actual damage/defense/echo/initiative, focus, one-use Mega and old save compatibility');
for(const id of e.MONSTER_STARTERS){let p=e.chooseStarter(id);p.xp[id]=99;p=e.awakenGuardian(p,id);const b=e.createBattle(p,0);b.focus=6;b.rival[0].hp=b.rival[0].maxHp=1000;const u=b.ally[0];u.burn=2;u.mark=2;assert.equal(e.masteryRole(id,u.path),'guardian');assert.equal(e.masteryFor(u,'master:3').name,'Immortal Aegis');const next=e.resolveTurn(b,'master:3'),beat=next.visualBeats.find(v=>v.actor==='ally'&&v.command==='master:3');assert.ok(beat.after.ally.shield>0);assert.equal(beat.after.ally.burn,0);assert.equal(beat.after.ally.mark,0);}
console.log('HERO_GUARDIAN_MASTERY_PASS all three defensive evolution paths retain their protective mastery identity');

for(const [lo,hi,stage] of [[1,17,0],[18,36,1],[37,64,2],[65,90,3],[91,100,4]])for(let l=lo;l<=hi;l++){assert.equal(stageFor(l-1),stage);assert.equal(e.creatureLevel(l-1),l);}
for(const s of ROSTER){let prior=e.makePartnerUnit({...starterProgress(),xp:{[s.id]:0},party:[s.id]},s.id);for(let xp=1;xp<=99;xp++){const u=e.makePartnerUnit({...starterProgress(),xp:{[s.id]:xp},party:[s.id]},s.id);assert.ok(u.maxHp>=prior.maxHp&&u.attack>=prior.attack&&u.defense>=prior.defense,'stats never regress at level '+(xp+1));prior=u;}}
for(const xp of [0,1,2,3,7,8,14,15,40,41,89,90,99,500,100000]){const old={...starterProgress(),xp:{'pyre-drake':xp},party:['pyre-drake']};delete old.levelCurve;const newP=e.upgradeLevelCurve(old);assert.equal(newP.levelCurve,2);assert.ok(newP.xp['pyre-drake']>=xp);assert.ok(e.stageFor(newP.xp['pyre-drake'])>=e.legacyStageFor(xp));assert.equal(e.upgradeLevelCurve(newP),newP);assert.deepEqual(e.readProgress(old),old);assert.deepEqual(e.readProgress(newP),newP);}
assert.equal(e.stageFor(e.legacyCurveXP(41)),3,'old high Mega does not automatically receive Mastery before level 91');
console.log('HERO_EXACT_LEVEL_CURVE_PASS 1–17 Rookie, 18–36 Champion, 37–64 Ultimate, 65–90 Mega, 91–100 Mastery Mega; one-way migration and nonregressing stats');
// Mastery must not be a reused Mega atlas. Each species has an individual
// five-stage lineage with a real new cell at Mastery, including Guardian lines.
const {formName}=await import('data:text/javascript;base64,'+Buffer.from(artBundle.outputFiles[0].text).toString('base64'));
const masterCells=new Set();
for(const s of ROSTER){
 const names=STAGES.map((_,i)=>formName(s.id,i));
 assert.equal(new Set(names).size,5,s.id+' must have five distinct form names');
 const mega=spriteFor(s,3),master=spriteFor(s,4);assert.ok(master.url.includes('/mastery-'));
 assert.notEqual(master.url,mega.url,s.id+' mastery art must be independent');
 masterCells.add(master.url+':'+master.row+','+master.col);
 assert.match(evolutionArt(s,4,'test'),/data-evolution="4"/);
}
assert.equal(masterCells.size,60);
for(const id of MONSTER_STARTERS){
 const normal=spriteFor(e.species(id),4),guardian=spriteFor(e.species(id),4,'guardian');assert.notEqual(normal.row,guardian.row);assert.notEqual(formName(id,4),formName(id,4,'guardian'));
}
for(const [file,cols,rows,cell] of [['mastery-heroes.webp',5,6,192],['mastery-monsters.webp',5,6,192],['mastery-starters.webp',3,2,320]]){
 const path='apps/web/public/images/hero-evolution/'+file,m=await sharp(path).metadata();assert.equal(m.width,cols*cell);assert.equal(m.height,rows*cell);assert.ok(m.hasAlpha);
 const raw=await sharp(path).ensureAlpha().raw().toBuffer();
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){let opaque=0,clear=0;for(let y=r*cell;y<(r+1)*cell;y++)for(let x=c*cell;x<(c+1)*cell;x++){const a=raw[(y*m.width+x)*4+3];if(a>96)opaque++;if(a<8)clear++;}assert.ok(opaque>cell*cell*.20&&clear>cell*cell*.08,file+' '+r+':'+c);}
}
console.log('HERO_MASTERY_LINEAGES_PASS 60 distinct five-stage names; 60 new Mastery sprites plus three Guardian variants');

// Whole silhouette safety is a separate release gate from loading an image.
// The previous equal-grid crop could contain many visible pixels while losing
// heads, wings or tails across cell boundaries. Inspect every atlas, including
// cells replaced by starter art, so no part of a neighbor can enter a frame.
const completeAtlases=new Map();
const completeForms=new Set();
for(const species of ROSTER)for(let stage=0;stage<5;stage++){
 for(const path of (MONSTER_STARTERS.includes(species.id)&&stage>=2?[undefined,'guardian']:[undefined])){
  const frame=spriteFor(species,stage,path);
  assert.ok(frame && frame.col>=0 && frame.col<frame.cols && frame.row>=0 && frame.row<frame.rows);
  const key=frame.url+':'+frame.row+':'+frame.col;
  assert.ok(!completeForms.has(key),'distinct forms must never share an atlas cell: '+species.id);
  completeForms.add(key);completeAtlases.set(frame.url,frame);
  assert.match(evolutionArt(species,stage,'gutter',path),/\?v=2"/);
 }
}
assert.equal(completeForms.size,309);
assert.equal(completeAtlases.size,13);
let inspectedCells=0;
for(const [url,{cell,cols,rows}] of completeAtlases){
 const {data,info}=await sharp('apps/web/public'+url).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(info.width,cols*cell);assert.equal(info.height,rows*cell);
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  let visible=0,edgeInk=0,xMin=cell,yMin=cell,xMax=-1,yMax=-1;
  for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
   const alpha=data[((row*cell+y)*info.width+col*cell+x)*4+3];
   if(alpha>16&&(x<4||y<4||x>=cell-4||y>=cell-4))edgeInk++;
   if(alpha>96){visible++;xMin=Math.min(xMin,x);yMin=Math.min(yMin,y);xMax=Math.max(xMax,x);yMax=Math.max(yMax,y);}
  }
  const label=url+' '+row+','+col;
  assert.equal(edgeInk,0,'art touches cell clipping boundary: '+label);
  assert.ok(visible>cell*cell*.13,'empty or incomplete silhouette: '+label);
  assert.ok(Math.max(xMax-xMin,yMax-yMin)>cell*.70,'undersized silhouette: '+label);
  inspectedCells++;
 }
}
assert.equal(inspectedCells,324);
console.log('HERO_SPRITE_GUTTERS_PASS 309 mapped forms; all 324 physical cells have safe transparent boundaries');

// Adaptive decisions are deterministic and use only legal, funded actions.
{const p=starterProgress(),b=createBattle(p,8);b.turn=5;b.enemyFocus=2;b.rival=[makeUnit('pyre-drake',1),makeUnit('aqua-wyvern',1)];b.ally=[makeUnit('pyre-drake',1)];b.rival[0].id='cinder-marshal';b.rival[0].hp=Math.floor(b.rival[0].maxHp*.5);b.rival[0].id='verdant-keeper';const intent=e.rivalIntent(b);assert.equal(intent.command,'swap:1');const n=resolveTurn(b,'guard');assert.equal(n.enemy,1);assert.equal(n.lastRivalSwap,5);assert.equal(n.visualBeats.find(x=>x.actor==='rival').command,'swap:1');assert.notEqual(e.chooseRival(n),'swap:0');}
{const b=createBattle(starterProgress(),10);b.turn=5;b.enemyFocus=3;b.rival=[makeUnit('dusk-paladin',1)];b.ally=[makeUnit('gold-sentinel',1)];b.ally[0].shield=100;const cmd=e.chooseRival(b);assert.ok(['signature','move:3'].includes(cmd));const n=resolveTurn(b,'strike');assert.ok(n.ally[0].hp<b.ally[0].hp);assert.equal(n.ally[0].shield,100,'piercing counter avoids shield');}
console.log('HERO_ADAPTIVE_RIVAL_PASS elemental reserve switching, cooldown, shield piercing and real resolved actions');
