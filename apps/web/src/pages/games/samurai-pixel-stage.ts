import {gateAt,gateLine,type HavocGates} from './samurai-havoc-gates';
import {paintArenaBackdrop,SCENE_PAD} from './samurai-arena-art';
import {impactCamera, paintStageImpact, type StageImpact} from './samurai-fight-fx';
import {drawDisciplineFx,drawAwakenedAura,type Discipline,type DisciplineFx} from './samurai-disciplines';
import {createArticulatedFighters,type FighterView} from './samurai-pixel-fighter';
import {palettes,starter,challenger} from './samurai-pixel-roster';
type View=FighterView;
export const ARENA_W=384,ARENA_H=176,FLOOR=147;
export function pixelStage(canvas:HTMLCanvasElement){
 const c=canvas.getContext('2d',{alpha:false})!;
 const backdrops:Array<HTMLCanvasElement|undefined>=new Array(3);
 function scene(map:number){
  const index=map===1||map===2?map:0;
  let layer=backdrops[index];
  if(!layer){
   layer=document.createElement('canvas');
   layer.width=ARENA_W+2*SCENE_PAD;layer.height=ARENA_H+2*SCENE_PAD;
   paintArenaBackdrop(layer,index,ARENA_W,ARENA_H,FLOOR);backdrops[index]=layer;
  }
  return layer;
 }
 c.imageSmoothingEnabled=false;
 const articulated=createArticulatedFighters(c,FLOOR);
 function sprite(f:View,index:number,t:number,reduced:boolean){
  if(f.articulated){articulated(f,index,t,reduced);return;}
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
  const layer=document.createElement('canvas');layer.width=base.width;layer.height=h+2*SCENE_PAD;
  const ctx=layer.getContext('2d',{alpha:false})!;ctx.imageSmoothingEnabled=false;
  if(top)ctx.drawImage(base,0,0,base.width,1,0,0,base.width,top);
  ctx.drawImage(base,0,top);
  const lower=layer.height-top-base.height;
  if(lower>0)ctx.drawImage(base,0,base.height-1,base.width,1,0,top+base.height,base.width,lower);
  portraitLayers.set(key,layer);if(portraitLayers.size>6)portraitLayers.delete(portraitLayers.keys().next().value!);
  return layer;
 }
 let last=0,lastEpoch=-1,viewWidth=ARENA_W;
 // A portrait camera zooms in on the actual world, not on a stretched sprite.
 // Discrete zoom steps and hysteresis avoid reallocating the canvas on every hit.
 function battleCamera(fighters:readonly View[],aspect:number,epoch:number){
  if(!aspect||aspect<.66||!fighters[0]||!fighters[1]){viewWidth=ARENA_W;return {w:ARENA_W,h:ARENA_H,left:0,top:0};}
  const a=fighters[0],b=fighters[1],gap=Math.abs(a.x-b.x),need=Math.min(ARENA_W,Math.max(176,Math.ceil(ARENA_H/aspect),gap+82));
  const sizes=[176,208,240,256,288,320,352,384] as const;
  if(epoch!==lastEpoch||need>viewWidth||need<viewWidth-35)viewWidth=sizes.find(w=>w>=need)??ARENA_W;
  const h=Math.max(ARENA_H,Math.min(480,Math.round(viewWidth*aspect)));
  const mid=(a.x+b.x)/2,left=Math.max(0,Math.min(ARENA_W-viewWidth,Math.round(mid-viewWidth/2)));
  return {w:viewWidth,h,left,top:Math.round((h-ARENA_H)*.55)};
 }

 return (fighters:readonly View[],t:number,reduced:boolean,effects:readonly StageImpact[]=[],map=0,disciplines:readonly DisciplineFx[]=[],cinematic=true,epoch=0,gates:HavocGates|null=null,awakening:Discipline|null=null,battleAspect=0)=>{
  const camera=battleCamera(fighters,battleAspect,epoch);
  if(canvas.width!==camera.w)canvas.width=camera.w;if(canvas.height!==camera.h)canvas.height=camera.h;
  c.imageSmoothingEnabled=false;
  if(battleAspect){canvas.dataset.cameraLeft=String(camera.left);canvas.dataset.cameraWidth=String(camera.w);canvas.dataset.cameraTop=String(camera.top);}else{delete canvas.dataset.cameraLeft;delete canvas.dataset.cameraWidth;delete canvas.dataset.cameraTop;}
  const motion=cinematic&&!reduced;
  if(!motion||lastEpoch!==epoch||t<last){resetTail(0);resetTail(1);}
  lastEpoch=epoch;last=t;
  c.save();
  if(camera.top||camera.w!==ARENA_W)c.translate(-camera.left,camera.top);
  const [tx,ty]=impactCamera(effects,t,!motion);
  if(tx||ty)c.translate(tx,ty);
  // Cached portrait art includes sky/floor extension before the frame loop.
  c.drawImage(portraitScene(map,camera.h,camera.top),-SCENE_PAD,-SCENE_PAD-camera.top);
  if(gates){
   for(const dir of [-1,1] as const){
    const gate=gateAt(gates,dir),x=gateLine(dir,ARENA_W),age=t-gate.hitAt;
    const glow=gate.hitAt>=0&&age<240;
    if(gate.integrity){
     c.fillStyle='#101226';c.fillRect(x-5,FLOOR-68,10,68);
     c.fillStyle=gate.integrity===2?'#774269':'#a55161';c.fillRect(x-3,FLOOR-66,6,65);
     c.fillStyle=glow?'#fff0bc':'#eba175';c.fillRect(x-1,FLOOR-64,2,62);
     c.fillStyle='#efc098';c.fillRect(x-7,FLOOR-70,14,4);
     if(gate.integrity===1){
      c.fillStyle='#13142c';c.fillRect(x-4,FLOOR-38,7,3);c.fillRect(x-1,FLOOR-35,6,3);c.fillRect(x-4,FLOOR-32,6,2);
     }
    }else{
     c.fillStyle='#5c3d57';c.fillRect(x-7,FLOOR-5,14,5);
     if(glow&&!reduced){
      c.fillStyle='#ffcb85';
      for(let j=0;j<7;j++)c.fillRect(x+dir*(j-3)*age*.09,FLOOR-52+j*6+age*.1,2+j%3,3);
     }
    }
   }
  }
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
    if((fighter.pose==='dash'||fighter.pose==='flight'&&fighter.movingAttack)&&(!recent||t-recent.t>=32))stamp(side,fighter,t);
   }
  }
  for(const [i,f] of fighters.entries()){const school=f.awakened??(i===0?awakening:null);if(school)drawAwakenedAura(c,school,f.x,FLOOR-f.y,f.face,t,reduced);}
  fighters.forEach((fighter,i)=>sprite(fighter,i,t,reduced));
  for(const fighter of fighters){if(!fighter.seat)continue;const x=Math.round(fighter.x),y=Math.round(FLOOR-fighter.y-57);c.fillStyle='#0b1728d9';c.fillRect(x-10,y-6,20,10);c.fillStyle=fighter.seat==='P1'?'#a5f7dc':'#ffc5a8';c.font='bold 7px monospace';c.textAlign='center';c.fillText(fighter.seat,x,y+1);}
  for(const fx of disciplines)drawDisciplineFx(c,fx,t,reduced);
  for(const fx of effects)paintStageImpact(c,fx,t,reduced);
  c.restore();
 };
}
