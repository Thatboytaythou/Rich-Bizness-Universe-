import type {Rig} from './samurai-action-motion.ts';
import type {FighterProfile} from './samurai-pixel-roster.ts';
import type {ArmorDesign} from './samurai-fighter-art.ts';
// Family animation personality is a visual layer. Keep canonical contact
// endpoints, physics, speed, collision and user-selected custom style intact.
type FamilyBody={idle:Rig;guard:Rig;low:Rig;flight:Rig;rhythm:number;arm:number;lean:number;stride?:number;ready?:number};
const body:Record<string,FamilyBody>={
 'original':{
  idle:[[0,-16],[2,-30],[-8,-8],[-12,0],[7,-8],[12,0],[-8,-24],[-4,-30],[10,-22],[17,-24]],
  guard:[[-4,-14],[-4,-28],[-10,-7],[-15,0],[7,-8],[12,0],[-1,-23],[7,-30],[9,-21],[14,-25]],
  low:[[-4,-10],[-1,-20],[-10,-5],[-15,0],[9,-6],[14,0],[-6,-17],[3,-20],[10,-13],[16,-15]],
  flight:[[1,-15],[7,-29],[-12,-13],[-21,-9],[8,-16],[18,-11],[-12,-25],[-22,-23],[16,-26],[24,-31]],rhythm:210,arm:1.5,lean:1.8,stride:.9,ready:1.5
 },
 'rival':{
  idle:[[-4,-13],[-7,-26],[-13,-6],[-17,0],[7,-9],[13,0],[-14,-22],[-24,-22],[4,-20],[11,-29]],
  guard:[[-6,-13],[-9,-25],[-13,-7],[-18,0],[6,-7],[11,0],[-13,-23],[-9,-32],[3,-19],[12,-28]],
  low:[[-8,-9],[-10,-18],[-14,-5],[-19,0],[7,-5],[12,0],[-12,-15],[-17,-11],[6,-15],[14,-14]],
  flight:[[-4,-13],[-2,-26],[-12,-11],[-22,-12],[9,-15],[19,-12],[-15,-25],[-26,-17],[9,-23],[21,-23]],rhythm:195,arm:2.4,lean:1.5,stride:1.2,ready:-2
 },
 'style:flash':{
  idle:[[2,-14],[6,-26],[-10,-7],[-16,0],[9,-8],[15,0],[-3,-21],[8,-27],[13,-19],[20,-23]],
  guard:[[0,-14],[4,-27],[-12,-7],[-18,0],[7,-9],[13,0],[-3,-23],[10,-31],[13,-21],[19,-28]],
  low:[[-3,-10],[2,-19],[-12,-5],[-17,0],[9,-6],[15,0],[0,-14],[9,-17],[9,-13],[20,-15]],
  flight:[[3,-15],[11,-28],[-11,-11],[-25,-8],[12,-15],[20,-11],[-9,-24],[-20,-18],[17,-23],[28,-27]],rhythm:115,arm:2.8,lean:3,stride:1.45,ready:3
 },
 'style:iron':{
  idle:[[-3,-14],[-2,-28],[-12,-7],[-18,0],[12,-7],[18,0],[-13,-20],[-19,-19],[12,-21],[23,-22]],
  guard:[[-6,-14],[-6,-27],[-15,-7],[-20,0],[9,-8],[15,0],[-6,-21],[4,-28],[8,-23],[18,-31]],
  low:[[-6,-9],[-5,-19],[-15,-4],[-20,0],[10,-5],[16,0],[-7,-14],[5,-15],[9,-12],[20,-14]],
  flight:[[-1,-15],[0,-28],[-15,-11],[-23,-8],[13,-11],[22,-8],[-16,-22],[-28,-19],[15,-24],[24,-29]],rhythm:320,arm:1,lean:.7,stride:.55,ready:-1
 },
 'style:comet':{
  idle:[[0,-17],[3,-31],[-8,-9],[-13,0],[8,-11],[14,0],[-9,-29],[-3,-37],[10,-26],[19,-30]],
  guard:[[-2,-16],[0,-30],[-10,-8],[-15,0],[8,-9],[14,0],[-5,-27],[4,-36],[10,-27],[18,-34]],
  low:[[-4,-11],[0,-22],[-12,-5],[-17,0],[9,-7],[14,0],[-9,-19],[-14,-25],[8,-17],[18,-20]],
  flight:[[2,-17],[9,-31],[-10,-16],[-22,-13],[10,-20],[19,-17],[-10,-28],[-18,-38],[18,-26],[26,-33]],rhythm:160,arm:2.1,lean:2,stride:1.1,ready:2
 },
 'element:earth':{
  idle:[[-5,-13],[-6,-27],[-14,-6],[-20,0],[11,-8],[18,0],[-16,-16],[-23,-11],[8,-18],[16,-12]],
  guard:[[-7,-13],[-8,-26],[-17,-6],[-22,0],[9,-8],[15,0],[-10,-21],[1,-26],[4,-18],[16,-26]],
  low:[[-8,-8],[-9,-18],[-17,-4],[-22,0],[11,-5],[17,0],[-12,-13],[-19,-8],[7,-12],[19,-10]],
  flight:[[-4,-12],[-5,-25],[-16,-9],[-23,-4],[13,-11],[22,-6],[-17,-18],[-25,-11],[12,-21],[21,-16]],rhythm:345,arm:.85,lean:.6,stride:.45,ready:-3
 },
 'element:light':{
  idle:[[0,-17],[1,-31],[-7,-9],[-11,0],[8,-9],[13,0],[-12,-26],[-20,-33],[10,-26],[18,-33]],
  guard:[[-4,-16],[-4,-30],[-10,-8],[-15,0],[7,-9],[13,0],[-6,-28],[2,-35],[8,-27],[16,-34]],
  low:[[-5,-11],[-2,-22],[-11,-6],[-15,0],[9,-6],[14,0],[-10,-16],[-16,-9],[11,-18],[19,-20]],
  flight:[[0,-17],[1,-31],[-11,-12],[-18,-9],[11,-13],[19,-8],[-18,-29],[-30,-25],[18,-29],[30,-25]],rhythm:285,arm:1.5,lean:.8,stride:.75,ready:2.5
 },
 'element:dark':{
  idle:[[-6,-12],[-8,-24],[-14,-6],[-18,0],[9,-7],[14,0],[-15,-17],[-25,-14],[7,-22],[12,-31]],
  guard:[[-7,-12],[-9,-25],[-14,-6],[-19,0],[8,-7],[14,0],[-12,-21],[-4,-32],[4,-19],[12,-28]],
  low:[[-10,-7],[-14,-16],[-16,-4],[-21,0],[8,-5],[14,0],[-18,-10],[-28,-8],[2,-12],[10,-16]],
  flight:[[-6,-13],[-7,-26],[-16,-11],[-25,-8],[11,-16],[22,-16],[-20,-22],[-31,-14],[7,-24],[18,-32]],rhythm:175,arm:2.4,lean:2.4,stride:1.2,ready:-2.5
 },
 'element:necromancer':{
  idle:[[-3,-14],[-5,-28],[-10,-7],[-15,0],[8,-7],[13,0],[-16,-26],[-20,-37],[9,-18],[19,-11]],
  guard:[[-6,-14],[-8,-27],[-13,-7],[-18,0],[8,-8],[13,0],[-13,-25],[-16,-35],[4,-20],[15,-24]],
  low:[[-6,-10],[-6,-20],[-13,-5],[-18,0],[8,-6],[13,0],[-14,-16],[-22,-7],[9,-14],[20,-9]],
  flight:[[-3,-15],[-4,-29],[-12,-13],[-20,-9],[10,-15],[17,-10],[-17,-26],[-25,-37],[15,-22],[28,-15]],rhythm:370,arm:1.7,lean:.65,stride:.5,ready:-3
 },
 'element:fire':{
  idle:[[-3,-14],[2,-26],[-10,-6],[-14,0],[9,-7],[14,0],[-5,-24],[2,-23],[11,-21],[15,-25]],
  guard:[[-5,-13],[-2,-25],[-12,-6],[-16,0],[7,-7],[13,0],[2,-21],[9,-31],[9,-19],[14,-28]],
  low:[[-7,-8],[-2,-18],[-13,-5],[-17,0],[8,-4],[13,0],[-3,-15],[5,-19],[9,-10],[15,-12]],
  flight:[[1,-12],[8,-24],[-13,-9],[-23,-8],[8,-12],[13,-4],[-13,-22],[-20,-13],[15,-20],[23,-18]],rhythm:145,arm:1.8,lean:2.2,stride:1.3,ready:1.8
 },
 'element:water':{
  idle:[[-2,-14],[-1,-27],[-10,-7],[-13,0],[8,-8],[12,0],[-8,-20],[-4,-14],[8,-24],[17,-28]],
  guard:[[-7,-14],[-6,-27],[-14,-7],[-17,0],[8,-8],[13,0],[1,-21],[10,-26],[7,-24],[16,-30]],
  low:[[-5,-10],[-3,-19],[-11,-5],[-15,0],[8,-6],[13,0],[-1,-14],[9,-11],[8,-17],[15,-15]],
  flight:[[-1,-14],[1,-27],[-10,-14],[-16,-9],[8,-12],[15,-6],[-13,-27],[-25,-29],[13,-24],[24,-22]],rhythm:265,arm:1.3,lean:.7,stride:.8,ready:.6
 },
 'element:air':{
  idle:[[1,-17],[4,-30],[-8,-9],[-13,0],[9,-12],[15,0],[-8,-27],[-13,-25],[10,-27],[16,-32]],
  guard:[[-1,-16],[1,-29],[-11,-9],[-16,0],[8,-11],[15,0],[-3,-28],[7,-36],[9,-25],[14,-30]],
  low:[[-2,-11],[4,-22],[-12,-5],[-17,0],[8,-7],[14,0],[-8,-23],[-15,-19],[10,-17],[18,-18]],
  flight:[[3,-16],[12,-28],[-11,-13],[-25,-13],[8,-20],[13,-15],[-15,-27],[-29,-30],[18,-25],[30,-32]],rhythm:125,arm:2.3,lean:2.7,stride:1.4,ready:3.5
 },
 'element:summoner':{
  idle:[[-1,-15],[1,-29],[-8,-7],[-12,0],[6,-8],[11,0],[-12,-23],[-17,-29],[10,-20],[14,-17]],
  guard:[[-3,-14],[-7,-28],[-12,-7],[-16,0],[7,-8],[12,0],[-10,-25],[-15,-34],[3,-22],[15,-27]],
  low:[[-4,-10],[-2,-20],[-12,-5],[-16,0],[9,-6],[14,0],[-10,-16],[-16,-12],[7,-18],[17,-12]],
  flight:[[-1,-16],[2,-30],[-10,-10],[-17,-5],[9,-12],[14,-6],[-17,-27],[-30,-20],[15,-28],[28,-23]],rhythm:300,arm:2.0,lean:1.1,stride:.65,ready:-1.8
 }
};
export function fighterBody(profile:FighterProfile|undefined):FamilyBody|null{return profile&&Object.hasOwn(body,profile.id)?body[profile.id]!:null;}
export function personalityPose(profile:FighterProfile|undefined,pose:string):Rig|null{
 const b=fighterBody(profile);return !b?null:pose==='idle'?b.idle:pose==='guard'?b.guard:pose==='guard-low'||pose==='crouch'?b.low:pose==='flight'?b.flight:pose==='jump'?jumpPose(b):null;
}
// Jump carries the character's own arm/torso silhouette from the flight
// stance but tucks the legs close. Actual world position still drives motion.
const jumps=new WeakMap<FamilyBody,Rig>();
function jumpPose(b:FamilyBody):Rig{
 let cached=jumps.get(b);if(cached)return cached;
 const r=b.flight.map(([x,y],i)=>i>=2&&i<=5?[x*.68,y*.72-3]:[x*.86,y]) as unknown as Rig;
 jumps.set(b,r);return r;
}
export function accentFighterBody(j:number[],profile:FighterProfile|undefined,pose:string,age:number,pace:number,direction:number){
 const b=fighterBody(profile);if(!b)return;
 const w=Math.sin(age/b.rhythm),f=pose==='idle'?1:pose==='walk'?.65:pose==='flight'?.8:pose==='jump'?.55:0;
 if(f===0)return;
 // Character-specific fighting-ready arm carriage during distance-driven strides.
 // Feet and knees are still owned by the locomotion solver.
 if(pose==='walk'){const ready=b.ready??b.lean, stride=b.stride??1;
  j[2]!+=direction*pace*b.lean*.6;
  j[12]!+=w*b.arm*stride; j[14]!+=w*b.arm*stride;
  j[13]!-=ready*pace*.7; j[15]!-=ready*pace;
  j[16]!-=w*b.arm*stride; j[18]!-=w*b.arm*stride;
  j[17]!-=ready*pace*.5; j[19]!-=ready*pace;
 }
 // Keep planted boot and attack/wrist endpoints under the original contact
 // solver. Personality changes only non-attacking torso and arms.
 j[2]!+=b.lean*f*w+(pose==='walk'?direction*pace*b.lean:0);j[3]!+=w*.65*f;
 j[12]!-=w*b.arm*.5*f;j[13]!+=w*b.arm*.35*f;
 j[14]!-=w*b.arm*f;j[15]!+=w*b.arm*.65*f;
 j[16]!+=w*b.arm*.5*f;j[17]!-=w*b.arm*.4*f;
 j[18]!+=w*b.arm*f;j[19]!-=w*b.arm*.65*f;
}
export type CostumeMotion={hipX:number;hipY:number;chestX:number;chestY:number;swing:number;direction:number;pace:number;compact:boolean};
type C=CanvasRenderingContext2D;
type KitInk={base:string;mid:string;shadow:string;rim:string;gold:string};
const OUT='#071322';
function poly(c:C,ink:string,points:number[]){c.fillStyle=ink;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.closePath();c.fill();}
function seam(c:C,ink:string,width:number,points:number[]){c.strokeStyle=ink;c.lineWidth=width;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.stroke();}
// Body costume follows hip/chest, while the original head and scarf are
// untouched. Four family outfits replace the old identical cape silhouette.
export function paintSignatureCostume(c:C,armor:ArmorDesign,m:KitInk,v:CostumeMotion):boolean{
 if(!['inferno','tide','storm','spirit'].includes(armor))return false;
 const drift=v.direction*(4+v.pace*10),s=v.swing,cx=v.chestX,cy=v.chestY,hx=v.hipX,hy=v.hipY;
 c.save();
 if(armor==='inferno'){
  c.translate(hx,hy);const d=drift*.4;
  poly(c,OUT,[-9,-2,-4,-2,-4+d,14+s*.3,-9+d,10+s*.3,-13+d,12,-11,3]);
  poly(c,m.shadow,[-8,-1,-5,-1,-5+d,11+s*.3,-9+d,8,-11+d,9,-10,2]);
  poly(c,m.mid,[4,-1,9,-2,12+d,7,8+d,12,4+d,9]);seam(c,m.gold,1,[-8,0,-8+d,9]);seam(c,m.rim,.85,[5,0,8+d,10]);
 }else if(armor==='tide'){
  c.translate(hx,hy);const d=drift*.65;
  poly(c,OUT,[-8,-3,-2,-3,-3+d,12+s,-9+d,18+s*.5,-16+d,12,-11,4]);
  poly(c,m.shadow,[-7,-2,-3,-2,-4+d,11+s,-9+d,16+s*.5,-14+d,12,-10,4]);
  poly(c,m.mid,[2,-2,8,-3,10+d,7,6+d,15+s*.5,1+d,13,3,4]);
  seam(c,m.rim,1,[-7,-1,-9+d,8,-9+d,16+s*.5,-14+d,12]);if(!v.compact)seam(c,m.gold,.7,[3,1,6+d,9,6+d,14+s*.5]);
 }else if(armor==='storm'){
  c.translate(cx-5,cy+2);const d=drift+s;
  // Two independent cloth streamers, not a static triangular cape.
  poly(c,OUT,[-3,-2,0,-2,-7+d*.55,8,-18+d,12+s*.45,-16+d,9,-8+d*.4,5]);
  poly(c,m.mid,[-2,-1,0,-1,-7+d*.55,7,-17+d,11+s*.45,-15+d,9,-8+d*.4,4]);
  poly(c,m.shadow,[-4,2,-2,2,-8+d*.45,12,-14+d,20+s*.5,-16+d,18,-11+d*.55,9]);
  seam(c,m.rim,.9,[-2,0,-7+d*.55,7,-16+d,10+s*.45]);if(!v.compact)seam(c,m.gold,.7,[-3,3,-9+d*.45,11,-15+d,18+s*.5]);
 }else{
  c.translate(hx,hy);const d=drift*.5;
  poly(c,OUT,[-8,-3,-1,-3,-3+d,14+s,-7+d,19+s*.5,-13+d,14,-11,2]);
  poly(c,m.shadow,[-7,-2,-2,-2,-4+d,14+s,-7+d,17+s*.5,-11+d,13,-10,3]);
  poly(c,m.mid,[1,-2,8,-3,10+d,10,5+d,18+s*.55,0+d,14,2,4]);
  seam(c,m.gold,1,[-7,-1,-9+d,9,-7+d,17+s*.5]);seam(c,m.rim,.8,[3,-1,6+d,9,5+d,17+s*.55]);
  if(!v.compact)for(let i=0;i<3;i++){const x=-5+i*4,y=2+i%2*2;poly(c,m.gold,[x-1.4,y,x,y-2,x+1.4,y,x,y+2]);}
 }
 c.restore();return true;
}
