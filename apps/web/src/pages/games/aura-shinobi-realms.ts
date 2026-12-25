// Original, deterministic arena artwork. Cached once per realm/variant,
// never generated per frame; no texture downloads or game-state side effects.
export const REALMS=[
 {name:'JADE THUNDER TEMPLE',theme:'jade',sky:'#071b36',horizon:'#386f73',far:'#18344d',near:'#081c2a',floor:'#12282d',light:'#6fffd4',accent:'#edcf85',portal:'#56e8c8'},
 {name:'EMBER RIFT CITADEL',theme:'ember',sky:'#200c2d',horizon:'#a74b40',far:'#57213a',near:'#1b1630',floor:'#2a1726',light:'#ff985c',accent:'#ffd9a1',portal:'#ff6b68'},
 {name:'ASTRAL CRYSTAL VAULT',theme:'astral',sky:'#111237',horizon:'#584ba2',far:'#2b3161',near:'#141a3a',floor:'#1f2548',light:'#a8a7ff',accent:'#d7faff',portal:'#8ddfff'},
 {name:'SOLAR CROWN SANCTUM',theme:'solar',sky:'#2b1739',horizon:'#b68b45',far:'#6e4834',near:'#281e30',floor:'#302736',light:'#ffd583',accent:'#fff1c5',portal:'#f5a94f'},
] as const;
export type Realm=typeof REALMS[number];
export function realmFor(stage:number,lock:number,phase:string){const next=phase==='approach'&&lock>0?lock+1:Math.max(1,lock);const i=((Math.max(1,stage)-1+next-1)%REALMS.length+REALMS.length)%REALMS.length;return{realm:REALMS[i]!,variant:Math.floor((Math.max(1,stage)-1)/4)%3,key:i+':'+Math.floor((Math.max(1,stage)-1)/4)%3};}
type P=[number,number];
function polygon(c:CanvasRenderingContext2D,points:P[],fill:string|CanvasGradient,stroke?:string,width=1){c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}}
function line(c:CanvasRenderingContext2D,points:P[],color:string,width=1){c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);c.strokeStyle=color;c.lineWidth=width;c.stroke();}
function glow(c:CanvasRenderingContext2D,x:number,y:number,r:number,col:string,alpha='88'){const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col+alpha);g.addColorStop(.32,col+'44');g.addColorStop(1,col+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
function disk(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,col:string|CanvasGradient){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=col;c.fill();}
function rand(seed:number){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
export function paintRealm(c:CanvasRenderingContext2D,w:number,h:number,realm:Realm,variant:number){const r=realm,random=rand((variant+1)*227+REALMS.indexOf(r)*1841),ground=h*.52,cx=w/2;
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,r.sky);sky.addColorStop(.47,r.horizon);sky.addColorStop(.7,r.near);sky.addColorStop(1,'#070d18');c.fillStyle=sky;c.fillRect(0,0,w,h);
 glow(c,cx,ground*.58,w*.51,r.portal,'66');
 // Sculpted night sky / auroral bands, tiny distant star points.
 for(let i=0;i<95;i++){const x=random()*w,y=random()*ground*.89,rad=.45+random()*1.5;disk(c,x,y,rad,rad,i%8===0?r.accent:'#c5dfe879');}
 for(let i=0;i<4;i++){const y=ground*(.25+i*.065);const grad=c.createLinearGradient(0,y,0,y+70);grad.addColorStop(0,r.portal+'00');grad.addColorStop(.5,r.portal+'30');grad.addColorStop(1,r.portal+'00');c.fillStyle=grad;c.beginPath();c.moveTo(0,y+20);c.bezierCurveTo(w*.23,y-90,w*.53,y+75,w,y-24);c.lineTo(w,y+32);c.bezierCurveTo(w*.53,y+121,w*.23,y-32,0,y+63);c.closePath();c.fill();}
 const sunX=w*(variant===1?.22:variant===2?.52:.78),sunY=ground*.25,sunR=36+variant*7;glow(c,sunX,sunY,sunR*3.5,r.accent,'bb');
 const sun=c.createLinearGradient(sunX,sunY-sunR,sunX,sunY+sunR);sun.addColorStop(0,'#fffbe5');sun.addColorStop(.6,r.accent);sun.addColorStop(1,r.light);disk(c,sunX,sunY,sunR,sunR,sun);
 for(let i=0;i<9;i++)line(c,[[sunX-sunR+i*2,sunY+i*5-18],[sunX+sunR-i*2,sunY+i*5-18]],r.sky+'22',1);
 // Three layers of serrated terrain create genuine depth and silhouette.
 for(let depth=0;depth<3;depth++){const pts:P[]=[[0,ground]];for(let i=0;i<=22;i++){const x=i*w/22,y=ground-65-depth*18-(random()*48+Math.sin(i*.8+depth)*22);pts.push([x,y]);}pts.push([w,ground+10]);polygon(c,pts,depth===0?r.far:depth===1?r.near+'cd':r.near);for(let i=1;i<pts.length-1;i+=3){const a=pts[i]!,b=pts[i+1]!;line(c,[a,b],r.light+'28',.9);}}
 // One original landmark per world.
 if(r.theme==='jade'){
  for(let i=0;i<7;i++){const x=(i+.1)*w/7,h0=48+(i%3)*26,y=ground-h0-6;const roof:P[]=[[x-45,y+6],[x-24,y-8],[x,y-22],[x+24,y-8],[x+45,y+6],[x+31,y+12],[x-31,y+12]];polygon(c,roof,r.near,r.light+'66',1.2);c.fillStyle=r.near;c.fillRect(x-25,y+12,50,h0-9);line(c,[[x-17,y+14],[x-17,ground]],r.light+'6b',2);line(c,[[x+17,y+14],[x+17,ground]],r.light+'6b',2);glow(c,x,y+34,25,r.accent,'a0');disk(c,x,y+34,3,5,r.accent);}
 }else if(r.theme==='ember'){
  for(let i=0;i<10;i++){const x=(i+.25)*w/10,hi=38+random()*105;polygon(c,[[x-30,ground],[x-15,ground-hi],[x+1,ground-hi-21],[x+18,ground-hi],[x+36,ground]],r.near,r.light+'55',1.3);line(c,[[x-3,ground-hi],[x+5,ground-hi*.43],[x-4,ground]],r.light+'a1',1.6);glow(c,x,ground-6,45,r.portal,'77');}
 }else if(r.theme==='astral'){
  for(let i=0;i<9;i++){const x=(i+.4)*w/9,hi=35+random()*108;const g=c.createLinearGradient(x-16,ground-hi,x+20,ground);g.addColorStop(0,r.light+'cc');g.addColorStop(.4,r.far);g.addColorStop(1,r.near);polygon(c,[[x-19,ground],[x-22,ground-hi*.55],[x+6,ground-hi],[x+23,ground-hi*.51],[x+20,ground]],g,r.portal+'88',1.4);line(c,[[x+6,ground-hi],[x-2,ground]],r.accent+'99',1.3);}
 }else{
  for(let i=0;i<7;i++){const x=(i+.4)*w/7,hi=45+random()*90;polygon(c,[[x-37,ground],[x-15,ground-hi],[x,ground-hi-8],[x+15,ground-hi],[x+37,ground]],r.near,r.light+'88',1.4);for(let j=1;j<4;j++)line(c,[[x-37+j*6,ground-j*hi/4],[x+37-j*6,ground-j*hi/4]],r.accent+'59',1.2);}
 }
 // Central dimensional gateway: a solid ring with aligned etched glyphs.
 const gy=ground*.66,rx=w*.142,ry=ground*.32;glow(c,cx,gy,rx*1.9,r.portal,'66');
 c.save();c.strokeStyle=r.near;c.lineWidth=20;c.beginPath();c.ellipse(cx,gy,rx,ry,0,0,Math.PI*2);c.stroke();c.strokeStyle=r.light+'a0';c.lineWidth=2.4;c.beginPath();c.ellipse(cx,gy,rx+2,ry+4,0,0,Math.PI*2);c.stroke();c.strokeStyle=r.accent+'70';c.lineWidth=3;c.beginPath();c.ellipse(cx,gy,rx-13,ry-14,0,0,Math.PI*2);c.stroke();
 for(let n=0;n<16;n++){const a=n*Math.PI/8,x=cx+Math.cos(a)*rx,y=gy+Math.sin(a)*ry;polygon(c,[[x-3,y],[x,y-6],[x+3,y],[x,y+6]],n%3===0?r.accent:r.portal);};c.restore();
 // Luminous perspective floor, etched concentric seal geometry, textured tiles.
 const floor=c.createLinearGradient(0,ground,0,h);floor.addColorStop(0,r.floor);floor.addColorStop(.48,r.near);floor.addColorStop(1,'#080e18');c.fillStyle=floor;c.fillRect(0,ground,w,h-ground);
 glow(c,cx,ground+80,w*.40,r.light,'22');
 for(let i=-10;i<=10;i++)line(c,[[cx+i*14,ground],[cx+i*100,h]],r.light+'25',.9);
 for(let y=ground+6,d=5;y<h;y+=d,d*=1.46)line(c,[[0,y],[w,y]],r.accent+'29',1);
 const circleY=h*.77,circleX=w*.5;for(let i=0;i<4;i++){c.strokeStyle=i===0?r.light+'9e':r.accent+'59';c.lineWidth=i===0?2:.9;c.beginPath();c.ellipse(circleX,circleY,w*(.41-i*.064),h*(.115-i*.016),0,0,Math.PI*2);c.stroke();}
 for(let i=0;i<16;i++){const a=i*Math.PI/8,x=circleX+Math.cos(a)*w*.35,y=circleY+Math.sin(a)*h*.095;polygon(c,[[x-5,y],[x,y-6],[x+5,y],[x,y+6]],i%2?r.accent+'aa':r.light+'aa');}
 for(let i=0;i<110;i++){const x=random()*w,y=ground+random()*(h-ground);line(c,[[x,y],[x+3+random()*10,y+random()*2]],r.light+'14',.7);}
 // Foreground pylons and light strips provide parallax-like framing without expensive meshes.
 for(const side of [-1,1]){const x=cx+side*(w*.45);polygon(c,[[x-22,ground+9],[x-18,ground-110],[x-9,ground-128],[x+9,ground-128],[x+18,ground-110],[x+22,ground+9]],r.near,r.light+'90',1.1);line(c,[[x,ground-110],[x,ground-12]],r.portal,3);glow(c,x,ground-50,38,r.portal,'70');polygon(c,[[x-24,ground+8],[x+24,ground+8],[x+32,ground+18],[x-32,ground+18]],r.floor,r.accent+'99');}
 const vignette=c.createRadialGradient(cx,h*.47,w*.25,cx,h*.47,w*.78);vignette.addColorStop(0,'#0000');vignette.addColorStop(1,'#000b');c.fillStyle=vignette;c.fillRect(0,0,w,h);
}
