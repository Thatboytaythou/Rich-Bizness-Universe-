import * as THREE from 'three';
import {supabase} from '../../core/supabase/client';
import {getAuthSnapshot} from '../../core/auth/auth-store';
import type {District} from './world.catalog';
import type {AvatarMotion} from './avatar.skinned.runtime';

type Pose={x:number;y:number;z:number;yaw:number;motion:AvatarMotion};
type Row=Pose&{user_id:string;session_id:string;district:string;updated_at:string};
type Peer={position:THREE.Vector3;target:THREE.Vector3;heading:number;yaw:number;motion:string;expires:number;color:number};
const MAX_PEERS=12;
const COLORS=[0x417764,0x466999,0x85722f,0x705485,0x8b5c4b,0x2d7a7c] as const;
export function createWorldPresence(scene:THREE.Scene,district:District,userId:string,pose:()=>Pose|null,status:(s:string)=>void){
  let enabled=false,busy=false,reading=false,generation=0,timer=0,readTimer=0;
  let lastSent:Pose|null=null,lastPublishedAt=0;
  let session='',channel:ReturnType<typeof supabase.channel>|null=null;
  let request:AbortController|null=null;
  const peers=new Map<string,Peer>();
  const root=new THREE.Group();root.name='rb-live-member-proxies';scene.add(root);
  const material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.72});
  const accent=new THREE.MeshStandardMaterial({color:0xe0bc72,roughness:.55});
  const sphere=new THREE.SphereGeometry(.13,10,8),body=new THREE.CapsuleGeometry(.19,.46,3,8),limb=new THREE.CapsuleGeometry(.075,.34,3,6),ringGeo=new THREE.TorusGeometry(.37,.025,5,20);
  const batch=(geometry:THREE.BufferGeometry,mat:THREE.Material,capacity:number)=>{
    const mesh=new THREE.InstancedMesh(geometry,mat,capacity);mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);return mesh;
  };
  const torsos=batch(body,material,MAX_PEERS),heads=batch(sphere,accent,MAX_PEERS),limbs=batch(limb,material,MAX_PEERS*4),rings=batch(ringGeo,accent,MAX_PEERS);
  root.visible=false;
  const bodyPivot=new THREE.Object3D(),part=new THREE.Object3D(),matrix=new THREE.Matrix4(),c=new THREE.Color();
  const marker=(row:Row):Peer=>{
    const position=new THREE.Vector3(row.x,row.y,row.z);
    const seed=row.user_id.split('').reduce((n,l)=>n+l.charCodeAt(0),0);
    return {position,target:position.clone(),heading:row.yaw,yaw:row.yaw,motion:row.motion,expires:Date.parse(row.updated_at)+25000,color:COLORS[seed%COLORS.length]??0x417764};
  };
  const clear=()=>{peers.clear();root.visible=false;};
  const place=(mesh:THREE.InstancedMesh,index:number,x:number,y:number,z:number,rx=0)=>{
    part.position.set(x,y,z);part.rotation.set(rx,0,0);part.updateMatrix();
    matrix.multiplyMatrices(bodyPivot.matrix,part.matrix);mesh.setMatrixAt(index,matrix);
  };
  let presentedCount=0;
  const tick=(dt:number,time:number)=>{
    if(!enabled||!peers.size)return;
    const now=Date.now(),follow=-Math.expm1(-5*dt),turn=-Math.expm1(-7*dt);
    let i=0;
    for(const [id,p] of peers){
      if(now>=p.expires){peers.delete(id);continue;}
      p.position.lerp(p.target,follow);
      const angle=Math.atan2(Math.sin(p.yaw-p.heading),Math.cos(p.yaw-p.heading));p.heading+=angle*turn;
      bodyPivot.position.copy(p.position);bodyPivot.rotation.y=p.heading;bodyPivot.updateMatrix();
      place(torsos,i,0,1.02,0);place(heads,i,0,1.53,0);place(rings,i,0,.035,0,-Math.PI/2);
      const walk=p.motion==='walk'||p.motion==='run',swing=walk?Math.sin(time*(p.motion==='run'?10:6))*.42:0;
      const stride=Math.sin(swing)*.23;
      place(limbs,i*4,-.10,.45,-stride,swing);place(limbs,i*4+1,.10,.45,stride,-swing);
      place(limbs,i*4+2,-.28,1.02,stride*.58,-swing*.6);place(limbs,i*4+3,.28,1.02,-stride*.58,swing*.6);
      torsos.setColorAt(i,c.setHex(p.color));for(let leg=0;leg<4;leg++)limbs.setColorAt(i*4+leg,c);
      i++;
    }
    torsos.count=heads.count=rings.count=i;limbs.count=i*4;root.visible=i>0;
    for(const mesh of [torsos,heads,limbs,rings])mesh.instanceMatrix.needsUpdate=true;
    if(torsos.instanceColor)torsos.instanceColor.needsUpdate=true;if(limbs.instanceColor)limbs.instanceColor.needsUpdate=true;
    if(presentedCount!==peers.size){presentedCount=peers.size;status('Live public presence · '+peers.size+' other member'+(peers.size===1?'':'s')+' · simplified avatars');}
  };
  const accept=(rows:Row[])=>{
    if(!enabled)return;
    const valid=rows.filter(r=>typeof r.user_id==='string'&&r.user_id!==userId&&r.district===district&&[r.x,r.y,r.z,r.yaw].every(Number.isFinite)&&Date.parse(r.updated_at)>Date.now()-25000).slice(0,MAX_PEERS);
    const ids=new Set(valid.map(r=>r.user_id));
    for(const id of peers.keys())if(!ids.has(id))peers.delete(id);
    for(const row of valid){const p=peers.get(row.user_id)??marker(row);p.target.set(row.x,row.y,row.z);p.yaw=row.yaw;p.motion=row.motion;p.expires=Date.parse(row.updated_at)+25000;peers.set(row.user_id,p);}
    if(!peers.size)root.visible=false;presentedCount=peers.size;
    status('Live public presence · '+peers.size+' other member'+(peers.size===1?'':'s')+' · simplified avatars');
  };
  const read=async()=>{
    if(!enabled||!lastSent||reading||document.hidden||getAuthSnapshot().user?.id!==userId)return;
    reading=true;const g=generation;
    try{const {data,error}=await supabase.from('rb_world_presence').select('user_id,session_id,district,x,y,z,yaw,motion,updated_at').eq('district',district).neq('user_id',userId).gt('updated_at',new Date(Date.now()-25000).toISOString()).order('updated_at',{ascending:false}).limit(MAX_PEERS).abortSignal(request!.signal);
    if(g!==generation||!enabled)return;if(error){status('Presence read unavailable');return;}accept((data??[]) as Row[]);
    }catch{if(g===generation&&enabled)status('Presence connection interrupted');}finally{if(g===generation)reading=false;}
  };
  const publish=async()=>{
    if(!enabled||busy||document.hidden||getAuthSnapshot().user?.id!==userId)return;const value=pose();if(!value)return;
    const similar=lastSent&&Math.abs(value.x-lastSent.x)<.06&&Math.abs(value.y-lastSent.y)<.05&&Math.abs(value.z-lastSent.z)<.06&&Math.abs(value.yaw-lastSent.yaw)<.055&&value.motion===lastSent.motion;
    if(similar&&Date.now()-lastPublishedAt<9000)return;
    busy=true;const g=generation;
    try{const {error}=await supabase.from('rb_world_presence').upsert({user_id:userId,session_id:session,district,...value},{onConflict:'user_id'}).abortSignal(request!.signal);if(g!==generation||!enabled)return;if(error){status('Presence write unavailable');return;}
      const first=lastSent===null;lastSent=value;lastPublishedAt=Date.now();if(first)void read();}
    catch{if(g===generation&&enabled)status('Presence write interrupted');}finally{if(g===generation)busy=false;}
  };
  const stop=()=>{
    if(!enabled)return;enabled=false;generation++;clearInterval(timer);clearInterval(readTimer);request?.abort();request=null;busy=false;reading=false;lastSent=null;lastPublishedAt=0;
    if(channel){void supabase.removeChannel(channel);channel=null;}clear();const old=session;
    void supabase.from('rb_world_presence').delete().eq('user_id',userId).eq('session_id',old).then(()=>{});
    status('Solo mode · your movement is not shared');
  };
  const start=()=>{
    if(enabled||district==='personal'||getAuthSnapshot().user?.id!==userId||document.hidden||!pose())return false;
    try{session=crypto.randomUUID();}catch{return false;}
    enabled=true;generation++;request=new AbortController();status('Connecting public presence…');
    try{channel=supabase.channel('rb-world-'+district+'-'+session).on('postgres_changes',{event:'*',schema:'public',table:'rb_world_presence',filter:'district=eq.'+district},()=>void read()).subscribe(s=>{if(enabled&&s==='SUBSCRIBED')void read();});}catch{channel=null;}
    void publish();timer=window.setInterval(()=>void publish(),1500);readTimer=window.setInterval(()=>void read(),5000);
    return true;
  };
  return {start,stop,tick,dispose:()=>{stop();root.removeFromParent();for(const mesh of [torsos,heads,limbs,rings])mesh.dispose();sphere.dispose();body.dispose();limb.dispose();ringGeo.dispose();material.dispose();accent.dispose();}};
}
