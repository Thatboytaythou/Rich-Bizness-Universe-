// A painted view, not a second 3D district. One 512×128 texture and two triangles
// give the Residence a distant landmark and keep the City out of its render loop.
export function paintMoneyRoadSkyline(canvas:HTMLCanvasElement):void{
 canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const sky=ctx.createLinearGradient(0,0,0,128);
 sky.addColorStop(0,'#08182c');sky.addColorStop(.50,'#184640');sky.addColorStop(.72,'#91a573');sky.addColorStop(1,'#102c34');
 ctx.fillStyle=sky;ctx.fillRect(0,0,512,128);
 const glow=ctx.createRadialGradient(302,73,0,302,73,115);
 glow.addColorStop(0,'#f3c2777a');glow.addColorStop(1,'#f3c27700');
 ctx.fillStyle=glow;ctx.fillRect(0,0,512,128);
 let state=16947;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 for(let tier=0;tier<3;tier++){
  const horizon=83+tier*11;
  for(let x=-4;x<512;){
   const width=5+Math.floor(random()*(8+tier*7)),height=5+Math.floor(random()*(25+tier*8)),top=horizon-height;
   ctx.fillStyle=['#315456','#1b3d42','#102b32'][tier]!;
   ctx.fillRect(x,top,width,height+22);
   if(tier>0)for(let row=top+3;row<horizon-2;row+=4)for(let k=x+2;k<x+width-1;k+=4){
    if(random()>.53){ctx.fillStyle=random()>.72?'#f0ca7b':'#5fbba0';ctx.fillRect(k,row,1,1);}
   }
   x+=width+1+Math.floor(random()*5);
  }
 }
 // Omni Spire: tapering stepped crown and three emerald seams.
 ctx.fillStyle='#10262d';ctx.beginPath();ctx.moveTo(271,106);ctx.lineTo(281,39);ctx.lineTo(288,39);ctx.lineTo(292,26);ctx.lineTo(295,26);ctx.lineTo(298,8);ctx.lineTo(302,26);ctx.lineTo(307,26);ctx.lineTo(310,39);ctx.lineTo(317,39);ctx.lineTo(328,106);ctx.closePath();ctx.fill();
 ctx.strokeStyle='#83d6b5';ctx.lineWidth=1;
 for(const x of [290,299,308]){ctx.beginPath();ctx.moveTo(x,43);ctx.lineTo(x+(x-299)*.6,100);ctx.stroke();}
 ctx.fillStyle='#e6c279';ctx.fillRect(297,8,2,3);
 ctx.fillStyle='#0b222c';ctx.fillRect(0,105,512,23);
 for(let i=0;i<105;i++){
  const x=Math.floor(random()*512),y=109+Math.floor(random()*18);
  ctx.fillStyle=i%4===0?'#d9b86969':'#62b49b4c';ctx.fillRect(x,y,2+Math.floor(random()*10),1);
 }
}
