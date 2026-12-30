export const STEP=1/60,W=1280,H=800;
export type Mode='campaign'|'endless'|'practice'|'local'|'online';
export type Power='dash'|'burst'|'shield';
export const WORLDS=[
 {name:'Emerald Nexus',color:'#53fac8',rule:'Precision flight',speed:1,wind:0,drift:0},
 {name:'Glacier Drift',color:'#83d8ff',rule:'Ice inertia • brake early',speed:1.16,wind:0,drift:.8},
 {name:'Inferno Forge',color:'#ff9d57',rule:'Thermal lift • compensate',speed:1.12,wind:-85,drift:0},
 {name:'Astral Abyss',color:'#cb9cff',rule:'Gravity tide • steer against pull',speed:.95,wind:100,drift:.25}
] as const;
export const GATES=['Nexus Entry','Emerald Span','Prism Passage','Glacier Sentinel','Frozen Halo','Diamond Rift','Forge Sentinel','Solar Bridge','Ember Singularity','Abyss Sentinel','Gravity Crown','Omega Gate'] as const;
const clamp=(x:number,l:number,h:number)=>Math.min(h,Math.max(l,x));
export type Hazard={x:number;y:number;r:number;vx:number;vy:number;kind:'mine'|'laser'|'sentinel'};
type Gate={x:number;y:number;r:number};
const layout=[[1030,400],[230,180],[1040,645],[220,610],[1050,180],[220,400],[1040,400],[250,165],[1040,620],[230,650],[1010,200],[240,400]];
export class Velocity {
 x=180;y=400;vx=0;vy=0;energy=0;health=3;score=0;chain=0;peak=0;gates=0;hits=0;elapsed=0;gateTime=0;shield=0;dash=0;burst=0;cooldown=0;invuln=0;flash=0;done=false;won=false;reason='';aimPoint:{x:number;y:number}|null=null;dx=0;dy=0;
 gate:Gate={x:1030,y:400,r:65};hazards:Hazard[]=[];
 mode:Mode;difficulty:number;seed:number;upgrades:ReadonlySet<string>;
 constructor(mode:Mode='campaign',difficulty=2,seed=1729,upgrades:ReadonlySet<string>=new Set()){this.mode=mode;this.difficulty=difficulty;this.seed=seed;this.upgrades=upgrades;this.spawn();}
 get sector(){return Math.floor((this.gates%12)/3)}
 get world(){return WORLDS[this.sector]!}
 get label(){return GATES[this.gates%12]!}
 get boss(){return (this.gates+1)%3===0}
 get remaining(){return this.mode==='endless'?Infinity:Math.max(0,90-this.elapsed)}
 private random(i:number){let n=Math.imul(this.seed+this.gates*137+i*113,2654435761)>>>0; n^=n>>>16;return (n>>>0)/4294967296}
 spawn(){const p=layout[this.gates%12]!;this.gate={x:p[0]!,y:p[1]!,r:this.boss?54:64};this.gateTime=0;this.hazards=[];let count=3+this.difficulty+Math.min(3,this.sector);for(let i=0;i<count;i++){const x=335+this.random(i*4+1)*640,y=85+this.random(i*4+2)*630; if(Math.hypot(x-this.x,y-this.y)<130||Math.hypot(x-this.gate.x,y-this.gate.y)<115)continue;this.hazards.push({x,y,r:25+this.random(i*4+3)*12,vx:(i%2?1:-1)*(32+this.difficulty*15+this.sector*12),vy:(i%3?1:-1)*(36+this.sector*15),kind:i%3===0?'laser':'mine'});}if(this.boss)this.hazards.push({x:W/2,y:400,r:53,vx:0,vy:155+this.difficulty*18,kind:'sentinel'});}
 steer(dx:number,dy:number){const n=Math.max(1,Math.hypot(dx,dy));this.dx=Number.isFinite(n)?dx/n:0;this.dy=Number.isFinite(n)?dy/n:0;this.aimPoint=null;}
 aim(x:number,y:number){if(Number.isFinite(x)&&Number.isFinite(y))this.aimPoint={x:clamp(x,35,W-35),y:clamp(y,35,H-35)};}
 stop(){this.aimPoint=null;this.dx=this.dy=this.vx=this.vy=0;}
 cost(p:Power){return p==='dash'?18:p==='shield'?30:this.upgrades.has('crown')?45:50}
 usable(p:Power){return !this.done&&this.energy>=this.cost(p)&&(p==='dash'?this.dash===0&&this.cooldown===0:p==='shield'?this.shield===0:this.burst===0);}
 power(p:Power){if(!this.usable(p))return false;this.energy-=this.cost(p);if(p==='dash'){this.dash=this.upgrades.has('core')?.65:.48;this.cooldown=1.2;const v=Math.hypot(this.vx,this.vy);if(v<1){this.vx=580;this.vy=0;}}else if(p==='shield'){this.shield=1;}else{this.burst=2.2;this.flash=.45;this.hazards=this.hazards.filter(h=>h.kind==='sentinel'||Math.hypot(h.x-this.x,h.y-this.y)>370);}return true;}
 tick(dt:number){if(this.done||!Number.isFinite(dt)||dt<=0||dt>.1)return;this.elapsed+=dt;this.gateTime+=dt;this.dash=Math.max(0,this.dash-dt);this.burst=Math.max(0,this.burst-dt);this.cooldown=Math.max(0,this.cooldown-dt);this.invuln=Math.max(0,this.invuln-dt);this.flash=Math.max(0,this.flash-dt);
 const world=this.world;let dx=this.dx,dy=this.dy;if(this.aimPoint){const x=this.aimPoint.x-this.x,y=this.aimPoint.y-this.y,n=Math.hypot(x,y);dx=n>2?x/Math.max(n,95):0;dy=n>2?y/Math.max(n,95):0;}
 const speed=(this.dash>0?1120:630)*world.speed;const move=Math.hypot(dx,dy)>0.001;const alpha=Math.min(1,dt*(world.drift?5:12));
 if(move){this.vx+=(dx*speed-this.vx)*alpha;this.vy+=(dy*speed+world.wind-this.vy)*alpha;}else if(this.dash>0){const n=Math.max(1,Math.hypot(this.vx,this.vy));this.vx=this.vx/n*speed;this.vy=this.vy/n*speed;}else{this.vx*=Math.max(0,1-dt*(world.drift?3:12));this.vy+=(world.wind-this.vy)*Math.min(1,dt*7);if(world.wind===0&&Math.abs(this.vy)<.1)this.vy=0;}
 this.x=clamp(this.x+this.vx*dt,35,W-35);this.y=clamp(this.y+this.vy*dt,35,H-35);
 for(const h of this.hazards){h.x+=h.vx*dt;h.y+=h.vy*dt;if(h.x<65||h.x>W-65){h.x=clamp(h.x,65,W-65);h.vx*=-1;}if(h.y<65||h.y>H-65){h.y=clamp(h.y,65,H-65);h.vy*=-1;}}
 if(!this.invuln&&!this.dash&&!this.burst){const hit=this.hazards.find(h=>Math.hypot(h.x-this.x,h.y-this.y)<h.r+24);if(hit){this.invuln=1.4;this.flash=.24;if(this.shield){this.shield=0;}else{this.hits++;this.health--;this.chain=this.upgrades.has('chain')?Math.floor(this.chain/2):0;this.energy=Math.max(0,this.energy-10);this.vx=-this.vx*.35;this.vy=-this.vy*.35;if(this.health<=0){this.done=true;this.reason='wrecked';return;}}}}
 if(Math.hypot(this.x-this.gate.x,this.y-this.gate.y)<this.gate.r+22){const boss=this.boss;this.gates++;this.chain=Math.min(12,this.chain+1);this.peak=Math.max(this.peak,this.chain);this.score+=Math.round((350+(boss?220:0)+Math.max(0,240-this.gateTime*30))*Math.min(4,1+(this.chain-1)*.22));this.energy=Math.min(100,this.energy+(this.upgrades.has('core')?28:24));this.flash=.5;if(this.mode!=='endless'&&this.gates>=12){this.done=true;this.won=true;this.reason='clear';return;}this.spawn();}
 if(this.remaining<=0){this.done=true;this.reason='timeout';}
 }
}
