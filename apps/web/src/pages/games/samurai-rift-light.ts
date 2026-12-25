import type {FighterView} from './samurai-pixel-fighter';
import type {StageImpact} from './samurai-fight-fx';
import {disciplines,type DisciplineFx} from './samurai-disciplines';
import {paintCachedGlow} from './samurai-fx-cache';
import {palettes} from './samurai-pixel-roster';

// Coordinates are arena units. Keep these effects independent of the hit clock.
const TAU=2*Math.PI;
const skies=['#ffb471','#97f6ff','#fc93d9'];
const depths=['#8c373d','#176489','#781a66'];
const centers=[242,194,152];
export function moonX(map:number){return centers[map]??194}
export function carveSky(c:CanvasRenderingContext2D,map:number){
 const x=moonX(map),y=46,light=skies[map]??skies[0]!,deep=depths[map]??depths[0]!;
 c.save();c.translate(x,y);
 const haze=c.createRadialGradient(0,0,20,0,0,101);
 haze.addColorStop(0,light+'91');haze.addColorStop(.36,deep+'8f');haze.addColorStop(1,deep+'00');
 c.fillStyle=haze;c.fillRect(-102,-102,204,204);
 for(let i=0;i<260;i++){
  const a=i*2.399963,r=33+(i*37%139);
  c.fillStyle=i%5?light+'71':'#fff6cb';
  if(i%11===0){
   const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
   c.fillStyle=light+'9c';c.fillRect(dx-.2,dy-2,.4,4);c.fillRect(dx-2,dy-.2,4,.4);
  }
  c.fillRect(Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r),1,1);
 }
 // Carved lunar disc, scanline strata, dark crescent and a bright limb.
 const disc=c.createLinearGradient(0,-29,0,29);
 disc.addColorStop(0,'#fffce6');disc.addColorStop(.52,light);disc.addColorStop(1,deep);
 for(let j=-29;j<=29;j++){
  const w=Math.round(Math.sqrt(29*29-j*j));
  c.fillStyle=disc;c.fillRect(-w,j,2*w,1);
  if(map===1||map===2){
   const off=map===1?6:-8,dy=j+6;
   if(Math.abs(dy)<27){
    const chord=Math.round(Math.sqrt(27*27-dy*dy)),left=Math.max(-w,off-chord);
    c.fillStyle=map===1?'#17324f':'#371535';
    c.fillRect(left,j,Math.max(0,Math.min(w,off+chord)-left),1);
   }
  }
  if(j%6===0&&j>0){c.fillStyle=light+'50';c.fillRect(-w,j,w*2,1)}
 }
 // Intricate inner rim and fine fractures on the eclipsed face.
 c.save();c.beginPath();c.arc(0,0,28.8,0,TAU);c.clip();
 for(let i=0;i<420;i++){
  const a=i*2.399963,r=Math.sqrt((i*29%421)/421)*29;
  const dx=r*Math.cos(a),dy=r*Math.sin(a);
  c.fillStyle=i%2?light+'26':deep+'58';
  c.fillRect(dx,dy,.4+(i%7)*.43,.35+i%3*.2);
 }
 c.restore();
 c.strokeStyle=light;c.lineWidth=.58;
 c.beginPath();c.arc(0,0,29,.16,TAU);c.stroke();
 for(const r of [32,39,40]){
  c.strokeStyle=light+(r===32?'a0':'48');c.lineWidth=.6;
  c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
 }
 for(let i=0;i<36;i++){
  const a=i*TAU/36,r=i%3?38:35;
  c.strokeStyle=light+'bc';c.beginPath();c.moveTo(Math.cos(a)*r,Math.sin(a)*r);c.lineTo(Math.cos(a)*41,Math.sin(a)*41);c.stroke();
 }
 for(let i=0;i<25;i++){
  const dx=i*73%225-112,dy=i*13%50-9;
  c.fillStyle=i%3?deep+'91':light+'59';c.fillRect(dx,dy,7+i*11%40,1+i%2);
 }
 c.restore();
}

// Cached roof silhouettes with a stair-stepped eave and backlit lattice windows.
export function citadel(c:CanvasRenderingContext2D,map:number){
 const light=skies[map]??skies[0]!,deep=depths[map]??depths[0]!;
 for(const [x,base,n] of [[36,117,4],[136,116,4],[248,115,3],[326,115,5]] as const){
  const top=base-13*n;
  c.fillStyle='#101934';c.fillRect(x-1,top-18,2,18);c.fillRect(x-3,top-11,6,2);
  c.fillStyle='#ffe2a2';c.fillRect(x-1,top-19,2,3);
  for(let k=0;k<n;k++){
   const y=base-k*13-12,w=13+(n-k)*3;
   c.fillStyle='#121832';c.fillRect(x-w+7,y+2,w*2-14,14);
   for(let j=8;j<w*2-8;j+=4){
    c.fillStyle=(j+k*3)%7<3?'#ffbd78':deep;
    c.fillRect(x-w+j,y+6,2,4);
   }
   for(let j=-w;j<=w;j++){
    const d=Math.abs(j)/w,v=y+Math.floor(7*d**.7)-Math.max(0,Math.abs(j)-w+4);
    c.fillStyle='#0b1327';c.fillRect(x+j,v,1,3);
    c.fillStyle=j%3?light+'8a':light;c.fillRect(x+j,v,1,1);
   }
   c.fillStyle=light;c.fillRect(x-w,y+5,1,3);c.fillRect(x+w,y+5,1,3);
  }
 }
 // Hanging lamps on curved wires. Keep the central combat lane clear.
 for(const start of [-20,252]){
  for(let dx=0;dx<154;dx++){
   const y=19+Math.floor(Math.sin(dx/154*Math.PI)*23);
   c.fillStyle='#111931';c.fillRect(start+dx,y,1,1);
   if(dx%31!==14)continue;
   const x=start+dx;
   const glow=c.createRadialGradient(x,y+8,0,x,y+8,15);
   glow.addColorStop(0,'#ff803daa');glow.addColorStop(1,'#f94e0300');
   c.fillStyle=glow;c.fillRect(x-15,y-7,30,30);
   c.fillStyle='#0e1529';c.fillRect(x,y,1,17);c.fillRect(x-3,y+2,7,10);
   c.fillStyle='#f16742';c.fillRect(x-3,y+3,7,8);c.fillRect(x,y+12,1,5);
   c.fillStyle='#ffdb84';c.fillRect(x-2,y+4,3,6);
   c.fillStyle='#843944';c.fillRect(x-3,y+7,7,1);
  }
 }
}


// Runtime integration: draw at most a few visible ambient accents, then cast
// real actor/effect lighting on the floor. No additional compositing canvas,
// collision or simulation state. Detail declines gracefully under load.
export function paintRiftAtmosphere(c:CanvasRenderingContext2D,map:number,t:number,left:number,w:number,top:number,floor:number,compact=false){
 const light=skies[map]??skies[0]!,mx=moonX(map);const count=compact?6:16;
 c.save();c.fillStyle=light;c.globalAlpha=.28;
 // Tall portrait camera can see sky above the cached backdrop.
 if(top>0){for(let i=0;i<(compact?8:20);i++){
  const x=i*89%384,y=-(i*59%Math.max(1,top));if(x<left-2||x>left+w+2)continue;
  c.fillRect(x,y,1,1);
 }}
 // Moving embers/rain from Astra. Only visible particles are drawn.
 for(let i=0;i<count;i++){
  const phase=(i*.618+t*(.00012+i%5*.000035))%1;
  const x=(i*83+t*(.005+i%3*.004)+Math.sin(i+t*.0017)*3+12)%393;
  if(x<left-3||x>left+w+3)continue;
  const y=map===1?phase*(floor+top)-top:floor-phase*(floor+top);
  c.globalAlpha=.16+.35*Math.sin(phase*Math.PI);
  c.fillRect(x,y,map===1?.6:1.3,map===1?2.5:1);
 }
 if(!compact&&mx>=left-44&&mx<=left+w+44){
  c.translate(mx,46);c.rotate(t*.000105);c.strokeStyle=light;c.lineWidth=.6;c.globalAlpha=.56;
  c.beginPath();for(let i=0;i<6;i++){const a=i*TAU/6;c.moveTo(43*Math.cos(a+.08),43*Math.sin(a+.08));c.arc(0,0,43,a+.08,a+.79);}c.stroke();
 }
 c.restore();
}
export function paintRiftFloor(c:CanvasRenderingContext2D,fighters:readonly FighterView[],effects:readonly StageImpact[],powers:readonly DisciplineFx[],t:number,floor:number,compact=false){
 for(const [i,f] of fighters.entries()){
  const school=f.awakened??f.cast?.beats[0]?.school??(f.pose==='special'?f.castSchool:null);
  const hot=!!school||f.pose==='dash'||f.movingAttack;
  if(compact&&!hot)continue;
  const color=school?disciplines[school].color:palettes[f.profile?.palette??(i?'ember':'mint')][0];
  const width=hot?27:15,alpha=Math.max(.12,1-f.y/100)*(hot?.7:.34);
  c.save();c.translate(f.x,floor+3);c.scale(1,.28);c.globalAlpha=alpha;
  paintCachedGlow(c,0,0,width,color+'b0',color+'40',color+'00',.42);c.restore();
  if(hot&&!compact){c.save();c.globalAlpha=alpha*.38;c.fillStyle=color;
   for(let j=0;j<4;j++){const offset=Math.sin(j*12+t*.004)*2;c.fillRect(f.x-7+j+offset,floor+5+j*2.2,12-j*2,.65);}c.restore();}
 }
 // Only confirmed elemental contacts illuminate the surface; a missed,
 // guarded or not-yet-active hit never creates a floor shockwave.
 let emitted=0,cap=compact?1:3;
 for(let i=powers.length-1;i>=0&&emitted<cap;i--){
  const fx=powers[i]!,age=t-fx.at;if(!fx.impact||age<0||age>220)continue;
  const school=disciplines[fx.kind],height=Math.max(0,floor-fx.y),p=age/220,r=20+18*Math.sqrt(p);
  c.save();c.translate(fx.x,floor+3);c.scale(1,.25);c.globalAlpha=(1-p)*Math.max(.10,.58-height*.008);
  paintCachedGlow(c,0,0,r,school.color+'b0',school.edge+'45',school.edge+'00',.38);c.restore();emitted++;
 }
 // A heavy ground-near contact produces a fading ring, not extra damage.
 for(let i=effects.length-1;i>=0&&emitted<cap;i--){
  const fx=effects[i]!,age=t-fx.start;if(age<0||age>240||fx.y<floor-32||!['heavy','counter','wave'].includes(fx.kind))continue;
  const p=age/240;c.save();c.globalAlpha=(1-p)*.52;c.strokeStyle=fx.physical?.startsWith('low')?'#8bf4ff':'#ffd58c';c.lineWidth=.85;
  c.beginPath();c.ellipse(fx.x,floor+2,10+44*Math.sqrt(p),2+5*p,0,0,TAU);c.stroke();c.restore();emitted++;
 }
}
