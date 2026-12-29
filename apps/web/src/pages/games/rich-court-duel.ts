export type Side='player'|'rival';
type Point={x:number;y:number};
export const COURT={minX:80,maxX:1160,minY:110,maxY:610,playerRim:1040,rivalRim:240,rimY:360};
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export function bounded(p:Point){p.x=Math.max(COURT.minX,Math.min(COURT.maxX,p.x));p.y=Math.max(COURT.minY,Math.min(COURT.maxY,p.y));}
export function moveToward(p:Point,target:Point,max:number){const d=distance(p,target);if(d>0){const n=Math.min(max,d)/d;p.x+=(target.x-p.x)*n;p.y+=(target.y-p.y)*n;}bounded(p);}
export function separate(a:Point,b:Point,min=52){const d=distance(a,b);if(d>=min)return;const dx=d?(a.x-b.x)/d:1,dy=d?(a.y-b.y)/d:0;a.x=b.x+dx*min;a.y=b.y+dy*min;bounded(a);}
export class CourtDuel{
 side:Side='player';clock=24;elapsed=0;stealCooldown=0;dashCooldown=0;protection=0;rivalWindup=0;stolen=0;stops=0;dunks=0;layups=0;blocks=0;blockCooldown=0;stepbacks=0;fakes=0;spins=0;fakeCooldown=0;freeze=0;heat=0;takeover=0;activations=0;possessions=0;last='YOUR BALL';
 reset(){this.side='player';this.clock=24;this.elapsed=this.stealCooldown=this.dashCooldown=this.protection=this.rivalWindup=this.stolen=this.stops=this.dunks=this.layups=this.blocks=this.blockCooldown=this.stepbacks=this.fakes=this.spins=this.fakeCooldown=this.freeze=this.heat=this.takeover=this.activations=this.possessions=0;this.last='YOUR BALL';}
 swap(side:Side,reason:string){this.side=side;this.clock=24;this.protection=.75;this.rivalWindup=0;this.possessions++;this.last=reason;}
 tick(dt:number,ballInAir:boolean){this.elapsed+=dt;this.fakeCooldown=Math.max(0,this.fakeCooldown-dt);this.freeze=Math.max(0,this.freeze-dt);this.takeover=Math.max(0,this.takeover-dt);this.blockCooldown=Math.max(0,this.blockCooldown-dt);this.stealCooldown=Math.max(0,this.stealCooldown-dt);this.dashCooldown=Math.max(0,this.dashCooldown-dt);this.protection=Math.max(0,this.protection-dt);if(!ballInAir)this.clock=Math.max(0,this.clock-dt);return this.clock===0&&!ballInAir;}
 crossover(){if(this.side!=='player'||this.dashCooldown>0)return false;this.dashCooldown=.9;this.protection=1.1;this.last='ANKLE BREAKER';return true;}
 steal(gap:number,guard:boolean,clamp:boolean){if(this.side!=='rival'||this.stealCooldown>0)return false;this.stealCooldown=.85;if(this.protection>0||gap>(clamp?126:105)||(!guard&&gap>74)){this.last='REACH MISSED';return false;}this.stolen++;this.stops++;this.gain(20);this.swap('player','STEAL · YOUR BALL');return true;}
 pumpFake(gap:number){if(this.side!=='player'||this.fakeCooldown>0)return false;this.fakeCooldown=1.25;this.fakes++;if(gap<=155){this.freeze=.8;this.protection=.9;this.last='PUMP FAKE · DEFENDER BITES';this.gain(7);return true;}this.last='PUMP FAKE · NO BITE';return false;}
 spin(){if(this.side!=='player'||this.dashCooldown>0)return false;this.dashCooldown=1.25;this.protection=1.15;this.spins++;this.last='SPIN MOVE · DRIVE';return true;}
 gain(points:number){if(this.takeover===0)this.heat=Math.min(100,this.heat+Math.max(0,points));}
 activate(){if(this.heat<100||this.takeover>0)return false;this.heat=0;this.takeover=8;this.activations++;this.last='CROWN TAKEOVER · 8 SEC';return true;}
 stepback(){if(this.side!=='player'||this.dashCooldown>0)return false;this.dashCooldown=1.25;this.protection=.85;this.stepbacks++;this.last='STEPBACK · CREATE SPACE';return true;}
 block(gap:number,flightMs:number,clamp:boolean){if(this.side!=='rival'||this.blockCooldown>0)return false;this.blockCooldown=1.1;if(gap>(clamp?150:120)||flightMs<0||flightMs>280){this.last='BLOCK MISSED';return false;}this.blocks++;this.stops++;this.gain(24);this.swap('player','CHASEDOWN BLOCK · YOUR BALL');return true;}
 layupChance(gap:number,defenderGap:number,stamina:number,handle:boolean){if(this.side!=='player'||gap>265||stamina<10)return 0;return Math.max(.22,Math.min(.98,.94-(gap/265)*.14-(defenderGap<80?.30:0)+(handle?.05:0)));}
 canDunk(gap:number,defenderGap:number,crown:boolean,stamina:number){return this.side==='player'&&gap<=(crown?175:122)&&defenderGap>(crown?36:66)&&stamina>=22;}
 rivalAim(gap:number,guard:boolean,difficulty:number){return Math.max(.1,Math.min(.88,.56+difficulty*.08-(gap<110?(guard?.49:.24):0)));}
}

// Camera in logical court units, with both actors and the current scoring rim
// always kept inside the horizontal view. Camera changes never affect physics.
export function courtCamera(a:Point,b:Point,rim:number,wide:boolean){
 if(wide)return {zoom:1,x:0,y:0};
 const left=Math.min(a.x,b.x,rim),right=Math.max(a.x,b.x,rim),span=right-left;
 const zoom=Math.max(1,Math.min(1.7,1280/(span+230)));
 const w=1280/zoom,h=720/zoom;
 return {zoom,x:Math.max(0,Math.min(1280-w,(left+right-w)/2)),y:Math.max(0,Math.min(720-h,92+.86*(a.y+b.y+360)/3-h/2))};
}

export type RivalStyle='driver'|'sniper'|'lockdown';
export const RIVALS={
 driver:{name:'STREET DRIVER',pace:1,steal:1,shootX:405,spacing:92,rangeBonus:0,color:'#9b3151'},
 sniper:{name:'ARC SNIPER',pace:.93,steal:.7,shootX:680,spacing:154,rangeBonus:.1,color:'#2866ad'},
 lockdown:{name:'LOCKDOWN ACE',pace:1.12,steal:1.4,shootX:380,spacing:38,rangeBonus:-.06,color:'#7545a2'}
} as const;
export function rivalStyleFor(choice:string,difficulty:number,career:number):RivalStyle{
 if(choice==='driver'||choice==='sniper'||choice==='lockdown')return choice;
 if(difficulty===1)return 'driver';
 return (['driver','sniper','lockdown'] as const)[Math.max(0,Math.floor(career)-1)%3]!;
}
export function rivalAttackTarget(style:RivalStyle,elapsed:number){return {x:style==='sniper'?645:style==='lockdown'?295:315,y:360+Math.sin(elapsed*(style==='sniper'?.78:1.15))*RIVALS[style].spacing};}
export function rivalDefenseTarget(style:RivalStyle,p:Point){return {x:p.x+Math.min(style==='sniper'?155:style==='lockdown'?78:100,Math.max(45,(1040-p.x)*.32)),y:p.y};}
export function streetWinner(a:number,b:number){return Math.max(a,b)>=15&&a!==b?true:Math.max(a,b)>=11&&Math.abs(a-b)>=2;}
export function careerTier(career:number){const i=Math.max(0,Math.floor(career)-1);return {division:1+Math.floor(i/5),round:1+i%5,title:['ROOFTOP ROOKIE','STREET ELITE','SKYLINE ALL-STAR','EMERALD CHAMPION','CROWN LEGEND'][Math.min(4,Math.floor(i/5))]!};}
