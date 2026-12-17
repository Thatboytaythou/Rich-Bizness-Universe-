import * as THREE from 'three';
import type {Bounds} from './world.catalog';
import {CITY_VENDOR_SPOT} from './world.delivery.ts';
type Role='courier'|'phone'|'neighbor'|'vendor'|'walker';
type Local={role:Role;x:number;z:number;end?:number;heading:number;outfit:number;pants:number;skin:number;hair:number;prop:number;height:number;offset:number};
const LOCALS:readonly Local[]=[
 {role:'courier',x:-4.95,z:-3.35,end:-12.6,heading:0,outfit:0x397466,pants:0x253446,skin:0x986648,hair:0x211513,prop:0xb18a60,height:1.78,offset:3},
 {role:'phone',x:4.05,z:-6.4,heading:-1.14,outfit:0x91595b,pants:0x39434a,skin:0xb8815e,hair:0x39281d,prop:0x183c51,height:1.66,offset:8},
 {role:'neighbor',x:-3.65,z:-23.3,heading:1.4,outfit:0x476b8a,pants:0x322b31,skin:0x75472f,hair:0x16131a,prop:0,height:1.7,offset:1.4},
 {role:'neighbor',x:-2.72,z:-23.15,heading:-1.73,outfit:0xcba36d,pants:0x46485a,skin:0xb77c59,hair:0x332418,prop:0,height:1.82,offset:4.6},
 {role:'vendor',...CITY_VENDOR_SPOT,heading:-.98,outfit:0x4b6c62,pants:0x343443,skin:0x8f5f46,hair:0x281c26,prop:0x86624a,height:1.76,offset:6.5},
 {role:'walker',x:-3.95,z:-34.5,end:-45.4,heading:0,outfit:0xa9a297,pants:0x413951,skin:0xa97857,hair:0x332a2c,prop:0,height:1.73,offset:9.8},
 {role:'walker',x:3.75,z:-44.75,end:-56.75,heading:0,outfit:0x826453,pants:0x3d5052,skin:0x6e4938,hair:0x1b1614,prop:0,height:1.86,offset:14.4},
];
const PAD=.37,TAU=2*Math.PI;
const smooth=(n:number)=>n*n*(3-2*n);
const safe=(p:Local,b:Bounds,obstacles:readonly Bounds[])=>{
 // Reject an entire padded route if a gate/car/planter overlaps it.
 const x0=p.x-PAD,x1=p.x+PAD,z0=Math.min(p.z,p.end??p.z)-PAD,z1=Math.max(p.z,p.end??p.z)+PAD;
 return x0>=b.minX&&x1<=b.maxX&&z0>=b.minZ&&z1<=b.maxZ&&!obstacles.some(o=>x0<o.maxX&&x1>o.minX&&z0<o.maxZ&&z1>o.minZ);
};
export function createCityLocals({mobile,constrained,bounds,obstacles}:{mobile:boolean;constrained:boolean;bounds:Bounds;obstacles:readonly Bounds[]}){
 const group=new THREE.Group();group.name='rb-city-locals-ambient-npcs';
 const people=LOCALS.filter(p=>safe(p,bounds,obstacles)).slice(0,constrained?4:mobile?5:7);
 const shared=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.94,metalness:0});
 const geoms=[
  new THREE.LatheGeometry([new THREE.Vector2(0,-.5),new THREE.Vector2(.42,-.5),new THREE.Vector2(.49,.31),new THREE.Vector2(.35,.49),new THREE.Vector2(0,.5)],7),
  new THREE.SphereGeometry(.5,8,5),
  new THREE.CylinderGeometry(.38,.5,1,6,1),
  new THREE.BoxGeometry(1,1,1),
 ];
 const perActor=[1,4,12,3] as const;
 const batches=geoms.map((g,i)=>{
  const mesh=new THREE.InstancedMesh(g,shared,people.length*perActor[i]!);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;
  if(people.length)group.add(mesh);return mesh;
 });
 const dummy=new THREE.Object3D(),rotation=new THREE.Quaternion(),color=new THREE.Color();
 const direction=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),hidden=new THREE.Matrix4().makeScale(0,0,0);
 let actor=0,x=0,z=0,units=1;
 const set=(b:number,n:number,tx:number,ty:number,tz:number,xs:number,ys:number,zs:number,paint:number,segment=false)=>{
  const mesh=batches[b]!,idx=actor*perActor[b]!+n;
  dummy.position.set(tx*units,ty*units,tz*units).applyQuaternion(rotation);dummy.position.x+=x;dummy.position.z+=z;
  dummy.scale.set(xs*units,ys*units,zs*units);
  if(segment)dummy.quaternion.setFromUnitVectors(up,direction).premultiply(rotation);
  else dummy.quaternion.copy(rotation);
  dummy.updateMatrix();mesh.setMatrixAt(idx,dummy.matrix);mesh.setColorAt(idx,color.setHex(paint));
 };
 const joint=(n:number,a:number,b:number,c:number,d:number,e:number,f:number,r:number,paint:number)=>{
  direction.set(d-a,e-b,f-c);const length=direction.length();direction.normalize();
  set(2,n,(a+d)*.5,(b+e)*.5,(c+f)*.5,r,length,r,paint,true);
 };
 let age=0,last=0,until=0,wasReduced=false,disposed=false;
 const paint=(px:number,pz:number,reduced:boolean)=>{
  for(actor=0;actor<people.length;actor++){
   const p=people[actor]!;x=p.x;z=p.z;let yaw=p.heading;units=p.height/1.78;
   const elapsed=age+p.offset;
   let gait=0,walking=false;
   if(p.end!==undefined){
    const length=Math.abs(p.end-z),travel=length/(p.role==='courier'?1.08:.81),rest=2.4;
    const t=elapsed%(2*(travel+rest)),forward=t<travel+rest,quarter=t-(forward?0:travel+rest);
    const progress=Math.min(1,quarter/travel),u=forward?smooth(progress):1-smooth(progress);
    z=THREE.MathUtils.lerp(z,p.end,u);yaw=(p.end<p.z?Math.PI:0)+(forward?0:Math.PI)+Math.PI*smooth(Math.max(0,(quarter-travel)/rest));
    walking=!reduced&&progress>0&&progress<1;gait=u*length*TAU/.94+(forward?0:Math.PI);
   }
   if((x-px)**2+(z-pz)**2>(constrained?24:mobile?33:48)**2){
    batches.forEach((mesh,b)=>{for(let n=0;n<perActor[b]!;n++)mesh.setMatrixAt(actor*perActor[b]!+n,hidden);});continue;
   }
   rotation.setFromAxisAngle(up,yaw);
   const sway=reduced?0:Math.sin(elapsed*2.1)*.022,bob=walking?.017*Math.abs(Math.sin(gait)):sway*.32;
   const skin=p.skin,coat=p.outfit,pants=p.pants;
   set(0,0,0,1.2+bob,0,.46,.59,.26,coat);
   set(1,0,0,1.585+bob,.009,.225,.30,.205,skin);
   set(1,1,0,1.674+bob,-.022,.227,.154,.203,p.hair);
   set(1,2,-.112,1.568+bob,.004,.04,.076,.047,skin);
   set(1,3,.112,1.568+bob,.004,.04,.076,.047,skin);
   joint(0,0,1.40+bob,.003,0,1.49+bob,.003,.106,skin);
   joint(1,0,.84+bob,0,0,1.0+bob,0,.35,pants);
   let propX=0,propY=0,propZ=0;
   for(let i=0;i<2;i++){
    const sign=i?-1:1,stride=walking?sign*Math.sin(gait):0,swing=walking?Math.max(0,sign*Math.cos(gait)):0;
    const hip=sign*.088,kneeY=.46+bob+swing*.08,kneeZ=stride*.10+.045,footY=.052+swing*.093,footZ=stride*.29;
    joint(2+i*5,hip,.94+bob,0,hip,kneeY,kneeZ,.148,pants);
    joint(3+i*5,hip,kneeY,kneeZ,hip,footY+.038,footZ,.12,pants);
    set(3,i,hip,footY,footZ+.04,.13,.086,.238,0x202528);
    const phone=i===0&&p.role==='phone',bag=i===0&&p.role==='courier',crate=i===0&&p.role==='vendor';
    const talk=i===0&&p.role==='neighbor'&&(reduced||Math.sin(elapsed*.65)>.15);
    const elbowX=sign*.242,elbowY=(phone?1.12:crate?1.13:talk?1.17:1.12)+bob,elbowZ=phone?.055:crate?.07:talk?.08:-stride*.10;
    const wristX=sign*(phone?.12:crate?.21:talk?.23:.24)+sway,wristY=(phone?1.29:crate?1.02:talk?1.20:.85)+bob;
    const wristZ=phone?.24:crate?.24:talk?.27:bag?.065:-stride*.19;
    joint(4+i*5,sign*.193,1.405+bob,0,elbowX,elbowY,elbowZ,.105,coat);
    joint(5+i*5,elbowX,elbowY,elbowZ,wristX,wristY,wristZ,.073,coat);
    joint(6+i*5,wristX,wristY,wristZ,wristX,wristY-.075,wristZ+.005,.075,skin);
    if(phone||bag||crate){propX=wristX;propY=wristY+(phone?.01:bag?-.139:-.115);propZ=wristZ+(phone?.049:.035);}
   }
   if(p.prop){const phone=p.role==='phone';set(3,2,propX,propY,propZ,phone?.069:.23,phone?.122:.18,phone?.022:.165,p.prop);}
   else batches[3]!.setMatrixAt(actor*3+2,hidden);
  }
  for(const mesh of batches){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 };
 paint(0,1.6,true);
 const tick=(dt:number,nowMs:number,playerX:number,playerZ:number,reducedMotion=false)=>{
  if(disposed||!people.length||!Number.isFinite(dt)||!Number.isFinite(nowMs)||!Number.isFinite(playerX)||!Number.isFinite(playerZ))return;
  if(!reducedMotion)age+=Math.max(0,Math.min(dt,.1));
  const changed=reducedMotion!==wasReduced;
  if(nowMs<until&&!changed)return;
  if(reducedMotion&&!changed&&nowMs-last<250)return;
  last=nowMs;until=nowMs+(constrained?83:mobile?50:32);wasReduced=reducedMotion;
  paint(playerX,playerZ,reducedMotion);
 };
 // Remove before the scene's common object cleanup to prevent double disposal.
 const dispose=()=>{if(disposed)return;disposed=true;group.removeFromParent();for(const m of batches)m.dispose();for(const g of geoms)g.dispose();shared.dispose();};
 return {group,tick,dispose,count:people.length,draws:people.length?4:0,triangles:people.length*geoms.reduce((sum,g,i)=>sum+(g.getIndex()?.count??g.getAttribute('position').count)/3*perActor[i]!,0)};
}
