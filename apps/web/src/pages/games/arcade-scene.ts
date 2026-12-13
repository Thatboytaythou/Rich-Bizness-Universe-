/** Static artwork and bounded sprite sheets for real-time 2D games. */
type Brush=(ctx:CanvasRenderingContext2D,w:number,h:number)=>void;
type CanvasBox={width:number;height:number};
function surface(w:number,h:number,brush:Brush,opaque=false){
 const layer=document.createElement('canvas');layer.width=w;layer.height=h;
 const ctx=layer.getContext('2d',opaque?{alpha:false}:undefined);
 if(ctx)brush(ctx,w,h);
 return layer;
}
export function createArcadeScene(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,paint:Brush,densityCap:number){
 let width=0,height=0,density=0,layer:HTMLCanvasElement|null=null;
 return {
  get box():CanvasBox{return {width,height}},
  resize(){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(w<1||h<1)return false;
   const d=Math.min(window.devicePixelRatio||1,densityCap,Math.sqrt(1100000/(w*h)));
   if(width===w&&height===h&&density===d)return false;
   width=w;height=h;density=d;
   canvas.width=Math.max(1,Math.floor(w*d));canvas.height=Math.max(1,Math.floor(h*d));
   ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
   const s=Math.min(d,1.5,Math.sqrt(580000/(w*h)));
   layer=surface(Math.max(1,Math.floor(w*s)),Math.max(1,Math.floor(h*s)),(c,x,y)=>{
    c.scale(x/w,y/h);paint(c,w,h);
   },true);
   canvas.dataset.sceneReady='true';
   return true;
  },
  draw(){if(layer)ctx.drawImage(layer,0,0,width,height);}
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
