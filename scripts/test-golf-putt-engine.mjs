import assert from 'node:assert/strict';
import {COURSES,courseHole,PuttRound,replayCourse,decodeShot,dist} from '../apps/web/src/pages/games/golf-putt-engine.ts';
export const SOLUTIONS = [[{"a":-1571,"p":1000}],[{"a":-1571,"p":1000}],[{"a":-1571,"p":1000}],[{"a":2042,"p":1000},{"a":-1571,"p":230}],[{"a":1100,"p":1000},{"a":-2670,"p":340}],[{"a":1257,"p":890},{"a":-1414,"p":340}],[{"a":-1728,"p":780},{"a":-1414,"p":560}],[{"a":-1728,"p":780},{"a":-1414,"p":560}],[{"a":-1728,"p":780},{"a":-1414,"p":560}],[{"a":-2199,"p":1000},{"a":-1100,"p":1000}],[{"a":-942,"p":1000},{"a":-2827,"p":560}],[{"a":-1100,"p":1000},{"a":-1414,"p":340}],[{"a":-2670,"p":890},{"a":-1728,"p":890}],[{"a":-471,"p":890},{"a":-1414,"p":890}],[{"a":-2670,"p":890},{"a":-1728,"p":890}],[{"a":-2199,"p":890}],[{"a":-1728,"p":780}],[{"a":-2199,"p":1000}],[{"a":-2670,"p":670}],[{"a":-471,"p":670}],[{"a":-2670,"p":670},{"a":-2199,"p":120}]];
assert.equal(COURSES.length,7);assert.equal(new Set(COURSES.map(x=>x.name)).size,7);
for(let ci=0;ci<7;ci++){let all=[];for(let h=0;h<3;h++){const r=new PuttRound(courseHole(ci,h));const cmds=SOLUTIONS[ci*3+h];for(const c of cmds)assert.ok(r.resolve(decodeShot(c)));assert.equal(r.ball.holed,true,COURSES[ci].name+' '+h);assert.ok(r.strokes<=r.course.par);assert.equal(r.shoot({angle:0,power:1}),false);all.push(...cmds);}const a=replayCourse(ci,all),b=replayCourse(ci,JSON.parse(JSON.stringify(all)));assert.equal(a.finished,true);assert.deepEqual(a.results,b.results);assert.equal(a.total,b.total);assert.equal(a.hole,3);}
const clean={...COURSES[0],objects:[],tee:{x:335,y:112},cup:{x:300,y:112}};
const back=new PuttRound(clean);back.resolve({angle:Math.PI,power:.08});assert.ok(back.ball.holed,'full directional recoverable left putt');
const base={...clean,tee:{x:300,y:650},cup:{x:100,y:100}};
const obstacle=(kind,x,y,w,h,extra={})=>({kind,x,y,w,h,...extra});
let r=new PuttRound({...base,objects:[obstacle('water',270,550,60,45)]});r.resolve({angle:-Math.PI/2,power:.7});assert.equal(r.strokes,2);assert.equal(r.penalties,1);assert.equal(r.ball.y,650);
let flat=new PuttRound(base);flat.resolve({angle:-Math.PI/2,power:.5});let sand=new PuttRound({...base,objects:[obstacle('sand',200,350,200,300)]});sand.resolve({angle:-Math.PI/2,power:.5});assert.ok(sand.ball.y>flat.ball.y+50,'sand slows');
let ice=new PuttRound({...base,objects:[obstacle('ice',200,180,200,500)]});ice.resolve({angle:-Math.PI/2,power:.5});assert.ok(ice.ball.y<flat.ball.y-60,'ice extends roll');
r=new PuttRound({...base,objects:[obstacle('wall',250,520,100,25)]});r.resolve({angle:-Math.PI/2,power:.7});assert.ok(r.ball.y>545,'wall blocks shot');
r=new PuttRound({...base,objects:[obstacle('portal',300,600,50,50,{pair:1}),obstacle('portal',450,250,50,50,{pair:1})]});r.resolve({angle:-Math.PI/2,power:.25});assert.ok(r.ball.x>400,'portal moves ball');
assert.equal(r.shoot({angle:NaN,power:.5}),false);assert.equal(r.shoot({angle:0,power:1.1}),false);
console.log('GOLF_PUTT_ENGINE_PASS: 7 courses, 21 playable holes, deterministic replay, leftward recovery, sand, ice, wall, water penalty, portal and invalid inputs');
