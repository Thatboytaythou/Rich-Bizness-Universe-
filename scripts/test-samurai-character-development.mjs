import assert from 'node:assert/strict';
import {fighterBody,personalityPose,accentFighterBody,paintSignatureCostume} from '../apps/web/src/pages/games/samurai-character-development.ts';
import {fighterArt} from '../apps/web/src/pages/games/samurai-fighter-art.ts';
import {fighterMaterial,paintShoulder,paintLimb,paintTorso} from '../apps/web/src/pages/games/samurai-fighter-materials.ts';
import {starter,challenger,stylePresets,elementalPresets} from '../apps/web/src/pages/games/samurai-pixel-roster.ts';
const profiles=[starter,challenger,...stylePresets,...elementalPresets],family=profiles.filter(f=>fighterBody(f));
assert.equal(family.length,13);
const dedicated=family.filter(f=>['element:fire','element:water','element:air','element:summoner'].includes(f.id));
for(const pose of ['idle','guard','guard-low','flight','jump']){
 const rigs=new Set();
 for(const f of family){const rig=personalityPose(f,pose);rigs.add(JSON.stringify(rig));assert.equal(rig.flat().length,20);
  if(pose!=='flight'&&pose!=='jump')assert.equal(rig[3][1],0),assert.equal(rig[5][1],0);
  const raw=rig.flat();const before=raw.slice();accentFighterBody(raw,f,pose,93,.8,1);
  for(const i of [4,5,6,7,8,9,10,11])assert.equal(raw[i],before[i],'personality cannot move knees/feet');
  assert.ok(raw.every(Number.isFinite));
 }
 assert.equal(rigs.size,13,pose+' distinct per roster fighter');
}
const ink={base:'#356788',shadow:'#213344',mid:'#458abb',rim:'#99ddff',gold:'#fff7aa'},shapes=new Set(),costumes=new Set();
function ctx(){const calls=[],c=new Proxy({}, {get(_,name){return (...args)=>calls.push([name,...args]);}});return {calls,c};}
for(const f of profiles){
 const a=fighterArt(f),{calls,c}=ctx(),mat=fighterMaterial(a,a.skin,ink.rim,ink.base);paintShoulder(c,0,0,{...mat,...ink},false,a.armor);
 shapes.add(JSON.stringify(calls.filter(x=>['lineTo','moveTo'].includes(x[0]))));
 assert.equal(calls.filter(x=>x[0]==='save').length,calls.filter(x=>x[0]==='restore').length);
}
assert.equal(shapes.size,13,'13 independent shoulder armor silhouettes');
for(const f of dedicated){
 const a=fighterArt(f),motion={hipX:0,hipY:-15,chestX:1,chestY:-28,swing:2,direction:-1,pace:.9,compact:false};
 const one=ctx(),two=ctx(),compact=ctx();assert.ok(paintSignatureCostume(one.c,a.armor,ink,motion));
 paintSignatureCostume(two.c,a.armor,ink,{...motion,direction:1});paintSignatureCostume(compact.c,a.armor,ink,{...motion,compact:true});
 assert.notDeepEqual(one.calls,two.calls,'cloth trails relative to real movement');
 assert.ok(compact.calls.length<=one.calls.length,'low tier never adds geometry');
 costumes.add(JSON.stringify(one.calls));assert.ok(one.calls.flat().filter(x=>typeof x==='number').every(Number.isFinite));
}
assert.equal(costumes.size,4);
assert.equal(fighterBody({...family[0],id:'local-copy',appearance:family[0].id}),null,'custom fighter retains chosen fighting style, not family-specific default');
console.log('CHARACTER_DEVELOPMENT_PASS 13 distinct shoulder silhouettes, 13 grounded/flight stances, four directional costume rigs and custom identity preservation');

const f=family[0],identity=fighterArt(f),mat=fighterMaterial(identity,identity.skin,ink.rim,ink.base);
const high=ctx(),low=ctx();
paintLimb(high.c,0,-10,15,-20,6,mat,true,true,true,false);paintLimb(low.c,0,-10,15,-20,6,mat,true,true,true,true);
assert.ok(low.calls.length<high.calls.length,'adaptive limbs use fewer operations');
const firstPath=trace=>{const start=trace.findIndex(x=>x[0]==='beginPath'),end=trace.findIndex(x=>x[0]==='closePath');return trace.slice(start,end+1);};
assert.deepEqual(firstPath(high.calls),firstPath(low.calls),'adaptive mode preserves body outline');
const torso=ctx(),compactTorso=ctx();paintTorso(torso.c,0,-28,2,-15,identity,mat,false);paintTorso(compactTorso.c,0,-28,2,-15,identity,mat,true);
assert.ok(compactTorso.calls.length<torso.calls.length);assert.deepEqual(firstPath(torso.calls),firstPath(compactTorso.calls));
console.log('CHARACTER_COMPACT_PASS identical outer silhouettes, fewer limb and torso draw operations');

// All movement accents are independently authored and preserve foot anchors.
const walkSet=new Set();
for(const f of family){
 const j=personalityPose(f,'idle').flat();const old=j.slice();
 accentFighterBody(j,f,'walk',83,.8,1);
 for(const i of [4,5,6,7,8,9,10,11])assert.equal(j[i],old[i]);
 walkSet.add(JSON.stringify(j.slice(12)));
}
assert.equal(walkSet.size,13);
console.log('ROSTER_MOTION_PASS 13 unique idle, guard, low guard, jump, flight and moving arm-carriage rigs');
