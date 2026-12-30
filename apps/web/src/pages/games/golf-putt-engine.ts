/** Original deterministic miniature golf. Positions in course units, fixed 120Hz physics. */
export type Point={x:number;y:number};
export type Obstacle={kind:'wall'|'sand'|'water'|'ice'|'boost'|'bumper'|'portal'|'gate'|'wind';x:number;y:number;w:number;h:number;dx?:number;dy?:number;pair?:number};
export type Course={name:string;theme:string;colors:[string,string,string];description:string;tee:Point;cup:Point;par:number;objects:Obstacle[]};
const o=(kind:Obstacle['kind'],x:number,y:number,w:number,h:number,extra:Partial<Obstacle>={}):Obstacle=>({kind,x,y,w,h,...extra});
export const WIDTH=600,HEIGHT=760,STEP=1/120,R=9;
export const COURSES:Course[]=[
 {name:'Emerald Gardens',theme:'GARDEN ESTATE',colors:['#062b22','#22865a','#a5ee9b'],description:'Bank through the garden walls and avoid the sand.',tee:{x:300,y:650},cup:{x:300,y:112},par:3,objects:[o('wall',65,320,210,30),o('wall',365,470,170,28),o('sand',350,205,145,85),o('bumper',300,378,42,42,{dx:110})]},
 {name:'Neon Skyline',theme:'ROOFTOP NIGHT',colors:['#150b34','#302a86','#76daff'],description:'Moving gates and acceleration strips over the skyline.',tee:{x:100,y:650},cup:{x:494,y:108},par:4,objects:[o('wall',245,410,290,30),o('gate',80,280,170,24,{dx:220}),o('boost',105,480,80,106),o('bumper',454,244,50,50,{dy:85})]},
 {name:'Volcanic Forge',theme:'LAVA CAVERNS',colors:['#291014','#99512c','#ffbb56'],description:'Lava channels, narrow bridges and moving stone bumpers.',tee:{x:300,y:660},cup:{x:300,y:100},par:4,objects:[o('water',65,332,190,115),o('water',345,332,190,115),o('bumper',300,389,36,36,{dy:66}),o('wall',90,210,160,28),o('wall',350,210,160,28),o('sand',220,500,160,52)]},
 {name:'Frozen Kingdom',theme:'GLACIER KEEP',colors:['#0b253b','#417f9a','#c5faff'],description:'Ice makes the ball glide; angled banks reward precision.',tee:{x:110,y:650},cup:{x:486,y:115},par:4,objects:[o('ice',72,220,460,325),o('wall',250,385,36,225),o('gate',370,210,145,24,{dy:60}),o('bumper',155,290,54,54),o('sand',75,110,140,70)]},
 {name:'Pirate Lagoon',theme:'GOLD COAST',colors:['#082e3c','#287f70','#ffe1a0'],description:'Island water hazards, bridge banks and rough sand.',tee:{x:470,y:650},cup:{x:114,y:110},par:4,objects:[o('water',70,300,325,132),o('water',465,170,70,260),o('sand',380,455,146,85),o('wall',170,230,220,25),o('bumper',420,355,46,46,{dy:75})]},
 {name:'Cosmic Rift',theme:'ORBITAL STATION',colors:['#150c36','#51449c','#fca7ff'],description:'Linked portals, gravity lanes and an orbiting bumper.',tee:{x:105,y:650},cup:{x:495,y:110},par:3,objects:[o('portal',120,455,58,58,{pair:1}),o('portal',445,280,58,58,{pair:1}),o('wall',225,190,32,380),o('boost',420,160,100,60),o('bumper',365,480,56,56,{dx:90}),o('wind',70,200,130,160,{dx:42,dy:0})]},
 {name:'Crown Citadel',theme:'ROYAL CHAMPIONSHIP',colors:['#142420','#4a8450','#ffe495'],description:'The championship gauntlet: moving gates, bridges and portals.',tee:{x:300,y:650},cup:{x:300,y:105},par:5,objects:[o('wall',70,500,185,26),o('wall',345,500,185,26),o('gate',220,330,160,25,{dx:125}),o('water',68,230,150,78),o('water',382,230,150,78),o('portal',110,575,50,50,{pair:2}),o('portal',450,185,50,50,{pair:2}),o('sand',245,175,110,75),o('bumper',300,410,44,44,{dx:105})]}
];
export function courseHole(index:number,hole:number):Course{
 const c=COURSES[index]??COURSES[0]!;
 if(hole===0)return c;
 const mirror=hole===1;
 return {...c,tee:{x:mirror?WIDTH-c.tee.x:c.tee.x,y:c.tee.y},cup:{x:mirror?WIDTH-c.cup.x:c.cup.x,y:c.cup.y},objects:c.objects.map(q=>({...q,x:mirror?(q.kind==='bumper'||q.kind==='portal'?WIDTH-q.x:WIDTH-q.x-q.w):q.x,y:hole===2&&q.kind!=='water'?q.y+((q.y<390)?22:-22):q.y,...(q.dx===undefined?{}:{dx:mirror?-q.dx:q.dx})}))};
}
export const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export function movingObstacle(o:Obstacle,t:number){return {...o,x:o.x+(o.kind==='gate'||o.kind==='bumper'?(o.dx??0)*Math.sin(t*2):0),y:o.y+(o.kind==='gate'||o.kind==='bumper'?(o.dy??0)*Math.sin(t*2):0)};}
const inside=(p:Point,o:Obstacle)=>p.x>=o.x&&p.x<=o.x+o.w&&p.y>=o.y&&p.y<=o.y+o.h;
export type Shot={angle:number;power:number};
export type Ball=Point&{vx:number;vy:number;moving:boolean;holed:boolean};
export class PuttRound{
 course:Course;ball:Ball;strokes=0;time=0;event='READY';origin:Point;portalLock=0;boostLock=0;penalties=0;trail:Point[]=[];
 constructor(course:Course){this.course=course;this.origin={...course.tee};this.ball={...course.tee,vx:0,vy:0,moving:false,holed:false};}
 shoot(s:Shot){if(this.ball.moving||this.ball.holed||this.strokes>=12||!Number.isFinite(s.angle)||!Number.isFinite(s.power)||s.power<.04||s.power>1)return false;
  this.origin={x:this.ball.x,y:this.ball.y};this.strokes++;this.time=0;this.portalLock=this.boostLock=0;this.trail=[];const v=680*s.power;this.ball.vx=Math.cos(s.angle)*v;this.ball.vy=Math.sin(s.angle)*v;this.ball.moving=true;this.event='PUTT AWAY';return true;}
 private stop(){this.ball.moving=false;this.ball.vx=this.ball.vy=0;}
 private hazard(){this.penalties++;this.strokes=Math.min(12,this.strokes+1);Object.assign(this.ball,this.origin);this.stop();this.event='HAZARD · ONE STROKE';}
 step(){const b=this.ball;if(!b.moving)return;const dt=STEP;this.time+=dt;this.portalLock=Math.max(0,this.portalLock-dt);this.boostLock=Math.max(0,this.boostLock-dt);
  let drag=1.28;for(const q of this.course.objects)if(inside(b,q)){if(q.kind==='sand')drag=4.7;else if(q.kind==='ice')drag=.48;else if(q.kind==='water'){this.hazard();return;}else if(q.kind==='wind'){b.vx+=(q.dx??0)*dt;b.vy+=(q.dy??0)*dt;}else if(q.kind==='boost'&&this.boostLock===0){b.vx*=1.5;b.vy*=1.5;this.boostLock=1.25;this.event='TURBO STRIP';}}
  const before={x:b.x,y:b.y};b.x+=b.vx*dt;b.y+=b.vy*dt;
  if(b.x<44+R||b.x>WIDTH-44-R){b.x=clamp(b.x,44+R,WIDTH-44-R);b.vx*=-.78;this.event='BANK SHOT';}
  if(b.y<44+R||b.y>HEIGHT-44-R){b.y=clamp(b.y,44+R,HEIGHT-44-R);b.vy*=-.78;this.event='BANK SHOT';}
  for(const raw of this.course.objects){const q=movingObstacle(raw,this.time);if(q.kind==='wall'||q.kind==='gate'){
   if(b.x>q.x-R&&b.x<q.x+q.w+R&&b.y>q.y-R&&b.y<q.y+q.h+R){
    const gaps=[b.x-q.x+R,q.x+q.w+R-b.x,b.y-q.y+R,q.y+q.h+R-b.y];const k=gaps.indexOf(Math.min(...gaps));
    if(k===0){b.x=q.x-R-.1;b.vx=-Math.abs(b.vx)*.78;}if(k===1){b.x=q.x+q.w+R+.1;b.vx=Math.abs(b.vx)*.78;}if(k===2){b.y=q.y-R-.1;b.vy=-Math.abs(b.vy)*.78;}if(k===3){b.y=q.y+q.h+R+.1;b.vy=Math.abs(b.vy)*.78;}this.event=q.kind==='gate'?'GATE RICOCHET':'BANK SHOT';
   }
  }else if(q.kind==='bumper'){const d=dist(b,q),radius=q.w/2+R;if(d<radius){const nx=(b.x-q.x)/(d||1),ny=(b.y-q.y)/(d||1),dot=b.vx*nx+b.vy*ny;b.x=q.x+nx*(radius+.5);b.y=q.y+ny*(radius+.5);if(dot<0){b.vx-=2.1*dot*nx;b.vy-=2.1*dot*ny;}b.vx+=nx*38;b.vy+=ny*38;this.event='BUMPER RICOCHET';}}
  else if(q.kind==='portal'&&this.portalLock===0&&dist(b,q)<q.w/2){const pair=this.course.objects.find(p=>p!==raw&&p.kind==='portal'&&p.pair===q.pair);if(pair){b.x=pair.x;b.y=pair.y;this.portalLock=1;this.event='RIFT TELEPORT';}}
  }
  if(this.course.objects.some(q=>q.kind==='water'&&inside(b,q))){this.hazard();return;}
  const speed=Math.hypot(b.vx,b.vy);const seg=dist(before,b);const target=this.course.cup;
  const u=seg?clamp(((target.x-before.x)*(b.x-before.x)+(target.y-before.y)*(b.y-before.y))/(seg*seg),0,1):0;
  if(dist({x:before.x+(b.x-before.x)*u,y:before.y+(b.y-before.y)*u},target)<16&&speed<175&&seg<20){b.x=target.x;b.y=target.y;b.holed=true;this.stop();this.event='HOLED OUT';return;}
  b.vx*=Math.exp(-drag*dt);b.vy*=Math.exp(-drag*dt);
  if(Math.floor(this.time*30)!==Math.floor((this.time-dt)*30)){this.trail.push({x:b.x,y:b.y});if(this.trail.length>25)this.trail.shift();}
  if(speed<7||this.time>20){this.stop();if(this.event==='PUTT AWAY')this.event='BALL SET';}
 }
 resolve(s:Shot){if(!this.shoot(s))return false;for(let n=0;n<2500&&this.ball.moving;n++)this.step();return true;}
 get complete(){return this.ball.holed||(!this.ball.moving&&this.strokes>=12);}
}
/** Invite rounds are replayed from quantized commands, never rival-submitted scores. */
export type Command={a:number;p:number};
export function decodeShot(s:Command):Shot{return {angle:s.a/1000,power:s.p/1000};}
export function replayCourse(course:number,commands:Command[],count=3){
 let hole=0,total=0,round=new PuttRound(courseHole(course,0));const results:number[]=[];
 for(const command of commands){if(hole>=count)break;if(!round.resolve(decodeShot(command)))break;if(round.complete){total+=round.strokes;results.push(round.strokes);hole++;if(hole<count)round=new PuttRound(courseHole(course,hole));}}
 return {round,hole,total,results,finished:hole>=count};
}
