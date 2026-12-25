import {type Actor, type ShinobiDuel, type Effect, type Seat} from './aura-shinobi-engine';
import {paintRealm,realmFor} from './aura-shinobi-realms';
const W=720,H=680,GROUND=505,PI=Math.PI;
type Point=[number,number];
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
function line(c:CanvasRenderingContext2D,points:Point[],color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);c.stroke();}
function poly(c:CanvasRenderingContext2D,points:Point[],color:string|CanvasGradient,stroke?:string){c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,PI*2);c.fill();}
function limb(c:CanvasRenderingContext2D,root:Point,mid:Point,end:Point,skin:string,accent:string,back=false){line(c,[root,mid,end],'#020711',back?19:22);line(c,[root,mid],back?'#263348':skin,back?13:16);line(c,[mid,end],back?'#151e30':accent,back?10:13);line(c,[root,mid],back?'#4b5368':'#a4b5ca',2);ellipse(c,end[0],end[1],7,7,back?'#3f495a':'#e2c3a3');}
function fighter(c:CanvasRenderingContext2D,a:Actor,t:number,reduced:boolean,shift=0,pressure=0){
 const x=a.x/100*W+shift,y=GROUND,[glow,armor,white]=a.fighter.palette,p=a.pose,walk=p==='dash'&&!reduced?Math.sin(t*.019):0,bob=reduced?0:Math.abs(walk)*4;
 ellipse(c,x,GROUND+6,37,9,'#01070bc0');
 c.save();c.translate(x,y);c.scale(a.facing*1.88,1.88);c.translate(0,bob);
 if((p==='dash'||a.skill.has('aura'))&&!reduced){for(let i=1;i<5;i++){c.globalAlpha=.18/i;ellipse(c,-i*10,-48,19,38,glow);}c.globalAlpha=1;}
 const auraRadius=a.skill.has('power')?39:29;const charge=c.createRadialGradient(0,-68,4,0,-68,auraRadius*2.1);charge.addColorStop(0,glow+'40');charge.addColorStop(1,glow+'00');c.fillStyle=charge;c.fillRect(-auraRadius*2.1,-68-auraRadius*2.1,auraRadius*4.2,auraRadius*4.2);
 c.rotate(p==='clash'?.17+pressure*.20:p==='dash'?.29:p==='retreat'?-.25:0);
 const hip:Point=[0,-43];
 let kneeBack:Point=[-15+walk*12,-24],footBack:Point=[-18+walk*22,-3],kneeFront:Point=[15-walk*13,-25],footFront:Point=[20-walk*22,-3];
 let armBack:Point=[-17,-67],handBack:Point=[-23,-54],armFront:Point=[17,-65],handFront:Point=[22,-55];
 if(p==='clash'){armBack=[12,-73];handBack=[31+pressure*5,-72];armFront=[15,-67];handFront=[41+pressure*6,-68];kneeFront=[17,-25];footFront=[26,-3];}
 if(p==='surge'){armBack=[-20,-87];handBack=[-29,-114];armFront=[19,-90];handFront=[29,-118];}
 if(p==='retreat'){armBack=[-12,-80];handBack=[-24,-91];armFront=[14,-82];handFront=[29,-93];kneeFront=[18,-25];footFront=[29,-5];}
 if(p==='dash'){armBack=[-20,-75];handBack=[-35,-58];armFront=[17,-79];handFront=[28,-89];}
 const wind=p==='clash'?.6:0,extension=p==='dash'?.8:0;
 const mantle:Point[]=[[-13,-84],[-27-walk*3,-55],[-22-wind*8,-29],[-37-extension*9,-39],[-30,-83]];
 poly(c,mantle,'#0b1526',armor);line(c,[[ -14,-80],[-24,-54],[-20,-38]],glow+'88',1.5);line(c,[[-18,-77],[-33-extension*5,-55]],white+'55',1);
 limb(c,hip,kneeBack,footBack,armor,'#172333',true);limb(c,hip,kneeFront,footFront,'#17283c',armor);
 // Boots are separate from articulated legs.
 line(c,[footBack,[footBack[0]+9,footBack[1]+1]],'#050a13',11);line(c,[footFront,[footFront[0]+12,footFront[1]]],'#101726',12);line(c,[[footFront[0]-2,footFront[1]-2],[footFront[0]+10,footFront[1]-2]],glow,2);
 limb(c,[-12,-83],armBack,handBack,armor,'#1a2c45',true);
 const chest=c.createLinearGradient(-18,-84,18,-42);chest.addColorStop(0,'#f0fbff');chest.addColorStop(.13,glow);chest.addColorStop(.45,armor);chest.addColorStop(1,'#162231');
 poly(c,[[-16,-85],[13,-86],[20,-67],[12,-42],[-13,-42],[-21,-65]],'#080f1c',white);
 poly(c,[[-13,-81],[11,-82],[15,-67],[8,-47],[-9,-47],[-16,-66]],chest);poly(c,[[-14,-84],[-3,-81],[-7,-72],[-20,-72]],armor,white);poly(c,[[12,-84],[20,-72],[7,-72],[4,-81]],armor,white);line(c,[[-10,-50],[9,-50]],white+'b0',1.3);line(c,[[-13,-61],[-7,-56]],glow,1.2);line(c,[[13,-61],[7,-56]],glow,1.2);
 poly(c,[[0,-78],[10,-64],[0,-55],[-10,-64]],'#132338',glow);ellipse(c,0,-64,3,3,white);
 line(c,[[-13,-44],[13,-44]],'#050914',7);line(c,[[-12,-44],[12,-44]],glow,2);
 limb(c,[13,-83],armFront,handFront,armor,'#253751');ellipse(c,handFront[0],handFront[1],7,7,'#f4ca9d');
 // Four authored silhouettes: hood, windswept spikes, crest and scarf.
 const skin=a.fighter.style==='shadow'?'#a98b7e':'#dca77e';
 ellipse(c,0,-101,16,19,'#07101c');ellipse(c,1,-101,13,16,skin);
 poly(c,[[-14,-108],[-15,-114],[-4,-122],[10,-120],[17,-111],[9,-106],[-5,-106]],'#102033');
 if(a.fighter.style==='storm')poly(c,[[-18,-111],[-17,-123],[-5,-119],[-1,-134],[6,-121],[20,-125],[14,-111]],glow,'#15314c');
 if(a.fighter.style==='shadow')poly(c,[[-18,-108],[-20,-119],[0,-128],[19,-118],[17,-105],[7,-113],[-7,-112]],'#1d1538',glow);
 if(a.fighter.style==='gold')poly(c,[[-17,-109],[-12,-124],[-2,-119],[6,-133],[12,-119],[18,-110]],armor,white);
 if(a.fighter.style==='mist'){poly(c,[[-16,-108],[-18,-122],[-2,-126],[17,-116],[12,-107]],'#397c83',glow);poly(c,[[-15,-97],[15,-97],[11,-88],[-12,-88]],'#153c43',glow);}
 line(c,[[1,-103],[10,-105]],'#121927',2);ellipse(c,7,-103,3,1.6,glow);line(c,[[8,-99],[10,-96],[7,-95]],'#7e5242',1);
 if(a.skill.has('guard')&&p==='clash'){c.strokeStyle=glow;c.lineWidth=1.7;c.globalAlpha=.65;c.beginPath();c.ellipse(0,-60,30,55,0,0,PI*2);c.stroke();c.globalAlpha=1;}
 if(p==='surge'){const glory=c.createRadialGradient(0,-73,7,0,-73,a.skill.has('ultimate')?85:56);glory.addColorStop(0,'#ffffff88');glory.addColorStop(.4,glow+'77');glory.addColorStop(1,glow+'00');c.fillStyle=glory;c.fillRect(-90,-165,180,190);}
 c.restore();
}
function fx(c:CanvasRenderingContext2D,e:Effect,d:ShinobiDuel,reduced:boolean,visualTime=d.time){const age=visualTime-e.at,a=clamp(1-age/950),x=e.x/100*W,y=GROUND-133,[glow,,white]=d.actors[e.seat].fighter.palette;if(age<0||a<=0)return;c.save();c.globalAlpha=a;
 const radius=20+age*.25;c.strokeStyle=e.kind==='draw'?'#d8ffff':glow;c.lineWidth=4*a+1;for(let i=0;i<3;i++){c.beginPath();c.ellipse(x,y,radius+i*15,(radius+i*15)*.64,0,0,PI*2);c.stroke();}
 if(!reduced){for(let i=0;i<27;i++){const angle=i*2.399,dist=age*.3*(.5+(i%4)*.25);line(c,[[x+Math.cos(angle)*dist*.6,y+Math.sin(angle)*dist*.6],[x+Math.cos(angle)*dist,y+Math.sin(angle)*dist]],i%3===0?white:glow,3+i%2);}}
 c.font='900 27px system-ui';c.textAlign='center';c.fillStyle=white;c.fillText(e.kind==='draw'?'EVEN POWER':'SEAL CLAIMED',x,y-55-age*.035);c.restore();}
type Pulse={seat:Seat;at:number;strength:number};
function pressureFor(taps:readonly [number,number]){return clamp((taps[0]-taps[1])/Math.max(12,(taps[0]+taps[1])*.44),-1,1);}
function drawClash(c:CanvasRenderingContext2D,d:ShinobiDuel,reduced:boolean,time:number,taps:readonly [number,number],bursts:Pulse[],shift:number,pressure:number){
 const duel=d.clash;if(!duel)return;
 const [a,b]=d.actors,colors=[a.fighter.palette[0],b.fighter.palette[0]],center=duel.center*W/100+shift+pressure*24,y=GROUND-134,total=taps[0]+taps[1],energy=clamp(total/85),intensity=1+energy*.55,osc=reduced?1:1+Math.sin(time*.017)*.08;
 const radius=(46+energy*24)*osc,wind=reduced?0:time*.005;
 c.save();const atmosphere=c.createRadialGradient(center,y,14,center,y,260);atmosphere.addColorStop(0,'#d8edff30');atmosphere.addColorStop(.5,'#12203b0d');atmosphere.addColorStop(1,'#0a102922');c.fillStyle=atmosphere;c.fillRect(0,0,W,H);
 // Layered two-sided beams, thickness proportional to the actual tap count.
 c.globalCompositeOperation='screen';
 for(const [i,f] of [a,b].entries()){
  const px=f.x/100*W+shift,face=f.facing,color=colors[i]!,share=total?taps[i as Seat]/total:.5,bodyRadius=65+share*22;
  const aura=c.createRadialGradient(px,y,3,px,y,bodyRadius);aura.addColorStop(0,color+'b8');aura.addColorStop(.52,color+'35');aura.addColorStop(1,color+'00');c.fillStyle=aura;c.fillRect(px-bodyRadius,y-bodyRadius,bodyRadius*2,bodyRadius*2);
  for(let j=0;j<4;j++){const width=(10+j*10)*(0.65+share),offset=Math.sin(j*1.6+wind*3)*(reduced?0:10);c.globalAlpha=(4-j)*.12;line(c,[[px+face*40,y+offset],[center-face*10,y+offset*.5]],color,width);}
  c.globalAlpha=.92;line(c,[[px+face*38,y],[center,y]],'#ffffff',2.5+share*2);c.globalAlpha=1;
  const style=f.fighter.style;
  if(style==='storm'){for(let j=0;j<3;j++)line(c,[[px,y+j*8-8],[px+(center-px)*.32,y-25+j*12],[px+(center-px)*.68,y+20-j*7],[center,y]],color,2.4);}
  if(style==='shadow'){c.strokeStyle=color;c.lineWidth=2.5;for(let j=0;j<2;j++){c.beginPath();c.ellipse(px,y,40+j*12,17+j*6,wind*(j+1),0,PI*1.7);c.stroke();}}
  if(style==='gold'){for(let n=0;n<4;n++)line(c,[[px-23+n*12,y+43],[px+19+n*11,y-39]],color,2.4);}
  if(style==='mist'){for(let n=0;n<5;n++)ellipse(c,px+Math.sin(n*2+wind*2)*39,y+Math.cos(n)*28,14,8,color+'55');}
 }
 // Radial core and counterrotating iris. Both aura colors appear at every score.
 const core=c.createRadialGradient(center,y,2,center,y,radius*2.45);core.addColorStop(0,'#ffffff');core.addColorStop(.12,'#f4ffff');core.addColorStop(.28,'#c8eeffb0');core.addColorStop(.48,colors[pressure>=0?0:1]!+'9e');core.addColorStop(1,'#ffffff00');c.fillStyle=core;const r=radius*2.45;c.fillRect(center-r,y-r,r*2,r*2);
 for(let i=0;i<4;i++){c.strokeStyle=colors[i%2]!;c.globalAlpha=.61-i*.11;c.lineWidth=4-i*.55;c.beginPath();c.ellipse(center,y,(radius*.58+i*12)*intensity,(radius*.38+i*9)*intensity,wind*(i%2?-1:1)+i*.61,0,PI*1.8);c.stroke();}
 c.globalAlpha=.7;c.strokeStyle='#ffffff';c.lineWidth=2;c.beginPath();c.arc(center,y,radius*.28,0,PI*2);c.stroke();c.globalAlpha=1;
 if(!reduced){
  for(let i=0;i<24;i++){const angle=i*PI/12+wind,rad=radius*.7+Math.sin(i*2+wind*3)*8,dist=rad+23+(i%4)*7*energy;line(c,[[center+Math.cos(angle)*rad,y+Math.sin(angle)*rad],[center+Math.cos(angle)*dist,y+Math.sin(angle)*dist]],colors[i%2]!,1.5+(i%3)*.7);}
  // A short visible surge for each observed batch of accepted taps, not fake
  // damage. Bounded history; no DOM elements or unbounded particle allocations.
  for(const b of bursts){const age=time-b.at,p=clamp(age/500);if(age<0||p>=1)continue;const color=colors[b.seat]!,actor=d.actors[b.seat],from=actor.x/100*W+shift,travel=clamp(age/240);const px=from+(center-from)*travel,r0=13+p*(28+b.strength*7);c.globalAlpha=(1-p)*.68;c.strokeStyle=color;c.lineWidth=2+b.strength*.8;c.beginPath();c.ellipse(px,y,r0,r0*.63,wind,0,PI*2);c.stroke();
   for(let j=0;j<5;j++){const phi=j*PI*.4+wind,dist=r0+10;line(c,[[px+Math.cos(phi)*r0,y+Math.sin(phi)*r0],[px+Math.cos(phi)*dist,y+Math.sin(phi)*dist]],color,1.7);}
  }
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over';c.restore();
}
function winnerCrest(c:CanvasRenderingContext2D,d:ShinobiDuel,time:number,reduced:boolean){if(!d.end||d.winner===null)return;const a=d.actors[d.winner],color=a.fighter.palette[0],elapsed=clamp(time-d.time,0,1100),z=reduced?1:Math.min(1,elapsed/450),cx=a.x/100*W,y=GROUND-136,r=36+z*77;const g=c.createRadialGradient(cx,y,0,cx,y,r*2);g.addColorStop(0,'#efffff80');g.addColorStop(.4,color+'62');g.addColorStop(1,color+'00');c.save();c.fillStyle=g;c.fillRect(cx-r*2,y-r*2,r*4,r*4);c.lineWidth=2.5;c.strokeStyle=color;c.beginPath();c.ellipse(cx,y,r,r*.76,0,0,PI*2);c.stroke();c.beginPath();c.ellipse(cx,y,r*.82,r*.61,0,0,PI*2);c.stroke();for(let i=0;i<12;i++){const angle=i*PI/6,offset=reduced?0:elapsed*.037;const x=cx+Math.cos(angle)*(r+offset),yy=y+Math.sin(angle)*(r*.76+offset);line(c,[[x-3,yy],[x,yy-8],[x+3,yy],[x,yy+8],[x-3,yy]],color,2);}c.restore();}
export function createShinobiRenderer(canvas:HTMLCanvasElement){
 const c=canvas.getContext('2d');if(!c)throw Error('Arena canvas unavailable');const cache=new Map<string,HTMLCanvasElement>();let backdrop:HTMLCanvasElement|null=null,previous:HTMLCanvasElement|null=null,sceneKey='',switchAt=0,scale='',clashId=0,lastTaps:[number,number]=[0,0],bursts:Pulse[]=[],lastDuel:ShinobiDuel|null=null;
 const resize=()=>{const ratio=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));const cap=Math.min(1,Math.sqrt(650000/(w*h)));const width=Math.round(w*cap),height=Math.round(h*cap);if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}};const observer=new ResizeObserver(resize);observer.observe(canvas);resize();const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 return {resize,draw(d:ShinobiDuel,visualTime=d.time,presentationTaps?:readonly [number,number]){
  if(lastDuel!==d){lastDuel=d;clashId=0;lastTaps=[0,0];bursts=[];}
  const realm=realmFor(d.stage,d.clashSerial,d.phase);if(!backdrop||sceneKey!==realm.key){previous=backdrop;switchAt=visualTime;sceneKey=realm.key;backdrop=cache.get(sceneKey)??null;if(!backdrop){backdrop=document.createElement('canvas');backdrop.width=W;backdrop.height=H;const ctx=backdrop.getContext('2d');if(ctx)paintRealm(ctx,W,H,realm.realm,realm.variant);if(cache.size>=4){const oldest=cache.keys().next().value;if(oldest)cache.delete(oldest);}cache.set(sceneKey,backdrop);}canvas.dataset.arenaTheme=realm.realm.theme;canvas.dataset.cachedRealms=String(cache.size);}
  const taps=presentationTaps??d.clash?.taps??[0,0] as const;
  if(d.clash?.id!==clashId){clashId=d.clash?.id??0;lastTaps=[0,0];bursts=[];}
  if(d.clash){for(const seat of [0,1] as const){const n=taps[seat];if(n>lastTaps[seat]){bursts.push({seat,at:visualTime,strength:Math.min(3,n-lastTaps[seat])});lastTaps[seat]=n;}}bursts=bursts.filter(b=>visualTime-b.at<500).slice(-12);}else bursts=[];
  const pressure=d.clash?pressureFor(taps):0,shift=pressure*58;
  c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);c.drawImage(backdrop,0,0);
  if(previous&&!reduced.matches){const blend=clamp((visualTime-switchAt)/230);if(blend<1){c.globalAlpha=1-blend;c.drawImage(previous,0,0);c.globalAlpha=1;}else previous=null;}else previous=null;
  const [a,b]=d.actors;fighter(c,a,visualTime,reduced.matches,shift,pressure);fighter(c,b,visualTime,reduced.matches,shift,-pressure);
  if(d.clash)drawClash(c,d,reduced.matches,visualTime,taps,bursts,shift,pressure);for(const e of d.effects)fx(c,e,d,reduced.matches,visualTime);winnerCrest(c,d,visualTime,reduced.matches);
  c.setTransform(1,0,0,1,0,0);const next=(canvas.width/W).toFixed(2);if(next!==scale){scale=next;canvas.dataset.renderScale=next;}const p=pressure.toFixed(2),count=String(bursts.length);if(canvas.dataset.clashPressure!==p)canvas.dataset.clashPressure=p;if(canvas.dataset.surgeCount!==count)canvas.dataset.surgeCount=count;
 },dispose(){observer.disconnect();cache.clear();backdrop=null;previous=null;bursts=[];}};
}
