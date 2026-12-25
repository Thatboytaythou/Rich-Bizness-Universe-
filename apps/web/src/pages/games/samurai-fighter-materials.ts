// Original, articulated pixel-fantasy art. These shapes follow the combat
// skeleton in arena coordinates; no geometry is used for hits or movement.
import type {FighterIdentity} from './samurai-fighter-art.ts';
type C=CanvasRenderingContext2D;
type Material={base:string;shadow:string;mid:string;rim:string;gold:string;skin:string;skinShadow:string;skinLight:string;hair:string};
const OUT='#071322',DARK='#142338',OCHRE='#fff3d1';
const colors=new Map<string,string>();
function mix(a:string,b:string,t:number){
 const k=a+b+t,old=colors.get(k);if(old)return old;
 const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);
 const v=(s:number)=>Math.round(((A>>s)&255)*(1-t)+((B>>s)&255)*t);
 const c='#'+((v(16)<<16)+(v(8)<<8)+v(0)).toString(16).padStart(6,'0');if(colors.size<360)colors.set(k,c);return c;
}
export function fighterMaterial(identity:FighterIdentity,skin:string,vivid:string,deep:string):Material{
 return {base:deep,shadow:mix(deep,'#071322',.52),mid:mix(deep,vivid,.40),rim:vivid,gold:identity.accent,skin,skinShadow:mix(skin,'#342239',.38),skinLight:mix(skin,'#fff2dc',.32),hair:identity.hair};
}
const poly=(c:C,ink:string,pts:readonly number[])=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill()};
const line=(c:C,ink:string,w:number,pts:readonly number[])=>{c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.stroke()};
function diamond(c:C,x:number,y:number,r:number,ink:string){poly(c,OUT,[x,y-r-1,x+r+1,y,x,y+r+1,x-r-1,y]);poly(c,ink,[x,y-r,x+r,y,x,y+r,x-r,y]);line(c,OCHRE,.6,[x-r*.6,y,x,y-r*.75,x+r*.55,y]);}
function bladeFacet(c:C,ink:string,edge:string,x:number,y:number,w:number,h:number){poly(c,OUT,[x-w*.55,y,x+w*.55,y,x+w*.4,y+h*.66,x,y+h,x-w*.43,y+h*.66]);poly(c,ink,[x-w*.43,y+.7,x+w*.4,y+.7,x+w*.29,y+h*.61,x,y+h-.8,x-w*.31,y+h*.56]);line(c,edge,.85,[x-w*.38,y+.5,x+w*.36,y+.5,x+w*.23,y+h*.6]);}
/** Tapered cloth/armor follows the exact elbow, knee and wrist/boot; the
 * bevels run along the segment rather than being boxes locked to the screen. */
export function paintLimb(c:C,ax:number,ay:number,bx:number,by:number,w:number,m:Material,near:boolean,armored:boolean,lower:boolean,compact=false){
 const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);if(len<.2)return;
 c.save();c.translate(ax,ay);c.rotate(Math.atan2(dy,dx));
 const a=w*.55,b=w*(lower?.39:.46),neck=Math.max(.8,len*.18);
 poly(c,OUT,[-.8,-a-1.0,neck,-a-1,len-neck*.5,-b-1,len+1,-b*.7,len+1,b*.8,len-neck*.5,b+1,neck,a+1,-.8,a+.5]);
 poly(c,near?m.base:m.shadow,[0,-a,neck,-a,len-neck*.5,-b,len,-b*.58,len,b*.63,len-neck*.5,b,neck,a,0,a*.7]);
 if(!compact){poly(c,near?m.mid:m.base,[0,-a,neck,-a,len-neck*.5,-b,len,-b*.58,len*.75,-b*.08,neck,a*.1,0,-a*.1]);
 poly(c,m.shadow,[0,a*.68,neck,a*.76,len-neck*.5,b*.75,len,b*.52,len*.73,b*.10,neck,a*.14]);}
 line(c,near?m.rim:m.mid,.65,[neck,-a+.4,len-neck*.55,-b+.4]);
 if(armored&&len>5){const q=len*.38,r=len*.76;if(!compact)poly(c,m.shadow,[q,-a*.8,r,-b*.9,r,b*.25,q,b*.45]);line(c,m.gold,.75,[q,-a*.75,r,-b*.8]);if(!compact)line(c,m.mid,.7,[q,b*.4,r,b*.2]);}
 else if(len>5){line(c,m.mid,.55,[len*.35,-a*.6,len*.48,-a*.08,len*.65,-b*.35]);}
 c.restore();
}
// Design-specific shoulder silhouette, all below the original head. The
// coordinates are normalized and shared by portrait, arena and private roster.
const shoulderCuts:Record<string,readonly number[]>={
 ninja:[-1,-.26,-.72,-.85,.12,-1,.94,-.43,1,.38,.45,.85,-.8,.44],
 coat:[-1,-.18,-.62,-.87,.42,-.85,1,-.22,.73,.65,.22,.94,-.75,.55],
 lightweight:[-1,-.2,-.65,-.72,.08,-.94,.82,-.35,1,.18,.38,.48,-.82,.46],
 plated:[-1,-.25,-.82,-.85,-.15,-1,.78,-.80,1,.06,.58,.92,-.9,.68],
 runner:[-1,-.22,-.58,-.75,.15,-.9,1,-.07,.62,.43,.15,.64,-.8,.35],
 stone:[-1,-.25,-.64,-1,.28,-.91,.81,-.68,1,.28,.38,.96,-.72,.69],
 tide:[-1,-.24,-.61,-.81,.1,-.95,.92,-.52,1.02,.24,.36,.95,-.63,.65],
 storm:[-1,-.05,-.60,-.61,.20,-.71,1.26,-.94,.82,.12,.35,.58,-.73,.40],
 inferno:[-1,-.19,-.75,-.70,-.40,-1.14,.14,-.75,.70,-1.01,1.05,-.26,.58,.93,-.83,.58],
 dawn:[-1,-.18,-.70,-.88,0,-1.0,.73,-.88,1,.1,.26,.92,-.75,.52],
 shadow:[-1,-.15,-.60,-.88,.30,-.78,1,-.38,.68,.46,.11,.92,-.84,.46],
 bone:[-1,-.22,-.70,-.88,-.30,-.57,.23,-.94,.72,-.52,1,.1,.62,.83,-.84,.55],
 spirit:[-1,-.21,-.52,-.83,.13,-.99,.83,-.65,1,.20,.50,.77,.03,.57,-.75,.52],
};
export function paintShoulder(c:C,x:number,y:number,m:Material,heavy:boolean,style:string,compact=false){
 c.save();c.translate(x,y);const w=heavy?6:4.5,h=heavy?4.8:3.6;
 const cut=shoulderCuts[style]??shoulderCuts.ninja!;
 const points=(scale:number)=>cut.map((n,i)=>n*(i%2?h:w)*scale);
 poly(c,OUT,points(1.17));poly(c,m.shadow,points(1));
 if(!compact)poly(c,m.mid,[-w*.7,-1,-w*.42,-h+.6,w*.12,-h+.2,w*.7,-h*.45,w*.12,1,-w*.6,1.6]);
 line(c,m.gold,.95,[-w*.54,-h*.58,w*.08,-h*.81,w*.65,-h*.53]);
 if(style==='inferno'||style==='dawn')diamond(c,.8,.1,1.5,m.rim);
 else if(style==='tide'||style==='storm'||style==='spirit')line(c,m.rim,.8,[-w*.3,1,w*.1,2,w*.47,.8]);
 else if(heavy&&!compact)diamond(c,.8,.1,1.5,m.rim);
 c.restore();
}
export function paintTorso(c:C,cx:number,cy:number,hx:number,hy:number,identity:FighterIdentity,m:Material,compact=false){
 const dx=hx-cx,dy=hy-cy,len=Math.max(8,Math.hypot(dx,dy)),w=6.8+identity.width*.45,waist=4.8+identity.width*.24;
 c.save();c.translate(cx,cy);c.rotate(Math.atan2(dy,dx)-Math.PI/2);
 const h=len+1.5;
 poly(c,OUT,[-w-1,-3,-w*.65,-5,w*.65,-5,w+1,-3,w,.8,waist+1,h-2,waist+1.7,h+2,-waist-1.7,h+2,-waist-1,h-2,-w,.8]);
 poly(c,m.shadow,[-w,-2,-w*.6,-4,w*.52,-4,w,-2,w*.89,1,waist,h-1,waist+.7,h+1,-waist-.5,h+1,-w*.8,1]);
 poly(c,m.base,[-w*.78,-1,-w*.48,-3,w*.45,-3,w*.84,-1,w*.64,4,waist-.1,h-2,-waist+.2,h-2,-w*.6,4]);
 if(!compact)poly(c,m.mid,[-w*.70,-1,-w*.40,-3,w*.36,-2,w*.58,.8,0,6,-waist*.65,4]);
 line(c,m.rim,.75,[-w*.6,-2,-w*.38,-3.1,w*.30,-3.1]);
 // Collar, breast panels and waist are drawn in the animated torso basis.
 poly(c,OUT,[-3.3,-4,3.3,-4,2,1,0,3,-2,1]);
 line(c,m.gold,.85,[-2.8,-3.5,0,1.4,2.8,-3.5]);
 switch(identity.armor){
 case 'stone':case 'plated':
  bladeFacet(c,m.mid,m.gold,-w*.42,1,w*.84,6);bladeFacet(c,m.mid,m.gold,w*.42,1,w*.84,6);
  for(let i=0;i<2;i++){const Y=7+i*2.5;poly(c,m.shadow,[-waist,Y,waist,Y,waist-.7,Y+2,-waist+.7,Y+2]);line(c,m.gold,.6,[-waist+.5,Y,waist-.5,Y]);}
  diamond(c,0,5,1.75,m.rim);break;
 case 'bone':
  for(let i=0;i<3;i++){const Y=2+i*3.2;line(c,m.gold,1.2,[-w*.76,Y-.8,-w*.42,Y+1.5,-.85,Y+1.9]);line(c,m.gold,1.2,[w*.76,Y-.8,w*.42,Y+1.5,.85,Y+1.9]);}
  line(c,m.rim,1,[0,2,0,11]);break;
 case 'dawn':
  bladeFacet(c,m.gold,m.rim,0,1,w*1.45,9);diamond(c,0,4.7,3.2,m.rim);line(c,OCHRE,.65,[-4,4,0,1.6,4,4]);break;
 case 'inferno':
  poly(c,m.shadow,[-w,1,-w*.3,1,-2,4,0,2,2,4,w*.3,1,w,1,waist*.8,8,0,10,-waist*.8,8]);line(c,m.gold,.9,[-w*.75,1.4,-2,4.5,0,2.8,2,4.5,w*.75,1.4]);diamond(c,0,7,2.4,m.rim);break;
 case 'tide':case 'coat':case 'shadow':
  poly(c,m.mid,[-w*.75,-.6,-1,1.5,waist*.8,h-1,1,h,-waist*.8,h-1]);poly(c,m.shadow,[w*.75,-.6,1,1.5,-waist*.2,h-1,waist*.6,h-1]);line(c,m.gold,1,[-w*.54,.2,0,4,waist*.75,h-2]);line(c,m.rim,.65,[w*.54,.2,1,4,-waist*.13,h-2]);break;
 case 'storm':case 'runner':
  poly(c,m.mid,[-w*.77,1,-w*.2,1,w*.55,6,w*.05,9,-w*.48,5]);line(c,m.gold,.95,[-w*.75,1,-w*.15,3,w*.52,6]);line(c,m.rim,.7,[-w*.5,6,0,9,w*.3,8]);break;
 case 'spirit':
  for(let i=0;i<4;i++){const X=(i-1.5)*w*.44,Y=3+Math.abs(i-1.5)*1.8;diamond(c,X,Y,1.3,m.gold);}
  line(c,m.rim,.7,[-waist,8,0,11,waist,8]);break;
 default:
  line(c,m.gold,1,[-w*.6,1,0,4,w*.6,1]);line(c,m.rim,.85,[-w*.55,5,0,8,w*.45,5]);diamond(c,0,7,1.6,m.gold);
 }
 // Braided belt: dark leather and a faceted clasp.
 poly(c,OUT,[-waist-1,h-2,waist+1,h-2,waist+1,h+.5,-waist-1,h+.5]);
 poly(c,m.shadow,[-waist,h-1.7,waist,h-1.7,waist,h-.1,-waist,h-.1]);line(c,m.gold,.7,[-waist,h-1.8,waist,h-1.8]);diamond(c,1,h-1,1.6,m.gold);
 c.restore();
}
// Original head art: preserve the silhouette, face, hair, headgear, skin and
// exact pixel coordinates. Sharpness comes from the arena raster, not changed faces.
type HeadBox=(x:number,y:number,w:number,h:number,fill:string)=>void;
type HeadStroke=(ax:number,ay:number,bx:number,by:number,width:number,fill:string)=>void;
export function paintHead(box:HeadBox,stroke:HeadStroke,hx:number,hy:number,identity:FighterIdentity,skin:string,vivid:string,deep:string,scarf:number,awake:boolean){
 const outline='#071321',shade='#1b263e',trim=identity.accent,scarfLong=identity.cloth;
 box(hx-7,hy-7,14,13,outline);box(hx-6,hy-6,11,4,identity.hair);
 box(hx-5,hy+1,11,4,skin);box(hx+3,hy+2,3,2,'#eed1a8');
 box(hx-6,hy-6,8,1,vivid);box(hx+1,hy+1,3,1,'#fff1c7');box(hx-5,hy+5,10,1,shade);
 switch(identity.head){
  case 'mask':box(hx-7,hy-2,13,3,vivid);box(hx-5,hy+3,10,3,deep);box(hx-2,hy-8,7,2,identity.hair);break;
  case 'hood':box(hx-10,hy-4,3,9,deep);box(hx-7,hy-9,11,4,outline);box(hx-6,hy-8,9,2,trim);box(hx-5,hy+3,11,3,deep);break;
  case 'visor':box(hx-6,hy-3,13,5,outline);box(hx-5,hy-2,11,2,trim);box(hx+4,hy-5,4,3,deep);break;
  case 'horn':stroke(hx-6,hy-5,hx-10,hy-13,4,outline);stroke(hx-6,hy-7,hx-10,hy-13,2,trim);stroke(hx+4,hy-6,hx+8,hy-13,3,trim);box(hx-6,hy-5,11,4,vivid);break;
  case 'crest':box(hx-6,hy-9,5,4,identity.hair);box(hx-1,hy-12,4,6,identity.hair);box(hx+3,hy-10,5,3,vivid);box(hx-5,hy-2,10,2,trim);break;
  case 'helm':box(hx-8,hy-10,5,6,outline);box(hx-7,hy-10,4,4,trim);box(hx-2,hy-12,5,7,deep);box(hx+3,hy-8,5,5,vivid);box(hx-6,hy-2,12,2,trim);break;
  case 'wave':stroke(hx-5,hy-8,hx+7,hy-10,5,identity.hair);box(hx+5,hy-10,4,3,trim);box(hx-8,hy-6,4,8,vivid);box(hx-5,hy-2,9,2,deep);break;
  case 'wing':stroke(hx-6,hy-6,hx-14,hy-12,3,trim);stroke(hx-6,hy-5,hx-13,hy-6,3,vivid);stroke(hx+3,hy-6,hx+7,hy-11,3,trim);box(hx-5,hy-2,10,2,deep);break;
  case 'flame':box(hx-6,hy-9,4,5,vivid);box(hx-2,hy-13,4,8,trim);box(hx+2,hy-10,4,5,vivid);box(hx-5,hy-3,11,2,trim);break;
  case 'sun':box(hx-8,hy-9,16,3,trim);box(hx-1,hy-13,3,6,trim);box(hx-7,hy-12,2,5,vivid);box(hx+5,hy-12,2,5,vivid);box(hx-5,hy-4,10,2,vivid);break;
  case 'void':box(hx-9,hy-9,4,13,deep);box(hx-6,hy-11,12,5,outline);box(hx-5,hy-9,10,2,trim);box(hx-5,hy-1,11,6,outline);box(hx+1,hy,4,1,trim);break;
  case 'skull':box(hx-5,hy-4,10,9,trim);box(hx-3,hy-2,2,2,outline);box(hx+2,hy-2,2,2,outline);box(hx-1,hy+2,5,2,outline);box(hx+1,hy+3,1,2,trim);break;
  case 'astral':box(hx-7,hy-9,14,3,trim);box(hx-1,hy-12,3,5,vivid);box(hx-8,hy-8,2,8,trim);box(hx+6,hy-8,2,7,trim);box(hx-5,hy-3,10,2,deep);break;
 }
 if(awake){
  // Original awakened crest.
  box(hx-8,hy-10,16,3,outline);box(hx-8,hy-12,3,5,vivid);box(hx+5,hy-12,3,5,vivid);
  box(hx-2,hy-15,4,7,deep);box(hx-1,hy-14,2,6,vivid);
 }
 box(hx-12,hy+scarf-1,6,2,vivid);box(hx-16-scarfLong,hy+scarf+1,5+scarfLong,1,deep);
 box(hx-17-scarfLong,hy+scarf+2,3+scarfLong,1,vivid);
}
