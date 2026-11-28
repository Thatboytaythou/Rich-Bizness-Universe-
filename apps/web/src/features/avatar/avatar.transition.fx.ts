import * as THREE from 'three';
export type TransitionKind='arrival'|'transform'|'power'|'landing';
export function transitionBudget(mobile:boolean,constrained:boolean){return constrained?24:mobile?72:160;}
// One analytic ring and one GPU particle batch. No framebuffer copies, new
// lights, per-frame geometry uploads, fullscreen flashes or permanent effects.
export function createTransitionFx(mobile:boolean,constrained:boolean){
 const group=new THREE.Group();group.name='rb-cinematic-transition';group.visible=false;
 const count=transitionBudget(mobile,constrained);
 const uniforms={uTime:{value:0},uTint:{value:new THREE.Color(0x65dba6)},uStrength:{value:1},uSize:{value:1},uHeight:{value:1.8}};
 const shared={transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false};
 const ringGeometry=new THREE.PlaneGeometry(3.8,3.8);
 const ringMaterial=new THREE.ShaderMaterial({...shared,uniforms,vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:
 'varying vec2 vUv;uniform float uTime;uniform float uStrength;uniform vec3 uTint;void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x);float t=uTime;float fade=smoothstep(0.,.12,t)*(1.-smoothstep(.48,1.,t));float radius=.18+.68*t;float w=(r-radius)*34.;float h=(r-radius)*10.;float wave=exp(-w*w);float halo=exp(-h*h)*.22;float detail=.7+.3*cos(24.*a+4.*t);float innerDistance=(r-max(.04,radius-.12))*55.;float inner=exp(-innerDistance*innerDistance)*.32;float alpha=(wave*detail+halo+inner)*fade*uStrength;gl_FragColor=vec4(uTint,alpha*.75);}'});
 const ring=new THREE.Mesh(ringGeometry,ringMaterial);ring.rotation.x=-Math.PI/2;ring.position.y=.018;group.add(ring);
 const positions=new Float32Array(count*3);for(let i=0;i<count;i++){positions[i*3]=(i*.61803398875)%1;positions[i*3+1]=(i*.41421356237+.17)%1;positions[i*3+2]=(i*.73205080757+.31)%1;}
 const particlesGeometry=new THREE.BufferGeometry();particlesGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 const particleMaterial=new THREE.ShaderMaterial({...shared,uniforms,vertexShader:
 'uniform float uTime;uniform float uSize;uniform float uHeight;varying float vGlow;void main(){float t=uTime;float a=position.x*6.2831853+t*(2.+position.y*3.);float r=.28+position.y*.48+t*.40;float y=position.z*uHeight*.62+t*uHeight*.52;vec3 p=vec3(cos(a)*r,y,sin(a)*r);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(uSize*(3.+position.y*6.)/max(.7,-mv.z),1.,12.);vGlow=.45+.55*position.z;}',fragmentShader:
 'uniform float uTime;uniform float uStrength;uniform vec3 uTint;varying float vGlow;void main(){float r=length(gl_PointCoord-.5)*2.;float fade=smoothstep(0.,.13,uTime)*(1.-smoothstep(.5,1.,uTime));float glow=exp(-r*r*7.)*(1.-smoothstep(.65,1.,r));gl_FragColor=vec4(mix(uTint,vec3(1.,.87,.53),.28),glow*fade*vGlow*uStrength);}'});
 const points=new THREE.Points(particlesGeometry,particleMaterial);points.frustumCulled=false;group.add(points);
 let elapsed=0,duration=1,active=false,disposed=false;
 const stop=()=>{active=false;group.visible=false;};
 return {group,count,get active(){return active;},start:(kind:TransitionKind,color:number,height:number,reduced=false)=>{
  if(disposed||reduced){stop();return false;}elapsed=0;duration=kind==='landing'?.48:kind==='power'?.76:kind==='arrival'?.9:1.24;
  uniforms.uTime.value=0;uniforms.uTint.value.setHex(color);uniforms.uStrength.value=kind==='landing'?.36:kind==='arrival'?.58:.86;
  uniforms.uHeight.value=Number.isFinite(height)?THREE.MathUtils.clamp(height,.8,2.5):1.8;uniforms.uSize.value=mobile?2.3:3.6;
  points.visible=!constrained&&kind!=='landing';ring.scale.setScalar(kind==='landing'?.65:1);active=true;group.visible=true;return true;
 },tick:(dt:number,reduced=false)=>{if(!active)return false;if(reduced){stop();return false;}elapsed+=Number.isFinite(dt)?Math.max(0,Math.min(.075,dt)):0;uniforms.uTime.value=Math.min(1,elapsed/duration);if(elapsed>=duration)stop();return active;},stop,dispose:()=>{if(disposed)return;disposed=true;stop();group.removeFromParent();ringGeometry.dispose();ringMaterial.dispose();particlesGeometry.dispose();particleMaterial.dispose();}};
}
