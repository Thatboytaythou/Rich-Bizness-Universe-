import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-engine.ts'],bundle:true,write:false,format:'esm'});
const e=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const {ROSTER,STAGES,CARDS,ELEMENTS,THRESHOLDS,starterProgress,readProgress,stageFor,makeUnit,createBattle,resolveTurn,canAct,settle,advantage}=e;
assert.equal(ROSTER.length,60);assert.equal(new Set(ROSTER.map(s=>s.id)).size,60);assert.equal(new Set(ROSTER.map(s=>s.signature)).size,60);
assert.equal(ROSTER.filter(s=>s.kind==='Hero').length,30);assert.equal(ROSTER.filter(s=>s.kind==='Monster').length,30);assert.equal(new Set(ROSTER.map(s=>s.shape)).size,12);
assert.equal(STAGES.length,4);assert.equal(ROSTER.length*STAGES.length,240);
for(const s of ROSTER){let preceding=makeUnit(s.id,0);for(let st=1;st<4;st++){const u=makeUnit(s.id,st);assert.ok(u.maxHp>preceding.maxHp&&u.attack>preceding.attack&&u.defense>preceding.defense&&u.speed>preceding.speed);assert.equal(stageFor(THRESHOLDS[st]),st);preceding=u;}const progress=starterProgress();progress.xp[s.id]=0;progress.party=[s.id,...progress.party.filter(id=>id!==s.id)].slice(0,3);
 const b=createBattle(progress,0);b.enemyFocus=0;const n=resolveTurn(b,'signature');assert.notEqual(n,b);assert.ok(n.messages.join(' ').includes(s.signature));assert.ok(n.focus<3);assert.equal(b.turn,1,'turn resolution is immutable');}
for(const a of ELEMENTS)for(const b of ELEMENTS){const n=advantage(a,b);assert.ok([.78,1,1.35].includes(n));}
const all=new Set();for(let i=0;i<20;i++)for(const u of createBattle(starterProgress(),i).rival)all.add(u.id);assert.equal(all.size,60);
const bad=readProgress({version:1,party:['fake','gold-sentinel','gold-sentinel'],xp:{fake:99999,'gold-sentinel':Infinity},zone:999,cards:['fake'],deck:['fake'],wins:-100});assert.equal(bad.party.length,3);assert.equal(bad.xp['gold-sentinel'],0);assert.ok(!Object.hasOwn(bad.xp,'fake'));assert.deepEqual(bad.deck,['arc','aegis','mend','rupture']);assert.equal(bad.zone,19);
let b=createBattle(starterProgress(),0);assert.ok(!canAct(b,'bind'));b.focus=0;assert.equal(resolveTurn(b,'signature'),b);assert.equal(resolveTurn(b,'card:nova'),b);
b.focus=3;const guards=resolveTurn(b,'guard');assert.ok(guards.focus>=5);assert.ok(guards.ally[0].hp<=b.ally[0].hp);
const swap=resolveTurn(guards,'swap:1');assert.equal(swap.active,1);
let capture=createBattle(starterProgress(),0);capture.rival[0].hp=1;const name=capture.rival[0].id;capture=resolveTurn(capture,'bind');assert.ok(capture.captured.includes(name));assert.equal(capture.enemy,1);
let p=starterProgress();
for(let wins=0;wins<8;wins++){
 let match=createBattle(p,0),max=80;
 while(match.outcome==='playing'&&max-->0){let a=match.ally[match.active],cmd=canAct(match,'bind')?'bind':a.hp<a.maxHp*.58&&canAct(match,'card:mend')?'card:mend':canAct(match,'signature')?'signature':'strike';match=resolveTurn(match,cmd);}
 assert.equal(match.outcome,'won','initial realm remains beatable');const result=settle(p,match);p=result.progress;assert.equal(p.wins,wins+1);
}
assert.equal(stageFor(p.xp['gold-sentinel']),3);assert.equal(p.cards.length,8);assert.ok(Object.keys(p.xp).length>3);assert.equal(settle(p,{...b,outcome:'lost'}).progress,p);
console.log('HERO_EVOLUTION_ENGINE_PASS 60 unique recruits, 240 stage stats, all signatures, elemental matchups, 20 realms, bounded save, focus, cards, swaps, capture, victory and Mega progression');
const trained=starterProgress();trained.zone=19;trained.wins=24;trained.cards=CARDS.map(c=>c.id);trained.deck=['mend','nova','drain','ward','arc'];for(const s of ROSTER)trained.xp[s.id]=15;
for(const [zone,party] of [[18,['umbra-coil','verdant-keeper','coral-seer']],[19,['solar-seraph','jade-beetle','tide-guardian']]]){
 trained.party=party;let m=createBattle(trained,zone);while(m.outcome==='playing'){const a=m.ally[m.active],c=canAct(m,'bind')?'bind':a.hp<a.maxHp*.46&&canAct(m,'card:mend')?'card:mend':canAct(m,'art:3')?'art:3':a.megaUsed&&canAct(m,'art:2')?'art:2':a.megaUsed&&canAct(m,'card:nova')?'card:nova':m.focus<6?'guard':'strike';m=resolveTurn(m,c);}assert.equal(m.outcome,'won','trained tactical party can conquer final realms');
}
const artBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-art.ts'],bundle:true,write:false,format:'esm'});const {evolutionArt,spriteFor,SPRITE_CELL}=await import('data:text/javascript;base64,'+Buffer.from(artBundle.outputFiles[0].text).toString('base64'));
const arts=new Set();for(const s of ROSTER)for(let stage=0;stage<4;stage++){const art=evolutionArt(s,stage,'test');assert.match(art,/<svg/);assert.match(art,/<image href="\/images\/hero-evolution\//);assert.ok(spriteFor(s,stage));arts.add(art.replace(/aria-label="[^"]+"|data-art-id="[^"]+"|data-evolution="[^"]+"/g,""));}
assert.equal(arts.size,240);
const sharp=(await import('sharp')).default;const paths=new Set();for(const s of ROSTER)for(let stage=0;stage<4;stage++)paths.add(spriteFor(s,stage).url);assert.equal(paths.size,8);
for(const url of paths){const file='apps/web/public'+url,meta=await sharp(file).metadata();assert.equal(meta.width,SPRITE_CELL*5);assert.equal(meta.height,SPRITE_CELL*6);assert.ok(meta.hasAlpha);const raw=await sharp(file).ensureAlpha().raw().toBuffer();for(let row=0;row<6;row++)for(let col=0;col<5;col++){let visible=0;for(let y=row*SPRITE_CELL;y<(row+1)*SPRITE_CELL;y++)for(let x=col*SPRITE_CELL;x<(col+1)*SPRITE_CELL;x++)if(raw[(y*meta.width+x)*4+3]>96)visible++;assert.ok(visible>1800,'sprite cell contains actual image '+url+' '+row+','+col);}}
console.log('HERO_EVOLUTION_ART_PASS 240 illustrated form sprites across eight transparent atlases; final realms beatable by trained parties');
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
const fireProgress=starterProgress();fireProgress.party=['pyre-drake','gold-sentinel','storm-heir'];fireProgress.xp['pyre-drake']=3;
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
