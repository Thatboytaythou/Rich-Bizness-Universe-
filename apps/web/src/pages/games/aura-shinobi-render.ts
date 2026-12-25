import {artSpec, type Actor, type ShinobiDuel, type Effect, type Seat} from './aura-shinobi-engine';
const W=720,H=410,GROUND=315,PI=Math.PI;
type Point=[number,number];
const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
function line(c:CanvasRenderingContext2D,points:Point[],color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(...p):c.moveTo(...p);c.stroke();}
function poly(c:CanvasRenderingContext2D,points:Point[],color:string|CanvasGradient,stroke?:string){c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,PI*2);c.fill();}
function background(c:CanvasRenderingContext2D,stage:number){const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#080e24');sky.addColorStop(.46,stage%2?'#24485e':'#342c54');sky.addColorStop(.77,'#0b202b');sky.addColorStop(1,'#061416');c.fillStyle=sky;c.fillRect(0,0,W,H);
 const moon=c.createRadialGradient(500,78,8,500,78,126);moon.addColorStop(0,'#ffffed');moon.addColorStop(.25,'#c9deeb');moon.addColorStop(.27,'rgba(166,214,229,.28)');moon.addColorStop(1,'rgba(98,190,222,0)');c.fillStyle=moon;c.fillRect(370,-40,260,250);
 for(let i=0;i<57;i++){const x=(i*137.51+53)%W,y=(i*89.61)%176;ellipse(c,x,y,i%7===0?1.2:.55,i%7===0?1.2:.55,i%7===0?'#dbf6ef':'#7089a0');}
 for(let j=0;j<3;j++){const pts:Point[]=[[0,250-j*5]];for(let i=0;i<13;i++)pts.push([i*61,160+j*19+Math.sin(i*1.8+j*2)*24+Math.sin(i*.8)*16]);pts.push([W,282],[0,282]);poly(c,pts,['#25405d','#152f43','#0e2336'][j]!);}
 // Layered torii rooftops and distant lanterns: all original vector artwork.
 for(let i=0;i<7;i++){const x=i*132-38,h=75+(i%3)*15,y=260-h;poly(c,[[x,y+4],[x+64,y-20],[x+128,y+4],[x+103,y+14],[x+25,y+14]],'#0b1a27','#365263');c.fillStyle='#10242e';c.fillRect(x+17,y+14,94,h-10);c.fillStyle='#1c3940';for(let n=0;n<3;n++)c.fillRect(x+24+n*28,y+24,8,h-25);for(let n=0;n<2;n++){const lx=x+45+n*40;ellipse(c,lx,y+43,4,6,'#ffc66b');}}
 const fog=c.createLinearGradient(0,200,0,300);fog.addColorStop(0,'#a4d4d000');fog.addColorStop(.6,'#659d9d34');fog.addColorStop(1,'#1b303a00');c.fillStyle=fog;c.fillRect(0,200,W,100);
 const ground=c.createLinearGradient(0,272,0,H);ground.addColorStop(0,'#253b40');ground.addColorStop(.5,'#11282b');ground.addColorStop(1,'#081618');c.fillStyle=ground;c.fillRect(0,272,W,H-272);
 for(let i=-7;i<15;i++)line(c,[[360+i*38,272],[360+i*108,H]],'#385859',.8);
 for(let y=280,d=7;y<H;y+=d,d*=1.42)line(c,[[0,y],[W,y]],'#3b5a5a',.8);
 ellipse(c,360,335,220,30,'#153d4055');c.strokeStyle='#66b6a64d';c.lineWidth=1;c.beginPath();c.ellipse(360,333,237,38,0,0,PI*2);c.stroke();c.beginPath();c.ellipse(360,333,178,25,0,0,PI*2);c.stroke();
 line(c,[[0,270],[W,270]],'#7eb4b95e',1.2);
 for(const x of [20,700]){line(c,[[x,274],[x,153]],'#11151b',9);line(c,[[x-13,155],[x+13,155]],'#1c2c36',5);ellipse(c,x,170,6,8,'#ffda7b');}
}
function limb(c:CanvasRenderingContext2D,root:Point,mid:Point,end:Point,skin:string,accent:string,back=false){line(c,[root,mid,end],'#020711',back?19:22);line(c,[root,mid],back?'#263348':skin,back?13:16);line(c,[mid,end],back?'#151e30':accent,back?10:13);line(c,[root,mid],back?'#4b5368':'#a4b5ca',2);ellipse(c,end[0],end[1],7,7,back?'#3f495a':'#e2c3a3');}
function fighter(c:CanvasRenderingContext2D,a:Actor,t:number,reduced:boolean){
 const x=a.x/100*W,y=GROUND-a.y*2.2,[glow,armor,white]=a.fighter.palette,p=a.pose,walk=p==='walk'?Math.sin(t*.013):0;
 const atk=a.attack,phase=atk?clamp((t-atk.at)/artSpec(a.fighter,atk.art).wind):0,follow=atk?clamp((t-atk.at-artSpec(a.fighter,atk.art).wind)/(artSpec(a.fighter,atk.art).active+artSpec(a.fighter,atk.art).end)):0;
 const extension=atk?Math.sin(phase*PI*.5)*(1-follow):0,wind=atk?Math.sin(phase*PI)*(1-follow):0;
 const crouch=p==='crouch'?17:p==='hurt'?6:0,bob=reduced?0:p==='idle'?Math.sin(t*.004)*2:walk*2;
 // Ground shadow stays on ground, so standing, aerial and knockback are legible at phone scale.
 ellipse(c,x,GROUND+4,22-Math.min(a.y*.2,12),6,'#01070bc0');
 c.save();c.translate(x,y);c.scale(a.facing*1.22,1.22);c.translate(0,crouch+bob);
 if(a.dashUntil>t&&!reduced){for(let i=1;i<5;i++){c.globalAlpha=.18/i;ellipse(c,-i*13,-48,19,38,glow);}c.globalAlpha=1;}
 const lean=p==='clash'?.16:p==='hurt'?-0.22:p==='dash'?.34:p==='guard'?.06:wind*-.11+extension*.16;c.rotate(lean);
 const hip:Point=[0,-43],shoulder:Point=[0,-86];
 let kneeBack:Point=[-15+walk*12,-24],footBack:Point=[-18+walk*22,-3],kneeFront:Point=[15-walk*13,-25],footFront:Point=[20-walk*22,-3];
 if(p==='air'||a.y>2){kneeBack=[-18,-24];footBack=[-29,-34];kneeFront=[20,-36];footFront=[25,-22];}
 if(p==='crouch'){kneeFront=[19,-23];footFront=[31,-15];kneeBack=[-19,-13];footBack=[-19,-1];}
 if(p==='low'){kneeFront=[18+extension*25,-28];footFront=[24+extension*42,-13];}
 if(p==='kick'){kneeFront=[12+extension*26,-45-extension*15];footFront=[23+extension*53,-43-extension*26];}
 let armBack:Point=[-17,-67],handBack:Point=[-23,-54],armFront:Point=[17,-65],handFront:Point=[22,-55];
 if(p==='clash'){armBack=[12,-73];handBack=[31,-72];armFront=[15,-67];handFront=[41,-68];}
 if(p==='guard'){armBack=[-2,-74];handBack=[12,-99];armFront=[20,-79];handFront=[8,-96];}
 if(p==='light'||p==='heavy'){armFront=[13+extension*22,-78-extension*(p==='heavy'?12:0)];handFront=[15+extension*49,-77-extension*(p==='heavy'?33:3)];armBack=[-18-wind*10,-70];handBack=[-13-wind*14,-85];}
 if(p==='technique'||p==='ultimate'){armFront=[15+extension*20,-67-extension*15];handFront=[25+extension*32,-68-extension*15];armBack=[-22,-70];handBack=[-18+extension*35,-83];}
 if(p==='dash'){armBack=[-20,-75];handBack=[-35,-58];armFront=[17,-79];handFront=[28,-89];}
 const mantle:Point[]=[[-13,-84],[-27-walk*3,-55],[-22-wind*8,-29],[-37-extension*9,-39],[-30,-83]];
 poly(c,mantle,'#0b1526',armor);
 limb(c,hip,kneeBack,footBack,armor,'#172333',true);limb(c,hip,kneeFront,footFront,'#17283c',armor);
 // Boots are separate from articulated legs.
 line(c,[footBack,[footBack[0]+9,footBack[1]+1]],'#050a13',11);line(c,[footFront,[footFront[0]+12,footFront[1]]],'#101726',12);line(c,[[footFront[0]-2,footFront[1]-2],[footFront[0]+10,footFront[1]-2]],glow,2);
 limb(c,[-12,-83],armBack,handBack,armor,'#1a2c45',true);
 const chest=c.createLinearGradient(-18,-84,18,-42);chest.addColorStop(0,'#f0fbff');chest.addColorStop(.13,glow);chest.addColorStop(.45,armor);chest.addColorStop(1,'#162231');
 poly(c,[[-16,-85],[13,-86],[20,-67],[12,-42],[-13,-42],[-21,-65]],'#080f1c',white);
 poly(c,[[-13,-81],[11,-82],[15,-67],[8,-47],[-9,-47],[-16,-66]],chest);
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
 if(p==='hurt'){c.globalAlpha=.45;ellipse(c,0,-66,25,49,'#ffffff');c.globalAlpha=1;}
 if(p==='guard'){c.strokeStyle=glow;c.lineWidth=2.5;c.globalAlpha=.7;c.beginPath();c.ellipse(8,-59,30,56,0,-PI*.52,PI*.52);c.stroke();c.globalAlpha=1;}
 if(atk&&(p==='technique'||p==='ultimate')&&phase<1){ellipse(c,handFront[0],handFront[1],6+phase*12,6+phase*12,glow);ellipse(c,handFront[0],handFront[1],4+phase*6,4+phase*6,white);}
 c.restore();
}
function fx(c:CanvasRenderingContext2D,e:Effect,d:ShinobiDuel,reduced:boolean){const age=d.time-e.at,a=clamp(1-age/820),x=e.x/100*W,y=GROUND-e.y*2.2-(e.art==='low'?26:e.art==='heavy'?104:76),[glow,,white]=d.actors[e.seat].fighter.palette;if(age<0||a<=0)return;c.save();c.globalAlpha=a;
 if(e.kind==='cast'){
  if(age>artSpec(d.actors[e.seat].fighter,e.art??'technique').wind+160){c.restore();return;}
  const r=12+age*.11;const actor=d.actors[e.seat],target=d.actors[(1-e.seat) as Seat],spec=artSpec(actor.fighter,e.art??'technique'),distance=clamp((target.x-e.x)*e.dir,0,spec.range),tx=x+distance*e.dir/100*W,ty=GROUND-target.y*2.2-76,travel=clamp(age/spec.wind),px=x+(tx-x)*travel,py=y+(ty-y)*travel;
  if(d.actors[e.seat].fighter.style==='storm'){for(let n=0;n<4;n++)line(c,[[x,y+n*3],[px-30,py-20+n*9],[px,py]],n%2?white:glow,2+n%2);}
  else if(d.actors[e.seat].fighter.style==='shadow'){c.fillStyle='#180a2e';c.beginPath();c.arc(px,py,22,0,PI*2);c.fill();c.strokeStyle=glow;c.lineWidth=4;c.beginPath();c.arc(px,py,25,age*.014,age*.014+PI*1.6);c.stroke();}
  else if(d.actors[e.seat].fighter.style==='gold'){for(let n=0;n<3;n++)line(c,[[px-25+n*5,py+25],[px+18+n*4,py-24]],glow,4);}
  else {for(let n=0;n<5;n++)ellipse(c,px+Math.sin(n*2+age*.01)*25,py+Math.cos(n*1.4)*15,13,10,glow+'88');}
  ellipse(c,px,py,9,9,white);if(e.art==='ultimate'){c.strokeStyle=glow;c.lineWidth=5;c.beginPath();c.arc(px,py,Math.min(60,r),0,PI*2);c.stroke();}
 }else if(e.kind==='hit'||e.kind==='guard'||e.kind==='perfect'||e.kind==='clash'){
  const strength=e.kind==='clash'?2.2:e.art==='ultimate'?1.5:e.art==='technique'?1.25:1,r=(9+age*.12)*strength;const color=e.kind==='hit'||e.kind==='clash'?glow:'#d8ffff';
  c.strokeStyle=color;c.lineWidth=3*a+1;c.beginPath();c.ellipse(x,y,r,r*.68,0,0,PI*2);c.stroke();
  if(!reduced){const count=e.kind==='clash'?26:e.art==='ultimate'?22:12;for(let i=0;i<count;i++){const angle=i*2.399,dist=age*.16*(.5+(i%4)*.3)*strength;line(c,[[x+Math.cos(angle)*dist*.6,y+Math.sin(angle)*dist*.6],[x+Math.cos(angle)*dist,y+Math.sin(angle)*dist]],i%3===0?white:color,2+(i%2));}}
  if(e.amount!==undefined){c.font='bold 17px system-ui';c.textAlign='center';c.fillStyle=white;c.fillText(e.kind==='perfect'?'PERFECT':e.kind==='clash'&&e.amount===0?'DRAW':String(e.amount),x,y-35-age*.035);}
 }else if(e.kind==='dash'||e.kind==='jump'){if(!reduced){for(let i=0;i<4;i++)ellipse(c,x-e.dir*(i*14+age*.06),GROUND-7,15+i*4,4,glow+'44');}}
 c.restore();}
function drawClash(c:CanvasRenderingContext2D,d:ShinobiDuel,reduced:boolean,time=d.time){
 const duel=d.clash;if(!duel)return;
 const [a,b]=d.actors,colors=[a.fighter.palette[0],b.fighter.palette[0]],balance=clamp((duel.taps[0]-duel.taps[1])/22,-1,1),direction=a.x<b.x?1:-1,center=duel.center*W/100+balance*direction*31,y=GROUND-87;
 const pulse=reduced?1:1+Math.sin(time*.023)*.12;
 c.save();const shade=c.createRadialGradient(center,y,18,center,y,240);shade.addColorStop(0,'#defbff35');shade.addColorStop(.55,'#09132155');shade.addColorStop(1,'#030717aa');c.fillStyle=shade;c.fillRect(0,0,W,H);
 for(const [i,f] of [a,b].entries()){const px=f.x/100*W,facing=f.facing,color=colors[i]!;const glow=c.createRadialGradient(px,y,4,px,y,91);glow.addColorStop(0,color+'a8');glow.addColorStop(.45,color+'3b');glow.addColorStop(1,color+'00');c.fillStyle=glow;c.fillRect(px-100,y-100,200,200);c.globalAlpha=.85;
  for(let j=0;j<3;j++){const width=10+j*9,offset=Math.sin(j*2+time*.013)*(reduced?0:8);line(c,[[px+facing*22,y-3+offset],[center-facing*16,y+offset]],color,width);c.globalAlpha=.30;}
  c.globalAlpha=.9;line(c,[[px+facing*24,y],[center,y]],'#ffffff',3);c.globalAlpha=1;
 }
 const core=c.createRadialGradient(center,y,2,center,y,64*pulse);core.addColorStop(0,'#ffffff');core.addColorStop(.17,'#e7fbff');core.addColorStop(.32,'#e6e0ff');core.addColorStop(.55,colors[balance>=0?0:1]!+'b5');core.addColorStop(1,'#ffffff00');c.fillStyle=core;c.fillRect(center-70,y-70,140,140);
 const phase=reduced?0:time*.008;for(let i=0;i<3;i++){c.strokeStyle=colors[i%2]!;c.globalAlpha=.72-i*.15;c.lineWidth=3-i*.5;c.beginPath();c.ellipse(center,y,(28+i*12)*pulse,(18+i*8)*pulse,phase+i*.65,0,PI*1.72);c.stroke();}
 if(!reduced){for(let i=0;i<16;i++){const angle=i*PI/8+phase,rad=31+Math.sin(i*2+phase*2)*9,dist=rad+16+(i%3)*8;line(c,[[center+Math.cos(angle)*rad,y+Math.sin(angle)*rad],[center+Math.cos(angle)*dist,y+Math.sin(angle)*dist]],colors[i%2]!,2);}}
 c.globalAlpha=1;c.restore();
}
export function createShinobiRenderer(canvas:HTMLCanvasElement){const c=canvas.getContext('2d');if(!c)throw Error('Arena canvas unavailable');let backdrop:HTMLCanvasElement|null=null,stage=-1,scale='';
 const resize=()=>{const ratio=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));const cap=Math.min(1,Math.sqrt(650000/(w*h)));const width=Math.round(w*cap),height=Math.round(h*cap);if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}};const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 return {resize,draw(d:ShinobiDuel,visualTime=d.time){if(!backdrop||stage!==d.stage){stage=d.stage;backdrop=document.createElement('canvas');backdrop.width=W;backdrop.height=H;const ctx=backdrop.getContext('2d');if(ctx)background(ctx,stage);}
   c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);c.drawImage(backdrop,0,0);const [a,b]=d.actors;
   fighter(c,a,d.time,reduced.matches);fighter(c,b,d.time,reduced.matches);drawClash(c,d,reduced.matches,visualTime);for(const e of d.effects)fx(c,e,d,reduced.matches);
   c.setTransform(1,0,0,1,0,0);const next=(canvas.width/W).toFixed(2);if(next!==scale){scale=next;canvas.dataset.renderScale=next;}
 },dispose(){observer.disconnect();backdrop=null}};
}
