// Original pixel scenery rendered once per arena palette, not once per frame.
export const SCENE_PAD=4;
const art=[
 {sky:'#131831',horizon:'#773e61',halo:'#eb8c60',moon:'#ffe1a3',far:'#534269',mid:'#343b58',near:'#192d42',stone:'#283547',edge:'#82ccce',accent:'#ed765b',shade:'#101b2b',lamp:'#ffc36e'},
 {sky:'#111933',horizon:'#355983',halo:'#6e9de3',moon:'#c7edff',far:'#314974',mid:'#233859',near:'#142641',stone:'#233449',edge:'#8adced',accent:'#5d93c8',shade:'#111d31',lamp:'#aafeed'},
 {sky:'#160f25',horizon:'#673453',halo:'#c66297',moon:'#e5a5d5',far:'#563658',mid:'#352c48',near:'#221e36',stone:'#33283a',edge:'#dca0d4',accent:'#bc6689',shade:'#1b1327',lamp:'#ffc198'}
] as const;
export function paintArenaBackdrop(canvas:HTMLCanvasElement,palette:number,w:number,h:number,floor:number){
 const p=art[palette]??art[0],c=canvas.getContext('2d',{alpha:false})!;
 const pad=SCENE_PAD;
 c.translate(pad,pad);
 const rect=(x:number,y:number,width:number,height:number,color:string)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),width,height);};
 const path=(points:readonly number[],color:string)=>{
  c.fillStyle=color;c.beginPath();c.moveTo(points[0]!,points[1]!);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);
  c.closePath();c.fill();
 };
 const sky=c.createLinearGradient(0,0,0,floor);sky.addColorStop(0,p.sky);sky.addColorStop(1,p.horizon);
 c.fillStyle=sky;c.fillRect(-pad,-pad,w+2*pad,h+2*pad);
 const glow=c.createRadialGradient(291,49,8,291,49,69);glow.addColorStop(0,p.halo+'af');glow.addColorStop(1,p.halo+'00');
 c.fillStyle=glow;c.fillRect(216,0,150,121);
 for(let i=0;i<34;i++)rect((i*67+13)%w,(i*29+7)%74,1+i%13%2,1,i%5?p.halo+'7c':p.moon+'d1');
 // Stepped moon scanlines and cloud cuts preserve the pixel silhouette.
 for(let dy=-25;dy<=25;dy++){
  const half=Math.floor(Math.sqrt(625-dy*dy));
  if(half>0)rect(291-half,49+dy,half*2,1,dy>7?p.halo:p.moon);
 }
 for(const [x,y,width] of [[248,58,58],[265,65,76],[283,71,46]])rect(x!,y!,width!,2,p.horizon+'8e');
 path([-8,102,30,60,46,67,72,43,91,57,121,101,144,83,187,119,231,100,253,72,280,92,305,81,349,102,379,67,394,85,394,140,-8,140],p.far);
 path([-8,111,38,94,70,101,106,76,124,89,145,113,174,97,205,106,235,93,281,112,317,92,351,105,395,91,395,145,-8,145],p.mid);
 path([40,91,72,43,91,57,103,78,82,65,67,69],p.halo+'56');
 path([239,94,253,72,277,90,256,81],p.halo+'46');
 for(let i=0;i<14;i++)rect((i*43)%w,97+(i%4)*6,20+(i*17)%68,1,p.halo+'40');
 // Distant ridgelines have cut stone, forest silhouettes and suspended lanterns.
 for(let i=0;i<28;i++){
  const x=(i*53+9)%w, y=102+(i*17)%19, tall=7+i%7;
  rect(x,y-tall,2,tall,p.near+'db');
  path([x-4,y-3,x+1,y-tall-5,x+6,y-3],p.near+'cc');
  if(i%4===0){rect(x+2,y-5,1,3,p.lamp+'88');}
 }
 // Tile roofs stacked in depth; screens on the closest hall and lamps on distant streets.
 function roof(x:number,y:number,half:number){
  path([x-half-7,y+8,x-half+9,y+6,x-8,y-2,x,y-5,x+8,y-2,x+half-9,y+6,x+half+7,y+8,x+half+3,y+11,x-half-3,y+11],p.shade);
  path([x-half,y+7,x-9,y-1,x,y-5,x+9,y-1,x+half,y+7,x+half-5,y+7,x,y-3,x-half+5,y+7],p.edge+'89');
  rect(x-half+4,y+11,half*2-8,1,p.accent+'91');
  for(let i=-half+7;i<half-6;i+=5){rect(x+i,y+8,2,2,p.edge+'56');}
  rect(x-2,y-7,4,2,p.accent+'ad');
 }
 for(let i=0;i<9;i++){
  const x=16+i*48,y=110+(i*11)%10;
  rect(x-16,y+7,32,19,p.near);roof(x,y,21);
  for(let k=0;k<3;k++)rect(x-11+k*10,y+14,3,4,(i+k)%3?p.lamp+'89':p.stone);
 }
 // Carved multilevel pagoda, retaining a clear silhouette behind fighters.
 const pagodaX=184;
 for(let l=0;l<3;l++){
  const y=124-l*15, half=21-l*5;
  rect(pagodaX-half+5,y-12,(half-5)*2,14,p.shade);
  rect(pagodaX-half+8,y-10,(half-8)*2,10,p.near);
  for(let x=pagodaX-half+10;x<pagodaX+half-9;x+=6){rect(x,y-8,3,5,p.lamp+'55');rect(x+1,y-8,1,5,p.shade);}
  roof(pagodaX,y-16,half);
 }
 rect(pagodaX-1,64,2,8,p.accent+'a0');
 // Large framed dojo entrance well behind the standing combat lane.
 for(const x of [72,102]){rect(x,95,5,38,p.accent);rect(x+4,95,2,38,p.shade);}
 rect(63,96,52,3,p.accent);rect(66,90,46,4,p.accent);roof(89,79,32);
 for(const x of [72,102]){rect(x-2,121,9,4,p.shade);rect(x-2,125,9,1,p.edge+'86');rect(x+1,99,1,20,p.moon+'65');}
 rect(84,91,10,3,p.moon+'99');
 // Festival pennants and silk standards animate visually through the art's angular silhouettes.
 for(const x of [46,139,263,292]){
  rect(x,103,1,30,p.shade);path([x+1,104,x+13,105,x+9,112,x+1,110],p.accent+'ac');
  rect(x+3,106,1,3,p.moon+'bf');
 }
 rect(303,113,65,22,p.near);roof(335,102,38);
 for(let i=0;i<7;i++){
  const x=308+i*8;rect(x,118,5,10,i%3===0?p.lamp+'ba':p.edge+'62');
  rect(x+2,118,1,10,p.near);rect(x,123,5,1,p.near);
 }
 if(palette===1){
  // Moonlit aqueduct and icy spires: an original silhouette for the water district.
  for(const [x,tall] of [[43,41],[145,28],[254,49],[320,34]] as const){
   path([x-12,130,x-4,130-tall,x+4,123-tall,x+9,130,x+4,133],p.edge+'88');
   path([x-4,130-tall,x+4,123-tall,x+1,130,x-2,130],p.moon+'b3');
  }
  for(let x=0;x<w;x+=31){rect(x,127,20,1,p.moon+'80');rect(x+6,130,22,1,p.edge+'55');}
 }else if(palette===2){
  // Eclipse district: monumental broken arches, violet rift and floating fragments.
  for(const x of [44,284]){rect(x,90,8,42,p.shade);rect(x+1,91,2,40,p.accent+'b0');rect(x-5,86,23,5,p.near);rect(x+15,94,5,19,p.shade);rect(x+11,111,12,4,p.edge+'72');}
  for(let i=0;i<9;i++){const x=(i*41+17)%w,y=67+(i*19)%30;path([x,y-3,x+4,y,x,y+5,x-3,y],p.edge+'85');}
  rect(291-1,30,2,42,p.accent+'85');
 }
 c.fillStyle=p.near;c.fillRect(-pad,132,w+pad*2,15);
 rect(0,133,w,1,p.edge+'6c');
 for(let i=0;i<13;i++){rect(i*31,134,2,8,p.shade);rect(i*31,135,2,2,p.edge+'88');}
 // The same fight floor and collision scale as before, with perspective tiles and reflections.
 c.fillStyle=p.stone;c.fillRect(-pad,floor,w+pad*2,h+pad-floor);
 const depth=c.createLinearGradient(0,floor,0,h+pad);depth.addColorStop(0,p.edge+'36');depth.addColorStop(1,p.shade+'f5');
 c.fillStyle=depth;c.fillRect(-pad,floor,w+pad*2,h+pad-floor);
 for(let i=-1;i<12;i++){
  const y=152,col=48+i*28,end=-85+i*59;
  path([col,y,col+1,y,end+2,h+pad,end,h+pad],p.edge+'32');
 }
 for(const y of [154,162,174])rect(-pad,y,w+pad*2,1,p.edge+'38');
 rect(-pad,floor,w+pad*2,2,p.edge+'bb');
 // Inlaid dojo markings: weathered gold-and-jade arena boundary and center crest.
 const cx=w/2;
 path([cx-48,160,cx,151,cx+48,160,cx,172],p.edge+'35');
 path([cx-25,160,cx,155,cx+25,160,cx,166],p.shade+'b8');
 rect(cx-9,159,18,2,p.accent+'8f');rect(cx-1,156,2,8,p.moon+'8e');
 for(let x=6;x<w;x+=24){rect(x,148,12,1,p.moon+'4f');rect(x+4,149,4,1,p.edge+'6f');}
 for(let i=0;i<24;i++)rect((i*59)%w,152+(i*11)%24,5+(i*7)%19,1,i%4===0?p.lamp+'4b':p.edge+'35');
 for(const x of [24,358]){
  rect(x-2,110,4,36,p.shade);rect(x-7,141,14,4,p.near);
  const lamp=c.createRadialGradient(x,115,1,x,115,15);lamp.addColorStop(0,p.lamp+'8e');lamp.addColorStop(1,p.lamp+'00');
  c.fillStyle=lamp;c.fillRect(x-15,100,30,30);
  rect(x-4,109,8,11,p.lamp);rect(x-3,110,2,8,p.accent);rect(x-5,108,10,2,p.shade);rect(x-5,119,10,2,p.shade);
  for(let i=0;i<5;i++)rect(x-6+i%2,152+3*i,12-i,1,p.lamp+'49');
 }
}
