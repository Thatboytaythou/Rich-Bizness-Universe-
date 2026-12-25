import {gateAt,gateLine,terrainLine,HAVOC_TERRAIN_RUBBLE_RADIUS,type TerrainProp,type HavocGates,type GateDir,type Gate,type FloorImpact} from './samurai-havoc-gates';

const PI=Math.PI,TAU=2*PI;
const stone=['#4c5674','#7693a6','#9fc0c6','#38475d','#ba9d7f'] as const;
// Deterministic ballistic shards, reconstructed from the authoritative
// damage timestamp. No particle objects or random state are allocated.
function paintShards(c:CanvasRenderingContext2D,x:number,floor:number,dir:GateDir,gate:Gate,t:number,reduced:boolean){
 const age=t-gate.hitAt;if(reduced||gate.hitAt<0||age<0||age>=700)return;
 const broken=!gate.integrity,n=broken?19:7,seconds=age/1000;
 c.save();c.translate(x,floor);
 for(let i=0;i<n;i++){
  const start=broken?-(6+(i*17)%63):-33+(i%3-1)*5;
  const vx=(i%2?dir:-dir)*(14+i%5*11),vy=-(22+i%6*15);
  const px=vx*seconds,py=Math.min(-2,start+vy*seconds+125*seconds*seconds);
  const size=broken?2+i%4:1.4+i%3;
  c.save();c.translate(px,py);c.rotate((i%2?1:-1)*seconds*(4+i%4));
  c.globalAlpha=(1-age/700)*.94;c.fillStyle=stone[i%stone.length]!;
  c.beginPath();c.moveTo(-size,-size*.4);c.lineTo(size*.6,-size);c.lineTo(size,size*.5);c.lineTo(-size*.6,size*.8);c.closePath();c.fill();
  c.strokeStyle='#dbf4ef';c.lineWidth=.5;c.beginPath();c.moveTo(-size,-size*.4);c.lineTo(size*.6,-size);c.stroke();c.restore();
 }
 if(broken){
  c.globalAlpha=(1-age/700)*.32;c.fillStyle='#c0b1a6';
  for(let i=0;i<5;i++){const r=6+seconds*12+i%2*3;c.beginPath();c.ellipse((i-2)*seconds*25,-2-seconds*(11+i%3*5),r,r*.53,0,0,TAU);c.fill();}
  c.globalAlpha=(1-age/700)*.75;c.strokeStyle='#f7ddbd';c.lineWidth=1.25;c.beginPath();c.ellipse(0,0,8+seconds*52,3+seconds*7,0,0,TAU);c.stroke();
 }
 c.restore();
}
function paintGate(c:CanvasRenderingContext2D,x:number,floor:number,gate:Gate,t:number,reduced:boolean){
 const age=t-gate.hitAt,glow=gate.hitAt>=0&&age>=0&&age<240;
 c.save();c.translate(x,floor);
 const rect=(l:number,y:number,w:number,h:number,ink:string)=>{c.fillStyle=ink;c.fillRect(l,y,w,h);};
 if(gate.integrity){
  // Carved, plated stone lantern column. Three cap tiers, facet lighting,
  // stone joints and a visible core that fractures as integrity changes.
  rect(-10,-3,20,3,'#101927');rect(-8,-8,16,5,'#59697d');rect(-7,-11,14,3,'#8493a0');
  rect(-6,-66,12,55,'#27364c');rect(-4,-65,6,54,'#657f99');rect(-2,-65,4,54,gate.integrity===2?'#3d5375':'#7c5359');
  rect(4,-65,1.5,54,'#a8c5c8');rect(-5,-65,1,54,'#a9b4b8');
  for(let i=1;i<5;i++){rect(-5,-66+i*10,10,1,'#29384b');rect(-4,-65+i*10,8,.6,'#b4c5c480');}
  rect(-8,-69,16,3,'#d4ae83');rect(-9,-73,18,3,'#52647b');rect(-6,-76,12,3,'#bc9d7b');rect(-4,-79,8,3,'#ead2a1');
  rect(-1,-63,2,49,glow?'#fff1bd':gate.integrity===2?'#97d9d5':'#e6a582');
  if(gate.integrity===1){
   c.strokeStyle='#111827';c.lineWidth=2;c.beginPath();c.moveTo(-5,-57);c.lineTo(1,-45);c.lineTo(-3,-39);c.lineTo(5,-29);c.lineTo(-1,-20);c.stroke();
   c.lineWidth=1;c.strokeStyle=glow?'#fff4c2':'#e4b59d';c.beginPath();c.moveTo(-4,-57);c.lineTo(2,-45);c.lineTo(-2,-39);c.lineTo(5,-30);c.stroke();
  }
 }else{
  // Persistent rubble, not a disappearing prop. The low debris is
  // passable: the real bounds already expand after the gate shatters.
  rect(-10,-2,20,2,'#111b2b');rect(-6,-7,12,5,'#33475c');
  for(let i=0;i<7;i++){
   const px=-14+i*4,py=-2-(i*11)%5,h=3+i%4;
   c.fillStyle=stone[i%stone.length]!;c.beginPath();c.moveTo(px-2,py+1);c.lineTo(px,py-h);c.lineTo(px+4,py-h*.45);c.lineTo(px+3,py+1);c.closePath();c.fill();
  }
 }
 c.restore();
}
function paintFloorFracture(c:CanvasRenderingContext2D,mark:FloorImpact,floor:number,t:number,reduced:boolean){
 const age=t-mark.at,force=mark.force;
 c.save();c.translate(mark.x,floor+3);
 c.fillStyle='#101a2ab0';c.beginPath();c.ellipse(0,0,12*force,4.2*force,0,0,TAU);c.fill();
 for(let i=0;i<7;i++){
  const angle=i*2.39996,dx=Math.cos(angle)*force,dy=Math.sin(angle)*force*.30;
  const reach=14+i%4*4;
  c.lineWidth=1.8;c.strokeStyle='#152337';c.beginPath();c.moveTo(0,0);c.lineTo(dx*5,dy*5);c.lineTo(dx*11+dy*2,dy*9-1);c.lineTo(dx*reach,dy*reach);c.stroke();
  c.lineWidth=.75;c.strokeStyle='#9eb7c38a';c.beginPath();c.moveTo(dx*5,dy*5+1);c.lineTo(dx*11+dy*2,dy*9);c.lineTo(dx*reach,dy*reach+1);c.stroke();
 }
 if(!reduced&&age>=0&&age<510){
  const p=age/510;c.globalAlpha=(1-p)*.74;c.strokeStyle='#f9dfb7';c.lineWidth=1.3;
  c.beginPath();c.ellipse(0,0,force*(11+Math.sqrt(p)*25),force*(3+p*4),0,0,TAU);c.stroke();
  for(let i=0;i<7;i++){const dx=(i-3)*(2+p*5),dy=-Math.sin(p*PI)*(4+i%3*3),r=(1+p*3)*force;c.globalAlpha=(1-p)*.28;c.fillStyle='#c5b6a9';c.beginPath();c.ellipse(dx,dy,r,r*.70,0,0,TAU);c.fill();}
 }
 c.restore();
}

// Smaller mid-arena "rift conduits": foreground stone lanterns, which
// fracture from actual combat contact and leave passable rough ground.
// All geometry is fixed, no random or accumulated sprite state.
function paintTerrainGeometry(c:CanvasRenderingContext2D,x:number,floor:number,prop:TerrainProp,side:0|1,flash:boolean){
 const glow=side===0?'#a9f6d7':'#ffd19a',core=side===0?'#7ac8b8':'#d99570';
 const edge=side===0?'#78aba9':'#ba8b77';
 c.save();c.translate(x,floor);
 const rect=(l:number,y:number,w:number,h:number,ink:string)=>{c.fillStyle=ink;c.fillRect(l,y,w,h)};
 const poly=(ink:string,pts:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill()};
 if(prop.integrity){
  // Diamond lantern, bronze foundation, engraved stone and a glowing core.
  c.globalAlpha=.48;c.fillStyle='#0a1725';c.beginPath();c.ellipse(0,1,13,4,0,0,TAU);c.fill();c.globalAlpha=1;
  rect(-11,-3,22,3,'#263344');rect(-9,-6,18,3,'#a49b91');rect(-7,-9,14,3,'#526678');
  rect(-4,-36,8,27,'#364759');rect(-4,-36,2,27,'#78929b');rect(2,-36,1,27,edge);
  rect(-1.5,-35,3,24,prop.integrity===1?'#987566':core);
  for(let j=0;j<3;j++){rect(-4,-31+j*7,8,1,'#243747');rect(-2,-30+j*7,4,.5,'#dfd1b480')}
  rect(-6,-39,12,3,'#ac9781');
  poly('#152b38',[-9,-44,0,-52,9,-44,7,-36,-7,-36]);
  poly(edge,[-9,-44,0,-52,-1,-47,-5,-42,-7,-36]);
  poly('#5a7985',[0,-50,8,-44,6,-37,4,-42]);
  poly(flash?'#fff7da':glow,[-4,-44,0,-48,4,-44,3,-39,-3,-39]);
  rect(-1,-39,2,2,'#f7eaca');rect(-7,-36,14,2,'#ba9f87');
  if(prop.integrity===1){
   c.strokeStyle='#15222e';c.lineWidth=2;c.beginPath();c.moveTo(-7,-43);c.lineTo(-1,-33);c.lineTo(-4,-29);c.lineTo(3,-23);c.lineTo(-2,-15);c.stroke();
   c.strokeStyle=flash?'#fff0bd':'#ddbea0';c.lineWidth=.9;c.beginPath();c.moveTo(-6,-43);c.lineTo(0,-33);c.lineTo(-3,-29);c.lineTo(4,-23);c.lineTo(-1,-15);c.stroke();
  }
 }else{
  const r=HAVOC_TERRAIN_RUBBLE_RADIUS;
  // Ground mark explicitly matches the physical rough-ground radius. Broken
  // lantern and scattered shards stay on the stage for the whole round.
  c.fillStyle='#302a31c7';c.beginPath();c.ellipse(0,1,r,6,0,0,TAU);c.fill();
  c.strokeStyle='#d8a77b9c';c.lineWidth=.7;c.beginPath();c.ellipse(0,1,r,6,0,0,TAU);c.stroke();
  for(let j=0;j<8;j++){
   const px=-r+3+j*6,py=1+Math.sin(j*4)*3;
   c.fillStyle='#ddaf7c9b';c.fillRect(px,py,1.5,.8);
  }
  rect(-10,-3,20,3,'#243344');rect(-7,-7,14,4,'#596f7a');
  for(let j=0;j<8;j++){
   const px=-18+j*5,h=2+j%4*2,py=-1-j%3*2;
   poly(j%2?stone[j%stone.length]!:edge,[px-3,py,px-1,py-h,px+3,py-h*.65,px+4,py+1]);
   c.strokeStyle='#bcac91';c.lineWidth=.5;c.beginPath();c.moveTo(px-1,py-h);c.lineTo(px+3,py-h*.65);c.stroke();
  }
  c.save();c.translate(side===0?-12:12,-3);c.rotate(side===0?-.65:.65);
  poly('#152936',[-6,0,-7,-7,0,-12,7,-7,6,0]);poly(core,[-4,-6,0,-9,4,-6,2,-2,-2,-2]);c.restore();
 }
 c.restore();
}
// Cache the six persistent silhouettes (two props × three integrity levels)
// plus two cracked hit-highlight variants. Fixed 64×68, 2x raster.
const terrainCache=new Map<string,HTMLCanvasElement>();
function paintTerrainProp(c:CanvasRenderingContext2D,x:number,floor:number,prop:TerrainProp,side:0|1,t:number,reduced:boolean){
 const age=t-prop.hitAt,flash=!reduced&&prop.integrity===1&&age>=0&&age<160,glow=side===0?'#a9f6d7':'#ffd19a';
 const key=side+':'+prop.integrity+':'+Number(flash);
 let texture=terrainCache.get(key);
 if(!texture&&typeof document!=='undefined'){
  const surface=document.createElement('canvas');surface.width=128;surface.height=136;
  const g=surface.getContext('2d');
  if(g){g.scale(2,2);paintTerrainGeometry(g,32,58,prop,side,flash);terrainCache.set(key,surface);texture=surface;}
 }
 if(texture)c.drawImage(texture,x-32,floor-58,64,68);
 else paintTerrainGeometry(c,x,floor,prop,side,flash);
 const poly=(ink:string,pts:number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill()};
 // Ballistic break is driven strictly by the resolver-assigned timestamp.
 // The reduced-motion path keeps all persistent break geometry.
 if(reduced||prop.integrity===2||age<0||age>=600)return;
 const broken=prop.integrity===0,n=broken?13:5,p=age/600,sec=age/1000;
 c.save();c.translate(x,floor);
 if(broken){
  c.globalAlpha=(1-p)*.45;c.strokeStyle=glow;c.lineWidth=1.2;
  c.beginPath();c.ellipse(0,1,5+p*46,2+p*5,0,0,TAU);c.stroke();
  c.globalAlpha=(1-p)*.26;c.fillStyle='#d1b5a3';
  for(let i=0;i<4;i++){const r=5+p*9+i%2*3;c.beginPath();c.ellipse((i-1.5)*p*20,-p*(5+i*3),r,r*.5,0,0,TAU);c.fill()}
 }
 for(let i=0;i<n;i++){
  const px=(i%2===0?-1:1)*(16+i%5*8)*sec,py=Math.min(-1,-(broken?(7+i*17%41):34)+(i%3-2)*13*sec+125*sec*sec),size=broken?1.4+i%3:1.1+i%2;
  c.save();c.translate(px,py);c.rotate(sec*(i%2?-6:5));c.globalAlpha=(1-p)*.88;
  poly(i%4===0?glow:stone[i%stone.length]!,[-size,0,size*.2,-size,size,size*.8,-size*.5,size]);c.restore();
 }
 c.restore();
}

export function paintArenaDestruction(c:CanvasRenderingContext2D,gates:HavocGates,width:number,floor:number,t:number,reduced:boolean,left=-Infinity,right=Infinity,propsOnly=false){
 if(!propsOnly)for(const mark of gates.floor)paintFloorFracture(c,mark,floor,t,reduced);
 for(const side of [0,1] as const){
  const x=terrainLine(side,width);
  if(x+76>=left&&x-76<=right)paintTerrainProp(c,x,floor,gates.props[side],side,t,reduced);
 }
 if(!propsOnly)for(const dir of [-1,1] as const){
  const gate=gateAt(gates,dir),x=gateLine(dir,width);
  // Skip only geometry wholly outside the camera. Shards may move into view.
  if(x+17>=left&&x-17<=right)paintGate(c,x,floor,gate,t,reduced);
  if(x+100>=left&&x-100<=right)paintShards(c,x,floor,dir,gate,t,reduced);
 }
}
