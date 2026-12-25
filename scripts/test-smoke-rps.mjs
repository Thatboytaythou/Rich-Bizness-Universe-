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
