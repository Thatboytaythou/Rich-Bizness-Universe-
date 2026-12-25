// Single world-space cast geometry for solo, training and authoritative
// private matches. The caller still owns its mode-specific damage/XP policy.
import type {Discipline,SpellPulse} from './samurai-disciplines.ts';
export type CastKind='special'|'technique'|'ultimate';
const range:Record<CastKind,number>={special:122,technique:95,ultimate:100};
export function castMark(kind:CastKind,origin:number,target:number){
 const reach=range[kind];return Math.max(origin-reach,Math.min(origin+reach,target));
}
export function castHeight(kind:CastKind,y:number){return Math.max(y,kind==='technique'?21:19);}
export function castPulseBeat(kind:CastKind,school:Discipline,pulse:Pick<SpellPulse,'delay'|'reach'>,index:number,linked:boolean){
 const techniqueLink=kind==='technique'&&linked&&index===0;
 return {delay:techniqueLink?Math.min(pulse.delay,195):pulse.delay,reach:pulse.reach+(techniqueLink&&school==='air'?14:0),techniqueLink};
}
