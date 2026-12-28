// Original procedural city art, geometry and navigable world. Logical world units
// are independent of screen density, camera size and render quality.
export const CITY_W=2600,CITY_H=1800;
export type District={n:string;x:number;y:number;w:number;h:number;c:string;accent:string;landmark:string};
export const DISTRICTS:District[]=[
 {n:'PORTAL PLAZA',x:0,y:0,w:850,h:620,c:'#183b36',accent:'#67ffba',landmark:'Emerald Gateway'},
 {n:'SMOKE ALLEY',x:850,y:0,w:900,h:620,c:'#26243a',accent:'#bda3fa',landmark:'Neon Exchange'},
 {n:'GOLD MARKET',x:1750,y:0,w:850,h:620,c:'#433522',accent:'#ffcb71',landmark:'Gilded Arcade'},
 {n:'META GARDENS',x:0,y:620,w:1000,h:1180,c:'#163a32',accent:'#80e8b9',landmark:'Sky Gardens'},
 {n:'VOID DISTRICT',x:1000,y:620,w:900,h:1180,c:'#28223e',accent:'#9e78ff',landmark:'Void Institute'},
 {n:'BOSS TOWER',x:1900,y:620,w:700,h:1180,c:'#412b31',accent:'#ff866e',landmark:'Crown Citadel'}
];
export type Point={x:number;y:number};
export type Block=Point&{w:number;h:number;height:number;tone:string;kind:'building'|'garden'|'market'};
export const BLOCKS:Block[]=[];
for(const [i,z] of DISTRICTS.entries()){
 const columns=Math.max(2,Math.floor(z.w/260)),rows=Math.max(2,Math.floor(z.h/250));
 for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
  const x=z.x+62+col*(z.w-80)/columns,y=z.y+78+row*(z.h-90)/rows,w=Math.min(135,(z.w-80)/columns-77),h=Math.min(117,(z.h-90)/rows-72);
  BLOCKS.push({x,y,w,h,height:48+((i*37+row*29+col*51)%103),tone:z.accent,kind:i===3?'garden':i===2?'market':'building'});
 }
}
export const BEACONS:Point[]=DISTRICTS.map((z,i)=>nearestStreet(i===0?640:z.x+z.w-72,i===0?400:z.y+z.h/2));
export function canOccupy(x:number,y:number,r=15){return Number.isFinite(x)&&Number.isFinite(y)&&x>=r&&y>=r&&x<=CITY_W-r&&y<=CITY_H-r&&!BLOCKS.some(b=>x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h)}
export function moveCity(p:Point,dx:number,dy:number,r=15){
 // Substep even large dashes: never tunnel through scenery.
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/12));
 for(let i=0;i<steps;i++){const x=Math.max(r,Math.min(CITY_W-r,p.x+dx/steps)),y=Math.max(r,Math.min(CITY_H-r,p.y+dy/steps));if(canOccupy(x,p.y,r))p.x=x;if(canOccupy(p.x,y,r))p.y=y}
}
export function nearestStreet(x:number,y:number):Point{
 x=Math.max(20,Math.min(CITY_W-20,x));y=Math.max(20,Math.min(CITY_H-20,y));
 if(canOccupy(x,y))return{x,y};
 for(let r=24;r<220;r+=24)for(let a=0;a<16;a++){const nx=x+Math.cos(a*Math.PI/8)*r,ny=y+Math.sin(a*Math.PI/8)*r;if(canOccupy(nx,ny))return{x:nx,y:ny}}
 return{x:640,y:400};
}
export type Actor=Point&{dir:number;moving?:boolean;strike?:number;dash?:number;power?:number;hurt?:number;boss?:boolean;kind?:number;name?:string;hp?:number;max?:number;remote?:boolean};
type Fx=Point&{r:number;life:number;kind?:'strike'|'aura'|'dash'|'hit';dir?:number};
type RenderState={player:Actor;enemies:Actor[];peers:Actor[];loot:(Point&{kind:string})[];particles:Fx[];camera:Point;time:number;target:Point;targetLabel:string;visited:number[];active:boolean};
const TAU=Math.PI*2;
function line(g:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,color:string,w=1){g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
function ellipse(g:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,c:string){g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,TAU);g.fill()}
function poly(g:CanvasRenderingContext2D,points:number[],color:string){g.fillStyle=color;g.beginPath();g.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)g.lineTo(points[i]!,points[i+1]!);g.closePath();g.fill()}
function rng(i:number){return Math.sin(i*191.317+13.23)*43758.5453%1}
function ground(g:CanvasRenderingContext2D){
 g.fillStyle='#10191d';g.fillRect(0,0,CITY_W,CITY_H);
 for(const z of DISTRICTS){
  const grad=g.createLinearGradient(z.x,z.y,z.x+z.w,z.y+z.h);grad.addColorStop(0,z.c);grad.addColorStop(1,'#11181b');g.fillStyle=grad;g.fillRect(z.x,z.y,z.w,z.h);
  g.strokeStyle='#71828930';g.lineWidth=2;for(let x=z.x;x<z.x+z.w;x+=44){g.beginPath();g.moveTo(x,z.y);g.lineTo(x,z.y+z.h);g.stroke()}for(let y=z.y;y<z.y+z.h;y+=44)line(g,z.x,y,z.x+z.w,y,'#71828930');
  g.fillStyle='#20292d';g.fillRect(z.x,z.y,z.w,47);g.fillRect(z.x,z.y,44,z.h);g.setLineDash([18,16]);line(g,z.x,z.y+24,z.x+z.w,z.y+24,'#c3ad7366',2);line(g,z.x+22,z.y,z.x+22,z.y+z.h,'#c3ad7366',2);g.setLineDash([]);
  g.font='700 14px system-ui';g.fillStyle=z.accent;g.fillText(z.n,z.x+56,z.y+31);
  for(let i=0;i<15;i++){const x=z.x+52+Math.abs(rng(i+z.x))*Math.max(0,z.w-90),y=z.y+53+Math.abs(rng(i+z.y+800))*Math.max(0,z.h-100);if(canOccupy(x,y,4)){g.fillStyle='#8ba69c38';g.fillRect(x-5,y-12,10,24);line(g,x,y-8,x,y+8,z.accent+'44',1)}}
 }
 for(let i=0;i<2300;i++){const x=Math.abs(rng(i+9900))*CITY_W,y=Math.abs(rng(i+6200))*CITY_H;g.fillStyle=i%2?'#d1e1d00e':'#00000021';g.fillRect(x,y,2+(i%5),1)}
 for(const z of DISTRICTS){for(let k=0;k<9;k++){const x=z.x+50+k*13;g.fillStyle='#d4dccb66';g.fillRect(x,z.y+8,6,31)}}
 for(const b of BLOCKS){for(let i=0;i<2;i++){const lx=b.x+b.w+21,ly=b.y+12+i*74;if(canOccupy(lx,ly,5)){ellipse(g,lx,ly,12,8,b.tone+'24');line(g,lx,ly,lx,ly-19,'#71818b',2);ellipse(g,lx,ly-19,5,3,b.tone+'aa')}}
 g.fillStyle='#0a0f1399';g.fillRect(b.x-11,b.y-11,b.w+22,b.h+22);g.strokeStyle=b.tone+'65';g.lineWidth=2;g.strokeRect(b.x-7,b.y-7,b.w+14,b.h+14)}
}
function building(g:CanvasRenderingContext2D,b:Block){
 const {x,y,w,h,height:ht,tone}=b;
 if(b.kind==='garden'){
  g.fillStyle='#466b4b';g.fillRect(x,y,w,h);g.strokeStyle='#a6bb8e';g.lineWidth=3;g.strokeRect(x,y,w,h);
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){const tx=x+20+i*(w-40)/2,ty=y+16+j*(h-32)/2;ellipse(g,tx+8,ty+9,18,10,'#06130f88');g.fillStyle='#675339';g.fillRect(tx-3,ty-16,6,19);ellipse(g,tx,ty-17,17,21,'#1b765a');ellipse(g,tx-5,ty-24,10,11,'#6bc28c');}
  return;
 }
 const H=b.kind==='market'?20:Math.min(52,ht*.43);const d=H*.31;
 poly(g,[x+11,y+10,x+w+H*.55,y+10,x+w+H*.55,y+h+H*.2,x+11,y+h+H*.2],'#05090c80');
 const grad=g.createLinearGradient(x,y-H,x+w,y+h);grad.addColorStop(0,'#53616a');grad.addColorStop(1,'#19252c');
 poly(g,[x,y-H,x+w,y-H,x+w,y+h-H,x,y+h-H],tone+'48');
 poly(g,[x,y+h-H,x+w,y+h-H,x+w,y+h,x,y+h],'#18232a');
 poly(g,[x+w,y-H,x+w+d,y-H+d,x+w+d,y+h+d,x+w,y+h],'#0d151d');
 g.fillStyle=grad;g.fillRect(x,y-H,w,h);g.strokeStyle=tone+'c0';g.lineWidth=2;g.strokeRect(x,y-H,w,h);
 g.fillStyle='#1d2b32';g.fillRect(x+8,y-H+8,w-16,h-16);g.strokeStyle='#647982';g.strokeRect(x+8,y-H+8,w-16,h-16);
 for(let j=0;j<Math.floor(H/17);j++)for(let i=0;i<Math.floor(w/19);i++){let wy=y+h-H+7+j*17;g.fillStyle=(i+j)%3===0?tone+'bd':'#344951';g.fillRect(x+7+i*19,wy,10,7)}
 for(let i=0;i<3;i++){g.fillStyle='#65727b';g.fillRect(x+14+i*24,y-H+16,16,17);line(g,x+16+i*24,y-H+21,x+28+i*24,y-H+21,'#182329',2)}
 if(b.kind==='market'){for(let i=0;i<Math.floor(w/13);i++)g.fillStyle=i%2?tone:'#243a44',g.fillRect(x+i*13,y+h-15,13,15)}
 line(g,x+2,y+h-H,x+w-2,y+h-H,tone,3);
 if(b.kind==='building'){g.fillStyle='#121f27';g.fillRect(x+w-38,y-H+9,25,35);g.strokeStyle=tone+'66';g.strokeRect(x+w-38,y-H+9,25,35);for(let k=0;k<4;k++)line(g,x+w-35,y-H+14+k*6,x+w-17,y-H+14+k*6,'#6d8b90',1);ellipse(g,x+24,y-H+14,7,5,'#a5bcc6');line(g,x+24,y-H+15,x+24,y-H-8,'#b8e7de',2);g.fillStyle=tone+'b0';g.fillRect(x+6,y+h-10,16,4);}
}
function traffic(g:CanvasRenderingContext2D,x:number,y:number,color:string,d:number){
 g.save();g.translate(x,y);g.rotate(d);ellipse(g,3,5,24,9,'#02070ca0');poly(g,[-20,-9,14,-9,23,-4,23,4,14,9,-20,9,-24,3,-24,-3],color);g.fillStyle='#122631';g.fillRect(-8,-7,17,14);poly(g,[9,-7,16,-5,16,5,9,7],'#608a99');line(g,-8,-7,-8,7,'#c8d5d3',1);g.fillStyle='#dbb269';g.fillRect(19,-7,4,4);g.fillRect(19,3,4,4);g.fillStyle='#e55a4c';g.fillRect(-23,-6,3,3);g.fillRect(-23,3,3,3);for(const [a,b] of [[-14,-10],[-14,8],[13,-10],[13,8]]){g.fillStyle='#091118';g.fillRect(a!,b!,8,3)}g.restore()
}
function ring(g:CanvasRenderingContext2D,x:number,y:number,color:string,t:number,small=false){
 ellipse(g,x,y+3,small?15:32,small?8:14,'#030907a0');g.strokeStyle=color+'88';g.lineWidth=3;g.beginPath();g.ellipse(x,y,small?16:38,small?9:18,0,0,TAU);g.stroke();
 g.save();g.translate(x,y);g.scale(1,.5);g.rotate(t*.7);g.strokeStyle=color;g.lineWidth=3;for(let i=0;i<4;i++){g.beginPath();g.arc(0,0,small?15:32,i*TAU/4,i*TAU/4+1);g.stroke()}g.restore();
}
function actor(g:CanvasRenderingContext2D,a:Actor,t:number){
 const enemy=a.kind!==undefined,scale=a.boss?1.7:enemy?1.07:1.2,move=a.moving?Math.sin(t*15+a.x*.015):0,hit=a.strike??0,face=Math.cos(a.dir)<-.15?-1:1;
 g.save();g.translate(a.x,a.y);g.scale(scale,scale);ellipse(g,1,2,19,8,'#020508ae');
 const color=enemy?(a.boss?'#feb573':['#ac89f3','#e97580','#8ce1db'][a.kind!%3]??'#bba4fa'):(a.remote?'#80d6ff':'#e8c276');
 const cloth=enemy?'#38253c':'#20393c',skin=enemy?'#667581':'#b68a72';
 if(a.dash&&a.dash>0){g.globalAlpha=.25;ellipse(g,-Math.cos(a.dir)*34,-20,18,28,color);g.globalAlpha=1}
 g.translate(0,Math.abs(move)*-3);g.scale(face,1);
 // Articulated legs, torso, shoulders, head, arms and weapon. Footfalls alternate.
 const step=move*8;line(g,-6,-19,-10+step,-1,'#111a21',9);line(g,6,-19,10-step,-1,'#18232b',9);line(g,-10+step,-1,-4+step,0,color,4);line(g,10-step,-1,16-step,0,color,4);
 const armor=g.createLinearGradient(-15,-45,15,-18);armor.addColorStop(0,color+'ca');armor.addColorStop(.37,cloth);armor.addColorStop(1,'#101a22');g.fillStyle=armor;g.beginPath();g.moveTo(-14,-39);g.quadraticCurveTo(-17,-48,-9,-49);g.lineTo(10,-49);g.quadraticCurveTo(17,-44,15,-39);g.lineTo(9,-18);g.lineTo(-9,-18);g.closePath();g.fill();
 poly(g,[-12,-40,0,-46,12,-40,8,-26,-8,-26],color+'99');
 line(g,-8,-24,8,-24,color,3);line(g,0,-43,0,-28,'#f5fcf5b0',2);
 const arm=hit>0?24:Math.abs(move)*8;
 line(g,-12,-39,-15-step*.4,-23,'#18232b',9);ellipse(g,-15-step*.4,-23,4,5,skin);
 line(g,12,-39,14+arm,-26-hit*20,'#1b2b31',8);ellipse(g,14+arm,-26-hit*20,5,5,skin);
 ellipse(g,0,-50,10,11,skin);ellipse(g,-4,-54,4,6,'#f4c1a955');ellipse(g,4,-49,5,8,'#33273955');poly(g,[-11,-51,-9,-61,5,-64,11,-56,10,-50,-8,-53],enemy?'#273645':'#182626');line(g,-7,-49,7,-49,color,3);line(g,-5,-47,-2,-47,'#f6fbf9',1);line(g,2,-47,5,-47,'#f6fbf9',1);line(g,-2,-43,3,-43,'#6a4b46',1);
 if(enemy&&a.boss){poly(g,[-12,-55,-19,-69,-6,-60],color);poly(g,[12,-55,19,-69,6,-60],color)}
 if(!enemy||a.boss){line(g,18+arm,-26-hit*20,38+arm,-48-hit*30,'#c7f9ed',4);line(g,17+arm,-28-hit*20,22+arm,-24-hit*20,color,5)}
 g.restore();
 if(a.max&&a.hp!==undefined){g.fillStyle='#0c1419';g.fillRect(a.x-25*scale,a.y-73*scale,50*scale,5);g.fillStyle=color;g.fillRect(a.x-25*scale,a.y-73*scale,50*scale*Math.max(0,a.hp/a.max),5);}
 if(a.name){g.font='700 13px system-ui';g.textAlign='center';g.fillStyle='#e7f1ea';g.fillText(a.name,a.x,a.y-69*scale);g.textAlign='start'}
}
export function makeLivingRenderer(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d')!;const map=document.createElement('canvas');map.width=CITY_W;map.height=CITY_H;ground(map.getContext('2d')!);
 const fog=document.createElement('canvas');fog.width=170;fog.height=118;const mapctx=fog.getContext('2d')!;mapctx.drawImage(map,0,0,170,118);
 return (s:RenderState)=>{
  const g=ctx,w=canvas.width,h=canvas.height,t=s.time;g.clearRect(0,0,w,h);g.drawImage(map,s.camera.x,s.camera.y,w,h,0,0,w,h);g.save();g.translate(-s.camera.x,-s.camera.y);
  const inView=(x:number,y:number)=>x>s.camera.x-180&&x<s.camera.x+w+180&&y>s.camera.y-180&&y<s.camera.y+h+180;
  const z=DISTRICTS.find(z=>s.player.x>=z.x&&s.player.x<z.x+z.w&&s.player.y>=z.y&&s.player.y<z.y+z.h);
  for(const [i,d] of DISTRICTS.entries()){
    // Decorative traffic follows fixed lanes, independent of gameplay collision.
    const travel=(t*64+i*187)%Math.max(100,d.w-80);const x=d.x+40+travel,y=d.y+16;if(inView(x,y))traffic(g,x,y,i%2?'#bca06a':'#5eac9b',0);
    const y2=d.y+48+(t*51+i*153)%Math.max(100,d.h-90),x2=d.x+15;if(inView(x2,y2))traffic(g,x2,y2,'#7288a4',Math.PI/2);
  }
  for(const [i,b] of BEACONS.entries())if(inView(b.x,b.y)){ring(g,b.x,b.y,s.visited.includes(i)?'#9fd0bb':DISTRICTS[i]!.accent,t);const color=DISTRICTS[i]!.accent;
   if(i===0||i===4||i===5){g.save();g.translate(b.x,b.y);const grad=g.createRadialGradient(0,-30,3,0,-30,40);grad.addColorStop(0,color+'bb');grad.addColorStop(.65,color+'35');grad.addColorStop(1,'#0000');g.fillStyle=grad;g.fillRect(-40,-72,80,77);g.strokeStyle='#172e39';g.lineWidth=11;g.beginPath();g.ellipse(0,-27,27,36,0,Math.PI,TAU);g.lineTo(27,1);g.stroke();g.strokeStyle=color;g.lineWidth=2;g.beginPath();g.ellipse(0,-27,24,33,0,Math.PI,TAU);g.stroke();g.fillStyle='#314951';g.fillRect(-29,-25,8,28);g.fillRect(21,-25,8,28);for(let j=0;j<4;j++){const y=-62+(t*28+j*15)%61;line(g,-18+Math.sin(t+j)*7,y,18+Math.sin(t+j)*7,y,color+'7a',1.5)}g.restore()}
   else {g.fillStyle=color+'25';g.fillRect(b.x-13,b.y-65,26,65);poly(g,[b.x,b.y-65,b.x+10,b.y-49,b.x,b.y-33,b.x-10,b.y-49],color);line(g,b.x,b.y-4,b.x,b.y-70,color+'aa',2);}g.font='700 13px system-ui';g.textAlign='center';g.fillStyle='#e1eae4';g.fillText(DISTRICTS[i]!.landmark,b.x,b.y-76);g.textAlign='start'}
  for(const l of s.loot)if(inView(l.x,l.y)){const c=l.kind==='shard'?'#83ffe4':'#ffcd65';ring(g,l.x,l.y,c,t,true);const y=l.y-12+Math.sin(t*4+l.x)*4;poly(g,[l.x,y-10,l.x+8,y,l.x,y+10,l.x-8,y],c);line(g,l.x,y-7,l.x,y+6,'#fff',1)}
  const draws:{y:number;paint:()=>void}[]=[];
  for(const b of BLOCKS)if(inView(b.x,b.y))draws.push({y:b.y+b.h,paint:()=>{g.save();if(s.player.x>b.x-24&&s.player.x<b.x+b.w+25&&s.player.y<b.y-10&&s.player.y>b.y-65)g.globalAlpha=.28;building(g,b);g.restore()}});
  draws.sort((a,b)=>a.y-b.y).forEach(p=>p.paint());
  // Actors must remain readable even when passing north of a tall roof.
  for(const a of [...s.enemies,...s.peers,s.player].sort((a,b)=>a.y-b.y))if(inView(a.x,a.y))actor(g,a,t);
  ring(g,s.player.x,s.player.y+2,'#e5efb9',t,true);
  for(const p of s.particles){g.save();g.globalAlpha=Math.min(1,p.life);g.translate(p.x,p.y);const c=p.kind==='aura'?'#86ffe1':p.kind==='hit'?'#ffdd8a':'#f6e5b2';g.strokeStyle=c;g.lineWidth=3+5*p.life;g.beginPath();if(p.kind==='strike'){g.arc(0,-16,p.r,(p.dir??0)-.85,(p.dir??0)+.85)}else g.ellipse(0,0,p.r,p.r*.65,0,0,TAU);g.stroke();g.restore()}
  if(s.active){const angle=Math.atan2(s.target.y-s.player.y,s.target.x-s.player.x);g.save();g.translate(s.player.x,s.player.y+17);g.rotate(angle);poly(g,[23,-6,37,0,23,6],'#f7dd8b');g.restore()}
  g.restore();
  const v=g.createRadialGradient(w/2,h/2,Math.min(w,h)*.35,w/2,h/2,Math.max(w,h)*.7);v.addColorStop(0,'#0000');v.addColorStop(1,'#02070db3');g.fillStyle=v;g.fillRect(0,0,w,h);
  const scale=Math.min(1,w/800),mw=138*scale,mh=mw*CITY_H/CITY_W,mx=w-mw-14,my=h-mh-13;
  g.fillStyle='#060e18e8';g.fillRect(mx-5,my-5,mw+10,mh+10);g.drawImage(fog,mx,my,mw,mh);g.strokeStyle='#a3c8ac';g.strokeRect(mx,my,mw,mh);for(const b of BEACONS)ellipse(g,mx+b.x/CITY_W*mw,my+b.y/CITY_H*mh,2.5,2.5,'#f5e0a2');ellipse(g,mx+s.target.x/CITY_W*mw,my+s.target.y/CITY_H*mh,4,4,'#f1a44c');ellipse(g,mx+s.player.x/CITY_W*mw,my+s.player.y/CITY_H*mh,3.5,3.5,'#e7fff4');
  g.font='700 15px system-ui';g.fillStyle=z?.accent??'#f4e3a9';g.fillText(s.active?s.targetLabel:'LIVING UNIVERSE // 14',15,h-18);
 };
}
