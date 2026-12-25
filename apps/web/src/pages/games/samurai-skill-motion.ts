// The learned arts share the canonical resource, guard, damage and combo resolver.
// A pulse now owns an actual active hit region over time, rather than a single
// range comparison at a scheduled timestamp. All coordinates are arena units.
import type {Discipline,SpellPulse} from './samurai-disciplines.ts';
export type MotionKind='armor'|'fault'|'quake'|'boulder'|'crush'|'burst'|'rampart'|'seismic'|'tide'|'vortex'|'crescent'|'spray'|'jet'|'cyclone'|'gust'|'ember'|'flame'|'beam'|'meteor'|'halo'|'ray'|'prism'|'phase'|'void'|'singularity'|'grave'|'bone'|'chain'|'revenant'|'spirit'|'fang'|'familiar'|'pack'|'heal'|'parry';
type Profile={kind:MotionKind;window:number;radius:number;lift:number;pull:number};
const m=(kind:MotionKind,window:number,radius:number,lift=0,pull=0):Profile=>({kind,window,radius,lift,pull});
// Explicit node-by-node assignments. The 12 authored arsenal moves continue
// through samurai-strikes, and this table drives the other 68 in the same tree.
const grid:Record<Discipline,readonly Profile[]> = {
 earth:[m('armor',100,1),m('fault',160,.82),m('chain',150,1,0,19),m('boulder',240,1,80),m('crush',125,.87,32),m('burst',90,.92),m('rampart',145,1,0),m('seismic',155,.86),m('quake',155,1,55),m('seismic',210,1,115)],
 water:[m('rampart',150,1),m('crescent',170,.9),m('fault',180,1,120),m('vortex',180,.92,0,24),m('crescent',100,1),m('heal',260,1),m('tide',185,.86,0,9),m('tide',145,.88),m('spray',220,.96,32),m('vortex',220,1,45,12)],
 air:[m('jet',115,.85,45),m('crescent',170,1,130),m('gust',120,.9,70),m('cyclone',160,1,85,8),m('gust',100,.8,40),m('beam',90,.85),m('jet',135,.93,90),m('cyclone',200,.9,100),m('spray',240,1),m('cyclone',220,1,140)],
 fire:[m('ember',95,.9),m('flame',115,.87,35),m('ember',160,1),m('meteor',190,.94,45),m('beam',100,.96),m('burst',100,.85),m('ember',180,1),m('cyclone',170,1),m('meteor',210,1,70),m('flame',190,1,95)],
 light:[m('parry',180,1),m('ray',105,.93),m('halo',170,1,42),m('prism',130,1),m('prism',125,.86,40),m('beam',90,.95),m('parry',220,1),m('ray',140,.93,0,10),m('meteor',190,.96),m('prism',180,1,85)],
 dark:[m('phase',150,.9),m('void',180,.95),m('ray',185,.98),m('void',135,.9,0,14),m('crescent',190,.96),m('phase',105,.9),m('singularity',170,.92,0,28),m('jet',125,.92,48),m('singularity',200,1,55,20),m('void',220,1,105)],
 necromancer:[m('grave',130,.94),m('bone',155,.9),m('grave',100,.84,28),m('chain',175,.95,0,25),m('revenant',165,.94,0,16),m('bone',145,.88),m('grave',105,.87),m('revenant',180,.94,55),m('bone',190,1,70),m('revenant',210,1,100)],
 summoner:[m('spirit',175,.96),m('fang',155,.9),m('familiar',110,.84),m('chain',180,.9,0,22),m('spirit',195,.94,40),m('familiar',130,.88),m('fang',105,.88),m('familiar',160,.92,0,10),m('pack',180,.94,55),m('pack',210,1,110)],
};
export const skillProfile=(school:Discipline,slot:number)=>grid[school][slot];
type Position={x:number;y:number;crouch?:boolean};
export type SkillMotion={school:Discipline;slot:number;origin:Position;mark:number;face:number;firstDelay:number;linked:boolean};
export type Zone={kind:MotionKind;x:number;rx:number;y:number;ry:number;lane:'low'|'high'|'any';active:boolean;progress:number;fade:number;face:number;from:number;end:number;lift:number;pull:number};
const clamp=(x:number,min=0,max=1)=>Math.max(min,Math.min(max,x));
const projectiles=new Set<MotionKind>(['boulder','fault','tide','crescent','spray','gust','ember','flame','meteor','ray','void','jet']);
const beams=new Set<MotionKind>(['beam','prism']);
const ground=new Set<MotionKind>(['fault','tide','seismic','quake','grave','bone','rampart']);
const orbit=new Set<MotionKind>(['cyclone','halo','singularity','vortex','armor','burst','crush']);
const companions=new Set<MotionKind>(['spirit','fang','familiar','pack','revenant']);
export const motionWindow=(school:Discipline,slot:number)=>skillProfile(school,slot)?.window??0;
export const motionDuration=(school:Discipline,slot:number,plan:{pulses:readonly SpellPulse[];brace?:number;parry?:number;phase?:number;heal?:number;lift?:number})=>Math.max(460,...plan.pulses.map(x=>x.delay+motionWindow(school,slot)+110),plan.brace??0,plan.parry??0,plan.phase??0,Math.min(1100,plan.lift??0));
/** Both host and renderer evaluate exactly the same region. A frame can never
 * claim a contact merely because its end point is within a generic radius. */
export function skillZone(motion:SkillMotion,pulse:SpellPulse,index:number,age:number,caster:Position):Zone|null{
 const prof=skillProfile(motion.school,motion.slot);if(!prof)return null;
 const {kind,window,radius}=prof,delay=index===0?motion.firstDelay:pulse.delay;
 const u=age-delay;if(u < -Math.min(delay,220)||u>window+100)return null;
 const progress=clamp(u/window),active=u>=0&&u<=window;
 const reach=pulse.reach+(motion.linked&&motion.school==='air'&&index===0?14:0);
 const face=motion.face,near=pulse.target==='near',spot=pulse.target==='spot',low=pulse.target==='ground'||spot;
 const lane:Zone['lane']=low?'low':pulse.target==='forward'&&motion.school!=='air'?'high':'any';
 const anchoredRetreat=(motion.school==='air'&&motion.slot===4)||(motion.school==='summoner'&&motion.slot===5);
 const base=(near||kind==='jet'||kind==='phase')&&!anchoredRetreat?caster.x:motion.origin.x;
 let x=base,rx=reach,y=(near?caster.y:motion.origin.y)+23,ry=14;
 if(spot){x=motion.mark;rx=Math.max(8,reach*(.7+.3*progress));y=11+progress*9;ry=18+progress*8;}
 else if(near){
  // Orbiting and summoned attacks follow their owner but have different
  // expansion and grasp behavior. Close range still connects immediately.
  const frac=orbit.has(kind)?(.72+.28*Math.sin(progress*Math.PI/2)):companions.has(kind)?(.68+.32*progress):(.8+.2*progress);
  rx=Math.max(16,reach*frac*radius);y=(anchoredRetreat?motion.origin.y:caster.y)+22;ry=kind==='cyclone'||kind==='gust'?31:24;
 }else if(beams.has(kind)){
  const len=reach*(.87+.13*progress);x=base+face*len/2;rx=len/2;y=motion.origin.y+26;ry=kind==='prism'?13:5;
 }else if(projectiles.has(kind)||pulse.target==='ground'){
  const front=10+(Math.max(10,reach-10))*progress;
  x=base+face*front;rx=Math.max(10,kind==='boulder'?16:kind==='meteor'?19:kind==='spray'?13:kind==='crescent'?12:kind==='fault'?15:12)*radius;
  // Limit the swept region to its actual forward reach.
  const a=Math.max(0,front-rx),b=Math.min(reach+6,front+rx);x=base+face*(a+b)/2;rx=(b-a)/2;
  y=low?10+progress*(kind==='seismic'?13:4):motion.origin.y+(kind==='meteor'?42-22*progress:kind==='boulder'?18+8*Math.sin(progress*Math.PI):28);
  ry=low?14:kind==='meteor'?17:kind==='crescent'?19:kind==='spray'?10:12;
 }else{
  const len=reach*(.72+.28*progress);x=base+face*len/2;rx=len/2;y=motion.origin.y+22;ry=19;
 }
 // Defense height is not a free damage modifier. Ground arcs can be jumped,
 // and high attacks can be ducked. Air attacks preserve height separation.
 if(low){y=Math.min(y,27);ry=Math.max(ry,12);}
 return {kind,x,rx,y,ry,lane,active,progress,fade:u<0?.34+.36*clamp((u+Math.min(delay,220))/Math.max(1,Math.min(delay,220))):u>window?clamp(1-(u-window)/100):1,face,from:base,end:base+face*reach,lift:prof.lift,pull:prof.pull};
}
export function zoneHits(z:Zone,rival:Position){
 if(!z.active||Math.abs(rival.x-z.x)>z.rx+7)return false;
 if(z.lane==='low')return rival.y<=8;
 if(z.lane==='high'&&rival.y<2&&rival.crouch)return false;
 return rival.y<=z.y+z.ry&&rival.y+(rival.crouch?20:38)>=z.y-z.ry;
}
export function motionPush(z:Zone,pulse:SpellPulse,caster:Position,rival:Position){
 const dir=Math.sign(rival.x-caster.x)||z.face;
 return z.pull?-z.pull*dir:pulse.push*dir;
}
export const motionFamilies={projectiles,beams,ground,orbit,companions};
