// Astra's eight reaction recipes, written into the canonical contact clock.
// One attacker owns each rival's mark; only a clean contact can spend it.
import type {Discipline} from './samurai-disciplines.ts';
type Effect={name:string;color:string;bonus:number;stun:number;lift:number;heal:number;refund:number};
const effect=(name:string,color:string,bonus:number,stun=0,lift=0,heal=0,refund=0):Effect=>({name,color,bonus,stun,lift,heal,refund});
export const tideEffects:Record<Discipline,Effect>={
 fire:effect('Steam Break','#ff9541',3,180,145),
 light:effect('Current Lock','#ffeb66',2,395),
 water:effect('Frost Snap','#93eaff',3,285),
 air:effect('Waterspout','#69ffce',1,185,187),
 earth:effect('Root Snare','#a4f671',1,365),
 dark:effect('Black Pool','#bf92ff',1,140,0,0,9),
 necromancer:effect('Soul Well','#7dffc1',1,135,0,4),
 summoner:effect('Tidal Fangs','#ff8ae9',4,155)
};
export const tideSchools=['earth','water','air','fire','light','dark','necromancer','summoner'] as const;
export const TIDE_DURATION=3000,TIDE_LOCKOUT=3000,TIDE_BURST=520;
export type Tide={until:number;ready:number;source:string;burst:null|{kind:Discipline;x:number;y:number;at:number}};
export const freshTide=():Tide=>({until:0,ready:0,source:'',burst:null});
export function soak(state:Tide,now:number,source='low-kick'){
 if(now<state.ready||now<state.until)return false;
 state.until=now+TIDE_DURATION;state.source=source;return true;
}
export function react(state:Tide,kind:Discipline,now:number,x:number,y:number,source:string,clean:boolean){
 if(!clean)return null;
 if(now>=state.until){
  // Water can set a mark but its own subsequent pulses cannot trigger it.
  if(kind==='water')soak(state,now,source);
  return null;
 }
 if(state.source===source)return null;
 state.until=0;state.ready=now+TIDE_LOCKOUT;state.source='';
 state.burst={kind,x,y,at:now};return tideEffects[kind];
}
// Small bounded, optional host snapshot. Coordinates are world-space.
export type TideWire=[side:0|1,remaining:number,kind:number,x:number,y:number,age:number];
export const tideWire=(states:readonly Tide[],now:number):TideWire[]=>states.flatMap((s,i)=>{
 const remaining=Math.ceil(Math.max(0,s.until-now)/100),b=s.burst,age=b?now-b.at:Infinity;
 if(!remaining&&(!b||age>=TIDE_BURST))return [];
 return [[i as 0|1,remaining,b&&age<TIDE_BURST?tideSchools.indexOf(b.kind):-1,b&&age<TIDE_BURST?Math.round(b.x):0,b&&age<TIDE_BURST?Math.round(b.y):0,b&&age<TIDE_BURST?Math.floor(age/10):0] as TideWire];
});
export function validTideWire(v:unknown):v is TideWire[]{
 const int=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isInteger(x)&&x>=a&&x<=b;
 return Array.isArray(v)&&v.length<=2&&new Set(v.map(s=>Array.isArray(s)?s[0]:null)).size===v.length&&v.every(s=>Array.isArray(s)&&s.length===6&&(s[0]===0||s[0]===1)&&int(s[1],0,30)&&int(s[2],-1,7)&&int(s[3],0,384)&&int(s[4],0,176)&&int(s[5],0,51)&&(s[2]!==-1||s[1]>0&&s[3]===0&&s[4]===0&&s[5]===0));
}
