import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {resolve,relative,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {ROUTES} from '../packages/config/src/routes.ts';
import {GAMES} from '../packages/config/src/games.ts';
const dist=resolve('apps/web/dist');
const read=p=>readFileSync(resolve(dist,p),'utf8');
const source=resolve('apps/web');
const registered=[...new Set(Object.values(ROUTES).map(r=>r==='/'?'index':r.slice(1).replace(/\.html$/,''))),...GAMES.map(g=>g.slug)];
assert.equal(new Set(registered).size,registered.length,'Duplicate release route');
// These independently mounted worlds intentionally do not use the main section registry.
const standalone=new Map([['rb-secret-door','secret-world'],['on-the-go-dash','on-the-go-dash']]);
const names=readdirSync(source).filter(f=>f.endsWith('.html')).map(f=>f.slice(0,-5)).sort();
assert.deepEqual(names,[...new Set([...registered,...standalone.keys()])].sort(),'Unregistered or missing HTML source entry');
assert.deepEqual(readdirSync(dist).filter(f=>f.endsWith('.html')).sort(),names.map(n=>n+'.html').sort(),'Compiled HTML coverage differs from source');
const manifest=JSON.parse(read('rb-section-release.json'));
assert.equal(manifest.schema,1);
if(/^[a-f0-9]{40}$/.test(process.env.VERCEL_GIT_COMMIT_SHA??''))assert.equal(manifest.release,process.env.VERCEL_GIT_COMMIT_SHA,'Stale release manifest');
const assets=new Set();let visualPages=0,isolatedAccessPages=0,transitionPages=0;
for(const name of names){
 const html=read(name+'.html');
 const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["'](\/assets\/[^"']+\.js)["'][^>]*>/gi)].map(m=>m[1]);
 assert.ok(scripts.length,'Missing compiled JS entry: '+name);
 const refs=[...html.matchAll(/\b(?:src|href)=["'](\/assets\/[^"']+)["']/gi)].map(m=>m[1]);
 for(const ref of refs){assert.ok(/^\/assets\/[A-Za-z0-9_.-]+$/.test(ref),'Unexpected asset path: '+ref);const s=statSync(resolve(dist,ref.slice(1)));assert.ok(s.isFile()&&s.size>0,'Missing or empty '+ref+' on '+name);assets.add(ref);}
 const page=html.match(/\bdata-page=["']([^"']+)["']/)?.[1];
 assert.ok(page,'Missing page identity: '+name);
 const sourceOwner=readFileSync(resolve(source,name+'.html'),'utf8').match(/\bdata-page=["']([^"']+)["']/)?.[1];
 assert.equal(page,sourceOwner,'Compiled page owner differs from source: '+name);
 const expectedTransition=!['home','portal','tap-in'].includes(page);assert.equal(html.includes('data-rb-section-transition="v1"'),expectedTransition,'Incorrect section transition admission: '+name);
 if(expectedTransition){assert.ok(refs.filter(r=>r.endsWith('.css')).some(r=>read(r.slice(1)).includes('rb-section-arrival')),'Missing compiled transition CSS: '+name);transitionPages++;}
 // Rich ID intentionally has an isolated, lightweight access surface.
 // Do not reintroduce the global cinematic overlay to make this gate green.
 if(name==='tap-in'){
   assert.equal(page,'tap-in','Unexpected Rich ID route owner');
   assert.ok(html.includes('data-rb-access-release="rich-id-single-layer-4"'),'Missing isolated Rich ID release marker');
   assert.ok(!html.includes('data-rb-visual='),'Global visual surface must not mount on Rich ID');
   assert.ok(refs.some(r=>r.endsWith('.css')),'Missing compiled Rich ID stylesheet');
   isolatedAccessPages++;
 }else{
   assert.ok(html.includes('data-rb-visual="'+(GAMES.some(g=>g.slug===page)?'game':'universe')+'"'),'Missing cinematic surface classification: '+name);
   assert.ok(refs.filter(r=>r.endsWith('.css')).some(r=>read(r.slice(1)).includes('--rb-beyond-cinematic')),'Missing compiled cinematic stylesheet: '+name);
   visualPages++;
 }
 if(standalone.has(name))assert.equal(page,standalone.get(name),'Incorrect standalone world owner: '+name);
 else if(!GAMES.some(g=>g.slug===name))assert.ok(manifest.sections[page],'No registered section owner for '+name+': '+page);
}
assert.equal(transitionPages,53,'Section transition release coverage');console.log('Cinematic section transition gate: '+transitionPages+' unlocked entries, 3 protected entries unchanged.');
for(const variant of ['adaptive','enhanced'])assert.ok(statSync(resolve(dist,'character-assets/rb-elite-emerald-legacy-groom-'+variant+'.glb')).size>0);
console.log('V1 built release gate: '+names.length+' HTML entries, '+assets.size+' nonempty linked assets, '+Object.keys(manifest.sections).length+' owners, '+visualPages+ ' cinematic surfaces, '+isolatedAccessPages+' isolated access surfaces, exact release '+manifest.release.slice(0,12));

for(const path of ['images/0E886281-8F03-4288-B3CA-C45369B7B58E.png','images/gta-style-elite.png.jpeg','images/music-logo.png.jpeg','images/brand/IMG_5997.png','images/brand/C54535CD-E2B2-481B-81C8-4CFA81CC2ACD.png'])assert.ok(statSync(resolve(dist,path)).size>0,'Missing legacy image '+path);console.log('Evolution: 5 previously unresolved brand image paths now present');

assert.ok(statSync(resolve(dist,'images/brand/portal-command-city.svg')).size>0,'Missing original Portal city plate');

const portalHtml=read('portal.html');assert.ok(portalHtml.includes('data-page="portal"'));console.log('Maximum Evolution Portal artwork and page identity verified');

// Verify the compiled dependency graph, not source import spelling.
const graph=JSON.parse(read('.vite/manifest.json'));
const byFile=new Map(Object.values(graph).map(c=>[c.file,c]));
const closure=(key,seen=new Set())=>{const c=graph[key]??byFile.get(key);assert.ok(c,'Missing manifest dependency '+key);if(seen.has(c.file))return seen;seen.add(c.file);for(const dep of c.imports??[])closure(dep,seen);return seen;};
const findModule=part=>{const key=Object.keys(graph).find(k=>k.endsWith(part));assert.ok(key,'Missing compiled module '+part);return key;};
const liveCold=closure(findModule('/live/live.page.ts'));
const uploadModule=findModule('/upload/upload.page.ts');
const uploadCold=closure(uploadModule);
const clipExport=closure(findModule('/upload/clip-export.ts'));
assert.ok([...uploadCold].every(p=>!p.includes('vendor-clip-editor')),'Upload eagerly loads the clip engine');
assert.ok([...clipExport].some(p=>p.includes('vendor-clip-editor')),'Clip export does not isolate the media engine');
assert.ok(!clipExport.has(graph[uploadModule].file),'Clip export imports the full Upload page');

assert.ok([...liveCold].every(p=>!p.includes('vendor-livekit')&&!p.includes('vendor-webrtc')),'Live catalog eagerly loads video SDK');
const fitCold=closure(findModule('/avatar/avatar.textured.runtime.ts'));
const chessRules=(files)=>[...files].some(p=>p.includes('vendor-chess-rules'));
assert.ok(chessRules(closure(findModule('/games/rich-chess.page.ts'))),'Chess does not load its isolated rules engine');
assert.ok(!chessRules(fitCold)&&!chessRules(liveCold),'Chess rules leaked into an unrelated game-free cold route');
console.log('CHESS_BUNDLE_PASS: Rich Chess owns the rules engine; Avatar and Live do not load it.');

assert.ok([...fitCold].every(p=>!p.includes('vendor-character-hd')&&!p.includes('avatar.compatibility.runtime')),'Character dispatcher eagerly loads fit engine');
for(const name of ['index','portal','tap-in','gaming','store','search']){const html=read(name+'.html');assert.doesNotMatch(html,/vendor-(?:character-hd|three|livekit)[^"']*\.js/,'Heavy renderer in cold '+name);}
const total=files=>[...files].filter(p=>p.endsWith('.js')).reduce((sum,p)=>sum+statSync(resolve(dist,p)).size,0);
console.log('Maximum Evolution cold module gate: Live '+total(liveCold)+' bytes; character dispatcher '+total(fitCold)+' bytes; six shell routes free of eager 3D/video dependencies');

assert.ok([...fitCold].every(p=>!p.includes('vendor-three')),'Character configuration dispatcher still imports Three.js');assert.ok(total(fitCold)<350000,'Character dispatcher exceeds 350 KB cold dependency budget');console.log('Maximum Evolution actual dispatcher reduction: '+(1017221-total(fitCold))+' bytes versus c2a925db baseline');

const art=JSON.parse(read('images/brand/rb-universe-art.json'));assert.equal(art.variants.length,3);for(const [i,w] of [1080,1920,3840].entries()){const v=art.variants[i];assert.equal(v.width,w);assert.ok(v.height>0&&Math.abs(v.width/v.height-art.original.width/art.original.height)<.005);assert.equal(statSync(resolve(dist,'images/brand',v.file)).size,v.bytes);assert.ok(v.bytes<=v.budget);}console.log('Responsive cinematic artwork budgets verified: '+art.variants.map(v=>v.width+'px / '+v.bytes+' bytes').join(', '));

// Inventory the actual deployment output. Limit log volume so CI stays useful.
// Literal references alone cannot establish whether a resource is used at runtime.
const inventory=[];const hashes=new Map();const sources=[];
function walkInventory(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const full=resolve(dir,entry.name);
  if(entry.isDirectory()){walkInventory(full);continue;}
  if(!entry.isFile())continue;
  const path=relative(dist,full).replaceAll('\\','/');
  const bytes=readFileSync(full);
  const hash=createHash('sha256').update(bytes).digest('hex');
  const ext=extname(path).toLowerCase()||'(none)';
  inventory.push({path,bytes:bytes.length,ext,hash});
  if(!hashes.has(hash))hashes.set(hash,[]);
  hashes.get(hash).push(path);
  if(['.html','.css','.js','.json'].includes(ext))sources.push(bytes.toString('utf8'));
 }
}
walkInventory(dist);
// Runtime-selected filenames are supplied by generated manifests and may never
// appear as a complete URL in a compiled page or script.
const deployed = new Map(inventory.map(item => [item.path, item]));
let manifestReferences = 0;
function verifyManifestAsset(directory, filename, record) {
  const path = directory + '/' + filename;
  const item = deployed.get(path);
  assert.ok(item && item.bytes > 0, 'Missing manifest asset: ' + path);
  assert.equal(item.bytes, record.bytes, 'Manifest byte count differs: ' + path);
  if (record.sha256) assert.equal(item.hash, record.sha256, 'Manifest SHA-256 differs: ' + path);
  if (record.gitBlob) {
    const bytes = readFileSync(resolve(dist, path));
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(blob, record.gitBlob, 'Manifest Git blob differs: ' + path);
  }
  manifestReferences++;
}
for (const model of JSON.parse(read('character-assets/admission.json')).models) {
  verifyManifestAsset('character-assets', model.filename, model);
  for (const variant of model.groomProbe?.variants ?? []) {
    if (variant.admitted) verifyManifestAsset('character-assets', variant.filename, variant);
  }
}
for (const wearable of JSON.parse(read('character-assets/original-wearables.json')).models) {
  verifyManifestAsset('character-assets', wearable.name + '.glb', wearable);
}
for (const surface of JSON.parse(read('world-surfaces/manifest.json')).assets) {
  verifyManifestAsset('world-surfaces', surface.name + '.jpg', surface);
}
const vehicle = JSON.parse(read('world-models/manifest.json'));
if (vehicle.available) {
  verifyManifestAsset('world-models', vehicle.asset, vehicle);
  if (vehicle.mobileVariant?.available) verifyManifestAsset('world-models', vehicle.mobileVariant.asset, vehicle.mobileVariant);
}
console.log('Verified ' + manifestReferences + ' runtime-selected asset references against deployment bytes.');
const corpus=sources.join('\n');
// Check literal media links in every compiled page, stylesheet and script against the deployed paths.
const outputFiles = new Set(inventory.filter(item => item.bytes > 0).map(item => item.path));
const mediaRefs = new Set();
for (const match of corpus.matchAll(/(?:["'`(])(\/(?:brand|images|character-assets|world-assets|models|textures|game-assets)\/[\w./%-]+\.(?:png|jpe?g|webp|avif|gif|svg|glb|gltf|ktx2|mp4|webm))(?=["'`)#?])/gi)) {
  mediaRefs.add(match[1].slice(1));
}
assert.ok(mediaRefs.has('brand/icons/profile-placeholder.svg') && mediaRefs.has('images/brand/Avatar-hero-Banner.png.jpeg'));
assert.deepEqual([...mediaRefs].filter(path => !outputFiles.has(path)), [], 'Referenced static media missing from deployment');
console.log('Verified ' + mediaRefs.size + ' distinct literal media paths against compiled output.');
const totals={};
for(const item of inventory){const group=totals[item.ext]??={count:0,bytes:0};group.count++;group.bytes+=item.bytes;}
const duplicateGroups=[...hashes.values()].filter(paths=>paths.length>1).sort((a,b)=>b.length-a.length);
const media=inventory.filter(item=>/\.(?:png|jpe?g|webp|avif|svg|mp4|webm|glb|gltf|ktx2)$/i.test(item.path));
const unreferenced=media.filter(item=>!corpus.includes(item.path)&&!corpus.includes(item.path.split('/').pop()));
const largest=[...inventory].sort((a,b)=>b.bytes-a.bytes).slice(0,25).map(({path,bytes})=>({path,bytes}));
const describe=items=>items.map(({path,bytes})=>({path,bytes}));
console.log('Deployment asset inventory: '+JSON.stringify({
 count:inventory.length,totalBytes:inventory.reduce((sum,item)=>sum+item.bytes,0),
 types:totals,duplicateGroupCount:duplicateGroups.length,duplicateGroups:duplicateGroups.slice(0,25),
 largest,mediaCount:media.length,mediaNotLiterallyReferencedCount:unreferenced.length,
 largestMediaNotLiterallyReferenced:describe(unreferenced.sort((a,b)=>b.bytes-a.bytes).slice(0,25)),
 allMediaNotLiterallyReferenced:describe(unreferenced)
}));

 // Inspect actual raster bytes rather than trusting filenames or nonempty size.
 // Preserve originals; report duplicates and oversized textures without deleting assets.
 const {default:sharp}=await import('sharp');
 const rasterFormats={'.png':['png'],'.jpg':['jpeg'],'.jpeg':['jpeg'],'.webp':['webp'],'.avif':['heif','.avif','avif'],'.gif':['gif'],'.tiff':['tiff'],'.tif':['tiff']};
 const rasterFailures=[],rasterMismatches=[],largeRasters=[];
 let rasterCount=0,decoded=0;
 for(const item of inventory){
   if(!Object.hasOwn(rasterFormats,item.ext))continue;
   rasterCount++;
   try{
     const full=resolve(dist,item.path);
     const info=await sharp(full,{failOn:'error'}).metadata();
     if(!info.width||!info.height)throw Error('Missing dimensions');
     if(!rasterFormats[item.ext].includes(info.format))rasterMismatches.push({path:item.path,expected:item.ext,actual:info.format});
     // Small decoded sample verifies the decoder can read pixels, not merely headers.
     await sharp(full,{failOn:'error'}).resize(1,1,{fit:'fill'}).raw().toBuffer();
     decoded++;
     if(info.width>4096||info.height>4096)largeRasters.push({path:item.path,width:info.width,height:info.height,bytes:item.bytes});
   }catch(error){rasterFailures.push({path:item.path,error:String(error instanceof Error?error.message:error)});}
 }
 const byPath=new Map(inventory.map(item=>[item.path,item.bytes]));
 const duplicateBytes=duplicateGroups.reduce((sum,group)=>sum+group.slice(1).reduce((n,path)=>n+(byPath.get(path)??0),0),0);
 console.log('Raster decode evidence: '+JSON.stringify({rasterCount,decoded,failures:rasterFailures,extensionMismatchCount:rasterMismatches.length,extensionMismatches:rasterMismatches.slice(0,30),oversizedCount:largeRasters.length,oversized:largeRasters.slice(0,30),duplicateBytes}));
 assert.equal(rasterFailures.length,0,'Raster decode failures; inspect exact paths above before releasing');

 // All binary models: validate glTF 2.0 container structure and embedded buffer bounds.
 const modelFailures=[],modelInventory=[],embeddedImageHashes=new Map();
 for(const item of inventory.filter(x=>x.ext==='.glb')){
   try{
     const b=readFileSync(resolve(dist,item.path));
     assert.ok(b.length>=20,'Truncated GLB header');
     assert.equal(b.readUInt32LE(0),0x46546c67,'Invalid GLB magic');
     assert.equal(b.readUInt32LE(4),2,'Unsupported GLB version');
     assert.equal(b.readUInt32LE(8),b.length,'GLB declared length mismatch');
     let offset=12,model,binLength=0,binOffset=0,chunks=0,hasBin=false;
     while(offset<b.length){
       assert.ok(offset+8<=b.length,'Truncated chunk header');
       const length=b.readUInt32LE(offset),type=b.readUInt32LE(offset+4);
       offset+=8;assert.ok(length%4===0&&offset+length<=b.length,'Invalid GLB chunk bounds');
       if(chunks===0){assert.equal(type,0x4e4f534a,'First chunk must be JSON');model=JSON.parse(b.toString('utf8',offset,offset+length));}
       else if(type===0x004e4942){assert.ok(!hasBin,'Multiple BIN chunks');hasBin=true;binLength=length;binOffset=offset;}
       offset+=length;chunks++;
     }
     assert.equal(offset,b.length);assert.equal(model?.asset?.version,'2.0','Invalid glTF asset version');
     const buffers=model.buffers??[];
     if(buffers[0]&&!buffers[0].uri){assert.ok(hasBin&&Number.isSafeInteger(buffers[0].byteLength)&&buffers[0].byteLength>=0&&buffers[0].byteLength<=binLength&&binLength-buffers[0].byteLength<=3,'Invalid embedded buffer length');}
     for(const view of model.bufferViews??[]){
       const buffer=buffers[view.buffer],start=view.byteOffset??0;
       assert.ok(buffer&&Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(view.byteLength)&&view.byteLength>=0&&start+view.byteLength<=buffer.byteLength,'Invalid bufferView bounds');
     }
     let embeddedImageBytes=0;const imageViews=new Set();
     for(const [imageIndex,image] of (model.images??[]).entries()){
       const view=model.bufferViews?.[image.bufferView];
       if(!view||view.buffer!==0||buffers[0]?.uri||!hasBin||imageViews.has(image.bufferView))continue;
       imageViews.add(image.bufferView);const start=binOffset+(view.byteOffset??0),end=start+view.byteLength;
       assert.ok(end<=binOffset+binLength,'Embedded image out of bounds');
       const hash=createHash('sha256').update(b.subarray(start,end)).digest('hex');
       const group=embeddedImageHashes.get(hash)??{bytes:view.byteLength,refs:[]};
       group.refs.push({model:item.path,image:imageIndex});embeddedImageHashes.set(hash,group);embeddedImageBytes+=view.byteLength;
     }
     // Count bufferView ownership by actual accessor references; overlapping roles are reported separately.
     const roles=new Map();
     const mark=(view,role)=>{if(!Number.isInteger(view)||!model.bufferViews?.[view])return;const set=roles.get(view)??new Set();set.add(role);roles.set(view,set);};
     const accessor=(id,role)=>{const a=model.accessors?.[id];if(!a)return;mark(a.bufferView,role);mark(a.sparse?.indices?.bufferView,role);mark(a.sparse?.values?.bufferView,role);};
     for(const mesh of model.meshes??[])for(const primitive of mesh.primitives??[]){
       accessor(primitive.indices,'geometry');for(const id of Object.values(primitive.attributes??{}))accessor(id,'geometry');
       for(const target of primitive.targets??[])for(const id of Object.values(target))accessor(id,'morph');
     }
     for(const animation of model.animations??[])for(const sampler of animation.samplers??[]){accessor(sampler.input,'animation');accessor(sampler.output,'animation');}
     for(const skin of model.skins??[])accessor(skin.inverseBindMatrices,'rig');
     for(const image of model.images??[])mark(image.bufferView,'image');
     const bufferRoleBytes={};
     for(const [i,view] of (model.bufferViews??[]).entries()){
       const role=[...(roles.get(i)??[])].sort().join('+')||'other';
       bufferRoleBytes[role]=(bufferRoleBytes[role]??0)+view.byteLength;
     }
     modelInventory.push({path:item.path,bytes:item.bytes,meshes:model.meshes?.length??0,animations:model.animations?.length??0,images:model.images?.length??0,embeddedImageBytes,bufferRoleBytes});
   }catch(error){modelFailures.push({path:item.path,error:String(error instanceof Error?error.message:error)});}
 }
 console.log('GLB container evidence: '+JSON.stringify({models:modelInventory.length,failures:modelFailures}));
 for(const model of modelInventory)console.log('GLB asset: '+JSON.stringify(model));
 for(const group of duplicateGroups)console.log('Duplicate asset group: '+JSON.stringify({bytes:byPath.get(group[0]),paths:group}));
 assert.equal(modelFailures.length,0,'Invalid GLB models; inspect exact paths above before releasing');
 // Identical embedded images are evidence, not permission to externalize or delete textures.
 const embeddedDuplicates=[...embeddedImageHashes.values()].filter(group=>group.refs.length>1);
 console.log('Embedded GLB image evidence: '+JSON.stringify({uniqueImages:embeddedImageHashes.size,duplicateGroups:embeddedDuplicates.length,repeatedBytes:embeddedDuplicates.reduce((sum,g)=>sum+g.bytes*(g.refs.length-1),0)}));
 for(const group of embeddedDuplicates)console.log('Embedded image duplicate group: '+JSON.stringify(group));
 console.log('::group::Complete compiled asset inventory (paths, size, SHA-256)');
 for(const item of inventory.sort((a,b)=>a.path.localeCompare(b.path)))console.log('Asset inventory row: '+JSON.stringify(item));
 console.log('::endgroup::');

// All original paths must pass the inventory above before packaging Vercel aliases.
await import("./pack-shared-images.mjs");

// Switchback is a companion course, not a new canonical game or progression owner.
const switchbackPath='arcade/portal-dash-switchback.html';
const switchbackHtml=read(switchbackPath);
assert.match(switchbackHtml,/data-release="switchback"/,'Missing Switchback course identity');
assert.ok(switchbackHtml.includes('href="/portal-dash.html"'),'Missing link to classic and ranked Portal Dash');
const switchbackRefs=[...switchbackHtml.matchAll(/\b(?:src|href)=["'](\/assets\/[^"']+)["']/gi)].map(m=>m[1]);
assert.ok(switchbackRefs.some(ref=>ref.endsWith('.js'))&&switchbackRefs.some(ref=>ref.endsWith('.css')),'Switchback build missing JS or CSS');
for(const ref of switchbackRefs)assert.ok(statSync(resolve(dist,ref.slice(1))).size>0,'Missing Switchback asset: '+ref);
const classicPortalDash=closure(findModule('/gaming/portal-dash.ts'));
assert.ok([...classicPortalDash].some(file=>file.endsWith('.js')&&read(file).includes('/'+switchbackPath)),'Classic game does not link to Switchback');
assert.ok([...classicPortalDash].every(file=>!file.includes('vendor-three')),'Classic game eagerly loads the Switchback renderer');
console.log('Portal Dash: separately bundled Switchback course, classic navigation and cold runtime verified.');
