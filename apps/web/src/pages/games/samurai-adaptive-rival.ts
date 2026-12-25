// Bounded, local opponent learning. Observe visible battle outcomes and poses;
// never peek at the player's input queue or schedule an unavoidable hit.
import type {Style} from './samurai-pixel-roster.ts';
import {styles} from './samurai-pixel-roster.ts';
export type Habit='high-guard'|'low-guard'|'air'|'retreat'|'neutral';
export type AdaptiveMemory={samples:{at:number;habit:Habit}[];lastAt:number;nextRead:number;lastX:number|null;carry:Record<Habit,number>};
const empty=():Record<Habit,number>=>({'high-guard':0,'low-guard':0,air:0,retreat:0,neutral:0});
export const newAdaptiveMemory=():AdaptiveMemory=>({samples:[],lastAt:-200,nextRead:3200,lastX:null,carry:empty()});
const INTERVAL=200,WINDOW=5200,LIMIT=26;
type Visible={x:number;rivalX:number;y:number;guard:boolean;low:boolean};
export function observeRival(memory:AdaptiveMemory,now:number,p:Visible){
 if(now-memory.lastAt<INTERVAL)return;
 const previous=memory.lastX;memory.lastX=p.x;memory.lastAt=now;
 const away=previous!==null&&(p.x-previous)*Math.sign(p.x-p.rivalX)>7;
 const habit:Habit=p.y>8?'air':p.guard?p.low?'low-guard':'high-guard':away?'retreat':'neutral';
 memory.samples=memory.samples.filter(s=>now-s.at<=WINDOW);
 memory.samples.push({at:now,habit});if(memory.samples.length>LIMIT)memory.samples.shift();
}
export function habits(memory:AdaptiveMemory,now:number){
 const counts={...memory.carry};
 for(const {at,habit} of memory.samples)if(now-at<=WINDOW)counts[habit]++;
 return counts;
}
export function nextAdaptiveRound(memory:AdaptiveMemory,now:number):AdaptiveMemory{
 const fresh=newAdaptiveMemory(),previous=habits(memory,now);
 // A rival can remember tendencies next round, but fresh evidence dominates.
 for(const k of Object.keys(previous) as Habit[])fresh.carry[k]=Math.min(3,Math.floor(previous[k]/3));
 return fresh;
}
type Attack='low-strike'|'low-kick'|'heavy'|'quick'|'dash';
type Signal={gap:number;playerY:number;rivalY:number;style:Style;dashReady:boolean;nearWall:boolean;phase:number};
export type AdaptiveRead={move:Attack;habit:Exclude<Habit,'neutral'>;delay:number;label:string;state:string};
export function chooseAdaptiveRead(memory:AdaptiveMemory,now:number,s:Signal):AdaptiveRead|null{
 if(now<memory.nextRead||memory.samples.filter(p=>now-p.at<=WINDOW).length<8||s.rivalY>2)return null;
 const counts=habits(memory,now),current=memory.samples.filter(p=>now-p.at<=WINDOW);
 const rank=(['high-guard','low-guard','air','retreat'] as Exclude<Habit,'neutral'>[]).sort((a,b)=>counts[b]-counts[a]);
 const habit=rank[0]!;
 // Require repeated recent evidence as well as the aggregate. A changed
 // playstyle eventually makes yesterday's counter disappear.
 if(counts[habit]<5||current.slice(-8).filter(p=>p.habit===habit).length<3)return null;
 const reach=styles[s.style].reach;
 let r:AdaptiveRead|null=null;
 if(habit==='high-guard'&&s.playerY<6&&s.gap<=38*reach)
  r={move:s.gap<=26*reach&&s.style==='flash'?'low-strike':'low-kick',habit,delay:235,label:'Rival reads high guard · sweeping low',state:'low'};
 else if(habit==='low-guard'&&s.playerY<6&&s.gap<=43*reach)
  r={move:s.gap<=30*reach&&s.style==='flash'?'quick':'heavy',habit,delay:235,label:'Rival reads low guard · high strike incoming',state:'high'};
 else if(habit==='air'&&s.gap<=43*reach&&s.playerY<=21)
  r={move:'heavy',habit,delay:215,label:'Rival reads aerial movement · high kick',state:'high'};
 else if(habit==='retreat'&&s.playerY<8&&s.gap>=38&&s.gap<=100&&s.dashReady&&!s.nearWall)
  r={move:'dash',habit,delay:245,label:'Rival predicts retreat · closing dash',state:'rival-flank'};
 if(r)memory.nextRead=now+(s.phase===2?2200:3000);
 return r;
}
// Four contrasting neutral-game styles, using the genuine move reach and
// the existing attack engine. The first seconds retain the recognizable tell.
export function stylePressure(style:Style,beat:number,gap:number,y:number){
 if(y>=9||style==='balanced')return null;
 const pattern:Record<Exclude<Style,'balanced'>,readonly Exclude<Attack,'dash'>[]>={flash:['quick','low-strike','quick','low-kick'],sentinel:['heavy','low-kick','heavy','low-strike'],comet:['low-kick','heavy','quick','heavy']};
 const reach={quick:30,'low-strike':25,heavy:42,'low-kick':37};
 const move=pattern[style][Math.abs(beat)%4]!;
 if(gap>reach[move]*styles[style].reach)return null;
 return {move,delay:style==='flash'?165:style==='sentinel'?245:200,state:move==='low-kick'||move==='low-strike'?'low':'high',label:style==='flash'?'Flash Fist · rapid chain':style==='sentinel'?'Iron Orbit · measured strike':'Comet Step · sweeping pressure'};
}
