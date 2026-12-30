export const W=360,H=464,FLOOR=411,STEP=1/120;
export const STAGES=[{name:'Emerald Heights',sky:'#103b35',glow:'#53fac4'},{name:'Obsidian District',sky:'#29203e',glow:'#bd8dff'},{name:'Golden Tempest',sky:'#51301d',glow:'#ffc569'}] as const;
export type Kind='cash'|'gold'|'hazard'|'shield'|'magnet'|'crown';
export type Drop={id:number,x:number,y:number,v:number,kind:Kind};
export type Mode='career'|'endless'|'local'|'online'|'practice';
export type Power='dash'|'magnet'|'shield';
export type Event={kind:Kind,x:number,y:number,text:string,ttl:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export class Tempest {
 x=W/2; speed=0; axis=0; target:number|null=null; elapsed=0; score=0; combo=0; peak=0; catches=0; crowns=0; health=3; energy=0; shields=0; magnet=0; dash=0; dashCooldown=0; done=false; spawn=.15; id=0; drops:Drop[]=[]; events:Event[]=[];
 mode:Mode; difficulty:number; private random:()=>number; constructor(mode:Mode='career',difficulty=2,random=Math.random){this.mode=mode;this.difficulty=difficulty;this.random=random;}
 get wave(){return Math.min(9,1+Math.floor(this.elapsed/20))}
 get stage(){return STAGES[Math.min(2,this.wave-1)]!}
 get remaining(){return this.mode==='endless'?Infinity:Math.max(0,60-this.elapsed)}
 get multiplier(){return 1+Math.min(7,Math.floor(this.combo/4))}
 get reason(){return this.health<=0?'wrecked':'complete'}
 steer(n:number){this.axis=clamp(n,-1,1);this.target=null;}
 aim(x:number){this.target=clamp(x,25,W-25);this.axis=0;}
 stop(){this.axis=0;this.target=null;this.speed=0;}
 usable(p:Power){return !this.done&&(p==='dash'?this.energy>=18&&this.dashCooldown===0:p==='magnet'?this.energy>=40&&this.magnet===0:this.energy>=30&&this.shields<2);}
 power(p:Power){if(!this.usable(p))return false;if(p==='dash'){this.energy-=18;this.dash=.65;this.dashCooldown=2;}else if(p==='magnet'){this.energy-=40;this.magnet=6;}else{this.energy-=30;this.shields++;}this.events.push({kind:p==='dash'?'gold':p,x:this.x,y:FLOOR-35,text:p.toUpperCase(),ttl:.9});return true;}
 private emit(kind:Kind,text:string){this.events.push({kind,x:this.x,y:FLOOR-25,text,ttl:.75});if(this.events.length>24)this.events.shift();}
 private collect(d:Drop){if(d.kind==='hazard'){if(this.shields){this.shields--;this.emit(d.kind,'BLOCKED');}else{this.health=Math.max(0,this.health-1);this.combo=0;this.emit(d.kind,'IMPACT −1');}return;}if(d.kind==='shield'){this.shields=Math.min(2,this.shields+1);this.emit(d.kind,'SHIELD +1');return;}if(d.kind==='magnet'){this.magnet=6;this.emit(d.kind,'MAGNET');return;}this.catches++;this.combo++;this.peak=Math.max(this.peak,this.combo);const gain=(d.kind==='crown'?500:d.kind==='gold'?180:65)*this.multiplier;this.score+=gain;this.energy=Math.min(100,this.energy+(d.kind==='crown'?28:d.kind==='gold'?12:5));if(d.kind==='crown')this.crowns++;this.emit(d.kind,'+'+gain);}
 private add(){const r=this.random(),n=this.id++;let kind:Kind=n===0?'cash':n%23===22?'crown':r<.55?'cash':r<.72?'gold':r<.86?'hazard':r<.93?'shield':'magnet';let x=n===0?W/2:25+this.random()*(W-50);if(kind==='hazard'){const last=this.drops.find(d=>d.kind==='hazard'&&d.y<95&&Math.abs(d.x-x)<90);if(last)kind='gold';}this.drops.push({id:n,x,y:-22,v:105+this.difficulty*18+this.wave*12+this.random()*25,kind});}
 tick(dt:number){if(this.done)return;dt=clamp(dt,0,.05);this.elapsed+=dt;this.spawn-=dt;if(this.spawn<=0){this.add();this.spawn=Math.max(.23,.67-this.difficulty*.055-this.wave*.035);}
 const max=this.dash>0?550:265;let desired=this.axis*max;if(this.target!==null){const delta=this.target-this.x;desired=clamp(delta*9,-max,max);if(Math.abs(delta)<1){this.x=this.target;desired=0;}}
 this.speed+=(desired-this.speed)*Math.min(1,dt*15);this.x=clamp(this.x+this.speed*dt,25,W-25);if(this.x===25||this.x===W-25)this.speed=0;this.magnet=Math.max(0,this.magnet-dt);this.dash=Math.max(0,this.dash-dt);this.dashCooldown=Math.max(0,this.dashCooldown-dt);
 for(let i=this.drops.length-1;i>=0;i--){const d=this.drops[i]!;const py=d.y;if(this.magnet>0&&d.kind!=='hazard'&&d.y>155)d.x+=(this.x-d.x)*Math.min(1,dt*4);d.y+=d.v*dt;if(py<=FLOOR+12&&d.y>=FLOOR-19&&Math.abs(d.x-this.x)<(d.kind==='hazard'?22:35)){this.collect(d);this.drops.splice(i,1);}else if(d.y>H+24){if(d.kind==='cash'||d.kind==='gold'||d.kind==='crown')this.combo=0;this.drops.splice(i,1);}}
 this.events=this.events.filter(e=>(e.ttl-=dt)>0);if(this.health<=0||this.remaining<=0){this.done=true;this.stop();}
 }
}
