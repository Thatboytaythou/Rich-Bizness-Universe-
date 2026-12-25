import type {PuppetView} from './samurai-puppets';
import {paintCachedGlow} from './samurai-fx-cache';
/** Animated spectral soldiers drawn on the main battle canvas, not an overlay. */
export function paintPuppets(c:CanvasRenderingContext2D,views:readonly PuppetView[],floor:number,t:number,reduced:boolean,compact:boolean){
 for(const [i,p] of views.entries()){
  const phase=reduced?0:t*.014+i*2.1,bob=Math.sin(phase)*1.4,leg=Math.sin(phase)*4,slash=p.strike?1:0;
  const bright=p.side===0?'#baffda':'#f2c4ff',edge=p.side===0?'#429f86':'#8e63a9',shadow=p.side===0?'#173d38':'#402b59';
  c.save();c.translate(p.x,floor);c.globalAlpha=Math.min(1,p.remaining/5)*.92;
  c.fillStyle='#0a171aaa';c.beginPath();c.ellipse(0,1,10,3,0,0,Math.PI*2);c.fill();
  if(!compact&&!reduced)paintCachedGlow(c,0,-16,19,edge+'90',shadow+'60',shadow+'00',.55);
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
  line(edge,2,[-7,-27,-12,-22,-12,-15]);line(bright,2,[7,-26,slash?16:10,slash?-24:-19,slash?25:13,slash?-22:-18]);
  line(shadow,4,[slash?24:12,slash?-23:-19,slash?41:18,slash?-28:-39]);line(bright,1.5,[slash?24:12,slash?-23:-19,slash?41:18,slash?-28:-39]);
  if(slash){c.strokeStyle=bright;c.globalAlpha=.72;c.lineWidth=2;c.beginPath();c.ellipse(13,-24,22,12,-.4,-.8,1.7);c.stroke();}
  c.restore();
 }
 for(const side of [0,1] as const){const squad=views.filter(p=>p.side===side);if(!squad.length)continue;const x=squad.reduce((a,p)=>a+p.x,0)/squad.length; c.save();c.font='bold 7px monospace';c.textAlign='center';c.fillStyle='#10221ecc';c.fillRect(x-29,floor+5,58,11);c.fillStyle=side===0?'#baffda':'#f2c4ff';c.fillText(squad.length+' · '+Math.ceil(squad[0]!.remaining/10)+'s',x,floor+13);c.restore();}
}
/** The dragon's leading jaw is tied to the existing live projectile region. */
export function paintDragon(c:CanvasRenderingContext2D,x:number,y:number,face:number,progress:number,t:number,reduced:boolean,compact:boolean,spirit=false){
 const edge=spirit?'#563477':'#86242e',color=spirit?'#da91ff':'#ff962e',core=spirit?'#f9efff':'#fff5ae';
 c.save();c.translate(x,y);c.scale(face,1);c.lineJoin='round';c.lineCap='round';
 const sway=reduced?0:t*.8,extent=46+progress*25;
 const pts:number[]=[];for(let i=0;i<=10;i++){const q=i/10;pts.push(-q*extent,Math.sin(q*8+sway)*9*q);}
 const path=()=>{c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);};
 c.strokeStyle=edge;c.lineWidth=13;path();c.stroke();c.strokeStyle=color;c.lineWidth=8;path();c.stroke();c.strokeStyle=core;c.lineWidth=2;path();c.stroke();
 const poly=(fill:string,points:number[])=>{c.fillStyle=fill;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let j=2;j<points.length;j+=2)c.lineTo(points[j]!,points[j+1]!);c.closePath();c.fill()};
 for(let i=2;i<10;i+=compact?3:2){const a=pts[i*2]!,b=pts[i*2+1]!;poly(edge,[a-5,b-3,a-9,b-13,a+4,b-4]);poly(color,[a-5,b+3,a-11,b+11,a+4,b+4]);}
 if(!compact&&!reduced)paintCachedGlow(c,0,0,25,color+'ac',edge+'60',edge+'00',.64);
 poly(edge,[-21,-6,-17,-18,-23,-27,-8,-18,4,-15,13,-6,17,0,8,7,-4,5,-12,10,-22,4]);
 poly(color,[-18,-6,-12,-16,-4,-13,8,-9,14,-4,8,-1,-1,-2,-7,3,-18,4]);
 poly(core,[-10,-13,-7,-23,-2,-12]);poly(core,[-5,-8,2,-7,-3,-4]);
 poly('#261526',[0,-1,13,-3,9,3,1,3]);poly(core,[7,-2,9,-2,8,1,4,-1]);poly(color,[-8,5,4,6,13,2,7,9,-8,9]);
 for(let i=0;i<(compact?2:5);i++){const xx=15+i*7,yy=(i%2?1:-1)*(3+i*.8);poly(i%2?core:color,[xx,yy-2,xx+8,yy,xx,yy+2]);}
 c.restore();
}
