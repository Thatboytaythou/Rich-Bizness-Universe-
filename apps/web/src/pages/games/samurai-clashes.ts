import {advance,type Strike} from './samurai-strikes.ts'
import {skillZone,type SkillMotion} from './samurai-skill-motion.ts'
import type {Discipline,SpellPulse} from './samurai-disciplines.ts'

export const clashes={
 surge:{name:'Static Bloom',first:['light',5],second:['water',0],keep:true},
 gale:{name:'Wildfire Spiral',first:['fire',6],second:['air',1],keep:false},
 ground:{name:'Ground Fault',first:['light',5],second:['earth',2],keep:false},
 eclipse:{name:'Total Eclipse',first:['light',7],second:['dark',2],keep:false}
} as const
export type Clash=keyof typeof clashes
export const clashKeys=Object.keys(clashes) as Clash[]
export function response(school:Discipline,slot:number,choice:string):readonly [Discipline,number]|undefined{
 if(choice==='ice-wall'&&school==='fire'&&slot===6)return ['water',0]
 for(const key of clashKeys){
  if(choice!==key)continue
  const {first,second}=clashes[key]
  if(first[0]===school&&first[1]===slot)return second
  if(second[0]===school&&second[1]===slot)return first
 }
 return undefined
}
type Shot={side:0|1;strike:Strike;school:Discipline;slot:number}|{side:0|1;geometry:SkillMotion;at:number;plan:{pulses:readonly SpellPulse[]};spent:number}
type Body={x:number;y:number}
function region(a:Shot,t:number,owner:Body){
 if('geometry' in a){
  const pulse=a.plan.pulses[0]
  if(!pulse||a.spent)return
  const z=skillZone(a.geometry,pulse,0,t-a.at,owner)
  return z?.active?z:undefined
 }
 const s=a.strike,age=t-s.at
 if(s.name==='Ice Wall')return age>=94&&age<1290?{x:s.x+s.d*24,y:20,rx:10,ry:21}:undefined
 if(s.hits[0])return
 // Sample a scratch copy so testing a possible interception cannot deal damage.
 const probe={...s,zones:[] as Strike['zones']}
 advance(probe,t,owner,owner,false,()=>{},true)
 const z=probe.zones[0]
 return z&&age>=z.start&&age<=z.end?z:undefined
}
export function detectClash(a:Shot,b:Shot,now:number,dt:number,actors:readonly Body[]){
 if(a.side===b.side)return
 const A='geometry' in a?a.geometry:a,B='geometry' in b?b.geometry:b
 for(const key of clashKeys){
  const {first,second}=clashes[key]
  if(first[0]!==A.school||first[1]!==A.slot||second[0]!==B.school||second[1]!==B.slot)continue
  const dir='geometry' in a?a.geometry.face:a.strike.d
  const other='geometry' in b?b.geometry.face:b.strike.d
  if(dir===other)continue
  const steps=Math.max(1,Math.ceil(Math.min(64,dt)/8))
  for(let i=1;i<=steps;i++){
   const t=now-(1-i/steps)*Math.min(64,dt)
   const r=region(a,t,actors[a.side]!),s=region(b,t,actors[b.side]!)
   if(!r||!s||Math.abs(r.x-s.x)>r.rx+s.rx||Math.abs(r.y-s.y)>r.ry+s.ry)continue
   const x=(Math.max(r.x-r.rx,s.x-s.rx)+Math.min(r.x+r.rx,s.x+s.rx))/2
   const y=(Math.max(r.y-r.ry,s.y-s.ry)+Math.min(r.y+r.ry,s.y+s.ry))/2
   if((actors[b.side]!.x-x)*dir<0||(x-actors[a.side]!.x)*dir<0)continue
   return {key,x,y,dir}
  }
 }
}
