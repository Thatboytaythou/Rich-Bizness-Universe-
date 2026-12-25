import type {PuppetView} from './samurai-puppets';
import {paintCachedGlow} from './samurai-fx-cache.ts';
/** Animated spectral soldiers drawn on the main battle canvas, not an overlay. */
export function paintPuppets(c:CanvasRenderingContext2D,views:readonly PuppetView[],floor:number,t:number,reduced:boolean,compact:boolean){
 for(const [i,p] of views.entries()){
  const phase=reduced?0:t*.014+i*2.1,bob=Math.sin(phase)*1.4,leg=Math.sin(phase)*4,slash=p.strike?1:0;
  const bright=p.side===0?'#baffda':'#f2c4ff',edge=p.side===0?'#429f86':'#8e63a9',shadow=p.side===0?'#173d38':'#402b59';
  c.save();c.translate(p.x,floor);c.globalAlpha=Math.min(1,p.remaining/5)*.92;
  c.fillStyle='#0a171aaa';c.beginPath();c.ellipse(0,1,10,3,0,0,Math.PI*2);c.fill();
  if(!compact&&!reduced)paintCachedGlow(c,0,-16,19,edge+'90',shadow+'60',shadow+'00',.55);
  if(!compact&&!reduced){
   // Grave seal breaks up as the last half second expires.
   const a=t*.004+i*1.6,r=12+Math.max(0,5-p.remaining)*2;
   c.save();c.scale(1,.26);c.strokeStyle=edge;c.lineWidth=2;
   for(let k=0;k<3;k++){const u=a+k*2.094;c.beginPath();c.arc(0,0,r,u,u+1.6);c.stroke()}
   c.restore();
   for(let k=0;k<4;k++){
    const u=((t*.0016+k*.25+i*.13)%1),X=Math.cos(a+k*1.6)*13;
    c.fillStyle=k%2?edge:bright;c.fillRect(X,-u*32,1.2,3*(1-u))
   }
  }
  c.translate(0,bob);c.scale(p.face,1);
  const line=(color:string,w:number,points:number[])=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let j=2;j<points.length;j+=2)c.lineTo(points[j]!,points[j+1]!);c.stroke()};
  const poly=(color:string,points:number[])=>{c.fillStyle=color;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let j=2;j<points.length;j+=2)c.lineTo(points[j]!,points[j+1]!);c.closePath();c.fill()};
  c.lineCap='round';c.lineJoin='round';
  line(shadow,5,[-4,-12,-5+leg,-5,-8+leg,0]);line(edge,2,[-4,-12,-5+leg,-5,-8+leg,0]);
  line(shadow,5,[4,-12,5-leg,-5,8-leg,0]);line(bright,1.4,[4,-12,5-leg,-5,8-leg,0]);
  poly(shadow,[-10,-25,-6,-31,7,-31,11,-23,6,-12,-6,-12]);poly(edge,[-7,-25,0,-29,7,-25,4,-15,-4,-15]);
  for(let j=0;j<3;j++)line(bright,1.1,[-5,-24+j*4,0,-21+j*4,5,-24+j*4]);
  poly(shadow,[-8,-31,-8,-42,-2,-46,6,-45,9,-40,6,-31,1,-29,-5,-32]);poly(bright,[-5,-39,-2,-43,5,-42,6,-36,3,-32,-3,-33]);
  poly('#152b30',[-4,-39,0,-38,-1,-35,-4,-35]);poly('#152b30',[2,-38,5,-39,5,-35,2,-35]);
  line(edge,2,[-7,-27,-12,-22,-12,-15]);line(bright,2,[7,-26,slash?11:10,slash?-20:-19,13,slash?-22:-18]);
  if(!slash){
   line(shadow,4,[12,-19,18,-39]);line(bright,1.5,[12,-19,18,-39]);
  }
  c.restore();
 }
 for(const side of [0,1] as const){const squad=views.filter(p=>p.side===side);if(!squad.length)continue;const x=Math.max(30,Math.min(354,squad.reduce((a,p)=>a+p.x,0)/squad.length)); c.save();c.font='bold 7px monospace';c.textAlign='center';c.fillStyle='#10221ecc';c.fillRect(x-29,floor+5,58,11);c.fillStyle=side===0?'#baffda':'#f2c4ff';c.fillText(squad.length+' · '+Math.ceil(squad[0]!.remaining/10)+'s',x,floor+13);c.restore();}
}
/** The dragon's leading jaw is tied to the existing live projectile region. */
export function paintDragon(c:CanvasRenderingContext2D,x:number,y:number,face:number,progress:number,t:number,reduced:boolean,compact:boolean,spirit=false){
 const edge=spirit?'#563477':'#86242e',color=spirit?'#da91ff':'#ff962e',core=spirit?'#f9efff':'#fff5ae';
 c.save();c.translate(x,y);c.scale(face,1);c.lineJoin='round';c.lineCap='round';
 const sway=reduced?0:t*.8,extent=46+progress*25;
 const pts:number[]=[];for(let i=0;i<=10;i++){const q=i/10;pts.push(-q*extent,Math.sin(q*8+sway)*9*q);}
 if(!compact&&!reduced){
  c.save();c.globalAlpha*=.68;
  for(let k=0;k<12;k++){
   const u=(t*.095+k*.08333)%1,xx=-u*extent,yy=Math.sin(u*8+sway)*9*u+(k%2?1:-1)*(7+u*13);
   c.strokeStyle=k%3?color:core;c.lineWidth=1.8*(1-u)+.35;c.beginPath();c.moveTo(xx,yy);c.lineTo(xx-3-u*8,yy+Math.sin(sway+k)*4);c.stroke()
  }
  c.restore()
 }
 const path=()=>{c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);};
 c.strokeStyle=edge;c.lineWidth=13;path();c.stroke();c.strokeStyle=color;c.lineWidth=8;path();c.stroke();c.strokeStyle=core;c.lineWidth=2;path();c.stroke();
 const poly=(fill:string,points:number[])=>{c.fillStyle=fill;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let j=2;j<points.length;j+=2)c.lineTo(points[j]!,points[j+1]!);c.closePath();c.fill()};
 for(let i=2;i<10;i+=compact?3:2){const a=pts[i*2]!,b=pts[i*2+1]!;poly(edge,[a-5,b-3,a-9,b-13,a+4,b-4]);poly(color,[a-5,b+3,a-11,b+11,a+4,b+4]);}
 if(!compact&&!reduced)paintCachedGlow(c,0,0,25,color+'ac',edge+'60',edge+'00',.64);
 if(!compact){
  // Curved cheek fins and trailing whiskers share the head's local space.
  for(const side of [-1,1]){
   const wave=reduced?0:Math.sin(sway+side)*6;
   c.beginPath();c.moveTo(-5,side*5);c.quadraticCurveTo(-15,side*24,-37,side*14+wave);
   c.quadraticCurveTo(-25,side*12,-13,side*3);c.fillStyle=color;c.fill();
   c.beginPath();c.moveTo(5,side*4);c.bezierCurveTo(-19,side*5,-16,side*29,-44,side*13+wave);
   c.lineWidth=1.1;c.strokeStyle=core;c.stroke()
  }
 }
 poly(edge,[-21,-6,-17,-18,-23,-27,-8,-18,4,-15,13,-6,17,0,8,7,-4,5,-12,10,-22,4]);
 poly(color,[-18,-6,-12,-16,-4,-13,8,-9,14,-4,8,-1,-1,-2,-7,3,-18,4]);
 poly(core,[-10,-13,-7,-23,-2,-12]);poly(core,[-5,-8,2,-7,-3,-4]);
 poly('#261526',[0,-1,13,-3,9,3,1,3]);poly(core,[7,-2,9,-2,8,1,4,-1]);poly(color,[-8,5,4,6,13,2,7,9,-8,9]);
 // Keep flames inside the jaw instead of indicating a false hit far ahead.
 const gape=reduced?1:1.5+Math.sin(t*1.8)*1.4;
 poly(edge,[-4,2,14,2+gape,9,7+gape,-5,6]);poly(core,[3,4,5,1,6,5,9,4,11,1,12,5]);
 poly(color,[-3,1,5,-1,15,1+gape,6,3]);poly(core,[0,1,6,.5,11,1+gape*.5,4,2]);
 if(!compact&&!reduced){
  for(let k=0;k<7;k++){
   const u=(k/7+t*.14)%1,X=-11-u*21,Y=-9-8*Math.sin(u*3.14);
   poly(k%2?color:core,[X,Y,X-8,Y-5-u*6,X-3,Y+3])
  }
 }
 c.restore();
}

// Paint only active blades over the fighters. Keep the squad behind their
// silhouettes and use the same strike flags for local, network and replay.
export function paintPuppetBlades(c:CanvasRenderingContext2D,views:readonly PuppetView[],floor:number,t:number,reduced:boolean,compact:boolean){
 for(let i=0;i<views.length;i++){
  const p=views[i]!;
  if(!p.strike)continue;
  const bright=p.side===0?'#baffda':'#f2c4ff',edge=p.side===0?'#429f86':'#8e63a9';
  const bob=reduced?0:Math.sin(t*.014+i*2.1)*1.4;
  c.save();c.translate(p.x,floor+bob);c.scale(p.face,1);
  c.globalAlpha=Math.min(1,p.remaining/5)*.92;
  c.lineCap='round';
  if(!reduced){
   c.fillStyle=edge;c.beginPath();c.moveTo(4,-10);c.quadraticCurveTo(21,-8,29,-27);
   c.quadraticCurveTo(20,-16,4,-10);c.fill();
   if(!compact){
    c.strokeStyle=bright;c.lineWidth=1;c.beginPath();c.moveTo(7,-8);c.quadraticCurveTo(22,-9,29,-27);c.stroke();
    for(let k=0;k<4;k++){
     const a=t*.016+k*1.57;c.beginPath();c.moveTo(28,-26);c.lineTo(28+Math.cos(a)*4,-26+Math.sin(a)*4);c.stroke()
    }
   }
  }
  c.beginPath();c.moveTo(13,-22);c.lineTo(29,-27);
  c.lineWidth=3.5;c.strokeStyle='#0d1927';c.stroke();
  c.lineWidth=1.6;c.strokeStyle=bright;c.stroke();
  c.fillStyle=edge;c.fillRect(14,-25,2,6);
  c.restore()
 }
}
