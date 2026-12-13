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
 fill(c,['#274341','#19282e','#10212e'],0,126,1280,594);
 c.fillStyle='#709aaa';c.fillRect(0,126,1280,3);
 for(let i=0;i<18;i++){c.fillStyle='#4b787f';c.fillRect(i*77,114,3,28);}
 c.translate(0,92);c.scale(1,.86);
 fill(c,['#e5b577','#ba784b','#e4ac6e','#93573d'],43,45,1194,632);
 c.save();c.beginPath();c.rect(55,55,1170,610);c.clip();
 for(let y=56;y<665;y+=16){
  c.fillStyle=y%3?'#2014202c':'#fce1a23a';c.fillRect(56,y,1168,1.4);
  for(let j=0;j<5;j++){c.fillStyle='#29182227';c.fillRect(56+(j*239+y*13)%1166,y,1,16);}
 }
 c.fillStyle='#163f3c';c.fillRect(55,211,210,298);c.fillRect(1015,211,210,298);
 c.fillStyle='#b47f51';c.beginPath();c.arc(640,360,91,0,Math.PI*2);c.fill();
 c.strokeStyle='#fff2c7';c.lineWidth=4;c.strokeRect(55,55,1170,610);c.strokeRect(55,211,210,298);c.strokeRect(1015,211,210,298);
 c.beginPath();c.moveTo(640,55);c.lineTo(640,665);c.stroke();
 c.beginPath();c.arc(640,360,91,0,Math.PI*2);c.stroke();
 for(const side of [-1,1]){
  c.save();c.translate(640,360);c.scale(side,1);c.beginPath();c.arc(400,0,420,Math.PI*.73,Math.PI*1.27);c.stroke();c.restore();
 }
 c.fillStyle='#112d2b';c.beginPath();c.arc(640,360,58,0,Math.PI*2);c.fill();
 c.fillStyle='#ffe4a7';c.font='900 36px Georgia';c.textAlign='center';c.textBaseline='middle';c.fillText('RB',640,360);
 c.restore();
 for(const x of [240,1040]){
  c.strokeStyle='#f6eddf';c.lineWidth=8;c.beginPath();c.moveTo(x+(x>640?29:-29),324);c.lineTo(x+(x>640?29:-29),396);c.stroke();
  c.strokeStyle='#f4a160';c.lineWidth=5;c.beginPath();c.arc(x,360,19,0,Math.PI*2);c.stroke();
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
 return {player:jersey('#126754','#efcb7e','01'),rival:jersey('#8e3655','#ffa6a0','23'),ball};
}
