// Session-local, unranked recovery checkpoint. Never accepted from a guest,
// never grants a seat, never contains an access token. The token API must
// independently verify the same authenticated owner, match and seat.
import {isPixelFighter,validSkillSlot,PIXEL_POSES,type PixelBuild,type PixelFighterId,type Seat} from './samurai-pixel-net.ts';
import {validPixelLink,type PixelLink} from './samurai-pixel-link.ts';
export const RECOVERY_KEY='rb-havoc-seat-recovery-v1';
const MAX_BYTES=180_000,TTL=30*60_000;
export type SavedMatch={version:1;at:number;owner:string;id:string;code:string;seat:Seat;source:'private'|'public';pick:PixelFighterId;build:PixelBuild;host:Record<string,unknown>|null};
type Obj=Record<string,unknown>;
const object=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
const inRange=(x:unknown,min:number,max:number):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const integer=(x:unknown,min:number,max:number):x is number=>inRange(x,min,max)&&Number.isInteger(x);
const text=(x:unknown,max=128):x is string=>typeof x==='string'&&x.length<=max;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const build=(b:unknown):b is Obj&PixelBuild=>object(b)&&validSkillSlot(b.school,b.skills,b.slot);
const pair=(a:unknown,valid:(x:unknown)=>boolean)=>Array.isArray(a)&&a.length===2&&a.every(valid);
const arr=(a:unknown,max:number,valid:(x:unknown)=>boolean=object)=>Array.isArray(a)&&a.length<=max&&a.every(valid);
const finiteTree=(v:unknown,depth=0):boolean=>{
 if(depth>18)return false;
 if(v===null||typeof v==='boolean')return true;
 if(typeof v==='number')return inRange(v,-0xffffffff,0xffffffff);
 if(typeof v==='string')return v.length<=256;
 if(Array.isArray(v))return v.length<=100&&v.every(x=>finiteTree(x,depth+1));
 return object(v)&&Object.keys(v).length<=100&&Object.entries(v).every(([k,x])=>k!=='__proto__'&&k!=='prototype'&&k!=='constructor'&&finiteTree(x,depth+1));
};
const body=(v:unknown)=>object(v)&&inRange(v.x,0,384)&&inRange(v.y,0,176)&&inRange(v.vy,-1200,1200)&&(v.face===1||v.face===-1)&&typeof v.pose==='string'&&PIXEL_POSES.has(v.pose)&&object(v.profile)&&isPixelFighter(v.profile.id)&&['busy','stun','guard','dash','airUntil','nextFlight','slide','slideUntil','chainAt','chainUntil','openUntil'].every(k=>inRange(v[k],-1e6,1e6))&&['guardLow','crouch','dashCurve'].every(k=>typeof v[k]==='boolean')&&(v.pending===null||object(v.pending)&&text(v.pending.kind)&&text(v.pending.variant)&&inRange(v.pending.after,0,1e6))&&(v.queue===null||text(v.queue))&&(v.chainFrom===null||text(v.chainFrom));
const pulse=(v:unknown)=>object(v)&&inRange(v.at,0,1e6)&&inRange(v.damage,0,200)&&inRange(v.reach,0,384)&&inRange(v.x,0,384)&&(v.face===-1||v.face===1)&&text(v.kind)&&text(v.target)&&text(v.castName)&&['delay','push','stun','hitHeal','burnCount','burnDamage'].every(k=>inRange(v[k],-1000,1e6));
const power=(v:unknown)=>object(v)&&build(v)&&object(v.skillClock)&&inRange(v.skillClock.global,0,1e6)&&Array.isArray(v.skillClock.slots)&&v.skillClock.slots.length===11&&v.skillClock.slots.every(n=>inRange(n,0,1e6))&&arr(v.pulses,18,pulse)&&['nextFusion','fusionPartner','nextSpell','nextUltimate','nextAwake','awakeUntil','awakeStage','awakeStarted','braceUntil','parryUntil','phaseUntil','parryPower','dodgeAura','nextSpirit'].every(k=>inRange(v[k],-1,1e6));
const gate=(g:unknown)=>object(g)&&integer(g.integrity,0,2)&&inRange(g.hitAt,-1,1e6);
const terrain=(g:unknown)=>object(g)&&gate(g.left)&&gate(g.right)&&pair(g.props,gate)&&arr(g.floor,4,v=>object(v)&&inRange(v.x,0,384)&&inRange(v.at,0,1e6)&&inRange(v.force,0,2));
const tide=(v:unknown)=>object(v)&&inRange(v.until,0,1e6)&&inRange(v.ready,0,1e6)&&text(v.source)&&(v.burst===null||object(v.burst));
const finisher=(v:unknown)=>object(v)&&integer(v.side,0,1)&&integer(v.hits,0,3)&&inRange(v.damage,0,100)&&inRange(v.at,-1,1e6)&&inRange(v.first,-1,1e6)&&(v.kind===null||text(v.kind));
const puppet=(v:unknown)=>object(v)&&integer(v.side,0,1)&&(v.count===2||v.count===4)&&inRange(v.until,0,1e6)&&Array.isArray(v.puppets)&&v.puppets.length===v.count&&v.puppets.every(p=>object(p)&&inRange(p.x,0,384)&&(p.face===-1||p.face===1)&&inRange(p.next,0,1e6)&&inRange(p.strikeUntil,0,1e6));
const host=(s:unknown):s is Obj=>object(s)&&finiteTree(s)&&typeof s.active==='boolean'&&typeof s.finished==='boolean'&&!(s.active&&s.finished)&&validPixelLink(s.link)&&integer(s.seq,0,9999998)&&inRange(s.tick,0,150100)&&['p1','p2','energy1','energy2'].every(k=>inRange(s[k],0,100))&&inRange(s.timer,0,150)&&pair(s.fighters,body)&&pair(s.powers,power)&&isPixelFighter(s.peerPick)&&build(s.peerBuild)&&terrain(s.terrain)&&pair(s.tides,tide)&&pair(s.finishers,finisher)&&arr(s.puppets,2,puppet)&&arr(s.arsenal,40,v=>object(v)&&object(v.strike)&&Array.isArray(v.strike.zones)&&Array.isArray(v.strike.hits)&&text(v.strike.name)&&integer(v.side,0,1))&&arr(s.learned,40,v=>object(v)&&object(v.geometry)&&object(v.plan)&&Array.isArray(v.plan.pulses)&&integer(v.side,0,1))&&pair(s.fusion,v=>v===null||object(v)&&object(v.plan)&&Array.isArray(v.plan.pulses))&&integer(s.fusionSerial,0,1e6)&&arr(s.effects,40)&&arr(s.elementFx,40)&&arr(s.matchFx,3)&&integer(s.matchFxSerial,0,1e5)&&pair(s.combos,v=>object(v)&&integer(v.hits,0,1e6)&&inRange(v.until,0,1e6))&&pair(s.rush,v=>integer(v,0,3));
export function encodeSavedMatch(value:SavedMatch):string|null{
 try{const s=JSON.stringify(value);return s.length<=MAX_BYTES&&decodeSavedMatch(s,value.at)?s:null;}catch{return null;}
}
export function decodeSavedMatch(raw:string|null,now=Date.now()):SavedMatch|null{
 if(!raw||raw.length>MAX_BYTES)return null;
 try{
  const v:unknown=JSON.parse(raw);
  if(!object(v)||v.version!==1||!inRange(v.at,now-TTL,now+1000)||!uuid(v.owner)||!uuid(v.id)||typeof v.code!=='string'||!/^[A-F0-9]{12}$/.test(v.code)||!(v.seat==='host'||v.seat==='guest')||!(v.source==='private'||v.source==='public')||!isPixelFighter(v.pick)||!build(v.build)||(v.seat==='host'?!host(v.host):v.host!==null))return null;
  return v as unknown as SavedMatch;
 }catch{return null;}
}
export function savedSeatMatches(saved:SavedMatch,seat:{ownerId:string;id:string;code:string;seat:Seat}){
 return saved.owner===seat.ownerId&&saved.id===seat.id&&saved.code===seat.code&&saved.seat===seat.seat;
}
