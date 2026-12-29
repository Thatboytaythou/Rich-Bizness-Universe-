import {StudioBattle,LANE_COLORS,LANE_NAMES} from './studio-showdown-engine';
export function createStudioArt(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d')!,w=720,h=790;
 canvas.width=w;canvas.height=h;
 const bg=document.createElement('canvas');bg.width=w;bg.height=h;const c=bg.getContext('2d')!;
 const fill=(x:number,y:number,ww:number,hh:number,color:string)=>{c.fillStyle=color;c.fillRect(x,y,ww,hh)};
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#080f23');g.addColorStop(.42,'#18243c');g.addColorStop(1,'#071519');fill(0,0,w,h,'#091421');c.fillStyle=g;c.fillRect(0,0,w,h);
 // Studio wall: acoustic baffles, skyline window, golden suspended lighting.
 for(let i=0;i<16;i++){fill(i*48,0,44,214,i%2?'#1b3140':'#101e2b');fill(i*48+4,0,2,214,'#36505b');}
 const windowG=c.createLinearGradient(0,25,0,175);windowG.addColorStop(0,'#10182d');windowG.addColorStop(1,'#355269');c.fillStyle=windowG;c.fillRect(128,24,464,156);
 for(let i=0;i<25;i++){const bh=18+(i*37)%100,x=130+i*18;fill(x,180-bh,14,bh,i%2?'#111b30':'#253449');for(let yy=185-bh;yy<165;yy+=14)fill(x+3,yy,3,3,i%4?'#e6c17a':'#65d4bc');}
 c.strokeStyle='#8aabac';c.lineWidth=4;c.strokeRect(128,24,464,156);fill(350,25,3,155,'#8aabac');
 for(const x of [30,626]){fill(x,42,64,119,'#071118');c.strokeStyle='#567174';c.strokeRect(x,42,64,119);for(const [y,r] of [[69,12],[118,22]] as const){const sp=c.createRadialGradient(x+32,y,2,x+32,y,r);sp.addColorStop(0,'#b6c1c2');sp.addColorStop(.28,'#121e27');sp.addColorStop(.8,'#2f4753');sp.addColorStop(1,'#070e15');c.fillStyle=sp;c.beginPath();c.arc(x+32,y,r,0,Math.PI*2);c.fill();}}
 for(let i=0;i<4;i++){const x=158+i*135;c.strokeStyle='#d5b36d';c.lineWidth=3;c.beginPath();c.moveTo(x,0);c.lineTo(x,17);c.stroke();const beam=c.createLinearGradient(x,22,x,173);beam.addColorStop(0,'#ffe1a43b');beam.addColorStop(1,'#ffe1a400');c.fillStyle=beam;c.beginPath();c.moveTo(x-10,22);c.lineTo(x+10,22);c.lineTo(x+70,173);c.lineTo(x-70,173);c.fill();fill(x-17,16,34,8,'#e8cb89');}
 // angled console and recording desk
 c.fillStyle='#14262e';c.beginPath();c.moveTo(60,187);c.lineTo(660,187);c.lineTo(714,252);c.lineTo(6,252);c.closePath();c.fill();c.strokeStyle='#7a9a92';c.stroke();for(let j=0;j<4;j++)for(let i=0;i<20;i++){fill(62+i*30,193+j*12,18,4,['#385e5b','#b59858','#455c70','#a6c3b8'][j]!);}
 const floor=c.createLinearGradient(0,246,0,h);floor.addColorStop(0,'#0c1925');floor.addColorStop(1,'#03080d');c.fillStyle=floor;c.fillRect(0,246,w,h-246);
 for(let i=0;i<5;i++){const x=36+i*162;c.strokeStyle='#33545b';c.beginPath();c.moveTo(360+(x-360)*.42,250);c.lineTo(x,h);c.stroke();}
 const laneX=(i:number)=>117+i*162,hitY=678,top=270;
 function draw(b:StudioBattle){
  ctx.drawImage(bg,0,0);const t=b.time,beat=60000/b.bpm,phase=(t%beat)/beat;
  ctx.fillStyle='#e8dcb6';ctx.font='800 28px system-ui';ctx.textAlign='center';ctx.fillText('RICH BIZNESS  /  STUDIO A',360,214);
  // spectrum display
  for(let i=0;i<46;i++){const v=7+Math.abs(Math.sin(i*.6+t*.006)*Math.cos(i*.27+t*.002))*28;ctx.fillStyle=i%6===0?'#e4bd76':'#4ab5a3';ctx.fillRect(84+i*12,249-v,6,v);}
  for(let i=0;i<4;i++){const x=laneX(i),color=LANE_COLORS[i]!,flash=b.lastHitLane===i?Math.max(0,1-(t-b.hitAt)/220):0;
   const track=ctx.createLinearGradient(0,top,0,hitY+55);track.addColorStop(0,'#0d19275a');track.addColorStop(1,color+'29');ctx.fillStyle=track;ctx.beginPath();ctx.moveTo(360+(x-360)*.75-48,top);ctx.lineTo(360+(x-360)*.75+48,top);ctx.lineTo(x+70,hitY+50);ctx.lineTo(x-70,hitY+50);ctx.closePath();ctx.fill();ctx.strokeStyle=color+'55';ctx.lineWidth=2;ctx.stroke();
   if(flash){ctx.fillStyle=color+Math.round(flash*60).toString(16).padStart(2,'0');ctx.fill();}
   ctx.strokeStyle=color;ctx.lineWidth=3+flash*5;ctx.beginPath();ctx.roundRect(x-67,hitY-24,134,48,10);ctx.stroke();ctx.fillStyle=color;ctx.font='800 17px system-ui';ctx.fillText(LANE_NAMES[i]!,x,hitY+68);
  }
  for(const n of b.notes){if(n.state!=='pending')continue;const delta=n.at-t;if(delta>1900||delta<-b.window)continue;const p=1-delta/1900,y=top+p*(hitY-top),x=360+(laneX(n.lane)-360)*(.75+.25*p),ww=27+p*35,color=LANE_COLORS[n.lane]!;
   ctx.shadowColor=color;ctx.shadowBlur=18;ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x-ww,y-14,ww*2,28,8);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#f8ffff';ctx.fillRect(x-ww+5,y-9,ww*2-10,2);ctx.fillStyle='#0b1b24';ctx.font='bold 15px system-ui';ctx.fillText(['A','S','K','L'][n.lane]!,x,y+5);}
  ctx.fillStyle='#102835';ctx.fillRect(36,751,648,13);ctx.fillStyle='#f1cc85';ctx.fillRect(36,751,648*(1-phase),13);
  if(t-b.hitAt<450){const alpha=Math.max(0,1-(t-b.hitAt)/450);ctx.globalAlpha=alpha;ctx.strokeStyle=LANE_COLORS[b.lastHitLane]!;for(let i=0;i<4;i++){ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(laneX(b.lastHitLane),hitY,20+(1-alpha)*100+i*12,10+(1-alpha)*25+i*5,0,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=1;}
  const a=Math.max(0,1-(t-b.fxAt)/1000);if(a>0){const gold=b.fx==='GOLD RECORD',color=gold?'#ffd78c':'#62f3d0';ctx.globalAlpha=a;ctx.strokeStyle=color;for(let i=0;i<8;i++){ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(360,432,35+(1-a)*280+i*19,25+(1-a)*190+i*11,i*.39,0,Math.PI*2);ctx.stroke();}ctx.fillStyle=color;ctx.font='900 48px system-ui';ctx.fillText(b.fx,360,410);ctx.globalAlpha=1;}
 }
 return {draw};
}
