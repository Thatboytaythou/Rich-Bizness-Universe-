// Small, bounded, render-only caches. Cache normalized light and text once;
// the real combat clock, contact anchor and effects still determine each blit.
type C=CanvasRenderingContext2D;
const SIZE=128,MAX_GLOWS=48;
const glows=new Map<string,HTMLCanvasElement>();
function normalizedGlow(core:string,middle:string,edge:string,midpoint:number):HTMLCanvasElement|null{
 if(typeof document==='undefined')return null;
 const key=core+'|'+middle+'|'+edge+'|'+midpoint;
 const known=glows.get(key);if(known)return known;
 // Never grow with match length or arbitrary power combinations.
 if(glows.size>=MAX_GLOWS)glows.delete(glows.keys().next().value!);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
 const c=canvas.getContext('2d');if(!c)return null;
 const r=SIZE/2,g=c.createRadialGradient(r,r,0,r,r,r);g.addColorStop(0,core);g.addColorStop(midpoint,middle);g.addColorStop(1,edge);
 c.fillStyle=g;c.fillRect(0,0,SIZE,SIZE);glows.set(key,canvas);return canvas;
}
export function paintCachedGlow(c:C,x:number,y:number,r:number,core:string,middle:string,edge:string,midpoint=.38){
 if(!Number.isFinite(r)||r<=0)return;
 const texture=normalizedGlow(core,middle,edge,midpoint);
 if(texture){const smooth=c.imageSmoothingEnabled;c.imageSmoothingEnabled=true;c.drawImage(texture,x-r,y-r,r*2,r*2);c.imageSmoothingEnabled=smooth;return;}
 // Headless trace tests and browsers without the offscreen context retain
 // the same vector effect. Never drop visible primary geometry.
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,core);g.addColorStop(midpoint,middle);g.addColorStop(1,edge);
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
type DamageStamp={surface:HTMLCanvasElement;w:number;h:number};
const labels=new Map<string,DamageStamp>(),MAX_LABELS=48;
function inkDamage(c:C,damage:number,broken:boolean,side:0|1,x:number,y:number){
 c.textAlign='center';c.lineJoin='round';c.font='900 '+(broken?12:10)+'px system-ui';c.strokeStyle='#080e20';c.lineWidth=3;
 c.fillStyle=side===1?'#fff1a2':'#ffc1bf';const text='−'+damage;c.strokeText(text,x,y);c.fillText(text,x,y);
 if(broken){c.font='900 8px system-ui';c.fillStyle='#ffffff';c.strokeText('LIFE BREAK',x,y-12);c.fillText('LIFE BREAK',x,y-12);}
}
function damageStamp(damage:number,broken:boolean,side:0|1):DamageStamp|null{
 if(typeof document==='undefined')return null;
 const key=damage+':'+Number(broken)+':'+side,known=labels.get(key);if(known)return known;
 if(labels.size>=MAX_LABELS)labels.delete(labels.keys().next().value!);
 const w=58,h=34,scale=3,surface=document.createElement('canvas');surface.width=w*scale;surface.height=h*scale;
 const c=surface.getContext('2d');if(!c)return null;
 c.scale(scale,scale);inkDamage(c,damage,broken,side,w/2,25);const label={surface,w,h};labels.set(key,label);return label;
}
export function damagePop(age:number,reduced:boolean){return reduced?1:1+.17*Math.sin(Math.PI*Math.min(1,Math.max(0,age)/100));}
export function paintCachedDamage(c:C,damage:number,broken:boolean,side:0|1,x:number,y:number,age:number,reduced:boolean){
 const size=damagePop(age,reduced),stamp=damageStamp(damage,broken,side);
 c.save();c.globalAlpha=Math.min(1,Math.max(0,(750-age)/180));c.translate(x,y);c.scale(size,size);
 if(stamp)c.drawImage(stamp.surface,-stamp.w/2,-25,stamp.w,stamp.h);
 else inkDamage(c,damage,broken,side,0,0);
 c.restore();
}
