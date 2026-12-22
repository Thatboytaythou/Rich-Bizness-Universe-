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
