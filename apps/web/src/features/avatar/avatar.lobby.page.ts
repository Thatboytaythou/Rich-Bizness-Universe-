import {renderScheduler} from '../../core/experience/render-scheduler';
import * as THREE from 'three';
import {foliageGeometry,streetVehicleBody,streetVehicleCabin,streetLampLens,STREET_WHEELS} from './avatar.visual.assets';
import {createCinematicSky,createGroundShade,glassGradient,updateSkyDaylight} from './avatar.cinematic.depth';
import {createMobileWorldPacer,smoothPlayback} from './avatar.quality.v31';
import {nextRenderScale} from './avatar.render.budget';
import {parkedVehicleBounds,vehicleLampLevels} from './world.vehicle.contact';
import {smoothWorldHeading,clearWorldView} from './world.camera';
import {createTransitionFx} from './avatar.transition.fx';
import {createFootContact} from './avatar.foot.contact';
import {boundedMotion,dampedTravel,advanceJump,radialInput,chooseWorldMotion} from './avatar.locomotion';
import {currentDeviceGraphicsPolicy} from './avatar.device.policy';
import {studioRenderExtent} from './avatar.render.budget';
import {createCharacterLightMap} from './avatar.light-map';
import { getAuthSnapshot } from '../../core/auth/auth-store';
import { supabase } from '../../core/supabase/client';
import {
  disposeSkinnedAvatar,
  loadSkinnedAvatar,
  qualityProfile,
  resolveAvatarModelUrl,
  setAvatarMotion,
  updateSkinnedAvatar,
  type AvatarGender,
  type AvatarMotion,
  type SkinnedAvatarRuntime
} from './avatar.skinned.runtime';
import { createTexturedAvatar } from './avatar.textured.runtime';
import {getExperience,resolveVisual,subscribeExperience,type Experience} from '../../core/experience/policy';
import {readCharacterIdentity,saveCharacterIdentity,savedCharacter,hasSavedOriginal} from './avatar.identity';
import {publishSectionUpdate} from '../../core/section-update/runtime';
import {lobbyClosetMarkup,mountLobbyCloset,lookTitle} from './avatar.lobby.closet';
import {DISTRICTS,resolveDistrict,districtHref} from './world.catalog';
import {createDistrictScene,moveWithinWorld,nearbyAction,cameraClearance} from './world.scene';
import {createWorldPresence} from './world.presence';
import {cityLobbyMarkup,mountCityLobby} from './world.city-lobby';
import {readResidence,saveResidence,defaultResidence,mountRecordingConsole,type Residence} from './world.services';
import {cityContactTexture,cityGraphicsBudget,cityGraphicsMarkup,cityGraphicsMode,type CityGraphicsMode} from './avatar.city.graphics';
import './avatar.lobby.css';
import './avatar.city.graphics.css';
import {cityWayfinderMarkup,mountCityWayfinder} from './world.city-wayfinder';
import './avatar.city-wayfinder.css';
import {cityPowerMarkup,createCityPowerController,mountCityPowerDeck} from './world.city-powers';
import {createCityPowerFx} from './world.city-power-fx';
import './avatar.city-powers.css';
import {createCityLocals} from './world.city-locals';
import {citySwipeYaw,mountCityLook,wrapCityYaw} from './world.city-look';
import './avatar.city-look.css';
import {deliveryCardMarkup,deliveryStageMarkup,mountDelivery} from './world.delivery';
import './avatar.city-delivery.css';
import {relayHUDMarkup,relayCardMarkup,mountCityRelay} from './world.city-relay';
import './avatar.city-relay.css';

type CleanupHost = Window & { __rbPageCleanup?: (() => void | Promise<void>) | null };
type Snapshot = {
  profile?: Record<string, any>;
  avatar?: Record<string, any>;
  loadout?: Record<string, any>;
  model?: Record<string, any>;
  controller?: Record<string, any>;
};

const OWNER = 'rich-bizness-avatar-lobby-v1';
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c] ?? c));

function disposeObject(root: THREE.Object3D): void {
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if((mesh as THREE.InstancedMesh).isInstancedMesh)(mesh as THREE.InstancedMesh).dispose();
    if(mesh.geometry)geometries.add(mesh.geometry);
    for (const material of (Array.isArray(mesh.material)?mesh.material:[mesh.material])){if(!material)continue;materials.add(material);for(const v of Object.values(material))if((v as THREE.Texture|undefined)?.isTexture)textures.add(v as THREE.Texture);}
  });textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());
}

function addStreetWorld(scene: THREE.Scene,signal:AbortSignal,mobile:boolean): THREE.Group {
  const world = new THREE.Group();
  world.name = 'rb-avatar-street';
  const sky=createCinematicSky();sky.name='rb-cinematic-sky';world.add(sky);
  const shadeMap=createGroundShade();const shades:THREE.Matrix4[]=[];const shadeDummy=new THREE.Object3D();shadeDummy.rotation.x=-Math.PI/2;
  const addShade=(x:number,y:number,z:number,w:number,l:number)=>{shadeDummy.position.set(x,y,z);shadeDummy.scale.set(w,l,1);shadeDummy.updateMatrix();shades.push(shadeDummy.matrix.clone());};
  // Original seamless asphalt surface, shared across the city instead of flat color.
  const surface=document.createElement('canvas');surface.width=surface.height=256;const ctx=surface.getContext('2d')!;ctx.fillStyle='#b5b5b5';ctx.fillRect(0,0,256,256);let seed=9137;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<7500;i++){const v=85+Math.floor(rand()*160);ctx.fillStyle='rgb('+v+','+v+','+v+')';ctx.fillRect(rand()*256,rand()*256,1+rand()*2,1+rand()*2);}const roadMap=new THREE.CanvasTexture(surface);roadMap.colorSpace=THREE.SRGBColorSpace;roadMap.wrapS=roadMap.wrapT=THREE.RepeatWrapping;roadMap.repeat.set(7,50);
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x777772, roughness: .9,map:roadMap });
  const sidewalk = new THREE.MeshStandardMaterial({ color: 0xa8b0ac, roughness: .9 });
  const curb = new THREE.MeshStandardMaterial({ color: 0xd1d6d2, roughness: .86 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf0cf52, roughness: .72 });
  const wallMats = [0x657c86, 0x8f7a61, 0x728078, 0x54616b].map((color) => new THREE.MeshStandardMaterial({ color, roughness: .82 }));
  const loadSurface=(name:string,repeatX:number,repeatY:number,srgb:boolean,apply:(texture:THREE.Texture)=>void)=>{new THREE.TextureLoader().load('/world-surfaces/'+name+'.jpg',texture=>{if(signal.aborted){texture.dispose();return;}texture.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeatX,repeatY);texture.anisotropy=mobile?1:4;apply(texture);},undefined,()=>{});};
  loadSurface('asphalt_02_diff',7,50,true,texture=>{const previous=asphalt.map;asphalt.map=texture;asphalt.color.setHex(0xb6b6b2);asphalt.needsUpdate=true;previous?.dispose();});
  if(!mobile)loadSurface('asphalt_02_nor',7,50,false,texture=>{asphalt.normalMap=texture;asphalt.normalScale.set(.45,.45);asphalt.needsUpdate=true;});
  loadSurface('concrete_wall_008_diff',2,10,true,texture=>{sidewalk.map=texture;sidewalk.color.setHex(0xc8c3b8);sidewalk.needsUpdate=true;curb.map=texture;curb.color.setHex(0xd2ccc0);curb.needsUpdate=true;});
  loadSurface('brick_wall_001_diff',3,5,true,texture=>{for(const mat of wallMats){mat.map=texture;mat.color.multiplyScalar(1.65);mat.needsUpdate=true;}});
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x263e4b, roughness: .24, metalness: .18, clearcoat: .65 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x252b2d, roughness: .48, metalness: .48 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe7a8 });
  // Warm practical lighting uses one instanced ground decal, not extra WebGL lights.
  const lampMap=createGroundShade();const lampPixels=lampMap.image.data as Uint8Array;
  for(let i=0;i<lampPixels.length;i+=4){lampPixels[i]=255;lampPixels[i+1]=212;lampPixels[i+2]=148;}
  lampMap.colorSpace=THREE.SRGBColorSpace;
  const lampPoolMat=new THREE.MeshBasicMaterial({map:lampMap,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.10});
  const carMats = [0x183d58, 0x692c31, 0x2f5e42].map((color) => new THREE.MeshPhysicalMaterial({ color, roughness: .4, metalness: .18, clearcoat: .28 }));
  const tire = new THREE.MeshStandardMaterial({ color: 0x0b0d0d, roughness: .9 });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 110), sidewalk);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -.08, -40);
  ground.receiveShadow = true;
  world.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(14, 100), asphalt);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -38);
  road.receiveShadow = true;
  world.add(road);

  for (const x of [-8.1, 8.1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(3.8, .16, 100), curb);
    walk.position.set(x, .08, -38);
    walk.receiveShadow = true;
    world.add(walk);
  }

  const laneDashes=new THREE.InstancedMesh(new THREE.BoxGeometry(.11,.025,2.4),stripeMat,20);const dashMatrix=new THREE.Matrix4();let dashIndex=0;
  for(const laneX of [-2.05,2.05])for(let z=-82;z<=-5;z+=8)laneDashes.setMatrixAt(dashIndex++,dashMatrix.makeTranslation(laneX,.018,z));
  laneDashes.instanceMatrix.needsUpdate=true;laneDashes.computeBoundingSphere();world.add(laneDashes);

  const blocks = [
    [-13.6, 8.6, 1.2, 5.4, 8.3], [13.3, 7.3, .5, 5.6, 7.8],
    [-13, 7, -12, 6, 4.5], [13, 8, -15, 5.5, 5],
    [-15, 10, -25, 7, 5.5], [15, 12, -29, 6, 6],
    [-14, 13, -42, 6.5, 6], [14, 9, -45, 5, 5],
    [-16, 15, -59, 7, 6.5], [16, 14, -62, 6, 6],
    [-14, 11, -76, 6, 5], [14, 16, -78, 7, 6]
  ] as const;
  const windows:THREE.Matrix4[]=[],frames:THREE.Matrix4[]=[],shopfronts:THREE.Matrix4[]=[],awnings:THREE.Matrix4[]=[],balconies:THREE.Matrix4[]=[],railings:THREE.Matrix4[]=[],piers:THREE.Matrix4[]=[],roofTrim:THREE.Matrix4[]=[],shopTrim:THREE.Matrix4[]=[];const dummy=new THREE.Object3D();const record=(arr:THREE.Matrix4[],x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();arr.push(dummy.matrix.clone());};
  blocks.forEach(([x, h, z, w, d], index) => {
    const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[index % wallMats.length]);
    building.position.set(x, h / 2, z);
    building.castShadow = true;
    building.receiveShadow = true;
    world.add(building);
    for(let y=3.15;y<h-.6;y+=1.35){for(let offset=-d/2+.65;offset<d/2-.35;offset+=1.1){const side=x+(x<0?w/2+.035:-w/2-.035);record(frames,side,y,z+offset,.13,.99,.91);record(windows,side+(x<0?.072:-.072),y,z+offset,.035,.86,.76);}}
    const face=x+(x<0?w/2:-w/2),out=x<0?1:-1;
    for(let offset=-d/2+.85;offset<d/2-.45;offset+=1.65){record(frames,face+out*.10,1.16,z+offset,.20,2.13,1.48);record(shopfronts,face+out*.22,1.16,z+offset,.055,1.89,1.24);}
    record(awnings,face+out*.39,2.45,z,.85,.16,d+.2);
    for(const dz of [-d/2+.16,d/2-.16])record(piers,face+out*.10,h*.5,z+dz,.25,h,.30);
    for(let y=3.15;y<h-.9;y+=2.7){record(frames,face+out*.08,y-.68,z,.20,.10,d+.12);if(index%2===0){record(balconies,face+out*.38,y-.53,z,.78,.13,d*.72);record(railings,face+out*.75,y-.08,z,.06,.78,d*.72);for(const dz of [-d*.35,d*.35])record(railings,face+out*.38,y-.08,z+dz,.72,.78,.055);}}
    // Front-facing windows and a recessed ground-floor shop row.
    for(let y=2.9;y<h-.5;y+=1.35)for(let offset=-w/2+.72;offset<w/2-.35;offset+=1.15){
      record(frames,x+offset,y,z+d/2+.055,.96,1.02,.13);
      record(windows,x+offset,y,z+d/2+.13,.79,.86,.04);
    }
    for(let offset=-w/2+.85;offset<w/2-.5;offset+=1.65){
      record(frames,x+offset,1.12,z+d/2+.08,1.46,2.12,.20);
      record(shopfronts,x+offset,1.12,z+d/2+.195,1.24,1.84,.06);
    }
    record(awnings,x,2.37,z+d/2+.35,w+.16,.13,.78);
    record(frames,x,h+.16,z,w+.25,.32,d+.25);
    record(roofTrim,x,h+.04,z+d/2+.16,w+.26,.048,.045);
    record(roofTrim,face+out*.157,h+.04,z,.045,.048,d+.17);
    record(shopTrim,x,2.24,z+d/2+.74,w-.3,.045,.055);
    record(shopTrim,face+out*.775,2.32,z,.055,.045,d-.16);
    addShade(x,.168,z+d/2+.8,w+1.1,2.8);
  });

  // Two instanced batches replace hundreds of individually submitted façade pieces.
  const batch=(mat:THREE.Material,items:THREE.Matrix4[])=>{const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),mat,items.length);items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();world.add(mesh);return mesh;};
  batch(new THREE.MeshStandardMaterial({color:0x263137,roughness:.61,metalness:.23}),frames);
  const reflection=glassGradient();
  const windowMat=new THREE.MeshStandardMaterial({color:0xd4e3eb,map:reflection,metalness:.12,roughness:.35,emissive:0x263e66,emissiveIntensity:.23});
  const windowBatch=batch(windowMat,windows);
  const coolGlass=new THREE.Color(0xa0c8d0),warmGlass=new THREE.Color(0xe6ba82),quietGlass=new THREE.Color(0x71929c);
  windows.forEach((_,i)=>windowBatch.setColorAt(i,i%9<2?warmGlass:i%9===4?quietGlass:coolGlass));
  if(windowBatch.instanceColor)windowBatch.instanceColor.needsUpdate=true;
  const shopMat=new THREE.MeshStandardMaterial({color:0x96a9a1,map:reflection,metalness:.10,roughness:.41,emissive:0x5e4229,emissiveIntensity:.35});
  batch(shopMat,shopfronts);
  const trimMatCity=new THREE.MeshStandardMaterial({color:0x9a7b50,roughness:.56,metalness:.15,emissive:0xe8ad62,emissiveIntensity:.12});
  batch(trimMatCity,roofTrim.concat(shopTrim));
  batch(new THREE.MeshStandardMaterial({color:0x6e513a,roughness:.74}),awnings);
  batch(new THREE.MeshStandardMaterial({color:0xa19a86,roughness:.88}),piers.concat(balconies));
  batch(new THREE.MeshStandardMaterial({color:0x32454a,metalness:.25,roughness:.45}),railings);
  // Pavement expansion joints, grouped in a single draw call.
  const joints:THREE.Matrix4[]=[];
  for(const x of [-8.1,8.1])for(let z=-85;z<8;z+=2)record(joints,x,.162,z,3.65,.006,.022);
  batch(new THREE.MeshStandardMaterial({color:0x676761,roughness:1}),joints);
  const crossing:THREE.Matrix4[]=[],edgeLines:THREE.Matrix4[]=[];for(const z of [-11,-39,-69])for(let x=-5.8;x<=5.8;x+=.86)record(crossing,x,.012,z,.43,.006,2.15);for(const x of [-6.55,6.55])record(edgeLines,x,.012,-38,.075,.006,94);
  batch(new THREE.MeshStandardMaterial({color:0xe1ded0,roughness:.9}),crossing.concat(edgeLines));
  // All ten fixtures share three immutable batches.
  const poles:THREE.Matrix4[]=[], arms:THREE.Matrix4[]=[], bulbs:THREE.Matrix4[]=[],lampPools:THREE.Matrix4[]=[];
  for(const z of [0,-14,-29,-44,-59,-74])for(const x of [-7.3,7.3]){
    const side=x<0?1:-1;
    record(poles,x,1.95,z,1,1,1);
    record(arms,x+side*.28,3.78,z,1,1,1);
    record(bulbs,x+side*.57,3.76,z,1,1,1);
    shadeDummy.position.set(x+side*1.64,.009,z);
    shadeDummy.scale.set(5.5,6.8,1);shadeDummy.updateMatrix();lampPools.push(shadeDummy.matrix.clone());
  }
  function staticBatch(geometry:THREE.BufferGeometry,material:THREE.Material,transforms:THREE.Matrix4[]){
    const group=new THREE.InstancedMesh(geometry,material,transforms.length);
    transforms.forEach((m,i)=>group.setMatrixAt(i,m));
    group.computeBoundingSphere();
    world.add(group);
  }
  staticBatch(new THREE.CylinderGeometry(.045,.055,3.9,10),poleMat,poles);
  staticBatch(new THREE.BoxGeometry(.62,.05,.05),poleMat,arms);
  staticBatch(new THREE.SphereGeometry(.08,12,8),glowMat,bulbs);
  staticBatch(new THREE.PlaneGeometry(1,1),lampPoolMat,lampPools);
  world.userData.setStreetDaylight=(daylight:number)=>{const night=1-THREE.MathUtils.clamp((daylight-.18)/.82,0,1);lampPoolMat.opacity=.04+.34*night;trimMatCity.emissiveIntensity=.10+.38*night;shopMat.emissiveIntensity=.17+.54*night;windowMat.emissiveIntensity=.13+.29*night;};
  // Silhouettes behind the street add distance without adding colliders or per-frame work.
  const skyline:THREE.Matrix4[]=[];
  for(let i=0;i<18;i++){const side=i%2===0?-1:1,step=Math.floor(i/2);const h=8+((i*13+9)%15);record(skyline,side*(13+step*3.55),h*.5,-91-((i*7)%4)*3,3.4+(i%3),h,5.4);}
  batch(new THREE.MeshBasicMaterial({color:0x243448}),skyline);

  // Original street planting: repeated branch silhouettes and faceted foliage in three GPU batches.
  const treeTrunks:THREE.Matrix4[]=[],treeBranches:THREE.Matrix4[]=[],treeCanopies:THREE.Matrix4[]=[];
  const plant=new THREE.Object3D();const place=(list:THREE.Matrix4[],x:number,y:number,z:number,sx:number,sy:number,sz:number,tilt=0)=>{plant.position.set(x,y,z);plant.rotation.set(0,0,tilt);plant.scale.set(sx,sy,sz);plant.updateMatrix();list.push(plant.matrix.clone());};
  for(const x of [-10.1,10.1])for(let z=-9;z>=-81;z-=9){addShade(x,.168,z,2.7,2.2);place(treeTrunks,x,1.55,z,.15,2.8,.15);for(const side of [-1,1]){place(treeBranches,x+side*.28,2.45,z,.07,1.1,.07,-side*.56);place(treeCanopies,x+side*.43,3.0,z+.14,.84,.93,.78);}place(treeCanopies,x,3.65,z,1.0,1.05,.88);}
  const plants=(geometry:THREE.BufferGeometry,mat:THREE.Material,matrices:THREE.Matrix4[])=>{const mesh=new THREE.InstancedMesh(geometry,mat,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();world.add(mesh);return mesh;};
  plants(new THREE.CylinderGeometry(.65,1,1,9),new THREE.MeshStandardMaterial({color:0x574231,roughness:.96}),treeTrunks);
  plants(new THREE.CylinderGeometry(.38,1,1,7),new THREE.MeshStandardMaterial({color:0x604735,roughness:.9}),treeBranches);
  const crowns=plants(foliageGeometry(mobile),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,side:THREE.DoubleSide}),treeCanopies);
  crowns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const breeze=new THREE.Matrix4(),windMatrix=new THREE.Matrix4();let windTime=0,lastWind=0;
  world.userData.tickFoliage=(dt:number)=>{windTime+=dt;if(windTime-lastWind<.125)return;lastWind=windTime;for(let i=0;i<treeCanopies.length;i++){breeze.makeRotationZ(Math.sin(windTime*1.3+i*.41)*.026);const canopy=treeCanopies[i];if(!canopy)continue;windMatrix.multiplyMatrices(canopy,breeze);crowns.setMatrixAt(i,windMatrix);}crowns.instanceMatrix.needsUpdate=true;};
  const carPositions = [
    [-4.9, -17, 0], [4.9, -31, Math.PI], [-4.9, -50, 0], [4.9, -67, Math.PI]
  ] as const;
  world.userData.parkedVehicleObstacles=carPositions.map(([x,z,yaw])=>parkedVehicleBounds(x,z,yaw));
  // Shared original automotive shell: curved longitudinal sections, no stock cube cabin.
  const bodyShells=[0,1,2].map(i=>streetVehicleBody(i,mobile));
  const roofShell=streetVehicleCabin(false,mobile);
  const roofCap=streetVehicleCabin(true,mobile);
  const trimMat=new THREE.MeshStandardMaterial({color:0x191d20,roughness:.48,metalness:.32});
  const chrome=new THREE.MeshStandardMaterial({color:0xa8aeb2,roughness:.26,metalness:.8});
  const grilleGeo=new THREE.BoxGeometry(.91,.12,.055),mirrorGeo=new THREE.SphereGeometry(1,12,8),plateGeo=new THREE.BoxGeometry(.29,.12,.025);
  const plateMat=new THREE.MeshStandardMaterial({color:0xccc8b6,roughness:.66});
  const {track,axle,radius,width}=STREET_WHEELS;
  const wheelGeo=new THREE.CylinderGeometry(radius,radius,width,mobile?16:24),rimGeo=new THREE.CylinderGeometry(.20,.20,width+.014,mobile?14:16);
  const hubGeo=new THREE.CylinderGeometry(.07,.07,.23,12),spokeGeo=new THREE.BoxGeometry(.023,.28,.022);
  const rimMat=new THREE.MeshStandardMaterial({color:0xb2bfc4,metalness:.42,roughness:.34}),headMat=new THREE.MeshBasicMaterial({color:0xffebc9}),tailMat=new THREE.MeshBasicMaterial({color:0xbe273b});
  world.userData.setVehicleDaylight=(daylight:number)=>{const levels=vehicleLampLevels(daylight);headMat.color.setHex(0xffebc9).multiplyScalar(levels.head);tailMat.color.setHex(0xbe273b).multiplyScalar(levels.tail);};
  const lampLenses=[-1,1].map(side=>({front:streetLampLens(false,side,mobile),rear:streetLampLens(true,side,mobile)}));
  const spokeMatrices:THREE.Matrix4[]=[];const spokeDummy=new THREE.Object3D();
  const parts=new Map<THREE.BufferGeometry,{material:THREE.Material;matrices:THREE.Matrix4[]}>();
  carPositions.forEach(([x, z, rotation], index) => {
    const car = new THREE.Group();
    const body = new THREE.Mesh(bodyShells[index%bodyShells.length], carMats[index % carMats.length]);
    body.position.y = 0;
    body.castShadow = true;
    car.add(body);
    const cabin = new THREE.Mesh(roofShell, glass);
    cabin.position.set(0, 0, 0);
    car.add(cabin);const paintedRoof=new THREE.Mesh(roofCap,carMats[index%carMats.length]);paintedRoof.scale.set(.83,1,.94);paintedRoof.position.y=-.07;car.add(paintedRoof);
    const grille=new THREE.Mesh(grilleGeo,trimMat);grille.position.set(0,.40,1.76);car.add(grille);
    const plate=new THREE.Mesh(plateGeo,plateMat);plate.position.set(0,.40,-1.79);car.add(plate);
    for(const side of [-1,1]){const mirror=new THREE.Mesh(mirrorGeo,carMats[index%carMats.length]);mirror.position.set(side*.86,.88,.49);mirror.scale.set(.14,.066,.11);car.add(mirror);}
    for (const sx of [-track,track]) for (const sz of [-axle,axle]) {
      const wheel = new THREE.Mesh(wheelGeo, tire);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx,radius,sz);
      car.add(wheel);const rim=new THREE.Mesh(rimGeo,rimMat);rim.rotation.z=Math.PI/2;rim.position.copy(wheel.position);car.add(rim);const hub=new THREE.Mesh(hubGeo,chrome);hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);car.add(hub);
      for(let i=0;i<3;i++){spokeDummy.position.set(sx+Math.sign(sx)*(width*.5+.015),radius,sz);spokeDummy.rotation.set(i*Math.PI/3,0,0);spokeDummy.updateMatrix();const matrix=new THREE.Matrix4().makeRotationY(rotation);matrix.setPosition(x,0,z);spokeMatrices.push(matrix.multiply(spokeDummy.matrix));}
    }
    for(const lenses of lampLenses){car.add(new THREE.Mesh(lenses.front,headMat),new THREE.Mesh(lenses.rear,tailMat));}
    addShade(x,.011,z,2.55,4.15);
    // A compact patch under each tire joins it to the pavement using the
    // existing contact-shade batch. Parked cars stay in the same envelope.
    const cy=Math.cos(rotation),sy=Math.sin(rotation);
    for(const dx of [-track,track])for(const dz of [-axle,axle])addShade(x+dx*cy+dz*sy,.014,z+dz*cy-dx*sy,.51,.68);
    car.position.set(x, 0, z);
    car.rotation.y = rotation;
    // Keep the foreground vehicle intact; batch shared parts on the others.
    if(index!==0){
      car.updateMatrix();
      for(const part of [...car.children]){
        if(!(part instanceof THREE.Mesh)||part.castShadow||Array.isArray(part.material)||part.material.transparent||part.geometry===roofCap||part.geometry===mirrorGeo)continue;
        const existing=parts.get(part.geometry);
        if(existing&&existing.material!==part.material)continue;
        const entry=existing??{material:part.material,matrices:[] as THREE.Matrix4[]};
        part.updateMatrix();entry.matrices.push(new THREE.Matrix4().multiplyMatrices(car.matrix,part.matrix));
        parts.set(part.geometry,entry);car.remove(part);
      }
    }
    world.add(car);
  });

  for(const [geometry,entry] of parts)staticBatch(geometry,entry.material,entry.matrices);
  world.userData.batchedParts=poles.length+arms.length+bulbs.length+Array.from(parts.values()).reduce((n,e)=>n+e.matrices.length,0);
  world.userData.partBatches=3+parts.size;
  const spokes=new THREE.InstancedMesh(spokeGeo,trimMat,spokeMatrices.length);spokeMatrices.forEach((m,i)=>spokes.setMatrixAt(i,m));spokes.instanceMatrix.needsUpdate=true;spokes.computeBoundingSphere();world.add(spokes);
  const occlusion=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),shades.length);shades.forEach((m,i)=>occlusion.setMatrixAt(i,m));occlusion.instanceMatrix.needsUpdate=true;occlusion.computeBoundingSphere();world.add(occlusion);
  world.traverse(obj=>{if(obj===sky||obj===world)return;obj.updateMatrix();obj.matrixAutoUpdate=false;});
  scene.add(world);
  return world;
}

export async function mount(): Promise<void> {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing #app mount');
  const epoch = root.dataset.pageEpoch ?? '';
  let disposed = false;
  let renderer: THREE.WebGLRenderer | null = null;let lightMap:THREE.WebGLRenderTarget|undefined;
  let avatarRuntime: SkinnedAvatarRuntime | null = null;
  let parkedAvatar: SkinnedAvatarRuntime | null = null;
  let world: THREE.Group | null = null;
  let transition:ReturnType<typeof createTransitionFx>|undefined;let graphicsFailed=false;let stopFrames=()=>{};let syncFrames=()=>{};
  let phoneLimit=640,playbackRate=1;let renderScale=1,averageFrame=32,frameSamples=0,lastAdapt=0,lastTelemetry=0;let resize = () => {};let observer:ResizeObserver|undefined;let worldVisibility:IntersectionObserver|undefined;let worldVisible=true;let stopExperience=()=>{};let stopLife=()=>{};let cityLocals:ReturnType<typeof createCityLocals>|null=null;let delivery:ReturnType<typeof mountDelivery>=null;let relay:ReturnType<typeof mountCityRelay>=null;
  const abort = new AbortController();
  const isCurrent = () => !disposed && root.dataset.pageEpoch === epoch && root.dataset.pageOwner === OWNER;

  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    abort.abort();stopExperience();stopLife();
    stopFrames();
    window.removeEventListener('resize', resize);observer?.disconnect();worldVisibility?.disconnect();
    if (avatarRuntime) disposeSkinnedAvatar(avatarRuntime);
    if (parkedAvatar) disposeSkinnedAvatar(parkedAvatar);
    transition?.dispose();cityLocals?.dispose();if (world) disposeObject(world);
    lightMap?.dispose();renderer?.dispose();renderer?.forceContextLoss();
    const host = window as CleanupHost;
    if (host.__rbPageCleanup === cleanup) host.__rbPageCleanup = null;
  };
  (window as CleanupHost).__rbPageCleanup = cleanup;
  window.addEventListener('pagehide', cleanup, { once: true });
  window.addEventListener('beforeunload', cleanup, { once: true });

  const district=resolveDistrict(new URLSearchParams(location.search).get('district')),definition=DISTRICTS[district];
  const user = getAuthSnapshot().user;
  if (!user) { location.replace('/tap-in.html?next='+encodeURIComponent(districtHref(district))); return; }
  let snap;
  try{snap=await readCharacterIdentity(user.id,abort.signal);}
  catch(error){if(isCurrent())root.innerHTML='<main class="al-shell"><header><h1>Rich ID unavailable</h1><a href="/avatar-characters.html">RETURN TO STUDIO</a></header><p>Saved character could not be loaded. Reopen the lobby to retry.</p></main>';return;}
  if(!isCurrent())return;
  const character=savedCharacter(snap);
  const {name,gender,aura,build,style}=character;
  const original=hasSavedOriginal(snap);
  let controller:Record<string,any>={};
  if(snap.loadout.controller_profile_id){
    const {data}=await supabase.from('avatar_controller_profiles').select('*').eq('id',snap.loadout.controller_profile_id).abortSignal(abort.signal).maybeSingle();
    controller=(data??{}) as Record<string,any>;
  }
  if(!isCurrent())return;
  const cameraConfig = controller.camera_config ?? {};
  const moveSpeed=boundedMotion(controller.move_speed,2.2,1,2.2);
  const sprintSpeed=boundedMotion(controller.sprint_speed,4.2,2.5,4.2);
  const jumpForce=boundedMotion(controller.jump_force,6.8,3,8);
  const gravity=boundedMotion(controller.gravity,18,12,30);
  const acceleration=boundedMotion(controller.acceleration,20,3,30);
  const deceleration=boundedMotion(controller.deceleration,16,3,30);
  const turnSpeed=boundedMotion(controller.turn_speed,8,2,16);

  root.innerHTML = `<main class="al-shell" data-district="${district}"><header><div>${district==='personal'?'<small class="al-lobby-kicker">RICH BIZNESS / AVATAR LOBBY</small>':''}${district==='city'?'<small class="al-lobby-kicker al-city-kicker">MONEY ROAD / WORLD DISTRICT</small>':''}<h1>${definition.title}</h1></div><nav>${district==='city'?'<button class="al-tokyo-entry" id="alTokyoEntry" type="button" aria-haspopup="dialog"><span aria-hidden="true">✦</span> Ask Tokyo</button>':''}<a href="/avatar-characters.html">Edit Look</a>${district==='personal'?`<a class="al-city-entry" href="${districtHref('city')}">Enter City</a>`:''}</nav></header><details class="al-guidebook"><summary>Travel &amp; character</summary>${district==='city'?cityGraphicsMarkup:''}<div class="al-experience"><span id="alExperienceMode"></span><a href="/creator.html#elite-career">ELITE CAREERS</a><a href="/profile.html">PROFILE</a><a href="/meta.html">WORLDS</a></div><nav class="al-districts" aria-label="Travel between districts">${(Object.keys(DISTRICTS) as Array<keyof typeof DISTRICTS>).map(key=>`<a href="${districtHref(key)}" ${key===district?'aria-current="page"':''}>${DISTRICTS[key].title}</a>`).join("")}</nav><div class="al-hud"><span class="al-mode" id="alIdentityMode">${original?'RICH ID • SAVED':'UNSAVED DEFAULT • CUSTOMIZE'}</span><span class="al-aura">${esc(aura)}</span><small id="alPerformance" class="al-mode">Measuring render performance…</small><div id="alXpSlot"></div><div class="al-id"><strong>${esc(name)}</strong><em id="alIdentityLook">${esc(build.toUpperCase())} · ${esc(lookTitle(character.look))}</em></div></div></details><span id="alGuide" role="status" hidden></span><section class="al-play"><div class="al-stage"><canvas id="lobbyCanvas" aria-label="${esc(definition.title)} 3D view"></canvas>${district==='city'?`${cityWayfinderMarkup}${cityPowerMarkup} ${relayHUDMarkup}<p class="al-city-look-hint" aria-hidden="true">Swipe sideways to look</p><button class="al-gate-enter" id="alGateEnter" type="button" hidden disabled>Enter district</button>`:''}${district!=='personal'?deliveryStageMarkup:''}<div class="al-loading" id="avatarLoading">LOADING CHARACTER…</div></div>${district==='personal'?lobbyClosetMarkup():''}<div class="al-camera-tools" aria-label="Camera control"><button type="button" data-camera="close" aria-pressed="true">Close</button><button type="button" data-camera="wide" aria-pressed="false">Wide</button><button type="button" data-camera="turn">Turn</button></div><div class="al-controls"><div class="joystick" id="joystick" aria-hidden="true"><div id="stick"></div></div><div class="actions" aria-label="Character actions"><button type="button" data-action="jump" title="Jump">Jump</button><button type="button" data-action="run" aria-pressed="false" title="Toggle sprint">Sprint</button>${district==='city'?'<button type="button" data-action="power" aria-expanded="false" aria-controls="alPowerDeck">Powers</button>':'<button type="button" data-action="power" title="Power pose">Power</button>'}<button type="button" data-action="idle" title="Reset movement">Reset</button></div></div></section>${district!=='personal'?deliveryCardMarkup:''}${district==='city'?relayCardMarkup+cityLobbyMarkup():''}<section class="al-interaction" aria-label="District interactions"><div><small id="alWorldStatus">Connecting world entry…</small><h2 id="alActionTitle">Explore the environment</h2><p id="alActionDescription">${definition.description}</p></div><button id="alInteract" disabled type="button">${district==='city'?'WALK TO A GATE':'MOVE TO A MARKER'}</button></section><section class="al-life" aria-label="World services"><div class="al-life-head"><small>RICH BIZNESS / WORLD LIFE</small><h2>${district==='personal'?'Residence controls':district==='creative'?'Creative services':'City services'}</h2></div>${district==='personal'?`<div class="al-residence"><label>Lighting<select id="rbResidenceLighting"><option value="daylight">Daylight</option><option value="evening">Evening</option></select></label><label>Furniture finish<select id="rbResidenceFinish"><option value="emerald">Emerald leather</option><option value="onyx">Onyx leather</option><option value="cognac">Cognac leather</option></select></label><button id="rbResidenceSave" disabled>SAVE RESIDENCE</button><p id="rbResidenceStatus" role="status">Reading your private settings…</p></div>`:`${district!=='city'?'<label class="al-presence"><input type="checkbox" id="rbPresence">Share my in-world movement with other signed-in members</label><p id="rbPresenceStatus" role="status">Solo mode · movement not shared</p>':''}${district==='city'?'<p>Open City map in the 3D view to set a waypoint. Street locals are part of the scene, separate from people who join the lobby.</p>':`<p id="rbWayfinder" role="status">Choose a destination below to track its distance.</p><label>Destination<select id="rbTarget"><option value="">Nearest station</option>${definition.actions.map(a=>`<option value="${a.id}">${a.label}</option>`).join("")}</select></label>`}`}${district==='creative'?'<div id="rbRecording" class="al-recording"></div>':''}</section><div class="al-destinations">${definition.actions.filter(a=>a.href).map(a=>`<a href="${a.href}"><strong>${a.label}</strong><small>${a.description}</small></a>`).join("")}</div></main>`;

  const worldStatus=root.querySelector<HTMLElement>('#alWorldStatus')!;
  const interaction=root.querySelector<HTMLButtonElement>('#alInteract')!;
  const gateEnter=root.querySelector<HTMLButtonElement>('#alGateEnter');
  if(gateEnter)gateEnter.onclick=()=>interaction.click();
  let activeAction:typeof definition.actions[number]|undefined;
  let residence:Residence={...defaultResidence};let evening=false,residenceReady=false,residenceSaving=false;
  let tokyoOpen=false;let clearTokyoInput=()=>{};
  const tokyoEntry=root.querySelector<HTMLButtonElement>('#alTokyoEntry');
  const tokyoStatus=document.createElement('span');tokyoStatus.className='al-tokyo-status';tokyoStatus.setAttribute('role','status');
  if(tokyoEntry){
    tokyoEntry.after(tokyoStatus);
    let guide:ReturnType<typeof import('./world.tokyo-guide').mountTokyoGuide>|undefined,loading=false;
    tokyoEntry.addEventListener('click',async()=>{
      if(loading||!isCurrent())return;
      loading=true;tokyoEntry.setAttribute('aria-busy','true');tokyoStatus.textContent='';
      try{
        const module=await import('./world.tokyo-guide');
        if(!isCurrent()||abort.signal.aborted)return;
        guide??=module.mountTokyoGuide(tokyoEntry,abort.signal,open=>{tokyoOpen=open;if(open)clearTokyoInput();});
        guide.open();
      }catch{if(isCurrent())tokyoStatus.textContent='Tokyo didn’t load. Tap Ask Tokyo to retry.';}
      finally{loading=false;tokyoEntry.removeAttribute('aria-busy');}
    },{signal:abort.signal});
  }

  const canvas = root.querySelector<HTMLCanvasElement>('#lobbyCanvas')!;
  // Only the public catalog template is entered; personal room geometry is local to this session.
  void (async()=>{try{const {data,error}=await supabase.from('meta_worlds').select('id,access_type').eq('slug',definition.slug).eq('status','active').eq('access_type','public').abortSignal(abort.signal).maybeSingle();if(!isCurrent())return;if(error||!data||typeof data.id!=='string'){worldStatus.textContent='Catalog entry unavailable • local exploration';return;}if(!original){worldStatus.textContent='Preview identity • save a character to link visits';return;}const entered=await supabase.rpc('rb_enter_meta_world',{p_world_id:data.id}).abortSignal(abort.signal);if(!isCurrent())return;worldStatus.textContent=!entered.error&&(entered.data as any)?.entered===true?'Rich ID world entry confirmed':'World entry not confirmed • local exploration';}catch{if(isCurrent())worldStatus.textContent='World service unavailable • local exploration';}})();
  const quality = qualityProfile();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa9c9d8);
  scene.fog = new THREE.Fog(0xa9c9d8, 32, 130);
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.clamp(Number(cameraConfig.fov ?? 48)||48,38,58), 1, .08, 180);
  const baseDistance = Math.min(5.8,Math.max(4.5, Number(cameraConfig.distance ?? 5.4)||5.4));
  let cameraMode:'close'|'wide'='close',cameraYaw=0,requestedYaw=0;const cameraTools=root.querySelectorAll<HTMLButtonElement>('[data-camera]');
  const cityWayfinder = district==='city' ? mountCityWayfinder(root,definition.actions,definition.bounds,{x:definition.spawn[0],z:definition.spawn[1]},yaw=>{requestedYaw=wrapCityYaw(yaw);},abort.signal) : null;
  const clearCityLook=district==='city'?mountCityLook(canvas,(dx,width)=>{requestedYaw=citySwipeYaw(requestedYaw,dx,width);},abort.signal):null;
  const baseHeight = Math.min(2.5,Math.max(1.5, Number(cameraConfig.height ?? 2.2)||2.2));

  const mobile=matchMedia('(any-pointer:coarse),(max-width:860px)').matches;
  const device=currentDeviceGraphicsPolicy(mobile);const reducedFx=matchMedia('(prefers-reduced-motion: reduce)');
  const cityGraphics=root.querySelector<HTMLSelectElement>('#alCityGraphics');
  const cityGraphicsHint=root.querySelector<HTMLElement>('#alCityGraphicsHint');
  let cityMode:CityGraphicsMode='adaptive',cityBudget=cityGraphicsBudget(cityMode,mobile,device.constrained);
  phoneLimit=device.initialEdge;let mobilePacer=createMobileWorldPacer(phoneLimit,device.constrained?640:800);let frameInterval=mobile?32:16;canvas.dataset.rbDeviceTier=device.constrained?'constrained':mobile?'mobile-adaptive':'desktop';
  if(cityGraphics){canvas.dataset.rbCityGraphics=cityMode;canvas.dataset.rbCityEdgeCap=String(cityBudget.edge);cityGraphics.onchange=()=>{
    cityMode=cityGraphicsMode(cityGraphics.value);cityBudget=cityGraphicsBudget(cityMode,mobile,device.constrained);
    // Explicit mode changes start at the safe edge; they do not rebuild the scene.
    phoneLimit=cityBudget.initial;mobilePacer=createMobileWorldPacer(phoneLimit,cityBudget.edge);frameInterval=mobile?32:16;renderScale=1;averageFrame=32;frameSamples=0;
    canvas.dataset.rbCityGraphics=cityMode;canvas.dataset.rbCityEdgeCap=String(cityBudget.edge);
    if(cityGraphicsHint)cityGraphicsHint.textContent=cityMode==='sharper'?(mobile&&device.constrained?'This device keeps its lower resolution limit.':'Allows finer detail when the device has headroom.') : cityMode==='smooth'?'Keeps the rendering resolution lower to reduce the load.':'Adaptive balances detail and smooth motion on this device.';
    resize();
  };}
  const failure=(message:string)=>{if(graphicsFailed||disposed)return;graphicsFailed=true;stopFrames();stopLife();clearCityLook?.();cityWayfinder?.hide();delivery?.hide();relay?.hide();root.querySelector<HTMLElement>('#avatarLoading')?.remove();const panel=document.createElement('div');panel.className='al-loading';panel.setAttribute('role','status');panel.textContent=message+' ';const link=document.createElement('a');link.href='/avatar-characters.html';link.textContent='Return to Avatar Studio';const retry=document.createElement('a');retry.href=location.pathname+location.search;retry.textContent='Retry 3D';retry.style.marginInlineStart='12px';panel.append(link,retry);canvas.parentElement?.append(panel);canvas.dataset.rbRenderState='failed';root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button=>button.disabled=true);};
  try{renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: mobile?'low-power':'high-performance' });}catch{failure('3D graphics unavailable. Your saved Rich ID is unchanged.');return;}
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();failure('3D graphics paused. Your saved Rich ID is unchanged.');},{signal:abort.signal,once:true});
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  try{if(!mobile){lightMap=createCharacterLightMap(renderer);scene.environment=lightMap.texture;scene.environmentIntensity=.4;}}catch{ /* direct lights remain available */ }
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const hemi=new THREE.HemisphereLight(0xf3fbff,0x5d675f,2.7);scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d9, 3.2);
  sun.position.set(-9, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  sun.shadow.camera.near = .5;
  sun.shadow.camera.far = 42;sun.shadow.bias=-.0002;sun.shadow.normalBias=.025;sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=7;sun.shadow.camera.bottom=-7;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb8ddff, 1.4);
  fill.position.set(-7, 5, 5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x80ffc0, .7);
  rim.position.set(4, 4, -6);
  scene.add(rim);
  if(district==='personal'){
    const key=new THREE.DirectionalLight(0xffdfaf,.65);
    key.position.set(1.8,3,5);
    scene.add(key);
  }
  world=district==='city'?addStreetWorld(scene,abort.signal,mobile):new THREE.Group();if(district!=='city')scene.add(world);
  const districtScene=createDistrictScene(district);world.add(districtScene.group);
  if(district==='city'){const gates=districtScene.group.userData.cityGates;canvas.dataset.rbGateCount=String(gates?.count??0);canvas.dataset.rbGateDraws=String(gates?.draws??0);canvas.dataset.rbGateParts=String(gates?.parts??0);}if(district==='city'&&Array.isArray(world.userData.parkedVehicleObstacles))districtScene.obstacles.push(...world.userData.parkedVehicleObstacles);
  if(district==='city'){cityLocals=createCityLocals({mobile,constrained:device.constrained,bounds:definition.bounds,obstacles:districtScene.obstacles});world.add(cityLocals.group);}
  let experience=getExperience();
  const cityLight=(now:Date)=>{const hour=now.getHours()+now.getMinutes()/60;return Math.max(.18,Math.sin((hour-6)/12*Math.PI));};
  let lastCityLight=0;const applyExperience=(value:Experience)=>{experience=value;const mode=resolveVisual(value.visual,'avatar');canvas.dataset.rbVisualMode=mode;canvas.dataset.rbBehaviorMode=value.behavior;
    const fantasy=mode==='fantasy',expressive=mode==='expressive';
    (scene.background as THREE.Color).setHex(district==='city'?(fantasy?0x292645:expressive?0xa4c6d9:0xb1c5ce):(fantasy?0x211b32:0x141d19));(scene.fog as THREE.Fog).color.copy(scene.background as THREE.Color);
    const sky=world?.getObjectByName('rb-cinematic-sky');if(sky)sky.visible=!fantasy;
    fill.intensity=.48;fill.color.setHex(0xb8d7f5);sun.color.setHex(fantasy?0xc6b4ff:0xffd5a3);sun.intensity=fantasy?2.0:3.05;hemi.intensity=expressive?1.5:fantasy?1.6:1.05;rim.color.setHex(fantasy?0x9e86ff:0xffe0bd);rim.intensity=fantasy?3.1:.45;
    if(district==='personal'&&evening){sun.intensity=1.1;hemi.intensity=.95;fill.intensity=.85;rim.color.setHex(0xffbd72);rim.intensity=1.7;}
    if(district==='creative'){sun.intensity=1.8;hemi.intensity=1.6;rim.color.setHex(0x57c8a5);rim.intensity=2.7;}
    if(district==='personal'&&!evening){sun.intensity=2.25;hemi.intensity=1.55;fill.intensity=1.2;rim.intensity=1.4;}
    if(district==='city'&&!fantasy){const daylight=cityLight(new Date());world?.userData.setVehicleDaylight?.(daylight);world?.userData.setStreetDaylight?.(daylight);const horizon=sky?updateSkyDaylight(sky,daylight):null;if(horizon){(scene.background as THREE.Color).copy(horizon);(scene.fog as THREE.Fog).color.copy(horizon);}sun.position.set(-5,5+6*daylight,8);sun.intensity=.74+2.18*daylight;hemi.color.setHex(daylight<.4?0xbdd1f8:0xf2faff);hemi.groundColor.setHex(0x59685d);hemi.intensity=1.14+.30*daylight;
      fill.position.set(5,3.6,7);fill.color.setHex(0xc7e4ff);fill.intensity=.80+.31*(1-daylight);rim.position.set(5,4,-6);rim.color.setHex(daylight<.4?0xffc389:0xe0f1ff);rim.intensity=.92+.89*(1-daylight);sun.color.setHex(daylight<.4?0xffc696:0xfef2db);canvas.dataset.rbDaylight=String(Math.round(daylight*100));}if(renderer)renderer.toneMappingExposure=district==='city'&&!fantasy?1.07:expressive?1.0:.94;
    root.querySelector<HTMLElement>('#alExperienceMode')!.textContent=mode+' · '+value.behavior;
    const guide=root.querySelector<HTMLElement>('#alGuide')!;guide.hidden=value.behavior!=='guided';guide.textContent='Use joystick or WASD to move, Space to jump, Shift to sprint and E to interact.';
    if(value.behavior==='manual')avatarRuntime?.expression?.('neutral');
  };
  applyExperience(experience);stopExperience=subscribeExperience(applyExperience);
  const applyResidence=()=>{evening=residence.lighting==='evening';districtScene.setFurnishing(residence.furnishing);applyExperience(experience);};
  if(district==='personal'){
    const lighting=root.querySelector<HTMLSelectElement>('#rbResidenceLighting')!,finish=root.querySelector<HTMLSelectElement>('#rbResidenceFinish')!,save=root.querySelector<HTMLButtonElement>('#rbResidenceSave')!,status=root.querySelector<HTMLElement>('#rbResidenceStatus')!;
    const sync=()=>{lighting.value=residence.lighting;finish.value=residence.furnishing;applyResidence();};
    const setBusy=(busy:boolean)=>{lighting.disabled=finish.disabled=busy;save.disabled=busy||!residenceReady;};setBusy(true);sync();
    void readResidence(user.id,abort.signal).then(value=>{if(!isCurrent())return;residence=value;residenceReady=true;sync();status.textContent='Private settings loaded from Rich ID';setBusy(false);}).catch(()=>{if(isCurrent()){status.textContent='Could not read private settings. Reopen to retry.';setBusy(false);}});
    lighting.onchange=()=>{residence={...residence,lighting:lighting.value as Residence['lighting']};applyResidence();status.textContent='Unsaved preview';};finish.onchange=()=>{residence={...residence,furnishing:finish.value as Residence['furnishing']};applyResidence();status.textContent='Unsaved preview';};
    save.onclick=async()=>{if(!residenceReady||residenceSaving)return;residenceSaving=true;setBusy(true);status.textContent='Saving…';try{residence=await saveResidence(user.id,residence,abort.signal);if(isCurrent()){sync();status.textContent='Verified • saved to your Rich ID';}}catch(error){if(isCurrent())status.textContent='Save failed: '+(error instanceof Error?error.message:'Retry');}finally{residenceSaving=false;if(isCurrent())setBusy(false);}};
  }

  try{avatarRuntime=await createTexturedAvatar(gender,character.look,build,'auto','motion');}catch(error){if(isCurrent())failure('Character asset unavailable: '+(error instanceof Error?error.message:'load failed')+'. Saved Rich ID is unchanged.');return;}
  setAvatarMotion(avatarRuntime,'idle',0);
  canvas.dataset.rbModelState=original?'textured-human':'unsaved-textured-human';
  if (!isCurrent()) { disposeSkinnedAvatar(avatarRuntime); return; }
  avatarRuntime.root.position.set(definition.spawn[0],0,definition.spawn[1]);
  scene.add(avatarRuntime.root);transition=createTransitionFx(mobile,device.constrained);scene.add(transition.group);canvas.dataset.rbFxBudget=String(transition.count);const fxTint=aura==='Neon Phantom'?0x897aff:aura==='Diamond Mist'?0x91dfff:0x65dba6;const fireFx=(kind:'arrival'|'power'|'landing')=>{if(!transition||!avatarRuntime)return;transition.group.position.set(avatarRuntime.root.position.x,0,avatarRuntime.root.position.z);transition.start(kind,fxTint,avatarRuntime.height,reducedFx.matches);};fireFx('arrival');let feet=createFootContact(avatarRuntime.root);
  const prepareFit=(runtime:SkinnedAvatarRuntime)=>{
    canvas.dataset.rbFootChains=String(feet.chains);
    runtime.root.traverse(o=>{if((o as THREE.Mesh).isMesh){o.castShadow=!mobile;o.receiveShadow=!mobile;}});
  };
  prepareFit(avatarRuntime);
  canvas.dataset.rbWearing=character.look.collection;
  root.querySelector<HTMLElement>('#avatarLoading')?.remove();
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const ctx=shadowCanvas.getContext('2d')!;const grad=ctx.createRadialGradient(64,64,3,64,64,62);grad.addColorStop(0,'rgba(0,0,0,.65)');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);const shadowTexture=district==='city'?cityContactTexture():new THREE.CanvasTexture(shadowCanvas);const contact=new THREE.Mesh(new THREE.PlaneGeometry(district==='city'?1.5:1.1,district==='city'?1.3:.9),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=.025;world.add(contact);

  const joystick = root.querySelector<HTMLElement>('#joystick')!;
  const stick = root.querySelector<HTMLElement>('#stick')!;
  let joyX = 0;
  let joyY = 0;
  let sprint = false,keyboardSprint=false;
  let verticalVelocity = 0;
  let grounded = true;
  const creativeGate=DISTRICTS.city.actions.find(a=>a.id==='creative')!;
  delivery=district==='personal'?null:mountDelivery(root,district,user.id,creativeGate,
    action=>cityWayfinder?.trackAction(action),ids=>cityWayfinder?.clearActions(ids),()=>{
      const p=avatarRuntime?.root.position;
      return p&&!disposed&&!graphicsFailed?{x:p.x,y:p.y,z:p.z,grounded}:null;
    },abort.signal,()=>!relay?.active);
  relay=district==='city'?mountCityRelay(root,user.id,action=>cityWayfinder?.trackAction(action),ids=>cityWayfinder?.clearActions(ids),()=>!!delivery?.active,abort.signal):null;
  const deliveryMarker=delivery?new THREE.Mesh(new THREE.RingGeometry(.51,.64,32),new THREE.MeshBasicMaterial({color:0xffd382,side:THREE.DoubleSide,depthWrite:false,transparent:true,opacity:.82})):null;
  if(deliveryMarker){deliveryMarker.visible=false;deliveryMarker.rotation.x=-Math.PI/2;world.add(deliveryMarker);}
  const relayMarker=relay?new THREE.Group():null;
  if(relayMarker){
    const ring=new THREE.Mesh(new THREE.RingGeometry(1.25,1.45,42),new THREE.MeshBasicMaterial({color:0xcecbff,side:THREE.DoubleSide,depthWrite:false,transparent:true,opacity:.86}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.043;relayMarker.add(ring);
    const column=new THREE.Mesh(new THREE.CylinderGeometry(.91,1.36,3.42,24,1,true),new THREE.MeshBasicMaterial({color:0xb5a3ff,side:THREE.DoubleSide,depthWrite:false,transparent:true,opacity:.11}));
    column.position.y=1.73;relayMarker.add(column);relayMarker.visible=false;world.add(relayMarker);
  }
  let powerTimer = 0;
  const cityPowers=district==='city'?createCityPowerController():null;
  const powerFx=cityPowers?createCityPowerFx(device.constrained,mobile):null;
  if(powerFx){world.add(powerFx.group);canvas.dataset.rbCityPowerBudget=String(powerFx.size);}
  const powerDeck=cityPowers?mountCityPowerDeck(root,id=>{
    if(graphicsFailed||disposed||!avatarRuntime||!cityPowers.start(id,grounded))return false;
    if(id==='flight'||id==='air'){grounded=false;verticalVelocity=id==='air'?Math.min(9,Math.max(jumpForce*1.34,Math.sqrt(2*gravity*1.95))):0;}
    else if(id!=='speed')powerTimer=.64;
    return true;
  },abort.signal):null;
  const endPowers=()=>{cityPowers?.end();powerTimer=0;powerDeck?.close();powerFx?.hide();};

  let activePointer:number|null=null;
  const velocity = new THREE.Vector3();
  const verticalAxis=new THREE.Vector3(0,1,0);
  const desiredVelocity = new THREE.Vector3();

  const setJoy = (clientX: number, clientY: number) => {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if(rect.width<1||rect.height<1)return;
    let x = (clientX - cx) / (rect.width * .34);
    let y = (clientY - cy) / (rect.height * .34);
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    joyX = x;
    joyY = y;
    stick.style.transform = `translate(${x * rect.width * .30}px,${y * rect.height * .30}px)`;
  };
  joystick.onpointerdown = (event) => {
    if(activePointer!==null||event.button!==0)return;
    activePointer=event.pointerId;try{joystick.setPointerCapture(event.pointerId);}catch{/* window release handles older browsers */}
    setJoy(event.clientX,event.clientY);
  };
  joystick.onpointermove = (event) => { if (activePointer===event.pointerId) setJoy(event.clientX,event.clientY); };
  const release = () => {
    const pointer=activePointer;activePointer=null;if(pointer!==null){try{if(joystick.hasPointerCapture(pointer))joystick.releasePointerCapture(pointer);}catch{}}
    joyX = 0;
    joyY = 0;
    stick.style.transform = 'translate(0,0)';
  };
  const releasePointer=(event:PointerEvent)=>{if(activePointer===event.pointerId){release();updateKeys();}};
  joystick.onpointerup=releasePointer;joystick.onpointercancel=releasePointer;joystick.onlostpointercapture=releasePointer;window.addEventListener('pointerup',releasePointer,{signal:abort.signal});window.addEventListener('pointercancel',releasePointer,{signal:abort.signal});
  const triggerJump=()=>{if(!grounded||graphicsFailed||disposed)return;powerTimer=0;grounded=false;verticalVelocity=jumpForce;};
  const keys=new Set<string>();const updateKeys=()=>{if(activePointer!==null)return;joyX=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'));joyY=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'));};
  window.addEventListener('keydown',e=>{if(tokyoOpen||(e.target as HTMLElement)?.matches('input,textarea,select,button'))return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();keys.add(k);updateKeys();}if(k==='shift')keyboardSprint=true;if((k===' '||k==='spacebar')&&!e.repeat){e.preventDefault();triggerJump();}if(k==='e'&&activeAction&&!e.repeat){e.preventDefault();interaction.click();}},{signal:abort.signal});
  window.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='shift')keyboardSprint=false;if(keys.delete(e.key.toLowerCase()))updateKeys();},{signal:abort.signal});const clearInput=()=>{keys.clear();keyboardSprint=false;release();velocity.set(0,0,0);endPowers();transition?.stop();};window.addEventListener('blur',clearInput,{signal:abort.signal});document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();},{signal:abort.signal});
  clearTokyoInput=clearInput;
  interaction.onclick=()=>{if(!activeAction||!avatarRuntime||cityPowers?.flying||cityPowers?.landing)return;const a=nearbyAction(definition.actions,avatarRuntime.root.position.x,avatarRuntime.root.position.z);if(!a||a.id!==activeAction.id)return;if(a.effect==='lighting'){if(residenceSaving)return;residence={...residence,lighting:evening?'daylight':'evening'};applyResidence();const light=root.querySelector<HTMLSelectElement>('#rbResidenceLighting');if(light)light.value=residence.lighting;const status=root.querySelector<HTMLElement>('#rbResidenceStatus');if(status)status.textContent='Unsaved lighting preview • use Save Residence';interaction.textContent=evening?'SWITCH TO DAYLIGHT':'SWITCH TO EVENING';}else if(a.href&&delivery?.enteredGate(a.id)!==false)location.assign(a.href);};

  root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => {
    button.onclick = () => {
      const action = button.dataset.action;
      if(action==='jump')triggerJump();
      if (action === 'run') {
        sprint = !sprint;
        button.classList.toggle('active', sprint);button.setAttribute('aria-pressed',String(sprint));
      }
      if(action==='power'){
        if(cityPowers){if(cityPowers.flying)cityPowers.end();else powerDeck?.toggle();}
        else if(grounded)powerTimer=2.4;
      }
      if (action === 'idle') {
        joyX = 0;
        joyY = 0;
        sprint = false;keyboardSprint=false;
        endPowers();
        velocity.set(0, 0, 0);
        const sprintButton=root.querySelector<HTMLButtonElement>('[data-action="run"]');sprintButton?.classList.remove('active');sprintButton?.setAttribute('aria-pressed','false');release();keys.clear();
      }
    };
  });

  resize = () => {
    if (!renderer) return;
    const rect = canvas.getBoundingClientRect();
    const limit=mobile?phoneLimit:district==='city'?cityBudget.edge:1440;const pixelBudget=district==='city'?cityBudget.pixels:mobile?device.adaptivePixels:1500000;
    const sampling=district==='city'?cityBudget.dpr:mobile?1.6:quality.dpr;const extent=studioRenderExtent(rect.width,rect.height,Math.min(devicePixelRatio||1,sampling),limit,renderScale,pixelBudget);if(!extent)return;const w=extent.width,h=extent.height;canvas.dataset.rbRenderPixels=String(w*h);if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);if(typeof ResizeObserver==='function'){observer=new ResizeObserver(resize);observer.observe(canvas);}if(typeof IntersectionObserver==='function'){worldVisibility=new IntersectionObserver(entries=>{worldVisible=entries[0]?.isIntersecting??true;if(!worldVisible)clearInput();syncFrames();},{threshold:.02});worldVisibility.observe(canvas);}
  resize();
  cameraTools.forEach(b=>b.onclick=()=>{if(b.dataset.camera==='turn'){clearCityLook?.();requestedYaw=wrapCityYaw(requestedYaw+Math.PI/2);return;}cameraMode=b.dataset.camera==='wide'?'wide':'close';cameraTools.forEach(t=>{if(t.dataset.camera!=='turn')t.setAttribute('aria-pressed',String(t===b));});});

  const targetCamera = new THREE.Vector3();
  const cameraLook = new THREE.Vector3();
  camera.position.set(definition.spawn[0],1.65,definition.spawn[1]+3.1);camera.lookAt(definition.spawn[0],avatarRuntime.height*.52,definition.spawn[1]);
  let activeMotion: ReturnType<typeof chooseWorldMotion> = 'idle';
  let cityLobby:ReturnType<typeof mountCityLobby>|undefined;
  const presence=createWorldPresence(scene,district,user.id,()=>avatarRuntime?{x:avatarRuntime.root.position.x,y:Math.min(4,Math.max(0,avatarRuntime.root.position.y)),z:avatarRuntime.root.position.z,yaw:Math.atan2(Math.sin(avatarRuntime.root.rotation.y),Math.cos(avatarRuntime.root.rotation.y)),motion:activeMotion}:null,s=>{if(cityLobby){cityLobby.handlePresence(s);return;}const el=root.querySelector<HTMLElement>('#rbPresenceStatus');if(el)el.textContent=s;});
  const lobbyHost=root.querySelector<HTMLElement>('#alCityLobby');if(lobbyHost)cityLobby=mountCityLobby(lobbyHost,{userId:user.id,signal:abort.signal,presence,canUse:isCurrent});
  const toggle=root.querySelector<HTMLInputElement>('#rbPresence');if(toggle){toggle.disabled=!original;toggle.onchange=()=>{if(toggle.checked)presence.start();else presence.stop();};document.addEventListener('visibilitychange',()=>{if(document.hidden&&toggle.checked){toggle.checked=false;presence.stop();}},{signal:abort.signal});}
  const recording=root.querySelector<HTMLElement>('#rbRecording');const stopRecording=recording?mountRecordingConsole(recording):()=>{};let lifeStopped=false;stopLife=()=>{if(lifeStopped)return;lifeStopped=true;cityLobby?.dispose();presence.dispose();stopRecording();if(toggle){toggle.checked=false;toggle.disabled=true;}};
  let lastGuide=0;
  let drawCost=0;let lastRenderTelemetry=0;

  let lastFrame=0;
  const skyDome=world.getObjectByName('rb-cinematic-sky');
  canvas.dataset.rbStaticParts=String(world.userData.batchedParts??0);
  canvas.dataset.rbStaticBatches=String(world.userData.partBatches??0);
  const loop = (now=0) => {
    if (disposed || graphicsFailed || !avatarRuntime || !renderer || document.hidden || !worldVisible) return;if(lastFrame&&now-lastFrame<frameInterval)return;
    const interval=lastFrame?now-lastFrame:0;lastFrame=now;if(interval>0&&interval<250){averageFrame+=(interval-averageFrame)*.08;frameSamples++;}
    if(!tokyoOpen&&mobile&&interval>0&&interval<250){const next=mobilePacer.update(now,drawCost,averageFrame);frameInterval=next.interval;if(next.edge!==phoneLimit){phoneLimit=next.edge;resize();}}
    else if(!mobile&&frameSamples>=90&&now-lastAdapt>3000){lastAdapt=now;const next=nextRenderScale(renderScale,averageFrame,frameSamples,false);if(Math.abs(next-renderScale)>.01){renderScale=next;resize();}}
    if(now-lastTelemetry>1000){lastTelemetry=now;const status=root.querySelector<HTMLElement>('#alPerformance');if(status&&status.closest("details")?.open)status.textContent='~'+Math.round(1000/averageFrame)+' fps · '+canvas.width+' × '+canvas.height+' px';}
    const drawStarted=performance.now();const dt=Math.min(interval/1000,.075);cameraYaw=smoothWorldHeading(cameraYaw,requestedYaw,dt,reducedFx.matches);
    try{
    if(!reducedFx.matches)world?.userData.tickFoliage?.(dt);if(district==='city'&&now-lastCityLight>60000){lastCityLight=now;applyExperience(experience);}
    cityPowers?.tick(dt);
    const input=radialInput(joyX,joyY),inputMagnitude=input.magnitude;
    const moving=inputMagnitude>0;
    if(moving)powerTimer=0;
    const sprinting=sprint||keyboardSprint||cityPowers?.speed===true;const nominal=avatarRuntime.locomotionSpeed?.[sprinting?'run':'walk']??(sprinting?3.8:1.9);
    const normalSpeed=Math.min(sprinting?sprintSpeed:moveSpeed,nominal*1.28);
    const topSpeed=cityPowers?.speed?Math.min(8.8,normalSpeed*1.66):cityPowers?.flying?3.7:normalSpeed;

    desiredVelocity.set(input.x,0,input.y).applyAxisAngle(verticalAxis,cameraYaw).multiplyScalar(topSpeed);
    const rate=moving?acceleration:deceleration,stepX=dampedTravel(velocity.x,desiredVelocity.x,rate,dt),stepZ=dampedTravel(velocity.z,desiredVelocity.z,rate,dt);velocity.set(stepX.velocity,0,stepZ.velocity);
    const position=avatarRuntime.root.position;const ox=position.x,oz=position.z;const [nx,nz]=moveWithinWorld(ox,oz,stepX.travel,stepZ.travel,definition.bounds,districtScene.obstacles);position.x=nx;position.z=nz;
    if(Math.abs(nx-ox-stepX.travel)>1e-5)velocity.x=0;if(Math.abs(nz-oz-stepZ.travel)>1e-5)velocity.z=0;
    const actualSpeed=Math.hypot(nx-ox,nz-oz)/Math.max(dt,.001);
    cityLocals?.tick(dt,now,nx,nz,reducedFx.matches);
    const nearby=cityPowers?.flying||cityPowers?.landing?undefined:nearbyAction(definition.actions,nx,nz);if(nearby?.id!==activeAction?.id){activeAction=nearby;root.querySelector<HTMLElement>('#alActionTitle')!.textContent=nearby?.label??'Explore the environment';root.querySelector<HTMLElement>('#alActionDescription')!.textContent=nearby?.description??definition.description;interaction.disabled=!nearby;interaction.textContent=nearby?(nearby.effect==='lighting'?(evening?'SWITCH TO DAYLIGHT':'SWITCH TO EVENING'):'OPEN '+nearby.label.toUpperCase()):(district==='city'?'WALK TO A GATE':'MOVE TO A MARKER');if(gateEnter){gateEnter.disabled=!nearby;gateEnter.hidden=!nearby;if(nearby)gateEnter.textContent='Enter '+nearby.label;canvas.dataset.rbActiveGate=nearby?.id??'';}}
    if (actualSpeed > .11) {
      if (canvas.dataset.rbMoved!=='true') canvas.dataset.rbMoved='true';
      const targetYaw = Math.atan2(nx-ox,nz-oz);
      const turnBlend = 1-Math.exp(-turnSpeed*dt);
      const deltaYaw=Math.atan2(Math.sin(targetYaw-avatarRuntime.root.rotation.y),Math.cos(targetYaw-avatarRuntime.root.rotation.y));avatarRuntime.root.rotation.y+=deltaYaw*turnBlend;
    }

    if (cityPowers?.flying||cityPowers?.landing) {
      position.y=cityPowers.vertical(position.y,dt);
      grounded=position.y===0&&!cityPowers.flying;
      if(grounded)fireFx('landing');
    } else if (!grounded) {
      const flight=advanceJump(avatarRuntime.root.position.y,verticalVelocity,gravity,dt);avatarRuntime.root.position.y=flight.height;verticalVelocity=flight.velocity;grounded=flight.grounded;if(grounded)fireFx('landing');
    }

    powerTimer = Math.max(0, powerTimer - dt);
    const nextMotion=chooseWorldMotion(grounded,powerTimer,actualSpeed,sprinting,avatarRuntime.locomotionSpeed?.walk??1.1,activeMotion);
    if (nextMotion !== activeMotion) {
      activeMotion = nextMotion;if(nextMotion==='power'&&!cityPowers)fireFx('power');
      setAvatarMotion(avatarRuntime, nextMotion,nextMotion==='idle'?.26:nextMotion==='jump'?.12:.24);
      if(experience.behavior!=='manual')avatarRuntime.expression?.(nextMotion==='power'?'confident':nextMotion==='jump'?'surprised':nextMotion==='run'?'focused':'neutral');
      if(experience.behavior==='guided')root.querySelector<HTMLElement>('#alGuide')!.textContent=nextMotion==='run'?'Sprint active. Release sprint to walk.':nextMotion==='jump'?'Landing returns you to movement.':nextMotion==='power'?'Pose active. You remain in control.':nextMotion==='walk'?'Explore the district or enter Worlds.':'Choose a direction or open Worlds.';
    }
    if(nextMotion==='walk'||nextMotion==='run'){const strideSpeed=avatarRuntime.locomotionSpeed?.[nextMotion]??(nextMotion==='run'?3.8:1.9);playbackRate=smoothPlayback(playbackRate,THREE.MathUtils.clamp(actualSpeed/strideSpeed,.12,1.45),dt);avatarRuntime.currentAction?.setEffectiveTimeScale(playbackRate);}else if(nextMotion==='jump'&&avatarRuntime.currentAction){avatarRuntime.currentAction.setEffectiveTimeScale(THREE.MathUtils.clamp(avatarRuntime.currentAction.getClip().duration/Math.max(.3,2*jumpForce/gravity),.6,2));}
    if(nextMotion==='idle')playbackRate=1;
    if(cityPowers){const flightLean=cityPowers.flying&&!reducedFx.matches?Math.min(.24,actualSpeed*.073):0;avatarRuntime.root.rotation.x+= (flightLean-avatarRuntime.root.rotation.x)*(-Math.expm1(-8*dt));}
    avatarRuntime.lookAt?.(experience.behavior!=='manual'&&activeMotion==='idle'?camera.position:null);
    feet.restore();updateSkinnedAvatar(avatarRuntime, dt);feet.apply(grounded&&(nextMotion==='walk'||nextMotion==='run'||nextMotion==='idle'));

    const distance=cameraMode==='close'?Math.max(2.3,avatarRuntime.height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*.76)):baseDistance;
    targetCamera.set(position.x+Math.sin(cameraYaw)*distance,position.y+(cameraMode==='close'?avatarRuntime.height*.91:baseHeight),position.z+Math.cos(cameraYaw)*distance);
    if(district!=='city'){targetCamera.z=THREE.MathUtils.clamp(targetCamera.z,definition.bounds.minZ+.15,8.5);targetCamera.x=THREE.MathUtils.clamp(targetCamera.x,-5.65,5.65);}
    const clearance=cameraClearance(position.x,position.z,targetCamera.x,targetCamera.z,districtScene.obstacles);targetCamera.x=position.x+(targetCamera.x-position.x)*clearance;targetCamera.z=position.z+(targetCamera.z-position.z)*clearance;
    // Collision moves inward immediately; outward motion eases back to the preferred view.
    if(clearance<.99||reducedFx.matches)camera.position.copy(targetCamera);else camera.position.lerp(targetCamera,1-Math.exp(-6.5*dt));
    const [safeX,safeZ]=clearWorldView(position.x,position.z,camera.position.x,camera.position.z,districtScene.obstacles);camera.position.x=safeX;camera.position.z=safeZ;
    cameraLook.set(position.x,position.y+avatarRuntime.height*.58,position.z);
    contact.position.set(position.x,.025,position.z);contact.material.opacity=Math.max(.13,1-position.y*.8);
    if(district==='city'){
      const airborne=Math.max(0,position.y);contact.scale.set(1+airborne*.20,1+airborne*.32,1);
      if(canvas.dataset.rbVisualMode!=='fantasy'){
        // Rotate the existing soft fill toward the viewer instead of adding a
        // light or relying on a costly mobile shadow pass behind the avatar.
        fill.position.set(2.2+Math.sin(cameraYaw)*4,3.8,1.8+Math.cos(cameraYaw)*4);
      }
    }
    camera.lookAt(cameraLook);
    if(district==='city'&&now-lastRenderTelemetry>=1000)canvas.dataset.rbCityHeading=cameraYaw.toFixed(3);
    if(cityPowers&&powerDeck&&powerFx){
      const effect=cityPowers.active;
      if(effect)powerFx.tick(effect.power,effect.age,position,avatarRuntime.root.rotation.y,reducedFx.matches);
      else if(powerFx.group.visible)powerFx.hide();
      const powerState=effect?.power.id??(cityPowers.landing?'landing':cityPowers.cooling?'recovering':'ready');
      if(canvas.dataset.rbCityPower!==powerState){
        canvas.dataset.rbCityPower=powerState;powerDeck.setFlight(cityPowers.flying);
        powerDeck.setCue(cityPowers.flying?'Flight · steer with the stick or tap Land':cityPowers.landing?'Landing…':cityPowers.cooling?'Power recharging…':effect?.power.id==='speed'?'Speed · move to use the boost':effect?effect.power.label+' active':'');
      }
      // Local-only diagnostics: do not publish effects to existing presence.
      if(effect||cityPowers.landing||canvas.dataset.rbCityPowerHeight!=='0.00')canvas.dataset.rbCityPowerHeight=position.y.toFixed(2);
      if(cityPowers.speed)canvas.dataset.rbCityPowerSpeed=actualSpeed.toFixed(2);
    }

    districtScene.tick(now/1000,activeAction?.id,camera.quaternion,cityWayfinder?.targetId);presence.tick(dt,now/1000);
    if(relay&&relayMarker){
      relay.tick(now,{x:position.x,y:position.y,z:position.z,grounded});
      const nextRing=relay.target();relayMarker.visible=!!nextRing;
      if(nextRing){relayMarker.position.set(nextRing.x,0,nextRing.z);}
    }
    const deliveryArrival=delivery?.tick();
    const deliveryTarget=delivery?.target();
    if(deliveryMarker){deliveryMarker.visible=!!deliveryTarget;if(deliveryTarget)deliveryMarker.position.set(deliveryTarget.x,.052,deliveryTarget.z);}
    cityWayfinder?.tick(now,position,cameraYaw,deliveryArrival??activeAction?.id);
    if(district==='creative'&&now-lastGuide>500){lastGuide=now;const guide=root.querySelector<HTMLElement>('#rbWayfinder'),selection=root.querySelector<HTMLSelectElement>('#rbTarget');if(guide){const p=avatarRuntime.root.position;const target=definition.actions.find(a=>a.id===selection?.value)??[...definition.actions].sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];if(target){const distance=Math.hypot(target.x-p.x,target.z-p.z);const direction=target.z<p.z?'ahead (north)':'behind (south)';guide.textContent=target.label+' · '+distance.toFixed(1)+' m · '+(distance<1.85?'within interaction range':direction+' / '+(target.x<p.x?'west':'east'));}}}
    if(skyDome)skyDome.position.copy(camera.position);
    if(!mobile){sun.position.set(position.x-9,9,position.z+6);sun.target.position.set(position.x,0,position.z);sun.target.updateMatrixWorld();}
    transition?.tick(dt,reducedFx.matches);const effectState=transition?.active?'active':'idle';if(canvas.dataset.rbTransitionFx!==effectState)canvas.dataset.rbTransitionFx=effectState;
    // Keep mission timing and presence running, but don’t draw behind the modal.
    if(tokyoOpen){if(canvas.dataset.rbTokyoDraw!=='paused')canvas.dataset.rbTokyoDraw='paused';return;}
    if(canvas.dataset.rbTokyoDraw==='paused')delete canvas.dataset.rbTokyoDraw;
    renderer.render(scene, camera);drawCost+=.12*(performance.now()-drawStarted-drawCost);if(canvas.dataset.rbRenderState!=='frame-rendered'||now-lastRenderTelemetry>=1000){lastRenderTelemetry=now;canvas.dataset.rbFrameInterval=String(frameInterval);canvas.dataset.rbMotion=activeMotion;canvas.dataset.rbDrawCalls=String(renderer.info.render.calls);canvas.dataset.rbTriangles=String(renderer.info.render.triangles);canvas.dataset.rbResolution=canvas.width+'×'+canvas.height;canvas.dataset.rbRenderState='frame-rendered';canvas.dataset.rbDistrict=district;canvas.dataset.rbVehicleAsset=district==='city'?'native-street':'none';}
    }catch(error){failure('Graphics stopped. Saved appearance is unchanged.');console.warn('[Avatar Lobby]',error);}
  };
  if(district==='personal'){
    const swapFit=(next:SkinnedAvatarRuntime)=>{
      const previous=avatarRuntime!;
      feet.restore();
      next.root.position.copy(previous.root.position);
      next.root.rotation.copy(previous.root.rotation);
      setAvatarMotion(next,activeMotion,0);
      scene.remove(previous.root);
      scene.add(next.root);
      avatarRuntime=next;
      feet=createFootContact(next.root);
      prepareFit(next);
      return previous;
    };
    const canPreview=()=>isCurrent()&&!graphicsFailed&&getAuthSnapshot().user?.id===user.id;
    let identity=snap;
    mountLobbyCloset(root,character,{
      current:canPreview,
      async preview(candidate){
        const fitted=await createTexturedAvatar(gender,candidate.look,build,'auto','motion');
        if(!canPreview()){disposeSkinnedAvatar(fitted);throw Error('3D or Rich ID is unavailable.');}
        const previous=swapFit(fitted);
        if(parkedAvatar)disposeSkinnedAvatar(previous);
        else parkedAvatar=previous;
        canvas.dataset.rbWearing=candidate.look.collection;
      },
      restore(saved){
        if(parkedAvatar){const previous=swapFit(parkedAvatar);parkedAvatar=null;disposeSkinnedAvatar(previous);}
        canvas.dataset.rbWearing=saved.look.collection;
      },
      async save(candidate){
        const latest=await readCharacterIdentity(user.id,abort.signal);
        if(!canPreview())throw Error('3D or Rich ID is unavailable.');
        // Do not replace a newer look saved in Studio or on another device.
        if(latest.loadout.id!==identity.loadout.id||
          JSON.stringify(savedCharacter(latest))!==JSON.stringify(savedCharacter(identity))){
          throw Error('Your saved look changed elsewhere. Reopen the Lobby before saving.');
        }
        identity=await saveCharacterIdentity(user.id,candidate,latest);
        if(isCurrent()){
          if(parkedAvatar){disposeSkinnedAvatar(parkedAvatar);parkedAvatar=null;}
          const saved=savedCharacter(identity);
          canvas.dataset.rbModelState='textured-human';
          root.querySelector<HTMLElement>('#alIdentityMode')!.textContent='RICH ID • SAVED';
          root.querySelector<HTMLElement>('#alIdentityLook')!.textContent=build.toUpperCase()+' · '+lookTitle(saved.look);
          publishSectionUpdate('avatar-characters');
          return saved;
        }
        return savedCharacter(identity);
      }
    });
  }
  const frames=renderScheduler(loop,cb=>requestAnimationFrame(cb),id=>cancelAnimationFrame(id));stopFrames=frames.stop;syncFrames=()=>{lastFrame=0;mobilePacer.resetSamples();frames.setVisible(!disposed&&!graphicsFailed&&!document.hidden&&worldVisible);};document.addEventListener('visibilitychange',syncFrames,{signal:abort.signal});syncFrames();
}
