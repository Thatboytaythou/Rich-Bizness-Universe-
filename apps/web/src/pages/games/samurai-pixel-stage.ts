import {paintFighterUltimates,paintMantles} from './samurai-fighter-ultimate-art';
import {finisherCamera,type FinisherWire} from './samurai-cinematic-finisher';
import {paintCinematicFinishers} from './samurai-cinematic-finisher-art';
import {paintEvolution} from './samurai-evolution-art';
import {paintTides} from './samurai-tide-art';
import type {TideWire} from './samurai-tide';
import {paintPuppets,paintPuppetBlades} from './samurai-summon-art';
import type {PuppetView} from './samurai-puppets';
import {paintCachedDamage} from './samurai-fx-cache';
import type {RenderTier} from './samurai-render-budget';
import type {HavocGates} from './samurai-havoc-gates';
import {paintArenaDestruction} from './samurai-arena-destruction';
import {paintRiftAtmosphere,paintRiftFloor} from './samurai-rift-light';
import {paintSurgeCrests,paintSurgeContacts} from './samurai-surge-art';
import {paintArenaBackdrop,SCENE_PAD} from './samurai-arena-art';
import {impactCamera, paintStageImpact, type StageImpact} from './samurai-fight-fx';
import {drawAwakenedAura,type Discipline,type DisciplineFx} from './samurai-disciplines';
import {drawElementalMotion} from './samurai-elemental-renderer';
import {createArticulatedFighters,type FighterView} from './samurai-pixel-fighter';
import {palettes,starter,challenger} from './samurai-pixel-roster';
type View=FighterView;
export type CombatContact={x:number;y:number;start:number;damage:number;broken:number;side:0|1};
export const ARENA_W=384,ARENA_H=176,FLOOR=147;
export function pixelStage(canvas:HTMLCanvasElement){
 const c=canvas.getContext('2d',{alpha:false})!;
 const backdrops:Array<HTMLCanvasElement|undefined>=new Array(3);
 const SCENE_RASTER=2;
 function scene(map:number){
  const index=map===1||map===2?map:0;
  let layer=backdrops[index];
  if(!layer){
   layer=document.createElement('canvas');
   layer.width=(ARENA_W+2*SCENE_PAD)*SCENE_RASTER;layer.height=(ARENA_H+2*SCENE_PAD)*SCENE_RASTER;
   paintArenaBackdrop(layer,index,ARENA_W,ARENA_H,FLOOR,SCENE_RASTER);backdrops[index]=layer;
  }
  return layer;
 }
 c.imageSmoothingEnabled=false;
 const articulated=createArticulatedFighters(c,FLOOR);
 function sprite(f:View,index:number,t:number,reduced:boolean,compact=false){
  if(f.articulated){articulated(f,index,t,reduced,compact);return;}
  const x=Math.round(f.x),y=Math.round(FLOOR-f.y),[vivid,deep]=palettes[f.profile?.palette??(index===0?'mint':'ember')];
  const bob=!reduced&&f.pose==='walk'?Math.floor(t/75)%2:0;
  const rect=(x0:number,y0:number,w:number,h:number,color:string)=>{c.fillStyle=color;c.fillRect(x0,y0,w,h)};
  c.fillStyle='#060f19a0';c.beginPath();c.ellipse(x,FLOOR+1,13-f.y*.07,3,0,0,Math.PI*2);c.fill();
  const lean=reduced?0:f.pose==='dash'?(f.reverseDash?-3:4):f.pose==='wind'?Math.round((f.windProgress??0)*-3)+(f.movingAttack?4:0):0;
  c.save();c.translate(x+lean*f.face,y-bob);c.scale(f.face,['crouch','guard-low','low-strike','low-kick'].includes(f.pose)?.72:1);
  rect(-8,-23,15,19,'#111e2b');rect(-6,-24,12,14,deep);rect(-6,-21,11,4,vivid);
  rect(-7,-13,13,4,'#e7bf8f');rect(-7,-9,5,6+bob,deep);rect(3,-9,5,8-bob,deep);
  rect(-8,-3+bob,6,3,'#12172a');rect(4,-2-bob,7,2,'#12172a');
  rect(-7,-36,13,12,'#151a2b');rect(-5,-34,12,9,deep);rect(-5,-32,11,3,vivid);rect(2,-28,4,2,'#fff0c1');
  rect(-11,-31,6,2,vivid);rect(-13,-29,5,2,deep);
  if(f.pose==='flight'){
   rect(-17,-24,4,15,vivid);rect(-19,-20,2,7,'#fff2b5');rect(12,-23,5,13,vivid);rect(14,-19,2,5,'#fff2b5');
  }else if(f.pose==='guard'||f.pose==='guard-low'){
   rect(8,-30,4,22,vivid);rect(12,-27,3,15,'#e7f9ff');
  }else if(f.pose==='wind'){
   const tuck=Math.round((f.windProgress??0)*5);
   const stance=f.windKind==='low-kick'||f.windKind==='launcher'?-10:-24;
   rect(-8,tuck-10,4,9,deep);
   rect(6-tuck,stance,9,6,vivid);rect(11-tuck,-30,8,2,'#fff3c9');rect(15-tuck,-34,2,10,'#fff3c9');
   if(f.movingAttack&&!reduced){rect(-18,-10,10,2,deep);rect(-25,-5,14,1,vivid);}
  }else if(f.pose==='dash'){
   const trail=f.reverseDash?11:-22;
   if(!reduced){rect(trail,-20,14,2,vivid);rect(trail-3,-16,17,2,deep);rect(trail-4,-6,12,1,vivid);}
   rect(4,-20,9,5,deep);
  }else if(f.pose==='launcher'){
   rect(-5,-11,9,9,deep);rect(3,-25,7,17,vivid);rect(9,-36,4,15,'#fff4cd');
   if(!reduced){rect(14,-37,2,12,vivid);rect(17,-32,2,8,deep);}
  }else if(f.pose==='air-follow'){
   rect(-7,-7,12,5,deep);rect(5,-24,18,5,vivid);rect(23,-24,9,3,'#fff4cd');
   if(!reduced){rect(-24,-21,17,2,vivid);rect(-18,-16,12,1,deep);}
  }else if(f.pose==='heavy'||f.pose==='low-kick'){
   const high=f.pose==='heavy',lane=high?-24:-8;
   rect(3,lane,22,5,deep);rect(24,lane,7,5,vivid);rect(31,lane-1,4,2,'#fff4cd');
   if(high)rect(15,lane-8,11,2,'#e6af86');else rect(17,lane+5,18,2,vivid);
  }else if(['quick','low-strike','special'].includes(f.pose)){
   rect(5,f.pose==='low-strike'?-14:-22,13,4,vivid);
   if(f.pose==='special'){
    rect(18,-25,18,10,'#ebdfa5');rect(23,-28,16,16,vivid);rect(26,-24,15,8,'#fff8db');
   }else{
    if(f.profile?.form==='pulse gloves'||f.profile?.form==='bare hands'){rect(14,-23,7,7,vivid);rect(22,-22,6,3,'#fdf2c7');}
    else if(f.profile?.form==='orbit staff'){rect(12,-28,20,2,vivid);rect(31,-30,5,5,'#fdf2c7');}
    else{rect(15,-21,18,3,'#fdf2c7');rect(24,-25,8,3,vivid);}

   }
  }else if(f.pose==='hit'){rect(3,-28,12,3,'#ffda9d');rect(8,-34,3,15,'#ffda9d')}
  else{rect(-10,-18,5,9,deep);rect(6,-20,6,6,vivid)}
  c.restore();
 }
 const STAMP_W=96,STAMP_H=72,STAMP_X=48,STAMP_Y=57,MAX_STAMPS=4;
 type Ghost={canvas:HTMLCanvasElement;context:CanvasRenderingContext2D;draw:ReturnType<typeof createArticulatedFighters>;x:number;y:number;t:number};
 const tails:[Ghost[],Ghost[]]=[[],[]],spares:[Ghost[],Ghost[]]=[[],[]];
 const stampView:View={x:STAMP_X,y:0,face:1,pose:'idle'};
 function resetTail(side:0|1){const tail=tails[side],pool=spares[side];while(tail.length)pool.push(tail.pop()!);}
 function stamp(side:0|1,f:View,t:number){
  const trail=tails[side];
  let ghost=trail.length>=MAX_STAMPS?trail.shift():spares[side].pop();
  if(!ghost){
   const canvas=document.createElement('canvas');canvas.width=STAMP_W;canvas.height=STAMP_H;
   const context=canvas.getContext('2d')!;
   ghost={canvas,context,draw:createArticulatedFighters(context,STAMP_Y,true),x:0,y:0,t};
  }
  ghost.context.clearRect(0,0,STAMP_W,STAMP_H);
  stampView.profile=f.profile??(side===0?starter:challenger);stampView.face=f.face;stampView.pose=f.pose;stampView.reverseDash=!!f.reverseDash;
  ghost.draw(stampView,side,0,false);
  ghost.x=f.x;ghost.y=f.y;ghost.t=t;trail.push(ghost);
 }
 // Reuse padded portrait backdrops. One opaque blit per frame, even at
 // close-up zoom; bounded cache avoids accumulating canvases across stages.
 const portraitLayers=new Map<string,HTMLCanvasElement>();
 function portraitScene(map:number,h:number,top:number){
  const base=scene(map);if(h===ARENA_H)return base;
  const key=map+':'+h+':'+top;const found=portraitLayers.get(key);
  if(found){portraitLayers.delete(key);portraitLayers.set(key,found);return found;}
  const layer=document.createElement('canvas');layer.width=base.width;layer.height=(h+2*SCENE_PAD)*SCENE_RASTER;
  const ctx=layer.getContext('2d',{alpha:false})!;ctx.imageSmoothingEnabled=false;
  const scaledTop=top*SCENE_RASTER;
  if(scaledTop)ctx.drawImage(base,0,0,base.width,SCENE_RASTER,0,0,base.width,scaledTop);
  ctx.drawImage(base,0,scaledTop);
  const lower=layer.height-scaledTop-base.height;
  if(lower>0)ctx.drawImage(base,0,base.height-SCENE_RASTER,base.width,SCENE_RASTER,0,scaledTop+base.height,base.width,lower);
  portraitLayers.set(key,layer);if(portraitLayers.size>6)portraitLayers.delete(portraitLayers.keys().next().value!);
  return layer;
 }
 let last=0,lastEpoch=-1,viewWidth=ARENA_W;
 // A portrait camera zooms in on the actual world, not on a stretched sprite.
 // Discrete zoom steps and hysteresis avoid reallocating the canvas on every hit.
 function battleCamera(fighters:readonly View[],aspect:number,epoch:number,closeCombat:boolean){
  if(!aspect||aspect<.66||!fighters[0]||!fighters[1]){viewWidth=ARENA_W;return {w:ARENA_W,h:ARENA_H,left:0,top:0};}
  const a=fighters[0],b=fighters[1],gap=Math.abs(a.x-b.x),need=Math.min(ARENA_W,Math.max(closeCombat?144:176,Math.ceil((closeCombat?Math.max(134,Math.max(a.y,b.y)+90):ARENA_H)/aspect),gap+82));
  const sizes=[144,160,176,208,240,256,288,320,352,384] as const;
  if(epoch!==lastEpoch||need>viewWidth||need<viewWidth-35)viewWidth=sizes.find(w=>w>=need)??ARENA_W;
  const h=Math.max(closeCombat?134:ARENA_H,Math.min(480,Math.round(viewWidth*aspect)));
  const mid=(a.x+b.x)/2,left=Math.max(0,Math.min(ARENA_W-viewWidth,Math.round(mid-viewWidth/2)));
  // Keep close grounded fighters in the middle rather than putting a
  // full empty sky above them. Rise with aerial combos to preserve headroom.
  const top=closeCombat?Math.max(16-FLOOR+Math.max(a.y,b.y)+48,Math.round(h*.75-FLOOR)):Math.round((h-ARENA_H)*.55);
  return {w:viewWidth,h,left,top};
 }

 return (fighters:readonly View[],t:number,reduced:boolean,effects:readonly StageImpact[]=[],map=0,disciplines:readonly DisciplineFx[]=[],cinematic=true,epoch=0,gates:HavocGates|null=null,awakening:Discipline|null=null,battleAspect=0,contacts:readonly CombatContact[]=[],quality:RenderTier=4,puppets:readonly PuppetView[]=[],tides:readonly TideWire[]=[],tideElapsed=0,finishers:readonly FinisherWire[]=[],propsOnly=false,rasterLimit=4)=>{
  const closePortrait=battleAspect>=.66&&fighters.some(f=>f.articulated);
  const camera=battleCamera(fighters,battleAspect,epoch,closePortrait);
  // Portrait Havoc uses a bounded 2x–4x raster while its simulation and camera
  // stay in the same logical world. Pixel sprites remain crisp; curved
  // energy and impact silhouettes render on the finer grid.
  // Higher-DPI mobile screens get a sharper effects buffer only within
  // a 540k-pixel ceiling; reduced-motion and wide arenas keep the safe 2x tier.
  const portrait=closePortrait,articulated=fighters.some(f=>f.articulated),pixels=camera.w*camera.h;
  const highDpi=portrait&&devicePixelRatio>=2&&!reduced;
  const raster=Math.min(rasterLimit,articulated?(highDpi&&quality>=4&&pixels*16<=540000?4:highDpi&&quality>=3&&pixels*9<=540000?3:pixels*4<=540000?2:1):1);
  if(canvas.width!==camera.w*raster)canvas.width=camera.w*raster;if(canvas.height!==camera.h*raster)canvas.height=camera.h*raster;
  const setData=(key:string,value:string)=>{if(canvas.dataset[key]!==value)canvas.dataset[key]=value;};
  setData('rasterScale',String(raster));setData('arenaRaster',String(SCENE_RASTER));setData('renderQuality',String(quality));setData('fighterDetail',articulated?'faceted-rig':'classic');
  c.imageSmoothingEnabled=false;
  if(battleAspect){setData('cameraLeft',String(camera.left));setData('cameraWidth',String(camera.w));setData('cameraHeight',String(camera.h));setData('cameraTop',String(camera.top));}else{delete canvas.dataset.cameraLeft;delete canvas.dataset.cameraWidth;delete canvas.dataset.cameraHeight;delete canvas.dataset.cameraTop;}
  const motion=cinematic&&!reduced;
  if(!motion||lastEpoch!==epoch||t<last){resetTail(0);resetTail(1);}
  lastEpoch=epoch;last=t;
  c.save();
  if(raster!==1)c.scale(raster,raster);
  if(camera.top||camera.w!==ARENA_W)c.translate(-camera.left,camera.top);
  const [tx,ty]=impactCamera(effects,t,!motion);
  const [fx,fy]=finisherCamera(finishers,tideElapsed,!motion);if(tx||ty||fx||fy)c.translate(tx+fx,ty+fy);
  // Cached portrait art includes sky/floor extension before the frame loop.
  if(closePortrait){
   const base=scene(map);
   const top=-camera.top, bottom=top+camera.h;
   const logicalWidth=base.width/SCENE_RASTER,logicalHeight=base.height/SCENE_RASTER;
   if(top<-SCENE_PAD)c.drawImage(base,0,0,base.width,SCENE_RASTER,-SCENE_PAD,top,logicalWidth,-SCENE_PAD-top);
   if(bottom>ARENA_H+SCENE_PAD)c.drawImage(base,0,base.height-SCENE_RASTER,base.width,SCENE_RASTER,-SCENE_PAD,ARENA_H+SCENE_PAD,logicalWidth,bottom-ARENA_H-SCENE_PAD);
   c.drawImage(base,-SCENE_PAD,-SCENE_PAD,logicalWidth,logicalHeight);
  }else{const layer=portraitScene(map,camera.h,camera.top);c.drawImage(layer,-SCENE_PAD,-SCENE_PAD-camera.top,layer.width/SCENE_RASTER,layer.height/SCENE_RASTER);}
  if(motion&&articulated){paintRiftAtmosphere(c,map,t,camera.left,camera.w,Math.max(0,camera.top),FLOOR,quality===2);paintRiftFloor(c,fighters,effects,disciplines,t,FLOOR,quality===2);}
  const surge=motion&&articulated&&quality>=3&&raster>=2;
  const surgeCrests=surge?paintSurgeCrests(c,disciplines,t,quality===4):0;
  setData('surgeCrests',String(surgeCrests));
  if(gates)paintArenaDestruction(c,gates,ARENA_W,FLOOR,t,reduced,camera.left-8,camera.left+camera.w+8,propsOnly);
  if(motion){
   for(let i=0;i<2;i++){
    const side=i as 0|1,fighter=fighters[i],tail=tails[side];
    if(!fighter?.articulated)continue;
    while(tail.length&&t-tail[0]!.t>124)spares[side].push(tail.shift()!);
    for(const ghost of tail){
     const age=t-ghost.t,dx=fighter.x-ghost.x,dy=fighter.y-ghost.y;
     if(age<20||dx*dx+dy*dy<9)continue;
     c.globalAlpha=(1-age/124)*.31;
     c.drawImage(ghost.canvas,Math.round(ghost.x)-STAMP_X,Math.round(FLOOR-ghost.y)-STAMP_Y);
    }
    c.globalAlpha=1;
    const recent=tail[tail.length-1];
    const trailMove=fighter.pose==='dash'||fighter.movingAttack&&(fighter.pose==='flight'||fighter.pose==='wind'||fighter.pose==='air-follow'||fighter.pose==='sky-chase-strike'||fighter.pose==='flash-return');
    const moved=!recent||Math.hypot(fighter.x-recent.x,fighter.y-recent.y)>4;
    if(trailMove&&moved&&(!recent||t-recent.t>=(quality===2?64:32)))stamp(side,fighter,t);
   }
  }
  for(const [i,f] of fighters.entries()){const school=f.awakened??(i===0?awakening:null);if(school){drawAwakenedAura(c,school,f.x,FLOOR-f.y,f.face,t,reduced);if(f.evolved)paintEvolution(c,school,f.x,FLOOR-f.y,f.face,t,reduced,quality===2);}}
  if(puppets.length)paintPuppets(c,puppets,FLOOR,t,reduced,quality===2);
  if(finishers.length)paintMantles(c,fighters,finishers,FLOOR,reduced,quality===2,tideElapsed);
  fighters.forEach((fighter,i)=>sprite(fighter,i,t,reduced,quality===2));
  if(puppets.length)paintPuppetBlades(c,puppets,FLOOR,t,reduced,quality===2);
  for(const fighter of fighters){if(!fighter.seat)continue;const x=Math.round(fighter.x),y=Math.round(FLOOR-fighter.y-57);c.fillStyle='#0b1728d9';c.fillRect(x-10,y-6,20,10);c.fillStyle=fighter.seat==='P1'?'#a5f7dc':'#ffc5a8';c.font='bold 7px monospace';c.textAlign='center';c.fillText(fighter.seat,x,y+1);}
  for(const fx of disciplines)drawElementalMotion(c,fx,t,reduced,fighters,quality===2);
  for(const fx of effects)paintStageImpact(c,fx,t,reduced,quality===2);
  setData('surgeContacts',String(surge?paintSurgeContacts(c,effects,t,quality===4):0));
  if(tides.length)paintTides(c,tides,fighters,t,FLOOR,reduced,quality===2,tideElapsed);
  paintFighterUltimates(c,fighters,finishers,FLOOR,t,reduced,quality===2,tideElapsed);
  if(finishers.length)paintCinematicFinishers(c,finishers,FLOOR,reduced,quality===2,tideElapsed,camera,fighters);
  for(let i=0;i<contacts.length;i++){
   const hit=contacts[i]!,age=t-hit.start;if(age<0||age>750)continue;
   // Separate real consecutive hits without replacing or aggregating them.
   let stack=0;for(let j=i-1;j>=0;j--){const prior=contacts[j]!;if(hit.start-prior.start>180)break;if(hit.side===prior.side&&Math.abs(hit.x-prior.x)<28)stack++;}
   const x=Math.max(camera.left+29,Math.min(camera.left+camera.w-29,hit.x+(hit.side===0?-13:13)+(stack%2?6:0)));
   const y=Math.max(15-camera.top,hit.y-13-(reduced?0:age*.035)-Math.min(3,stack)*9);
   paintCachedDamage(c,hit.damage,!!hit.broken,hit.side,x,y,age,reduced);
  }
  c.restore();
 };
}
