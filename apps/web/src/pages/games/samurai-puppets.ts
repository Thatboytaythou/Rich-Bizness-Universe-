/** Bounded, authoritative Necromancer entities. Only the host/solo clock advances combat. */
export type PuppetTier=2|4;
export type Puppet={x:number;face:1|-1;next:number;strikeUntil:number};
export type PuppetSquad={side:0|1;count:PuppetTier;until:number;puppets:Puppet[]};
export type PuppetView={side:0|1;x:number;face:1|-1;strike:boolean;remaining:number};
// Compact snapshot: remaining in tenths of a second, followed by [x, direction, strike].
export type PuppetWire=[side:0|1,count:PuppetTier,remaining:number,entities:[number,1|-1,0|1][]];
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export const puppetTier=(slot:number):PuppetTier|0=>slot===1?2:slot===9?4:0;
export const puppetDuration=(tier:PuppetTier)=>tier===2?5000:30000;
export function createPuppets(side:0|1,count:PuppetTier,now:number,x:number,face:1|-1):PuppetSquad{
 return {side,count,until:now+puppetDuration(count),puppets:Array.from({length:count},(_,i)=>({x:clamp(x-face*(10+12*i),16,368),face,next:now+620+i*380,strikeUntil:0}))};
}
export function advancePuppets(s:PuppetSquad,now:number,dt:number,owner:{x:number;y:number},rival:{x:number;y:number;crouch:boolean},hit:(p:Puppet,damage:number)=>void){
 if(now>=s.until)return false;
 for(const [i,p] of s.puppets.entries()){
  const reach=29,dir=Math.sign(rival.x-p.x)||p.face;p.face=dir<0?-1:1;
  // Stay near the summoner and approach from staggered positions. No teleporting.
  const flank=i%2===0?-1:1;
  const target=clamp(rival.x+flank*(11+Math.floor(i/2)*16),Math.max(16,owner.x-94),Math.min(368,owner.x+94));
  if(now>=p.strikeUntil)p.x+=clamp(target-p.x,-122*dt/1000,122*dt/1000);
  if(now>=p.next){
   p.next=now+(s.count===4?2200:1520);
   if(Math.abs(rival.x-p.x)<=reach&&rival.y<=8&&Math.abs(owner.x-p.x)<=100){
    p.strikeUntil=now+230;hit(p,s.count===4?3:2);
   }
  }
 }
 return true;
}
export function puppetWire(squads:readonly PuppetSquad[],now:number):PuppetWire[]{
 return squads.filter(s=>now<s.until).map(s=>[s.side,s.count,Math.ceil((s.until-now)/100),s.puppets.map(p=>[Math.round(p.x),p.face,now<p.strikeUntil?1:0])]);
}
export function validPuppetWire(value:unknown):value is PuppetWire[]{
 if(!Array.isArray(value)||value.length>2)return false;
 const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
 return new Set(value.map(s=>Array.isArray(s)?s[0]:null)).size===value.length&&value.every(s=>Array.isArray(s)&&s.length===4&&(s[0]===0||s[0]===1)&&(s[1]===2||s[1]===4)&&int(s[2],1,s[1]===2?50:300)&&Array.isArray(s[3])&&s[3].length===s[1]&&s[3].every((p:unknown)=>Array.isArray(p)&&p.length===3&&int(p[0],16,368)&&(p[1]===1||p[1]===-1)&&(p[2]===0||p[2]===1)));
}
export function puppetViews(wire:readonly PuppetWire[]):PuppetView[]{
 return wire.flatMap(([side,,remaining,entities])=>entities.map(([x,face,strike])=>({side,x,face,strike:strike===1,remaining})));
}
