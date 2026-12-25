import assert from 'node:assert/strict';
import {createArticulatedFighters} from '../apps/web/src/pages/games/samurai-pixel-fighter.ts';
import {learnedCast,gestureForSkill} from '../apps/web/src/pages/games/samurai-cast-choreography.ts';
import {actionTip,windAction,recoverAction,refineSkeleton,jointSolve} from '../apps/web/src/pages/games/samurai-action-motion.ts';
import {disciplines} from '../apps/web/src/pages/games/samurai-disciplines.ts';
const a=[[0,-15],[1,-28],[-7,-7],[-9,0],[6,-8],[10,0],[-7,-23],[-3,-19],[8,-23],[11,-27]];
const b=[[-5,-12],[-7,-25],[-8,-6],[-13,0],[6,-14],[2,-7],[-13,-21],[-15,-24],[3,-19],[7,-24]];
const end=[[3,-15],[8,-27],[-6,-7],[-9,0],[9,-8],[12,0],[15,-26],[27,-26],[5,-20],[12,-19]];
for(const move of ['quick','low-strike','heavy','low-kick','launcher','dragon-upper','cyclone-heel','rift-throw','rift-elbow','ember-draw','gale-rush','typhoon-drop','spirit-clash','comet-crash','air-volley','blade','fusion-ground']){
 const j=new Array(20).fill(0),tip=actionTip(move);
 windAction(j,move,a,b,end,1);assert.deepEqual(j,end.flat(),'authoritative end preserved');
 const snapshot=j.slice();refineSkeleton(j,true,true,move);assert.equal(j[tip*2],snapshot[tip*2]);assert.equal(j[tip*2+1],snapshot[tip*2+1]);
 recoverAction(j,move,a,b,end,0,260,true);assert.deepEqual(j,end.flat(),'impact hold preserves endpoint');
 for(let i=0;i<=20;i++){windAction(j,move,a,b,end,i/20);refineSkeleton(j,true,true,move);assert.ok(j.every(Number.isFinite));recoverAction(j,move,a,b,end,i*15,260,false);assert.ok(j.every(Number.isFinite));}
}
const j=end.flat(),endpoint=j.slice(14,16);jointSolve(j,1,6,7,12,12,1);assert.deepEqual(j.slice(14,16),endpoint);
console.log('ACTION_CHOREOGRAPHY_PASS 17 distinct move families preserve hit endpoints; finite joint, chamber and retraction curves');
function sample(cast,t,reduced=false){
 const ink=[];const ctx=new Proxy({}, {get(_,name){return (...args)=>ink.push([name,...args]);}});
 const draw=createArticulatedFighters(ctx,147);const v={x:50,y:0,face:1,pose:'special',cast};
 draw(v,0,200,reduced);ink.length=0;draw(v,0,t,reduced);
 return ink.filter(([name])=>name==='lineTo'||name==='rotate');
}
const kinds=new Set(),releaseFrames=new Set();
for(const school of Object.keys(disciplines))for(let slot=0;slot<10;slot++){
 const cast=learnedCast(school,slot,200,430),kind=gestureForSkill(school,slot);
 kinds.add(kind);assert.equal(cast.slot,slot);
 assert.ok(cast.beats.length>=1&&cast.beats.every(b=>b.at>=200&&b.at<430&&b.gesture===kind));
 const beat=cast.beats[0].at,pre=sample(cast,Math.max(201,beat-32)),hit=sample(cast,beat),post=sample(cast,429);
 assert.notDeepEqual(pre,hit,school+' '+slot+' has readable charge and release');
 assert.notDeepEqual(hit,post,school+' '+slot+' recovers');
 releaseFrames.add(JSON.stringify(hit));
}
assert.ok(kinds.size>=14);assert.ok(releaseFrames.size>=30);
console.log('EIGHTY_CAST_CHOREOGRAPHY_PASS 80 actual learned slots,',kinds.size,'physical gesture families,',releaseFrames.size,'distinct release silhouettes');
function elbowFrame(y,face,pose,windProgress=0){
 const ink=[],ctx=new Proxy({}, {get(_,name){return (...args)=>ink.push([name,...args]);}});
 const draw=createArticulatedFighters(ctx,147);
 draw({x:60,y,face,pose,windKind:'rift-elbow',windProgress},0,200,false);
 return ink.filter(([name])=>name==='lineTo'||name==='rotate');
}
assert.notDeepEqual(elbowFrame(0,1,'wind',.9),elbowFrame(24,1,'wind',.9),'Sky Rift has its own airborne windup');
assert.notDeepEqual(elbowFrame(0,1,'rift-elbow'),elbowFrame(24,1,'rift-elbow'),'Sky Rift has its own airborne hit rig');
assert.deepEqual(elbowFrame(24,-1,'rift-elbow'),elbowFrame(24,1,'rift-elbow'),'Sky Rift body follows the existing mirrored skeleton');
console.log('SKY_RIFT_CHOREOGRAPHY_PASS distinct airborne chamber and hit silhouette, same mirrored body rig');
