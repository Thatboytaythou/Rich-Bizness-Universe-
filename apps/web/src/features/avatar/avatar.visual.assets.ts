import * as THREE from 'three';
// Original geometry, in metres, with no downloaded asset or additional render pass.
export function automotiveShell(sections:readonly (readonly [number,number,number,number])[],segments=24){
 const v:number[]=[],uv:number[]=[],ix:number[]=[];
 for(const [j,[z,w,base,top]] of sections.entries()){for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2;v.push(Math.cos(a)*w,(base+top)/2+Math.sin(a)*(top-base)/2,z);uv.push(i/segments,j/(sections.length-1));}}
 const stride=segments+1;
 for(let j=0;j<sections.length-1;j++)for(let k=0;k<segments;k++){const a=j*stride+k;ix.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);}
 for(let k=1;k<segments-1;k++){ix.push(0,k+1,k);const n=(sections.length-1)*stride;ix.push(n,n+k,n+k+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// A single crown of individually curved leaf blades, repeated through GPU instancing.
export function foliageGeometry(mobile:boolean){
 const v:number[]=[],c:number[]=[],ix:number[]=[];let seed=57231;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const count=mobile?100:190;const up=new THREE.Vector3(0,1,0);
 for(let i=0;i<count;i++){
  const az=rand()*Math.PI*2,y=rand()*2-1,r=Math.sqrt(1-y*y),radius=.45+.53*Math.cbrt(rand());
  const center=new THREE.Vector3(Math.cos(az)*r,y,Math.sin(az)*r).multiplyScalar(radius);
  const along=new THREE.Vector3(Math.cos(az),.25+rand()*.8,Math.sin(az)).normalize();
  const side=new THREE.Vector3().crossVectors(along,up).normalize();const length=.24+rand()*.26,width=.095+rand()*.1;
  const shade=.48+rand()*.46;const col=new THREE.Color().setRGB(.12*shade,.31*shade,.085*shade);
  const base=v.length/3;
  for(const [t,w] of ([[0,0],[.32,-1],[.32,1],[.68,-.72],[.68,.72],[1,0]] as const)){
   const p=center.clone().addScaledVector(along,(t-.5)*length).addScaledVector(side,w*width);p.y+=Math.sin(t*Math.PI)*.055;v.push(p.x,p.y,p.z);const light=w===0?1.16:1;c.push(col.r*light,col.g*light,col.b*light);
  }
  ix.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4,base+3,base+5,base+4);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// A tiny repeating woven normal tile. Existing artist-authored normals always take priority.
export function weaveNormal(){
 const n=64,data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=x*Math.PI/4,b=y*Math.PI/4;const nx=.16*Math.cos(a)*Math.sin(b),ny=.16*Math.sin(a)*Math.cos(b),nz=Math.sqrt(1-nx*nx-ny*ny),i=(y*n+x)*4;data[i]=Math.round(127.5*(nx+1));data[i+1]=Math.round(127.5*(ny+1));data[i+2]=Math.round(127.5*(nz+1));data[i+3]=255;}
 const t=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(20,20);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}

// Parked cars share the same roadway/collision envelope in both quality tiers.
export const STREET_WHEELS={track:.782,axle:1.08,radius:.31,width:.206} as const;
const HALF_WIDTH=.947,ARCH_RADIUS=.348;
export function streetVehicleBody(variant:number,mobile:boolean){
 const base=[
  [-1.78,.67,.35,.55],[-1.58,.84,.26,.67],[-1.43,.91,.24,.745],
  [-1.33,.93,.23,.78],[-1.08,.939,.22,.80],[-.83,.933,.22,.825],[-.73,.925,.22,.85],
  [-.44,.91,.22,.864],[.40,.91,.22,.836],[.73,.925,.22,.788],
  [.83,.936,.22,.756],[1.08,.944,.23,.702],[1.33,.921,.24,.666],[1.43,.90,.26,.645],
  [1.62,.821,.29,.60],[1.75,.685,.34,.51]
 ] as const;
 const sections=base.map(([z,w,b,t],i)=>{const middle=Math.sin(Math.PI*i/(base.length-1));return [z,Math.min(HALF_WIDTH,w+(variant===2?.019*middle:variant===1?-.014*middle:0)),b,t+(variant===1?.045*middle:variant===2?.026*middle:0)] as const;});
 const g=automotiveShell(sections,mobile?14:26),pos=g.getAttribute('position');
 // Highly localized fender shaping opens room for a round tire rather
 // than enclosing the tire behind an uninterrupted, flattened hull.
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),along=Math.abs(Math.abs(z)-STREET_WHEELS.axle);
  if(along>=ARCH_RADIUS||Math.abs(x)<.54||y>.69)continue;
  const opening=Math.min(1,Math.max(0,(Math.abs(x)-.54)/.20));
  const crown=STREET_WHEELS.radius+Math.sqrt(ARCH_RADIUS**2-along**2);
  if(y<crown){
   const lower=Math.max(0,Math.min(1,(.68-y)/.09)),weight=opening*lower;
   pos.setY(i,y+(crown-y)*weight);
  }
 }
 g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}

// A distinguishable roofline and windshield using the prior two cabin draws.
export function streetVehicleCabin(painted:boolean,mobile:boolean){
 return painted?automotiveShell([[-.56,.36,1.24,1.29],[-.39,.53,1.265,1.355],[-.04,.545,1.278,1.375],[.22,.52,1.267,1.355],[.40,.40,1.20,1.275]],mobile?12:22):
  automotiveShell([[-.93,.62,.76,.84],[-.70,.68,.765,1.105],[-.40,.654,.762,1.314],[-.08,.649,.758,1.346],[.23,.627,.75,1.317],[.45,.607,.743,1.19],[.82,.592,.718,.825]],mobile?14:26);
}

/** Original swept LED signature, closed lens volume; mirror on the opposite side.
 * No texture, network dependency, or additional draw call relative to the old lamp. */
export function streetLampLens(rear:boolean,side:number,mobile:boolean){
 const segments=mobile?6:12,vertices:number[]=[],indices:number[]=[];
 for(let i=0;i<=segments;i++){const t=i/segments,x=(.25+.38*t)*side,y=(rear?.57:.52)+.052*t-.025*Math.sin(Math.PI*t),z=(rear?-1:1)*(1.70-.14*t*t),h=.021+.015*Math.sin(Math.PI*t),depth=.022;
 vertices.push(x,y-h,z-depth,x,y+h,z-depth,x,y+h,z+depth,x,y-h,z+depth);
 if(i){const a=(i-1)*4,b=i*4;for(let k=0;k<4;k++){const next=(k+1)%4;indices.push(a+k,b+k,b+next,a+k,b+next,a+next);}}
 }
 const end=segments*4;indices.push(0,1,2,0,2,3,end,end+2,end+1,end,end+3,end+2);
 if(side>0)for(let i=0;i<indices.length;i+=3){const t=indices[i+1]!;indices[i+1]=indices[i+2]!;indices[i+2]=t;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return g;
}
