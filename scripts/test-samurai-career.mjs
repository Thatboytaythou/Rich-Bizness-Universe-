import assert from 'node:assert/strict';
import {newCareer,careerPoints,careerCanSelect,careerSchool,completeCareerBattle,learnCareerSkill,equipCareerSkill,saveCareer,readCareer,CAREER_KEY} from '../apps/web/src/pages/games/samurai-career.ts';
const c=newCareer();assert.equal(careerPoints(c,'fire'),0);assert.equal(learnCareerSkill(c,'fire',0),false);
for(let i=1;i<=9;i++){assert.equal(completeCareerBattle(c,'fire'),true);assert.equal(careerPoints(c,'fire'),0);}
assert.equal(careerCanSelect(c,'water'),false);assert.equal(completeCareerBattle(c,'water'),false);
assert.equal(completeCareerBattle(c,'fire'),true);assert.equal(careerPoints(c,'fire'),1);
assert.equal(learnCareerSkill(c,'fire',9),false,'Prerequisite lock');
assert.equal(learnCareerSkill(c,'fire',0),true);assert.equal(careerPoints(c,'fire'),0);assert.equal(learnCareerSkill(c,'fire',1),false);
for(let i=1;i<10;i++){for(let j=0;j<10;j++)assert.equal(completeCareerBattle(c,'fire'),true);assert.equal(careerPoints(c,'fire'),1);assert.equal(learnCareerSkill(c,'fire',i),true);}
assert.equal(careerSchool(c,'fire').skills,1023);assert.equal(completeCareerBattle(c,'fire'),false);assert.equal(careerCanSelect(c,'water'),true);assert.equal(careerPoints(c,'water'),0);
assert.equal(completeCareerBattle(c,'water'),true);assert.equal(careerCanSelect(c,'air'),false);assert.equal(careerCanSelect(c,'fire'),true);
const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
assert.ok(saveCareer(storage,'one',c));assert.deepEqual(readCareer(storage,'one'),c);assert.equal(careerSchool(readCareer(storage,'two'),'fire').skills,0);
assert.equal(equipCareerSkill(c,'water',9),false);memory.set(CAREER_KEY+':bad',JSON.stringify({version:1,focus:'fire',schools:{fire:{battles:3,skills:1023,slot:9}}}));assert.equal(careerSchool(readCareer(storage,'bad'),'fire').skills,0);
console.log('CAREER_RULES_PASS 10 completed battles per point, 100 per mastery, prerequisites, school focus, account-scoped local storage, invalid saves rejected');
