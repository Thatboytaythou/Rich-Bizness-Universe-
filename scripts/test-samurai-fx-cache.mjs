import assert from 'node:assert/strict';
import {paintCachedGlow,paintCachedDamage,damagePop} from '../apps/web/src/pages/games/samurai-fx-cache.ts';
let canvases=0,gradients=0,text=0;
function context(){return new Proxy({imageSmoothingEnabled:false,draws:[]},{
 get(target,key){if(key in target)return target[key];if(key==='createRadialGradient')return()=>{gradients++;return {addColorStop(){}}};if(key==='strokeText'||key==='fillText')return()=>text++;if(key==='drawImage')return (...a)=>target.draws.push(a);return ()=>{};},
 set(target,k,v){target[k]=v;return true;}
 });}
const before=globalThis.document;
globalThis.document={createElement(){canvases++;return {width:0,height:0,getContext:()=>context()}}};
try {
 const c=context();for(let i=0;i<60;i++)paintCachedGlow(c,i,25,16+i/16,'#fff8aacc','#ffaabb60','#ffaabb00',.44);
 assert.equal(gradients,1);assert.equal(canvases,1);assert.equal(c.draws.length,60);assert.equal(c.imageSmoothingEnabled,false);
 assert.deepEqual(c.draws[0].slice(1),[-16,9,32,32]);
 for(let i=0;i<60;i++)paintCachedDamage(c,17,true,0,40+i,80-i,i*12,false);
 assert.equal(canvases,2);assert.equal(text,4,'Number and LIFE BREAK only rasterized once');assert.equal(c.draws.length,120);
 for(let i=0;i<80;i++)paintCachedGlow(c,1,2,20,'#'+String(i).padStart(6,'0'),'#ffaa3360','#ffaa3300');
 const count=canvases;paintCachedGlow(c,0,0,20,'#000079','#ffaa3360','#ffaa3300');assert.equal(canvases,count,'Newest normalized glow reused after bounded cache fills');
 assert.equal(damagePop(0,false),1);assert.equal(damagePop(50,true),1);assert.ok(damagePop(50,false)>1);assert.equal(damagePop(150,false),1);
 console.log('FX_CACHE_PASS 60 moving glows use one gradient; 60 hit labels use one text raster; bounded eviction; pop and reduced-motion preserved');
}finally{if(before===undefined)delete globalThis.document;else globalThis.document=before;}
