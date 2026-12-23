import type {Discipline,SpellPulse} from './samurai-disciplines';
type PowerPulse=SpellPulse&{kind:Discipline;x:number;face:number;laneOverride?:'high'|'low'};
type Position={x:number;y:number;crouch?:boolean};
type Lane='low'|'high'|'any';
type Miss='out of reach'|'behind the cast'|'rival airborne'|'rival ducked'|'wrong height';
/** Test the hit at impact. Ground marks stay anchored; near powers follow the caster. */
export function powerContact(evt:PowerPulse,caster:Position,rival:Position){
 const directed=evt.target==='ground'||evt.target==='forward';
 const origin=evt.target==='near'||evt.target==='forward'&&evt.kind!=='air'?caster.x:evt.x;
 const lane:Lane=evt.laneOverride??(evt.target==='ground'||evt.target==='spot'?'low':
  evt.target==='forward'&&evt.kind!=='air'?'high':'any');
 const dx=rival.x-origin;
 let miss:Miss|null=null;
 if(evt.target!=='burn'){
  if(directed&&dx*evt.face<0)miss='behind the cast';
  else if(Math.abs(dx)>evt.reach)miss='out of reach';
  else if(lane==='low'&&rival.y>8)miss='rival airborne';
  else if(lane==='high'&&rival.y<2&&rival.crouch)miss='rival ducked';
  else if(lane!=='low'&&Math.abs(caster.y-rival.y)>(evt.target==='near'?34:30))miss='wrong height';
 }
 return {origin,directed,lane,miss};
}
