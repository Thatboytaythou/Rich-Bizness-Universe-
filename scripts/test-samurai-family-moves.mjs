import assert from 'node:assert/strict';
import {familyCanChain,familyMoveFor,familyMoves,familyRigs} from '../apps/web/src/pages/games/samurai-family-combat.ts';
import {createArticulatedFighters} from '../apps/web/src/pages/games/samurai-pixel-fighter.ts';
const state={link:null,ground:true,air:false,counter:false,crouch:false,axis:0,aura:60};
assert.equal(familyMoveFor('element:fire','quick',{...state,axis:1}),'ember-draw');
assert.equal(familyMoveFor('element:fire','low-strike',{...state,link:'family-fire'}),'flame-cleave');
assert.equal(familyMoveFor('style:flash','quick',{...state,axis:1}),null);
assert.equal(familyMoveFor('element:fire','quick',{...state,axis:1,crouch:true}),null);
assert.equal(familyMoveFor('element:water','low-strike',state),null);
assert.equal(familyMoveFor('element:water','low-strike',{...state,counter:true}),'tide-riposte');
assert.equal(familyMoveFor('element:water','quick',{...state,link:'family-water'}),'undertow-lift');
assert.equal(familyMoveFor('element:air','quick',{...state,link:'launch'}),null);
assert.equal(familyMoveFor('element:air','quick',{...state,link:'launch',ground:false,air:true}),'gale-rush');
assert.equal(familyMoveFor('element:air','heavy',{...state,link:'family-air',ground:false,air:true}),'typhoon-drop');
assert.equal(familyMoveFor('element:summoner','heavy',{...state,axis:-1,aura:17}),null);
assert.equal(familyMoveFor('element:summoner','heavy',{...state,axis:-1,aura:18}),'spirit-clash');
assert.equal(familyMoveFor('forge:123','heavy',{...state,axis:-1,aura:60}),null);
assert.equal(familyMoveFor('element:summoner','quick',{...state,link:'family-spirit'}),'astral-echo');
assert.equal(familyCanChain('family-fire','low-strike'),true);
assert.equal(familyCanChain('family-fire','heavy'),false);
assert.equal(familyCanChain('family-water','quick'),true);
assert.equal(familyCanChain('family-air','heavy'),true);assert.equal(familyCanChain('family-air','low-kick'),true);
assert.equal(familyCanChain('family-spirit','quick'),true);
assert.equal(Object.keys(familyMoves).length,8);assert.equal(familyRigs.length,8);
function sample(name,progress){
 const ink=[],c=new Proxy({}, {get(_,method){return (...args)=>ink.push([method,...args]);}});
 const draw=createArticulatedFighters(c,120);
 draw({x:50,y:0,face:1,pose:'wind',windKind:name,windProgress:progress},0,200,false);
 return JSON.stringify(ink.filter(([method])=>method==='lineTo'||method==='quadraticCurveTo'));
}
const poses=new Set();
for(const [name] of familyRigs){
 assert.notEqual(sample(name,0),sample(name,1),name+' actual articulated startup/contact differs');
 poses.add(sample(name,1));
}
assert.equal(poses.size,8,'Every family move has a different physical contact silhouette');
console.log('FAMILY_MOVE_UNIT_PASS eight unique animations and all route/range prerequisites');
