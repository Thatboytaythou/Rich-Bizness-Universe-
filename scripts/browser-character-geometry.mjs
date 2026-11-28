// Actual built GLBs, local fixture only. No account or backend access.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const {chromium}=createRequire(resolve(process.env.RB_BROWSER_PREFIX??'.','package.json'))('playwright');
const dir=resolve('apps/web/dist/character-assets');
const code=`
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {authoredPerformance} from './src/features/avatar/avatar.performance.motion';
import {sculptPortraitRelief} from './src/features/avatar/avatar.portrait.relief';
import {surfaceRole} from './src/features/avatar/avatar.material.roles';
import {formSelection,cloneFormGeometry} from './src/features/avatar/avatar.original.forms';
import {createStudioBackdrop} from './src/features/avatar/avatar.studio.surface';
import {createCharacterLightMap} from './src/features/avatar/avatar.light-map';
window.renderFitted=async(name)=>{
 const gltf=await new GLTFLoader().loadAsync('/assets/'+name);
 const renderer=new THREE.WebGLRenderer({antialias:false});renderer.setSize(320,440);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,320/440,.02,30),group=gltf.scene;
 const backdrop=createStudioBackdrop();scene.background=backdrop;const environment=createCharacterLightMap(renderer);scene.environment=environment.texture;scene.environmentIntensity=.4;
 scene.add(group,new THREE.HemisphereLight(0xe6eeff,0x534337,1.35));const key=new THREE.DirectionalLight(0xffebd9,2.7);key.position.set(-3,4,5);scene.add(key);const rim=new THREE.DirectionalLight(0xb5ddff,1.4);rim.position.set(3,2,-3);scene.add(rim);
 group.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(group),size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
 if(!Number.isFinite(size.y)||size.y<=0)throw Error('Invalid exported anatomy');
 const target=new THREE.WebGLRenderTarget(320,440),pixels=new Uint8Array(320*440*4);
 const render=()=>{renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,320,440,pixels);return pixels.slice();};
 camera.position.set(center.x,center.y+size.y*.35,center.z+size.y*.68);camera.lookAt(center.x,center.y+size.y*.35,center.z);
 const before=render();let changed=0,triangles=0,joints=0,morphs=0;const replacements=[];
 group.traverse(o=>{if(!o.isSkinnedMesh)return;const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3;joints=Math.max(joints,o.skeleton.bones.length);morphs+=Object.keys(o.morphTargetDictionary??{}).length;const mats=Array.isArray(o.material)?o.material:[o.material];const head=o.skeleton.bones.findIndex(b=>/^head$/i.test(b.name));const ids=mats.map((m,i)=>surfaceRole(m.name,o.name)==='skin'?i:-1).filter(i=>i>=0);if(head<0||!ids.length)return;const selected=formSelection(g,ids,mats.length);if(selected.length<60)return;const copy=cloneFormGeometry(g);const result=sculptPortraitRelief(copy,selected,head);if(result.changed){o.geometry=copy;replacements.push([o,g,copy]);changed+=result.changed;}else copy.dispose();});
 const after=render(),pixelChanges=after.reduce((n,v,i)=>n+(i%4!==3&&v!==before[i]?1:0),0);
 camera.position.set(center.x,center.y,center.z+size.y*2.1);camera.lookAt(center);const fullBefore=render();const clip=gltf.animations.find(a=>/walk/i.test(a.name));if(!clip)throw Error('Walk animation missing');const mixer=new THREE.AnimationMixer(group);mixer.clipAction(clip).play();mixer.update(Math.min(.35,clip.duration*.35));const fullAfter=render(),motionChanges=fullAfter.reduce((n,v,i)=>n+(i%4!==3&&Math.abs(v-fullBefore[i])>5?1:0),0);
 const idle=gltf.animations.find(a=>/^idle$/i.test(a.name))??gltf.animations.find(a=>/idle/i.test(a.name)),bow=gltf.animations.find(a=>/bow/i.test(a.name)),cheer=gltf.animations.find(a=>/cheer/i.test(a.name));if(!idle||!bow||!cheer)throw Error('Performance source clips unavailable');mixer.stopAllAction();const authored=authoredPerformance(idle,bow,cheer,'transformation');const performanceAction=mixer.clipAction(authored);performanceAction.play();mixer.update(0);const poseBefore=render();mixer.update(authored.duration*.5);const poseAfter=render(),performanceChanges=poseAfter.reduce((n,v,i)=>n+(i%4!==3&&Math.abs(v-poseBefore[i])>5?1:0),0);const glError=renderer.getContext().getError();mixer.stopAllAction();mixer.uncacheRoot(group);for(const [o,g,copy] of replacements){o.geometry=g;copy.dispose();}const gs=new Set(),ms=new Set(),ts=new Set();group.traverse(o=>{if(!o.isMesh)return;gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);for(const v of Object.values(m))if(v?.isTexture)ts.add(v);}if(o.isSkinnedMesh)o.skeleton.dispose();});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());backdrop.dispose();environment.dispose();target.dispose();renderer.dispose();renderer.forceContextLoss();return {name,changed,triangles,joints,morphs,pixelChanges,motionChanges,performanceChanges,glError};
};`;
const bundle=(await build({stdin:{contents:code,resolveDir:resolve('apps/web')},bundle:true,write:false,platform:'browser',format:'iife',logLevel:'silent'})).outputFiles[0].text;
const server=createServer((req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html><body><script src="/fixture.js"></script></body></html>');return;}if(p==='/fixture.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(bundle);return;}if(!p.startsWith('/assets/'))throw Error('missing');const file=resolve(dir,p.slice(8));if(!file.startsWith(dir+sep)||!statSync(file).isFile())throw Error('missing');res.writeHead(200,{'Content-Type':'model/gltf-binary'});createReadStream(file).pipe(res);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});for(const name of ['rb-boy-medium.glb','rb-girl-medium.glb']){const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>typeof window.renderFitted==='function');const result=await page.evaluate(name=>window.renderFitted(name),name);console.log('Actual fitted GLB browser evidence: '+JSON.stringify(result));assert.ok(result.triangles>=15000&&result.triangles<=85000);assert.ok(result.joints>=30&&result.morphs>=5);assert.ok(result.changed>0,'portrait edit not admitted');assert.ok(result.motionChanges>100,'animation did not visibly change framebuffer');assert.ok(result.performanceChanges>100,'authored performance did not visibly change framebuffer');assert.equal(result.glError,0);assert.deepEqual(errors,[]);await page.close();}}finally{await browser?.close();await new Promise(r=>server.close(r));}
