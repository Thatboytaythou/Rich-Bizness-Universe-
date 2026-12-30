/** Original Portal Dash art. Only the cached tunnel and tiny sprites use gradients. */
type Ctx = CanvasRenderingContext2D;
const ring = [[-1,-.45],[-.66,-.86],[.66,-.86],[1,-.45],[1,.45],[.66,.86],[-.66,.86],[-1,.45]] as const;
function shape(c:Ctx, xy:readonly (readonly number[])[],x:number,y:number,rx:number,ry:number){
 c.beginPath();
 for(let i=0;i<xy.length;i++){const p=xy[i]!;const a=x+p[0]!*rx,b=y+p[1]!*ry;if(i===0)c.moveTo(a,b);else c.lineTo(a,b);}
 c.closePath();
}
function gradient(c:Ctx,x:number,y:number,r:number,center:string,edge:string){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,center);g.addColorStop(1,edge);return g;
}
export function paintPortalTunnel(c:Ctx,w:number,h:number){
 const x=w*.66,y=h*.47,rx=w*.99,ry=h*.94;
 c.fillStyle=gradient(c,x,y,w*.8,'#215c67','#070c1b');c.fillRect(0,0,w,h);
 const wall=['#131f38','#182946','#102235','#09162c','#162945','#192b40','#102441','#101e34'];
 for(let i=0;i<ring.length;i++){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!;
  shape(c,[[a[0],a[1]],[b[0],b[1]],[b[0]*.08,b[1]*.08],[a[0]*.08,a[1]*.08]],x,y,rx,ry);
  c.fillStyle=wall[i]!;c.fill();
  c.strokeStyle=i%3===0?'#67f1d183':'#5e95bd55';c.lineWidth=i%3===0?1.7:1;
  c.beginPath();c.moveTo(x+a[0]*rx*.085,y+a[1]*ry*.085);c.lineTo(x+a[0]*rx,y+a[1]*ry);c.stroke();
 }
 for(const d of [.11,.16,.24,.35,.52,.75,1.04]){
  shape(c,ring,x,y,rx*d,ry*d);c.lineWidth=Math.max(1,d*6);c.strokeStyle='#070d1d';c.stroke();
  shape(c,ring,x,y,rx*d*.98,ry*d*.98);c.lineWidth=Math.max(1,d*2);c.strokeStyle=d===.52?'#deb681b0':'#80ead19e';c.stroke();
 }
 c.fillStyle=gradient(c,x,y,w*.22,'#6efbd457','#4bd4d000');c.fillRect(0,0,w,h);
 shape(c,ring,x,y,rx*.074,ry*.074);c.fillStyle='#071a29';c.fill();c.strokeStyle='#a7ffe9';c.lineWidth=1.4;c.stroke();
 for(let i=0;i<34;i++){
  const px=w*((i*419)%997)/997,py=h*((i*223+37)%983)/983;
  c.fillStyle=i%5===0?'#e4c59d85':'#7bceee4b';c.fillRect(px,py,i%5===0?2:1,1);
 }
}
function sprite(w:number,h:number,paint:(c:Ctx)=>void){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d')!;paint(c);return canvas;
}
export function portalDashSprites(){
 const seal=(color:string)=>sprite(120,120,c=>{
  c.fillStyle=gradient(c,60,60,58,color+'70',color+'00');c.fillRect(0,0,120,120);
  shape(c,ring,60,60,47,48);c.strokeStyle='#091b2b';c.lineWidth=10;c.stroke();
  c.strokeStyle=color;c.lineWidth=3;c.stroke();
  c.beginPath();c.arc(60,60,32,-.5,2.65);c.moveTo(31,46);c.arc(60,60,32,3.6,5.6);c.lineWidth=2;c.strokeStyle='#e8ffef';c.stroke();
  shape(c,[[0,-1],[1,0],[0,1],[-1,0]],60,60,13,13);c.fillStyle=color;c.fill();
 });
 const ship=(color:string)=>sprite(160,100,c=>{
  c.fillStyle=gradient(c,36,50,39,color+'9c',color+'00');c.fillRect(0,0,90,100);
  const hull=c.createLinearGradient(0,12,0,90);hull.addColorStop(0,'#dce9ec');hull.addColorStop(.35,'#577585');hull.addColorStop(.55,'#1e354f');hull.addColorStop(1,'#101b2c');
  shape(c,[[-1,-.82],[-.58,-.96],[.38,-.39],[1,0],[.38,.39],[-.58,.96],[-1,.82],[-.55,0]],93,50,62,45);c.fillStyle=hull;c.fill();c.lineWidth=2.8;c.strokeStyle=color;c.stroke();
  shape(c,[[-1,-.6],[.2,-.22],[1,0],[.2,.22],[-1,.6],[-.42,0]],85,50,53,35);c.fillStyle='#122c40';c.fill();c.strokeStyle='#e1eff1';c.lineWidth=1.4;c.stroke();
  shape(c,[[-1,-1],[.58,-.65],[1,0],[.58,.65],[-1,1],[-.68,0]],103,50,24,17);c.fillStyle=color;c.fill();
  shape(c,[[-1,-.75],[.42,-.48],[1,0],[.42,.48],[-1,.75]],106,50,16,10);c.fillStyle='#ebfdff';c.fill();
  for(const y of [25,75]){c.fillStyle='#1a2b3b';c.fillRect(34,y-6,29,12);c.fillStyle=color;c.fillRect(29,y-4,13,8);shape(c,[[1,-1],[-1,0],[1,1]],17,y,14,5);c.fillStyle='#e7fff5';c.fill();}
  c.strokeStyle='#e4e9ef';c.lineWidth=1.4;for(const y of [21,79]){c.beginPath();c.moveTo(49,y);c.lineTo(79,39+(y>50?22:0));c.stroke();}
 });
 const warning=(laser:boolean)=>sprite(80,80,c=>{
  const color=laser?'#ffae79':'#fc80bf';
  c.fillStyle=gradient(c,40,40,39,color+'67',color+'00');c.fillRect(0,0,80,80);
  if(laser){
   shape(c,[[-.88,-.53],[.71,-.6],[.94,-.02],[.71,.6],[-.88,.53],[-.94,.02]],40,40,31,31);
   c.fillStyle='#251126';c.fill();c.lineWidth=3;c.strokeStyle=color;c.stroke();
   c.fillStyle=color;c.font='900 33px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('≋',40,40);
   return;
  }
  // A physical mine silhouette reads as an obstacle, not a broken-asset X.
  const spikes=Array.from({length:24},(_,i)=>{
   const angle=i*Math.PI/12-Math.PI/2,r=i%3===0?1:.69;
   return [Math.cos(angle)*r,Math.sin(angle)*r];
  });
  shape(c,spikes,40,40,31,31);c.fillStyle='#301327';c.fill();
  c.lineJoin='round';c.lineWidth=3.6;c.strokeStyle=color;c.stroke();
  c.beginPath();c.arc(40,40,13,0,Math.PI*2);c.fillStyle='#54244a';c.fill();c.lineWidth=2.4;c.stroke();
  c.beginPath();c.arc(40,40,5,0,Math.PI*2);c.fillStyle='#fff0f8';c.fill();
 });
 return {gate:seal('#80ffd1'),crown:seal('#ffe08a'),ship:ship('#72e8ff'),dash:ship('#ffe184'),mine:warning(false),laser:warning(true)};
}

export function velocityWorlds(){
 const palettes=[['#0b2830','#091015','#55e7b6'],['#103d60','#06142c','#75cfff'],['#662a21','#180a1a','#ffae65'],['#392154','#090923','#bd8cff']];
 return palettes.map(([near,far,glow],sector)=>sprite(960,600,c=>{
  const g=c.createRadialGradient(640,290,0,540,270,690);g.addColorStop(0,near!);g.addColorStop(1,far!);c.fillStyle=g;c.fillRect(0,0,960,600);
  for(let i=0;i<100;i++){const x=(i*431+sector*17)%960,y=(i*227+19)%600;c.fillStyle=i%6===0?glow!:'#bed6e94b';c.fillRect(x,y,i%7===0?2:1,i%7===0?2:1);}
  for(let i=0;i<12;i++){const d=.09+i*.095;shape(c,ring,650,300,880*d,580*d);c.strokeStyle=glow+'30';c.lineWidth=2+i*.6;c.stroke();shape(c,ring,650,300,880*d*.96,580*d*.96);c.strokeStyle='#00000055';c.lineWidth=4+i;c.stroke();}
  for(let i=0;i<8;i++){const a=ring[i]!;c.strokeStyle=glow+'55';c.lineWidth=2;c.beginPath();c.moveTo(650+a[0]*65,300+a[1]*43);c.lineTo(650+a[0]*900,300+a[1]*610);c.stroke();}
  // Each world has a distinctive silhouette, not only a palette.
  for(let i=0;i<13;i++){const x=i*86-40;const y=(i*37)%110; const rock=c.createLinearGradient(x-30,370-y,x+36,610);rock.addColorStop(0,glow+'58');rock.addColorStop(.35,near!);rock.addColorStop(1,far!);c.fillStyle=rock;
   if(sector===0){shape(c,[[-1,1],[-.76,-.5],[0,-1],[.7,-.5],[1,1]],x,555-y,52,90);c.fill();c.strokeStyle=glow+'66';c.stroke();}
   if(sector===1){shape(c,[[-1,1],[-.25,-1],[.15,-.45],[.65,-.84],[1,1]],x,535-y,72,115);c.fill();c.strokeStyle=glow+'70';c.stroke();}
   if(sector===2){c.fillRect(x,500-y,62,145);c.fillStyle=glow+'80';c.fillRect(x+12,490-y,8,90);c.fillRect(x+37,507-y,5,65);}
   if(sector===3){c.beginPath();c.ellipse(x,530-y,65,20,-.27,0,Math.PI*2);c.fill();c.strokeStyle=glow+'9b';c.stroke();}
  }
  for(let i=0;i<6;i++){const x=120+i*158,y=sector===2?490:sector===3?135:50;c.fillStyle=gradient(c,x,y,70,glow+'45',glow+'00');c.fillRect(x-70,y-70,140,140);}
  c.fillStyle=gradient(c,650,300,210,glow+'40',glow+'00');c.fillRect(420,70,460,460);
 }));
}
