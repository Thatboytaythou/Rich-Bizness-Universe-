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
const bad=readProgress({version:1,party:['fake','gold-sentinel','gold-sentinel'],xp:{fake:99999,'gold-sentinel':Infinity},zone:999,cards:['fake'],deck:['fake'],wins:-100});assert.equal(bad.party.length,3);assert.equal(bad.xp['gold-sentinel'],0);assert.ok(!Object.hasOwn(bad.xp,'fake'));assert.deepEqual(bad.deck,['arc','aegis','mend']);assert.equal(bad.zone,19);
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
assert.equal(stageFor(p.xp['gold-sentinel']),3);assert.equal(p.cards.length,7);assert.ok(Object.keys(p.xp).length>3);assert.equal(settle(p,{...b,outcome:'lost'}).progress,p);
console.log('HERO_EVOLUTION_ENGINE_PASS 60 unique recruits, 240 stage stats, all signatures, elemental matchups, 20 realms, bounded save, focus, cards, swaps, capture, victory and Mega progression');
const trained=starterProgress();trained.zone=19;trained.wins=24;trained.cards=CARDS.map(c=>c.id);trained.deck=['mend','nova','drain'];for(const s of ROSTER)trained.xp[s.id]=15;
for(const [zone,party] of [[18,['umbra-coil','verdant-keeper','coral-seer']],[19,['solar-seraph','jade-beetle','tide-guardian']]]){
 trained.party=party;let m=createBattle(trained,zone);while(m.outcome==='playing'){const a=m.ally[m.active],c=canAct(m,'bind')?'bind':a.hp<a.maxHp*.58&&canAct(m,'card:mend')?'card:mend':canAct(m,'signature')?'signature':'strike';m=resolveTurn(m,c);}assert.equal(m.outcome,'won','trained tactical party can conquer final realms');
}
const artBundle=await build({entryPoints:['apps/web/src/pages/games/hero-evolution-art.ts'],bundle:true,write:false,format:'esm'});const {evolutionArt}=await import('data:text/javascript;base64,'+Buffer.from(artBundle.outputFiles[0].text).toString('base64'));
const arts=new Set();for(const s of ROSTER)for(let stage=0;stage<4;stage++){const art=evolutionArt(s,stage,'test');assert.match(art,/<svg/);assert.ok((art.match(/<path/g)||[]).length>6);arts.add(art.replace(/aria-label="[^"]+"|data-art-id="[^"]+"|data-evolution="[^"]+"/g,""));}
assert.equal(arts.size,240);console.log('HERO_EVOLUTION_ART_PASS 240 scalable form renders; final realms beatable by trained parties');
