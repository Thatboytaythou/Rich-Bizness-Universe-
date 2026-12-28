export const WIDTH=1200,HEIGHT=850;
export const GARAGE={x:200,y:200};
export const DISTRICTS=[
 {name:'RICH PLAZA',x:200,y:200,color:'#4fe0a7',type:'garage'},
 {name:'SMOKE DISTRICT',x:600,y:200,color:'#e18cfd',type:'route'},
 {name:'GOLD MARKET',x:1000,y:200,color:'#ffd07a',type:'crew'},
 {name:'STUDIO ROW',x:200,y:650,color:'#75ceff',type:'route'},
 {name:'CREW TERRITORY',x:600,y:650,color:'#fa748c',type:'crew'},
 {name:'KINGPIN HEIGHTS',x:1000,y:650,color:'#eea44c',type:'boss'}
] as const;
export const BUILDINGS=Array.from({length:24},(_,i)=>{const district=Math.floor(i/4),block=i%4;return {x:(district%3)*400+21+(block%2)*226,y:Math.floor(district/3)*425+19+Math.floor(block/2)*255,w:148,h:130};});
export function blocked(x:number,y:number,r=10){return BUILDINGS.some(b=>x+r>b.x&&x-r<b.x+b.w&&y+r>b.y&&y-r<b.y+b.h);}
export const UPGRADES=[{id:'armor',name:'BOSS ARMOR',cost:4,detail:'+40 durability'},{id:'engine',name:'TURBO ENGINE',cost:5,detail:'+32% top speed'},{id:'blast',name:'OMEGA BLAST',cost:6,detail:'+42 blast damage'}] as const;
type Phase='idle'|'route'|'crew'|'return'|'survival'|'hunt'|'won'|'lost'|'paused';
export type Point={x:number;y:number};
export type Rival=Point&{id:number;hp:number;max:number;boss:boolean;attack:number;flash:number;type:number};
export type Career={score:number;best:number;xp:number;level:number;cash:number;mission:number;parts:number;ride:boolean;upgrades:string[];x:number;y:number;completed:number};
export type State={career:Career;phase:Phase;resume:Phase;mode:string;difficulty:number;x:number;y:number;dir:number;vx:number;vy:number;speed:number;ride:boolean;hp:number;maxHp:number;boost:number;elapsed:number;cooldown:number;dash:number;earned:number;kills:number;score:number;rivals:Rival[];route:Point[];gate:number;returnRoute:Point[];returnGate:number;target:Point;bossDown:boolean;wave:number;event:string;strike:number;blast:number;hit:number;lastDamage:number};
const n=(v:unknown,f:number,min=0,max=1e9)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):f;
export function loadCareer(raw:Record<string,unknown>):Career{
 return {score:n(raw.score,0),best:n(raw.best,0),xp:n(raw.xp,0),level:n(raw.level,1,1),cash:n(raw.cash,0),mission:Math.floor(n(raw.mission,1,1)),parts:Math.floor(n(raw.parts,0)),ride:raw.ride===undefined?true:Boolean(raw.ride),upgrades:Array.isArray(raw.upgrades)?[...new Set(raw.upgrades.filter((s):s is string=>typeof s==='string'))]:[],x:n(raw.x,GARAGE.x,0,2400),y:n(raw.y,GARAGE.y,0,1600),completed:n(raw.completed,0)};
}
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export function district(p:Point){return DISTRICTS[(p.y>425?3:0)+(p.x<400?0:p.x<800?1:2)]!;}
export function createCity(career:Career):State{
 return {career,phase:'idle',resume:'idle',mode:'campaign',difficulty:2,x:GARAGE.x,y:GARAGE.y,dir:0,vx:0,vy:0,speed:0,ride:career.ride,hp:100,maxHp:100,boost:100,elapsed:0,cooldown:0,dash:0,earned:0,kills:0,score:0,rivals:[],route:[],gate:0,returnRoute:[],returnGate:0,target:GARAGE,bossDown:false,wave:1,event:'Garage ready',strike:0,blast:0,hit:0,lastDamage:0};
}
export function active(s:State){return ['route','crew','return','survival','hunt'].includes(s.phase);}
const maxHealth=(s:State)=>100+(s.career.upgrades.includes('armor')?40:0)+Math.min(40,Math.max(0,s.career.level-1)*4);
export function startCity(s:State,mode:string,difficulty:number){
 const c=s.career, fresh=createCity(c);Object.assign(s,fresh);s.mode=mode;s.difficulty=clamp(difficulty,1,3);s.hp=s.maxHp=maxHealth(s);s.ride=true;
 if(mode==='survival'||mode==='local'){s.phase=mode==='survival'?'survival':'hunt';s.target=DISTRICTS[4];s.x=s.target.x;s.y=s.target.y;spawnCrew(s);s.event=mode==='survival'?'Survive five waves':'90-second score hunt';return;}
 const boss=c.mission%3===0;
 const lower=c.mission%2===0;
 s.route=lower?[{x:200,y:650},{x:600,y:650},{x:1000,y:650}]:[{x:600,y:200},{x:1000,y:200}];
 if(boss&&s.route[s.route.length-1]!.y!==650)s.route.push({x:1000,y:650});
 s.target=s.route[0]!;s.phase='route';s.event='Drive through the marked checkpoints';
}
function spawnCrew(s:State){
 const boss=s.mode==='campaign'||s.mode==='online'?s.career.mission%3===0:false;
 const count=3+s.difficulty+Math.min(3,Math.floor(s.career.mission/3))+(s.phase==='survival'?Math.min(4,s.wave-1):0);
 s.rivals=Array.from({length:count},(_,i)=>{const angle=(i%4)*Math.PI/2,r=74+Math.floor(i/4)*34,hp=38+s.difficulty*12+Math.min(26,s.career.mission*2);return {id:i,x:clamp(s.target.x+Math.cos(angle)*r,30,WIDTH-30),y:clamp(s.target.y+Math.sin(angle)*r,30,HEIGHT-30),hp,max:hp,boss:false,attack:0,flash:0,type:i%3};});
 if(boss){const hp=210+s.difficulty*35;s.rivals.push({id:count,x:s.target.x-95,y:s.target.y+10,hp,max:hp,boss:true,attack:.8,flash:0,type:3});}
}
export function buy(s:State,id:string){const u=UPGRADES.find(x=>x.id===id);if(!u||active(s)||s.phase==='paused'||s.career.upgrades.includes(id)||s.career.parts<u.cost)return false;s.career.parts-=u.cost;s.career.upgrades.push(id);s.hp=s.maxHp=maxHealth(s);s.event=u.name+' installed';return true;}
export function rideToggle(s:State){if(!active(s))return false;s.ride=!s.ride;s.career.ride=s.ride;s.event=s.ride?'Ride engaged':'On foot';return true;}
export function boost(s:State){if(!active(s)||s.boost<20||s.dash>0)return false;s.boost-=20;s.dash=.65;s.event='Nitro engaged';return true;}
export function strike(s:State,power=false){
 if(!active(s)||s.cooldown>0||s.boost<(power?30:3))return false;
 s.boost-=power?30:3;s.cooldown=power?.8:.28;s.strike=power?0:.24;s.blast=power?.6:0;
 const radius=power?150:s.ride?90:72,damage=power?70+(s.career.upgrades.includes('blast')?42:0):35;
 let hit=0;
 for(const e of s.rivals){if(e.hp<=0||distance(s,e)>radius)continue;const a=Math.atan2(e.y-s.y,e.x-s.x);if(!power&&!s.ride&&Math.cos(a-s.dir)<-.25)continue;e.hp-=damage;e.flash=.22;const nx=clamp(e.x+Math.cos(a)*18,24,WIDTH-24),ny=clamp(e.y+Math.sin(a)*18,24,HEIGHT-24);if(!blocked(nx,e.y,8))e.x=nx;if(!blocked(e.x,ny,8))e.y=ny;hit++;if(e.hp<=0){s.kills++;s.earned+=e.boss?5:1;s.score+=e.boss?2200:240;if(e.boss)s.bossDown=true;}}
 s.rivals=s.rivals.filter(e=>e.hp>0);s.event=hit?(power?'City blast ×':'Strike ×')+hit:'Attack missed — close the distance';return true;
}
export function pause(s:State){if(!active(s))return;s.resume=s.phase;s.phase='paused';s.vx=s.vy=s.speed=0;}
export function resume(s:State){if(s.phase==='paused')s.phase=s.resume;}
export function finish(s:State,won:boolean){
 if(!active(s))return false;
 s.phase=won?'won':'lost';s.vx=s.vy=s.speed=0;
 const score=Math.round(s.score+(won?800+s.gate*100:0));
 s.career.best=Math.max(s.career.best,score);s.career.score=score;
 // Job parts never leak into the garage before a successful return.
 if(won){s.career.parts+=s.earned;s.career.cash+=s.earned*40+250;s.career.completed++;if(s.mode==='campaign'||s.mode==='online')s.career.mission++;}
 s.career.x=s.x;s.career.y=s.y;s.event=won?'Job complete · parts banked':'Job failed · banked parts safe';return true;
}
export function tick(s:State,dx:number,dy:number,dt:number){
 if(!active(s))return;dt=clamp(dt,0,.04);s.elapsed+=dt;s.cooldown=Math.max(0,s.cooldown-dt);s.dash=Math.max(0,s.dash-dt);s.strike=Math.max(0,s.strike-dt);s.blast=Math.max(0,s.blast-dt);s.hit=Math.max(0,s.hit-dt);s.boost=Math.min(100,s.boost+dt*15);
 const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}
 const road=Math.min(...[200,600,1000].map(x=>Math.abs(s.x-x)),... [200,650].map(y=>Math.abs(s.y-y)))<66;
 const top=(s.ride?285:172)*(s.career.upgrades.includes('engine')&&s.ride?1.32:1)*(s.dash>0?1.65:1)*(road||!s.ride?1:.68);
 if(l>.04){const dir=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(dir-s.dir),Math.cos(dir-s.dir));s.dir+=delta*Math.min(1,dt*(s.ride?12:24));}
 const response=l>.04?Math.min(1,dt*13):1;
 s.vx+=(dx*top-s.vx)*response;s.vy+=(dy*top-s.vy)*response;if(l<=.04)s.vx=s.vy=0;
 const nx=clamp(s.x+s.vx*dt,20,WIDTH-20),ny=clamp(s.y+s.vy*dt,20,HEIGHT-20);if(!blocked(nx,s.y,s.ride?12:8))s.x=nx;else s.vx=0;if(!blocked(s.x,ny,s.ride?12:8))s.y=ny;else s.vy=0;s.speed=Math.hypot(s.vx,s.vy);
 if(s.phase==='route'&&s.ride&&distance(s,s.target)<55){s.gate++;s.score+=180+Math.max(0,Math.round(240-s.elapsed*10));if(s.gate<s.route.length){s.target=s.route[s.gate]!;s.event='Checkpoint cleared · next gate';}else{s.phase='crew';spawnCrew(s);s.event=s.career.mission%3===0?'Defeat the Kingpin and crew':'Clear the rival crew';}}
 if(s.phase==='return'&&distance(s,s.target)<50){s.returnGate++;if(s.returnGate>=s.returnRoute.length){finish(s,true);return;}s.target=s.returnRoute[s.returnGate]!;}
 for(const e of s.rivals){e.flash=Math.max(0,e.flash-dt);e.attack=Math.max(0,e.attack-dt);const d=distance(s,e),a=Math.atan2(s.y-e.y,s.x-e.x),speed=e.boss?69:69+e.type*11+s.difficulty*10;
  if(d>30){const nx=e.x+Math.cos(a)*Math.min(d-29,speed*dt),ny=e.y+Math.sin(a)*Math.min(d-29,speed*dt);if(!blocked(nx,e.y,8))e.x=nx;if(!blocked(e.x,ny,8))e.y=ny;}
  if(d<42&&e.attack===0){e.attack=e.boss?1.25:.95;e.flash=.11;s.hp=Math.max(0,s.hp-(e.boss?13:3+s.difficulty));s.hit=.28;s.lastDamage=s.elapsed;}
 }
 if(s.hp<=0){finish(s,false);return;}
 if(s.phase==='crew'&&s.rivals.length===0){s.phase='return';s.returnRoute=[...s.route.slice(0,-1).reverse(),GARAGE];s.returnGate=0;s.target=s.returnRoute[0]!;s.event='Crew cleared · return to bank your parts';}
 if(s.phase==='survival'&&s.rivals.length===0){if(s.wave>=5){finish(s,true);return;}s.wave++;s.hp=Math.min(s.maxHp,s.hp+12);spawnCrew(s);s.event='Wave '+s.wave+' incoming';}
 if(s.phase==='hunt'){if(s.elapsed>=90){finish(s,true);return;}if(!s.rivals.length){s.wave++;spawnCrew(s);}}
}
