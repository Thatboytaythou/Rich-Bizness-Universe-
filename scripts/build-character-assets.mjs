import {cpSync,existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync,rmSync,mkdtempSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {reducePhoneWardrobe,mobileGarmentMaterial} from '../apps/web/src/features/avatar/avatar.mobile.wardrobe.ts';
import {thinBeardIndices} from '../apps/web/src/features/avatar/avatar.groom.lod.ts';
import {sculptPortraitRelief} from '../apps/web/src/features/avatar/avatar.portrait.relief.ts';
import {refinePhoneSkin} from '../apps/web/src/features/avatar/avatar.mobile.refine.ts';
import {originalForm,secondarySurface} from '../apps/web/src/features/avatar/avatar.original.forms.ts';
import {wristBone} from '../apps/web/src/features/avatar/avatar.cuff.art.ts';
import {surfaceRole} from '../apps/web/src/features/avatar/avatar.material.roles.ts';
import {phoneTriangleBudget,admitsPhoneMesh} from '../apps/web/src/features/avatar/avatar.quality.v31.ts';
import {hdRecipe,HD_CLIPS,HD_VERSION,morphs} from '../apps/web/src/features/avatar/avatar.hd.recipe.ts';
const root=process.cwd(),data=[resolve(root,'node_modules/ara3d-data/assets'),resolve(root,'apps/web/node_modules/ara3d-data/assets')].find(existsSync);
assert.ok(data,'Pinned Ara character data is missing');
const cli=[resolve(root,'node_modules/ara3d/dist/cli.js'),resolve(root,'apps/web/node_modules/ara3d/dist/cli.js')].find(existsSync);
assert.ok(cli,'Pinned Ara exporter is missing');
const dest=resolve(root,'apps/web/public/character-assets'),temp=mkdtempSync(join(tmpdir(),'rb-hd-'));
mkdirSync(dest,{recursive:true});const assetDir=join(dest,'ara-1.2.0');rmSync(assetDir,{recursive:true,force:true});cpSync(data,assetDir,{recursive:true});
// Only replace index views proven exclusive; keep original GLB and all other bytes intact.
function compactMobileIndexViews(original,copy,source,appended,replacements,meshIndex){
 if(!replacements.length||original.buffers.length!==1||original.buffers[0].uri||(original.extensionsUsed??[]).some(e=>!/^KHR_materials_/.test(e)&&e!=='KHR_texture_transform'))return null;
 const accessorRefs=new Map(),viewRefs=new Map();
 const count=(m,i)=>{if(Number.isInteger(i))m.set(i,(m.get(i)??0)+1);};
 for(const mesh of original.meshes??[])for(const p of mesh.primitives??[]){count(accessorRefs,p.indices);for(const id of Object.values(p.attributes??{}))count(accessorRefs,id);for(const t of p.targets??[])for(const id of Object.values(t))count(accessorRefs,id);}
 for(const a of original.animations??[])for(const s of a.samplers??[]){count(accessorRefs,s.input);count(accessorRefs,s.output);}
 for(const s of original.skins??[])count(accessorRefs,s.inverseBindMatrices);
 for(const a of original.accessors){count(viewRefs,a.bufferView);count(viewRefs,a.sparse?.indices?.bufferView);count(viewRefs,a.sparse?.values?.bufferView);}
 for(const i of original.images??[])count(viewRefs,i.bufferView);
 const replaced=new Map();
 for(const [pi,oldId,newId] of replacements){
  const old=original.accessors[oldId],next=copy.accessors[newId],view=old?.bufferView,v=original.bufferViews[view],nv=copy.bufferViews[next.bufferView];
  if(accessorRefs.get(oldId)!==1||viewRefs.get(view)!==1||!v||!nv||old.sparse||old.extensions||v.extensions||v.buffer!==0||v.byteStride||old.type!=='SCALAR'||replaced.has(view))return null;
  const bytes=appended.subarray(nv.byteOffset,nv.byteOffset+nv.byteLength);if(bytes.length!==nv.byteLength||bytes.length>=v.byteLength)return null;
  replaced.set(view,{bytes,pi,oldId,next});
 }
 const parts=[];let length=0;const offsets=[];
 for(const [i,v] of original.bufferViews.entries()){
   if(v.buffer!==0)return null;
   const prior=source.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
   if(prior.length!==v.byteLength)return null;
   const bytes=replaced.get(i)?.bytes??prior,pad=(4-length%4)%4;
   if(pad){parts.push(Buffer.alloc(pad));length+=pad;}offsets.push(length);parts.push(bytes);length+=bytes.length;
 }
 const binary=Buffer.concat(parts);if(binary.length>=appended.length)return null;
 for(const [i,v] of original.bufferViews.entries()){
   const replacement=replaced.get(i);copy.bufferViews[i]={...v,byteOffset:offsets[i],byteLength:replacement?.bytes.length??v.byteLength};
   if(replacement){const {pi,oldId,next}=replacement;copy.accessors[oldId]={...next,bufferView:i};copy.meshes[meshIndex].primitives[pi].indices=oldId;}
   else assert.deepEqual(binary.subarray(offsets[i],offsets[i]+v.byteLength),source.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength),'Non-index GLB bytes changed');
 }
 copy.accessors.length=original.accessors.length;copy.bufferViews.length=original.bufferViews.length;
 return binary;
}

const reports=[];
const catalog=JSON.parse(readFileSync(join(data,'catalog.json'),'utf8'));for(const entry of catalog.skins)assert.equal(surfaceRole(entry.material.name),'skin','Unmapped skin '+entry.id);for(const entry of catalog.hair)assert.equal(surfaceRole(entry.material.name),'hair','Unmapped hair '+entry.id);for(const entry of catalog.eyes)assert.equal(surfaceRole(entry.material.name),'eye','Unmapped eyes '+entry.id);assert.ok(catalog.hair.some(h=>h.id==='bob01'));const sliderIds=new Set(catalog.sliders.flatMap(group=>group.sliders.map(slider=>slider.id)));for(const [field,id] of Object.entries(morphs))assert.ok(sliderIds.has(id),'Anatomy control '+field+' points to absent asset target '+id);
try{
 for(const [gender,detail,look] of [['boy','high',{skin:'deep',outfit:'formal',hair:'fade'}],['girl','low',{skin:'warm',outfit:'casual',hair:'braids'}],['girl','low',{skin:'warm',outfit:'sport',hair:'bob-classic',upperArm:'35',thigh:'25',abdominalTone:'45',hipDepth:'25',neckDepth:'15'}],['boy','medium',{skin:'deep',outfit:'formal',hair:'fade'}],['boy','medium',{skin:'deep',outfit:'formal',hair:'fade',templeVolume:'35',browDepth:'30',eyelidVolume:'25',underEyeVolume:'20',noseCurve:'35',noseOffset:'15',mouthOffset:'-15',cupidsBow:'40',innerCheek:'-30',chinHeight:'20'}],['girl','medium',{skin:'warm',outfit:'casual',hair:'braids'}],['boy','low',{collection:'emerald-legacy',skin:'deep',facialHair:'short_beard',earrings:'studs',tattooArt:'forearm_l',presence:'editorial'}],['girl','low',{collection:'onyx-executive',skin:'warm',earrings:'small_hoops'}],['boy','high',{collection:'omni-phantom',skin:'brown',facialHair:'stubble'}],['boy','low',{collection:'heritage-crown',skin:'deep',eliteJewelry:'gold',earrings:'studs'}],['girl','high',{collection:'midnight-motion',skin:'warm',eliteJewelry:'silver',identityMode:'phantom'}],['girl','medium',{skin:'warm',hair:'fade',identityMode:'cinematic',upperArm:'40',thigh:'40',collection:'emerald-legacy'}],['boy','low',{skin:'deep',hair:'wave-crop',designerCut:'sovereign'}],['boy','medium',{skin:'deep',hair:'wave-crop',designerCut:'sovereign'}],['boy','high',{skin:'deep',hair:'wave-crop',designerCut:'sovereign'}],['boy','high',{skin:'deep',hair:'fade',designerCut:'street',designerPalette:'burgundy',designerAccent:'copper',designerFootwear:'boots',evolution:'celestial',foreheadHeight:'20',neckWidth:'20',upperArm:'60',forearm:'40',thigh:'40',calf:'20',handSize:'20',footSize:'20',torsoLength:'20',backWidth:'40',gluteVolume:'20'}]]){
  const recipe=hdRecipe(gender,look,'athletic');assert.ok(recipe.params);for(const id of Object.keys(recipe.params.modifiers))assert.ok(sliderIds.has(id),'Recipe uses absent target '+id);
  const dir=join(temp,gender+'-'+detail+'-'+(look.templeVolume?'portrait-sculpt':look.designerCut==='sovereign'?'sovereign-wave':look.hair==='bob-classic'?'bob-classic':look.designerCut?'custom-design':look.collection??'base'));mkdirSync(dir);const input=join(dir,'recipe.json');writeFileSync(input,JSON.stringify({kind:'ara-character',version:1,params:recipe.params}));
  const out=join(dir,'export');mkdirSync(out);
  const r=spawnSync(process.execPath,[cli,'export','--params',input,'--detail',detail,'--formats','glb','--animations',HD_CLIPS.join(','),'--out',out],{stdio:'inherit',env:{...process.env,ARA3D_DATA:data},timeout:180000});
  assert.equal(r.status,0,'Real character export failed');
  const files=readdirSync(out).filter(n=>n.endsWith('.glb'));assert.equal(files.length,1);
  let b=readFileSync(join(out,files[0]));assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(4),2);
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString('utf8').trim());
  const joints=Math.max(...(j.skins??[]).map(s=>s.joints.length));
  const jointIndices=new Set(j.skins.flatMap(s=>s.joints));const nodes=j.nodes.map((n,i)=>{const o=jointIndices.has(i)?new THREE.Bone():new THREE.Object3D();o.name=n.name??'';if(n.matrix){o.matrix.fromArray(n.matrix);o.matrix.decompose(o.position,o.quaternion,o.scale);}else{if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);}return o;});for(let i=0;i<j.nodes.length;i++)for(const child of j.nodes[i].children??[])nodes[i].add(nodes[child]);const rig=new THREE.Group();for(const node of nodes)if(!node.parent)rig.add(node);rig.updateMatrixWorld(true);const jointBones=[...jointIndices].map(i=>nodes[i]);const leftWrist=wristBone(jointBones,'left'),rightWrist=wristBone(jointBones,'right');assert.ok(leftWrist&&rightWrist,'Exported wrist names unavailable: '+jointBones.map(b=>b.name).join(','));for(const w of [leftWrist,rightWrist]){assert.ok(w.parent?.isBone,'Wrist has no parent bone: '+w.name);assert.ok(w.getWorldPosition(new THREE.Vector3()).distanceTo(w.parent.getWorldPosition(new THREE.Vector3()))>=.02,'Wrist axis too short: '+w.name);}const wristRig={left:leftWrist.name,right:rightWrist.name,leftParent:leftWrist.parent.name,rightParent:rightWrist.parent.name};console.log('V1 actual exported wrist rig: '+gender+' '+detail+' '+JSON.stringify(wristRig));
  let triangles=0,morphs=0;for(const n of j.nodes??[]){if(n.skin===undefined||n.mesh===undefined)continue;for(const p of j.meshes[n.mesh].primitives){assert.equal(p.mode??4,4);assert.ok(p.attributes.JOINTS_0!==undefined&&p.attributes.WEIGHTS_0!==undefined);triangles+=(j.accessors[p.indices??p.attributes.POSITION].count/3);morphs+=p.targets?.length??0;}}
  assert.ok(joints>=30&&morphs>=5&&triangles>=15000);assert.ok(triangles<=(detail==='high'?220000:detail==='medium'?85000:100000));if(detail==='high')assert.ok(triangles>=75000,'High detail must have substantially denser geometry');
  assert.ok((j.images??[]).length>=3);assert.ok((j.animations??[]).length>=HD_CLIPS.length);
  assert.ok((j.animations??[]).every(a=>a.channels.some(c=>c.target.path==='rotation')));
  const names=j.animations.map(a=>a.name);for(const clip of ['idle','walk','run','jump'])assert.ok(names.some(n=>n.toLowerCase().includes(clip)),clip+' missing');
  // Hash actual position accessor bytes (not the whole file) to prove the fitted portrait is a different mesh.
  const positionHash=createHash('sha256');const positionKeys=new Set(j.meshes.flatMap(m=>m.primitives.map(p=>p.attributes.POSITION)));const binStart=20+b.readUInt32LE(12)+8;for(const key of positionKeys){const a=j.accessors[key],v=j.bufferViews[a.bufferView];assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');const start=binStart+(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??12;for(let i=0;i<a.count;i++)positionHash.update(b.subarray(start+i*stride,start+i*stride+12));}const authoredPositionSha=positionHash.digest('hex');
  let densityProbe=null;
  let wardrobeProbe=null,groomProbe=null;
  if(detail==='low'&&look.collection==='emerald-legacy'||detail==='medium'&&(look.templeVolume||!look.designerCut&&!look.collection)){
   // Exercise the runtime algorithm against actual exported skin and relative
   // morph accessors. This is an admission probe, not a rewritten download.
   const skinnedNode=j.nodes.find(n=>n.skin!==undefined&&n.mesh!==undefined),skin=j.skins[skinnedNode.skin],mesh=j.meshes[skinnedNode.mesh],headIndex=skin.joints.findIndex(i=>/^head$/i.test(j.nodes[i].name??''));
   const primitive=mesh.primitives.find(p=>surfaceRole(j.materials[p.material]?.name??'')==='skin'&&p.attributes.JOINTS_0!==undefined&&p.attributes.WEIGHTS_0!==undefined);
   const offset=20+b.readUInt32LE(12)+8,bin=b.subarray(offset),components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4},formats={5120:[1,'readInt8',127],5121:[1,'readUInt8',255],5122:[2,'readInt16LE',32767],5123:[2,'readUInt16LE',65535],5125:[4,'readUInt32LE',4294967295],5126:[4,'readFloatLE',1]};
   const read=(key,integer=false)=>{const a=j.accessors[key],size=components[a.type],format=formats[a.componentType];assert.ok(size&&format,'Unsupported density probe accessor');const [bytes,method,max]=format,Ctor=integer?Uint32Array:Float32Array,values=new Ctor(a.count*size),norm=value=>a.normalized?Math.max(-1,value/max):value;
    if(a.bufferView!==undefined){const v=j.bufferViews[a.bufferView],start=(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??bytes*size;for(let i=0;i<a.count;i++)for(let k=0;k<size;k++)values[i*size+k]=norm(bin[method](start+i*stride+k*bytes));}
    if(a.sparse){const sp=a.sparse,iv=j.bufferViews[sp.indices.bufferView],vv=j.bufferViews[sp.values.bufferView],[ib,im]=formats[sp.indices.componentType],io=(iv.byteOffset??0)+(sp.indices.byteOffset??0),vo=(vv.byteOffset??0)+(sp.values.byteOffset??0);for(let i=0;i<sp.count;i++){const dst=bin[im](io+i*ib);for(let k=0;k<size;k++)values[dst*size+k]=norm(bin[method](vo+(i*size+k)*bytes));}}
    return new THREE.BufferAttribute(values,size);
   };
   if(detail==='medium'&&primitive&&primitive.indices!==undefined){const geo=new THREE.BufferGeometry(),names={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',TANGENT:'tangent',COLOR_0:'color',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight'};for(const [name,key] of Object.entries(primitive.attributes))if(names[name])geo.setAttribute(names[name],read(key,name==='JOINTS_0'));geo.setIndex(read(primitive.indices,true));geo.morphTargetsRelative=true;
    for(const name of ['POSITION','NORMAL','TANGENT'])if(primitive.targets?.some(t=>t[name]!==undefined)){geo.morphAttributes[names[name]]=primitive.targets.map(t=>t[name]===undefined?new THREE.Float32BufferAttribute(new Float32Array(geo.attributes[names[name]].count*geo.attributes[names[name]].itemSize),geo.attributes[names[name]].itemSize):read(t[name]));}
    const protectedVertices=new Set();for(const other of mesh.primitives)if(other!==primitive&&other.attributes.POSITION===primitive.attributes.POSITION){if(other.indices!==undefined)for(const v of read(other.indices,true).array)protectedVertices.add(v);else for(let i=0;i<geo.attributes.position.count;i++)protectedVertices.add(i);}
    const selected=[...new Set(geo.index.array)].filter(i=>!protectedVertices.has(i));const before=geo.attributes.position.array.slice(),weightsBefore=geo.attributes.skinWeight.array.slice(),morphBefore=geo.morphAttributes.position?.[0]?.array.slice();const contour=sculptPortraitRelief(geo,selected,headIndex,1);assert.ok(contour.changed>0,'Actual fitted portrait has no eligible contour vertices: '+gender);assert.ok(contour.maxDisplacement<=.0014);assert.deepEqual(geo.attributes.skinWeight.array,weightsBefore);if(morphBefore)assert.deepEqual(geo.morphAttributes.position[0].array,morphBefore);const chosen=new Set(selected);for(let i=0;i<geo.attributes.position.count;i++)if(!chosen.has(i))for(let k=0;k<3;k++)assert.equal(geo.attributes.position.array[i*3+k],before[i*3+k]);console.log('Actual '+gender+' portrait contour: '+JSON.stringify(contour));
    densityProbe={portraitContour:contour,baseTriangles:Math.round(triangles),skinTriangles:geo.index.count/3,headJoint:headIndex,morphTargets:geo.morphAttributes.position?.length??0,adaptiveAdded:0,enhancedAdded:0};
    for(const quality of ['auto','detail']){const dense=refinePhoneSkin(geo,[0],1,headIndex,phoneTriangleBudget(quality)-triangles,Math.min(quality==='detail'?12000:6000,45000-geo.attributes.position.count));if(dense){assert.ok(admitsPhoneMesh(quality,triangles+dense.addedTriangles));assert.equal(dense.geometry.index.count,geo.index.count+dense.addedTriangles*3);assert.equal(dense.geometry.morphAttributes.position?.length,geo.morphAttributes.position?.length);densityProbe[quality==='auto'?'adaptiveAdded':'enhancedAdded']=dense.addedTriangles;dense.geometry.dispose();}}
    geo.dispose();console.log('V1 actual medium skin density probe: '+JSON.stringify(densityProbe));
   }
   if(detail==='low'&&look.collection==='emerald-legacy'){wardrobeProbe={baseTriangles:triangles,adaptive:triangles,enhanced:triangles,garmentTriangles:0,materialBreakdown:mesh.primitives.map(p=>({material:j.materials[p.material]?.name??'',triangles:Math.round((p.indices===undefined?j.accessors[p.attributes.POSITION].count:j.accessors[p.indices].count)/3),eligible:mobileGarmentMaterial(j.materials[p.material]?.name??'')}))};for(const quality of ['auto','detail']){let total=triangles;for(const p of mesh.primitives){const material=j.materials[p.material]?.name??'';if(!mobileGarmentMaterial(material)||p.indices===undefined||p.attributes.NORMAL===undefined)continue;const geo=new THREE.BufferGeometry();for(const [k,a] of Object.entries({position:'POSITION',normal:'NORMAL',uv:'TEXCOORD_0',skinIndex:'JOINTS_0',skinWeight:'WEIGHTS_0'}))if(p.attributes[a]!==undefined)geo.setAttribute(k,read(p.attributes[a],k==='skinIndex'));geo.setIndex(read(p.indices,true));geo.morphTargetsRelative=true;if(p.targets?.length)geo.morphAttributes.position=p.targets.map(t=>t.POSITION===undefined?new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3):read(t.POSITION));if(quality==='auto')wardrobeProbe.garmentTriangles+=geo.index.count/3;const reduced=reducePhoneWardrobe(geo,[0],1,total-phoneTriangleBudget(quality)+1);if(reduced){assert.ok(reduced.removedTriangles>0);assert.equal(reduced.geometry.attributes.position,geo.attributes.position);assert.equal(reduced.geometry.attributes.skinWeight,geo.attributes.skinWeight);total-=reduced.removedTriangles;reduced.geometry.dispose();}geo.dispose();}wardrobeProbe[quality==='auto'?'adaptive':'enhanced']=total;}console.log('V1 actual Emerald wardrobe reduction probe: '+JSON.stringify(wardrobeProbe));
    // Export a separate index-only mobile groom and fitted garment LOD. Retain full source GLB.
    groomProbe={sourceTriangles:triangles,variants:[]};
    for(const quality of ['auto','detail']){
      const copy=JSON.parse(JSON.stringify(j)),originalBin=Buffer.from(b.subarray(offset,offset+j.buffers[0].byteLength)),chunks=[originalBin];let length=originalBin.length,removed=0,clusters=0,cells=0,indexBytesSaved=0;const reductions=[],indexReplacements=[];
      const copyMesh=copy.meshes[skinnedNode.mesh];
      for(const [pi,p] of mesh.primitives.entries()){
        const material=j.materials[p.material]?.name??'',beard=/^beard$/i.test(material);
        if(p.indices===undefined||(!beard&&(quality!=='auto'||!mobileGarmentMaterial(material)||p.attributes.NORMAL===undefined)))continue;
        const positions=read(p.attributes.POSITION),idx=Array.from(read(p.indices,true).array),protectedVertices=new Set();
        for(const other of mesh.primitives)if(other!==p&&other.attributes.POSITION===p.attributes.POSITION){if(other.indices===undefined){for(let i=0;i<positions.count;i++)protectedVertices.add(i);}else for(const v of read(other.indices,true).array)protectedVertices.add(v);}
        let lod;
        if(beard)lod=thinBeardIndices(positions,idx,quality==='detail'?9000:1200,protectedVertices);
        else {const geo=new THREE.BufferGeometry();for(const [k,a] of Object.entries({position:'POSITION',normal:'NORMAL',uv:'TEXCOORD_0',skinIndex:'JOINTS_0',skinWeight:'WEIGHTS_0'}))if(p.attributes[a]!==undefined)geo.setAttribute(k,read(p.attributes[a],k==='skinIndex'));geo.setIndex(read(p.indices,true));geo.morphTargetsRelative=true;if(p.targets?.length)geo.morphAttributes.position=p.targets.map(t=>t.POSITION===undefined?new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count*3),3):read(t.POSITION));const reduced=reducePhoneWardrobe(geo,[0],1,idx.length/3,protectedVertices);if(reduced){lod={indices:Array.from(reduced.geometry.index.array),removedTriangles:reduced.removedTriangles,clusters:0,cells:0};reduced.geometry.dispose();}geo.dispose();}
        if(!lod)continue;reductions.push({material,removed:lod.removedTriangles});
        const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}const short=lod.indices.every(v=>Number.isInteger(v)&&v>=0&&v<=65535),width=short?2:4;const data=Buffer.alloc(lod.indices.length*width);for(const [i,v] of lod.indices.entries()){assert.ok(Number.isInteger(v)&&v>=0&&v<positions.count);if(short)data.writeUInt16LE(v,i*width);else data.writeUInt32LE(v,i*width);}indexBytesSaved+=lod.indices.length*(4-width);
        const view=copy.bufferViews.length;copy.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target:34963});const accessor=copy.accessors.length;copy.accessors.push({bufferView:view,componentType:short?5123:5125,count:lod.indices.length,type:'SCALAR'});copyMesh.primitives[pi].indices=accessor;indexReplacements.push([pi,p.indices,accessor]);chunks.push(data);length+=data.length;removed+=lod.removedTriangles;clusters+=lod.clusters;cells+=lod.cells;
      }
      const measured=triangles-removed;let filename=null,compactedBytes=0;
      if(removed){const appended=Buffer.concat(chunks),compacted=compactMobileIndexViews(j,copy,originalBin,appended,indexReplacements,skinnedNode.mesh),binary=compacted??appended;compactedBytes=appended.length-binary.length;copy.buffers[0].byteLength=binary.length;let json=Buffer.from(JSON.stringify(copy));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);const binPadded=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]);const h=Buffer.alloc(20),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(20+json.length+8+binPadded.length,8);h.writeUInt32LE(json.length,12);h.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(binPadded.length,0);bh.writeUInt32LE(0x004e4942,4);filename='rb-elite-emerald-legacy-groom-'+(quality==='auto'?'adaptive':'enhanced')+'.glb';writeFileSync(join(dest,filename),Buffer.concat([h,json,bh,binPadded]));assert.equal(copy.skins.length,j.skins.length);assert.equal(copy.animations.length,j.animations.length);}
      // Fail the release if the actual written mobile GLB is missing, over budget or corrupt.
      assert.ok(filename && removed>0,'Emerald mobile variant not exported: '+quality);
      const written=readFileSync(join(dest,filename));
      assert.equal(written.readUInt32LE(0),0x46546c67);
      assert.equal(written.readUInt32LE(8),written.length);
      const writtenJson=JSON.parse(written.subarray(20,20+written.readUInt32LE(12)).toString('utf8').trim());
      let verified=0;
      for(const n of writtenJson.nodes){if(n.skin===undefined||n.mesh===undefined)continue;for(const p of writtenJson.meshes[n.mesh].primitives){assert.equal(p.mode??4,4);const count=writtenJson.accessors[p.indices??p.attributes.POSITION].count;assert.equal(count%3,0);verified+=count/3;}}
      assert.equal(verified,measured,'Emerald exported geometry count mismatch');
      assert.deepEqual(writtenJson.skins,j.skins,'Emerald skin rig changed');
      assert.deepEqual(writtenJson.animations,j.animations,'Emerald motion changed');
      for(const [pi,p] of mesh.primitives.entries()){const q=writtenJson.meshes[skinnedNode.mesh].primitives[pi];assert.deepEqual(q.attributes,p.attributes);assert.deepEqual(q.targets,p.targets);assert.equal(q.material,p.material);}
      assert.ok(verified>0 && verified<phoneTriangleBudget(quality),'Emerald '+quality+' geometry budget exceeded: '+verified);
      console.log('V1 hard Emerald geometry gate: '+quality+' '+verified+' < '+phoneTriangleBudget(quality));
      const writtenBin=written.subarray(20+written.readUInt32LE(12)+8);
      for(const [pi,p] of writtenJson.meshes[skinnedNode.mesh].primitives.entries()){if(!indexReplacements.some(([index])=>index===pi))continue;const a=writtenJson.accessors[p.indices],v=writtenJson.bufferViews[a.bufferView],width=a.componentType===5123?2:4;assert.ok([5123,5125].includes(a.componentType));assert.equal(v.byteLength,a.count*width);for(let i=0;i<a.count;i++){const index=width===2?writtenBin.readUInt16LE(v.byteOffset+i*width):writtenBin.readUInt32LE(v.byteOffset+i*width);assert.ok(index<writtenJson.accessors[p.attributes.POSITION].count,'Mobile index out of range');}}
      console.log('V1 Emerald index encoding '+quality+': '+indexBytesSaved+' bytes avoided versus uint32; compacted '+compactedBytes+' bytes; GLB '+written.length+' bytes');
      groomProbe.variants.push({quality,filename,triangles:measured,removedTriangles:removed,clusters,cells,reductions,indexBytesSaved,compactedBytes,bytes:written.length,admitted:admitsPhoneMesh(quality,measured)});
    }console.log('V1 actual Emerald groom GLB: '+JSON.stringify(groomProbe));}
  }
  let originalSculpt=null;
  if(look.designerCut==='sovereign'){
   // Validate and export original form shaping on the actual admitted GLB buffers.
   const offset=20+b.readUInt32LE(12)+8,bin=Buffer.from(b.subarray(offset));let wave=0,sovereign=0,secondaryVerified=0,positionVertices=0;
   const readV3=(index)=>{const a=j.accessors[index],v=j.bufferViews[a.bufferView];assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');assert.ok(!a.sparse);const start=(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??12;const values=new Float32Array(a.count*3);for(let i=0;i<a.count;i++)for(let k=0;k<3;k++)values[i*3+k]=bin.readFloatLE(start+i*stride+k*4);return {a,start,stride,values};};
   const readIndices=p=>{if(p.indices===undefined)return Array.from({length:j.accessors[p.attributes.POSITION].count},(_,i)=>i);const a=j.accessors[p.indices],v=j.bufferViews[a.bufferView],start=(v.byteOffset??0)+(a.byteOffset??0),width=a.componentType===5125?4:a.componentType===5123?2:1;assert.ok([5121,5123,5125].includes(a.componentType));return Array.from({length:a.count},(_,i)=>width===4?bin.readUInt32LE(start+i*width):width===2?bin.readUInt16LE(start+i*width):bin.readUInt8(start+i));};
   const grouped=new Map();for(const mesh of j.meshes)for(const p of mesh.primitives){if(p.attributes.NORMAL===undefined)continue;const material=j.materials[p.material]?.name??'',role=surfaceRole(material,mesh.name??''),kind=role==='hair'?'wave-crop':role==='techwear'&&/jacket/i.test(material)?'sovereign':'other',key=p.attributes.POSITION;const entry=grouped.get(key)??{normal:p.attributes.NORMAL,primitives:[]};entry.primitives.push({kind,indices:readIndices(p)});grouped.set(key,entry);}
   for(const [key,entry] of grouped){if(!entry.primitives.some(p=>p.kind!=='other'))continue;const pos=readV3(key),norm=readV3(entry.normal),geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos.values,3));geo.setAttribute('normal',new THREE.BufferAttribute(norm.values,3));positionVertices+=pos.a.count;const flags=new Uint8Array(pos.a.count);for(const p of entry.primitives)for(const i of p.indices)flags[i]|=p.kind==='wave-crop'?1:p.kind==='sovereign'?2:4;
    for(const [kind,flag] of [['wave-crop',1],['sovereign',2]]){const selection=[];for(let i=0;i<flags.length;i++)if(flags[i]===flag)selection.push(i);if(selection.length<24)continue;const count=originalForm(geo,kind,selection);if(kind==='wave-crop')wave+=count;else {sovereign+=count;const rest=pos.values.slice(),driver=secondarySurface(geo,'fabric',selection);assert.ok(driver,'Sovereign secondary geometry unavailable');driver.apply(.75);assert.notDeepEqual(pos.values,rest);for(let i=0;i<flags.length;i++)if(flags[i]!==flag)for(let k=0;k<3;k++)assert.equal(pos.values[i*3+k],rest[i*3+k],'Protected anatomy vertex moved');driver.apply(0);assert.deepEqual(pos.values,rest,'Rest geometry did not recover');secondaryVerified+=driver.count;}}
    geo.computeBoundingBox();for(let i=0;i<pos.a.count;i++)for(let k=0;k<3;k++)bin.writeFloatLE(pos.values[i*3+k],pos.start+i*pos.stride+k*4);pos.a.min=geo.boundingBox.min.toArray();pos.a.max=geo.boundingBox.max.toArray();geo.dispose();
   }
   assert.ok(wave>0&&sovereign>0,'Original forms missing from actual GLB: '+JSON.stringify(j.nodes.filter(n=>n.mesh!==undefined).map(n=>({name:n.name,materials:j.meshes[n.mesh].primitives.map(p=>j.materials[p.material]?.name),morphs:j.meshes[n.mesh].primitives.map(p=>p.targets?.length??0)}))));assert.ok(secondaryVerified>0);if(detail!=='high')assert.ok(positionVertices<=45000,'Original forms exceed mobile position-buffer limit');originalSculpt={waveVertices:wave,sovereignVertices:sovereign,secondaryVerified,positionVertices};let json=Buffer.from(JSON.stringify(j));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);const h=Buffer.alloc(20),bh=Buffer.alloc(8);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(20+json.length+8+bin.length,8);h.writeUInt32LE(json.length,12);h.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length,0);bh.writeUInt32LE(0x004e4942,4);b=Buffer.concat([h,json,bh,bin]);console.log('V1 actual original fitted mesh export: '+JSON.stringify(originalSculpt));
  }
  const filename=look.templeVolume?'rb-portrait-sculpt-medium.glb':look.designerCut==='sovereign'?(detail==='high'?'rb-sovereign-wave-original.glb':'rb-sovereign-wave-'+detail+'.glb'):look.hair==='bob-classic'?'rb-bob-classic-precise-body.glb':look.identityMode==='cinematic'?'rb-cinematic-body-medium.glb':look.designerCut?'rb-elite-custom-design.glb':look.collection?'rb-elite-'+look.collection+'.glb':'rb-'+gender+'-'+detail+'.glb';writeFileSync(join(dest,filename),b);
  reports.push({gender,detail,collection:look.collection??null,customDesign:look.designerCut??null,filename,triangles:Math.round(triangles),joints,morphs,wristRig,originalSculpt,authoredPositionSha,densityProbe,wardrobeProbe,groomProbe,phoneAdmission:{adaptive:detail!=='high'&&admitsPhoneMesh('auto',triangles),enhanced:detail!=='high'&&admitsPhoneMesh('detail',triangles)},bytes:b.length,clips:names,sha256:createHash('sha256').update(b).digest('hex')});
 }
 const femaleLow=reports.find(m=>m.gender==='girl'&&m.detail==='low'&&!m.collection),femaleMedium=reports.find(m=>m.gender==='girl'&&m.detail==='medium'&&!m.collection);assert.ok(femaleMedium.triangles>femaleLow.triangles,'Enhanced mobile detail must increase actual mesh density');
 const portrait=reports.find(m=>m.filename==='rb-portrait-sculpt-medium.glb'),baseline=reports.find(m=>m.filename==='rb-boy-medium.glb');assert.ok(portrait&&baseline);assert.notEqual(portrait.authoredPositionSha,baseline.authoredPositionSha,'Facial sculpt must change actual fitted mesh position bytes');assert.equal(portrait.joints,baseline.joints);assert.equal(portrait.triangles,baseline.triangles);console.log('V1 portrait actual GLB: distinct mesh positions, unchanged topology and skeleton count');
 const phoneMedium=reports.filter(m=>m.detail==='medium');assert.ok(phoneMedium.some(m=>m.phoneAdmission.adaptive));assert.ok(phoneMedium.some(m=>!m.phoneAdmission.adaptive&&m.phoneAdmission.enhanced));console.log('V1 mobile geometry admission: '+JSON.stringify({adaptiveLimit:phoneTriangleBudget('auto'),enhancedLimit:phoneTriangleBudget('detail'),models:reports.filter(m=>m.detail!=='high').map(m=>({filename:m.filename,triangles:m.triangles,...m.phoneAdmission}))}));
 const originalLevels=reports.filter(m=>m.originalSculpt);assert.equal(originalLevels.length,3);assert.ok(originalLevels.find(m=>m.detail==='medium').triangles>originalLevels.find(m=>m.detail==='low').triangles);console.log('V1 original forms admission: '+JSON.stringify(originalLevels.map(({detail,triangles,originalSculpt})=>({detail,triangles,...originalSculpt}))));
 const report={generator:'ara3d@'+HD_VERSION,data:'ara3d-data@1.2.0',models:reports,visualApproval:false,source:'MakeHuman CC0 and CMU motion capture',notice:'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Do not resell motion data independently.'};
 writeFileSync(join(dest,'admission.json'),JSON.stringify(report,null,2));console.log('RB HD actual GLB admission: '+JSON.stringify(reports));
}finally{rmSync(temp,{recursive:true,force:true});}
