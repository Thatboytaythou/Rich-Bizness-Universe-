import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['apps/web/src/pages/games/smoke-rps-engine.ts'],bundle:true,write:false,format:'esm'});
const {GESTURES,resolveRound,createMatch,applyRound,rivalChoice}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
for(let p=0;p<3;p++)for(let r=0;r<3;r++)assert.equal(resolveRound(GESTURES[p],GESTURES[r]),p===r?'draw':p===(r+1)%3?'player':'rival');
assert.equal(resolveRound(null,null),'draw');assert.equal(resolveRound(null,'rock'),'rival');assert.equal(resolveRound('paper',null),'player');
for(const mode of ['duel','blitz','local']){const m=createMatch(mode);const target=mode==='blitz'?7:5;for(let i=0;i<target;i++){applyRound(m,'paper','rock');assert.equal(m.complete,i===target-1);}assert.equal(m.winner,'player');assert.throws(()=>applyRound(m,'paper','rock'),/completed/);}
const gauntlet=createMatch('gauntlet');for(let i=0;i<9;i++){applyRound(gauntlet,'rock','scissors');assert.equal(gauntlet.complete,i===8);}assert.equal(gauntlet.level,2);
const defeat=createMatch('duel');for(let i=0;i<5;i++)applyRound(defeat,'rock','paper');assert.equal(defeat.winner,'rival');
const history=[{player:'rock',rival:'paper',winner:'rival'},{player:'rock',rival:'rock',winner:'draw'}];
assert.equal(rivalChoice(history,1,()=>.8),'paper');assert.equal(rivalChoice([],2,()=>.1),'rock');
console.log('SMOKE_RPS_ENGINE_PASS: nine outcomes, deadlines, three match targets, gauntlet progression, defeat, sealed adaptive rival and terminal rejection');
const {TECHNIQUES,techniqueList,applyTechniqueRound,canUse,chooseRivalTechnique}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
assert.equal(Object.keys(TECHNIQUES).length,9);
for(const g of GESTURES)assert.equal(techniqueList(g).length,3);
for(const p of Object.keys(TECHNIQUES))for(const r of Object.keys(TECHNIQUES)){
 const m=createMatch('duel'),round=applyTechniqueRound(m,p,r);
 assert.equal(round.winner,resolveRound(TECHNIQUES[p].gesture,TECHNIQUES[r].gesture),'all technique combinations preserve the winning sign');
 const win=round.winner==='player'?p:round.winner==='rival'?r:null,lose=round.winner==='player'?r:p;
 assert.equal(round.seals,!win?0:TECHNIQUES[win].kind==='surge'&&TECHNIQUES[lose].kind!=='ward'?2:1);
 assert.ok(m.playerEnergy>=0&&m.playerEnergy<=4&&m.rivalEnergy>=0&&m.rivalEnergy<=4);
}
const energy=createMatch('duel');
let r=applyTechniqueRound(energy,'meteor-crush','razor-flash');
assert.equal(r.seals,2);assert.equal(energy.playerEnergy,0);assert.equal(energy.player,2);
assert.equal(canUse('meteor-crush',energy.playerEnergy),false);
assert.throws(()=>applyTechniqueRound(energy,'meteor-crush','razor-flash'),/Insufficient/);
applyTechniqueRound(energy,'granite-fist','razor-flash');assert.equal(energy.playerEnergy,1);
applyTechniqueRound(energy,'granite-fist','razor-flash');assert.equal(energy.playerEnergy,2);
const ward=createMatch('duel');r=applyTechniqueRound(ward,'obsidian-fort','solar-shroud');
assert.equal(r.blocked,true);assert.equal(r.seals,1);assert.equal(ward.rival,1);assert.equal(ward.playerEnergy,1);
const enough=createMatch('duel');enough.player=4;r=applyTechniqueRound(enough,'meteor-crush','razor-flash');assert.equal(enough.player,5);assert.equal(r.seals,1);
const timeout=createMatch('duel');r=applyTechniqueRound(timeout,'meteor-crush',null);assert.equal(r.seals,1);
assert.ok(Object.hasOwn(TECHNIQUES,chooseRivalTechnique(createMatch('duel'),2,()=>.2)));
console.log('SMOKE_RPS_TECHNIQUES_ENGINE_PASS: all 81 technique matchups, resource costs, surge scoring, ward defense, recharge, timeout and target caps');
