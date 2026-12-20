import assert from 'node:assert/strict';
import {bossForWave,bossBeat,bossContact,bossRoster} from '../apps/web/src/pages/games/samurai-bosses.ts';
assert.deepEqual([4,5,6,10,15,20,25].map(bossForWave),[null,'iron',null,'storm','eclipse','iron','storm']);
const subject={x:75,y:0,crouch:false,guard:false,guardLow:false};
const [low,high,mark]=['iron','storm','eclipse'].map(key=>bossBeat(key,0,false));
assert.equal(bossContact(low,120,-1,subject),'hit');
assert.equal(bossContact(low,120,-1,{...subject,y:20}),'evade');
assert.equal(bossContact(low,120,-1,{...subject,guard:true,guardLow:true}),'guard');
assert.equal(bossContact(high,120,-1,{...subject,crouch:true}),'evade');
assert.equal(bossContact(high,120,-1,{...subject,guard:true,guardLow:false}),'guard');
assert.equal(bossContact(high,120,-1,{...subject,guard:true,guardLow:true}),'hit');
assert.equal(bossContact(mark,75,1,{...subject,y:25,guard:true}),'hit');
assert.equal(bossContact(mark,75,1,{...subject,x:106}),'evade');
for(const key of Object.keys(bossRoster)){
 const phase1=[0,1,2,3].map(i=>bossBeat(key,i,false));
 const phase2=[0,1,2,3].map(i=>bossBeat(key,i,true));
 assert.notDeepEqual(phase1.map(x=>x.move),phase2.map(x=>x.move));
 assert.ok(phase2.every(x=>x.read>=410&&x.open>=420));
}
console.log('Samurai Boss Rules PASS: rotate every fifth wave, phase changes, matched guards and distinct evasions.');
