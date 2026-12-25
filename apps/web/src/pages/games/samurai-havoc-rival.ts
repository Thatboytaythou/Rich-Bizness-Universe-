export type OpenerLane='high'|'low';
type Opener={lane:OpenerLane;at:number};
export type RivalMemory={openers:Opener[];nextRead:number};
export const freshRivalMemory=():RivalMemory=>({openers:[],nextRead:0});
export const ADAPT_TELL=210;
export const ADAPT_GUARD=390;
const MEMORY_MS=5200;
const ADAPT_COOLDOWN=2600;

export function rememberOpener(memory:RivalMemory,lane:OpenerLane,at:number){
 memory.openers.push({lane,at});
 if(memory.openers.length>3)memory.openers.shift();
}

export function readRepeatedOpener(memory:RivalMemory,now:number):OpenerLane|null{
 const [first,second,third]=memory.openers;
 if(!first||!second||!third||now<memory.nextRead||now-first.at>MEMORY_MS||
  first.lane!==second.lane||first.lane!==third.lane)return null;
 memory.openers.length=0;
 memory.nextRead=now+ADAPT_COOLDOWN;
 return first.lane;
}

// The AI earns a more advanced repertoire only after its real life reserve
// breaks. Early combos remain teachable, then the match gets progressively harder.
export const havocRivalPhase=(reserve:number)=>Math.max(0,Math.min(2,2-reserve));
export const RIVAL_ESCAPE_COMBO=8;
export const RIVAL_AURA_COOLDOWN=3500;
export const RIVAL_FLANK_COOLDOWN=3100;
export function havocRivalFollow(phase:number,from:string|null,gap:number,selfY:number,otherY:number,reachScale=1):'low-strike'|'heavy'|'low-kick'|null{
 if(phase<1)return null;
 if(from==='quick'&&gap<=28&&selfY<2&&otherY<3)return 'low-strike';
 if(from==='skyfall'&&gap<=48*reachScale+10&&selfY>1&&otherY>1)return phase===2?'heavy':'low-kick';
 return null;
}
export function havocRivalPressure(phase:number,signal:{gap:number;playerY:number;rivalY:number;nearWall:boolean;aura:number;powerReady:boolean;flankReady:boolean;playerWhiffed:boolean}):'aura'|'flank'|null{
 if(phase<1||signal.playerWhiffed)return null;
 if(signal.aura>=60&&signal.powerReady&&signal.gap>=29&&signal.gap<=70&&signal.playerY<=20&&signal.rivalY<2)return 'aura';
 if(signal.nearWall&&signal.flankReady&&signal.gap>=17&&signal.gap<=27&&signal.playerY<8&&signal.rivalY<2)return 'flank';
 return null;
}

// Follow a confirmed aerial hit only with physically reachable movement.
export const rivalAirBridge=(gap:number,reachScale:number)=>Math.min(12,Math.max(0,gap-(48*reachScale-5)));
