import {CrownRide,ROAD_DEPTH,ROUTES,type RoadObject} from './treehouse-ride-engine';
const W=720,H=860,HORIZON=215,GROUND=735;
const colors={canopy:['#061826','#093f32','#daa85c'],storm:['#080f29','#24285d','#88dffc']};
function polygon(ctx:CanvasRenderingContext2D,points:number[][],fill:string|CanvasGradient,stroke?:string,width=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x!,y!):ctx.moveTo(x!,y!));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
function ell(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
function project(run:CrownRide,z:number,lane:number){const p=Math.max(0,Math.min(1,1-z/ROAD_DEPTH));const k=.07+.93*p*p;const curve=Math.sin((run.distance+z)*.0026+(run.route==='storm'?1.8:0))*105*(1-k);return {x:W/2+curve+lane*300*k,y:HORIZON+(GROUND-HORIZON)*p*p,k};}
function craft(ctx:CanvasRenderingContext2D,x:number,y:number,s:number,enemy=false,boost=false){ctx.save();ctx.translate(x,y);ctx.scale(s,s);
 const color=enemy?'#ff4a77':'#53efb6';const g=ctx.createLinearGradient(-60,-55,60,40);g.addColorStop(0,'#e4e8d4');g.addColorStop(.32,enemy?'#8b2343':'#3d8a76');g.addColorStop(.65,'#182734');g.addColorStop(1,'#08111b');
 ell(ctx,0,20,62,13,'rgba(0,0,0,.55)');ell(ctx,-33,24,16,24,boost?'#e7c16c':color);ell(ctx,33,24,16,24,boost?'#e7c16c':color);
 polygon(ctx,[[-62,15],[-42,-25],[-20,-20],[0,-62],[20,-20],[42,-25],[62,15],[30,31],[0,16],[-30,31]],'#0a1723','#e5bf7b',2.4);
 polygon(ctx,[[-49,12],[-36,-16],[-19,-12],[0,-54],[19,-12],[36,-16],[49,12],[26,23],[0,11],[-26,23]],g,color,1.8);
 polygon(ctx,[[-16,-7],[0,-39],[16,-7],[0,8]],'#162d45','#a9eaff',1.5);
 polygon(ctx,[[-49,11],[-31,-6],[-25,15]],color);polygon(ctx,[[49,11],[31,-6],[25,15]],color);
 ctx.strokeStyle='#f7d897';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-49);ctx.lineTo(0,-16);ctx.stroke();
 ctx.restore();}
function object(ctx:CanvasRenderingContext2D,run:CrownRide,o:RoadObject){const {x,y,k}=project(run,o.z,o.x);ctx.save();ctx.translate(x,y);ctx.scale(k,k);
 if(o.kind==='boss'){craft(ctx,0,-18,1.55,true);ctx.fillStyle='#170c18';ctx.fillRect(-65,-104,130,8);ctx.fillStyle='#ff547d';ctx.fillRect(-65,-104,130*o.hp/o.maxHp,8);ctx.fillStyle='#fff';ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.fillText('CROWN GUARDIAN',0,-116);}
 else if(o.kind==='raider')craft(ctx,0,-15,.65,true);
 else if(o.kind==='gap'){polygon(ctx,[[-69,-10],[-45,-28],[45,-28],[69,-10],[64,20],[-64,20]],'#040710','#ff536f',4);for(let n=-48;n<50;n+=22)polygon(ctx,[[n,-25],[n+8,-25],[n-8,18],[n-16,18]],'#c36b48');}
 else if(o.kind==='branch'){polygon(ctx,[[-69,14],[-14,-40],[10,-33],[52,13],[43,24],[-56,24]],'#302923','#dcaa66',3);polygon(ctx,[[-52,9],[-15,-27],[5,-15],[10,9]],'#6b5d43');}
 else {const color=o.kind==='shard'?'#65ffcc':o.kind==='coin'?'#ffe09c':'#80dcff';ell(ctx,0,7,24,10,'#122936');polygon(ctx,[[0,-45],[19,-20],[12,5],[-12,5],[-19,-20]],color,'#fff',2);polygon(ctx,[[0,-45],[0,5],[-19,-20]],'#ffffff88');}
 ctx.restore();}
const skylineCache=new Map<string,HTMLCanvasElement[]>();
function getSkyline(route:CrownRide['route']){
 const cached=skylineCache.get(route);if(cached)return cached;const glow=colors[route]![2]!;
 const layers=Array.from({length:3},(_,layer)=>{const c=document.createElement('canvas');c.width=930;c.height=H;const ctx=c.getContext('2d')!;
 for(let i=0;i<16;i++){const width=28+((i*37)%43),x=i*63-18,height=45+((i*53+layer*17)%140),y=360+layer*80;
 const face=ctx.createLinearGradient(x,0,x+width,0);face.addColorStop(0,['#123e48','#122f3d','#101f2e'][layer]!);face.addColorStop(.72,['#0b2936','#0b1e2c','#081522'][layer]!);face.addColorStop(1,'#060f1a');
 ctx.fillStyle=face;ctx.fillRect(x,y-height,width,height+120);
 polygon(ctx,[[x,y-height],[x+12,y-height-10],[x+width+12,y-height-10],[x+width,y-height]],'#26464a');
 polygon(ctx,[[x+width,y-height],[x+width+12,y-height-10],[x+width+12,y+110],[x+width,y+120]],'#06101b');
 for(let w=5;w<width-4;w+=10)for(let h=9;h<height-8;h+=16)if((w+h+i)%4!==0){ctx.fillStyle=(h+i)%3===0?'#f2d19199':'#54b2ab66';ctx.fillRect(x+w,y-height+h,4,7);}
 if(i%3===0){polygon(ctx,[[x-9,y-height],[x+width/2,y-height-25],[x+width+12,y-height]],'#143b3a',glow+'aa');ctx.strokeStyle=glow+'77';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+width/2,y-height-25);ctx.lineTo(x+width/2,y-height-48);ctx.stroke();}
 }return c;});skylineCache.set(route,layers);return layers;
}
export function drawCrown(ctx:CanvasRenderingContext2D,run:CrownRide){
 const [top,mid,glow]=colors[run.route]!;
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,top!);sky.addColorStop(.48,mid!);sky.addColorStop(1,'#040a15');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 const sun=ctx.createRadialGradient(515,120,2,515,120,145);sun.addColorStop(0,glow!);sun.addColorStop(.3,glow!+'88');sun.addColorStop(1,glow!+'00');ctx.fillStyle=sun;ctx.fillRect(340,0,380,290);ell(ctx,515,120,38,38,'#f6dba0');
 // Render expensive window/roof geometry only once per route, then parallax-blit.
 const layers=getSkyline(run.route);
 for(let layer=0;layer<layers.length;layer++){const shift=(run.distance*(.018+layer*.016))%930;ctx.drawImage(layers[layer]!, -shift,0);ctx.drawImage(layers[layer]!,930-shift,0);}
 for(let i=0;i<8;i++){const x=(i*147+54)%W,y=235+(i%3)*30;ell(ctx,x,y,82,14,'#91d2ce11');}
 // Road geometry is projected from the same coordinates as collision objects.
 for(let z=ROAD_DEPTH;z>0;z-=20){const a=project(run,z,0),b=project(run,Math.max(0,z-20),0);const wa=a.k*305,wb=b.k*305;const stripe=Math.floor((run.distance+z)/32)%2===0;
  polygon(ctx,[[a.x-wa,a.y],[a.x+wa,a.y],[b.x+wb,b.y],[b.x-wb,b.y]],stripe?'#263b40':'#203036');
  for(const s of [-1,1]){
   polygon(ctx,[[a.x+s*wa,a.y],[a.x+s*(wa+12*a.k),a.y-4*a.k],[b.x+s*(wb+12*b.k),b.y-4*b.k],[b.x+s*wb,b.y]],'#c29d67');
   if(stripe)polygon(ctx,[[a.x+s*wa*.33,a.y],[a.x+s*wa*.33+3*a.k,a.y],[b.x+s*wb*.33+3*b.k,b.y],[b.x+s*wb*.33,b.y]],'#b8ddd0');
  }
 }
 polygon(ctx,[[55,GROUND],[665,GROUND],[W,H],[0,H]],'#203036');
 for(const direction of [-1,1]){polygon(ctx,[[W/2+direction*305,GROUND],[W/2+direction*317,GROUND],[W/2+direction*390,H],[W/2+direction*372,H]],'#bb9964');}
 if(run.fork){const p=project(run,570,0),q=project(run,400,0);for(const sign of [-1,1]){polygon(ctx,[[q.x-30,q.y],[q.x+30,q.y],[p.x+sign*122+24,p.y-20],[p.x+sign*122-24,p.y-20]],'#2c4a4b',sign===-1?'#fbd18a':'#7ee5ff',2);}}
 for(let z=720-(run.distance%115);z>0;z-=115){const p=project(run,z,0);for(const sign of [-1,1]){const x=p.x+sign*310*p.k;ctx.strokeStyle='#b8a37a';ctx.lineWidth=5*p.k;ctx.beginPath();ctx.moveTo(x,p.y);ctx.lineTo(x,p.y-55*p.k);ctx.stroke();ell(ctx,x,p.y-55*p.k,8*p.k,5*p.k,glow!);}}
 if(run.fork){const p=project(run,500,0);ctx.fillStyle='#dcffdd';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText('◀ CANOPY   |   STORM ▶',p.x,p.y-38);}
 if(run.distance>=run.target-400){const p=project(run,360,0);ctx.strokeStyle=run.bossDefeated?'#9dfbd0':'#f5b86b';ctx.lineWidth=6;ctx.beginPath();ctx.ellipse(p.x,p.y-70,112*p.k+40,75*p.k+25,0,Math.PI,0);ctx.stroke();}
 for(const o of [...run.objects].sort((a,b)=>b.z-a.z))object(ctx,run,o);
 for(const b of run.shots){const p=project(run,b.z,b.x);ctx.strokeStyle='#fffbc5';ctx.lineWidth=5*p.k;ctx.beginPath();ctx.moveTo(p.x,p.y-20*p.k);ctx.lineTo(p.x,p.y+14*p.k);ctx.stroke();ell(ctx,p.x,p.y-20*p.k,5*p.k,9*p.k,'#74ffe1');}
 for(const fx of run.impacts){const p=project(run,Math.max(0,fx.z),fx.x);ctx.save();ctx.globalAlpha=fx.life/.7;ctx.strokeStyle=fx.kind==='red'?'#ff546d':fx.kind==='gold'?'#ffd384':'#79edff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.x,p.y,(1-fx.life/.7)*85*p.k+8,0,Math.PI*2);ctx.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.beginPath();ctx.moveTo(p.x+Math.cos(a)*20,p.y+Math.sin(a)*20);ctx.lineTo(p.x+Math.cos(a)*(30+65*(1-fx.life)),p.y+Math.sin(a)*(30+65*(1-fx.life)));ctx.stroke();}ctx.restore();}
 const p=project(run,0,run.x);ctx.save();ctx.translate(Math.max(80,Math.min(W-80,p.x)),p.y-8);ctx.rotate(run.velocity*.13);if(run.crownTime>0){ctx.strokeStyle='#f7cf78';ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(0,-14,79,83,0,0,Math.PI*2);ctx.stroke();}
 if(run.dashTime>0){for(let i=0;i<7;i++){ctx.strokeStyle='#ffe0a3'+(i%2?'88':'bb');ctx.lineWidth=3;ctx.beginPath();ctx.moveTo((i-3)*15,35);ctx.lineTo((i-3)*22,100);ctx.stroke();}}
 craft(ctx,0,0,1.20,false,run.dashTime>0);ctx.restore();
 if(run.hitTime>0){ctx.strokeStyle='rgba(255,55,75,.55)';ctx.lineWidth=13;ctx.strokeRect(0,0,W,H);}
 ctx.fillStyle='#06101bbf';ctx.fillRect(12,14,696,78);ctx.fillStyle='#f8e1ad';ctx.font='bold 16px system-ui';ctx.textAlign='left';ctx.fillText(ROUTES[run.route].name,24,37);ctx.fillStyle='#e5faf6';ctx.font='bold 30px system-ui';ctx.fillText(Math.round(run.speed*3.6)+' km/h',24,75);ctx.textAlign='right';ctx.font='bold 18px system-ui';ctx.fillText(Math.floor(run.distance)+' / '+run.target+' m',694,40);ctx.fillStyle='#74f5c4';ctx.fillText(Math.floor(run.score).toLocaleString()+' PTS',694,70);
}
