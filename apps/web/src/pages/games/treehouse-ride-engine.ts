export type RoadKind='raider'|'branch'|'gap'|'shard'|'coin'|'fuel'|'boss';
export type RideMode='campaign'|'survival'|'local'|'online';
export type RoadObject={id:number;kind:RoadKind;z:number;x:number;hp:number;maxHp:number;phase:number};
export type Pulse={x:number;z:number;life:number};
export type Impact={x:number;z:number;kind:'gold'|'red'|'cyan';life:number};
export type RideInput={steer:number;throttle:number;fire:boolean};
export type RideRoute='canopy'|'storm';
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
export const ROAD_DEPTH=760;
export const ROUTES={canopy:{name:'GOLD CANOPY',color:'#f7cb74',speed:1,loot:2},storm:{name:'STORM BRIDGE',color:'#7fe5ff',speed:1.16,loot:3}} as const;
export class CrownRide {
 elapsed=0; distance=0; speed=42; x=0; velocity=0; armor:number; maxArmor:number; boost=100;
 score=0; shards=0; coins=0; kills=0; collected=0; route:RideRoute='canopy'; routeChosen=0;
 objects:RoadObject[]=[]; shots:Pulse[]=[]; impacts:Impact[]=[];
 status:'riding'|'won'|'lost'='riding'; event='Ride to the first fork'; bossSpawned=false; bossDefeated=false;
 dashTime=0; crownTime=0; hitTime=0; fireCooldown=0; bossFire=0;
 target:number; private nextSpawn=180; private nextId=1; private wave=0; private seed:number;
 chapter:number;difficulty:number;mode:RideMode;upgrades:ReadonlySet<string>;
 constructor(chapter:number,difficulty:number,mode:RideMode,upgrades:ReadonlySet<string>,seed=72351){
  this.chapter=chapter;this.difficulty=difficulty;this.mode=mode;this.upgrades=upgrades;
  this.seed=seed>>>0;this.maxArmor=100+(upgrades.has('armor')?45:0);this.armor=this.maxArmor;
  this.target=3200+Math.min(10,chapter-1)*220;
  this.spawn('shard',0,220);this.spawn('raider',0,470);
 }
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 private spawn(kind:RoadKind,x:number,z:number,hp=1){this.objects.push({id:this.nextId++,kind,x,z,hp,maxHp:hp,phase:this.random()*Math.PI*2});}
 get fork(){return this.routeChosen<2&&this.distance>=[760,1700][this.routeChosen]!;}
 choose(route:RideRoute){if(this.status!=='riding'||!this.fork)return false;this.route=route;this.routeChosen++;this.event=ROUTES[route].name+' route engaged';return true;}
 fire(){if(this.status!=='riding'||this.boost<5||this.fireCooldown>0)return false;this.boost-=5;this.fireCooldown=.24;this.shots.push({x:this.x,z:0,life:1.65});return true;}
 dash(){if(this.status!=='riding'||this.boost<22||this.dashTime>0)return false;this.boost-=22;this.dashTime=1.6;this.event='NITRO SURGE';return true;}
 crown(){if(this.status!=='riding'||!this.upgrades.has('ultimate')||this.boost<65||this.crownTime>0)return false;this.boost-=65;this.crownTime=4;this.event='OMEGA CROWN • shield and rapid fire';return true;}
 damage(amount:number){if(this.hitTime>0||this.dashTime>0||this.crownTime>0)return;this.armor=Math.max(0,this.armor-amount);this.hitTime=.82;this.event='HULL HIT';this.impact(this.x,0,'red');if(this.armor<=0)this.status='lost';}
 private impact(x:number,z:number,kind:Impact['kind']){if(this.impacts.length>=28)this.impacts.shift();this.impacts.push({x,z,kind,life:.7});}
 private destroy(o:RoadObject){if(o.hp>0)return;this.kills++;this.score+=o.kind==='boss'?1800:450;this.impact(o.x,o.z,'gold');if(o.kind==='boss'){this.bossDefeated=true;this.event='CROWN GUARDIAN DEFEATED';this.shards+=4;}else this.event='SKY RAIDER DESTROYED';}
 step(dt:number,input:RideInput){
  if(this.status!=='riding'||!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.05);
  this.elapsed+=dt;this.fireCooldown=Math.max(0,this.fireCooldown-dt);this.dashTime=Math.max(0,this.dashTime-dt);this.crownTime=Math.max(0,this.crownTime-dt);this.hitTime=Math.max(0,this.hitTime-dt);
  const desired=clamp(55+input.throttle*33+(this.upgrades.has('turbo')?12:0),24,100)*ROUTES[this.route].speed+(this.dashTime>0?65:0);
  this.speed+=(desired-this.speed)*Math.min(1,dt*3.2);this.velocity+=(clamp(input.steer,-1,1)*1.65-this.velocity)*Math.min(1,dt*9);this.x=clamp(this.x+this.velocity*dt,-.93,.93);
  const travel=this.speed*dt;this.distance+=travel;this.score+=travel*.7;this.boost=Math.min(100,this.boost+dt*(this.crownTime>0?3:10));
  if(input.fire||this.crownTime>0)this.fire();
  if(this.fork&&this.distance>[930,1870][this.routeChosen]!)this.choose(this.x<0?'canopy':'storm');
  if(this.distance>=this.nextSpawn){
   const lane=[-.68,0,.68][Math.floor(this.random()*3)]!;
   this.wave++;const kind=this.wave%4===0?'raider':this.wave%4===1?'branch':this.wave%4===2?'gap':'raider';
   this.spawn(kind,lane,650,kind==='raider'?1:1);
   this.spawn(this.wave%3===0?'shard':this.wave%3===1?'coin':'fuel',lane===0?.68:0,760);
   this.nextSpawn+=155-this.difficulty*11;
  }
  if(!this.bossSpawned&&this.distance>=this.target-850&&this.mode!=='survival'){
   this.bossSpawned=true;this.spawn('boss',0,420,5+this.difficulty);this.event='CROWN GUARDIAN • defeat to unlock the gate';
  }
  for(const o of this.objects){
   if(o.kind==='boss'){
    o.z=Math.max(245,o.z-travel*.55);o.x=Math.sin(this.elapsed*.8+o.phase)*.63;
    this.bossFire+=dt;if(this.bossFire>3.4-this.difficulty*.35){this.bossFire=0;this.spawn('gap',o.x,200);}
   }else {
    o.z-=travel*(o.kind==='raider'?1.18:1);
    if(o.kind==='raider')o.x=clamp(o.x+Math.sin(this.elapsed*2+o.phase)*dt*.22,-.85,.85);
   }
   if(o.z<18&&o.z>-28&&Math.abs(o.x-this.x)<(this.upgrades.has('magnet')&&['coin','shard','fuel'].includes(o.kind)?.49:.24)){
    if(o.kind==='shard'){this.shards+=ROUTES[this.route].loot;this.collected++;this.score+=210;this.impact(o.x,0,'cyan');}
    else if(o.kind==='coin'){this.coins+=25;this.score+=150;this.impact(o.x,0,'gold');}
    else if(o.kind==='fuel'){this.boost=Math.min(100,this.boost+30);this.impact(o.x,0,'cyan');}
    else {this.damage(o.kind==='raider'?24:o.kind==='gap'?32:18);}
    o.hp=0;o.z=-100;
   }
  }
  for(const shot of this.shots){
   const old=shot.z;shot.z+=480*dt;shot.life-=dt;
   for(const o of this.objects){if(shot.life<=0||o.hp<=0||!['raider','boss'].includes(o.kind))continue;
    if(o.z>=old-24&&o.z<=shot.z+24&&Math.abs(o.x-shot.x)<(o.kind==='boss'?.32:.23)){
     o.hp-=this.crownTime>0?2:1;shot.life=0;this.impact(o.x,o.z,'cyan');this.destroy(o);break;
    }
   }
  }
  this.objects=this.objects.filter(o=>o.hp>0&&o.z>-50);this.shots=this.shots.filter(s=>s.life>0&&s.z<ROAD_DEPTH);
  for(const fx of this.impacts){fx.life-=dt;fx.z-=travel;}this.impacts=this.impacts.filter(fx=>fx.life>0);
  if(this.status==='riding'&&this.mode==='campaign'&&this.distance>=this.target&&this.bossDefeated){this.status='won';this.event='CROWN GATE CLEARED';}
  if(this.status==='riding'&&(this.mode==='local'||this.mode==='online')&&this.elapsed>=90){this.status='won';this.event='SCORE RUN COMPLETE';}
 }
}
