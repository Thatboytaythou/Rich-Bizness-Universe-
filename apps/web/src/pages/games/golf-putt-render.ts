import {WIDTH,HEIGHT,R,movingObstacle,type Course,type Obstacle,type PuttRound} from './golf-putt-engine';
const TAU=Math.PI*2;
const ellipse=(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,fill:string)=>{c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=fill;c.fill();};
const rect=(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,fill:string)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();};
export function courseBackdrop(c:CanvasRenderingContext2D,course:Course){
 const [dark,green,light]=course.colors;const bg=c.createLinearGradient(0,0,600,760);bg.addColorStop(0,dark);bg.addColorStop(1,'#03090e');c.fillStyle=bg;c.fillRect(0,0,WIDTH,HEIGHT);
 for(let i=0;i<26;i++){const x=(i*149+35)%600,y=(i*89+32)%760;if(x>38&&x<562&&y>38&&y<722)continue;ellipse(c,x,y,28,28,light+'22');ellipse(c,x,y,12,12,light+'65');}
 rect(c,30,30,540,700,25,'#020a0d');rect(c,39,39,522,682,19,light+'99');
 const turf=c.createLinearGradient(40,40,560,720);turf.addColorStop(0,green);turf.addColorStop(.65,green);turf.addColorStop(1,dark);c.beginPath();c.roundRect(45,45,510,670,14);c.fillStyle=turf;c.fill();c.save();c.clip();
 for(let y=44;y<720;y+=46){c.fillStyle=(Math.floor(y/46)%2?'#ffffff09':'#0000000e');c.fillRect(45,y,510,46);}
 // World-specific surface motifs are cached, never painted per simulation step.
 c.save();c.globalAlpha=.15;
 if(course.theme==='ORBITAL STATION'||course.theme==='ROOFTOP NIGHT'){c.strokeStyle=light;c.lineWidth=1;for(let x=60;x<560;x+=42){c.beginPath();c.moveTo(x,45);c.lineTo(x,715);c.stroke();}for(let y=60;y<715;y+=42){c.beginPath();c.moveTo(45,y);c.lineTo(555,y);c.stroke();}for(let i=0;i<20;i++){const x=75+(i*127)%440,y=80+(i*97)%570;ellipse(c,x,y,4,4,light);}}
 else if(course.theme==='LAVA CAVERNS'){c.strokeStyle='#ffba59';c.lineWidth=2;for(let i=0;i<18;i++){let x=60+(i*137)%470,y=65+(i*79)%620;c.beginPath();c.moveTo(x,y);c.lineTo(x+12,y-13);c.lineTo(x+28,y-3);c.lineTo(x+35,y-22);c.stroke();}}
 else if(course.theme==='GLACIER KEEP'){c.strokeStyle='#dcfaff';c.lineWidth=1.5;for(let i=0;i<20;i++){let x=60+(i*103)%480,y=70+(i*131)%630;c.beginPath();c.moveTo(x,y);c.lineTo(x+16,y+11);c.lineTo(x+23,y+40);c.moveTo(x+16,y+11);c.lineTo(x+34,y+5);c.stroke();}}
 else if(course.theme==='GOLD COAST'){c.strokeStyle='#b7f1dc';c.lineWidth=2;for(let i=0;i<25;i++){const x=62+(i*163)%460,y=60+(i*89)%640;c.beginPath();c.arc(x,y,13,0,Math.PI);c.stroke();}}
 else {for(let i=0;i<18;i++){let x=75+(i*127)%440,y=75+(i*103)%610;c.strokeStyle=light;c.lineWidth=1.4;c.beginPath();c.moveTo(x,y+8);c.quadraticCurveTo(x-10,y-2,x,y-13);c.quadraticCurveTo(x+10,y-2,x,y+8);c.stroke();}}c.restore();
 for(let i=0;i<600;i++){const x=46+(i*137)%508,y=46+(i*79)%668;c.fillStyle=i%2?'#ffffff14':'#00000015';c.fillRect(x,y,2,1);}
 c.restore();c.strokeStyle=light+'70';c.lineWidth=2;c.beginPath();c.roundRect(45,45,510,670,14);c.stroke();
 for(let y=54;y<720;y+=65){rect(c,32,y,7,31,3,light);rect(c,561,y,7,31,3,light);}
 ellipse(c,course.tee.x,course.tee.y,30,30,'#ffffff20');c.strokeStyle='#fff9';c.lineWidth=2;c.setLineDash([5,6]);c.beginPath();c.arc(course.tee.x,course.tee.y,24,0,TAU);c.stroke();c.setLineDash([]);
 for(const q of course.objects)if(q.kind!=='bumper'&&q.kind!=='gate')obstacle(c,q,light,course.theme);
 const x=course.cup.x,y=course.cup.y;ellipse(c,x,y,44,44,light+'25');ellipse(c,x,y,29,29,light+'38');ellipse(c,x,y,17,17,'#05121a');ellipse(c,x,y,12,12,'#010406');c.strokeStyle='#eaffefb0';c.lineWidth=2;c.beginPath();c.arc(x,y,17,0,TAU);c.stroke();c.strokeStyle='#fff';c.lineWidth=4;c.beginPath();c.moveTo(x,y);c.lineTo(x,y-46);c.stroke();c.fillStyle=light;c.beginPath();c.moveTo(x,y-48);c.lineTo(x+32,y-36);c.lineTo(x,y-23);c.fill();
}
function obstacle(c:CanvasRenderingContext2D,q:Obstacle,accent:string,theme=''){const {x,y,w,h}=q;if(q.kind==='wall'||q.kind==='gate'){rect(c,x-3,y+5,w+6,h+4,9,'#0008');rect(c,x,y,w,h,7,q.kind==='gate'?'#f2a94d':'#425456');rect(c,x+3,y+3,w-6,h*.34,3,q.kind==='gate'?'#ffeaa0':'#afcfbf');for(let k=x+10;k<x+w-6;k+=24)rect(c,k,y+h*.6,10,3,1,'#1119');}
 else if(q.kind==='portal'||q.kind==='bumper'){const radius=w/2;ellipse(c,x,y+5,radius+4,radius+4,'#0009');ellipse(c,x,y,radius+6,radius+6,q.kind==='portal'?'#a855f766':'#ffd75444');ellipse(c,x,y,radius,radius,q.kind==='portal'?'#5429a6':'#c9a54a');ellipse(c,x,y,radius*.72,radius*.72,q.kind==='portal'?'#080821':'#fff6b7');ellipse(c,x,y,radius*.38,radius*.38,q.kind==='portal'?'#b587ef':'#754223');c.strokeStyle=accent;c.lineWidth=3;c.beginPath();c.arc(x,y,radius*.9,0,TAU);c.stroke();}
 else {const color={sand:'#bd914d',water:theme==='LAVA CAVERNS'?'#ed5424':'#0b6087',ice:'#a7def0a0',boost:'#56b579',wind:'#a9e8f54c'}[q.kind];rect(c,x,y,w,h,12,'#02131b66');rect(c,x+3,y+3,w-6,h-6,10,color);c.save();c.beginPath();c.roundRect(x+3,y+3,w-6,h-6,10);c.clip();for(let k=0;k<14;k++){const px=x+((k*39+12)%w),py=y+((k*23+7)%h);if(q.kind==='water'||q.kind==='ice'){c.strokeStyle='#c6eeff55';c.lineWidth=2;c.beginPath();c.moveTo(px,py);c.lineTo(px+20,py+4);c.stroke();}else if(q.kind==='boost'||q.kind==='wind'){c.strokeStyle='#e3ffffb0';c.lineWidth=3;c.beginPath();c.moveTo(px-7,py+5);c.lineTo(px,py-4);c.lineTo(px+7,py+5);c.stroke();}else ellipse(c,px,py,2,1,'#44270570');}c.restore();c.font='bold 11px system-ui';c.textAlign='center';c.fillStyle=q.kind==='sand'?'#533d20':'#e6f9fb';c.fillText(q.kind==='water'&&theme==='LAVA CAVERNS'?'LAVA':q.kind.toUpperCase(),x+w/2,y+h/2+4);}
}
export function drawPutt(c:CanvasRenderingContext2D,background:HTMLCanvasElement,round:PuttRound,angle:number,power:number,dragging:boolean,rival?:{x:number;y:number}){
 c.drawImage(background,0,0);const b=round.ball;for(const q of round.course.objects)if(q.kind==='gate'||q.kind==='bumper')obstacle(c,movingObstacle(q,round.time),round.course.colors[2]);
 if(rival){ellipse(c,rival.x,rival.y,11,11,'#48c7ff');ellipse(c,rival.x,rival.y,5,5,'#fff');}
 for(let i=0;i<round.trail.length;i++){const p=round.trail[i]!;ellipse(c,p.x,p.y,2+i*.13,2+i*.13,'#f5fcd5'+Math.round(15+i*7).toString(16).padStart(2,'0'));}
 if(!b.moving&&!b.holed){const len=60+power*145;const dx=Math.cos(angle),dy=Math.sin(angle);c.strokeStyle='#faffbc';c.lineWidth=3;c.setLineDash([7,9]);c.beginPath();c.moveTo(b.x+dx*16,b.y+dy*16);c.lineTo(b.x+dx*len,b.y+dy*len);c.stroke();c.setLineDash([]);c.fillStyle='#ffe495';c.beginPath();c.moveTo(b.x+dx*(len+8),b.y+dy*(len+8));c.lineTo(b.x+dx*(len-8)-dy*9,b.y+dy*(len-8)+dx*9);c.lineTo(b.x+dx*(len-8)+dy*9,b.y+dy*(len-8)-dx*9);c.fill();if(dragging){c.strokeStyle='#ffe49588';c.beginPath();c.arc(b.x,b.y,26+power*32,0,TAU);c.stroke();}}
 if(!b.holed){ellipse(c,b.x+3,b.y+5,R+2,R+1,'#0008');const g=c.createRadialGradient(b.x-3,b.y-4,1,b.x,b.y,R+1);g.addColorStop(0,'#fff');g.addColorStop(.65,'#f2ffe8');g.addColorStop(1,'#7f9d8e');c.fillStyle=g;c.beginPath();c.arc(b.x,b.y,R,0,TAU);c.fill();ellipse(c,b.x-3,b.y-3,2,2,'#fff');}
}
