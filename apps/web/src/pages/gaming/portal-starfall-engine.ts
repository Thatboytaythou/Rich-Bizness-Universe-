import {W,H,STEP} from './portal-velocity-engine.ts';
export {STEP};
export type ShipId='phantom'|'nova'|'titan';
export const SHIPS={
 phantom:{name:'PHANTOM X',description:'Rapid pulse • lightning strike',color:'#78fbec',speed:520,rate:.13,hp:3,special:'Lightning Nova'},
 nova:{name:'NOVA WRAITH',description:'Triple spread • orbital cyclone',color:'#ffad69',speed:440,rate:.28,hp:3,special:'Orbital Cyclone'},
 titan:{name:'TITAN OMEGA',description:'Piercing beam • gravity shock',color:'#cf9dff',speed:355,rate:.25,hp:5,special:'Gravity Shock'}
} as const;
export const SECTORS=[
 {name:'ORBITAL GRAVEYARD',rule:'Fragmenting asteroids',color:'#68f5d0'},
 {name:'SOLAR STORM',rule:'Fast raiders • solar debris',color:'#ffb865'},
 {name:'OMEGA NEBULA',rule:'Void carriers • heavy cores',color:'#d49aff'}
] as const;
export type CombatMode='combat'|'combat-endless'|'combat-practice'|'combat-local'|'combat-online';
export type Body={id:number;x:number;y:number;vx:number;vy:number;r:number;hp:number;max:number;kind:'rock'|'raider'|'carrier';size:number;angle:number;spin:number;shot:number};
export type Pulse={x:number;y:number;vx:number;vy:number;life:number;damage:number;enemy:boolean;pierce:number;hit:number[]};
export type Fx={x:number;y:number;vx:number;vy:number;life:number;max:number;size:number;color:string;ring?:boolean};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const edge=(n:number,max:number)=>((n%max)+max)%max;
const delta=(a:number,b:number,max:number)=>((a-b+max*1.5)%max)-max/2;
const distance=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(delta(a.x,b.x,W),delta(a.y,b.y,H));
export class Starfall {
 mode:CombatMode;shipId:ShipId;difficulty:number;seed:number;upgrades:ReadonlySet<string>;
 x=180;y=400;vx=0;vy=0;heading=0;dx=0;dy=0;aimPoint:{x:number;y:number}|null=null;
 wave=1;elapsed=0;waveTime=0;intermission=0;score=0;chain=0;peak=0;energy=0;health:number;shield=0;dash=0;burst=0;cooldown=0;fireCooldown=0;invuln=0;flash=0;firing=false;done=false;won=false;reason='';kills=0;rocks=0;enemies=0;shots=0;contacts=0;id=0;lastKill=0;
 bodies:Body[]=[];pulses:Pulse[]=[];effects:Fx[]=[];
 constructor(mode:CombatMode='combat',ship:ShipId='phantom',difficulty=2,seed=1729,upgrades:ReadonlySet<string>=new Set()){this.upgrades=upgrades;this.mode=mode;this.shipId=ship;this.difficulty=clamp(difficulty,1,3);this.seed=seed>>>0;this.health=this.ship.hp;this.spawn();}
 get ship(){return SHIPS[this.shipId]}
 get sector(){return Math.floor(((this.wave-1)%6)/2)}
 get world(){return SECTORS[this.sector]!}
 get remaining(){return this.mode==='combat-endless'?Infinity:Math.max(0,120-this.elapsed)}
 get targets(){return this.bodies.length}
 random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296}
 addBody(kind:Body['kind'],x:number,y:number,size:number,vx?:number,vy?:number){const r=kind==='rock'?[19,34,54][size]!:kind==='raider'?28:66,hp=kind==='rock'?[1,2,4][size]!:kind==='raider'?3+this.difficulty:14+this.difficulty*3;const angle=this.random()*Math.PI*2,speed=45+this.difficulty*15+this.sector*18+this.random()*38;const body={id:++this.id,x:edge(x,W),y:edge(y,H),vx:vx??Math.cos(angle)*speed,vy:vy??Math.sin(angle)*speed,r,hp,max:hp,kind,size,angle,spin:(this.random()-.5)*1.7,shot:.9+this.random()*1.8};this.bodies.push(body);return body;}
 spawn(){
  this.waveTime=0;this.intermission=0;
  // The opening asteroid is directly ahead; every other rock starts away from the ship.
  this.addBody('rock',this.x+365,this.y,2,-22,0);
  for(let i=0;i<3+Math.min(4,this.wave)+this.difficulty;i++){let a=(i+.4)*Math.PI*2/(4+Math.min(4,this.wave)+this.difficulty);this.addBody('rock',this.x+Math.cos(a)*(320+this.random()*190),this.y+Math.sin(a)*(215+this.random()*95),i%3===0?2:1);}
  for(let i=0;i<Math.min(4,Math.max(0,this.wave-1));i++)this.addBody('raider',this.x+440+i*80,this.y-180+i*110,1);
  if(this.wave%2===0)this.addBody('carrier',this.x+550,this.y+130,2);
 }
 steer(dx:number,dy:number){const n=Math.hypot(dx,dy);this.dx=Number.isFinite(n)?dx/Math.max(1,n):0;this.dy=Number.isFinite(n)?dy/Math.max(1,n):0;this.aimPoint=null;}
 aim(x:number,y:number){if(Number.isFinite(x)&&Number.isFinite(y))this.aimPoint={x:clamp(x,20,W-20),y:clamp(y,20,H-20)}}
 stop(){this.dx=this.dy=0;this.aimPoint=null;this.vx=this.vy=0;}
 setFire(on:boolean){this.firing=on;if(on&&!this.done&&this.fireCooldown<=0)this.fire();}
 get aimAngle(){let target:Body|undefined,best=Infinity;for(const b of this.bodies){const d=distance(b,this);if(d<best){target=b;best=d;}}return target?Math.atan2(delta(target.y,this.y,H),delta(target.x,this.x,W)):this.heading;}
 fire(){if(this.done||this.fireCooldown>0)return false;this.fireCooldown=this.ship.rate;const a=this.aimAngle;this.heading=a;const spread=this.shipId==='nova'?[-.19,0,.19]:[0];for(const offset of spread){const t=a+offset,speed=this.shipId==='titan'?830:930;this.pulses.push({x:edge(this.x+Math.cos(t)*36,W),y:edge(this.y+Math.sin(t)*36,H),vx:Math.cos(t)*speed,vy:Math.sin(t)*speed,life:1.16,damage:this.shipId==='titan'?3:1,enemy:false,pierce:this.shipId==='titan'?3:1,hit:[]});this.shots++;}this.pulses=this.pulses.slice(-160);return true;}
 cost(action:'dash'|'shield'|'burst'){return action==='dash'?18:action==='shield'?28:this.upgrades.has('crown')?45:55}
 usable(action:'dash'|'shield'|'burst'){return !this.done&&this.energy>=this.cost(action)&&(action==='dash'?this.dash===0&&this.cooldown===0:action==='shield'?this.shield===0:this.burst===0)}
 power(action:'dash'|'shield'|'burst'){if(!this.usable(action))return false;this.energy-=this.cost(action);if(action==='dash'){this.dash=this.upgrades.has('core')?.8:.6;this.cooldown=1.2;}else if(action==='shield'){this.shield=1;}else{this.burst=1.6;this.flash=.55;const range=this.shipId==='nova'?300:this.shipId==='phantom'?460:350;this.effect(this.x,this.y,this.ship.color,36,true);const nearby=this.bodies.filter(b=>distance(b,this)<range).sort((a,b)=>distance(a,this)-distance(b,this));
 if(this.shipId==='phantom'){for(const b of nearby.slice(0,5)){for(let i=1;i<=7;i++){const f=i/8;this.effect(edge(this.x+delta(b.x,this.x,W)*f,W),edge(this.y+delta(b.y,this.y,H)*f,H),this.ship.color,2);}this.hit(b,4);}}
 else if(this.shipId==='nova'){for(let i=0;i<16;i++){const a=i*Math.PI/8;this.pulses.push({x:this.x,y:this.y,vx:Math.cos(a)*760,vy:Math.sin(a)*760,life:.85,damage:2,enemy:false,pierce:2,hit:[]});}for(const b of nearby)this.hit(b,2);}
 else{for(const b of nearby){b.vx*=.12;b.vy*=.12;this.hit(b,6);}}
 this.pulses=this.pulses.filter(p=>!p.enemy||distance(p,this)>range);}return true;}
 effect(x:number,y:number,color:string,count:number,ring=false){if(this.effects.length>190)return;if(ring)this.effects.push({x,y,vx:0,vy:0,life:.6,max:.6,size:85,color,ring:true});for(let i=0;i<count;i++){const a=i*Math.PI*2/count+this.random()*.25,v=85+this.random()*210,t=.2+this.random()*.5;this.effects.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:t,max:t,size:2+this.random()*6,color});}}
 hit(b:Body,damage:number){if(!this.bodies.includes(b))return;this.contacts++;b.hp-=damage;this.effect(b.x,b.y,b.kind==='rock'?'#efc9a0':this.ship.color,4);if(b.hp>0)return;
 this.bodies=this.bodies.filter(z=>z!==b);this.kills++;if(b.kind==='rock')this.rocks++;else this.enemies++;
 this.chain=this.elapsed-this.lastKill<4?Math.min(12,this.chain+1):1;this.lastKill=this.elapsed;this.peak=Math.max(this.peak,this.chain);
 this.score+=Math.round((b.kind==='carrier'?1000:b.kind==='raider'?300:70+b.size*45)*(1+(this.chain-1)*.16));this.energy=Math.min(100,this.energy+(b.kind==='rock'?b.size===0?7:12:b.kind==='raider'?20:38));this.effect(b.x,b.y,b.kind==='rock'?'#ffbf84':this.ship.color,b.kind==='carrier'?38:16,true);
 if(b.kind==='rock'&&b.size>0){for(const side of [-1,1])this.addBody('rock',b.x+side*b.r*.28,b.y+side*b.r*.28,b.size-1,b.vx+side*80,b.vy-side*90);}
 }
 collide(){if(this.invuln||this.dash)return;const contact=this.bodies.find(b=>distance(b,this)<b.r+23),shot=this.pulses.find(p=>p.enemy&&distance(p,this)<27);if(!contact&&!shot)return;
 if(shot)this.pulses=this.pulses.filter(p=>p!==shot);this.invuln=1.25;this.flash=.28;this.effect(this.x,this.y,'#ff876a',18,true);if(this.shield){this.shield=0;return;}this.health--;this.chain=this.upgrades.has('chain')?Math.floor(this.chain/2):0;this.energy=Math.max(0,this.energy-10);if(this.health<=0){this.done=true;this.reason='wrecked';}}
 tick(dt:number){if(this.done||dt<=0||dt>.1||!Number.isFinite(dt))return;this.elapsed+=dt;this.waveTime+=dt;this.dash=Math.max(0,this.dash-dt);this.cooldown=Math.max(0,this.cooldown-dt);this.burst=Math.max(0,this.burst-dt);this.fireCooldown=Math.max(0,this.fireCooldown-dt);this.invuln=Math.max(0,this.invuln-dt);this.flash=Math.max(0,this.flash-dt);
 let dx=this.dx,dy=this.dy;if(this.aimPoint){const x=this.aimPoint.x-this.x,y=this.aimPoint.y-this.y,n=Math.hypot(x,y);dx=n>3?x/Math.max(n,70):0;dy=n>3?y/Math.max(n,70):0;}const mag=Math.hypot(dx,dy),speed=this.ship.speed*(this.upgrades.has('core')?1.08:1)*(this.dash?2.1:1),alpha=Math.min(1,dt*9);if(mag>.005){this.vx+=(dx*speed-this.vx)*alpha;this.vy+=(dy*speed-this.vy)*alpha;if(!this.firing)this.heading=Math.atan2(dy,dx);}else if(this.dash){this.vx+=(Math.cos(this.heading)*speed-this.vx)*alpha;this.vy+=(Math.sin(this.heading)*speed-this.vy)*alpha;}else{this.vx*=Math.max(0,1-dt*5);this.vy*=Math.max(0,1-dt*5);}
 this.x=edge(this.x+this.vx*dt,W);this.y=edge(this.y+this.vy*dt,H);
 if(this.firing&&this.fireCooldown<=0)this.fire();
 for(const b of this.bodies){if(b.kind!=='rock'){const a=Math.atan2(delta(this.y,b.y,H),delta(this.x,b.x,W)),desired=b.kind==='carrier'?48:90+this.sector*20;b.vx+=(Math.cos(a)*desired-b.vx)*dt*1.3;b.vy+=(Math.sin(a)*desired-b.vy)*dt*1.3;b.angle=a;b.shot-=dt;if(b.shot<=0){b.shot=b.kind==='carrier'?1.4:2.6-this.difficulty*.3;const spread=b.kind==='carrier'?[-.25,0,.25]:[0];for(const off of spread)this.pulses.push({x:b.x,y:b.y,vx:Math.cos(a+off)*290,vy:Math.sin(a+off)*290,life:2.7,damage:1,enemy:true,pierce:1,hit:[]});}}else b.angle+=b.spin*dt;b.x=edge(b.x+b.vx*dt,W);b.y=edge(b.y+b.vy*dt,H);}
 for(const p of this.pulses){p.life-=dt;p.x=edge(p.x+p.vx*dt,W);p.y=edge(p.y+p.vy*dt,H);if(!p.enemy&&p.life>0)for(const b of [...this.bodies]){if(p.pierce<=0)break;if(!p.hit.includes(b.id)&&distance(p,b)<b.r+7){p.hit.push(b.id);this.hit(b,p.damage);if(--p.pierce<=0)p.life=0;}}}
 this.pulses=this.pulses.filter(p=>p.life>0).slice(-160);this.collide();for(const f of this.effects){f.life-=dt;f.x+=f.vx*dt;f.y+=f.vy*dt;}this.effects=this.effects.filter(f=>f.life>0).slice(-200);
 if(this.done)return;if(!this.bodies.length){this.intermission+=dt;if(this.intermission>=1){if(this.wave>=6&&this.mode!=='combat-endless'){this.done=true;this.won=true;this.reason='clear';return;}this.wave++;this.spawn();}}if(this.remaining<=0){this.done=true;this.reason='timeout';}
 }
}
