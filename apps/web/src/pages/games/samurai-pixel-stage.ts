import {impactCamera, paintStageImpact, type StageImpact} from './samurai-fight-fx';
import {drawDisciplineFx,type DisciplineFx} from './samurai-disciplines';
import {createArticulatedFighters,type FighterView} from './samurai-pixel-fighter';
import {palettes} from './samurai-pixel-roster';
type View=FighterView;
export const ARENA_W=384,ARENA_H=176,FLOOR=147;
export function pixelStage(canvas:HTMLCanvasElement){
 const c=canvas.getContext('2d',{alpha:false})!;
 const backdrop=document.createElement('canvas');backdrop.width=ARENA_W;backdrop.height=ARENA_H;
 const b=backdrop.getContext('2d')!;
 const block=(x:number,y:number,w:number,h:number,color:string)=>{b.fillStyle=color;b.fillRect(x|0,y|0,w,h)};
 block(0,0,384,176,'#111a34');
 for(let i=0;i<9;i++)block(0,24+i*12,384,12,['#20213e','#272344','#32294a','#40304c','#513951','#584254','#624959','#66505b','#6b525b'][i]!);
 for(let i=0;i<40;i++)block((i*67+13)%384,(i*29+7)%80,1+i%2,1,i%3?'#a18a86':'#cbb5a0');
 b.fillStyle='#eab997';b.beginPath();b.arc(290,51,23,0,Math.PI*2);b.fill();
 for(let i=0;i<4;i++)block(269,45+i*9,41,2,'#b77c86');
 for(let i=0;i<18;i++){
  const x=i*23-8, y=80+(i*31)%38;
  block(x,y,24,70,i%2?'#28283d':'#29263c');
  block(x+1,y-4,17,4,'#20243a');block(x-3,y,26,3,'#1e2135');
  if(i%3!==0)block(x+8,y+11,3,4,'#bd9b76');
 }
 block(0,129,384,20,'#182735');
 for(const x of [19,337]){
  block(x,85,4,51,'#121e29');block(x-10,83,24,4,'#18202c');block(x+6,93,9,11,'#ed9e67');block(x+8,96,5,6,'#fbdca3');
  block(x+5,91,11,2,'#a56f65');block(x+5,104,11,2,'#a56f65');
 }
 block(0,FLOOR,384,29,'#263335');block(0,FLOOR,384,2,'#9c796c');
 for(let i=1;i<9;i++){b.strokeStyle='#43504c';b.beginPath();b.moveTo(128+i*15,149);b.lineTo(i*53-45,175);b.stroke()}
 for(const y of [156,167])block(0,y,384,1,'#43504c');
 const articulated=createArticulatedFighters(c,FLOOR);
 const ghostFighter=createArticulatedFighters(c,FLOOR);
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
 const filters=['#0000','#4c8cff4d','#9e347744'];
 type Ghost={fighter:View;t:number};
 const tails:[Ghost[],Ghost[]]=[[],[]];
 let last=0,lastEpoch=-1;
 return (fighters:readonly View[],t:number,reduced:boolean,effects:readonly StageImpact[]=[],map=0,disciplines:readonly DisciplineFx[]=[],cinematic=true,epoch=0)=>{
  const motion=cinematic&&!reduced;
  if(!motion||lastEpoch!==epoch||t<last){tails[0].length=tails[1].length=0;}
  lastEpoch=epoch;last=t;
  c.imageSmoothingEnabled=false;c.save();
  const [tx,ty]=impactCamera(effects,t,!motion);
  if(tx||ty){
   c.drawImage(backdrop,-4,-4,ARENA_W+8,ARENA_H+8);
   c.translate(tx,ty);
  }
  c.drawImage(backdrop,0,0);
  if(map>0){c.fillStyle=filters[map]??filters[0]!;c.fillRect(0,0,ARENA_W,FLOOR);}
  if(motion){
   for(let i=0;i<2;i++){
    const fighter=fighters[i],tail=tails[i as 0|1];
    if(!fighter?.articulated)continue;
    while(tail.length&&t-tail[0]!.t>124)tail.shift();
    for(const ghost of tail){
     const age=t-ghost.t;
     if(age<20||Math.hypot(fighter.x-ghost.fighter.x,fighter.y-ghost.fighter.y)<3)continue;
     c.save();c.globalAlpha=(1-age/124)*.34;
     ghostFighter(ghost.fighter,i,t,false);c.restore();
    }
    const recent=tail[tail.length-1];
    if((fighter.pose==='dash'||fighter.pose==='flight'&&fighter.movingAttack) && (!recent||t-recent.t>=24)){
     tail.push({fighter:{...fighter},t});if(tail.length>4)tail.shift();
    }
   }
  }
  fighters.forEach((fighter,i)=>sprite(fighter,i,t,reduced));
  for(const fx of disciplines)drawDisciplineFx(c,fx,t,reduced);
  for(const fx of effects)paintStageImpact(c,fx,t,reduced);
  c.restore();
 };
}
