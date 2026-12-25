import {ATTACKS,type Actor,type BossDuel,type Impact} from './boss-walk-engine';
const W=700,H=510;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
function line(c:CanvasRenderingContext2D,points:number[][],color:string,width:number){c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(p[0]!,p[1]!):c.moveTo(p[0]!,p[1]!);c.stroke();}
function poly(c:CanvasRenderingContext2D,points:number[][],fill:string,stroke?:string,width=2){c.beginPath();for(const [i,p] of points.entries())i?c.lineTo(p[0]!,p[1]!):c.moveTo(p[0]!,p[1]!);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}}
function ellipse(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
export const DISTRICTS=['EMERALD BLOCK','GOLDEN ROOFTOP','SMOKE DISTRICT','DIAMOND TERMINAL'] as const;
function background(c:CanvasRenderingContext2D,index:number){const colors=['#1bd59b','#fbb54d','#ad89ef','#52cfff'],accent=colors[index%4]!;let sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#070b18');sky.addColorStop(.46,'#243244');sky.addColorStop(1,'#08151b');c.fillStyle=sky;c.fillRect(0,0,W,H);
 let glow=c.createRadialGradient(W*.52,135,10,W*.52,150,340);glow.addColorStop(0,accent+'36');glow.addColorStop(1,'#00000000');c.fillStyle=glow;c.fillRect(0,0,W,400);
 ellipse(c,520,70,33,33,'#f7dbb9');ellipse(c,536,60,28,28,'#1b2337');
 for(let i=0;i<14;i++){const w=36+(i*13%44),x=i*53-14,h=65+(i*47%135);c.fillStyle=i%2?'#172a3b':'#111d2e';c.fillRect(x,275-h,w,h);for(let j=0;j<h-20;j+=18)for(let k=8;k<w-8;k+=13){c.fillStyle=(i+j+k)%5===0?accent+'75':'#3e4c5b';c.fillRect(x+k,283-h+j,5,8);}}
 c.fillStyle='#111c23';c.fillRect(0,263,W,98);
 for(let i=0;i<7;i++){let x=i*112-20;c.fillStyle='#233037';c.fillRect(x,235,101,118);c.fillStyle='#101c27';c.fillRect(x+8,251,85,75);c.strokeStyle='#3e4d55';c.lineWidth=2;c.strokeRect(x+8,251,85,75);line(c,[[x+50,252],[x+50,326]],'#3e4d55',2);c.fillStyle=accent+'20';c.fillRect(x+10,254,82,12);}
 c.fillStyle='#0a1519';c.fillRect(0,333,W,12);c.strokeStyle=accent+'7a';c.lineWidth=2;c.beginPath();c.moveTo(0,346);c.lineTo(W,346);c.stroke();
 let floor=c.createLinearGradient(0,345,0,H);floor.addColorStop(0,'#263237');floor.addColorStop(1,'#10161b');c.fillStyle=floor;c.fillRect(0,347,W,H-347);for(let i=-7;i<=7;i++)line(c,[[350+i*20,347],[350+i*92,H]],'#50606445',1);for(let y=355;y<H;y+=Math.ceil((y-320)*.22))line(c,[[0,y],[W,y]],'#60717a30',1);
 for(let i=0;i<6;i++){const x=i*128+28;line(c,[[x,244],[x,359]],'#0b0e17',5);c.fillStyle='#182a35';c.fillRect(x-14,238,44,7);c.fillStyle=accent+'9e';c.fillRect(x-12,245,40,3);let light=c.createRadialGradient(x+8,255,0,x+8,280,70);light.addColorStop(0,accent+'26');light.addColorStop(1,'#00000000');c.fillStyle=light;c.fillRect(x-65,235,150,140);}
 c.font='italic 900 30px system-ui';c.textAlign='center';c.fillStyle=accent+'7d';c.fillText(DISTRICTS[index%4]!,350,302);c.font='700 11px system-ui';c.fillStyle='#d8e8ed77';c.fillText('RICH BIZNESS  /  UNDERGROUND LEAGUE',350,321);
 poly(c,[[0,485],[W,485],[W,510],[0,510]],'#071318');for(let i=0;i<10;i++)poly(c,[[i*78,487],[i*78+36,487],[i*78+20,499],[i*78-16,499]],accent+'55');
}
type Joint=[number,number];type Limb=[Joint,Joint,Joint];
function body(c:CanvasRenderingContext2D,a:Actor,t:number){
 const p=a.pose,phase=Math.min(1,Math.max(0,(t-a.poseAt)/Math.max(1,p in ATTACKS?ATTACKS[p as keyof typeof ATTACKS].wind+ATTACKS[p as keyof typeof ATTACKS].recover:340))),hit=p in ATTACKS?Math.sin(Math.PI*phase):0,walk=p==='walk'?Math.sin(t*.024):0;
 let lean=p==='hurt'?-12:p==='dash'?25:p==='guard'?-5:hit*18, crouch=p==='sweep'?34*hit:p==='uppercut'?12*(1-hit):p==='guard'?14:0;
 const x=a.x/100*W,y=448,scale=1.02;
 ellipse(c,x,y+1,42,8,'#0008');
 c.save();c.translate(x,y);c.scale(a.facing*scale,scale);
 if(a.rageUntil>t){let g=c.createRadialGradient(0,-92,15,0,-92,120);g.addColorStop(0,a.boss.color+'62');g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(-125,-215,250,225);for(let i=0;i<7;i++){let z=t*.007+i*Math.PI*2/7;line(c,[[Math.cos(z)*51,-90+Math.sin(z)*84],[Math.cos(z+.22)*62,-90+Math.sin(z+.22)*98]],a.boss.color+'b0',2);}}
 if(p==='ko'){c.translate(7,-15);c.rotate(-1.2);}
 let hip:Joint=[0,-72+crouch],shoulder:Joint=[lean,-131+crouch],head:Joint=[lean+2,-155+crouch];
 let backLeg:Limb=[[-11,hip[1]],[-22+walk*17,-39+crouch*.35],[-28-walk*22,-4]],frontLeg:Limb=[[11,hip[1]],[24-walk*17,-36+crouch*.35],[29+walk*22,-4]];
 let back:Limb=[[shoulder[0]-17,shoulder[1]+7],[shoulder[0]-34,-108+crouch],[shoulder[0]-6,-97+crouch]],front:Limb=[[shoulder[0]+16,shoulder[1]+7],[shoulder[0]+38,-110+crouch],[shoulder[0]+30,-130+crouch]];
 if(p==='jab'){front=[[shoulder[0]+13,shoulder[1]+8],[mix(35,63,hit),-128+crouch],[mix(32,85,hit),-131+crouch]];}
 if(p==='hook'){front=[[shoulder[0]+13,shoulder[1]+8],[mix(37,73,hit),-140+hit*10],[mix(30,82,hit),-127-hit*10]];back[2]=[5,-130];}
 if(p==='uppercut'){front=[[shoulder[0]+12,shoulder[1]+8],[33+hit*20,-104-hit*56],[34+hit*25,-105-hit*84]];}
 if(p==='kick'||p==='sweep'){frontLeg=[[11,hip[1]],[30+hit*29,-42-hit*(p==='kick'?42:0)],[30+hit*82,-4-hit*(p==='kick'?85:12)]];backLeg[1]=[-21,-43];front[2]=[24,-139];lean=-5;}
 if(p==='finisher'){front=[[shoulder[0]+14,shoulder[1]+8],[42+hit*29,-128],[46+hit*68,-125]];back=[[shoulder[0]-15,shoulder[1]+6],[28+hit*24,-105],[46+hit*60,-119]];}
 if(p==='guard'){front[1]=[33,-112+crouch];front[2]=[22,-147+crouch];back[1]=[-4,-103+crouch];back[2]=[12,-145+crouch];}
 if(p==='dash'){front[1]=[48,-117];front[2]=[65,-128];back[1]=[-31,-100];back[2]=[-48,-92];}
 const suit=a.boss.coat,skin=a.boss.skin,trim=a.boss.color;
 const leg=(l:Limb,dark:boolean)=>{line(c,l,'#050811',25);line(c,l,dark?'#1a2230':'#354352',20);line(c,[l[0],l[1]],dark?'#293443':'#516170',7);let f=l[2];poly(c,[[f[0]-11,f[1]-6],[f[0]+14,f[1]-5],[f[0]+23,f[1]+2],[f[0]+22,f[1]+6],[f[0]-12,f[1]+6]],'#090d15','#677e89',1.5);line(c,[[f[0]-10,f[1]+3],[f[0]+20,f[1]+3]],trim+'aa',2);};
 const arm=(l:Limb,dark:boolean)=>{line(c,l,'#080e15',20);line(c,[l[0],l[1]],dark?'#263043':suit,16);line(c,[l[1],l[2]],skin,12);ellipse(c,l[2][0],l[2][1],9,8,'#17242d');ellipse(c,l[2][0]+2,l[2][1]-2,6,5,skin);line(c,[[l[1][0]-4,l[1][1]+1],[l[1][0]+4,l[1][1]-2]],trim,3);};
 leg(backLeg,true);arm(back,true);leg(frontLeg,false);
 poly(c,[[shoulder[0]-25,shoulder[1]+4],[shoulder[0]-11,shoulder[1]-5],[shoulder[0]+16,shoulder[1]-5],[shoulder[0]+27,shoulder[1]+8],[hip[0]+19,hip[1]+3],[hip[0]-18,hip[1]+3]],suit,'#080c13',3);
 poly(c,[[shoulder[0]-9,shoulder[1]-5],[shoulder[0]+10,shoulder[1]-5],[hip[0]+6,hip[1]-3],[hip[0]-4,hip[1]-3]],'#101923');
 line(c,[[shoulder[0]-24,shoulder[1]+10],[shoulder[0]-12,shoulder[1]+26],[hip[0]-12,hip[1]]],trim+'b5',2);line(c,[[shoulder[0]+22,shoulder[1]+9],[shoulder[0]+11,shoulder[1]+28],[hip[0]+10,hip[1]]],trim+'89',2);
 line(c,[[hip[0]-16,hip[1]-1],[hip[0]+18,hip[1]-1]],'#10151b',7);c.fillStyle='#e3b95a';c.fillRect(hip[0]-5,hip[1]-5,11,8);
 line(c,[[shoulder[0]-9,shoulder[1]],[shoulder[0],shoulder[1]+15],[shoulder[0]+10,shoulder[1]]],'#f6c95e',2.5);ellipse(c,shoulder[0],shoulder[1]+16,4,4,'#ffd375');
 line(c,[[head[0],head[1]+9],[shoulder[0],shoulder[1]+4]],skin,11);
 poly(c,[[head[0]-13,head[1]-13],[head[0]+6,head[1]-15],[head[0]+15,head[1]-5],[head[0]+14,head[1]+7],[head[0]+2,head[1]+16],[head[0]-11,head[1]+9]],skin,'#14121b',2);
 poly(c,[[head[0]-15,head[1]-8],[head[0]-13,head[1]-19],[head[0]+8,head[1]-20],[head[0]+15,head[1]-10],[head[0]+8,head[1]-8],[head[0]-6,head[1]-11]],'#14171e');
 if(a.boss.key==='gold-queen'){poly(c,[[head[0]-14,head[1]-14],[head[0]-24,head[1]+8],[head[0]-20,head[1]+25],[head[0]-11,head[1]+16]],'#261e30');}
 line(c,[[head[0]+3,head[1]-3],[head[0]+11,head[1]-4]],'#18151c',2);line(c,[[head[0]+5,head[1]+9],[head[0]+11,head[1]+8]],'#6d4038',1.5);ellipse(c,head[0]-9,head[1]+3,3,4,'#e2a16e');ellipse(c,head[0]-9,head[1]+7,2,2,'#e1b55c');
 arm(front,false);c.restore();
}
function fx(c:CanvasRenderingContext2D,i:Impact,t:number,color:string){const age=t-i.at,progress=age/900;if(progress<0||progress>1)return;const x=i.x/100*W,y=330;const block=i.kind==='block'||i.kind==='parry';c.save();c.globalAlpha=1-progress;const r=15+progress*(i.kind==='finisher'?210:95);c.strokeStyle=block?'#7de9ff':color;c.lineWidth=3-progress*2;c.beginPath();c.ellipse(x,y,r,r*.56,0,0,2*Math.PI);c.stroke();if(i.kind!=='miss'){for(let n=0;n<(i.kind==='finisher'?24:13);n++){let a=n*Math.PI*2/13,dist=r*(.3+(n%3)*.22);line(c,[[x+Math.cos(a)*dist*.65,y+Math.sin(a)*dist*.7],[x+Math.cos(a)*dist,y+Math.sin(a)*dist]],n%3===0?'#fff':color,n%3===0?2:3);}c.font='italic 900 21px system-ui';c.textAlign='center';c.fillStyle='#fff';c.strokeStyle='#071018';c.lineWidth=3;let label=block?i.kind.toUpperCase():i.kind==='rage'?'OVERDRIVE':'−'+i.damage;c.strokeText(label,x,y-38-progress*35);c.fillText(label,x,y-38-progress*35);}c.restore();}
export function createBossRenderer(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvas unavailable');const c:CanvasRenderingContext2D=ctx;const back=document.createElement('canvas');back.width=W;back.height=H;const bc=back.getContext('2d')!;let cached=-1,w=0,h=0;
 function resize(){const d=Math.min(2,devicePixelRatio||1),r=canvas.getBoundingClientRect();w=Math.max(1,Math.min(1400,Math.round(r.width*d)));h=Math.max(1,Math.min(1020,Math.round(r.height*d)));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}}
 function draw(duel:BossDuel){if(!w||!h)resize();const idx=(duel.chapter+duel.round-2)%4;if(cached!==idx){background(bc,idx);cached=idx;}c.setTransform(w/W,0,0,h/H,0,0);c.drawImage(back,0,0);for(const a of duel.actors)body(c,a,duel.time);for(const i of duel.effects)fx(c,i,duel.time,duel.actors[i.seat].boss.color);}
 resize();return {resize,draw};
}
