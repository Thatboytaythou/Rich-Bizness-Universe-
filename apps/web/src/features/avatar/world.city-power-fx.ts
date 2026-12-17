import * as THREE from 'three';
import type {CityPower} from './world.city-powers';

const tau=2*Math.PI;
const frac=(v:number)=>v-Math.floor(v);
export function createCityPowerFx(constrained:boolean,mobile:boolean) {
  const group=new THREE.Group();group.name='rb-city-power-fx';group.visible=false;
  const size=constrained?20:mobile?42:68;
  const shapes=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:0xffffff}),size);
  shapes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);shapes.frustumCulled=false;group.add(shapes);
  const ribbon=new THREE.Mesh(new THREE.RingGeometry(.83,1,48),new THREE.MeshBasicMaterial({color:0xffd88a,side:THREE.DoubleSide,transparent:true,opacity:.34,depthWrite:false}));
  ribbon.rotation.x=-Math.PI/2;group.add(ribbon);
  const part=new THREE.Object3D(), color=new THREE.Color(), tint=new THREE.Color(), tip=new THREE.Color(0xffecd5);
  let current:CityPower['id']|undefined;
  const hide=()=>{group.visible=false;current=undefined;};
  return {group,size,hide,tick(power:CityPower,age:number,origin:THREE.Vector3,yaw:number,reduced:boolean){
    if(reduced){hide();return;}
    const u=Math.min(1,age/power.duration), scale=Math.max(.001,Math.min(1,age*9,(1-u)*5));
    const attached=power.id==='flight'||power.id==='speed'||power.id==='air'||power.id==='light';
    if(current!==power.id||attached){group.position.copy(origin);if(power.id==='air')group.position.y=0;group.rotation.y=yaw;}
    if(current!==power.id){
      current=power.id;tint.setHex(power.color);ribbon.material.color.copy(tint);
      for(let i=0;i<size;i++){color.copy(tint).lerp(tip,frac(i*.618)*.52);shapes.setColorAt(i,color);}
      if(shapes.instanceColor)shapes.instanceColor.needsUpdate=true;
    }
    ribbon.visible=power.id==='earth'||power.id==='light'||power.id==='air'||power.id==='water';
    ribbon.position.y=power.id==='light'?1.12:.045;
    ribbon.scale.setScalar(.32+u*(power.id==='air'?2.25:1.38));ribbon.material.opacity=.32*scale;
    for(let i=0;i<size;i++){
      const s=frac(i*.618034+.07),p=frac(i*.754877+.11),r=frac(i*.414214+.14),a=tau*s;
      let x=0,y=.1,z=0,h=.1,w=.07,d=.07;
      switch(power.id){
        case 'fire': {const phase=frac(age*(.64+p*.22)+r),angle=a+phase*4;const radius=(.35+p*.65)*(1-.65*phase);x=Math.cos(angle)*radius;z=Math.sin(angle)*radius;y=.03+phase*2.3;w=d=(.028+p*.076)*(1-phase*.78);h=w*(1.8+r);break;}
        case 'water': {const t=frac(r+age*.7),spread=.20+t*(.9+p*.8);x=Math.sin(a)*spread;z=Math.cos(a)*spread;y=.08+Math.sin(t*Math.PI)*(1.05+p*.85);w=d=.035+p*.023;h=.08+r*.10;break;}
        case 'air': {const t=frac(p+age*.62),angle=a+age*3.2,spread=.28+t*1.7;x=Math.cos(angle)*spread;z=Math.sin(angle)*spread;y=.1+t*.72;w=.18+r*.16;h=d=.018;break;}
        case 'earth': {const spread=.68+p*.61+u*.32;x=Math.cos(a)*spread;z=Math.sin(a)*spread;y=Math.max(.025,.12+Math.sin(u*Math.PI)*(.16+p*.45)-Math.max(0,u-.64));w=.1+r*.135;d=.099+p*.125;h=.085+r*.24;break;}
        case 'speed': {const t=frac(age*(1.22+p*.4)+s);x=(r-.5)*1.34;z=-.2-t*2.7;y=.13+p*.95;w=.024;h=.029;d=(.20+r*.49)*(1-t*.55);break;}
        case 'flight': {const t=frac(age*.53+s);const angle=a+age*.82;x=Math.cos(angle)*(.3+p*.49);z=Math.sin(angle)*(.3+p*.46);y=-.06-t*1.35;w=d=.045+r*.041;h=.07+r*.23;break;}
        case 'lightning': {const lane=i%4,k=Math.floor(i/4)/Math.ceil(size/4),angle=lane*Math.PI/2+.27,v=Math.sin(16*k+lane*4)*.25;const reach=.12+k*1.26;x=Math.cos(angle)*reach+Math.sin(angle)*v;z=Math.sin(angle)*reach-Math.cos(angle)*v;y=1.85*(1-k)+.09;w=.034;d=.044;h=.20+r*.08;break;}
        case 'light': {const angle=a+age*.42,rad=.54+(p+.66)*u;x=Math.cos(angle)*rad;z=Math.sin(angle)*rad;y=.92+Math.sin(a*2)*.49+r*.46;w=.039;h=.08+p*.2;d=.036;break;}
      }
      part.position.set(x,y,z);part.rotation.set(power.id==='earth'?a+age*.6:0,a, power.id==='lightning'?Math.sin(a)*.63:0);
      if(power.id==='speed')part.rotation.set(0,0,0);
      part.scale.set(w*scale,h*scale,d*scale);part.updateMatrix();shapes.setMatrixAt(i,part.matrix);
    }
    shapes.instanceMatrix.needsUpdate=true;group.visible=true;
  }};
}
