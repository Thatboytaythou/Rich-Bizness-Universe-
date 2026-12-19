/** Static artwork and bounded sprite sheets for real-time 2D games. */
type Brush=(ctx:CanvasRenderingContext2D,w:number,h:number)=>void;
type CanvasBox={width:number;height:number};
function surface(w:number,h:number,brush:Brush,opaque=false){
 const layer=document.createElement('canvas');layer.width=w;layer.height=h;
 const ctx=layer.getContext('2d',opaque?{alpha:false}:undefined);
 if(ctx)brush(ctx,w,h);
 return layer;
}
// Change only the backing buffer, never the logical court, input, or clocks.
const DRAW_SCALES=[1,.82,.66] as const;
const DRAW_QUALITIES=['sharp','balanced','steady'] as const;
const PACE_WINDOW=24;
export function createArcadeScene(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,paint:Brush,densityCap:number){
 let width=0,height=0,baseDensity=0,layer:HTMLCanvasElement|null=null;
 let quality=0,previousFrame:number|undefined,frames=0,late=0,transition=0,cleanWindows=0;
 const setBuffer=()=>{
  const d=Math.min(baseDensity,Math.max(1,baseDensity*DRAW_SCALES[quality]!));
  const nextWidth=Math.max(1,Math.floor(width*d)),nextHeight=Math.max(1,Math.floor(height*d));
  if(canvas.width!==nextWidth)canvas.width=nextWidth;
  if(canvas.height!==nextHeight)canvas.height=nextHeight;
  ctx.setTransform(nextWidth/width,0,0,nextHeight/height,0,0);
  canvas.dataset.sceneQuality=DRAW_QUALITIES[quality]!;
 };
 const resetSample=()=>{previousFrame=undefined;frames=late=transition=cleanWindows=0;};
 function sample(time:number){
  const previous=previousFrame;
  previousFrame=time;
  if(previous===undefined)return;
  const delta=time-previous;
  if(delta<=0||delta>450){frames=late=transition=cleanWindows=0;return;}
  if(delta>=25)late++;
  if(delta>=21)transition++;
  if(++frames<PACE_WINDOW)return;
  // Downshift on sustained jank, recover only after multiple clean windows.
  // A skipped frame, a resize, or returning from a background tab can't change quality alone.
  if(late>=9){
   cleanWindows=0;
   if(quality<DRAW_SCALES.length-1){quality++;setBuffer();}
  }else if(transition<=2){
   if(quality>0&&++cleanWindows>=4){quality--;cleanWindows=0;setBuffer();}
  }else cleanWindows=0;
  frames=late=transition=0;
 }
 return {
  get box():CanvasBox{return {width,height}},
  resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w<1||h<1)return false;
   const d=Math.min(window.devicePixelRatio||1,densityCap,Math.sqrt(1100000/(w*h)));
   if(width===w&&height===h&&baseDensity===d)return false;
   width=w;height=h;baseDensity=d;resetSample();setBuffer();
   const s=Math.min(d,1.5,Math.sqrt(580000/(w*h)));
   layer=surface(Math.max(1,Math.floor(w*s)),Math.max(1,Math.floor(h*s)),(c,x,y)=>{
    c.scale(x/w,y/h);paint(c,w,h);
   },true);
   canvas.dataset.sceneReady='true';
   return true;
  },
  draw(activeFrameTime?:number){
   if(!layer)return;
   if(activeFrameTime!==undefined&&Number.isFinite(activeFrameTime))sample(activeFrameTime);
   else resetSample();
   ctx.drawImage(layer,0,0,width,height);
  }
 };
}
const poly=(c:CanvasRenderingContext2D,points:number[],fill:string|CanvasGradient)=>{
 c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.closePath();c.fillStyle=fill;c.fill();
};
function glow(c:CanvasRenderingContext2D,x:number,y:number,r:number,color:string){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function band(c:CanvasRenderingContext2D,y:number,h:number,colors:string[]){
 const g=c.createLinearGradient(0,y,0,y+h);colors.forEach((color,index)=>g.addColorStop(index/(colors.length-1),color));return g;
}
export function paintRunnerCity(c:CanvasRenderingContext2D,w:number,h:number){
 c.fillStyle=band(c,0,h,['#052027','#0c3c30','#081114']);c.fillRect(0,0,w,h);
 glow(c,w*.48,h*.22,w*.53,'#3bdb9366');glow(c,w*.81,h*.32,w*.37,'#ee953c40');
 const horizon=h*.38;
 for(let layer=0;layer<2;layer++)for(let i=0;i<19;i++){
  const step=w/17,x=(i-1)*step+(layer?step*.4:0),wide=step*(.49+((i*13)%7)*.07);
  const top=horizon-h*(.06+((i*7+layer*5)%13)*.011+(layer===0?.04:0));
  c.fillStyle=layer?'#081319':'#0a2530';c.fillRect(x,top,wide,horizon-top+11);
  c.fillStyle=layer?'#60cc9160':'#b2fff72f';c.fillRect(x,top,wide,1);
  for(let y=top+7;y<horizon;y+=8)for(let j=0;j<3;j++){
   if((i+j*3+Math.round(y))%4===0)continue;
   c.fillStyle=(j+i)%5?'#6ff2ba43':'#ffd46d98';c.fillRect(x+2+j*(wide-3)/3,y,Math.max(1,wide*.1),2);
  }
 }
 const sx=w*.53;
 poly(c,[sx-12,horizon,sx-10,h*.15,sx-4,h*.12,sx,h*.075,sx+5,h*.13,sx+10,h*.15,sx+16,horizon],band(c,0,horizon,['#d5eeb5','#1b5a47','#081d24']));
 c.fillStyle='#fff0ad';c.fillRect(sx-1,h*.078,2,h*.065);
 c.fillStyle='#15ebb269';c.fillRect(sx+3,h*.16,2,h*.20);
 const roadStart=.28, roadHalf=.16+.32*roadStart;
 poly(c,[w*(.5-roadHalf),h*roadStart,w*(.5+roadHalf),h*roadStart,w*.98,h,w*.02,h],band(c,h*roadStart,h*(1-roadStart),['#263a35','#18332c','#071115']));
 for(const side of [-1,1]){
  const edge=(k:number)=>w/2+side*w*k;
  poly(c,[edge(roadHalf-.005),h*roadStart,edge(roadHalf+.006),h*roadStart,edge(.48),h,edge(.467),h],band(c,h*roadStart,h*(1-roadStart),['#52a487','#d9c96c','#26786c']));
 }
 for(let j=1;j<=12;j++){const y=h*(.28+.72*(j/12)**1.6);c.fillStyle=j%3?'#bdf9cd08':'#aeedb518';c.fillRect(w*(.34-y/h*.30),y,w*(.32+y/h*.60),1);}
}
export function paintDJStage(c:CanvasRenderingContext2D,w:number,h:number){
 c.fillStyle=band(c,0,h,['#140e33','#0b2037','#050b20']);c.fillRect(0,0,w,h);
 glow(c,w*.12,h*.22,w*.54,'#8d50f966');glow(c,w*.85,h*.3,w*.52,'#27f8bb50');
 for(let i=0;i<4;i++){
  const x=i*w/4,lane=w/4;
  poly(c,[x+lane*.28,0,x+lane*.72,0,x+lane*.96,h,x+lane*.04,h],band(c,0,h,i%2?['#57336588','#1d183e88','#16172c']:['#12676666','#10444f88','#0b222b']));
  c.fillStyle=i%2?'#a676df4d':'#46edbb40';
  c.fillRect(x,0,1,h);
  for(let j=1;j<=14;j++){const y=h*(j/14)**1.45;c.fillStyle=j%4?'#a7d9ff12':'#dffaff20';c.fillRect(x+lane*.16,y,lane*.68,1);}
 }
 for(const x of [w*.16,w*.84]){
  c.strokeStyle='#fe86ff45';c.lineWidth=1;
  for(let j=1;j<=5;j++){c.beginPath();c.arc(x,h*.12,w*.045*j,0,Math.PI*2);c.stroke();}
 }
}
export function runnerSprites(){
 const colors={cash:'#e7b94d',boost:'#49f8b1',magnet:'#72daff',car:'#ff6686',barrier:'#ffb45e',runner:'#88efb0',rush:'#ffe47e'};
 const sprites=(Object.keys(colors) as (keyof typeof colors)[]).map(key=>[key,surface(96,96,(c)=>{
  const color=colors[key];glow(c,48,50,47,color+'59');
  if(key==='runner'||key==='rush'){
   poly(c,[48,7,60,15,63,31,76,40,70,63,62,65,60,88,48,82,39,90,33,66,26,63,21,40,35,29,36,15],band(c,8,80,['#f3ffe5',color,'#19364b']));
   poly(c,[38,24,59,20,59,30,41,34], '#031221');
   poly(c,[34,44,48,51,63,40,58,57,48,63,38,56], '#112233');
   c.strokeStyle='#eafdc4';c.lineWidth=2;c.beginPath();c.moveTo(29,44);c.lineTo(34,59);c.moveTo(67,43);c.lineTo(61,61);c.stroke();
  }else if(key==='car'||key==='barrier'){
   poly(c,key==='car'?[14,66,17,38,30,24,37,16,60,16,67,24,80,38,83,66,71,77,24,77]:[9,36,85,36,85,62,9,62],band(c,17,63,['#fff1cc',color,'#3a1425']));
   c.fillStyle='#11182a';
   if(key==='car'){poly(c,[34,29,63,29,71,43,27,43],'#142436');for(const x of [23,66]){c.fillRect(x,62,9,16);c.fillStyle='#fff5da';c.fillRect(x,48,9,5);c.fillStyle='#11182a';}}
   else for(let j=0;j<6;j++)poly(c,[12+j*12,38,18+j*12,38,24+j*12,60,18+j*12,60],'#42223b');
  }else{
   poly(c,[48,8,71,17,85,37,83,62,65,80,46,86,21,75,11,55,13,29,28,15],band(c,9,77,['#fffdda',color,'#193442']));
   c.strokeStyle='#fffdeb';c.lineWidth=2;c.beginPath();c.arc(48,47,27,0,Math.PI*2);c.stroke();
   c.fillStyle='#101728';c.font='900 30px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(key==='cash'?'$':key==='boost'?'↟':'◎',48,47);
  }
 })] as const);
 return Object.fromEntries(sprites) as Record<keyof typeof colors,HTMLCanvasElement>;
}
export const DJ_LANE_COLORS=['#43f3b6','#ffc959','#b791ff','#70ceff'] as const;
export function djSprites(){
 return DJ_LANE_COLORS.map(color=>surface(128,48,c=>{
  glow(c,64,23,47,color+'74');
  poly(c,[16,8,112,8,123,23,112,39,16,39,5,23],band(c,8,31,['#fff3e9',color,'#17263e']));
  poly(c,[20,12,108,12,117,22,107,34,20,34,10,23],'#152e4b');
  c.fillStyle=color;c.fillRect(25,19,78,5);c.fillStyle='#f5fcff';c.fillRect(32,20,64,2);
 }));
}

/** After-hours Money Road terrace; the middle stays dim for readable targets. */
export function paintCashRooftop(c:CanvasRenderingContext2D,w:number,h:number){
 c.fillStyle=band(c,0,h,['#071221','#153339','#172528','#06141b']);c.fillRect(0,0,w,h);
 glow(c,w*.77,h*.19,w*.48,'#dfaa5652');glow(c,w*.18,h*.37,w*.45,'#37d9a73f');
 const horizon=h*.64;
 for(let layer=0;layer<2;layer++)for(let i=0;i<19;i++){
  const step=w/17,x=(i-1)*step+(layer?step*.35:0),wide=step*(.48+(i*13%7)*.06);
  const top=horizon-h*(.09+((i*11+layer*7)%17)*.018+(layer?0:.08));
  c.fillStyle=layer?'#0b1b24':'#17313a';c.fillRect(x,top,wide,horizon-top+2);
  c.fillStyle=layer?'#92c5aa66':'#b5dfc937';c.fillRect(x,top,wide,1);
  for(let row=0;top+6+row*8<horizon;row++)for(let col=0;col<3;col++){
   if((i*3+row+col*4)%7<3)continue;
   c.fillStyle=(i+row+col)%7?'#78bdab39':'#f4c0799c';c.fillRect(x+wide*(.14+col*.26),top+6+row*8,Math.max(1,wide*.12),1.5);
  }
 }
 const spire=w*.77;
 poly(c,[spire-w*.026,horizon,spire-w*.02,h*.29,spire-w*.007,h*.25,spire,h*.13,spire+w*.006,h*.25,spire+w*.019,h*.29,spire+w*.028,horizon],band(c,h*.22,h*.42,['#dfb975','#245857','#0a1b25']));
 c.fillStyle='#ffe0a5';c.fillRect(spire-.7,h*.14,1.4,h*.067);
 c.fillStyle='#77dfc7';c.fillRect(spire+w*.005,h*.31,1,h*.26);
 poly(c,[0,h*.67,w,h*.67,w,h,0,h],band(c,h*.67,h*.33,['#314746','#172c31','#0b1921']));
 for(let i=0;i<14;i++){
  const bx=i*w/13;c.strokeStyle=i%3?'#94c6a324':'#f0b96945';c.lineWidth=1;c.beginPath();c.moveTo(w*.5+(bx-w*.5)*.56,h*.68);c.lineTo(bx,h);c.stroke();
 }
 for(const y of [.72,.8,.92]){c.fillStyle='#b0ead521';c.fillRect(0,h*y,w,1);}
 c.fillStyle='#1a3237';c.fillRect(0,h*.634,w,h*.033);
 c.fillStyle='#dfb56f';c.fillRect(0,h*.64,w,Math.max(1,h*.003));
 for(let i=0;i<=8;i++){c.fillStyle='#69b2a178';c.fillRect(w*i/8,h*.61,Math.max(1,w*.002),h*.06);}
 for(const x of [w*.065,w*.935]){glow(c,x,h*.708,w*.085,'#fbc87351');c.fillStyle='#ffe3a8';c.fillRect(x-w*.026,h*.696,w*.052,h*.007);}
}
export function cashRooftopSprites(){
 const cash=surface(96,72,c=>{
  poly(c,[6,27,77,15,90,49,18,61], '#0b191d');
  poly(c,[6,22,77,10,90,44,18,56],band(c,10,46,['#dbffe7','#5bdda1','#167057']));
  poly(c,[13,26,73,16,82,40,22,50], '#0e5041');
  c.fillStyle='#b6fbd2';c.font='900 26px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('$',48,33);
 });
 const colors={gold:'#ffcb62',hazard:'#ff6c87',shield:'#76d9ff',magnet:'#e4adff'};
 const icons={gold:'✦',hazard:'!',shield:'S',magnet:'M'};
 const tokens=Object.fromEntries((Object.keys(colors) as (keyof typeof colors)[]).map(key=>[key,surface(96,88,c=>{
  const points=key==='hazard'?[48,6,89,74,7,74]:key==='shield'?[14,13,82,13,77,57,48,81,19,57]:[48,5,79,14,91,43,77,72,48,83,18,72,5,43,17,15];
  poly(c,points,band(c,5,78,['#fff4d8',colors[key],'#36213c']));
  c.save();c.translate(48,45);c.scale(.79,.79);c.translate(-48,-45);poly(c,points,'#101d29');c.restore();
  c.fillStyle=colors[key];c.font='900 39px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(icons[key],48,key==='hazard'?53:45);
 })])) as Record<keyof typeof colors,HTMLCanvasElement>;
 const catcher=surface(192,88,c=>{
  glow(c,96,56,58,'#50eeb377');
  poly(c,[6,26,34,18,158,18,186,26,171,63,143,76,49,76,21,63],band(c,17,58,['#ffecc7','#d5a052','#4c3432']));
  poly(c,[14,29,39,22,153,22,178,29,153,45,39,45], '#0b2f30');
  poly(c,[28,52,47,48,145,48,164,52,146,66,46,66], '#152b2f');
  poly(c,[43,51,149,51,142,59,50,59], '#63f3b5');
  c.fillStyle='#f9ffdf';c.fillRect(81,53,30,3);
 });
 return {cash,...tokens,catcher};
}
