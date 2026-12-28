import {WIDTH,HEIGHT,DISTRICTS,GARAGE,type State,type Point} from './smoke-city-engine';
const hex=(v:number)=>v.toString(16).padStart(2,'0');
export function cityRenderer(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d',{alpha:false})!;
 const terrain=document.createElement('canvas');terrain.width=WIDTH;terrain.height=HEIGHT;const g=terrain.getContext('2d')!;
 const rect=(x:number,y:number,w:number,h:number,c:string)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
 const stroke=(x:number,y:number,w:number,h:number,c:string)=>{g.strokeStyle=c;g.lineWidth=1.5;g.strokeRect(x,y,w,h);};
 const rng=(x:number,y:number)=>((Math.sin(x*127.1+y*311.7)*43758.5453)%1+1)%1;
 rect(0,0,WIDTH,HEIGHT,'#101a22');
 // Painted neighborhoods, raised city blocks, rooftop HVAC and facade lighting.
 for(let iy=0;iy<2;iy++)for(let ix=0;ix<3;ix++){
  const d=DISTRICTS[iy*3+ix]!,x=ix*400,y=iy*425;
  rect(x,y,400,425,['#182828','#241d30','#33291c','#182936','#2b1c28','#31251c'][iy*3+ix]!);
  for(let a=0;a<2;a++)for(let b=0;b<2;b++){
   const bx=x+21+a*226,by=y+19+b*255, bw=148,bh=130;
   rect(bx+9,by+14,bw,bh,'#0b1016');rect(bx,by,bw,bh,'#33414b');
   rect(bx,by,bw,bh-22,'#26323d');stroke(bx+1,by+1,bw-2,bh-24,'#65717b');
   rect(bx+7,by+7,bw-14,5,d.color);rect(bx+12,by+19,bw-24,60,'#202932');
   for(let i=0;i<6;i++)for(let j=0;j<3;j++){const lit=rng(bx+i,by+j)>.33;rect(bx+12+i*21,by+bh-16,12,8,lit?d.color:'#121b26');rect(bx+18+i*20,by+23+j*18,10,8,rng(i+bx,j+by)>.54?'#455766':'#1a232d');}
   rect(bx+8,by+88,37,17,'#52606a');rect(bx+11,by+91,13,10,'#19202a');rect(bx+29,by+91,13,10,'#19202a');
   // Distinct rooftop silhouettes and lighting, rather than identical city blocks.
   const kind=iy*3+ix;
   if(kind===0){rect(bx+64,by+30,70,54,'#35474b');stroke(bx+64,by+30,70,54,'#78c6a2');rect(bx+70,by+36,58,42,'#153b34');for(let q=0;q<4;q++)rect(bx+75+q*13,by+40,7,33,'#2e664c');}
   if(kind===1){for(let q=0;q<3;q++){const cx=bx+43+q*35,cy=by+53;g.fillStyle='#101721';g.beginPath();g.ellipse(cx+5,cy+6,16,16,0,0,Math.PI*2);g.fill();const v=g.createRadialGradient(cx-5,cy-5,2,cx,cy,15);v.addColorStop(0,'#9294aa');v.addColorStop(1,'#3b344a');g.fillStyle=v;g.beginPath();g.arc(cx,cy,15,0,Math.PI*2);g.fill();g.strokeStyle='#d8a8ee';g.stroke();g.fillStyle='#181520';g.fillRect(cx-7,cy-3,14,6);}}
   if(kind===2){for(let q=0;q<3;q++){const x=bx+15+q*41;rect(x,by+30,35,54,'#523f32');for(let j=0;j<5;j++)rect(x+j*7,by+30,7,28,j%2?'#c99d5a':'#7d4e25');rect(x+5,by+65,25,13,'#ddb36a');}}
   if(kind===3){rect(bx+15,by+25,118,65,'#15232f');stroke(bx+15,by+25,118,65,'#78bde9');g.fillStyle='#6dd1ff';g.font='bold 16px system-ui';g.textAlign='center';g.fillText('RB STUDIO',bx+74,by+62);for(let l=0;l<4;l++)rect(bx+21+l*28,by+73,18,4,'#e4f3fc');}
   if(kind===4){rect(bx+16,by+25,116,60,'#27322c');stroke(bx+16,by+25,116,60,'#da7c91');g.strokeStyle='#b5a18a';g.lineWidth=2;g.strokeRect(bx+28,by+35,92,36);g.beginPath();g.moveTo(bx+74,by+35);g.lineTo(bx+74,by+71);g.stroke();g.beginPath();g.arc(bx+74,by+53,12,0,Math.PI*2);g.stroke();}
   if(kind===5){rect(bx+21,by+18,108,72,'#151c26');rect(bx+32,by+21,86,56,'#53616c');stroke(bx+32,by+21,86,56,'#ffc779');rect(bx+42,by+31,66,36,'#2d3949');stroke(bx+42,by+31,66,36,'#8a9ba6');g.fillStyle='#ffcd84';g.beginPath();g.moveTo(bx+74,by+31);g.lineTo(bx+81,by+44);g.lineTo(bx+96,by+45);g.lineTo(bx+85,by+54);g.lineTo(bx+89,by+67);g.lineTo(bx+74,by+60);g.lineTo(bx+59,by+67);g.lineTo(bx+63,by+54);g.lineTo(bx+52,by+45);g.lineTo(bx+67,by+44);g.fill();}

  }
 }
 for(const x of [200,600,1000]){rect(x-65,0,130,HEIGHT,'#6a6d6a');rect(x-52,0,104,HEIGHT,'#252b33');for(let y=0;y<HEIGHT;y+=42)rect(x-1,y,2,23,'#a5a56d');}
 for(const y of [200,650]){rect(0,y-65,WIDTH,130,'#6a6d6a');rect(0,y-52,WIDTH,104,'#252b33');for(let x=0;x<WIDTH;x+=42)rect(x,y-1,23,2,'#a5a56d');}
 for(const d of DISTRICTS){
  rect(d.x-54,d.y-54,108,108,'#2d353c');for(let i=0;i<6;i++){rect(d.x-40+i*14,d.y-67,7,12,'#89949b');rect(d.x-40+i*14,d.y+55,7,12,'#89949b');rect(d.x-67,d.y-40+i*14,12,7,'#89949b');rect(d.x+55,d.y-40+i*14,12,7,'#89949b');}
  for(const [ox,oy] of [[-77,-77],[77,-77],[-77,77],[77,77]] as const){const x=d.x+ox,y=d.y+oy;const grad=g.createRadialGradient(x,y,2,x,y,32);grad.addColorStop(0,d.color+'70');grad.addColorStop(1,d.color+'00');g.fillStyle=grad;g.fillRect(x-32,y-32,64,64);rect(x-2,y-8,4,10,'#9ca5ab');rect(x-3,y-10,6,5,d.color);}
  g.font='bold 12px system-ui';g.textAlign='center';g.fillStyle='#071018';g.fillRect(d.x-77,d.y-96,154,24);g.fillStyle=d.color;g.fillText(d.name,d.x,d.y-80);
 }
 // Lightly textured asphalt and ornamental lane markings.
 for(let i=0;i<8000;i++){const x=Math.floor(rng(i,4)*WIDTH),y=Math.floor(rng(i,9)*HEIGHT);if(Math.min(...[200,600,1000].map(v=>Math.abs(x-v)),...[200,650].map(v=>Math.abs(y-v)))<49)rect(x,y,1,1,i%3?'#394049':'#1e242c');}
 // Dedicated garage floor, yellow chevrons and parking stalls.
 rect(118,244,164,48,'#0b151d');stroke(118,244,164,48,'#4fe0a7');for(let x=122;x<278;x+=24)rect(x,248,4,40,'#c5b378');
 g.fillStyle='#b2f7d2';g.font='bold 13px system-ui';g.fillText('GARAGE / PIT LANE',200,277);
 let viewW=440,viewH=450,camera={x:0,y:0};
 function resize(){const b=canvas.getBoundingClientRect(),dpr=Math.min(1.5,devicePixelRatio||1);const w=Math.max(1,Math.round(b.width*dpr)),h=Math.max(1,Math.round(b.height*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}viewW=b.width<600?430:640;viewH=viewW*b.height/Math.max(1,b.width);}
 function car(x:number,y:number,dir:number,col:string,boost=false){ctx.save();ctx.translate(x,y);ctx.rotate(dir);ctx.fillStyle='#080e15aa';ctx.beginPath();ctx.ellipse(5,7,37,21,0,0,Math.PI*2);ctx.fill();for(const a of [-20,18])for(const b of [-13,13]){ctx.fillStyle='#090c11';ctx.fillRect(a-6,b-5,12,10);ctx.fillStyle='#4b5159';ctx.fillRect(a-3,b-4,6,8);}
 const grad=ctx.createLinearGradient(0,-15,0,15);grad.addColorStop(0,'#fafafa');grad.addColorStop(.19,col);grad.addColorStop(.55,col);grad.addColorStop(1,'#17232a');ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(-28,-11);ctx.lineTo(-18,-15);ctx.lineTo(14,-15);ctx.lineTo(30,-9);ctx.lineTo(33,0);ctx.lineTo(30,9);ctx.lineTo(14,15);ctx.lineTo(-18,15);ctx.lineTo(-28,11);ctx.closePath();ctx.fill();ctx.strokeStyle='#121b25';ctx.lineWidth=1.5;ctx.stroke();
 ctx.fillStyle='#0d2534';ctx.beginPath();ctx.moveTo(-12,-10);ctx.lineTo(9,-10);ctx.lineTo(19,-7);ctx.lineTo(19,7);ctx.lineTo(9,10);ctx.lineTo(-12,10);ctx.closePath();ctx.fill();ctx.strokeStyle='#79acba';ctx.stroke();ctx.fillStyle=col;ctx.fillRect(-6,-10,13,20);ctx.fillStyle='#d6ffff';ctx.fillRect(27,-9,5,5);ctx.fillRect(27,4,5,5);const beam=ctx.createLinearGradient(29,0,92,0);beam.addColorStop(0,'#d5f6ff44');beam.addColorStop(1,'#d5f6ff00');ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(30,-9);ctx.lineTo(91,-27);ctx.lineTo(91,27);ctx.lineTo(30,9);ctx.fill();ctx.fillStyle='#ff535a';ctx.fillRect(-28,-9,4,6);ctx.fillRect(-28,3,4,6);
 if(boost){const flame=ctx.createLinearGradient(-75,0,-29,0);flame.addColorStop(0,'#79e7ff00');flame.addColorStop(.6,'#44baff');flame.addColorStop(1,'#eaffff');ctx.fillStyle=flame;for(const y of [-6,6]){ctx.beginPath();ctx.moveTo(-29,y-4);ctx.lineTo(-75-Math.sin(performance.now()/33)*9,y);ctx.lineTo(-29,y+4);ctx.fill();}}
 ctx.restore();}
 return {draw(s:State,peers:ReadonlyArray<Point&{name:string;dir:number;ride:boolean}>=[]){
 resize();const scale=canvas.width/viewW;camera={x:Math.max(0,Math.min(WIDTH-viewW,s.x-viewW*.5)),y:Math.max(0,Math.min(HEIGHT-viewH,s.y-viewH*.5))};ctx.setTransform(scale,0,0,scale,-camera.x*scale,-camera.y*scale);ctx.fillStyle='#101a22';ctx.fillRect(camera.x,camera.y,viewW,viewH);ctx.drawImage(terrain,0,0);
 const target=s.target;const live=['route','crew','return','survival','hunt'].includes(s.phase);
 if(live){ctx.strokeStyle='#61f0cc';ctx.lineWidth=3;ctx.setLineDash([8,9]);ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(target.x,target.y);ctx.stroke();ctx.setLineDash([]);const pulse=1+Math.sin(s.elapsed*5)*.12;ctx.strokeStyle=s.phase==='crew'?'#ff727d':'#8affce';ctx.lineWidth=4;ctx.beginPath();ctx.arc(target.x,target.y,40*pulse,0,Math.PI*2);ctx.stroke();ctx.strokeStyle='#ffffff88';ctx.lineWidth=1;ctx.beginPath();ctx.arc(target.x,target.y,48*pulse,0,Math.PI*2);ctx.stroke();}
 // Ambient traffic is cosmetic, never changes player or crew hitboxes.
 for(let i=0;i<5;i++){const xx=(s.elapsed*(45+i*8)+i*237)%WIDTH;const yy=(s.elapsed*(34+i*7)+i*161)%HEIGHT;const col=['#576e94','#b46d5b','#9e957b','#7e688f','#658f9a'][i]!;if(i<3)car(xx,222+i%2*450,0,col);else car(178+(i-3)*400,yy,Math.PI/2,col);}
 // Motion silhouettes and hostile crew members with actual health.
 function fighter(x:number,y:number,dir:number,col:string,boss:boolean,flash:boolean,steps:number){
  ctx.save();ctx.translate(x,y);ctx.rotate(dir+Math.PI/2);
  const scale=boss?1.35:1;ctx.scale(scale,scale);ctx.fillStyle='#080d16a9';ctx.beginPath();ctx.ellipse(3,8,16,10,0,0,Math.PI*2);ctx.fill();
  const stride=Math.sin(steps)*4,arm=Math.cos(steps)*4;
  ctx.lineCap='round';ctx.strokeStyle='#171d27';ctx.lineWidth=7;for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(side*5,4);ctx.lineTo(side*6,13+side*stride);ctx.stroke();ctx.strokeStyle='#657381';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(side*5,4);ctx.lineTo(side*6,12+side*stride);ctx.stroke();ctx.strokeStyle='#111720';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(side*10,-6);ctx.lineTo(side*15,3+side*arm);ctx.stroke();ctx.strokeStyle=flash?'#f9dca5':col;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(side*10,-5);ctx.lineTo(side*15,2+side*arm);ctx.stroke();ctx.strokeStyle='#171d27';ctx.lineWidth=7;}
  const jacket=ctx.createLinearGradient(-10,-9,10,8);jacket.addColorStop(0,flash?'#fff3e3':col);jacket.addColorStop(1,'#263143');ctx.fillStyle=jacket;ctx.beginPath();ctx.moveTo(-10,-8);ctx.lineTo(-15,-2);ctx.lineTo(-8,8);ctx.lineTo(8,8);ctx.lineTo(15,-2);ctx.lineTo(10,-8);ctx.closePath();ctx.fill();ctx.strokeStyle='#15171b';ctx.lineWidth=1.2;ctx.stroke();ctx.fillStyle='#292c35';ctx.fillRect(-2,-7,4,15);ctx.fillStyle='#f4c083';ctx.fillRect(-6,6,12,3);ctx.fillStyle='#b98566';ctx.beginPath();ctx.arc(0,-11,6.8,0,Math.PI*2);ctx.fill();ctx.fillStyle=boss?'#f8cd73':'#202a35';ctx.beginPath();ctx.arc(0,-13,7,Math.PI,Math.PI*2);ctx.fill();ctx.fillStyle='#17222b';ctx.fillRect(-5,-12,10,3);ctx.restore();
 }
 for(const e of s.rivals){const a=Math.atan2(s.y-e.y,s.x-e.x);fighter(e.x,e.y,a,e.boss?'#ffaf63':(['#e34d7a','#f1a340','#9d76ee'][e.type]??'#f1a340'),e.boss,e.flash>0,s.elapsed*13+e.id);const w=e.boss?45:32,y=e.y-(e.boss?31:25);ctx.fillStyle='#35151b';ctx.fillRect(e.x-w/2,y,w,4);ctx.fillStyle=e.boss?'#fbc45b':'#f56578';ctx.fillRect(e.x-w/2,y,w*Math.max(0,e.hp/e.max),4);}
 for(const p of peers){if(p.ride)car(p.x,p.y,p.dir,'#9179e5');else{ctx.fillStyle='#ad9bff';ctx.fillRect(p.x-8,p.y-8,16,16);}ctx.fillStyle='#ddd6ff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText(p.name.slice(0,18),p.x,p.y-28);}
 if(s.ride)car(s.x,s.y,s.dir,'#12bb94',s.dash>0);else fighter(s.x,s.y,s.dir,'#35dbb3',false,s.hit>0,s.speed>0?s.elapsed*15:0);
 if(s.strike>0){ctx.strokeStyle='#faffed';ctx.lineWidth=5;ctx.beginPath();ctx.arc(s.x,s.y,78,s.dir-1,s.dir+1);ctx.stroke();}
 if(s.blast>0){const r=150*(1-s.blast/.6)+18;ctx.strokeStyle='#6cffee'+hex(Math.round(255*s.blast/.6));ctx.lineWidth=10*s.blast/.6+2;ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.stroke();for(let i=0;i<16;i++){const a=i*Math.PI/8+s.elapsed;ctx.fillStyle='#ffeac1';ctx.fillRect(s.x+Math.cos(a)*r,s.y+Math.sin(a)*r,3,3);}}
 ctx.setTransform(1,0,0,1,0,0);if(s.hit>0){ctx.fillStyle='rgba(255,40,80,.12)';ctx.fillRect(0,0,canvas.width,canvas.height);}
 // Compact live minimap, objective and character marker.
 const mw=104,mh=76,mx=canvas.width-mw-12,my=12;ctx.fillStyle='#07101be5';ctx.fillRect(mx,my,mw,mh);ctx.strokeStyle='#41566b';ctx.strokeRect(mx,my,mw,mh);
 for(const d of DISTRICTS){ctx.fillStyle=d.color;ctx.fillRect(mx+d.x/WIDTH*mw-2,my+d.y/HEIGHT*mh-2,4,4);}ctx.strokeStyle='#70f3c4';ctx.strokeRect(mx+camera.x/WIDTH*mw,my+camera.y/HEIGHT*mh,viewW/WIDTH*mw,viewH/HEIGHT*mh);ctx.fillStyle='#fff';ctx.fillRect(mx+s.x/WIDTH*mw-2,my+s.y/HEIGHT*mh-2,4,4);if(live){ctx.fillStyle='#ffcf66';ctx.fillRect(mx+target.x/WIDTH*mw-2,my+target.y/HEIGHT*mh-2,5,5);}
 }};
}
