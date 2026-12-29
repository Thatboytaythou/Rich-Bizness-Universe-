import assert from 'node:assert/strict';
import {StudioBattle,careerReward,makeChart} from '../apps/web/src/pages/games/studio-showdown-engine.ts';
const career={chapter:1,best:999999,fans:4000,xp:100,level:1,maxCombo:75};
const battle=new StudioBattle(1,1,'campaign',new Set(),1);
assert.deepEqual(makeChart(1,1,'campaign'),makeChart(1,1,'campaign'));
assert.notDeepEqual(makeChart(2,2,'campaign'),makeChart(1,2,'campaign'));
let aura=false,gold=false;
for(const [i,n] of battle.notes.entries()){
 assert.equal(battle.hit(n.lane,n.at),true);const score=battle.score;assert.equal(battle.hit(n.lane,n.at),false);assert.equal(battle.score,score,'duplicate cannot score');
 if(i===3){assert.ok(battle.power('aura',n.at));aura=true}
 if(!gold&&i>3&&battle.energy===100&&battle.rivalHp>0){assert.ok(battle.power('gold',n.at));gold=true}
}
battle.advance(battle.duration);assert.ok(aura&&gold);assert.equal(battle.status,'won');assert.equal(battle.accuracy,100);assert.equal(careerReward(battle,career).chapter,2);assert.equal(careerReward(battle,career).maxCombo,75);
const survival=new StudioBattle(1,1,'survival',new Set(),1);for(const n of survival.notes)survival.hit(n.lane,n.at);survival.advance(survival.duration);assert.equal(survival.status,'won');assert.equal(careerReward(survival,career).chapter,1);
const missed=new StudioBattle(1,1,'campaign',new Set(),1);assert.equal(missed.hit(0,0),false);missed.advance(10000);assert.ok(missed.misses>0);missed.advance(missed.duration);assert.equal(missed.status,'lost');
console.log('STUDIO_SHOWDOWN_ENGINE_PASS deterministic charts, timing, duplicate rejection, real powers, loss, campaign-only progression, preserved career');
