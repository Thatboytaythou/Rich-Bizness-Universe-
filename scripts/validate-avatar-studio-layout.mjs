import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const root='apps/web/src/features/avatar/';
const source=readFileSync(root+'avatar.characters.page.ts','utf8'),css=readFileSync(root+'avatar.characters.css','utf8'),html=readFileSync('apps/web/avatar-characters.html','utf8');
const markup=source.slice(source.indexOf('root.innerHTML='),source.indexOf('  const $=<T extends HTMLElement>'));
const ids=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size,'Duplicate Studio element ID');
for(const key of ['appearance','collections','motion','quality','business','world']){assert.equal([...markup.matchAll(new RegExp('data-workspace="'+key+'"','g'))].length,1);assert.equal([...markup.matchAll(new RegExp('data-workspace-panel="'+key+'"','g'))].length,1);}
for(const id of ['acEdit','acGraphicsStatus','acCompatibility','acQualityTelemetry','acSyncStatus','acWorkspace','acCreator','acDesignPublish','acTwinReference','acClaim','acRecordStart','acStill','acShot','acProposedPrice','nameInput','auraInput','randomize','acSaveTop','acSaveEnter'])assert.ok(ids.includes(id),'Missing control '+id);
assert.match(markup,/id="acEdit"[^>]+aria-controls="acWorkspace" aria-expanded="false"/);
assert.match(source,/editor\.hidden=!open/);
assert.match(source,/saveButtons\.forEach\(b=>b\.onclick=\(\)=>void save\(b\.id==='acSaveEnter'\)\)/);
assert.match(source,/const saveButtons=\['#acSaveEnter','#acSaveTop'\]/);
assert.match(source,/visualReport=\(s:string\)=>\{\$\('#acGraphicsStatus'\)\.textContent=s/);
assert.match(source,/report=\(s:string\)=>\{\$\('#acSyncStatus'\)\.textContent=s/);
for(const duplicate of ['saveCharacter','acFitStatus','saveStatus','acPerfStatus'])assert.ok(!ids.includes(duplicate),'Duplicate Studio output '+duplicate);
assert.match(css,/\.ac-layout\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
assert.match(css,/@media\(min-width:1100px\) and \(hover:hover\) and \(pointer:fine\)/);
assert.match(css,/@media\(any-pointer:coarse\)\{\s*body\[data-page="avatar-characters"\] \.ac-shell \.ac-layout\{grid-template-columns:minmax\(0,1fr\)/);
assert.match(html,/width=device-width,initial-scale=1,viewport-fit=cover/);
assert.ok(!html.includes('user-scalable=no'));
console.log('Avatar Studio: six workspaces, unique control IDs, mobile-first layout and viewport verified');

const graphics=readFileSync(root+'avatar.graphics.ts','utf8');
assert.match(graphics,/if\(mobile&&runtime\)\{scene.remove\(runtime.root\);detachPortraitSurface\(\);disposeSkinnedAvatar\(runtime\);runtime=null/);
assert.match(graphics,/mobileFitTail=job\.then/);
assert.match(graphics,/let phoneLimit=device\.initialEdge/);assert.match(graphics,/createStudioPhonePacer\(device.initialEdge,device.maxEdge,device.constrained\)/);assert.match(graphics,/const limit=mobile\?phoneLimit:1920/);
assert.match(graphics,/if\(canvas.width!==width\|\|canvas.height!==height\)renderer.setSize/);
assert.match(graphics,/safe fallback \(enhanced fit unavailable\)/);
assert.match(source,/if\(!mobile&&!graphics&&!graphicsLoading\)void enable\(\)/);
assert.match(source,/onWorkspace=key=>/);
assert.ok(!html.includes('id="app" aria-live'));
console.log('Mobile stability policy: serialized fit, single mesh, bounded buffer, explicit 3D start, deferred optional reads');

import {createCinematicSky,createGroundShade,glassGradient,groundShadeMesh,updateSkyDaylight} from '../apps/web/src/features/avatar/avatar.cinematic.depth.ts';
const sky=createCinematicSky();assert.equal(sky.material.depthWrite,false);assert.ok(sky.geometry.attributes.position.count<400);assert.ok(sky.material.fragmentShader.includes('#include <colorspace_fragment>'));const dawn=updateSkyDaylight(sky,.18),noon=updateSkyDaylight(sky,1);assert.ok(dawn&&noon&&!dawn.equals(noon));assert.ok(sky.material.uniforms.sunDir.value.length()>.99);assert.equal(updateSkyDaylight(sky,NaN),null);sky.geometry.dispose();sky.material.dispose();
const shade=createGroundShade(),glass=glassGradient();assert.equal(shade.image.data.length,64*64*4);assert.equal(shade.image.data[3],0);assert.ok(shade.image.data[(32*64+32)*4+3]>170);assert.equal(glass.image.data.length,16*64*4);
const plane=groundShadeMesh(shade,1.35,2.5);assert.equal(plane.material.depthWrite,false);plane.geometry.dispose();plane.material.dispose();shade.dispose();glass.dispose();
const lobby=readFileSync(root+'avatar.lobby.page.ts','utf8');assert.match(lobby,/let phoneLimit=640/);assert.match(lobby,/const limit=mobile\?phoneLimit:district==='city'\?cityBudget.edge:1440/);assert.match(lobby,/new THREE.InstancedMesh\(new THREE.PlaneGeometry\(1,1\)/);
assert.match(graphics,/renderer.shadowMap.enabled=!mobile/);
console.log('V29: bounded sky geometry, soft shade and glass textures, desktop-only shadow map, mobile buffer protection');

import {automotiveShell,foliageGeometry,weaveNormal} from '../apps/web/src/features/avatar/avatar.visual.assets.ts';
const auto=automotiveShell([[-1,.6,.2,.6],[0,.9,.2,.8],[1,.6,.2,.6]],16);
assert.equal(auto.attributes.position.count,51);assert.equal(auto.attributes.uv.count,51);assert.ok(auto.index.count>0);assert.ok(auto.attributes.normal.array.every(Number.isFinite));auto.dispose();
for(const mobile of [true,false]){const leaves=foliageGeometry(mobile);assert.equal(leaves.attributes.position.count,(mobile?100:190)*6);assert.equal(leaves.attributes.color.count,leaves.attributes.position.count);assert.ok(leaves.attributes.normal.array.every(Number.isFinite));leaves.dispose();}
const weave=weaveNormal();assert.equal(weave.image.data.length,64*64*4);assert.equal(weave.repeat.x,20);assert.ok(weave.image.data[2]>245);weave.dispose();
assert.match(lobby,/world\?\.userData\.tickFoliage\?\.\(dt\)/);assert.match(lobby,/const spokes=new THREE.InstancedMesh/);
console.log('V30: generated vehicle UVs and normals, bounded leaf geometry and woven textile map, instanced detail');

import * as THREE from 'three';
import {phoneRenderLimit,mobileDetail,smoothPlayback,phoneTriangleBudget,admitsPhoneMesh} from '../apps/web/src/features/avatar/avatar.quality.v31.ts';
import {crownChain} from '../apps/web/src/features/avatar/avatar.original.wearables.ts';
import {mergeStaticVehicle,disposeDetailedVehicle} from '../apps/web/src/features/avatar/avatar.world.vehicle.ts';
assert.equal(mobileDetail('auto'),'medium');assert.equal(mobileDetail('detail'),'medium');assert.equal(mobileDetail('auto',true),'low');assert.equal(mobileDetail('detail',true),'low');assert.equal(phoneTriangleBudget('auto'),60000);assert.equal(phoneTriangleBudget('detail'),75000);assert.ok(admitsPhoneMesh('auto',60000));assert.ok(!admitsPhoneMesh('auto',60001));assert.ok(admitsPhoneMesh('detail',75000));assert.ok(!admitsPhoneMesh('detail',75001));assert.ok(!admitsPhoneMesh('detail',NaN));console.log('V1 phone admission: adaptive 60k, enhanced 75k, medium preferred and low fallback');
assert.equal(phoneRenderLimit('detail',33,89,640),640);assert.equal(phoneRenderLimit('detail',33,90,640),688);assert.equal(phoneRenderLimit('detail',33,100,1060),1080);assert.equal(phoneRenderLimit('detail',58,100,1080),1000);assert.equal(phoneRenderLimit('auto',33,100,640),688);assert.equal(phoneRenderLimit('auto',33,100,790),800);assert.equal(phoneRenderLimit('auto',52,100,800),720);assert.equal(phoneRenderLimit('auto',37,100,720),720);assert.equal(phoneRenderLimit('detail',70,100,480),480);assert.equal(phoneRenderLimit('detail',NaN,100,1080),640);assert.match(graphics,/pacer.record\(now,cpu,elapsed\)/);
assert.ok(smoothPlayback(1,1.4,.033)>1&&smoothPlayback(1,1.4,.033)<1.4);
const chainMat=new THREE.MeshStandardMaterial(),chain=crownChain(chainMat);assert.equal(chain.count,34);assert.ok(Number.isFinite(chain.boundingSphere.radius));chain.dispose();chain.geometry.dispose();chainMat.dispose();
const sourceVehicle=new THREE.Group(),vehicleMat=new THREE.MeshStandardMaterial();for(const x of [-1,1]){const panel=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.2,1.8),vehicleMat);panel.position.set(x,.6,0);sourceVehicle.add(panel);}
const mergedVehicle=mergeStaticVehicle(sourceVehicle,true);assert.equal(mergedVehicle.children.length,1);assert.equal(mergedVehicle.userData.rbVehicleTriangles,24);mergedVehicle.updateMatrixWorld(true);const vehicleBounds=new THREE.Box3().setFromObject(mergedVehicle);assert.ok(Math.abs(vehicleBounds.getSize(new THREE.Vector3()).z-3.55)<.01);assert.ok(Math.abs(vehicleBounds.min.y)<.01);disposeDetailedVehicle(mergedVehicle);sourceVehicle.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
assert.match(graphics,/fitQuality!=='detail'/);assert.doesNotMatch(lobby,/tryDetailedVehicle/);assert.match(lobby,/native-street/);assert.match(source,/Enhanced • up to 75k/);
console.log('V31: mobile safe startup and enhanced limits, bounded animation rate, original chain geometry, merged vehicle fit and fallback paths verified');

assert.match(graphics,/mobile\?pacer.state\(\).interval:16/);assert.match(source,/upperArm:'80',forearm:'60',thigh:'60'/);assert.match(source,/1\.0\.0-foundation/);

import {oneShotActive} from '../apps/web/src/features/avatar/avatar.energy.motion.ts';
import {streetVehicleBody,streetVehicleCabin,STREET_WHEELS} from '../apps/web/src/features/avatar/avatar.visual.assets.ts';
assert.equal(oneShotActive({paused:false,time:.9,getClip:()=>({duration:1})}),true);
assert.equal(oneShotActive({paused:true,time:.9,getClip:()=>({duration:1})}),false);
assert.equal(oneShotActive({paused:false,time:1,getClip:()=>({duration:1})}),false);
assert.equal(oneShotActive(null),false);
const silhouettes=[0,1,2].map(i=>streetVehicleBody(i,true));assert.notDeepEqual([...silhouettes[0].attributes.position.array],[...silhouettes[1].attributes.position.array]);assert.notDeepEqual([...silhouettes[0].attributes.position.array],[...silhouettes[2].attributes.position.array]);for(const shell of silhouettes){assert.ok(shell.attributes.position.count<=250);assert.ok(shell.index.count/3<480);assert.ok(shell.attributes.normal.array.every(Number.isFinite));assert.ok(shell.boundingBox.min.x>=-.96&&shell.boundingBox.max.x<=.96&&shell.boundingBox.min.z>=-1.9&&shell.boundingBox.max.z<=1.9);shell.dispose();}
assert.match(lobby,/const laneDashes=new THREE.InstancedMesh/);assert.match(lobby,/renderer.setPixelRatio\(1\)/);assert.doesNotMatch(lobby,/sampleTime \+= dt/);assert.match(graphics,/oneShotActive\(runtime\?\.currentAction\)/);
console.log('V34: animation-clock completion, distinct original car silhouettes, instanced lane markings and one render resolution controller verified');

const panels={appearance:['nameInput','randomize','acTwinReference'],collections:['elite','acClaim','acOwnershipRefresh'],motion:['acShot','acStill','acRecordStart','acExpressionStrength','acMotionPick'],quality:['acQuality','acVisual','acBehavior'],business:['acDesignPublish','acProposedPrice'],world:['acJourneyLinks']};
for(const [key,controls] of Object.entries(panels)){const start=markup.indexOf('data-workspace-panel="'+key+'"');const end=markup.indexOf('data-workspace-panel="',start+22);const panel=markup.slice(start,end<0?undefined:end);for(const id of controls)assert.ok(panel.includes('id="'+id+'"'),'Missing '+key+' control '+id);}
assert.match(markup,/role="tablist"/);assert.match(markup,/role="tabpanel"/);assert.match(source,/const tab=tabs\[next\];if\(!tab\|\|!tab\.dataset\.workspace\)return;tab\.focus\(\)/);assert.ok(!source.includes("panel?.querySelectorAll<HTMLDetailsElement>('[data-category]')"));assert.match(css,/\.ac-v1-tabs\{position:sticky/);assert.match(css,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);assert.ok(!markup.includes('ELITE · V31.1'));
assert.match(markup,/id="acMoreTabs"[^>]+hidden/);assert.match(source,/filter\(tab=>!extraTabs.hidden/);assert.match(source,/graphicsFrame=true;preview.hidden=true/);
console.log('V1: six dedicated workspaces, unique controls, keyboard navigation, isolated style and character categories, and compact tab bar');

// No second Elite mode or nested category-tab gate. Verify every supported option
// has exactly one owner and that both wardrobe paths use the same look recipe.
assert.ok(!source.includes('data-tab="'));assert.ok(!markup.includes('Elite identity'));assert.ok(!markup.includes('data-anatomy="face" hidden'));assert.ok(!markup.includes('data-anatomy="body" hidden'));assert.match(source,/Hair, skin & grooming[^\n]+facialHair/);assert.match(source,/Body & transformation[^\n]+tattooArt/);assert.match(source,/Footwear & accessories[^\n]+eliteJewelry/);assert.match(markup,/acWardrobeCurrent/);assert.match(markup,/pickerField\('outfit'\)/);assert.match(source,/field\.hidden=field\.dataset\.optionField==='shoes'\?layered\|\|mixed:!layered/);assert.match(source,/ownershipDetails\.addEventListener\('toggle'/);assert.match(source,/config\.look=normalizeLook/);assert.match(markup,/aria-label="Wardrobe tools"/);assert.match(source,/setWardrobeTab/);assert.equal([...markup.matchAll(/data-collection="/g)].length,1);assert.match(source,/class="ac-atelier-fitting"/);console.log('V1 unified Studio: one wardrobe, a single collection deck, fitting controls, applicable footwear and deferred ownership');

const elite=readFileSync('apps/web/src/core/elite/elite-capabilities.ts','utf8');assert.match(elite,/rb_elite_choose_career/);assert.match(elite,/rb_elite_capabilities/);assert.match(elite,/virtual_cash_redemption!==false/);assert.match(elite,/grants_platform_permissions!==false/);assert.ok(!elite.includes("stripe_account_id"));assert.ok(!elite.includes("service_role"));assert.match(readFileSync('apps/web/src/pages/creator/creator.page.ts','utf8'),/mountEliteCapabilities/);assert.match(readFileSync('apps/web/src/pages/meta/meta.page.ts','utf8'),/mountEliteCapabilities/);console.log('V1 unified Elite capability panel, server progression and separate read-only real commerce');

import {renderScheduler,boundedCanvasPixels} from '../apps/web/src/core/experience/render-scheduler.ts';
let frameId=0,drawn=0;const queued=new Map();
const scheduler=renderScheduler(()=>drawn++,cb=>{queued.set(++frameId,cb);return frameId;},id=>queued.delete(id));
const tick=()=>{const next=queued.entries().next().value;assert.ok(next);queued.delete(next[0]);next[1](100);};
scheduler.setVisible(true);scheduler.setVisible(true);assert.equal(queued.size,1);tick();assert.equal(drawn,1);assert.equal(queued.size,1);scheduler.setVisible(false);assert.equal(queued.size,0);scheduler.setVisible(true);tick();assert.equal(drawn,2);scheduler.stop();scheduler.setVisible(true);assert.equal(queued.size,0);
for(const [w,h,dpr] of [[390,390,3],[430,932,3],[1920,1080,2]]){const b=boundedCanvasPixels(w,h,dpr,900000,1080);assert.ok(b.width*b.height<=900000);assert.ok(Math.max(b.width,b.height)<=1080);}
assert.deepEqual(boundedCanvasPixels(0,0,3,900000,1080),{width:1,height:1,scale:1});assert.match(lobby,/stopFrames=frames.stop/);assert.match(lobby,/!document.hidden&&worldVisible/);assert.match(lobby,/graphicsFailed=true;stopFrames/);
console.log('Maximum Evolution render lifecycle: single frame, hidden/offscreen stop, terminal failure, bounded pixel allocations');

import {projectPortal,portalRing} from '../apps/web/src/pages/portal/portal.projection.ts';
assert.deepEqual(projectPortal(1,2,0,0,0),{x:1,y:2,depth:0,scale:1});assert.ok(projectPortal(1,0,1,0,0).scale>1);const projected=portalRing(1,48,0,.4,.2);assert.equal(projected.length,49);assert.ok(projected.every(p=>Object.values(p).every(Number.isFinite)));assert.ok(Math.abs(projected[0].x-projected[48].x)<1e-8);console.log('Evolution Portal perspective projection: finite coordinates, depth scaling, closed geometry');

const reusable=portalRing(1,48,0,.4,.2);const firstPoint=reusable[0];assert.equal(portalRing(1,48,1,.5,.3,reusable),reusable);assert.equal(reusable[0],firstPoint);assert.deepEqual(reusable,portalRing(1,48,1,.5,.3));console.log('Portal projection reuses 147 ring vertices across frames');

// Original procedural human geometry regression: count actual submitted triangles.
import {createOriginalAvatar} from '../apps/web/src/features/avatar/avatar.original.runtime.ts';
const priorWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
try {
 Object.defineProperty(globalThis,'window',{configurable:true,value:{matchMedia:()=>({matches:true})}});
 for(const gender of ['boy','girl']){
  const avatar=createOriginalAvatar(gender,{hair:'curls',gear:'none'},'athletic');
  let triangles=0;const geometries=new Set(),materials=new Set();
  avatar.root.traverse(o=>{if(!o.isMesh)return;const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3;assert.ok(g.attributes.position.array.every(Number.isFinite));assert.ok(g.attributes.normal.array.every(Number.isFinite));geometries.add(g);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});
  assert.ok(triangles>0&&triangles<=60000,'Original mobile triangle budget: '+triangles);
  console.log('Original mobile '+gender+' actual triangles: '+triangles);
  for(const name of ['idle','walk','run','jump','power pose','dance','combat','transformation']){
   const action=avatar.actions.get(name);assert.ok(action,'Missing original motion '+name);
   assert.ok(action.getClip().validate(),'Invalid motion '+name);
   avatar.mixer.stopAllAction();action.reset().play();avatar.mixer.update(.2);
   assert.ok(action.time>0,'Motion failed to advance '+name);
   avatar.root.updateMatrixWorld(true);avatar.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  }
  console.log('Original '+gender+' eight animation clips executed with finite transforms');
  avatar.mixer.stopAllAction();avatar.mixer.uncacheRoot(avatar.root);for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
 }
}finally{if(priorWindow)Object.defineProperty(globalThis,'window',priorWindow);else delete globalThis.window;}

import {createStudioBackdrop,paintStudioBackdrop,createStudioFloor} from '../apps/web/src/features/avatar/avatar.studio.surface.ts';
const studioBackdrop=createStudioBackdrop(),studioBefore=studioBackdrop.image.data.slice();assert.equal(studioBefore.length,128*128*4);paintStudioBackdrop(studioBackdrop,'fantasy','night');assert.notDeepEqual(studioBackdrop.image.data,studioBefore);assert.equal(studioBackdrop.image.data[3],255);const studioFloor=createStudioFloor();assert.equal(studioFloor.image.data.length,64*64*4);assert.equal(studioFloor.repeat.x,8);studioBackdrop.dispose();studioFloor.dispose();console.log('Original Studio cyclorama and satin roughness textures: bounded dimensions and distinct lighting modes verified.');

assert.match(graphics,/config.build,fitQuality,'portrait'/);assert.match(graphics,/expm1\(-18\*Math.max\(dt,1\/120\)\)/);assert.match(graphics,/turning\|\|transition.active/);assert.match(graphics,/portraitSurface\?\.dispose\(\);hairDetail\?\.dispose\(\)/);
console.log('Studio portrait priority, eased turns, and released skin and hair textures verified.');

import {createStudioPhonePacer} from '../apps/web/src/features/avatar/avatar.render.budget.ts';
{
 const phone=createStudioPhonePacer(640,1080,false);
 phone.configure(false,false);
 for(let i=0;i<7;i++)assert.deepEqual(phone.record(i*44,26,44),{edge:640,interval:32});
 assert.deepEqual(phone.record(7*44,26,44),{edge:576,interval:32});
 for(let t=352;t<2500;t+=44)phone.record(t,27,44);
 assert.deepEqual(phone.state(),{edge:480,interval:48});
 const old=phone.state();
 assert.deepEqual(phone.record(4400,10,240),old,'Ignore background-sized gaps');
 for(let t=5000;t<9000;t+=50)phone.record(t,13,50);
 assert.deepEqual(phone.state(),{edge:480,interval:32},'Recover cadence before pixel density');
 phone.configure(false,true);
 for(let t=9050;t<47000;t+=33)phone.record(t,8,33);
 assert.equal(phone.state().edge,896);
 assert.equal(phone.configure(false,false).edge,800);
 const constrained=createStudioPhonePacer(480,640,true);constrained.configure(true,true);
 for(let t=0;t<30000;t+=34)constrained.record(t,8,34);
 assert.equal(constrained.state().edge,640);
}
assert.match(graphics,/if\(disposed\|\|failed\|\|holdFrame\)return;const rect=/);
assert.match(graphics,/visible&&!holdFrame/);
assert.match(graphics,/holdFrame=true;canvas.dataset.rbFrameHold='true';cancelAnimationFrame/);
assert.match(graphics,/nextKey===requestedKey&&!retry/);
assert.match(graphics,/loading&&nextKey===pendingKey\)\{desired=null;return;\}/);
assert.match(source,/#acRetryAssets'\).onclick=\(\)=>graphics\?\.update\(config,true\)/);
console.log('Studio pacing: trims pixels before cadence, holds the real fitted frame, batches latest changes, and recovers sharpness within device limits.');

const hdSource=readFileSync(root+'avatar.hd.runtime.ts','utf8');
assert.match(hdSource,/recipe\.params\.outfit==='male_elegantsuit01'&&recipe\.params\.shoes==='shoes01'/);
assert.match(hdSource,/map\?\.name==='outfit_male_elegantsuit01\.jpg'/);
assert.match(hdSource,/pos\.array\.byteLength<=524288/);
assert.match(hdSource,/clearFormalCuff\(privateGeometry,\[\.\.\.used\],formalCuffJoints\(mesh,bones\)\)/);
assert.ok(!graphics.includes('__rbCuffProbe'),'Local inspection instrumentation must not ship.');
console.log('Formal cuff repair applies once to the exact outfit/shoe pair, with a position-only byte cap.');

// Roof height, visible tires and parking collision dimensions remain coherent.
const streetGlass=streetVehicleCabin(false,true),streetRoof=streetVehicleCabin(true,true);
for(const cabin of [streetGlass,streetRoof]){cabin.computeBoundingBox();assert.ok(cabin.boundingBox.max.y>=1.29&&cabin.boundingBox.max.y<=1.40);assert.ok(cabin.index.count/3<250);cabin.dispose();}
assert.ok(STREET_WHEELS.track+STREET_WHEELS.width*.5<.96);
assert.ok(STREET_WHEELS.axle+STREET_WHEELS.radius<1.9);

import {citySwipeYaw,wrapCityYaw} from '../apps/web/src/features/avatar/world.city-look.ts';
assert.ok(citySwipeYaw(0,100,420)<0);
assert.ok(citySwipeYaw(0,-100,420)>0);
assert.ok(Math.abs(citySwipeYaw(citySwipeYaw(0,100,420),-100,420))<1e-8);
assert.ok(Math.abs(wrapCityYaw(Math.PI*5.5)+Math.PI/2)<1e-8);
assert.equal(citySwipeYaw(0,NaN,420),0);
assert.match(lobby,/paintedRoof.position.y=-.07/);
console.log('City touch camera: bounded smooth yaw, reversible drag, and seated vehicle trim.');
