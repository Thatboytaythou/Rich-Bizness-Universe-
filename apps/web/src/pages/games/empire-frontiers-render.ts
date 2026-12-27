import {FW,FH,FN,UNITS,STRUCTURES,coord,index,unitPosition,around,type Frontier,type Squad,type Structure,type Team} from './empire-frontiers-engine';
const images=new Map<Structure,HTMLImageElement>();const unitImages=new Map<string,HTMLImageElement>();const tintedUnits=new Map<string,HTMLCanvasElement>();
const names=Object.keys(STRUCTURES) as Structure[];
const colors=['#f1ce80','#fd8770','#91c9f5'];
const teamCloth=['#329e73','#b95745','#437eac'];
const terrainColor={grass:'#58754d',forest:'#416447',ore:'#69766a',river:'#267681',bridge:'#72684a',hill:'#73765b',berries:'#667b4d'};
const dirt=['#60774d','#59734b','#617b51','#53704b','#627952'];
const lit=(c:CanvasRenderingContext2D,x:number,y:number,r:number,color:string)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();};
const line=(c:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number,color:string,w=1)=>{c.strokeStyle=color;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();};
const ell=(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
export type Camera={x:number;y:number;zoom:number};
export const defaultCamera=(s:Frontier):Camera=>({...coord(s.capitals[0]!),zoom:1});
export function project(x:number,y:number,w:number,h:number,camera:Camera){
 const tw=82*camera.zoom,th=43*camera.zoom;return {x:w/2+(x-camera.x-(y-camera.y))*tw/2,y:h/2+(x-camera.x+y-camera.y)*th/2};
}
export function unproject(px:number,py:number,w:number,h:number,camera:Camera){
 const dx=(px-w/2)/(82*camera.zoom/2),dy=(py-h/2)/(43*camera.zoom/2);const x=Math.round(camera.x+(dx+dy)/2),y=Math.round(camera.y+(dy-dx)/2);return x>=0&&x<FW&&y>=0&&y<FH?index(x,y):-1;
}
export function loadFrontierArt(onReady:()=>void){for(const name of names){if(images.has(name))continue;const im=new Image();im.decoding='async';im.onload=onReady;im.src='/images/games/empire-frontiers/'+name+'.webp';images.set(name,im);}for(const kind of Object.keys(UNITS))for(let pose=0;pose<2;pose++){const key=kind+'-'+pose;if(unitImages.has(key))continue;const im=new Image();im.decoding='async';im.onload=()=>{for(const team of [1,2] as const){const cv=document.createElement('canvas');cv.width=cv.height=160;const q=cv.getContext('2d');if(!q)continue;q.drawImage(im,0,0,160,160);const pixels=q.getImageData(0,0,160,160);for(let i=0;i<pixels.data.length;i+=4){const r=pixels.data[i]!,g=pixels.data[i+1]!,b=pixels.data[i+2]!;if(g>r*1.14&&b>r*1.04){pixels.data[i]=team===1?Math.min(255,g*1.16):r*.85;pixels.data[i+1]=team===1?r*.87:b*.94;pixels.data[i+2]=team===1?r*.8:Math.min(255,g*1.18);}}q.putImageData(pixels,0,0);tintedUnits.set(key+'-'+team,cv);}onReady();};im.src='/images/games/empire-frontiers/unit-'+key+'.webp';unitImages.set(key,im);}}
export const unitArtCount=()=>[...unitImages.values()].filter(im=>im.complete&&im.naturalWidth>0).length;
export const artCount=()=>[...images.values()].filter(im=>im.complete&&im.naturalWidth>0).length;
function diamond(c:CanvasRenderingContext2D,x:number,y:number,tw:number,th:number,fill:string,stroke?:string){c.beginPath();c.moveTo(x,y-th/2);c.lineTo(x+tw/2,y);c.lineTo(x,y+th/2);c.lineTo(x-tw/2,y);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}}
function tree(c:CanvasRenderingContext2D,x:number,y:number,s:number,i:number){ell(c,x+3*s,y+2*s,9*s,4*s,'#17312565');c.fillStyle='#5d4931';c.fillRect(x-1.4*s,y-11*s,3*s,13*s);for(let j=0;j<3;j++){const cy=y-(8+j*8)*s,r=(9-j*1.8)*s;const g=c.createLinearGradient(x-r,cy,x+r,cy);g.addColorStop(0,'#8ca16c');g.addColorStop(.4,i%2?'#527449':'#496d49');g.addColorStop(1,'#234b36');c.fillStyle=g;c.beginPath();c.moveTo(x,cy-r);c.lineTo(x+r,cy+r*.5);c.lineTo(x,y+r*.25-j*s);c.lineTo(x-r,cy+r*.5);c.closePath();c.fill();}}
function terrainTile(c:CanvasRenderingContext2D,s:Frontier,i:number,p:{x:number;y:number},tw:number,th:number,time:number){
 const t=s.tiles[i]!,z=tw/82;
 const shade=t.terrain==='grass'?dirt[(i*7)%dirt.length]!:terrainColor[t.terrain];
 diamond(c,p.x,p.y,tw+.4,th+.4,shade,'#344d3b27');
 // World geometry is terrain-based and deterministic; river and crossing are real path boundaries.
 if(t.terrain==='river'){c.save();c.globalAlpha=.55;for(let j=0;j<3;j++){const flow=(time*.35+j*.3+i*.1)%1;line(c,p.x-tw*.27+flow*tw*.12,p.y-th*.2+j*th*.12,p.x+tw*.17+flow*tw*.12,p.y-th*.09+j*th*.12,'#8cd5d2',.8*z);}c.restore();}
 if(t.terrain==='bridge'){line(c,p.x-tw*.48,p.y,p.x+tw*.48,p.y,'#4a3d2b',th*.34);line(c,p.x-tw*.43,p.y,p.x+tw*.43,p.y,'#c7a875',th*.23);for(let j=-3;j<=3;j++)line(c,p.x+j*tw*.1,p.y-th*.12,p.x+j*tw*.1,p.y+th*.12,'#74593a',.75*z);}
 if(t.terrain==='hill'){diamond(c,p.x,p.y-2*z,tw*.72,th*.64,'#889279');line(c,p.x-tw*.2,p.y,p.x,p.y-th*.25,'#b2b79a',1.2*z);}
 if(t.terrain==='berries'&&t.deposit>0){for(let k=0;k<5;k++){const a=k*Math.PI*2/5;const x=p.x+Math.cos(a)*tw*.18,y=p.y+Math.sin(a)*th*.22;ell(c,x,y,5*z,3*z,'#304e31');lit(c,x+2*z,y-2*z,1.5*z,'#d69c65');}}
 if(t.terrain==='ore'&&t.deposit>0){for(let k=0;k<4;k++){const x=p.x+(k-1.5)*tw*.12,y=p.y+Math.sin(k)*th*.16;ell(c,x,y,6*z,3*z,'#35443e');c.fillStyle=k%2?'#a7b9ab':'#79acb6';c.beginPath();c.moveTo(x-5*z,y);c.lineTo(x-3*z,y-8*z);c.lineTo(x+2*z,y-12*z);c.lineTo(x+6*z,y-2*z);c.lineTo(x,y+3*z);c.fill();line(c,x-3*z,y-8*z,x+2*z,y-12*z,'#c8ece1',1*z);}}
 if(t.owner>=0){diamond(c,p.x,p.y,tw*.965,th*.96,'#00000000',colors[t.owner]+'80');}
}
function building(c:CanvasRenderingContext2D,s:Frontier,i:number,x:number,y:number,z:number,phase:number){
 const t=s.tiles[i]!,kind=t.building;if(!kind)return;
 if(!t.hp){c.fillStyle='#575b50';for(let j=0;j<7;j++){const px=x+(j-3)*5*z,py=y+Math.sin(j)*4*z;c.fillRect(px,py,5*z,4*z);}return;}
 const image=images.get(kind),scale=(kind==='hq'?1.16:1)*(1+(t.level-1)*.1),size=85*z*scale;
 ell(c,x,y+4*z,26*z*scale,9*z*scale,'#18271f88');
 const buildingNow=t.buildUntil>s.tick;
 if(image?.complete&&image.naturalWidth>0){
  const w=size,h=size*image.naturalHeight/image.naturalWidth;c.save();if(buildingNow)c.globalAlpha=.65;
  c.drawImage(image,x-w/2,y-h*.82,w,h);c.restore();
 }else{
  c.fillStyle='#9a9373';c.fillRect(x-16*z,y-25*z,32*z,29*z);diamond(c,x,y-24*z,42*z,22*z,'#53775d','#c3b785');
  c.fillStyle='#475e49';c.fillRect(x-4*z,y-12*z,8*z,15*z);
 }
 if(t.owner>=0){const team=t.owner as Team;line(c,x+19*z,y-18*z,x+19*z,y-39*z,'#d3c28d',1.1*z);c.fillStyle=teamCloth[team]!;c.beginPath();c.moveTo(x+19*z,y-39*z);c.lineTo(x+33*z+Math.sin(phase*4+i)*2*z,y-36*z);c.lineTo(x+19*z,y-30*z);c.fill();}
 if(buildingNow){const progress=1-Math.min(1,(t.buildUntil-s.tick)/(STRUCTURES[kind].seconds*10||24));for(let j=0;j<3;j++){line(c,x-22*z,y-j*9*z,x+22*z,y-j*9*z,'#d6ba7a',1.2*z);}line(c,x-22*z,y,x-22*z,y-24*z,'#a68c58',2*z);line(c,x+22*z,y,x+22*z,y-24*z,'#a68c58',2*z);c.fillStyle='#263528';c.fillRect(x-22*z,y+6*z,44*z,3*z);c.fillStyle='#e9cd8b';c.fillRect(x-22*z,y+6*z,44*z*progress,3*z);}
 if(t.hp<t.maxHp&&!buildingNow){c.fillStyle='#1c2521';c.fillRect(x-20*z,y+7*z,40*z,3*z);c.fillStyle=t.owner===0?'#91d4a2':'#f4a277';c.fillRect(x-20*z,y+7*z,40*z*t.hp/t.maxHp,3*z);}
}
function soldier(c:CanvasRenderingContext2D,x:number,y:number,z:number,u:Squad,time:number,k:number,tick:number){
 const moving=u.next>=0,phase=time*(moving?10:3)+k*1.4,step=moving?Math.sin(phase)*2:Math.sin(phase)*.3,team=u.team,col=teamCloth[team]!,scale=z*1.25;
 const pose=moving?Math.floor(time*7+k)%2:tick-u.strikeTick<3?1:0,im=unitImages.get(u.kind+'-'+pose);if(im?.complete&&im.naturalWidth>0){const size=(u.kind==='cavalry'?35:u.kind==='siege'?38:29)*z;ell(c,x,y,5.5*z,2.8*z,colors[team]+'7a');c.save();c.drawImage(tintedUnits.get(u.kind+'-'+pose+'-'+team)??im,x-size/2,y-size*.8,size,size);c.restore();return;}
 c.save();c.translate(x,y);c.scale(scale,scale);ell(c,0,1.3,4.5,2,'#18271f99');
 if(u.kind==='siege'){
  ell(c,-4,0,3,2.8,'#302b23');ell(c,4,0,3,2.8,'#302b23');c.fillStyle='#896b42';c.fillRect(-7,-6,14,5);line(c,-3,-6,5,-13,'#cdb283',2.5);lit(c,5,-13,2.2,'#aaa89a');line(c,-2,-7,-6,-11,'#6e5f41',1.5);
 }else{
  if(u.kind==='cavalry'){ell(c,-1,-3,6.3,3.5,'#8e6648');ell(c,4.5,-6,2.6,3.1,'#bd9460');line(c,-4,-2,-4+step,2,'#3c2d24',1.6);line(c,3,-2,3-step,2,'#3c2d24',1.6);c.translate(0,-5);}
  else{line(c,-1.8,-3,-2+step,0,'#253332',1.5);line(c,1.8,-3,2-step,0,'#253332',1.5);}
  const coat=u.kind==='worker'?'#9c855d':col;c.fillStyle=coat;c.beginPath();c.moveTo(-2.4,-9);c.lineTo(2.4,-9);c.lineTo(3.6,-3);c.lineTo(-3.5,-3);c.fill();line(c,-2.5,-7,2.5,-7,'#d1c8a4',.8);ell(c,0,-11,2.2,2.4,'#dcb598');c.fillStyle=u.kind==='worker'?'#a88f63':'#c0c9c3';c.beginPath();c.arc(0,-11.5,2.6,Math.PI,0);c.fill();
  if(u.kind==='archer'){c.strokeStyle='#b6945d';c.lineWidth=1.2;c.beginPath();c.arc(3,-6,4,-Math.PI/2,Math.PI/2);c.stroke();line(c,3,-10,3,-2,'#d5c9a5',.6);}
  else if(u.kind==='worker'){line(c,3,-7,6,-3,'#ba9767',1.4);line(c,4,-3,7,-3,'#c1c6b0',1.4);}
  else{ell(c,-3,-6,2.3,3.2,'#627d69');line(c,3,-7,5,-12,'#e0e4d2',1.1);line(c,3,-7,3,-6,'#c7a96e',1.8);}
 }
 c.restore();
}
export function drawFrontier(c:CanvasRenderingContext2D,s:Frontier,w:number,h:number,camera:Camera,selectedTile:number,time:number){
 const z=camera.zoom,tw=82*z,th=43*z;
 const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#203a38');bg.addColorStop(1,'#17291f');c.fillStyle=bg;c.fillRect(0,0,w,h);
 // Non-playable wooded perimeter extends the scenery beyond the map, without expanding buildable ground.
 for(let iy=-3;iy<FH+3;iy++)for(let ix=-3;ix<FW+3;ix++){if(ix>=0&&ix<FW&&iy>=0&&iy<FH)continue;const p=project(ix,iy,w,h,camera);if(p.x<-tw||p.x>w+tw||p.y<-th*2||p.y>h+th*2)continue;const water=ix===7;diamond(c,p.x,p.y,tw+.5,th+.5,water?'#286977':'#354c38','#273e3260');if(!water&&Math.abs(ix*7+iy*13)%5===0)tree(c,p.x,p.y,z*.72,ix+iy);}
 const points=Array.from({length:FN},(_,i)=>{const v=coord(i);return project(v.x,v.y,w,h,camera);});
 const existing=points.map((p,i)=>({p,i})).filter(({p})=>p.x>-tw&&p.x<w+tw&&p.y>-th*3&&p.y<h+th*3).sort((a,b)=>a.p.y-b.p.y||a.p.x-b.p.x);
 for(const {p,i} of existing)terrainTile(c,s,i,p,tw,th,time);
 for(const {p,i} of existing){
  const t=s.tiles[i]!;if(t.owner<0)continue;
  for(const j of around(i)){if(j<i||s.tiles[j]?.owner!==t.owner||!s.tiles[j]?.building&&!t.building)continue;const other=points[j]!;line(c,p.x,p.y,other.x,other.y,'#394a3690',7*z);line(c,p.x,p.y,other.x,other.y,'#b8a87a70',4*z);}
 }
 // Paint in depth order: structures, resource forestry and actual independently positioned squads.
 const entities:{y:number;draw:()=>void}[]=[];
 for(const {p,i} of existing){const t=s.tiles[i]!;if(t.terrain==='forest'&&t.deposit>0)entities.push({y:p.y,draw:()=>{tree(c,p.x-tw*.14,p.y-th*.02,z*.9,i);tree(c,p.x+tw*.11,p.y-th*.11,z*.87,i+1);tree(c,p.x,p.y+th*.19,z,i+2);}});if(t.building&&s.revealed[i])entities.push({y:p.y,draw:()=>building(c,s,i,p.x,p.y,z,time)});}
 for(const u of s.squads){const pos=unitPosition(u),p=project(pos.x,pos.y,w,h,camera);p.x+=((u.id%3)-1)*4*z;p.y+=(u.id%2)*3*z;if(p.x<-30||p.x>w+30||p.y<-30||p.y>h+30||u.team!==0&&!s.revealed[u.tile])continue;
  entities.push({y:p.y+4,draw:()=>{const chosen=s.selected.includes(u.id)&&u.team===0;if(chosen){ell(c,p.x,p.y+3*z,12*z,6*z,'#f3d97855');c.strokeStyle='#ffe7a6';c.lineWidth=1.5;c.beginPath();c.ellipse(p.x,p.y+3*z,11*z,5*z,0,0,Math.PI*2);c.stroke();}
   for(let k=0;k<Math.min(u.count,5);k++)soldier(c,p.x+(k%3-1)*9*z,p.y+Math.floor(k/3)*6*z,z,u,time,k,s.tick);
   const fill=colors[u.team]!;c.fillStyle='#182920';c.fillRect(p.x-11*z,p.y-17*z,22*z,2.7*z);c.fillStyle=fill;c.fillRect(p.x-11*z,p.y-17*z,22*z*Math.min(1,u.hp/(u.count*UNITS[u.kind].hp)),2.7*z);
   if(u.team===0&&chosen&&u.path.length){const next=[u.next,...u.path].filter(v=>v>=0).map(i=>points[i]!);let last=p;for(const to of next){line(c,last.x,last.y,to.x,to.y,'#ead18c8f',1.6*z);last=to;}}
   if(u.strikeTile>=0&&s.tick-u.strikeTick<4){const to=points[u.strikeTile]!,f=(s.tick-u.strikeTick)/4;const xy={x:p.x+(to.x-p.x)*f,y:p.y-9*z+(to.y-p.y)*f};if(u.kind==='archer'||u.kind==='siege'){line(c,xy.x,xy.y-16*z*Math.sin(f*Math.PI),xy.x-6*z,xy.y-13*z*Math.sin(f*Math.PI),'#f1d483',u.kind==='siege'?2.4*z:1.3*z);}else{for(let j=0;j<4;j++){const a=j*Math.PI/2+f;line(c,to.x+Math.cos(a)*f*10*z,to.y+Math.sin(a)*f*6*z,to.x+Math.cos(a)*(f*10+4)*z,to.y+Math.sin(a)*(f*6+4)*z,'#ffdf9c',1.2*z);}}}
  }});
 }
 entities.sort((a,b)=>a.y-b.y);for(const e of entities)e.draw();
 for(const {p,i} of existing){if(!s.revealed[i])diamond(c,p.x,p.y,tw+.7,th+.7,'#15271d94');if(i===selectedTile){c.lineWidth=2*z;diamond(c,p.x,p.y,tw*.98,th*.98,'#e5cf6020','#ffe2a0');}}
}
