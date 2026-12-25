import {disciplines,type Discipline} from './samurai-disciplines';
import {paintCachedGlow} from './samurai-fx-cache';
/** All silhouettes are attached to the live fighter, never a separate overlay.
 * Compact devices keep the full silhouette with fewer internal rays. */
export function paintEvolution(c:CanvasRenderingContext2D,school:Discipline,x:number,y:number,face:number,t:number,reduced:boolean,compact:boolean){
 const {color,edge}=disciplines[school],core='#fff6d4',p=reduced?0:t*.0038;
 c.save();c.translate(x,y);c.scale(face,1);c.lineCap='round';c.lineJoin='round';
 if(!compact&&!reduced)paintCachedGlow(c,0,-26,56,color+'70',edge+'42',edge+'00',.38);
 const poly=(ink:string,pts:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill()};
 const line=(ink:string,w:number,pts:number[])=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.stroke()};
 const oval=(xx:number,yy:number,rx:number,ry:number,ink:string,w:number,a=0,b=Math.PI*2)=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.ellipse(xx,yy,Math.max(1,rx),Math.max(1,ry),0,a,b);c.stroke()};
 c.globalAlpha=.75;oval(0,1,27,6,edge,3);oval(0,1,22,4,color,1.5);
 switch(school){
 case 'earth':for(const d of [-1,1])for(let i=0;i<3;i++){const X=d*(17+i*9),h=44-i*9;poly(edge,[X-d*8,0,X-d*9,-h*.45,X,-h,X+d*8,-h*.4,X+d*4,0]);poly(color,[X-d*6,0,X,-h,X+d*3,-h*.35]);line(core,1.2,[X,-h,X+d*3,-h*.35,X+d*4,0]);}break;
 case 'water':for(const d of [-1,1]){c.save();c.scale(d,1);for(let i=0;i<3;i++){c.strokeStyle=i===0?edge:i===1?color:core;c.lineWidth=7-i*2.4;c.beginPath();c.moveTo(4,-4);c.bezierCurveTo(54,-8,49,-56,18,-60);c.quadraticCurveTo(36,-39,22,-26);c.stroke();}c.restore();}break;
 case 'air':for(const d of [-1,1]){c.save();c.scale(d,1);for(let i=0;i<(compact?3:5);i++){const Y=-20-i*7;poly(edge,[3,-20,22,Y-11,57-i*4,Y-15,34,Y+6]);poly(color,[8,-22,23,Y-8,51-i*4,Y-14,31,Y+3]);line(core,1,[16,-23,33,Y-4,51-i*4,Y-14]);}c.restore();}break;
 case 'fire':for(const d of [-1,1]){c.save();c.scale(d,1);const w=39+Math.sin(p)*3;poly(edge,[4,-21,12,-53,28,-67,w,-47,w+11,-16,26,-26,12,-4]);poly(color,[9,-24,16,-50,28,-61,w-4,-42,35,-23,19,-29]);poly(core,[16,-30,23,-49,28,-55,32,-37,25,-30]);line(color,1.5,[28,-61,w+10,-43,w+13,-30]);c.restore();}break;
 case 'light':oval(0,-57,24,8,edge,4);oval(0,-57,20,5,core,2);for(const d of [-1,1]){c.save();c.scale(d,1);for(let i=0;i<4;i++){const Y=-40+i*10;poly(edge,[5,-25,25,Y-13,47-i*4,Y-16,32,Y+5,16,-12]);poly(color,[9,-23,26,Y-10,43-i*4,Y-14,28,Y+2,17,-15]);line(core,1.4,[12,-24,31,Y-3,43-i*4,Y-14]);}c.restore();}break;
 case 'dark':for(let i=0;i<3;i++){const q=p+i*.9;oval(0,-23,32+i*4,17+i*7,edge,6,q,q+4);oval(0,-23,30+i*4,16+i*7,color,1.8,q+.12,q+3.9);}for(const d of [-1,1])poly(edge,[d*6,-34,d*20,-57,d*34,-49,d*22,-22,d*29,-8,d*9,-17]);break;
 case 'necromancer':for(const d of [-1,1])for(let i=0;i<3;i++){const X=d*(17+i*9),Y=-32-i*8;line(edge,6,[d*8,-9,X,-14,X,Y,X+d*7,Y-6]);line(color,2.5,[d*8,-9,X,-14,X,Y,X+d*7,Y-6]);oval(X+d*7,Y-6,3,3,core,1.4);}poly(edge,[-21,-49,-12,-62,-3,-52,0,-66,4,-53,13,-62,21,-49]);line(color,2,[-21,-49,-12,-62,-3,-52,0,-66,4,-53,13,-62,21,-49]);break;
 case 'summoner':for(let i=0;i<4;i++){const theta=i*Math.PI/2+(reduced?0:p),X=Math.cos(theta)*38,Y=-32+Math.sin(theta)*23;oval(X,Y,9,7,edge,4);poly(color,[X-12,Y+2,X-4,Y-10,X+3,Y-5,X+12,Y+1,X+1,Y+11]);poly(core,[X-3,Y-3,X+4,Y-3,X+2,Y+2]);line(color,1.2,[0,-20,X,Y]);}break;
 }
 c.restore();
}
