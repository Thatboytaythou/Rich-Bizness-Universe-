import {createStudioBackdrop,paintStudioBackdrop,createStudioFloor} from './avatar.studio.surface';
import {createStudioCameraMotion} from './avatar.camera.motion';
import {createTransitionFx} from './avatar.transition.fx';
import {hairStrandNormal,surfaceRole} from './avatar.material.roles';
import {skinMicroSurface} from './avatar.skin.surface';
import {currentDeviceGraphicsPolicy} from './avatar.device.policy';
import {hasMotionBlend} from './avatar.motion.blend';
import * as THREE from 'three';
import {oneShotActive} from './avatar.energy.motion';
import {createGroundShade,groundShadeMesh} from './avatar.cinematic.depth';
import {createStudioPhonePacer,nextRenderScale,studioRenderExtent} from './avatar.render.budget';
import {createExpressionControl} from './avatar.expression.control';
import {createCharacterLightMap} from './avatar.light-map';
import {createTexturedAvatar} from './avatar.textured.runtime';
import {disposeSkinnedAvatar,setAvatarMotion,updateSkinnedAvatar,playAvatarGesture,type AvatarMotion,type AvatarExpression,type SkinnedAvatarRuntime} from './avatar.skinned.runtime';
import {normalizeTimeline,type MotionStep} from './avatar.motion.design';
import type {CharacterConfig} from './avatar.identity';
import {getExperience,resolveVisual,subscribeExperience,type Experience} from '../../core/experience/policy';

export type StudioFitView='front'|'side'|'back'|'details'|'walk';
export type StudioGraphics={fitView:(value:StudioFitView)=>boolean;shot:(value:'portrait'|'full'|'orbit')=>void;lighting:(value:'studio'|'warm'|'night')=>void;still:()=>Promise<Blob>;routine:(names:readonly (string|MotionStep)[])=>boolean;gesture:(name:string)=>boolean;expression:(value:AvatarExpression,strength?:number)=>void;quality:(value:'auto'|'detail')=>void;update:(config:CharacterConfig,retry?:boolean)=>void;motion:(value:AvatarMotion)=>void;rotate:(radians:number)=>void;zoom:(delta:number)=>void;face:(enabled:boolean)=>void;reset:()=>void;dispose:()=>void};
// Serialize phone model construction even across Pause / Enable cycles.
let mobileFitTail:Promise<void>=Promise.resolve();
const aura=(s:string)=>s==='Neon Phantom'?0x765dff:s==='Diamond Mist'?0x76d8ff:0x21df81;
export function createStudioGraphics(canvas:HTMLCanvasElement,initial:CharacterConfig,onFrame:()=>void,onFailure:(reason:string)=>void,onAssetStatus:(status:'loading'|'ready'|'error',message:string)=>void=()=>{}):StudioGraphics{
  const mobile=matchMedia('(any-pointer:coarse),(max-width:860px)').matches;
  const device=currentDeviceGraphicsPolicy(mobile);canvas.dataset.rbDeviceTier=device.constrained?'constrained':mobile?'mobile-adaptive':'desktop';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!mobile,powerPreference:'low-power',alpha:false});
  renderer.setPixelRatio(1);renderer.toneMappingExposure=1.05;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=!mobile;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();const backdrop=createStudioBackdrop();scene.background=backdrop;scene.fog=new THREE.FogExp2(0x08100e,.085);
  let lightMap:THREE.WebGLRenderTarget|undefined;try{if(!mobile||!device.constrained){lightMap=createCharacterLightMap(renderer);scene.environment=lightMap.texture;scene.environmentIntensity=mobile?.28:.46;}}catch{ /* direct lights remain available */ }
  const camera=new THREE.PerspectiveCamera(34,1,.08,30);const cameraMotion=createStudioCameraMotion(camera);let hasFitted=false;
  const hemi=new THREE.HemisphereLight(0xe5efff,0x534337,1.35);scene.add(hemi);
  const key=new THREE.DirectionalLight(0xffe6cc,3.1);key.position.set(-2.75,2.80,3.65);key.castShadow=!mobile;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-2;key.shadow.camera.right=2;key.shadow.camera.top=2;key.shadow.camera.bottom=-2;key.shadow.camera.near=.5;key.shadow.camera.far=12;key.shadow.normalBias=.018;key.shadow.bias=-.00015;scene.add(key);
  const fill=new THREE.DirectionalLight(0xb0ddff,1.65);fill.position.set(3.6,1.82,4.15);scene.add(fill);const rim=new THREE.DirectionalLight(0xe9cb81,2.5);rim.position.set(2.5,2.65,-2.05);scene.add(rim);
  const floorSurface=createStudioFloor();const floor=new THREE.Mesh(new THREE.CircleGeometry(2.8,40),new THREE.MeshStandardMaterial({color:0x16271f,roughness:.72,roughnessMap:floorSurface,metalness:.22}));floor.rotation.x=-Math.PI/2;floor.position.y=-.025;floor.receiveShadow=!mobile;scene.add(floor);
  const contactCanvas=document.createElement('canvas');contactCanvas.width=contactCanvas.height=128;const ctx=contactCanvas.getContext('2d')!;const gradient=ctx.createRadialGradient(64,64,4,64,64,62);gradient.addColorStop(0,'rgba(0,0,0,.75)');gradient.addColorStop(.55,'rgba(0,0,0,.35)');gradient.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);const contactMap=new THREE.CanvasTexture(contactCanvas);const contact=new THREE.Mesh(new THREE.PlaneGeometry(1.45,1.15),new THREE.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=-.012;scene.add(contact);
  const shadeMap=createGroundShade();const directionalShade=groundShadeMesh(shadeMap,1.35,2.5);directionalShade.position.set(.32,-.018,-.34);directionalShade.rotation.z=-.65;directionalShade.material.opacity=.86;directionalShade.visible=mobile;scene.add(directionalShade);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.83,.013,6,48),new THREE.MeshBasicMaterial({color:aura(initial.aura)}));ring.rotation.x=-Math.PI/2;ring.position.y=.008;scene.add(ring);
  const transition=createTransitionFx(mobile,device.constrained);scene.add(transition.group);canvas.dataset.rbFxBudget=String(transition.count);
  let runtime:SkinnedAvatarRuntime|null=null;
  let shot:'portrait'|'full'|'orbit'|'details'='full',orbitAngle=0,lighting:'studio'|'warm'|'night'='studio';let yaw=.24,visibleYaw=yaw,zoom=1,face=false,active:AvatarMotion='idle',disposed=false,failed=false,raf=0,previous=0,motionRemaining=0,dirty=true;
  let modelKey='',pendingKey='',requestedKey='',desired:CharacterConfig|null=null,loading=false,awaitingFrame=false,shaderError=false;let fitTimer=0,resizeRAF=0,fitStarts=0;let quality:'auto'|'detail'='auto',latest=initial;const expressionControl=createExpressionControl<AvatarExpression>('neutral');let expressionUntil=0;let sequence:MotionStep[]=[];let routineActive=false,bodyTime=0,expressionClock=0;let loadStarted=0;let phoneLimit=device.initialEdge;let drawCost=0;let frameScale=1,frameAverage=mobile?50:17,measured=0,lastAdapt=0,lastTelemetry=0,visible=true,holdFrame=false;
  const pacer=createStudioPhonePacer(device.initialEdge,device.maxEdge,device.constrained);
  const controller=new AbortController(),signal=controller.signal;
  let experience=getExperience(),portraitSurface:THREE.DataTexture|undefined,hairDetail:THREE.DataTexture|undefined;
  const studioSkin=new Set<THREE.MeshStandardMaterial>();
  const studioHair=new Set<THREE.MeshStandardMaterial>();
  const detachPortraitSurface=()=>{
    for(const material of studioSkin)if(material.bumpMap===portraitSurface)material.bumpMap=null;
    for(const material of studioHair)if(material.normalMap===hairDetail)material.normalMap=null;
    studioSkin.clear();studioHair.clear();
  };
  renderer.debug.checkShaderErrors=true;renderer.debug.onShaderError=()=>{shaderError=true;};
  const fail=(message:string)=>{if(disposed||failed)return;failed=true;cancelAnimationFrame(raf);raf=0;onFailure(message);};
  const applyExpression=()=>expressionControl.apply(runtime?.expression);
  const automaticExpression=(value:AvatarExpression,strength=1)=>{if(expressionControl.automatic(value,strength))applyExpression();};
  const pose=(snap=false)=>{
    if(!runtime)return;
    const h=runtime.height, aspect=Math.max(.25,camera.aspect),details=shot==='details',fov=face?19:details?26:32;
    const targetY=h*(face?.887:details?.236:.52);
    // Fit both axes; reserve headroom and feet. Face mode includes neck and shoulders.
    const viewHeight=h*(face?.30:details?.555:1.15),viewWidth=face?h*.23:details?h*.31:Math.max(h*.64,runtime.accessoryWidth??0);
    const distance=Math.max(viewHeight,viewWidth/aspect)/(2*Math.tan(THREE.MathUtils.degToRad(fov/2)));
    cameraMotion.set({angle:orbitAngle,distance,targetY,elevation:shot==='orbit'?.08*h:face?.022*h:.04*h,fov,zoom},snap||reduced.matches);
  };
  const schedule=()=>{if(!disposed&&!failed&&!raf&&!document.hidden&&visible&&!holdFrame)raf=requestAnimationFrame(draw);};
  const draw=(now:number)=>{
    raf=0;if(disposed||failed||document.hidden||!visible||holdFrame)return;
    const anim=active!=='idle'&&(routineActive||((['jump','power','dance','combat','transformation'].includes(active))?oneShotActive(runtime?.currentAction):motionRemaining>0));const living=!!runtime&&(!reduced.matches||now<expressionUntil||hasMotionBlend(runtime));
    if(!dirty&&!anim&&!living&&!transition.active&&!cameraMotion.active&&active==='idle')return;
    if(previous&&now-previous<(mobile?pacer.state().interval:16)){schedule();return;}
    const drawStarted=performance.now();const elapsed=previous?now-previous:0;const dt=Math.min(elapsed/1000,.075);previous=now;if(elapsed>0&&elapsed<250){frameAverage+=.08*(elapsed-frameAverage);measured++;}
    try{
      let turning=false;
      if(runtime){
        const turnDelta=Math.atan2(Math.sin(yaw-visibleYaw),Math.cos(yaw-visibleYaw));
        turning=!reduced.matches&&Math.abs(turnDelta)>.001;
        visibleYaw=turning?visibleYaw+turnDelta*(-Math.expm1(-18*Math.max(dt,1/120))):yaw;
        runtime.root.rotation.y=visibleYaw;
        const phase=turning?'easing':'settled';if(canvas.dataset.rbTurning!==phase)canvas.dataset.rbTurning=phase;
        runtime.lookAt?.(experience.behavior!=='manual'&&active==='idle'&&!reduced.matches?camera.position:null);
        if(anim||living)updateSkinnedAvatar(runtime,dt);if(active==='walk'||active==='run')motionRemaining=Math.max(0,motionRemaining-dt);
        if(active==='idle'&&living&&experience.behavior!=='manual'&&!reduced.matches){bodyTime+=dt;expressionClock+=dt;if(expressionClock>6.5){expressionClock=0;automaticExpression(Math.floor(bodyTime/6.5)%3===1?'confident':'neutral',.25);}}
        if(routineActive&&runtime.currentAction&&(runtime.currentAction.paused||runtime.currentAction.time>=runtime.currentAction.getClip().duration-.001)){const next=sequence.shift();if(next){beginGesture(next.clip,next.speed,next.blend);}else{routineActive=false;active='idle';setAvatarMotion(runtime,'idle',.22);if(experience.behavior!=='manual')automaticExpression('neutral');}}
        if(active==='jump'){
          const action=runtime.currentAction;
          const t=action?Math.min(1,action.time/action.getClip().duration):1;
          runtime.root.position.y=.38*4*t*(1-t);
        }
        if(!anim&&active!=='idle'){if(experience.behavior!=='manual')automaticExpression('neutral');active='idle';runtime.root.position.y=0;setAvatarMotion(runtime,'idle',.22);runtime.mixer.update(0);}
      }
      if(runtime){contact.material.opacity=Math.max(.14,1-runtime.root.position.y*1.6);contact.scale.setScalar(1+runtime.root.position.y*.6);directionalShade.material.opacity=Math.max(.12,.86-runtime.root.position.y);directionalShade.scale.setScalar(1+runtime.root.position.y*.4);}
      if(shot==='orbit'&&runtime&&!reduced.matches){orbitAngle=(orbitAngle+dt*.38)%(Math.PI*2);pose();}
      cameraMotion.tick(dt,reduced.matches);const cameraState=cameraMotion.active?'moving':'settled';if(canvas.dataset.rbCameraMotion!==cameraState)canvas.dataset.rbCameraMotion=cameraState;
      transition.tick(dt,reduced.matches);const fxState=transition.active?'active':'idle';if(canvas.dataset.rbTransitionFx!==fxState)canvas.dataset.rbTransitionFx=fxState;
      renderer.render(scene,camera);
      const cpu=performance.now()-drawStarted;drawCost+=.12*(cpu-drawCost);
      if(mobile&&runtime&&!loading&&elapsed>0){
        pacer.configure(quality==='detail',face);
        const {edge,interval}=pacer.record(now,cpu,elapsed);
        if(canvas.dataset.rbFrameInterval!==String(interval))canvas.dataset.rbFrameInterval=String(interval);
        if(edge!==phoneLimit){phoneLimit=edge;resize();}
      }
      if(!mobile&&measured>30&&now-lastAdapt>2500&&!loading){lastAdapt=now;const next=nextRenderScale(frameScale,Math.max(frameAverage,drawCost*1.15),measured,mobile);if(Math.abs(next-frameScale)>.01){frameScale=next;resize();}}if(now-lastTelemetry>1000){lastTelemetry=now;canvas.dataset.rbFps=String(Math.round(1000/frameAverage));canvas.dataset.rbResolution=renderer.domElement.width+'×'+renderer.domElement.height;canvas.dataset.rbRenderScale=String(Math.round(frameScale*100));canvas.dataset.rbDrawCalls=String(renderer.info.render.calls);canvas.dataset.rbTriangles=String(renderer.info.render.triangles);canvas.dataset.rbTextures=String(renderer.info.memory.textures);}if(shaderError){fail('Material shader compilation failed');return;}dirty=false;if(runtime){if(awaitingFrame){awaitingFrame=false;onAssetStatus('ready',runtime.assetLabel??'Selected fitted wardrobe rendered');}onFrame();}
      if(anim||living||turning||transition.active||cameraMotion.active||(runtime&&hasMotionBlend(runtime))){dirty=true;schedule();}else previous=0;
    }catch(error){fail(error instanceof Error?error.message:'WebGL draw failed');}
  };
  const invalidate=()=>{dirty=true;schedule();};
  const applyExperience=(value:Experience)=>{
    experience=value;const mode=resolveVisual(value.visual,'avatar-characters');
    canvas.dataset.rbVisualMode=mode;canvas.dataset.rbBehaviorMode=value.behavior;
    const cinematic=mode==='cinematic',expressive=mode==='expressive';
    renderer.toneMappingExposure=cinematic?1.14:expressive?1.05:.94;
    hemi.intensity=cinematic?1.14:expressive?1.09:.85;
    key.color.setHex(cinematic?0xffead5:expressive?0xfff2da:0xc3adff);key.intensity=cinematic?3.15:expressive?2.56:2.85;
    fill.color.setHex(mode==='fantasy'?0x9e74ff:0xd8e6fb);fill.intensity=mode==='fantasy'?1.6:cinematic?1.40:1.18;
    rim.color.setHex(mode==='fantasy'?aura(latest.aura):cinematic?0xffcb8b:0x9bead9);rim.intensity=mode==='fantasy'?2.8:cinematic?2.55:1.85;
    paintStudioBackdrop(backdrop,mode,lighting);
    (scene.fog as THREE.FogExp2).color.setHex(cinematic?0x1b2325:expressive?0x293333:0x11152a);
    if(scene.environment)scene.environmentIntensity=mobile?(lighting==='night'?.20:.32):(lighting==='night'?.36:.55);
    floor.material.color.setHex(cinematic?0x253127:expressive?0x414847:0x201c3b);ring.visible=mode==='fantasy';directionalShade.visible=mobile&&mode!=='fantasy';
    if(value.behavior==='manual'){automaticExpression('neutral');expressionUntil=performance.now()+1000;}
    if(lighting!=='studio'){key.color.setHex(lighting==='warm'?0xffd0a0:0x8eafff);rim.color.setHex(lighting==='warm'?0xffbc72:0x9c7cde);key.intensity=lighting==='warm'?2.4:1.55;fill.intensity=lighting==='warm'?1.15:1.4;}
    invalidate();
  };
  const stopExperience=subscribeExperience(applyExperience);
  const resize=()=>{if(disposed||failed||holdFrame)return;const rect=canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return;const limit=mobile?phoneLimit:1920;const extent=studioRenderExtent(rect.width,rect.height,Math.min(devicePixelRatio||1,mobile?(quality==='detail'?2.5:2):quality==='detail'?1.75:1.25),limit,frameScale,mobile?(quality==='detail'?device.enhancedPixels:device.adaptivePixels):2073600);if(!extent)return;const {width,height}=extent;canvas.dataset.rbRenderPixels=String(width*height);if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);const aspect=rect.width/rect.height;if(Math.abs(camera.aspect-aspect)>.0001){camera.aspect=aspect;camera.updateProjectionMatrix();pose(true);}invalidate();};
  const queueResize=()=>{if(disposed||failed||resizeRAF)return;resizeRAF=requestAnimationFrame(()=>{resizeRAF=0;resize();});};
  const drain=async()=>{
    if(loading||disposed||failed)return;loading=true;
    try{
      while(desired&&!disposed&&!failed){
        const config=desired;desired=null;const fitQuality=quality;
        const key=JSON.stringify([config.gender,config.build,config.look,fitQuality]);pendingKey=key;
        if(runtime&&key===modelKey){pose();awaitingFrame=true;invalidate();continue;}
        loadStarted=performance.now();canvas.dataset.rbFitStarts=String(++fitStarts);if(mobile){pacer.reset();measured=0;}onAssetStatus('loading','Fitting selected human mesh and wardrobe…');
        let next:SkinnedAvatarRuntime;
        // On phones never retain a fitted character while constructing another.
        if(mobile&&runtime){scene.remove(runtime.root);detachPortraitSurface();disposeSkinnedAvatar(runtime);runtime=null;modelKey='';renderer.renderLists.dispose();holdFrame=true;canvas.dataset.rbFrameHold='true';cancelAnimationFrame(raf);raf=0;}
        try{if(mobile){const job=mobileFitTail.then(async()=>{if(disposed||failed||requestedKey!==key)throw Error('Fit superseded');let fitted:SkinnedAvatarRuntime;try{fitted=await createTexturedAvatar(config.gender,config.look,config.build,fitQuality,'portrait',true);}catch(e){if(fitQuality!=='detail'||disposed||failed||requestedKey!==key)throw e;fitted=await createTexturedAvatar(config.gender,config.look,config.build,'auto','portrait',true);fitted.assetLabel=(fitted.assetLabel??'Fitted character')+' · safe fallback (enhanced fit unavailable)';}if(disposed||failed||requestedKey!==key){disposeSkinnedAvatar(fitted);throw Error('Fit superseded');}return fitted;});mobileFitTail=job.then(()=>{},()=>{});next=await job;}else next=await createTexturedAvatar(config.gender,config.look,config.build,fitQuality,'portrait',true);}catch(error){if(requestedKey===key&&!disposed&&!failed){onAssetStatus('error',(error instanceof Error?error.message:'Asset load failed')+(runtime||holdFrame?' • previous look still shown':''));}continue;}
        if(disposed||failed||requestedKey!==key){disposeSkinnedAvatar(next);continue;}
        // Swap only after the new complete fitted mesh exists; keep old render on a failed download.
        const replacing=hasFitted;
        if(runtime){scene.remove(runtime.root);detachPortraitSurface();disposeSkinnedAvatar(runtime);}
        runtime=next;holdFrame=false;canvas.dataset.rbFrameHold='false';
        // Sharpen existing mipmapped color textures at oblique angles without increasing geometry or texture dimensions.
        const anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),device.constrained?1:mobile?2:8);
        const sampled=new Set<THREE.Texture>(),polished=new Set<THREE.MeshStandardMaterial>();
        runtime.root.traverse(object=>{
          if(!(object instanceof THREE.Mesh))return;
          for(const material of Array.isArray(object.material)?object.material:[object.material]){
            if(!(material instanceof THREE.MeshStandardMaterial))continue;
            if(!polished.has(material)){
              polished.add(material);
              const role=surfaceRole(material.name,object.name);
              if(role==='skin'){
                // Keep selected tone and authored maps. Fill only the absent relief channel.
                if(!device.constrained&&material.map&&object.geometry.getAttribute('uv')&&!material.normalMap&&!material.bumpMap){
                  material.bumpMap=portraitSurface??=skinMicroSurface(128);material.bumpScale=.00075;material.needsUpdate=true;studioSkin.add(material);
                }
                // Keep matte and glow distinguishable; avoid a uniform plastic highlight.
                if(config.look.skinFinish!=='soft-glow')material.roughness=Math.max(material.roughness,.74);
                material.envMapIntensity=Math.min(material.envMapIntensity,.53);
              }else if(role==='hair'||role==='facial-hair'){
                if(!device.constrained&&material.map&&object.geometry.getAttribute('uv')&&!material.normalMap&&!material.bumpMap){
                  material.normalMap=hairDetail??=hairStrandNormal();material.normalScale.setScalar(role==='hair'?.32:.19);material.needsUpdate=true;studioHair.add(material);
                }
              }else if(role==='cornea'){material.roughness=.13;material.envMapIntensity=.77;}
            }
            const texture=material.map;if(!texture||sampled.has(texture)||!texture.generateMipmaps)continue;
            sampled.add(texture);if(texture.anisotropy<anisotropy){texture.anisotropy=anisotropy;texture.needsUpdate=true;}
          }
        });
        sequence=[];routineActive=false;measured=0;frameAverage=mobile?34:17;drawCost=0;phoneLimit=pacer.configure(quality==='detail',face).edge;canvas.dataset.rbAssetLoadMs=String(Math.round(performance.now()-loadStarted));applyExpression();expressionUntil=performance.now()+1000;visibleYaw=yaw;runtime.root.rotation.y=visibleYaw;setAvatarMotion(runtime,'idle',0);runtime.mixer.update(0);
        scene.add(runtime.root);hasFitted=true;if(replacing)transition.start('arrival',aura(config.aura),runtime.height,reduced.matches);modelKey=key;active='idle';previous=0;pose(true);if(mobile)resize();awaitingFrame=true;invalidate();
      }
    }catch(error){if(!disposed)fail(error instanceof Error?error.message:'Textured human asset failed');}
    finally{loading=false;pendingKey='';if(desired&&!disposed&&!failed)void drain();}
  };
  const update=(config:CharacterConfig,retry=false)=>{
    if(disposed||failed)return;
    const auraChanged=latest.aura!==config.aura;
    latest=config;ring.material.color.setHex(aura(config.aura));
    const nextKey=JSON.stringify([config.gender,config.build,config.look,quality]);
    if(nextKey===requestedKey&&!retry){if(auraChanged)invalidate();return;}
    requestedKey=nextKey;clearTimeout(fitTimer);
    if(loading&&nextKey===pendingKey){desired=null;return;}
    if(runtime&&nextKey===modelKey){desired=null;awaitingFrame=true;invalidate();return;}
    desired={...config,look:{...config.look}};awaitingFrame=false;
    onAssetStatus('loading','Applying selected appearance…');
    fitTimer=window.setTimeout(()=>void drain(),180);
  };
  const motion=(value:AvatarMotion)=>{if(!runtime||failed||disposed)return;sequence=[];routineActive=false;if(experience.behavior!=='manual')automaticExpression(value==='power'?'confident':value==='run'?'focused':value==='jump'?'surprised':'neutral');active=value;runtime.root.position.y=0;if(value==='transformation'||value==='power')transition.start(value==='transformation'?'transform':'power',aura(latest.aura),runtime.height,reduced.matches);else transition.stop();setAvatarMotion(runtime,value,reduced.matches?0:value==='idle'?.28:.24);if(value==='idle'&&reduced.matches)runtime.mixer.update(0);else{face=false;shot='full';orbitAngle=0;zoom=1;pose();}motionRemaining=value==='walk'||value==='run'?5:0;previous=0;invalidate();};
  const beginGesture=(name:string,speed=1,blend=.2)=>{if(!runtime||failed||disposed)return false;const duration=playAvatarGesture(runtime,name,speed,blend);if(!duration)return false;active='power';runtime.root.position.y=0;face=false;shot='full';orbitAngle=0;zoom=1;pose();if(experience.behavior!=='manual')automaticExpression(['wave','soft laugh','laugh','groove','bounce'].includes(name)?'smile':'neutral');motionRemaining=0;invalidate();return true;};
  const rotate=(radians:number)=>{yaw=Math.atan2(Math.sin(yaw+radians),Math.cos(yaw+radians));invalidate();};
  let pointer:number|null=null,lastX=0;
  canvas.addEventListener('pointerdown',e=>{pointer=e.pointerId;lastX=e.clientX;try{canvas.setPointerCapture(e.pointerId);}catch{pointer=null;}},{signal});
  canvas.addEventListener('pointermove',e=>{if(pointer!==e.pointerId)return;rotate((e.clientX-lastX)*.012);lastX=e.clientX;},{signal});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{pointer=null;},{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();fail('WebGL context lost');},{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;previous=0;pacer.reset();}else invalidate();},{signal});
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(queueResize):null;observer?.observe(canvas);if(!observer)window.addEventListener('resize',queueResize);const visibility=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;if(!visible){cancelAnimationFrame(raf);raf=0;previous=0;pacer.reset();}else invalidate();},{threshold:.05}):null;visibility?.observe(canvas);
  const dispose=()=>{if(disposed)return;disposed=true;desired=null;clearTimeout(fitTimer);controller.abort();stopExperience();observer?.disconnect();visibility?.disconnect();window.removeEventListener('resize',queueResize);cancelAnimationFrame(resizeRAF);cancelAnimationFrame(raf);if(runtime){scene.remove(runtime.root);detachPortraitSurface();disposeSkinnedAvatar(runtime);runtime=null;}transition.dispose();floor.geometry.dispose();floor.material.dispose();floorSurface.dispose();backdrop.dispose();portraitSurface?.dispose();hairDetail?.dispose();contact.geometry.dispose();contact.material.dispose();contactMap.dispose();directionalShade.geometry.dispose();directionalShade.material.dispose();shadeMap.dispose();key.shadow.dispose();ring.geometry.dispose();ring.material.dispose();lightMap?.dispose();renderer.dispose();renderer.forceContextLoss();};
  applyExperience(experience);update(initial);resize();
  const fitView=(value:StudioFitView)=>{
    if(!runtime||loading||failed||disposed)return false;
    // Explicit user action only. Preserve the same runtime, camera and fit.
    motion(value==='walk'?'walk':'idle');
    yaw=value==='side'?Math.PI*.5:value==='back'?Math.PI:value==='walk'?Math.PI*.21:value==='details'?Math.PI*.17:0;
    shot=value==='details'?'details':'full';face=false;orbitAngle=0;zoom=1;
    canvas.dataset.rbFitView=value;pose();invalidate();
    return true;
  };
  return {fitView,shot:value=>{shot=value;orbitAngle=0;face=value==='portrait';zoom=1;pose();invalidate();},lighting:value=>{lighting=value;applyExperience(experience);},still:()=>new Promise<Blob>((resolve,reject)=>{if(disposed||failed||!runtime||loading){reject(Error('Wait for the current character to render.'));return;}try{renderer.render(scene,camera);canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Image export unavailable')),'image/png');}catch(e){reject(e);}}),routine:names=>{const steps=normalizeTimeline([...names]);if(!runtime||!steps.length||steps.length!==names.length||!steps.every(n=>runtime!.actions.has(n.clip)))return false;sequence=steps.slice(1);routineActive=true;const first=steps[0];if(!first){routineActive=false;sequence=[];return false;}const ok=beginGesture(first.clip,first.speed,first.blend);if(!ok){routineActive=false;sequence=[];}return ok;},gesture:name=>{sequence=[];routineActive=false;return beginGesture(name);},expression:(value,strength=1)=>{expressionControl.select(value,strength);applyExpression();expressionUntil=performance.now()+1000;shot='portrait';orbitAngle=0;face=true;zoom=1;pose();invalidate();},quality:value=>{if(quality===value)return;quality=value;pacer.reset();phoneLimit=pacer.configure(value==='detail',face).edge;frameAverage=mobile?34:17;drawCost=0;frameScale=1;measured=0;resize();update(latest);},update,motion,rotate,zoom:delta=>{zoom=THREE.MathUtils.clamp(zoom+delta,.8,1.6);pose();invalidate();},face:enabled=>{shot=enabled?'portrait':'full';orbitAngle=0;face=enabled;zoom=1;pose();invalidate();},reset:()=>{expressionControl.release();applyExpression();shot='full';orbitAngle=0;yaw=0;zoom=1;face=false;pose();motion('idle');},dispose};
}
