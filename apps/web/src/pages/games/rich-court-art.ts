type C=CanvasRenderingContext2D;
function fill(c:C,stops:string[],x:number,y:number,w:number,h:number){
 const g=c.createLinearGradient(x,y,x+w,y+h);stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s));c.fillStyle=g;c.fillRect(x,y,w,h);
}
function glow(c:C,x:number,y:number,r:number,color:string){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
export function paintMoneyRoadCourt(c:C,w:number,h:number){
 c.save();c.scale(w/1280,h/720);
 fill(c,['#0b1630','#244653','#351e3b'],0,0,1280,720);
 glow(c,940,53,340,'#ffab555e');glow(c,309,68,350,'#60ffd450');
 for(let layer=0;layer<2;layer++)for(let i=0;i<25;i++){
  const bx=i*60-52+(layer?25:0),bw=25+(i*9%20),bh=19+(i*19+layer*13)%62,top=118-bh+(layer?14:0);
  c.fillStyle=layer?'#131a33':'#253650';c.fillRect(bx,top,bw,132-top);
  c.fillStyle=i%5===0?'#ffc5789b':'#82cfc77e';c.fillRect(bx+2,top,bw-2,2);
  for(let row=0;top+8+row*8<124;row++)for(let col=0;col<3;col++){
   if((i+row+col*3)%5<2)continue;c.fillStyle=(i+col+row)%6?'#99dbd152':'#f6c37dc4';c.fillRect(bx+4+col*bw*.25,top+8+row*8,4,2);
  }
 }
 c.fillStyle='#13605a';c.fillRect(940,43,13,76);c.fillStyle='#f9cb93';c.fillRect(945,18,3,27);c.fillRect(941,44,12,2);
 fill(c,['#153a36','#101c28','#0b141a'],0,126,1280,594);
 // A lit rooftop venue: layered railing, premium suites, LED fascia and lamp beams.
 for(let i=0;i<16;i++){const x=i*84-20;c.fillStyle='#0b1d26';c.fillRect(x,115,78,23);c.fillStyle=i%3===0?'#e3b86a':'#49736e';c.fillRect(x+4,118,70,3);for(let j=0;j<5;j++){const px=x+9+j*13;c.fillStyle=['#b57a61','#e6bb86','#8b9a83','#526879'][(i+j)%4]!;c.beginPath();c.arc(px,125,3,0,Math.PI*2);c.fill();c.fillStyle='#263e42';c.fillRect(px-4,129,8,7);}}
 c.fillStyle='#102d2d';c.fillRect(0,137,1280,12);c.fillStyle='#c8b06c';c.fillRect(0,138,1280,2);
 c.fillStyle='#06141c';c.fillRect(0,695,1280,25);
 c.fillStyle='#709aaa';c.fillRect(0,126,1280,3);
 for(let i=0;i<18;i++){c.fillStyle='#4b787f';c.fillRect(i*77,114,3,28);}
 c.translate(0,92);c.scale(1,.86);
 c.shadowColor='#000a';c.shadowBlur=22;c.shadowOffsetY=12;c.fillStyle='#040b12';c.fillRect(35,38,1210,650);c.shadowBlur=0;c.shadowOffsetY=0;
 fill(c,['#5b3825','#ad7955','#563929'],43,45,1194,632);
 fill(c,['#dcb57b','#9a643f','#e0b07c','#805139'],55,55,1170,610);
 c.save();c.beginPath();c.rect(55,55,1170,610);c.clip();
 for(let y=56;y<665;y+=16){
  c.fillStyle=y%3?'#2014202c':'#fce1a23a';c.fillRect(56,y,1168,1.4);
  for(let j=0;j<5;j++){c.fillStyle='#29182227';c.fillRect(56+(j*239+y*13)%1166,y,1,16);}
 }
 fill(c,['#10372e','#0c5a49','#102b29'],55,211,210,298);fill(c,['#153c35','#10765f','#102e2d'],1015,211,210,298);
 for(const x of [55,1015]){c.strokeStyle='#dfb76c';c.lineWidth=3;c.strokeRect(x+6,217,198,286);}
 for(let i=0;i<8;i++){c.fillStyle=i%2?'#d9a5680b':'#fff3c30b';c.fillRect(55+i*146,55,146,610);}
 c.fillStyle='#b47f51';c.beginPath();c.arc(640,360,91,0,Math.PI*2);c.fill();
 c.strokeStyle='#fff2c7';c.lineWidth=4;c.strokeRect(55,55,1170,610);c.strokeRect(55,211,210,298);c.strokeRect(1015,211,210,298);
 c.beginPath();c.moveTo(640,55);c.lineTo(640,665);c.stroke();
 c.beginPath();c.arc(640,360,91,0,Math.PI*2);c.stroke();
 for(const side of [-1,1]){
  c.save();c.translate(side<0?240:1040,360);if(side>0)c.scale(-1,1);c.beginPath();c.arc(0,0,305,-Math.PI*.5,Math.PI*.5);c.stroke();c.beginPath();c.arc(0,0,83,-Math.PI*.5,Math.PI*.5);c.stroke();c.restore();
 }
 c.strokeStyle='#e5c58c99';c.lineWidth=1;c.strokeRect(64,64,1152,592);
 c.save();c.globalAlpha=.14;c.fillStyle='#fff7d4';c.beginPath();c.ellipse(640,160,620,140,0,0,Math.PI*2);c.fill();c.restore();
 c.fillStyle='#102a27';c.beginPath();c.arc(640,360,65,0,Math.PI*2);c.fill();c.lineWidth=3;c.strokeStyle='#efc67d';c.stroke();c.beginPath();c.arc(640,360,56,0,Math.PI*2);c.stroke();
 c.fillStyle='#ffe4a7';c.font='900 36px Georgia';c.textAlign='center';c.textBaseline='middle';c.fillText('RB',640,360);
 c.restore();
 for(const x of [240,1040]){
  c.strokeStyle='#f6eddf';c.lineWidth=8;c.beginPath();c.moveTo(x+(x>640?29:-29),324);c.lineTo(x+(x>640?29:-29),396);c.stroke();
  c.strokeStyle='#f4a160';c.lineWidth=6;c.beginPath();c.arc(x,360,19,0,Math.PI*2);c.stroke();
  c.strokeStyle='#fcebc4aa';c.lineWidth=2;for(let j=-2;j<=2;j++){c.beginPath();c.moveTo(x+j*7,375);c.lineTo(x+j*4,390);c.stroke();}c.beginPath();c.ellipse(x,390,12,4,0,0,Math.PI*2);c.stroke();
 }
 for(const bx of [40,1240]){glow(c,bx,66,185,'#fff3bf46');c.fillStyle='#fcf1cd';c.fillRect(bx-14,55,28,7);}
 c.fillStyle='#a6c6bf';c.font='700 15px system-ui';c.textAlign='center';c.fillText('MONEY ROAD  /  SKYLINE COURT',640,702);
 c.restore();
}
function sprite(w:number,h:number,paint:(c:C)=>void){
 const s=document.createElement('canvas');s.width=w;s.height=h;paint(s.getContext('2d')!);return s;
}
export function courtSprites(){
 function jersey(color:string,trim:string,number:string){return sprite(96,96,c=>{
  glow(c,48,55,46,color+'59');
  c.fillStyle='#0c1526a8';c.beginPath();c.ellipse(48,73,31,16,0,0,Math.PI*2);c.fill();
  c.beginPath();c.moveTo(28,30);c.lineTo(38,24);c.quadraticCurveTo(48,39,58,24);c.lineTo(70,31);c.lineTo(82,53);c.lineTo(65,62);c.lineTo(66,78);c.lineTo(30,78);c.lineTo(31,62);c.lineTo(14,53);c.closePath();
  c.fillStyle=color;c.fill();c.strokeStyle=trim;c.lineWidth=4;c.stroke();
  c.fillStyle='#b57b50';c.beginPath();c.arc(48,21,13,0,Math.PI*2);c.fill();c.strokeStyle='#34261e';c.lineWidth=3;c.stroke();
  c.fillStyle='#fff6db';c.font='900 24px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(number,48,58);
 });}
 const ball=sprite(48,48,c=>{
  c.beginPath();c.arc(24,24,20,0,Math.PI*2);c.clip();
  fill(c,['#ffd99b','#f6873a','#8e331d'],4,4,40,40);
  c.strokeStyle='#5c271c';c.lineWidth=2.5;c.beginPath();c.moveTo(4,24);c.lineTo(44,24);c.moveTo(24,4);c.lineTo(24,44);c.moveTo(8,12);c.quadraticCurveTo(24,39,43,36);c.stroke();
 });
 function actor(c:C,x:number,y:number,t:number,home:boolean,action:string,dunk:boolean,rivalColor?:string){
  const skin=home?'#b57d53':'#976044',lit=home?'#ecc19a':'#cf9876',kit=home?'#145f49':rivalColor||'#9b3151',trim=home?'#ffd780':'#ffb19d';
  c.save();c.translate(x,y);c.scale(1.25,1.25);const step=Math.sin(t)*12,other=-step;const jump=dunk?-18:action==='shoot'?-7:0;
  c.fillStyle='#08131366';c.beginPath();c.ellipse(0,29,31,12,0,0,Math.PI*2);c.fill();c.translate(0,jump);
  const limb=(x1:number,y1:number,x2:number,y2:number,width:number,col:string)=>{c.strokeStyle='#0e171a';c.lineWidth=width+4;c.lineCap='round';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.strokeStyle=col;c.lineWidth=width;c.stroke();};
  for(const [k,s] of [[-1,step],[1,other]] as const){limb(k*10,8,k*14+s*.45,24,13,kit);limb(k*14+s*.45,24,k*17+s,40,10,skin);limb(k*17+s,40,k*17+s+5,45,11,'#eee5ca');}
  const armY=action==='shoot'?-37:action==='set'?-26:action==='guard'?-14:5;
  for(const [k,s] of [[-1,step],[1,other]] as const){limb(k*17,-25,k*28,action==='guard'?-3:-9,13,skin);limb(k*28,action==='guard'?-3:-9,k*(action==='guard'?40:24)+s*.4,armY,10,lit);}
  const g=c.createLinearGradient(-21,-32,22,16);g.addColorStop(0,trim);g.addColorStop(.18,kit);g.addColorStop(1,'#10242a');c.fillStyle=g;c.strokeStyle=trim;c.lineWidth=2;c.beginPath();c.moveTo(-19,-30);c.lineTo(-8,-36);c.quadraticCurveTo(0,-27,8,-36);c.lineTo(19,-30);c.lineTo(15,14);c.lineTo(-15,14);c.closePath();c.fill();c.stroke();
  c.fillStyle='#21252b';c.fillRect(-16,9,32,7);c.fillStyle='#ffebc8';c.textAlign='center';c.font='900 18px system-ui';c.fillText(home?'01':'23',0,0);
  const h=c.createRadialGradient(-4,-47,1,0,-43,16);h.addColorStop(0,lit);h.addColorStop(1,skin);c.fillStyle=h;c.strokeStyle='#35291e';c.lineWidth=2;c.beginPath();c.ellipse(0,-42,12,15,0,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#171a21';c.beginPath();c.ellipse(0,-54,11,6,0,0,Math.PI*2);c.fill();c.fillStyle='#33231c';c.fillRect(-6,-44,3,2);c.fillRect(3,-44,3,2);
  c.restore();
 }
 return {actor,player:jersey('#126754','#efcb7e','01'),rival:jersey('#8e3655','#ffa6a0','23'),ball};
}
