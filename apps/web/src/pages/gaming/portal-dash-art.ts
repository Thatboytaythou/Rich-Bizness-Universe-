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
 const ship=(color:string)=>sprite(96,64,c=>{
  c.fillStyle=gradient(c,35,32,31,color+'75',color+'00');c.fillRect(0,0,72,64);
  shape(c,[[-1,-.83],[.1,-.47],[.92,0],[.1,.47],[-1,.83],[-.55,0]],51,32,40,29);
  c.fillStyle='#101d31';c.fill();c.lineWidth=3;c.strokeStyle=color;c.stroke();
  shape(c,[[-1,-.24],[.15,-.55],[1,0],[.15,.55],[-1,.24]],49,32,27,18);c.fillStyle=color;c.fill();
  shape(c,[[-1,-1],[1,0],[-1,1]],62,32,13,5);c.fillStyle='#f6fff3';c.fill();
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
