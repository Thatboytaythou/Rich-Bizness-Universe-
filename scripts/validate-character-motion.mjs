import assert from 'node:assert/strict';
import * as THREE from 'three';
import {strideSample,bakeGroundedGait,solveLeg} from '../apps/web/src/features/avatar/avatar.contact-motion.ts';
const near=(x,y,tol=.001)=>assert.ok(Math.abs(x-y)<=tol,`${x} != ${y}`);
near(strideSample(0,.7,.62,.08).z,strideSample(1,.7,.62,.08).z);
near(strideSample(.31,.7,.62,.08).y,0);
assert.ok(strideSample(.8,.7,.62,.08).y>.05);
const root=new THREE.Group(),bones=[];
function bone(name,parent,x,y,z){const b=new THREE.Bone();b.name='test:'+name;b.position.set(x,y,z);parent.add(b);bones.push(b);return b;}
const hips=bone('Hips',root,0,.97,0);
const legs=['Left','Right'].map((side,i)=>{const upper=bone(side+'UpLeg',hips,i===0?.12:-.12,0,0),lower=bone(side+'Leg',upper,0,-.45,0),foot=bone(side+'Foot',lower,0,-.45,0),toe=bone(side+'ToeBase',foot,0,-.03,.13);return {upper,lower,foot,toe};});
root.updateMatrixWorld(true);
const first=legs[0],target=new THREE.Vector3(.12,.16,.23),restFoot=first.foot.getWorldQuaternion(new THREE.Quaternion());
solveLeg(first.upper,first.lower,first.foot,target,new THREE.Vector3(0,0,1),restFoot);
assert.ok(first.foot.getWorldPosition(new THREE.Vector3()).distanceTo(target)<.003,'IK ankle endpoint');
for(const b of bones)b.quaternion.identity();root.updateMatrixWorld(true);
const clip=new THREE.AnimationClip('walk',1.08,bones.map(b=>new THREE.QuaternionKeyframeTrack(b.uuid+'.quaternion',[0,1.08],[0,0,0,1,0,0,0,1])));
const {clip:baked,speed}=bakeGroundedGait(root,bones,clip,false);assert.ok(speed>.8&&speed<1.5);
for(const track of baked.tracks)assert.ok([...track.values].every(Number.isFinite),'finite animation data');
near(hips.position.y,.97);near(first.foot.getWorldPosition(new THREE.Vector3()).y,.07);
const mixer=new THREE.AnimationMixer(root),action=mixer.clipAction(baked);action.play();
mixer.setTime(.31*1.08);root.updateMatrixWorld(true);near(first.foot.getWorldPosition(new THREE.Vector3()).y,.07,.015);
mixer.setTime(.81*1.08);root.updateMatrixWorld(true);assert.ok(first.foot.getWorldPosition(new THREE.Vector3()).y>.105,'swing lifts foot');
console.log('Character motion: stride cycle, IK endpoint, finite keyframes, restored rest pose, stance and swing verified');

import {capturedMotion} from '../apps/web/src/features/avatar/avatar.captured-motion.ts';
import {normalizeLook,SCULPT_FIELDS,CHARACTER_OPTIONS} from '../apps/web/src/features/avatar/avatar.character.config.ts';
const old=normalizeLook({skin:'deep',hair:'braids',jaw:'square'});
assert.equal(old.skin,'deep');assert.equal(old.hair,'braids');assert.equal(old.jaw,'square');
assert.equal(old.maturity,'young-adult');assert.equal(old.hat,'none');
for(const key of SCULPT_FIELDS)assert.equal(old[key],'0');
assert.equal(SCULPT_FIELDS.length,48);
assert.equal(new Set(SCULPT_FIELDS).size,SCULPT_FIELDS.length);
assert.equal(CHARACTER_OPTIONS.hair.length,15);
for(const kind of ['walk','run']){
 for(const joint of ['Spine','Head','LeftArm','RightForeArm']){
  const a=capturedMotion(kind,joint,0),b=capturedMotion(kind,joint,1);
  assert.deepEqual(a,b);
  for(let i=0;i<33;i++)assert.ok(capturedMotion(kind,joint,i/32).every(v=>Number.isFinite(v)&&Math.abs(v)<=.5));
  assert.ok(capturedMotion(kind,joint,.25).some((v,i)=>Math.abs(v-a[i])>.001),'non-static captured motion');
 }
}
console.log('Character detail: 48 neutral-default morphs, 15 hair choices, bounded captured locomotion channels verified');

import {cameraClearance} from '../apps/web/src/features/avatar/world.camera.ts';
const obstacle={minX:-1,maxX:1,minZ:2,maxZ:3};
assert.equal(cameraClearance(0,0,0,-4,[obstacle]),1);
assert.equal(cameraClearance(0,0,4,0,[obstacle]),1);
assert.ok(cameraClearance(0,0,0,5,[obstacle])<.4);
assert.ok(cameraClearance(0,0,0,5,[obstacle])>.2);
assert.equal(cameraClearance(0,0,0,5,[]),1);
const legacyV18=normalizeLook({outfit:'formal',shoes:'boots',skin:'deep'});
assert.equal(legacyV18.outfit,'formal');assert.equal(legacyV18.shoes,'boots');assert.equal(legacyV18.wristwear,'none');assert.equal(legacyV18.stance,'relaxed');
assert.equal(CHARACTER_OPTIONS.outfit.length,8);assert.equal(CHARACTER_OPTIONS.shoes.length,6);
console.log('V19: camera obstacle clearance and backward-compatible wardrobe options verified');

import {hdRecipe,HD_CLIPS,morphs} from '../apps/web/src/features/avatar/avatar.hd.recipe.ts';
import {ELITE_COLLECTIONS,eliteWardrobe} from '../apps/web/src/features/avatar/avatar.elite.catalog.ts';
assert.equal(Object.keys(ELITE_COLLECTIONS).length,5);
for(const collection of Object.keys(ELITE_COLLECTIONS)){
 const r=hdRecipe('boy',{collection,eliteJewelry:'silver',identityMode:'phantom'},'athletic');
 assert.ok(r.params);assert.deepEqual(r.params.accessories,['watch_silver']);
 assert.ok(eliteWardrobe(collection).top);assert.equal(r.params.outfit,'none');
}
assert.equal(normalizeLook({}).identityMode,'human');assert.equal(normalizeLook({}).eliteJewelry,'collection');
assert.equal(HD_CLIPS.length,21);assert.ok(hdRecipe('boy',{collection:'heritage-crown',wristwear:'gold-cuff'},'athletic').params);assert.ok(!hdRecipe('boy',{stance:'alert'},'athletic').params);
for(const gender of ['boy','girl'])for(const key of SCULPT_FIELDS){for(const value of ['-60','60']){const r=hdRecipe(gender,{collection:'emerald-legacy',[key]:value},'athletic');assert.ok(r.params,key+' must remain HD compatible');const baseline=hdRecipe(gender,{collection:'emerald-legacy'},'athletic');assert.notEqual(r.params.modifiers[morphs[key]],baseline.params.modifiers[morphs[key]],key+' must alter its mesh target');assert.equal(normalizeLook({[key]:value})[key],value);}}
console.log('V32: every facial and body control changes an HD modifier in both body types; legacy defaults preserved');
console.log('V23: five fitted collection recipes, jewelry overrides, compatibility and legacy defaults verified');

import {normalizeRoutine} from '../apps/web/src/features/avatar/avatar.motion.design.ts';
import {designerWardrobe} from '../apps/web/src/features/avatar/avatar.elite.catalog.ts';
assert.deepEqual(normalizeRoutine(['wave','bad','groove',7,'bow']),['wave','groove','bow']);
assert.equal(normalizeRoutine(Array(20).fill('wave')).length,12);
assert.deepEqual(normalizeRoutine({clip:'wave'}),[]);
const designer=normalizeLook({designerCut:'street',designerPalette:'burgundy',designerAccent:'copper',designerFootwear:'boots',evolution:'celestial'});
const designed=designerWardrobe(designer);
assert.equal(designed.shoes,'combat_boots');
assert.equal(designed.garmentStyles.oversized_tee.color,'#64263b');
assert.equal(designed.garmentStyles.oversized_tee.color2,'#ae6949');
assert.equal(eliteWardrobe('emerald-legacy').garmentStyles.oversized_tee.color,'#153d2c');
const evolved=hdRecipe('boy',designer,'athletic');
assert.ok(evolved.params);
assert.equal(evolved.params.modifiers['eyes/eye-scale'],.28);
assert.equal(normalizeLook({}).designerCut,'collection');
assert.equal(normalizeLook({}).evolution,'none');
console.log('V24: custom fitted recipes, preserved collection source, evolution and personal choreography bounds verified');

import {normalizeTimeline} from '../apps/web/src/features/avatar/avatar.motion.design.ts';
import {aegisGeometry,crownGeometry,originalWearables} from '../apps/web/src/features/avatar/avatar.original.wearables.ts';
assert.deepEqual(normalizeTimeline(undefined,['wave','bow']),[{clip:'wave',speed:1,blend:.2},{clip:'bow',speed:1,blend:.2}]);
assert.deepEqual(normalizeTimeline([{clip:'wave',speed:9,blend:-1},{clip:'bad'},'groove']),[{clip:'wave',speed:1.5,blend:.05},{clip:'groove',speed:1,blend:.2}]);
assert.equal(normalizeTimeline(Array(15).fill('bow')).length,12);
for(const g of [aegisGeometry(),crownGeometry()]){assert.ok(g.getAttribute('position').count>100);assert.ok([...g.getAttribute('normal').array].every(Number.isFinite));g.dispose();}
const artRoot=new THREE.Group(),chestBone=new THREE.Bone();chestBone.name='Spine2';chestBone.position.y=1.2;artRoot.add(chestBone);const art=originalWearables(artRoot,new Set([chestBone]),1.78,{signature:'gold-crown',wings:'celestial-aegis'});assert.ok(art.width>2);assert.equal(chestBone.children.length,2);art.tick(.05);art.dispose();assert.equal(chestBone.children.length,0);
assert.equal(normalizeLook({}).signature,'none');assert.equal(normalizeLook({}).wings,'none');
console.log('V25: original geometry, torso attachment/disposal and bounded timeline verified');

import {regaliaGeometry,regaliaTextile} from '../apps/web/src/features/avatar/avatar.original.wearables.ts';
import {nextRenderScale,studioRenderExtent} from '../apps/web/src/features/avatar/avatar.render.budget.ts';
const armor=regaliaGeometry();assert.equal(armor.getAttribute('uv').count,armor.getAttribute('position').count);assert.ok(armor.index.count>3000);assert.ok([...armor.getAttribute('normal').array].every(Number.isFinite));armor.dispose();
const textile=regaliaTextile('emerald');assert.equal(textile.length,128*128*4);assert.notDeepEqual(textile,regaliaTextile('obsidian'));assert.deepEqual(textile,regaliaTextile('emerald'));
assert.equal(normalizeLook({}).regalia,'none');
assert.equal(nextRenderScale(1,50,31,true),.9);assert.equal(nextRenderScale(.65,60,31,true),.65);assert.equal(nextRenderScale(.8,30,31,true),.86);assert.equal(nextRenderScale(.8,60,3,true),.8);assert.equal(nextRenderScale(NaN,50,1,true),1);assert.equal(studioRenderExtent(0,800,2,1080,1,900000),null);for(const [w,h] of [[390,844],[430,430],[1920,1080],[2560,1440]]){const ext=studioRenderExtent(w,h,2,1080,1,900000);assert.ok(ext.width*ext.height<=900000);assert.ok(Math.max(ext.width,ext.height)<=1080);assert.ok(Math.abs(ext.width/ext.height-w/h)<.01);}
console.log('V26: Regalia geometry, UVs, deterministic original textile and render budget verified');

import {atlasShoeGeometry,mantleGeometry,animateMantle} from '../apps/web/src/features/avatar/avatar.atlas.art.ts';
for(const mesh of [atlasShoeGeometry(),mantleGeometry()]){assert.ok(mesh.index.count>900);assert.ok([...mesh.getAttribute('normal').array].every(Number.isFinite));assert.equal(mesh.getAttribute('uv').count,mesh.getAttribute('position').count);mesh.dispose();}
const cape=mantleGeometry(),rest=new Float32Array(cape.getAttribute('position').array);animateMantle(cape,rest,1);assert.notDeepEqual([...cape.getAttribute('position').array],[...rest]);assert.ok([...cape.getAttribute('normal').array].every(Number.isFinite));cape.dispose();
assert.equal(normalizeLook({}).mantle,'none');
console.log('V27: original footwear mesh, mantle geometry and bounded cloth animation verified');

import {energeticClip,studioFrameInterval} from '../apps/web/src/features/avatar/avatar.energy.motion.ts';
const axis=new THREE.Vector3(1,0,0);
const swing=(name)=>new THREE.QuaternionKeyframeTrack(name+'.quaternion',[0,.5,1],[...new THREE.Quaternion().toArray(),...new THREE.Quaternion().setFromAxisAngle(axis,.6).toArray(),...new THREE.Quaternion().toArray()]);
const energeticSource=new THREE.AnimationClip('test',1,[swing('LeftArm'),swing('Head'),swing('LeftUpLeg'),swing('LeftFoot'),new THREE.VectorKeyframeTrack('Hips.position',[0,1],[0,1,0,0,1,0])]);
const walkEnergy=energeticClip(energeticSource,'run',[]),jumpEnergy=energeticClip(energeticSource,'jump',[]);
for(const i of [0,1])assert.notDeepEqual([...walkEnergy.tracks[i].values],[...energeticSource.tracks[i].values]);
for(const i of [2,3,4])assert.deepEqual([...walkEnergy.tracks[i].values],[...energeticSource.tracks[i].values]);
assert.notDeepEqual([...jumpEnergy.tracks[2].values],[...energeticSource.tracks[2].values]);
assert.deepEqual([...jumpEnergy.tracks[3].values],[...energeticSource.tracks[3].values]);
for(const track of walkEnergy.tracks.slice(0,4)){for(let i=0;i<track.values.length;i+=4)near(new THREE.Quaternion().fromArray(track.values,i).length(),1);assert.deepEqual([...track.values.slice(0,4)],[...track.values.slice(-4)]);}
assert.equal(studioFrameInterval(true,8,'auto'),32);assert.equal(studioFrameInterval(true,30,'auto'),48);assert.equal(studioFrameInterval(false,30,'detail'),16);
console.log('V33: upper-body motion, expressive legs, protected locomotion and foot tracks, normalized quaternions, bounded phone cadence');

const signatureWing=aegisGeometry();const wingColors=signatureWing.getAttribute('color');assert.equal(wingColors.count,signatureWing.getAttribute('position').count);assert.equal(wingColors.count,1320);assert.ok(wingColors.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert.ok(signatureWing.index.count/3<2700);assert.ok(new Set(wingColors.array).size>20);signatureWing.dispose();
console.log('V1: original sculpted Aegis ridge, bounded feather topology, original vertex finish and deterministic textile verified');

const sovereign=mantleGeometry(),sovereignRest=new Float32Array(sovereign.getAttribute('position').array),sovereignPosition=sovereign.getAttribute('position');assert.equal(sovereignPosition.count,837);assert.equal(sovereign.getAttribute('color').count,837);assert.ok(sovereign.getAttribute('color').array.every(v=>v>=0&&v<=1&&Number.isFinite(v)));assert.equal(sovereign.index.count/3,1560);const bound=sovereign.boundingSphere.clone();for(const time of [0,.7,2,9,90]){animateMantle(sovereign,sovereignRest,time);for(let i=0;i<sovereignPosition.count;i++){assert.ok(Math.abs(sovereignPosition.getZ(i)-sovereignRest[i*3+2])<=.050);assert.ok(bound.containsPoint(new THREE.Vector3().fromBufferAttribute(sovereignPosition,i)));if(i<31)near(sovereignPosition.getZ(i),sovereignRest[i*3+2]);}assert.ok(sovereign.getAttribute('normal').array.every(Number.isFinite));}sovereign.dispose();console.log('V1 Sovereign mantle: original tailoring, fixed shoulder anchors, bounded cloth motion and matching export colors');

import {REALISM_PROFILES,BODY_REGIONS,FACE_REGIONS,bodyPreset,resetSculpt} from '../apps/web/src/features/avatar/avatar.sculpt.profiles.ts';
const allRegionFields=[...BODY_REGIONS,...FACE_REGIONS].flatMap(g=>g.fields);assert.equal(allRegionFields.length,48);assert.deepEqual([...allRegionFields].sort(),[...SCULPT_FIELDS].sort());
for(const gender of ['boy','girl']){const modes=REALISM_PROFILES.map(p=>hdRecipe(gender,{identityMode:p.key,collection:'emerald-legacy',upperArm:'60'},'heroic'));assert.ok(modes.every(m=>m.params));assert.notDeepEqual(modes[0].params.modifiers,modes[1].params.modifiers);assert.notDeepEqual(modes[0].params.modifiers,modes[2].params.modifiers);for(const m of modes)near(m.params.modifiers[morphs.upperArm],.39);}
const sculptBase=normalizeLook({eyeSize:'60',collection:'onyx-executive',upperArm:'40',identityMode:'phantom'});const powered=bodyPreset(sculptBase,'power');assert.equal(powered.look.eyeSize,'60');assert.equal(powered.look.collection,'onyx-executive');assert.equal(powered.look.identityMode,'phantom');assert.equal(powered.look.upperArm,'80');assert.equal(powered.build,'heroic');assert.equal(resetSculpt(powered.look,['upperArm']).upperArm,'0');assert.equal(resetSculpt(powered.look,['upperArm']).eyeSize,'60');console.log('V1: three distinct realism recipes, 48 regional controls, non-destructive body presets and reset verified');

import {skinMicroSurface,skinFinishRoughness,applyNaturalSkin} from '../apps/web/src/features/avatar/avatar.skin.surface.ts';
const poreA=skinMicroSurface(),poreB=skinMicroSurface();assert.deepEqual(poreA.image.data,poreB.image.data);assert.equal(poreA.image.data.length,128*128*4);assert.ok(poreA.generateMipmaps&&poreA.wrapS===THREE.RepeatWrapping);assert.ok(new Set(poreA.image.data.filter((_,i)=>i%4===0)).size>30);assert.ok(poreA.image.data.every((v,i)=>i%4===0?v>=65&&v<=180:i%4===1?v>=202&&v<=250:v===255));
const skinMaterial=new THREE.MeshStandardMaterial({map:poreA,normalMap:poreB,roughness:.5,metalness:.4});applyNaturalSkin(skinMaterial,'matte',true,false,true,()=>poreA);assert.equal(skinMaterial.roughness,.76);assert.equal(skinMaterial.normalMap,poreB);assert.equal(skinMaterial.bumpMap,null);assert.equal(skinMaterial.roughnessMap,poreA);assert.equal(skinMaterial.metalness,0);assert.ok(skinFinishRoughness('matte',true,false)>skinFinishRoughness('soft-glow',true,false));
const safeSkin=new THREE.MeshStandardMaterial({map:poreA});applyNaturalSkin(safeSkin,'natural',true,false,false,()=>{throw Error('safe phone must not allocate detail map');});assert.equal(safeSkin.bumpMap,null);assert.equal(safeSkin.roughnessMap,null);applyNaturalSkin(safeSkin,'natural',true,false,true,()=>poreA);assert.equal(safeSkin.bumpMap,poreA);assert.equal(safeSkin.roughnessMap,poreA);skinMaterial.dispose();safeSkin.dispose();poreA.dispose();poreB.dispose();console.log('V1 skin realism: deterministic pores, preserved authored normals, material finish ownership and mobile detail budget verified');

const humanMotion=energeticClip(energeticSource,'run',[],'human'),cinemaMotion=energeticClip(energeticSource,'run',[],'cinematic'),fantasyMotion=energeticClip(energeticSource,'run',[],'phantom');
function motionDelta(clip){let sum=0;for(const i of [0,1]){const keys=clip.tracks[i].values,original=energeticSource.tracks[i].values;for(let j=0;j<keys.length;j+=4)sum+=new THREE.Quaternion().fromArray(keys,j).normalize().angleTo(new THREE.Quaternion().fromArray(original,j).normalize());}return sum;}
assert.ok(motionDelta(humanMotion)>0&&motionDelta(humanMotion)<motionDelta(cinemaMotion)&&motionDelta(cinemaMotion)<motionDelta(fantasyMotion));for(const clip of [humanMotion,cinemaMotion,fantasyMotion])for(const i of [2,3,4])assert.deepEqual([...clip.tracks[i].values],[...energeticSource.tracks[i].values]);console.log('V1 realistic movement: natural human and cinematic upper-body emphasis separated from fantasy while preserving captured root and foot contacts');

import {createExpressionControl} from '../apps/web/src/features/avatar/avatar.expression.control.ts';
import {naturalHairMaterial} from '../apps/web/src/features/avatar/avatar.skin.surface.ts';
const expressionOwner=createExpressionControl('neutral');assert.ok(expressionOwner.automatic('neutral',.25));expressionOwner.select('smile',.42);assert.equal(expressionOwner.automatic('focused'),false);let expressionCapture;expressionOwner.apply((value,strength)=>{expressionCapture={value,strength};});assert.deepEqual(expressionCapture,{value:'smile',strength:.42});expressionOwner.release();assert.ok(expressionOwner.automatic('focused',.6));assert.deepEqual(expressionOwner.selected(),{value:'focused',strength:.6,manual:false});expressionOwner.select('smile',NaN);assert.equal(expressionOwner.selected().strength,1);
const authoredHair=new THREE.MeshStandardMaterial({color:0x402820,transparent:true,alphaTest:.35,metalness:.5});const oldHairColor=authoredHair.color.getHex();naturalHairMaterial(authoredHair,'hair');assert.equal(authoredHair.color.getHex(),oldHairColor);assert.equal(authoredHair.alphaTest,.35);assert.equal(authoredHair.transparent,true);assert.equal(authoredHair.metalness,0);assert.equal(authoredHair.roughness,.64);naturalHairMaterial(authoredHair,'facial');assert.equal(authoredHair.roughness,.78);authoredHair.dispose();console.log('V1 facial realism: manual expression ownership across refits, automatic mood isolation and authored hair surface preserved');

import {fitTorsoPoints,clothFollow} from '../apps/web/src/features/avatar/avatar.wearable.fit.ts';
const torsoCloud=(width,depth)=>Array.from({length:240},(_,i)=>{const theta=i/240*Math.PI*2;return new THREE.Vector3(Math.cos(theta)*width/2,1.30,Math.sin(theta)*depth);});
const narrowFit=fitTorsoPoints(torsoCloud(.30,.12),1.78),wideFit=fitTorsoPoints(torsoCloud(.44,.17),1.78);assert.ok(wideFit.width>narrowFit.width&&wideFit.front>narrowFit.front&&wideFit.back<narrowFit.back);assert.ok(wideFit.width<=1.28&&wideFit.samples===240);assert.deepEqual(fitTorsoPoints([],1.78),{width:1,front:0,back:0,samples:0});assert.ok(clothFollow(0,.3,.033)>0);let followLag=.03;for(let i=0;i<100;i++)followLag=clothFollow(followLag,0,.033);assert.ok(followLag<.0001);const movingCloth=mantleGeometry(),movingRest=new Float32Array(movingCloth.getAttribute('position').array),movingPosition=movingCloth.getAttribute('position');animateMantle(movingCloth,movingRest,1,.03);for(let i=0;i<movingPosition.count;i++){assert.ok(Math.abs(movingPosition.getZ(i)-movingRest[i*3+2])<=.050);assert.ok(movingCloth.boundingSphere.containsPoint(new THREE.Vector3().fromBufferAttribute(movingPosition,i)));if(i<31)near(movingPosition.getZ(i),movingRest[i*3+2]);}movingCloth.dispose();console.log('V1 wearable realism: measured torso width and depth, bounded fit fallback, motion-responsive cloth lag and fixed shoulder anchors');

import {surfaceRole,fabricFinish,hairStrandNormal} from '../apps/web/src/features/avatar/avatar.material.roles.ts';
import {naturalMotionFade} from '../apps/web/src/features/avatar/avatar.energy.motion.ts';
for(const name of ['young_african_male','old_caucasian_male_detailed','middleage_cauasian_male','young_asian_female'])assert.equal(surfaceRole(name),'skin');for(const name of ['short02','afro01','mhair01black','bob01','ponytail01','braid01'])assert.equal(surfaceRole(name),'hair');assert.equal(surfaceRole('bodyMaterial','eyelashes01'),'face-detail');for(const name of ['Eye_brown','Eye_brownlight','Eyeblue','eyegreen'])assert.equal(surfaceRole(name),'eye');assert.equal(surfaceRole('male_elegantsuit01'),'tailoring');assert.equal(surfaceRole('baggy_jeans'),'denim');assert.equal(surfaceRole('oversized_tee'),'knit');assert.equal(surfaceRole('techwear_jacket'),'techwear');assert.equal(surfaceRole('FedoraMaterial'),'unknown');assert.ok(fabricFinish('denim').roughness>fabricFinish('techwear').roughness);const strand=hairStrandNormal();assert.equal(strand.image.width,128);assert.equal(strand.image.height,128);assert.equal(strand.image.data.length,128*128*4);assert.ok(strand.image.data.every((v,i)=>i%4!==3||v===255));assert.ok(new Set(strand.image.data.filter((_,i)=>i%4===0)).size>10);strand.dispose();
assert.equal(normalizeLook({upperArm:'35'}).upperArm,'35');assert.equal(normalizeLook({upperArm:'34'}).upperArm,'0');const precise=hdRecipe('boy',{upperArm:'35',hair:'bob-classic'},'athletic');assert.equal(precise.params.hair,'bob01');near(precise.params.modifiers[morphs.upperArm],.2275);const heavy=bodyPreset({},'heavyweight'),runner=bodyPreset({},'runner');assert.equal(heavy.look.weight,'heavy');assert.equal(runner.look.weight,'slim');assert.equal(hdRecipe('boy',heavy.look,heavy.build).params.weight,.72);assert.equal(hdRecipe('boy',runner.look,runner.build).params.weight,.28);assert.equal(naturalMotionFade('walk','run',.18),.28);assert.equal(naturalMotionFade('run','idle',0),0);assert.equal(naturalMotionFade('idle','walk',.18),.22);assert.equal(naturalMotionFade('walk','run',NaN),0);console.log('V1 coordinated realism: catalog-bound skin/hair/fabric, finer anatomical morphs, true body-preset weights, original strand relief and gait transition timing');

import {meridianCuffGeometry,wristBone,cuffFit,CUFF_STYLES} from '../apps/web/src/features/avatar/avatar.cuff.art.ts';
for(const style of CUFF_STYLES){const g=meridianCuffGeometry(style);assert.equal(g.attributes.position.count,528);assert.equal(g.index.count/3,1056);assert.ok(g.attributes.normal.array.every(Number.isFinite));assert.ok(g.attributes.color.array.every(v=>Number.isFinite(v)&&v>=0&&v<=1));const edges=new Map();for(let i=0;i<g.index.count;i+=3){const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);for(const [u,v] of [[a,b],[b,c],[c,a]]){const key=[Math.min(u,v),Math.max(u,v)].join(':');edges.set(key,(edges.get(key)??0)+1);}}assert.ok([...edges.values()].every(n=>n===2),'closed cuff topology');g.dispose();}
const wristRoot=new THREE.Group(),wChest=new THREE.Bone(),wElbow=new THREE.Bone(),wHand=new THREE.Bone(),finger=new THREE.Bone();wChest.name='Spine2';wElbow.name='lowerarm_l';wHand.name='hand_l';finger.name='index_l';wChest.position.y=1.2;wElbow.position.set(.28,0,0);wHand.position.set(.24,0,0);finger.position.x=.08;wristRoot.add(wChest);wChest.add(wElbow);wElbow.add(wHand);wHand.add(finger);const wBones=new Set([wChest,wElbow,wHand,finger]);assert.equal(wristBone(wBones,'left'),wHand);assert.ok(cuffFit(1.78,'80').radial>cuffFit(1.78,'-80').radial);const cuffs=originalWearables(wristRoot,wBones,1.78,{signature:'none',wings:'none',wristwear:'gold-cuff',forearm:'60'});assert.equal(wHand.children.length,1);assert.equal(wElbow.children.length,2);const cuffAnchor=wElbow.children.find(x=>x!==wHand);const oldPos=cuffAnchor.getWorldPosition(new THREE.Vector3());wHand.rotation.z=.5;wristRoot.updateMatrixWorld(true);assert.ok(cuffAnchor.getWorldPosition(new THREE.Vector3()).distanceTo(oldPos)<1e-6,'forearm cuff must not follow hand flex');wElbow.rotation.z=.7;wristRoot.updateMatrixWorld(true);assert.ok(cuffAnchor.getWorldPosition(new THREE.Vector3()).distanceTo(oldPos)>.05);cuffs.tick(.033);cuffs.dispose();assert.equal(wHand.children.length,1);assert.equal(wElbow.children.length,1);console.log('V1 original Meridian wristwear: 1056 closed triangles, three finishes, anatomy scale, skeletal movement and cleanup verified');

import {sculptSurfaceGeometry} from '../apps/web/src/features/avatar/avatar.sculpt.surface.ts';
for(const role of ['hair','denim','tailoring']){const shape=new THREE.SphereGeometry(.2,24,16);const before=shape.attributes.position.array.slice(),normals=shape.attributes.normal.array.slice(),idx=shape.index.array.slice(),uv=shape.attributes.uv.array.slice();assert.equal(sculptSurfaceGeometry(shape,role,false),0);assert.ok(sculptSurfaceGeometry(shape,role,true)>100);assert.notDeepEqual(shape.attributes.position.array,before);assert.deepEqual(shape.attributes.normal.array,normals);assert.deepEqual(shape.index.array,idx);assert.deepEqual(shape.attributes.uv.array,uv);for(let i=0;i<before.length;i+=3)assert.ok(Math.hypot(...[0,1,2].map(k=>shape.attributes.position.array[i+k]-before[i+k]))<=.005);shape.dispose();}const noMorph=new THREE.SphereGeometry(.2,16,16);noMorph.morphAttributes.position=[noMorph.attributes.position.clone()];assert.equal(sculptSurfaceGeometry(noMorph,'hair',true),0);assert.equal(sculptSurfaceGeometry(noMorph,'skin',true),0);noMorph.dispose();for(const key of ['abdominalTone','hipDepth','neckDepth']){assert.equal(normalizeLook({})[key],'0');assert.equal(hdRecipe('boy',{[key]:'40'},'athletic').params.modifiers[morphs[key]],.26);}console.log('V1 mesh sculpt: three verified body morphs, bounded original hair and fabric rest-shape relief, unchanged topology, UVs and authored normals');

import {originalForm,secondarySurface,secondaryResponse,secondaryEligible} from '../apps/web/src/features/avatar/avatar.original.forms.ts';
const waveMesh=new THREE.SphereGeometry(.16,32,24),sovereignMesh=waveMesh.clone(),waveRest=waveMesh.attributes.position.array.slice();assert.ok(originalForm(waveMesh,'wave-crop')>100);assert.ok(originalForm(sovereignMesh,'sovereign')>100);assert.notDeepEqual(waveMesh.attributes.position.array,sovereignMesh.attributes.position.array);for(let i=0;i<waveRest.length;i+=3)assert.ok(Math.hypot(...[0,1,2].map(k=>waveMesh.attributes.position.array[i+k]-waveRest[i+k]))<=.011);const restWave=waveMesh.attributes.position.array.slice(),driver=secondarySurface(waveMesh,'hair');assert.ok(driver);driver.apply(1);assert.notDeepEqual(waveMesh.attributes.position.array,restWave);driver.apply(0);assert.deepEqual(waveMesh.attributes.position.array,restWave);let response=secondaryResponse(0,.15,.033);assert.ok(response>0&&response<=1);for(let i=0;i<80;i++)response=secondaryResponse(response,0,.033);assert.ok(Math.abs(response)<.0001);assert.equal(secondaryEligible('hair','wave-crop'),false);assert.equal(secondaryEligible('hair','long'),true);assert.equal(secondaryEligible('skin','long'),false);waveMesh.dispose();sovereignMesh.dispose();const originalLook=normalizeLook({hair:'wave-crop',designerCut:'sovereign'}),originalRecipe=hdRecipe('boy',originalLook,'athletic');assert.equal(originalRecipe.params.hair,'short01');assert.equal(originalRecipe.params.garmentStyles.techwear_jacket.color,'#183d32');assert.equal(originalRecipe.params.garmentStyles.techwear_jacket.color2,'#c6a05b');console.log('V1 original fitted forms: Wave Crop and Sovereign cut, bounded secondary hair/fabric motion and rest recovery');

import {captureMotionWeights,beginMotionBlend,tickMotionBlend,clearMotionBlend} from '../apps/web/src/features/avatar/avatar.motion.blend.ts';
const motionRig=new THREE.Group(),motionMixer=new THREE.AnimationMixer(motionRig),motionOwner={actions:new Map()};for(const [name,x] of [['idle',0],['walk',1],['run',2],['wave',3]]){const clip=new THREE.AnimationClip(name,1,[new THREE.VectorKeyframeTrack('.position',[0,1],[x,0,0,x,0,0])]);motionOwner.actions.set(name,motionMixer.clipAction(clip));}const [idleBlend,walkBlend,runBlend,waveBlend]=motionOwner.actions.values();idleBlend.play();motionMixer.update(0);const switchBlend=(next,seconds)=>{const entries=captureMotionWeights(motionOwner);next.reset().play();beginMotionBlend(motionOwner,next,entries,seconds);motionMixer.update(0);};switchBlend(walkBlend,.28);for(let i=0;i<2;i++){tickMotionBlend(motionOwner,.05);motionMixer.update(.05);}const blendedX=motionRig.position.x;switchBlend(runBlend,.28);near(motionRig.position.x,blendedX,1e-6);tickMotionBlend(motionOwner,.05);motionMixer.update(.05);const secondX=motionRig.position.x;switchBlend(waveBlend,.22);near(motionRig.position.x,secondX,1e-6);for(let i=0;i<6;i++){tickMotionBlend(motionOwner,.05);motionMixer.update(.05);near([...motionOwner.actions.values()].reduce((sum,a)=>sum+(a.isScheduled()?a.getEffectiveWeight():0),0),1,1e-6);}assert.equal([...motionOwner.actions.values()].filter(a=>a.isScheduled()).length,1);near(motionRig.position.x,3);clearMotionBlend(motionOwner);motionMixer.stopAllAction();console.log('V1 interrupted motion blend: real mixer preserves pose, normalized weights and retires previous clips');

import {formSelection,cloneFormGeometry} from '../apps/web/src/features/avatar/avatar.original.forms.ts';
const mergedForm=new THREE.SphereGeometry(.16,32,24);mergedForm.clearGroups();mergedForm.addGroup(0,mergedForm.index.count/2,0);mergedForm.addGroup(mergedForm.index.count/2,mergedForm.index.count/2,1);mergedForm.morphTargetsRelative=true;mergedForm.morphAttributes.position=[new THREE.Float32BufferAttribute(new Float32Array(mergedForm.attributes.position.count*3),3)];const selectedForm=formSelection(mergedForm,[0],2),protectedForm=new Set(formSelection(mergedForm,[1],2)),beforeMerged=mergedForm.attributes.position.array.slice(),clonedForm=cloneFormGeometry(mergedForm);assert.ok(selectedForm.length>24);assert.ok(selectedForm.every(i=>!protectedForm.has(i)));assert.equal(clonedForm.morphAttributes.position[0],mergedForm.morphAttributes.position[0]);assert.ok(originalForm(clonedForm,'wave-crop',selectedForm)>0);for(const i of protectedForm)for(let k=0;k<3;k++)assert.equal(clonedForm.attributes.position.array[i*3+k],beforeMerged[i*3+k]);assert.deepEqual(mergedForm.attributes.position.array,beforeMerged);clonedForm.dispose();mergedForm.dispose();console.log('V1 material-group sculpt: selected vertices only, relative morph buffers shared, untouched protected geometry');

const mixedMotionGeo=new THREE.SphereGeometry(.2,32,24);mixedMotionGeo.clearGroups();mixedMotionGeo.addGroup(0,mixedMotionGeo.index.count/2,0);mixedMotionGeo.addGroup(mixedMotionGeo.index.count/2,mixedMotionGeo.index.count/2,1);mixedMotionGeo.morphTargetsRelative=true;mixedMotionGeo.morphAttributes.position=[new THREE.Float32BufferAttribute(new Float32Array(mixedMotionGeo.attributes.position.count*3),3)];const groupRest=mixedMotionGeo.attributes.position.array.slice(),hairGroup=formSelection(mixedMotionGeo,[0],2),fabricGroup=formSelection(mixedMotionGeo,[1],2),groupHair=secondarySurface(mixedMotionGeo,'hair',hairGroup),groupFabric=secondarySurface(mixedMotionGeo,'fabric',fabricGroup);assert.ok(groupHair&&groupFabric);groupHair.apply(.8);assert.notDeepEqual(mixedMotionGeo.attributes.position.array,groupRest);for(const i of fabricGroup)for(let k=0;k<3;k++)assert.equal(mixedMotionGeo.attributes.position.array[i*3+k],groupRest[i*3+k]);const hairActive=mixedMotionGeo.attributes.position.array.slice();groupFabric.apply(-.6);for(const i of hairGroup)for(let k=0;k<3;k++)assert.equal(mixedMotionGeo.attributes.position.array[i*3+k],hairActive[i*3+k]);groupHair.apply(0);groupFabric.apply(0);assert.deepEqual(mixedMotionGeo.attributes.position.array,groupRest);mixedMotionGeo.dispose();console.log('V1 independent merged hair and fabric motion: protected vertices, relative morphs and exact rest recovery');

import {sculptLimbRelief} from '../apps/web/src/features/avatar/avatar.anatomy.relief.ts';
const limbGeo=new THREE.CylinderGeometry(.045,.045,.35,24,20,true);limbGeo.translate(0,.175,0);const limbCount=limbGeo.attributes.position.count,limbIndices=new Uint16Array(limbCount*4),limbWeights=new Float32Array(limbCount*4);for(let i=0;i<limbCount;i++){limbIndices[i*4]=2;limbWeights[i*4]=1;}limbGeo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(limbIndices,4));limbGeo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(limbWeights,4));limbGeo.morphTargetsRelative=true;limbGeo.morphAttributes.position=[new THREE.Float32BufferAttribute(new Float32Array(limbCount*3),3)];const originalLimb=limbGeo.attributes.position.array.slice(),limbSelection=Array.from({length:limbCount},(_,i)=>i),limbSegment={joint:2,start:new THREE.Vector3(),end:new THREE.Vector3(0,.35,0),strength:1};assert.equal(sculptLimbRelief(limbGeo,limbSelection,[{...limbSegment,strength:0}]),0);assert.deepEqual(limbGeo.attributes.position.array,originalLimb);assert.ok(sculptLimbRelief(limbGeo,limbSelection,[limbSegment])>100);for(let i=0;i<limbCount;i++){const k=i*3,d=Math.hypot(limbGeo.attributes.position.array[k]-originalLimb[k],limbGeo.attributes.position.array[k+1]-originalLimb[k+1],limbGeo.attributes.position.array[k+2]-originalLimb[k+2]);assert.ok(d<=.00281);if(originalLimb[k+1]<.35*.18||originalLimb[k+1]>.35*.82)assert.equal(d,0);}assert.deepEqual(limbGeo.attributes.skinIndex.array,limbIndices);assert.deepEqual(limbGeo.attributes.skinWeight.array,limbWeights);limbGeo.attributes.position.array.set(originalLimb);assert.ok(sculptLimbRelief(limbGeo,limbSelection,[{...limbSegment,strength:-1}])>100);for(let i=0;i<limbCount;i++){const k=i*3;assert.ok(Math.hypot(limbGeo.attributes.position.array[k],limbGeo.attributes.position.array[k+2])<=Math.hypot(originalLimb[k],originalLimb[k+2])+1e-7);}limbGeo.dispose();console.log('V1 original anatomy relief: muscle-belly geometry follows bone influence, protected joints and unchanged skin weights');

const portraitFields=["templeVolume","browDepth","eyelidVolume","underEyeVolume","noseCurve","noseOffset","mouthOffset","cupidsBow","innerCheek","chinHeight"];for(const gender of ['boy','girl'])for(const key of portraitFields){const base=hdRecipe(gender,{},'athletic').params,plus=hdRecipe(gender,{[key]:'40'},'athletic').params,minus=hdRecipe(gender,{[key]:'-40'},'athletic').params;near(plus.modifiers[morphs[key]],.26);near(minus.modifiers[morphs[key]],-.26);assert.equal(base.modifiers[morphs[key]],undefined);assert.equal(normalizeLook({})[key],'0');}assert.equal(surfaceRole('Mouth'),'oral');assert.equal(surfaceRole('Teeth'),'oral');assert.equal(surfaceRole('Tongue'),'oral');assert.equal(surfaceRole('Eye_brown'),'eye');console.log('V1 portrait anatomy: ten neutral-default facial targets, signed asymmetry controls and independent oral materials');

import {refinePhoneSkin} from '../apps/web/src/features/avatar/avatar.mobile.refine.ts';
const densitySource=new THREE.SphereGeometry(.12,24,16),densityN=densitySource.attributes.position.count;const densityJ=new Uint16Array(densityN*4),densityW=new Float32Array(densityN*4);for(let i=0;i<densityN;i++){densityJ[i*4]=1;densityW[i*4]=1;}densitySource.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(densityJ,4));densitySource.setAttribute('skinWeight',new THREE.Float32BufferAttribute(densityW,4));densitySource.morphTargetsRelative=true;densitySource.morphAttributes.position=[new THREE.Float32BufferAttribute(new Float32Array(densityN*3).fill(.001),3)];densitySource.clearGroups();densitySource.addGroup(0,densitySource.index.count/2,0);densitySource.addGroup(densitySource.index.count/2,densitySource.index.count/2,1);const densityBefore=densitySource.attributes.position.array.slice();const refinedDensity=refinePhoneSkin(densitySource,[0],2,1,120,80);assert.ok(refinedDensity&&refinedDensity.addedTriangles>0&&refinedDensity.addedTriangles<=120);assert.equal(refinedDensity.geometry.index.count-densitySource.index.count,refinedDensity.addedTriangles*3);assert.deepEqual(refinedDensity.geometry.attributes.position.array.slice(0,densityBefore.length),densityBefore);assert.deepEqual(densitySource.attributes.position.array,densityBefore);assert.deepEqual(Array.from(refinedDensity.geometry.index.array.slice(refinedDensity.geometry.groups[1].start)),Array.from(densitySource.index.array.slice(densitySource.groups[1].start)));assert.equal(refinedDensity.geometry.morphAttributes.position[0].count,refinedDensity.geometry.attributes.position.count);for(let i=densityN;i<refinedDensity.geometry.attributes.position.count;i++)near(refinedDensity.geometry.attributes.skinWeight.getX(i),1);assert.equal(refinePhoneSkin(densitySource,[0],2,1,0,80),null);assert.ok(refinedDensity.geometry.index.array instanceof Uint16Array);assert.equal(refinePhoneSkin(densitySource,[0],2,2,120,80,20*1024*1024,'portrait'),null);const portraitDensity=refinePhoneSkin(densitySource,[0],2,1,120,80,20*1024*1024,'portrait');assert.ok(portraitDensity?.headTriangles>0);assert.equal(portraitDensity.headTriangles,portraitDensity.addedTriangles);portraitDensity.geometry.dispose();refinedDensity.geometry.dispose();densitySource.dispose();console.log('V1 curvature refinement: budgeted added skin triangles, untouched neighboring indices and interpolated relative facial morphs');

import {reducePhoneWardrobe,mobileGarmentMaterial} from '../apps/web/src/features/avatar/avatar.mobile.wardrobe.ts';
const clothGeo=new THREE.PlaneGeometry(.2,.2,32,32),clothN=clothGeo.attributes.position.count,clothJ=new Uint16Array(clothN*4),clothW=new Float32Array(clothN*4);for(let i=0;i<clothN;i++)clothW[i*4]=1;clothGeo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(clothJ,4));clothGeo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(clothW,4));const oldCloth=clothGeo.index.count;const reducedCloth=reducePhoneWardrobe(clothGeo,[0],1,200);assert.ok(reducedCloth&&reducedCloth.removedTriangles>0&&reducedCloth.removedTriangles<=200);assert.equal(reducedCloth.geometry.index.count,oldCloth-reducedCloth.removedTriangles*3);assert.equal(reducedCloth.geometry.attributes.position,clothGeo.attributes.position);assert.equal(reducedCloth.geometry.attributes.skinWeight,clothGeo.attributes.skinWeight);assert.equal(clothGeo.index.count,oldCloth);assert.equal(mobileGarmentMaterial('young_african_male'),false);assert.equal(mobileGarmentMaterial('baggy_jeans'),true);reducedCloth.geometry.dispose();clothGeo.dispose();console.log('V1 phone garment reduction: bounded interior edge collapse, protected vertex data, unchanged source');

// Invalid garment indices must fail without modifying the source.
const invalidWardrobe=new THREE.PlaneGeometry(.2,.2,4,4),invalidN=invalidWardrobe.attributes.position.count;invalidWardrobe.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(invalidN*4),4));invalidWardrobe.setAttribute('skinWeight',new THREE.Float32BufferAttribute(new Float32Array(invalidN*4),4));invalidWardrobe.index.setX(0,invalidN+1);assert.equal(reducePhoneWardrobe(invalidWardrobe,[0],1,10),null);invalidWardrobe.dispose();console.log('V1 garment malformed index rejection verified');

import {readGlb as readHumanGlb,toFloat as humanFloat} from '../apps/web/src/features/avatar/vendor/humanforge/glb.ts';
import {multiplyHex as humanTint} from '../apps/web/src/features/avatar/vendor/humanforge/catalog.ts';
assert.throws(()=>readHumanGlb(new ArrayBuffer(8)),/Truncated GLB/);assert.deepEqual(Array.from(humanFloat({array:new Uint8Array([0,255]),itemSize:1,normalized:true})),[0,1]);assert.equal(humanTint('#ffffff','#1b1b1f'),'#1b1b1f');console.log('V1 HumanForge binary and tint input checks verified');

// Named jewelry can enter conservative reduction; anatomy and face remain excluded.
assert.ok(mobileGarmentMaterial('watch_gold'));assert.ok(mobileGarmentMaterial('cuban_chain'));assert.equal(mobileGarmentMaterial('bodyMaterial','short_beard'),false);assert.equal(mobileGarmentMaterial('metal','earrings'),false);

import {thinBeardIndices} from '../apps/web/src/features/avatar/avatar.groom.lod.ts';
const groomPositions=[],groomIndices=[];for(let i=0;i<100;i++){const x=(i%10)*.0002,y=Math.floor(i/10)*.0002,o=groomPositions.length/3;groomPositions.push(x,y,0,x+.0001,y,0,x,y+.0001,0,x+.0001,y+.0001,0);groomIndices.push(o,o+1,o+2,o+2,o+1,o+3);}const groomPos=new THREE.Float32BufferAttribute(groomPositions,3),groomResult=thinBeardIndices(groomPos,groomIndices,50);assert.ok(groomResult&&groomResult.removedTriangles>0);assert.equal(groomResult.indices.length%6,0);assert.equal(thinBeardIndices(groomPos,[9999,0,1],1),null);assert.equal(groomIndices.length,600);console.log('V1 grooming LOD: independent clusters, deterministic bounded retention, untouched source');

import {hasMotionBlend} from '../apps/web/src/features/avatar/avatar.motion.blend.ts';
assert.equal(hasMotionBlend({actions:new Map()}),false);

import {streetLampLens} from '../apps/web/src/features/avatar/avatar.visual.assets.ts';
for(const mobile of [true,false])for(const rear of [true,false]){const left=streetLampLens(rear,-1,mobile),right=streetLampLens(rear,1,mobile);assert.equal(left.index.count,right.index.count);assert.ok(right.index.count/3<=100);assert.ok(right.attributes.position.array.every(Number.isFinite));assert.ok(right.attributes.normal.array.every(Number.isFinite));assert.ok(Math.abs(left.boundingBox.min.x+right.boundingBox.max.x)<1e-6);assert.ok(Math.abs(left.boundingBox.max.x+right.boundingBox.min.x)<1e-6);left.dispose();right.dispose();}console.log('Original vehicle lens geometry: mirrored swept front/rear signatures, finite normals and bounded mobile triangles');

for(const side of [-1,1]){const g=streetLampLens(false,side,true),p=g.attributes.position,ix=g.index;let signedVolume=0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();for(let i=0;i<ix.count;i+=3){a.fromBufferAttribute(p,ix.getX(i));b.fromBufferAttribute(p,ix.getX(i+1));c.fromBufferAttribute(p,ix.getX(i+2));signedVolume+=a.dot(b.cross(c))/6;}assert.ok(signedVolume>0,'Lens must have outward-facing winding');g.dispose();}

import {deviceGraphicsPolicy} from '../apps/web/src/features/avatar/avatar.device.policy.ts';
assert.equal(deviceGraphicsPolicy({mobile:true,memory:2,cores:8}).constrained,true);assert.equal(deviceGraphicsPolicy({mobile:true,cores:4}).preferLowMesh,true);assert.equal(deviceGraphicsPolicy({mobile:true,saveData:true}).initialEdge,480);assert.equal(deviceGraphicsPolicy({mobile:true}).constrained,false);assert.equal(deviceGraphicsPolicy({mobile:false,memory:2,cores:2}).constrained,false);assert.equal(deviceGraphicsPolicy({mobile:true,memory:8,cores:8}).enhancedPixels,900000);console.log('Adaptive hardware budget: constrained phones, data saver, unknown device and capable device verified.');

import {sculptPortraitRelief} from '../apps/web/src/features/avatar/avatar.portrait.relief.ts';
const portraitGeo=new THREE.SphereGeometry(.13,48,32);portraitGeo.scale(.8,1.1,.9);const pc=portraitGeo.attributes.position.count,pi=new Uint16Array(pc*4),pw=new Float32Array(pc*4);for(let i=0;i<pc;i++){pi[i*4]=3;pw[i*4]=1;}portraitGeo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(pi,4));portraitGeo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(pw,4));portraitGeo.morphTargetsRelative=true;portraitGeo.morphAttributes.position=[new THREE.Float32BufferAttribute(new Float32Array(pc*3),3)];const oldPortrait=portraitGeo.attributes.position.array.slice(),selection=Array.from({length:pc},(_,i)=>i).filter(i=>i%17!==0);const pr=sculptPortraitRelief(portraitGeo,selection,3);assert.ok(pr.changed>20&&pr.maxDisplacement<=.0014);assert.deepEqual(portraitGeo.attributes.skinWeight.array,pw);for(let i=0;i<pc;i++)if(i%17===0||Math.abs(oldPortrait[i*3])<.025||oldPortrait[i*3+2]<0)for(let k=0;k<3;k++)assert.equal(portraitGeo.attributes.position.array[i*3+k],oldPortrait[i*3+k]);assert.ok(portraitGeo.morphAttributes.position[0].array.every(x=>x===0));portraitGeo.dispose();console.log('Portrait contour: bounded rest-surface geometry, protected center/back/material boundary, untouched skin and morph weights.');

import {designerTextileNormal} from '../apps/web/src/features/avatar/avatar.material.roles.ts';
const textileVariants=['denim','knit','tailoring','techwear','fabric'].map(designerTextileNormal);for(const map of textileVariants){assert.equal(map.image.data.length,128*128*4);assert.ok(map.image.data.every((v,i)=>i%4!==3||v===255));}for(let i=0;i<textileVariants.length;i++)for(let j=i+1;j<textileVariants.length;j++)assert.notDeepEqual(textileVariants[i].image.data,textileVariants[j].image.data);textileVariants.forEach(t=>t.dispose());console.log('Original designer textile maps: five distinct deterministic bounded tangent-normal surfaces.');

import {authoredPerformance} from '../apps/web/src/features/avatar/avatar.performance.motion.ts';
{const axis=new THREE.Vector3(1,0,0),make=(angle)=>new THREE.QuaternionKeyframeTrack('upperarm_l.quaternion',[0,1],[0,0,0,1,...new THREE.Quaternion().setFromAxisAngle(axis,angle).toArray()]);const foot=new THREE.QuaternionKeyframeTrack('foot_l.quaternion',[0,1],[0,0,0,1,0,0,0,1]);const base=new THREE.AnimationClip('idle',1,[make(.1),foot]),cueA=new THREE.AnimationClip('bow',1,[make(.8),foot]),cueB=new THREE.AnimationClip('cheer',1,[make(-.7),foot]);const transform=authoredPerformance(base,cueA,cueB,'transformation'),guard=authoredPerformance(base,cueA,cueB,'combat');assert.equal(transform.name,'transformation');assert.deepEqual(transform.tracks[1].values,foot.values);assert.deepEqual(guard.tracks[1].values,foot.values);assert.notDeepEqual(transform.tracks[0].values,guard.tracks[0].values);assert.ok(transform.tracks[0].values.length===33*4);for(let i=0;i<33;i++)assert.ok(Math.abs(new THREE.Quaternion().fromArray(transform.tracks[0].values,i*4).length()-1)<1e-5);console.log('Original performance choreography: distinct guard and transformation poses, normalized rotations and protected foot tracks.');}

import {boundedMotion,dampedTravel,advanceJump,radialInput} from '../apps/web/src/features/avatar/avatar.locomotion.ts';
{assert.equal(boundedMotion('invalid',8,2,16),8);assert.equal(boundedMotion(null,8,2,16),8);assert.equal(boundedMotion(100,8,2,16),16);assert.equal(radialInput(.05,.05).magnitude,0);assert.ok(Math.abs(radialInput(1,1).magnitude-1)<1e-9);const travel=(fps)=>{let v=0,x=0;for(let i=0;i<fps;i++){const s=dampedTravel(v,2.2,12,1/fps);v=s.velocity;x+=s.travel;}return x;};assert.ok(Math.abs(travel(30)-travel(120))<1e-8);const jump=(fps)=>{let y=0,v=6.8,peak=0;for(let i=0;i<fps*2;i++){const s=advanceJump(y,v,18,1/fps);y=s.height;v=s.velocity;peak=Math.max(peak,y);if(s.grounded)return {peak,time:(i+1)/fps};}throw Error('jump failed to land');};assert.ok(Math.abs(jump(30).peak-jump(120).peak)<.005);assert.ok(Math.abs(jump(30).time-jump(120).time)<.04);console.log('Locomotion integration: equal travel at 30/120 Hz, bounded jump and input, malformed profile recovery.');}

{const rig=new THREE.Group(),mixer=new THREE.AnimationMixer(rig),walk=mixer.clipAction(new THREE.AnimationClip('walk',1.2,[new THREE.VectorKeyframeTrack('.position',[0,1.2],[0,0,0,0,0,0])])),run=mixer.clipAction(new THREE.AnimationClip('run',.8,[new THREE.VectorKeyframeTrack('.position',[0,.8],[0,0,0,0,0,0])])),owner={actions:new Map([['walk',walk],['run',run]])};walk.play();walk.time=.36;const entries=captureMotionWeights(owner);run.play();run.time=.24;beginMotionBlend(owner,run,entries,.28,new Set([walk,run]));run.setEffectiveTimeScale(1.35);for(let i=0;i<4;i++){tickMotionBlend(owner,.05);mixer.update(.05);near(walk.time/1.2,run.time/.8,1e-6);}assert.ok(walk.isScheduled());tickMotionBlend(owner,.075);mixer.update(.075);tickMotionBlend(owner,.01);mixer.update(.01);assert.ok(!walk.isScheduled());assert.ok(run.isScheduled());console.log('Gait synchronization: unequal clip durations retain matched normalized phase speed during crossfade.');}

import {chooseWorldMotion} from '../apps/web/src/features/avatar/avatar.locomotion.ts';
assert.equal(chooseWorldMotion(false,2,0,false,1.5,'power'),'jump');assert.equal(chooseWorldMotion(true,2,0,false,1.5,'idle'),'power');assert.equal(chooseWorldMotion(true,2,1,false,1.5,'power'),'walk');assert.equal(chooseWorldMotion(true,0,.15,false,1.5,'idle'),'idle');assert.equal(chooseWorldMotion(true,0,.15,false,1.5,'walk'),'walk');assert.equal(chooseWorldMotion(true,0,2.2,true,1.5,'walk'),'run');assert.equal(chooseWorldMotion(true,0,1.9,true,1.5,'run'),'run');assert.equal(chooseWorldMotion(true,0,1.9,true,1.5,'walk'),'walk');console.log('World motion priority: jumping overrides posing, walking cancels pose, gait hysteresis and stationary deadzone verified.');

import {sweepWorld} from '../apps/web/src/features/avatar/world.collision.ts';
{const b={minX:-10,maxX:10,minZ:-10,maxZ:10},wall={minX:1,maxX:1.03,minZ:-2,maxZ:2};const hit=sweepWorld(0,0,5,0,b,[wall]);near(hit[0],.72);near(hit[1],0);const slide=sweepWorld(0,0,5,1,b,[wall]);near(slide[0],.72);near(slide[1],1);near(sweepWorld(2,0,-5,0,b,[wall])[0],1.31);assert.deepEqual(sweepWorld(0,0,20,20,b,[]),[10,10]);assert.deepEqual(sweepWorld(0,0,NaN,2,b,[wall]),[0,0]);assert.ok(sweepWorld(1.01,0,-2,0,b,[wall])[0]<1.01);console.log('Swept world collision: thin-wall crossing blocked in both directions, slide, bounds and overlap escape verified.');}

import {createFootContact} from '../apps/web/src/features/avatar/avatar.foot.contact.ts';
{const rig=new THREE.Group(),hip=new THREE.Bone(),thigh=new THREE.Bone(),shin=new THREE.Bone(),foot=new THREE.Bone();thigh.name='thigh_l';shin.name='calf_l';foot.name='foot_l';rig.add(hip);hip.add(thigh);thigh.add(shin);shin.add(foot);hip.position.y=.88;shin.position.y=-.42;foot.position.y=-.42;thigh.rotation.x=.23;shin.rotation.x=-.46;rig.updateMatrixWorld(true);const contact=createFootContact(rig);assert.equal(contact.chains,1);hip.position.y-=.025;rig.updateMatrixWorld(true);const before=foot.getWorldPosition(new THREE.Vector3()).y,original=thigh.quaternion.clone(),result=contact.apply(true);assert.equal(result.corrected,1);assert.ok(foot.getWorldPosition(new THREE.Vector3()).y>before);assert.ok(result.improvement<=.055);contact.restore();assert.ok(thigh.quaternion.angleTo(original)<1e-6);near(foot.getWorldPosition(new THREE.Vector3()).y,before,1e-6);assert.equal(contact.apply(false).corrected,0);console.log('Ground contact CCD fixture: bounded ankle correction, original pose restoration and airborne bypass.');}

import {parkedVehicleBounds,vehicleLampLevels} from '../apps/web/src/features/avatar/world.vehicle.contact.ts';
{const car=parkedVehicleBounds(-4.9,-17,0),turned=parkedVehicleBounds(0,0,Math.PI/2);near(car.maxX-car.minX,1.92);near(car.maxZ-car.minZ,3.8);near(turned.maxX-turned.minX,3.8);near(turned.maxZ-turned.minZ,1.92);const hit=sweepWorld(0,-17,-6,0,{minX:-6,maxX:6,minZ:-80,maxZ:6},[car]);near(hit[0],car.maxX+.28);assert.ok(vehicleLampLevels(.18).head>vehicleLampLevels(1).head);assert.ok(vehicleLampLevels(.18).tail>vehicleLampLevels(1).tail);assert.deepEqual(vehicleLampLevels(NaN),vehicleLampLevels(1));console.log('Living City parked vehicle collider and shared day/night lens response verified.');}

import {createTransitionFx,transitionBudget} from '../apps/web/src/features/avatar/avatar.transition.fx.ts';
{assert.equal(transitionBudget(true,true),24);assert.equal(transitionBudget(true,false),72);assert.equal(transitionBudget(false,false),160);const fx=createTransitionFx(true,true);assert.equal(fx.start('transform',0x65dba6,1.8,true),false);assert.equal(fx.start('transform',0x65dba6,1.8),true);assert.equal(fx.group.children[1].visible,false);for(let i=0;i<20;i++)fx.tick(.075);assert.equal(fx.active,false);assert.equal(fx.group.visible,false);fx.dispose();assert.equal(fx.start('power',0xffffff,1.8),false);console.log('Cinematic transition FX: bounded particle tiers, reduced-motion bypass, finite duration and cleanup verified.');}

import {createStudioCameraMotion,angleDelta} from '../apps/web/src/features/avatar/avatar.camera.motion.ts';
{const camera=new THREE.PerspectiveCamera(34,.7,.08,30),motion=createStudioCameraMotion(camera),full={angle:0,distance:3.8,targetY:.95,elevation:0,fov:34,zoom:1},portrait={angle:0,distance:1.5,targetY:1.6,elevation:0,fov:24,zoom:1};motion.set(full,true);const start=camera.position.clone();motion.set(portrait);motion.tick(.05);assert.ok(camera.position.z<start.z&&camera.position.z>portrait.distance);assert.ok(camera.fov<34&&camera.fov>24);const mid=camera.position.clone();motion.set({...full,angle:-.2});assert.ok(camera.position.distanceTo(mid)<1e-8);for(let i=0;i<30;i++)motion.tick(.05);assert.equal(motion.active,false);near(camera.fov,34);near(camera.position.z,Math.cos(-.2)*3.8);assert.ok(Math.abs(angleDelta(3.13,-3.13))<.03);motion.set(portrait);motion.tick(0,true);near(camera.position.z,1.5);assert.equal(motion.active,false);assert.equal(motion.set({...full,distance:NaN}),false);console.log('Studio camera: smooth interrupted lens and framing transitions, shortest orbit arc, reduced-motion snap and finite bounds verified.');}

import {smoothWorldHeading,clearWorldView} from '../apps/web/src/features/avatar/world.camera.ts';
{const heading=smoothWorldHeading(0,Math.PI/2,.05);assert.ok(heading>0&&heading<Math.PI/2);assert.ok(Math.abs(smoothWorldHeading(3.13,-3.13,.05)-3.13)<.03);near(smoothWorldHeading(0,Math.PI/2,.05,true),Math.PI/2);const wall={minX:-.4,maxX:.4,minZ:1,maxZ:1.2};const clear=clearWorldView(0,0,0,4,[wall]);assert.ok(clear[1]<.88);assert.deepEqual(clearWorldView(0,0,4,0,[wall]),[4,0]);console.log('World camera: shortest-arc turn with aligned movement heading, interpolated ray obstacle clearance, reduced motion verified.');}

import {createMobileWorldPacer} from '../apps/web/src/features/avatar/avatar.quality.v31.ts';
const pacer=createMobileWorldPacer(640,800);
let pacing;
for(let i=1;i<=16;i++)pacing=pacer.update(i*50,28,45);
assert.deepEqual(pacing,{edge:560,interval:32});
for(let i=17;i<=37;i++)pacing=pacer.update(i*50,28,45);
assert.deepEqual(pacing,{edge:480,interval:48});
for(let i=38;i<=127;i++)pacing=pacer.update(i*50,10,50);
assert.deepEqual(pacing,{edge:480,interval:32});
for(let i=128;i<=217;i++)pacing=pacer.update(i*40+1400,10,33);
assert.deepEqual(pacing,{edge:528,interval:32});
console.log('Mobile world pacing: resolution steps down before cadence, then cadence recovers first.');

import {livedIdle} from '../apps/web/src/features/avatar/avatar.lived-idle.ts';
const stationary=joint=>new THREE.QuaternionKeyframeTrack(joint+'.quaternion',[0,1],[0,0,0,1,0,0,0,1]);
const standing=new THREE.AnimationClip('idle',1,[stationary('Head'),stationary('Spine2'),stationary('LeftClavicle'),stationary('LeftFoot'),stationary('RightHand'),new THREE.VectorKeyframeTrack('Hips.position',[0,1],[0,1,0,0,1,0])]);
const posed=livedIdle(standing,[],'relaxed');
for(const [i,t] of posed.tracks.entries()){
 if(i<3){
  assert.ok(t.times.length>16);
  assert.notDeepEqual([...t.values.slice(0,4)],[...t.values.slice(24,28)]);
  assert.deepEqual([...t.values.slice(0,4)],[...t.values.slice(-4)]);
  for(let k=0;k<t.values.length;k+=4){const q=new THREE.Quaternion().fromArray(t.values,k);near(q.length(),1);assert.ok(q.angleTo(new THREE.Quaternion())<.15);}
 }else assert.deepEqual([...t.values],[...standing.tracks[i].values]);
}
assert.deepEqual([...standing.tracks[0].times],[0,1]);
console.log('Directed avatar idle: seamless upper-body variation; fingers, feet and root unchanged.');

import {directStudioGait} from '../apps/web/src/features/avatar/avatar.studio.gait.ts';
{
 const rig=new THREE.Group(),bones=new Map();
 const joint=(name,parent,x,y,z)=>{const b=new THREE.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);bones.set(name,b);return b;};
 const hips=joint('Hips',rig,0,1,0),spine=joint('Spine2',hips,0,.3,0);
 joint('Head',spine,0,.35,0);
 for(const [side,sign] of [['Left',1],['Right',-1]]){
  const shoulder=joint(side+'Shoulder',spine,sign*.12,.18,0),arm=joint(side+'Arm',shoulder,sign*.09,0,0);
  const fore=joint(side+'ForeArm',arm,sign*.1,-.24,0),hand=joint(side+'Hand',fore,sign*.1,-.24,.12);
  const leg=joint(side+'UpLeg',hips,sign*.1,0,0),knee=joint(side+'Leg',leg,0,-.43,0);
  joint(side+'Foot',knee,0,-.45,0);
  for(const [finger,x,y,z] of [['Thumb',.01,0,.05],['Index',.04,-.05,.10],['Middle',.052,-.06,.082],['Ring',.063,-.067,.060],['Pinky',.068,-.075,.035]]){
   let parent=joint(side+'Hand'+finger+'1',hand,sign*x,y,z);
   for(let n=2;n<=4;n++)parent=joint(side+'Hand'+finger+n,parent,.003*sign,-.024,.02);
  }
 }
 rig.updateMatrixWorld(true);
 const axis=new THREE.Vector3(1,0,0);
 const times=[0,.25,.5,.75,1],pos=new THREE.VectorKeyframeTrack('Hips.position',[0,1],[0,1,0,0,1,0]);
 const plain=new THREE.AnimationClip('walk',1,[...Array.from(bones.keys(),name=>{
  const leg=name.endsWith('UpLeg'),sign=name.startsWith('Left')?1:-1;
  return new THREE.QuaternionKeyframeTrack(name+'.quaternion',times,times.flatMap(t=>new THREE.Quaternion().setFromAxisAngle(axis,leg?sign*.38*Math.sin(2*Math.PI*(t===1?0:t)):0).toArray()));
 }),pos]);
 const fitted=directStudioGait(plain,bones.values(),'walk');assert.notEqual(fitted,plain);
 const lookup=(clip,name)=>clip.tracks.find(t=>t.name===name+'.quaternion');
 const at=(track,i)=>new THREE.Quaternion().fromArray(track.values,i*4);
 for(const [original,edited] of plain.tracks.map((t,i)=>[t,fitted.tracks[i]])){
  if(/Hips|UpLeg|^LeftLeg|^RightLeg|Foot/.test(original.name)){assert.deepEqual(edited.values,original.values);assert.deepEqual(edited.times,original.times);}
  else{
   assert.ok(edited.validate());assert.ok(at(edited,0).angleTo(at(edited,edited.times.length-1))<.001);
   for(let i=0;i<edited.times.length;i++){const q=at(edited,i);assert.ok(Math.abs(q.length()-1)<.0001);assert.ok(q.angleTo(new THREE.Quaternion())<=.291);}
  }
 }
 const left=lookup(fitted,'LeftArm'),right=lookup(fitted,'RightArm');
 assert.ok(at(left,7).x*at(right,7).x<-.001,'arms must counter-swing');
 assert.ok(at(left,7).x*at(left,22).x<-.001,'arm swing must reverse with stride');
 for(const name of ['Spine2','LeftHand','RightHand','LeftHandIndex2','RightHandPinky2']){
  const original=lookup(plain,name),edited=lookup(fitted,name);assert.equal(original.times.length,times.length);assert.ok(edited.times.length>times.length);
  assert.ok(at(edited,7).angleTo(at(edited,22))>.01,name+' must move with cadence');
 }
 assert.equal(directStudioGait(plain,[],'walk'),plain);
 assert.equal(directStudioGait(plain,bones.values(),'wave'),plain);
 const idle=directStudioGait(plain,bones.values(),'idle');assert.notEqual(idle,plain);
 assert.deepEqual(lookup(idle,'LeftArm').values,lookup(plain,'LeftArm').values);
 for(const name of ['Spine2','Head','LeftShoulder','RightForeArm','LeftHand']){
  const track=lookup(idle,name);
  assert.ok(at(track,4).angleTo(at(track,19))>.01,name+' needs visible idle movement');
  assert.ok(at(track,0).angleTo(at(track,track.times.length-1))<.001,name+' idle loop must close');
 }
 for(const name of ['Hips','LeftUpLeg','RightLeg','LeftFoot','RightFoot'])assert.deepEqual(lookup(idle,name).values,lookup(plain,name).values);
 assert.deepEqual(idle.tracks.at(-1).values,pos.values);

 assert.ok(at(lookup(idle,'RightHandRing2'),0).angleTo(new THREE.Quaternion())>.08);
 console.log('Studio gait: opposing arms, torso counter-rotation, relaxed hands, normalized seam, untouched legs, and unmodified gesture clips.');
}

import {mixAndMatchWardrobe,WARDROBE_OPTIONS,STUDIO_LOOKS,studioLookPatch} from '../apps/web/src/features/avatar/avatar.wardrobe.builder.ts';
{
 const old={outfit:'formal',shoes:'boots',hair:'bob',skin:'brown',eyeSize:'25',eliteJewelry:'silver'};
 assert.equal(mixAndMatchWardrobe(old),null,'Older saved outfits must not become mixed');
 const personal={...old,wardrobeMode:'mix',fitTop:'silk-blouse',fitBottom:'pencil-skirt',fitShoes:'oxfords',fitColor:'wine',fitBottomColor:'slate',fitNeck:'pearls',fitEyewear:'aviators',fitWrist:'silver-watch',fitRing:'gold-ring'};
 for(const body of ['boy','girl']){
   const classic=hdRecipe(body,old,'lean').params;
   const mixed=hdRecipe(body,personal,'lean').params;
   assert.ok(classic&&mixed);
   assert.deepEqual(classic.accessories,['watch_silver']);
   assert.equal(mixed.outfit,'none');
   assert.equal(mixed.top,'silk_blouse');assert.equal(mixed.bottom,'pencil_skirt_midi');assert.equal(mixed.shoes,'oxfords');
   assert.equal(mixed.garmentStyles.silk_blouse.color,'#713246');
   assert.equal(mixed.garmentStyles.pencil_skirt_midi.color,'#506069');
   assert.deepEqual(mixed.accessories,['pearl_necklace','watch_silver','gold_ring','aviators']);
   for(const key of ['hair','modifiers','skin','skinTint','weight','height','faceShapes'])assert.deepEqual(mixed[key],classic[key]);
   assert.equal(hdRecipe(body,{...personal,wardrobeMode:'outfits'},'lean').params.outfit,classic.outfit);
   for(const fitTop of WARDROBE_OPTIONS.fitTop)for(const fitBottom of WARDROBE_OPTIONS.fitBottom)for(const fitShoes of WARDROBE_OPTIONS.fitShoes){
     const params=hdRecipe(body,{wardrobeMode:'mix',fitTop,fitBottom,fitShoes},'athletic').params;
     assert.ok(params?.top&&params.bottom&&params.shoes&&params.outfit==='none');
     assert.deepEqual(Object.keys(params.garmentStyles).sort(),[params.top,params.bottom].sort());
   }
 }
 const fallback=mixAndMatchWardrobe({wardrobeMode:'mix',fitTop:'__proto__',fitBottom:'toString',fitShoes:'unknown',fitEyewear:'constructor'});
 assert.equal(fallback.top,'oversized_tee');assert.equal(fallback.bottom,'baggy_jeans');assert.equal(fallback.shoes,'sneakers');assert.deepEqual(fallback.accessories,[]);
 console.log('Personal wardrobe: 147 base combinations per body type, independent color and accessories, stable face and body, and safe legacy defaults.');
}

import {clearFormalCuff} from '../apps/web/src/features/avatar/avatar.formal-cuff.ts';
{
 const g=new THREE.BufferGeometry();
 // Right and left calf, hem edge, knee edge, torso, unrelated mid-calf vertex.
 g.setAttribute('position',new THREE.Float32BufferAttribute([.17,.20,0,-.17,.20,0,.17,.09,0,.16,.40,0,0,1.1,0,.17,.20,.02],3));
 const uv=[.5,.1,.5,.2,.2,.1,.1,.2,.1,.3,.8,.8];
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(Array(6).fill([1,0,0,0]).flat(),4));
 g.setIndex([0,2,3,1,4,5]);g.addGroup(0,6,0);
 const before=Array.from(g.getAttribute('position').array);
 const limbs=[{ankle:new THREE.Vector3(.12,.08,0),knee:new THREE.Vector3(.12,.56,0)},{ankle:new THREE.Vector3(-.12,.08,0),knee:new THREE.Vector3(-.12,.56,0)}];
 assert.equal(clearFormalCuff(g,[0,1,2,3,4],limbs),2);
 const after=Array.from(g.getAttribute('position').array);
 assert.ok(after[0]>before[0]&&after[0]-before[0]<=.0061);
 assert.ok(after[3]<before[3]&&before[3]-after[3]<=.0061);
 assert.equal(after[1],before[1]);assert.equal(after[4],before[4]);assert.deepEqual(after.slice(6),before.slice(6));
 assert.deepEqual(Array.from(g.index.array),[0,2,3,1,4,5]);assert.deepEqual(Array.from(g.getAttribute('uv').array),Array.from(new Float32Array(uv)));
 assert.deepEqual(Array.from(g.getAttribute('skinWeight').array),Array(6).fill([1,0,0,0]).flat());
 assert.equal(clearFormalCuff(g,[0,100],limbs),0);
 assert.equal(clearFormalCuff(g,[0],limbs.slice(0,1)),0);
 g.dispose();
 console.log('Formal cuffs: limited mirrored clearance, unchanged hems, calf heights, skin weights, UVs, indices, and unaffected regions.');
}

{
 const base=normalizeLook({outfit:'formal',hair:'braids',eyeSize:'25',upperArm:'35',skin:'warm'});
 assert.equal(studioLookPatch('__proto__'),null);
 const fingerprints=new Set();
 for(const style of STUDIO_LOOKS){
   const patch=studioLookPatch(style.id),applied=normalizeLook({...base,...patch});
   for(const key of ['hair','eyeSize','upperArm','skin','outfit'])assert.equal(applied[key],base[key]);
   for(const [key,value] of Object.entries(patch))assert.equal(applied[key],value);
   fingerprints.add(JSON.stringify(mixAndMatchWardrobe(applied)));
   for(const frame of ['boy','girl']){
     const fit=hdRecipe(frame,applied,'lean').params;
     assert.ok(fit?.top&&fit.bottom&&fit.shoes);
   }
 }
 assert.equal(fingerprints.size,STUDIO_LOOKS.length);
 console.log('Studio Lookbook: four distinct fitted recipes; original profile, anatomy and legacy preset retained.');
}

import {cityGateFootprint} from '../apps/web/src/features/avatar/world.city-gates.ts';
{
 const city={bounds:{minX:-5.8,maxX:5.8,minZ:-78,maxZ:5.5}};
 for(const a of [{x:-2.6,z:-7},{x:2.6,z:-15},{x:0,z:-26},{x:0,z:-38}]){
   const f=cityGateFootprint(a);
   assert.equal(f.posts.length,2);
   assert.ok(f.posts.every(p=>p.minX>city.bounds.minX&&p.maxX<city.bounds.maxX));
   assert.deepEqual(sweepWorld(a.x,a.z+3,0,-6,city.bounds,f.posts),[a.x,a.z-3],'Gate opening is freely walkable');
   const x=(f.posts[0].minX+f.posts[0].maxX)/2;
   assert.ok(sweepWorld(x,a.z+3,0,-6,city.bounds,f.posts)[1]>f.z,'Solid pier blocks penetration');
 }
 console.log('City gateway footprint keeps four approach lanes open and solid piers bounded.');
}

import {cityGraphicsBudget,cityGraphicsMode,cityContactTexture} from '../apps/web/src/features/avatar/avatar.city.graphics.ts';
{
 assert.equal(cityGraphicsMode('7K'),'adaptive');
 assert.equal(cityGraphicsMode('sharper'),'sharper');
 const normal=cityGraphicsBudget('adaptive',true,false),fine=cityGraphicsBudget('sharper',true,false),low=cityGraphicsBudget('smooth',true,false);
 assert.equal(normal.initial,fine.initial);
 assert.ok(low.pixels<normal.pixels&&normal.pixels<fine.pixels);
 for(const mode of ['adaptive','sharper','smooth']){
  const constrained=cityGraphicsBudget(mode,true,true);
  assert.ok(constrained.edge<=640&&constrained.pixels<=300000);
 }
 const map=cityContactTexture();assert.equal(map.image.width,64);assert.equal(map.image.height,64);
 assert.equal(map.image.data[3],0);assert.ok(map.image.data[(32*64+32)*4+3]>30);
 map.dispose();
 console.log('City graphics: optional headroom, bounded mobile render extent and bounded contact shadow.');
}

import {cityBearing,cityMapPoint} from '../apps/web/src/features/avatar/world.city-wayfinder.ts';
const origin={x:0,z:0}, cityNorth={x:0,z:-20};
assert.equal(cityBearing(origin,cityNorth,0).bearing,'ahead');
assert.equal(cityBearing(origin,cityNorth,Math.PI/2).bearing,'right');
assert.equal(cityBearing(origin,cityNorth,-Math.PI/2).bearing,'left');
assert.equal(cityBearing(origin,cityNorth,Math.PI).bearing,'behind');
assert.equal(cityBearing(origin,cityNorth,Math.PI*2).bearing,'ahead');
assert.equal(cityBearing(origin,cityNorth,0).distance,20);
const mapBounds={minX:-6,maxX:6,minZ:-78,maxZ:6};
assert.deepEqual(cityMapPoint({x:-100,z:100},mapBounds),{x:12,y:10});
assert.deepEqual(cityMapPoint({x:100,z:-100},mapBounds),{x:188,y:44});
assert.ok(cityMapPoint(cityNorth,mapBounds).x>cityMapPoint(origin,mapBounds).x);
console.log('City wayfinder: heading wrap, avatar-relative direction, distance and map bounds passed.');

import {CITY_POWERS,FLIGHT_CEILING,createCityPowerController} from '../apps/web/src/features/avatar/world.city-powers.ts';
assert.equal(new Set(CITY_POWERS.map(power=>power.id)).size,8);
for(const power of CITY_POWERS){
 const control=createCityPowerController();
 assert.equal(control.start(power.id,false),false,'no activation in the air');
 assert.equal(control.start(power.id,true),true);
 assert.equal(control.start('earth',true),false,'no stacking');
 assert.equal(control.speed,power.id==='speed');
 assert.equal(control.flying,power.id==='flight');
 for(let frame=0;frame<700;frame++)control.tick(1/60);
 assert.equal(control.active,null,'bounded power duration');
}
for(const dt of [1/30,1/60,1/120]){
 const control=createCityPowerController();
 assert.ok(control.start('flight',true));
 let y=0;
 for(let time=0;time<2.1;time+=dt){control.tick(dt);y=control.vertical(y,dt);}
 near(y,FLIGHT_CEILING);
 control.end();assert.ok(control.landing);
 assert.equal(control.start('speed',true),false,'no boost during landing');
 for(let time=0;time<2;time+=dt){control.tick(dt);y=control.vertical(y,dt);}
 assert.equal(y,0);assert.equal(control.landing,false);
 assert.equal(control.start('speed',true),true,'can use another power after landing');
}
console.log('City powers: eight bounded profiles, no stacking, capped flight and smooth landing passed.');

import {deliveryNext,deliveryNear,deliverySession,DELIVERY_VENDOR} from '../apps/web/src/features/avatar/world.delivery.ts';
assert.equal(deliveryNext('idle','start','creative'),'idle');
assert.equal(deliveryNext('idle','start','city'),'pickup');
assert.equal(deliveryNext('pickup','collect','city',false),'pickup');
assert.equal(deliveryNext('pickup','collect','city',true),'carrying');
assert.equal(deliveryNext('carrying','deliver','creative',true),'carrying');
assert.equal(deliveryNext('carrying','enter','city',true),'arrived');
assert.equal(deliveryNext('arrived','deliver','city',true),'arrived');
assert.equal(deliveryNext('arrived','deliver','creative',true),'complete');
assert.equal(deliveryNext('complete','deliver','creative',true),'complete');
assert.equal(deliveryNext('carrying','cancel','city'),'idle');
assert.equal(deliveryNear({...DELIVERY_VENDOR,y:0,grounded:true},DELIVERY_VENDOR),true);
assert.equal(deliveryNear({...DELIVERY_VENDOR,y:2,grounded:false},DELIVERY_VENDOR),false);
const missionValues=new Map();
const missionStore={getItem:k=>missionValues.get(k)??null,setItem:(k,v)=>{missionValues.set(k,v);}};
assert.equal(deliverySession('one',missionStore).write('arrived'),true);
assert.equal(deliverySession('one',missionStore).read(),'arrived');
assert.equal(deliverySession('two',missionStore).read(),'idle');
assert.equal(deliverySession('one',{getItem(){throw Error('unavailable');},setItem(){}}).write('complete'),false);
console.log('Money Road Delivery: order, ground proximity, tab persistence, no double completion and account isolation passed.');

import {createRelayRun,RELAY_ROUTE,relayCrossed,relayBest,formatRelayTime} from '../apps/web/src/features/avatar/world.city-relay.ts';
const relayTest=createRelayRun();
const atRelay=(n,y=0,grounded=y===0)=>({...RELAY_ROUTE[n],y,grounded});
assert.equal(relayTest.arm(),true);
assert.equal(relayTest.tick(500,atRelay(1)),'none');
assert.equal(relayTest.tick(1000,atRelay(0,2,false)),'none');
assert.equal(relayTest.tick(1200,atRelay(0)),'started');
assert.equal(relayTest.tick(1500,atRelay(3)),'none');
assert.equal(relayTest.tick(2300,atRelay(1,3.35,false)),'checkpoint');
assert.equal(relayTest.tick(3300,atRelay(2)),'checkpoint');
assert.equal(relayTest.tick(4300,atRelay(3)),'checkpoint');
assert.equal(relayTest.tick(5400,atRelay(4,1.4,false)),'none');
assert.equal(relayTest.tick(5700,atRelay(4)),'finished');
assert.equal(relayTest.last,4500);
assert.equal(relayTest.active,false);
assert.equal(relayTest.tick(5900,atRelay(4)),'none');
assert.equal(formatRelayTime(64400),'1:04.4');
assert.equal(relayCrossed(2,{...atRelay(2),x:NaN}),false);
assert.equal(relayBest('one',missionStore).save(4500),4500);
assert.equal(relayBest('one',missionStore).save(6000),4500);
assert.equal(relayBest('one',missionStore).save(4100),4100);
assert.equal(relayBest('two',missionStore).read(),null);
assert.equal(relayTest.arm(),true);relayTest.tick(100,atRelay(0));assert.equal(relayTest.tick(302000,atRelay(1)),'expired');
console.log('Money Road Relay: ordered checkpoints, aerial crossing, grounded finish, bounded clock and isolated personal best passed.');
