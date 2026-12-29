const W=1280,H=800;
function path(c:CanvasRenderingContext2D,points:[number,number][],fill:string,stroke?:string,width=1){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient){c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
export function paintDiamond(){const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d')!;const sky=g.createLinearGradient(0,0,0,400);sky.addColorStop(0,'#071328');sky.addColorStop(.53,'#24374a');sky.addColorStop(1,'#0e171c');g.fillStyle=sky;g.fillRect(0,0,W,H);
 // Stadium architecture and individual crowd lights, cached once.
 for(let i=0;i<22;i++){const x=i*63,h=40+(i*47%92);g.fillStyle=i%2?'#142332':'#182a3b';g.fillRect(x,104-h,50,h);for(let j=0;j<4;j++){g.fillStyle='#ad967435';g.fillRect(x+8+j*10,105-h+12,4,5)}}
 for(let tier=0;tier<3;tier++){const y=95+tier*49;path(g,[[0,y],[640,y+24],[1280,y],[1280,y+48],[640,y+72],[0,y+48]],tier%2?'#24323b':'#14242f','#6c805e',3);for(let i=0;i<150;i++){const x=8+i*8.5,yy=y+15+24*(1-Math.abs(x-640)/640)+((i*13)%17);ellipse(g,x,yy,2.7,2,['#dbbf84','#4b8d80','#a45a67','#b9bfc7','#51697e'][i%5]!)}}
 for(const x of [86,1194]){g.strokeStyle='#7a8b99';g.lineWidth=12;g.beginPath();g.moveTo(x,228);g.lineTo(x,65);g.stroke();const glow=g.createRadialGradient(x,65,5,x,65,185);glow.addColorStop(0,'#fff3cf88');glow.addColorStop(1,'#ffe3a000');g.fillStyle=glow;g.fillRect(x-185,0,370,270);g.fillStyle='#172a35';g.fillRect(x-40,42,80,40);for(let i=0;i<8;i++)ellipse(g,x-33+i*9,61,4.4,9,'#fff6ce')}
 g.fillStyle='#0b181b';g.fillRect(450,45,380,68);g.strokeStyle='#d6ae52';g.lineWidth=3;g.strokeRect(450,45,380,68);g.font='900 25px Georgia';g.textAlign='center';g.fillStyle='#ffe29a';g.fillText('RICH BIZNESS STADIUM',640,75);g.font='bold 12px system-ui';g.fillStyle='#91ddb4';g.fillText('DIAMOND DYNASTY  •  NIGHT SERIES',640,98);
 const grass=g.createLinearGradient(0,210,0,800);grass.addColorStop(0,'#1a6846');grass.addColorStop(1,'#0a3d2c');g.fillStyle=grass;g.fillRect(0,235,W,565);
 g.save();g.beginPath();g.moveTo(640,755);g.lineTo(60,275);g.quadraticCurveTo(640,104,1220,275);g.closePath();g.clip();for(let i=0;i<10;i++){const x=i*150-100;path(g,[[x,210],[x+67,210],[x+290,800],[x+165,800]],i%2?'#193f3040':'#bde68f13')}for(let i=0;i<4500;i++){const x=(i*179.47)%1280,y=240+(i*97.93)%560;g.fillStyle=i%2?'#b5dd8a14':'#05190a35';g.fillRect(x,y,2,1)}g.restore();
 g.strokeStyle='#ddb879';g.lineWidth=17;g.beginPath();g.moveTo(68,274);g.quadraticCurveTo(640,104,1212,274);g.stroke();g.strokeStyle='#eaf2d7';g.lineWidth=3;g.stroke();
 const dirt=g.createLinearGradient(0,315,0,725);dirt.addColorStop(0,'#be8b50');dirt.addColorStop(.7,'#986039');dirt.addColorStop(1,'#775031');path(g,[[640,725],[358,478],[640,292],[922,478]],'#6b4b2a','#dba36b',7);g.beginPath();g.moveTo(640,710);g.lineTo(380,478);g.lineTo(640,308);g.lineTo(900,478);g.closePath();g.fillStyle=dirt;g.fill();path(g,[[640,640],[456,480],[640,354],[824,480]],'#2a6d46','#dcb278',4);
 ellipse(g,640,306,68,34,'#c0955b');ellipse(g,640,306,58,27,'#a7794a');g.fillStyle='#f5e3c9';g.fillRect(622,300,36,5);ellipse(g,640,650,86,49,'#b38558');ellipse(g,640,650,74,38,'#9e7045');
 g.strokeStyle='#fff2d8';g.lineWidth=4;g.beginPath();g.moveTo(640,650);g.lineTo(75,277);g.moveTo(640,650);g.lineTo(1205,277);g.stroke();g.strokeRect(544,604,55,80);g.strokeRect(681,604,55,80);
 for(const [x,y,n] of [[884,478,'1B'],[640,330,'2B'],[396,478,'3B']] as const){g.save();g.translate(x,y);g.rotate(Math.PI/4);g.fillStyle='#fff1d7';g.fillRect(-13,-13,26,26);g.strokeStyle='#cbb78a';g.lineWidth=3;g.strokeRect(-13,-13,26,26);g.restore();g.font='900 18px system-ui';g.fillStyle='#e7dfc2';g.fillText(n,x,y+30)}
 path(g,[[620,640],[660,640],[660,659],[640,675],[620,659]],'#fff6df','#d6c49b',2);g.textAlign='left';return c}
function limb(c:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,color:string,width:number){c.strokeStyle='#091318';c.lineWidth=width+5;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();c.strokeStyle=color;c.lineWidth=width;c.stroke()}
export function paintAthlete(c:CanvasRenderingContext2D,x:number,y:number,color:string,act:string,elapsed:number,scale=1,fx=0){
 c.save();c.translate(x,y);c.scale(scale,scale);ellipse(c,0,6,33,12,'#06171295');
 const swing=(act==='swing'||act==='power')&&fx>0,diving=act==='dive'&&fx>0,pitching=act==='pitch'&&fx>0,running=act==='run',wind=swing?Math.sin((1-fx)*Math.PI*1.5):pitching?Math.sin((1-fx)*Math.PI):0,step=running?Math.sin(elapsed*17):0;
 if(diving)c.rotate(-.50); if(swing)c.rotate(wind*.16); c.translate(0,running?-Math.abs(step)*6:Math.sin(elapsed*8)*1.4);
 // Individual joints and planted cleats, with a different silhouette for each action.
 const kx=-17+step*16,rx=17-step*16,ly=-20+Math.abs(step)*8;
 limb(c,-11,-44,kx,ly,'#e8e1d2',14);limb(c,kx,ly,-25+step*24,-4,'#c0cdc4',12);limb(c,11,-44,rx,ly,'#ded8ca',14);limb(c,rx,ly,25-step*24,-4,'#c0cdc4',12);
 limb(c,-25+step*24,-4,-35+step*24,1,'#18242d',11);limb(c,25-step*24,-4,35-step*24,1,'#18242d',11);
 const jersey=c.createLinearGradient(-28,-92,29,-43);jersey.addColorStop(0,'#fff1cd');jersey.addColorStop(.19,color);jersey.addColorStop(.63,color);jersey.addColorStop(1,'#173139');
 c.fillStyle=jersey;c.strokeStyle='#091318';c.lineWidth=4;c.beginPath();c.moveTo(-20,-94);c.quadraticCurveTo(0,-106,20,-94);c.lineTo(26,-64);c.lineTo(14,-40);c.lineTo(-14,-40);c.lineTo(-26,-64);c.closePath();c.fill();c.stroke();
 c.strokeStyle='#f9f4d7a0';c.lineWidth=2;c.beginPath();c.moveTo(-12,-94);c.lineTo(0,-83);c.lineTo(12,-94);c.moveTo(0,-83);c.lineTo(0,-43);c.stroke();
 c.fillStyle='#111b24';c.fillRect(-15,-46,30,5);c.fillStyle='#f9f4d7';c.fillRect(-3,-46,6,5);c.font='900 17px system-ui';c.textAlign='center';c.fillText('RB',0,-67);
 const armX=swing?wind*52+8:pitching?36+wind*23:running?step*22:19,armY=swing?-70+wind*12:pitching?-104+wind*34:running?-73-Math.abs(step)*12:-65;
 limb(c,-23,-91,-33,-73,color,14);limb(c,-33,-73,swing?armX-10:-22-step*12,swing?armY:-58-step*9,'#b37d54',10);
 limb(c,23,-91,34,-76,color,14);limb(c,34,-76,armX,armY,'#c18b64',10);
 const face=c.createLinearGradient(-16,-116,16,-100);face.addColorStop(0,'#f2bc8e');face.addColorStop(1,'#9d6644');ellipse(c,0,-111,16,19,face);
 ellipse(c,0,-118,19,12,color);path(c,[[-20,-118],[14,-118],[31,-113],[-12,-112]],'#122a33');c.fillStyle='#f6ddae';c.fillRect(-5,-121,10,3);c.fillStyle='#1c2226';c.fillRect(-8,-110,4,2);c.fillRect(6,-110,4,2);c.fillStyle='#e4ac77';c.fillRect(-5,-101,11,3);
 if(act==='swing'||act==='power'||act==='bat-ready'){c.save();c.translate(armX,armY);c.rotate(swing?wind*2.5-1.1:-.65);limb(c,0,0,0,-72,'#dec18b',11);limb(c,0,-8,0,10,'#343b3e',7);c.strokeStyle='#fff1c0';c.lineWidth=2;c.beginPath();c.moveTo(-3,-62);c.lineTo(-3,-15);c.stroke();c.restore()}
 else if(act==='dive'||act==='catch'||act==='run'){ellipse(c,armX,armY,15,12,'#a76933');ellipse(c,armX,armY,9,7,'#51351f');c.strokeStyle='#e0b17b';c.lineWidth=1.5;c.beginPath();c.moveTo(armX-8,armY-4);c.lineTo(armX+7,armY+5);c.stroke()}
 else if(pitching){ellipse(c,armX,armY,6,6,'#fff7df')}
 c.restore()
}
export function paintBaseRunner(c:CanvasRenderingContext2D,x:number,y:number,color:string){paintAthlete(c,x,y,color,'run',performance.now()/1000,.65)}
