import assert from 'node:assert/strict';
import {freshFinisher,confirmFinisher,finisherWire,validFinisherWire,finisherCamera,FINISHER_SCHOOLS,FINISHER_WINDOW} from '../apps/web/src/pages/games/samurai-cinematic-finisher.ts';
import {paintCinematicFinishers} from '../apps/web/src/pages/games/samurai-cinematic-finisher-art.ts';
import {havocUltimates} from '../apps/web/src/pages/games/samurai-havoc-techniques.ts';
const trace=(wire,reduced=false,compact=false,elapsed=0)=>{
 const ops=[];let saves=0;
 const c=new Proxy({globalAlpha:1},{get(o,k){return k in o?o[k]:(...args)=>{if(k==='save')saves++;if(k==='restore')saves--;assert.ok(args.every(x=>typeof x!=='number'||Number.isFinite(x)),String(k));ops.push([k,...args]);}},set(o,k,v){o[k]=v;ops.push([k,v]);return true;}});
 paintCinematicFinishers(c,wire,147,reduced,compact,elapsed);
 assert.equal(saves,0,'Canvas save/restore always balanced');
 return ops;
};
const signatures=new Set(),compactCounts=[];
for(const kind of FINISHER_SCHOOLS)for(const side of [0,1]){
 const state=freshFinisher(),ult=havocUltimates[kind],base={kind,castName:ult.name,ultimate:true,target:'ground',clean:true,side,x:side===0?220:125,y:0,face:side===0?1:-1,now:1000,damage:0};
 for(const change of [{clean:false,damage:12},{ultimate:false,damage:12},{castName:'Not an Ultimate',damage:12},{target:'burn',damage:12},{damage:0},{damage:NaN},{face:0,damage:12}]){
  assert.equal(confirmFinisher(state,{...base,...change}),false);assert.equal(state.hits,0);
 }
 let total=0;
 for(const pulse of ult.pulses){
  total+=pulse.damage;
  const event={...base,target:pulse.target,now:1000+pulse.delay,damage:pulse.damage};
  assert.ok(confirmFinisher(state,event),kind+' real confirmed pulse');
  assert.equal(confirmFinisher(state,event),false,'Same contact cannot replay');
  assert.equal(state.damage,total);assert.ok(state.hits<=ult.pulses.length);
 }
 const now=state.at+100,wire=finisherWire([state],now);
 assert.ok(validFinisherWire(wire));assert.equal(wire[0][5],ult.pulses.length);assert.equal(wire[0][6],total);
 assert.deepEqual(finisherWire([state],state.at+FINISHER_WINDOW),[]);
 assert.deepEqual(finisherCamera(wire,0,true),[0,0]);
 assert.ok(finisherCamera(wire).every(v=>Math.abs(v)<=3));
 const full=trace(wire),compact=trace(wire,false,true);
 assert.ok(full.length>=compact.length,'Compact renderer cannot increase command count');
 assert.ok(full.length<=310,kind+' full rendering bounded: '+full.length);
 assert.ok(full.some(a=>a[0]==='fillText'&&a[1]===ult.name),'Real cast name visible');
 assert.ok(full.some(a=>a[0]==='fillText'&&a[1].includes(total+' DMG')),'Real damage receipt visible');
 assert.ok(trace(wire,true,true).length>0);
 assert.deepEqual(trace(wire,false,false,FINISHER_WINDOW),[],'Expired effect is not drawn');
 if(side===0){signatures.add(JSON.stringify(full));compactCounts.push([kind,full.length,compact.length]);}
}
assert.equal(signatures.size,8,'Eight unique scripted elemental effects');
const valid=[[0,0,200,0,1,2,35,5],[1,7,300,0,-1,3,36,8]];
assert.ok(validFinisherWire(valid));
for(const invalid of [[[0,0,200,0,1,3,35,5]],[[0,0,200,0,0,2,35,5]],[[0,0,386,0,1,2,35,5]],[[0,0,200,0,1,2,35,96]],[valid[0],valid[0]],[...valid,valid[0]]])assert.equal(validFinisherWire(invalid),false);
console.log('CINEMATIC_FINISHER_PASS 8 elements, both seats, only actual ultimate contacts, no replay, bounded age/payload/reduced motion. Ops:',compactCounts);
