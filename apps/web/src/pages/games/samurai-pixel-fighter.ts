// Display-only pose tracks. Coordinates are in native arena pixels; neither
// the joints nor the effects feed hit detection or the network snapshot.
import type {Discipline} from './samurai-disciplines';
import {palettes,skinTones,type FighterProfile,type Style} from './samurai-pixel-roster.ts';
import {fighterArt} from './samurai-fighter-art.ts';
import {familyRigs,type FamilyMove} from './samurai-family-combat.ts';
import {actionTip,actionFamily,isKickAction,windAction,recoverAction,refineSkeleton,recoilBody} from './samurai-action-motion.ts';
import {fighterMaterial,paintLimb,paintTorso,paintHead,paintShoulder} from './samurai-fighter-materials.ts';
import {advanceGait,reverseGait,gaitFoot,walkRig,airRig,dashRig} from './samurai-locomotion.ts';
import {personalityPose,accentFighterBody,paintSignatureCostume} from './samurai-character-development.ts';
import {combatRecipe,composeCombatRig,paintCombatFocus} from './samurai-combat-framework.ts';
import {gestureRigs,castBeatState,castGestureTip,accentCast,type CastMotion} from './samurai-cast-choreography.ts';
export type {CastMotion} from './samurai-cast-choreography.ts';

type Point=readonly [x:number,y:number];
type Rig=readonly [hip:Point,chest:Point,kneeA:Point,footA:Point,kneeB:Point,footB:Point,
 elbowA:Point,handA:Point,elbowB:Point,handB:Point];
type Mark=[FamilyMove|'dragon-upper'|'cyclone-heel'|'fade-palm'|'fusion-cast'|'fusion-sky'|'fusion-ground'|'sky-chase-strike'|'phantom-sweep'|'flash-return'|'orbit-slam'|'comet-rise'|'comet-crash'|'rift-throw'|'mirror-palm'|'anchor-palm'|'twin-palm'|'comet-heel'|'spring-kick'|'vault-cut'|'flash-cut'|'iron-break'|'guard-launch'|'falling-fang'|'moon-breaker'|'crosswind'|'skyfall'|'blade'|'quick'|'low-strike'|'heavy'|'low-kick'|'launcher'|'air-follow'|'air-volley'|'rift-elbow'|'special',Rig,Rig,Rig,number];
const idle:Rig=[[0,-15],[1,-28],[-7,-7],[-9,0],[6,-8],[10,0],[-7,-23],[-3,-19],[8,-23],[11,-27]];
const crouch:Rig=[[-4,-10],[-1,-19],[-8,-5],[-10,0],[8,-5],[12,0],[-8,-15],[-3,-11],[7,-16],[12,-17]];
const guard:Rig=[[-3,-14],[-2,-27],[-7,-6],[-10,0],[5,-8],[9,0],[4,-22],[9,-30],[7,-21],[13,-29]];
const lowGuard:Rig=[[-5,-9],[-4,-19],[-9,-4],[-12,0],[6,-5],[11,0],[3,-13],[10,-14],[6,-9],[13,-11]];
const air:Rig=[[0,-15],[2,-28],[-8,-10],[-11,-4],[7,-14],[13,-9],[-6,-29],[-7,-21],[8,-22],[12,-26]];
const flight:Rig=[[0,-13],[3,-28],[-8,-7],[-13,-5],[5,-9],[9,-6],[-10,-25],[-17,-18],[10,-25],[16,-18]];
const hurt:Rig=[[-5,-14],[-10,-25],[-12,-7],[-15,0],[4,-5],[7,0],[-13,-17],[-21,-19],[1,-24],[8,-29]];
// Different silhouettes sell a clean high strike, a body shot and a blocked hit.
const reelHigh:Rig=[[-8,-14],[-19,-26],[-15,-8],[-20,0],[4,-7],[9,-2],[-19,-18],[-29,-17],[-9,-27],[-4,-34]];
const reelLow:Rig=[[-8,-9],[2,-17],[-15,-4],[-21,0],[7,-6],[13,0],[-4,-13],[-10,-10],[9,-16],[8,-8]];
const reelAir:Rig=[[-10,-13],[-20,-24],[-18,-15],[-26,-15],[-1,-8],[4,-3],[-21,-18],[-31,-15],[-11,-30],[-4,-33]];
const guardReel:Rig=[[-6,-14],[-10,-26],[-12,-6],[-17,0],[4,-10],[10,0],[-1,-22],[4,-28],[1,-21],[8,-26]];
const lowGuardReel:Rig=[[-8,-9],[-11,-18],[-15,-4],[-20,0],[2,-4],[8,0],[-3,-14],[4,-14],[1,-10],[8,-11]];
const backDash:Rig=[[-4,-12],[-9,-25],[-13,-7],[-18,0],[7,-8],[13,-3],[-11,-17],[-3,-29],[1,-19],[6,-28]];
const dash:Rig=[[3,-11],[12,-24],[-7,-7],[-17,-1],[12,-6],[17,0],[-1,-21],[-11,-17],[16,-19],[22,-19]];
const walkA:Rig=[[0,-15],[3,-28],[-7,-7],[-13,0],[7,-9],[12,-5],[-3,-19],[3,-16],[0,-23],[-9,-19]];
const walkB:Rig=[[0,-16],[1,-29],[3,-7],[7,-6],[-4,-8],[-8,0],[-6,-22],[-12,-18],[10,-22],[14,-18]];
const bind:Rig=[[-4,-15],[-2,-27],[-9,-7],[-14,0],[9,-8],[15,0],[3,-23],[10,-24],[7,-19],[13,-22]];
const fallen:Rig=[[-5,-5],[-19,-5],[3,-6],[10,-2],[-1,-4],[5,0],[-26,-7],[-32,-3],[-18,-10],[-12,-7]];
const divePose:Rig=[[4,-13],[8,-26],[-10,-12],[-16,-8],[13,-6],[25,7],[-7,-23],[-16,-21],[12,-28],[19,-32]];
const masterDiveClose:Rig=[[3,-14],[2,-26],[-12,-11],[-22,-9],[17,-6],[31,5],[-11,-26],[-22,-30],[10,-24],[17,-18]];
const vaultDive:Rig=[[4,-14],[12,-25],[-7,-14],[-15,-11],[11,-12],[14,-6],[-4,-24],[-13,-28],[16,-20],[24,-12]];
const stylesIdle:Record<Style,Rig>={
 balanced:idle,
 flash:[[-2,-13],[1,-25],[-9,-6],[-13,0],[8,-7],[13,0],[3,-22],[12,-24],[5,-17],[13,-19]],
 sentinel:[[-2,-14],[-1,-26],[-10,-7],[-15,0],[10,-7],[15,0],[-9,-19],[-3,-21],[8,-20],[14,-19]],
 comet:[[0,-16],[1,-30],[-7,-9],[-10,0],[7,-12],[12,-4],[-8,-26],[-3,-31],[8,-25],[14,-32]],
};
const fusionGather:Rig=[[-5,-14],[-7,-26],[-11,-7],[-15,0],[7,-8],[12,0],[-14,-25],[-23,-28],[5,-23],[0,-29]];
const fusionOpen:Rig=[[1,-16],[3,-30],[-8,-8],[-14,0],[11,-9],[16,0],[-14,-28],[-23,-21],[17,-26],[27,-22]];
const fusionRelease:Rig=[[4,-17],[12,-31],[-9,-8],[-17,0],[14,-9],[19,0],[17,-26],[35,-26],[18,-22],[35,-19]];
const skyCoil:Rig=[[-5,-11],[-8,-24],[-11,-6],[-16,0],[9,-15],[2,-8],[-14,-22],[-24,-24],[9,-22],[17,-29]];
const skyExtend:Rig=[[5,-20],[-3,-33],[-9,-10],[-14,-1],[17,-26],[36,-44],[-12,-23],[-23,-28],[9,-29],[18,-34]];
const groundCoil:Rig=[[-11,-8],[-11,-19],[-14,-5],[-19,0],[9,-10],[3,-4],[-17,-12],[-26,-12],[3,-16],[11,-17]];
const groundExtend:Rig=[[-3,-7],[-9,-18],[-14,-4],[-22,0],[19,-6],[39,-2],[-18,-15],[-26,-10],[4,-13],[15,-15]];
const clips:readonly Mark[]=[
 ['dragon-upper',crouch,[[-8,-8],[-9,-18],[-13,-4],[-16,0],[6,-7],[11,0],[-13,-14],[-21,-14],[7,-16],[10,-10]],
 [[5,-19],[9,-34],[-9,-12],[-15,-5],[11,-14],[14,-5],[4,-27],[-5,-20],[20,-36],[31,-49]],310],
 ['cyclone-heel',crouch,[[-7,-10],[-16,-24],[-12,-6],[-16,0],[6,-17],[-4,-8],[-19,-20],[-29,-18],[-5,-27],[0,-31]],
 [[3,-18],[-9,-30],[-10,-8],[-15,0],[21,-25],[41,-25],[-14,-25],[-27,-30],[0,-20],[10,-19]],380],
 ['fade-palm',guard,[[-13,-13],[-18,-25],[-18,-6],[-24,0],[4,-7],[9,0],[-22,-19],[-30,-23],[-2,-17],[6,-16]],
 [[-10,-12],[-5,-24],[-18,-6],[-24,0],[6,-7],[12,0],[-8,-19],[-20,-22],[20,-19],[35,-16]],210],
 ['fusion-cast',idle,fusionGather,fusionRelease,500],
 ['fusion-sky',idle,skyCoil,skyExtend,430],
 ['fusion-ground',crouch,groundCoil,groundExtend,430],
 ['sky-chase-strike',dash,[[1,-16],[8,-29],[-13,-7],[-23,-1],[6,-17],[11,-12],[-13,-27],[-22,-21],[6,-26],[14,-29]],
 [[9,-15],[18,-29],[-11,-8],[-25,-4],[15,-17],[25,-13],[25,-26],[43,-29],[10,-19],[18,-16]],204],
 ['phantom-sweep',crouch,[[-12,-6],[-20,-15],[-16,-4],[-23,0],[3,-6],[-2,-2],[-23,-12],[-31,-9],[-4,-14],[4,-10]],
 [[2,-6],[-13,-13],[-15,-3],[-23,0],[19,-5],[39,-1],[-21,-12],[-30,-8],[-2,-13],[6,-9]],328],
 ['flash-return',dash,[[-3,-14],[-6,-27],[-10,-6],[-17,0],[9,-5],[14,0],[-12,-23],[-20,-27],[6,-21],[12,-24]],
 [[8,-15],[16,-26],[-5,-8],[-15,0],[20,-8],[26,0],[22,-24],[39,-25],[6,-20],[14,-17]],225],
 ['orbit-slam',guard,[[0,-16],[-3,-28],[-8,-8],[-13,0],[7,-8],[11,0],[-8,-26],[-14,-36],[4,-27],[11,-33]],
 [[7,-9],[17,-18],[-8,-6],[-15,0],[14,-5],[22,0],[21,-15],[38,-8],[16,-21],[28,-12]],340],
 ['comet-rise',crouch,[[-7,-10],[-6,-23],[-12,-4],[-16,0],[8,-13],[4,-9],[-13,-18],[-20,-20],[5,-19],[9,-25]],
 [[2,-20],[0,-34],[-11,-18],[-18,-13],[17,-32],[25,-52],[-11,-26],[-19,-30],[10,-31],[20,-37]],270],
 ['comet-crash',air,[[0,-15],[-5,-31],[-15,-13],[-22,-13],[5,-19],[12,-24],[-10,-29],[-17,-37],[10,-28],[19,-30]],
 [[7,-15],[16,-27],[-12,-12],[-21,-10],[12,-7],[22,12],[0,-21],[-12,-20],[18,-22],[25,-15]],350],
 ['rift-throw',guard,[[3,-13],[10,-25],[-6,-7],[-10,0],[12,-8],[18,0],[12,-23],[21,-24],[14,-18],[23,-19]],
 [[-1,-12],[2,-23],[-13,-6],[-19,0],[9,-5],[14,0],[18,-16],[29,-12],[17,-24],[31,-21]],360],
 ['mirror-palm',guard,[[-5,-14],[-8,-27],[-10,-7],[-14,0],[6,-8],[11,0],[-9,-24],[-16,-27],[6,-23],[12,-27]],
 [[4,-16],[10,-29],[-5,-8],[-12,0],[14,-8],[20,0],[0,-24],[-9,-20],[22,-27],[36,-28]],188],
 ['anchor-palm',lowGuard,[[-8,-11],[-6,-21],[-11,-6],[-16,0],[6,-8],[11,0],[-12,-15],[-18,-17],[5,-16],[10,-17]],
 [[5,-10],[11,-19],[-4,-6],[-13,0],[16,-4],[22,0],[-1,-17],[-10,-18],[23,-15],[35,-14]],194],
 ['twin-palm',guard,[[-3,-13],[-5,-27],[-9,-7],[-12,0],[8,-7],[12,0],[-12,-20],[-17,-25],[1,-24],[5,-26]],
 [[5,-15],[11,-28],[-6,-7],[-10,0],[11,-7],[17,0],[13,-26],[25,-25],[17,-23],[32,-22]],162],
 ['comet-heel',idle,[[-7,-15],[-10,-28],[-13,-8],[-18,0],[5,-20],[-2,-17],[-16,-22],[-23,-17],[-3,-20],[5,-22]],
 [[0,-15],[-12,-27],[-7,-7],[-13,0],[22,-18],[38,-27],[-19,-20],[-28,-16],[-3,-23],[8,-26]],305],
 ['spring-kick',crouch,[[-6,-9],[-8,-21],[-9,-5],[-15,0],[9,-12],[6,-3],[-12,-16],[-18,-18],[2,-15],[11,-19]],
 [[3,-18],[-4,-33],[-10,-14],[-18,-9],[17,-28],[28,-45],[-9,-24],[-17,-26],[6,-23],[14,-26]],245],
 ['vault-cut',crouch,vaultDive,[[7,-11],[15,-20],[-4,-7],[-13,0],[13,-6],[18,0],[-2,-17],[-13,-19],[23,-19],[33,-22]],242],
 ['flash-cut',crouch,[[-6,-10],[-8,-22],[-12,-6],[-16,0],[8,-7],[5,-4],[-8,-21],[-15,-25],[4,-15],[9,-11]],
 [[-5,-11],[-9,-22],[-12,-6],[-16,0],[14,-9],[27,-9],[-15,-19],[-22,-15],[4,-20],[8,-24]],125],
 ['iron-break',guard,[[-8,-16],[-12,-28],[-13,-8],[-17,0],[6,-9],[3,-5],[-12,-23],[-23,-27],[12,-21],[19,-28]],
 [[9,-16],[14,-27],[-4,-7],[-13,0],[21,-9],[27,-2],[17,-24],[33,-20],[24,-21],[35,-16]],400],
 ['guard-launch',lowGuard,[[-6,-11],[-6,-21],[-9,-7],[-12,-1],[8,-14],[3,-8],[-11,-23],[-18,-20],[3,-19],[11,-21]],
 [[5,-18],[4,-32],[-6,-12],[-12,-7],[16,-28],[25,-45],[-7,-27],[-14,-32],[12,-30],[20,-23]],275],
 ['falling-fang',crouch,divePose,[[2,-10],[8,-22],[-9,-6],[-14,0],[12,-4],[25,0],[-7,-16],[-14,-15],[12,-18],[16,-11]],225],
 ['moon-breaker',crouch,[[-9,-10],[-3,-21],[-10,-6],[-15,0],[7,-9],[4,-14],[-13,-20],[-16,-23],[6,-17],[13,-13]],
 [[2,-9],[-9,-19],[-13,-5],[-17,0],[17,-6],[39,-3],[-15,-17],[-23,-14],[1,-16],[10,-18]],345],
 ['crosswind',air,[[-3,-14],[-6,-26],[-6,-9],[-11,-12],[9,-9],[3,-14],[-13,-24],[-18,-22],[4,-19],[9,-19]],
 [[-3,-15],[-10,-25],[-10,-7],[-16,-4],[14,-13],[33,-18],[-16,-20],[-24,-20],[-5,-19],[2,-19]],210],
 ['skyfall',air,[[-1,-15],[-3,-29],[-10,-15],[-15,-11],[9,-18],[14,-20],[-7,-25],[-11,-28],[6,-24],[10,-30]],
 [[5,-17],[10,-31],[-6,-13],[-12,-9],[14,-9],[20,4],[0,-23],[-6,-21],[12,-24],[16,-29]],270],
 ['blade',bind,[[-4,-16],[-5,-30],[-8,-8],[-12,0],[9,-8],[12,0],[-7,-25],[-10,-33],[-2,-29],[-5,-35]],
 [[3,-15],[7,-27],[-6,-7],[-10,0],[10,-8],[14,0],[10,-24],[17,-23],[13,-22],[21,-24]],195],
 ['quick',idle,[[-4,-15],[-4,-28],[-7,-7],[-9,0],[6,-8],[10,0],[-8,-21],[-13,-25],[3,-23],[7,-27]],
 [[3,-15],[8,-27],[-6,-7],[-9,0],[9,-8],[12,0],[15,-26],[27,-26],[5,-20],[12,-19]],205],
 ['low-strike',crouch,[[-7,-10],[-4,-20],[-8,-5],[-10,0],[8,-5],[12,0],[-9,-14],[-15,-16],[4,-15],[8,-12]],
 [[1,-10],[5,-20],[-7,-5],[-10,0],[10,-5],[12,0],[13,-16],[24,-15],[4,-14],[10,-9]],190],
 ['heavy',idle,[[-6,-15],[-8,-28],[-9,-8],[-10,0],[7,-19],[1,-11],[-13,-23],[-20,-24],[3,-22],[9,-26]],
 [[1,-18],[-9,-30],[-9,-9],[-10,0],[15,-24],[32,-29],[-12,-25],[-21,-28],[0,-25],[9,-23]],330],
 ['low-kick',crouch,[[-8,-7],[-9,-17],[-9,-3],[-11,0],[6,-8],[-1,-4],[-12,-10],[-15,-3],[0,-13],[6,-13]],
 [[-3,-7],[-8,-19],[-12,-3],[-16,0],[13,-7],[31,-4],[-12,-10],[-14,-2],[1,-15],[6,-14]],340],
 ['launcher',crouch,[[-6,-9],[-4,-21],[-10,-5],[-12,0],[8,-13],[3,-6],[-11,-16],[-18,-17],[4,-17],[8,-22]],
 [[3,-16],[-2,-30],[-5,-8],[-9,-4],[11,-25],[17,-42],[-9,-24],[-17,-26],[5,-28],[12,-29]],285],
 ['air-follow',air,[[0,-13],[-3,-26],[-7,-8],[-10,-4],[7,-10],[11,-6],[-8,-21],[-13,-22],[5,-20],[8,-23]],
 [[4,-14],[10,-28],[-7,-9],[-12,-5],[9,-11],[12,-6],[16,-26],[30,-27],[8,-19],[13,-18]],195],
 ['rift-elbow',idle,[[-7,-15],[-8,-28],[-12,-8],[-16,0],[5,-8],[9,0],[-15,-22],[-8,-24],[2,-22],[8,-24]],
 [[6,-14],[11,-26],[-7,-8],[-11,0],[12,-8],[17,0],[20,-23],[13,-26],[9,-18],[6,-24]],230],
 ['air-volley',air,[[-3,-13],[-7,-26],[-12,-10],[-16,-4],[7,-15],[12,-8],[-11,-23],[-21,-24],[4,-22],[12,-20]],
 [[5,-16],[8,-29],[-9,-9],[-17,-5],[11,-14],[19,-10],[11,-23],[19,-22],[20,-29],[32,-29]],215],
 ['special',idle,[[-6,-16],[-6,-27],[-10,-8],[-13,0],[5,-7],[10,0],[-12,-21],[-18,-24],[5,-19],[-4,-24]],
 [[4,-17],[11,-28],[-4,-9],[-11,0],[10,-8],[14,0],[17,-25],[29,-24],[15,-21],[27,-19]],410],
];
const byMove=new Map(clips.map(clip=>[clip[0] as string,clip]));
const skyRiftClip:Mark=['rift-elbow',air,
 [[-8,-14],[-9,-27],[-13,-13],[-24,-10],[7,-18],[15,-13],[-10,-23],[-17,-27],[6,-21],[14,-26]],
 [[4,-17],[13,-29],[-13,-12],[-23,-10],[13,-18],[24,-19],[31,-24],[19,-25],[9,-22],[3,-29]],220];
for(const [name,gather,extension,recover] of familyRigs)byMove.set(name,[name,name==='gale-rush'||name==='typhoon-drop'?air:idle,gather,extension,recover]);
// Both private seats share the original distinct rush/chase animations.
for(const [pose,clip] of [['rush-entry','blade'],['chase-strike','blade'],['rush-low','low-strike'],['rush-finish','moon-breaker']] as const)byMove.set(pose,byMove.get(clip)!);
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const ease=(x:number)=>{const p=clamp(x);return p*p*(3-2*p);};
const sample=(out:number[],a:Rig,b:Rig,blend:number)=>{
 for(let i=0;i<a.length;i++){
  const pa=a[i]!,pb=b[i]!;
  out[i*2]=pa[0]+(pb[0]-pa[0])*blend;
  out[i*2+1]=pa[1]+(pb[1]-pa[1])*blend;
 }
};
// Choreograph the actual scheduled elemental pulses. Each school has a
// different silhouette and center of gravity, not merely another FX color.
const elementalGestures:Record<Discipline,readonly [Rig,Rig]>={
 earth:[[[-4,-11],[-2,-23],[-12,-6],[-16,0],[9,-7],[15,0],[-9,-27],[-14,-36],[9,-27],[15,-36]],[[7,-8],[13,-19],[-9,-4],[-16,0],[13,-5],[20,0],[14,-12],[24,-3],[19,-13],[32,-5]]],
 water:[[[-6,-13],[-10,-26],[-11,-6],[-16,0],[9,-8],[16,0],[-15,-24],[-22,-32],[0,-18],[-7,-12]],[[6,-15],[13,-26],[-8,-7],[-14,0],[15,-8],[22,0],[16,-22],[29,-13],[18,-28],[34,-30]]],
 air:[[[-4,-15],[-7,-29],[-9,-15],[-15,-8],[9,-11],[14,-5],[-16,-25],[-26,-28],[1,-27],[5,-37]],[[4,-17],[9,-31],[-14,-17],[-23,-15],[11,-12],[20,-7],[-8,-24],[-19,-28],[24,-25],[39,-29]]],
 fire:[[[-6,-13],[-7,-25],[-12,-6],[-18,0],[8,-7],[12,0],[-13,-22],[-18,-25],[4,-20],[-1,-24]],[[8,-15],[17,-30],[-9,-8],[-18,0],[17,-8],[23,0],[21,-25],[37,-26],[22,-20],[39,-19]]],
 light:[[[-3,-15],[-3,-31],[-10,-7],[-14,0],[10,-8],[14,0],[-8,-32],[-16,-39],[5,-33],[11,-40]],[[1,-18],[4,-34],[-9,-8],[-14,0],[11,-9],[17,0],[-18,-28],[-30,-20],[20,-28],[32,-20]]],
 dark:[[[-11,-10],[-14,-23],[-16,-5],[-21,0],[6,-7],[11,0],[-18,-18],[-27,-24],[-2,-22],[-8,-30]],[[8,-12],[16,-25],[-8,-6],[-15,0],[17,-5],[24,0],[3,-25],[-9,-29],[28,-24],[43,-26]]],
 necromancer:[[[-5,-9],[-1,-18],[-11,-5],[-15,0],[9,-5],[14,0],[-9,-12],[-16,-3],[12,-11],[22,-3]],[[1,-17],[4,-32],[-10,-8],[-16,0],[11,-8],[16,0],[-17,-28],[-26,-38],[18,-28],[28,-38]]],
 summoner:[[[-4,-14],[-5,-27],[-9,-8],[-15,0],[8,-7],[14,0],[-12,-27],[-17,-34],[7,-27],[14,-34]],[[2,-17],[7,-31],[-10,-9],[-16,0],[11,-9],[17,0],[-16,-23],[-32,-16],[21,-23],[36,-16]]],
};
const gestureCache=new Map<string,[Rig,Rig]>();
function cachedGesture(beat:CastMotion['beats'][number],slot:number|undefined,profile:FighterProfile|undefined):[Rig,Rig]{
 const recipe=slot===undefined?null:combatRecipe(beat.school,slot,profile?.style??'balanced',profile?.form??'aura edge');
 const key=(recipe?.key??beat.school)+':'+(beat.gesture??'school'),found=gestureCache.get(key);if(found)return found;
 const raw=gestureRigs(...elementalGestures[beat.school],beat.gesture);
 const rigs=recipe?composeCombatRig(...raw,beat.gesture,recipe):raw;gestureCache.set(key,rigs);return rigs;
}
function castSample(m:CastMotion,t:number,base:Rig,profile:FighterProfile|undefined):[Rig,Rig,number]{
 const state=castBeatState(m,t);if(!state)return [base,base,0];
 const {index,beat,begin,progress:p}=state,[gather,release]=cachedGesture(beat,m.slot,profile);
 const prior=m.beats[index-1],next=m.beats[index+1];
 if(t<=beat.at){
  if(beat.at<=begin)return [release,release,0];
  const start=prior&&beat.at-prior.at<=120?cachedGesture(prior,m.slot,profile)[1]:base;
  return p<.46?[start,gather,ease(p/.46)]:[gather,release,ease((p-.46)/.54)];
 }
 // Rapid pulses hold the previous exact extension before the next chamber.
 // More separated pulses recover naturally before the next wind-up.
 if(next&&next.at-beat.at<=120)return [release,release,0];
 const recover=Math.min(m.end,next?next.at-65:m.end)-beat.at;
 return [release,base,ease((t-beat.at-24)/Math.max(24,recover-24))];
}
const attackingTip=actionTip;
export type ContactCue={at:number;kind:'high'|'low'|'air'|'guard'|'guard-low';power:number;physical?:import('./samurai-fight-fx').PhysicalContact};
const kicks={has:isKickAction};
const awakenedArmor:Record<Discipline,readonly [string,string]>={
 earth:['#e5bf78','#73513e'],water:['#8cf6ff','#266c9a'],air:['#bdfaf0','#286d70'],fire:['#ffb05e','#a12f37'],
 light:['#fff2b2','#b0792c'],dark:['#be8bff','#44346f'],necromancer:['#dbf4a9','#436945'],summoner:['#f7a9f8','#764a99'],
};
export type FighterView={x:number;y:number;face:number;pose:string;seat?:'P1'|'P2'|undefined;profile?:FighterProfile;awakened?:Discipline|null;evolved?:boolean;stage3?:boolean;
 windProgress?:number;windKind?:string;movingAttack?:boolean;reverseDash?:boolean;articulated?:boolean;diveClosing?:boolean;contactHeld?:boolean;contact?:ContactCue|null;cast?:CastMotion|null;castSchool?:Discipline|null;verticalSpeed?:number|undefined;footwork?:{phase:number;footA:number;footB:number;plantA:boolean;plantB:boolean}|undefined;}
type Track={pose:string;at:number;last:number;joints:number[];previous:number[];priorFace:number;castAt:number;priorX:number;priorY:number;blend:boolean;landAt:number;trail:{x:number;y:number;t:number}[];trailMove:string;gait:number;pace:number;direction:1|-1;lastTravel:number};
export function createArticulatedFighters(c:CanvasRenderingContext2D,floor:number,stamp=false){
 const tracks:Track[]=Array.from({length:2},()=>({pose:'',at:0,last:-1,joints:new Array<number>(20).fill(0),previous:new Array<number>(20).fill(0),priorFace:1,castAt:-1,priorX:0,priorY:0,blend:false,landAt:-1000,trail:[],trailMove:'',gait:.12,pace:0,direction:1,lastTravel:-1000}));
 const outline='#071321',shade='#1b263e',gold='#ffd29d';
 const box=(x:number,y:number,w:number,h:number,fill:string)=>{c.fillStyle=fill;c.fillRect(Math.round(x),Math.round(y),w,h);};
 const stroke=(ax:number,ay:number,bx:number,by:number,width:number,fill:string)=>{
  c.lineWidth=width;c.strokeStyle=fill;c.beginPath();c.moveTo(Math.round(ax),Math.round(ay));c.lineTo(Math.round(bx),Math.round(by));c.stroke();
 };
 return (v:FighterView,index:number,t:number,reduced:boolean,compact=false)=>{
  const state=tracks[index]!;
  const castAt=v.cast?.at??-1,reset=t<state.last||state.last<0;
  const changed=reset||state.pose!==v.pose||state.castAt!==castAt||state.priorFace!==v.face;
  const blendPrevious=changed&&!reset&&t-state.last<250&&state.priorFace===v.face;
  if(changed){
   if(blendPrevious)for(let i=0;i<20;i++)state.previous[i]=state.joints[i]!;
   state.pose=v.pose;state.at=t;state.castAt=castAt;state.blend=blendPrevious;
  }
  const dx=reset?0:v.x-state.priorX,dt=Math.max(1,t-state.last),vx=dx/dt,vy=v.verticalSpeed??(reset?0:(v.y-state.priorY)/dt*1000);
  if(reset||state.priorFace!==v.face){state.trail.length=0;state.landAt=-1000;state.gait=.12;state.pace=0;state.direction=1;}
  if(!reset&&state.priorY>4&&v.y<=1)state.landAt=t;
  state.last=t;state.priorX=v.x;state.priorY=v.y;state.priorFace=v.face;
  const identity=fighterArt(v.profile,index),skin=v.profile?.skinTone?skinTones[v.profile.skinTone]:identity.skin,trim=identity.accent,stance=v.profile?.style??identity.stance,base=personalityPose(v.profile,'idle')??stylesIdle[stance];
  if(changed&&v.pose==='walk')state.lastTravel=t;
  if(Math.abs(dx)>.04){
   const direction=dx*v.face>=0?1:-1;
   if(v.pose==='walk'&&!changed&&direction!==state.direction)state.gait=reverseGait(state.gait);
   state.direction=direction;state.lastTravel=t;
  }
  if(v.pose==='walk'&&!reduced&&!stamp)state.gait=advanceGait(state.gait,dx,stance);
  const walkSettle=v.pose==='walk'&&!stamp&&!reduced?ease((t-state.lastTravel-65)/110):0;
  state.pace=state.pace*.68+Math.min(1,Math.abs(vx)*8)*.32;
  const age=t-state.at,movePose=v.pose==='wind'?v.windKind??'':v.pose,clip=movePose==='rift-elbow'&&v.y>1?skyRiftClip:byMove.get(movePose),j=state.joints;
  let from=base,to=base,q=0;
  const contact=v.contact,contactAge=contact?t-contact.at:Infinity;
  const guardImpact=contact?.kind==='guard'||contact?.kind==='guard-low';
  if(!reduced&&!stamp&&contact&&contactAge>=0&&contactAge<145&&guardImpact&&v.pose!=='hit'&&(v.pose==='guard'||v.pose==='guard-low'||v.pose==='idle'||v.pose==='walk')){
   const low=contact.kind==='guard-low';
   from=low?lowGuardReel:guardReel;to=personalityPose(v.profile,low?'guard-low':'guard')??(low?lowGuard:guard);q=ease((contactAge-22)/115);
  }else if(v.pose==='vault-dive'){from=to=vaultDive;}
  else if(v.pose==='falling-fang'&&v.y>0){from=divePose;to=masterDiveClose;q=v.diveClosing?1:0;}
  else if(v.cast&&t>=v.cast.at&&t<=v.cast.end&&(v.pose==='special'||v.pose==='fusion-cast')&&!stamp&&!reduced){
   [from,to,q]=castSample(v.cast,t,base,v.profile);
  }
  else if(v.castSchool&&(v.pose==='special'||v.pose==='fusion-cast')&&!stamp&&!reduced){
   // A remote guest receives the authoritative animation state and school.
   // No network or hit data is fabricated; use a short visual cadence when
   // the remote actor has no local pulse schedule.
   const [gather,release]=elementalGestures[v.castSchool];
   if(age<44){from=base;to=gather;q=ease(age/44);}
   else if(age<105){from=gather;to=release;q=ease((age-44)/61);}
   else{from=release;to=base;q=ease((age-140)/150);}
  }
  else if(v.pose==='wind'&&clip){
   const p=clamp(v.windProgress??0);
   // Draw the chamber early, then accelerate through extension BEFORE the
   // authoritative impact frame. The attack no longer teleports its limb.
   if(p<.52){from=clip[1];to=clip[2];q=ease(p/.52);}
   else{from=clip[2];to=clip[3];q=ease((p-.52)/.48);}
  }
  else if(clip){
   // Hit resolution sets this pose. The limb should already be extended, not
   // still preparing for the hit for another three frames.
   from=clip[3];to=v.y>1?air:clip[1];
   q=v.contactHeld?0:reduced?.12:ease((age-40)/Math.min(clip[4]-24,210));
  }else if(v.pose==='walk'&&!reduced){
   const length=stance==='flash'?285:stance==='sentinel'?465:stance==='comet'?320:360;const stride=(age%length)/length;
   from=walkA;to=walkB;q=.5-.5*Math.cos(stride*2*Math.PI);
   // Alternate the lifted foot; the other stays level with the floor.
  }else if(v.pose==='knockdown'){from=fallen;to=crouch;q=reduced?0:ease((age-315)/125);}
  else if(v.pose==='hit'){
   const fresh=!reduced&&contact&&!guardImpact&&contactAge>=0&&contactAge<210;
   from=fresh?(v.y>2||contact.kind==='air'?reelAir:contact.kind==='low'?reelLow:reelHigh):hurt;
   to=v.y>2?air:fresh&&contact.kind==='low'?crouch:idle;
   q=reduced?.18:fresh?ease((contactAge-25)/178)*(.72+.28*contact.power):ease((age-55)/230)*.78;
  }
  else if(v.pose==='blade-bind'){from=to=bind;}
  else if(v.pose==='guard'){from=to=personalityPose(v.profile,'guard')??guard;}
  else if(v.pose==='guard-low'){from=to=personalityPose(v.profile,'guard-low')??lowGuard;}
  else if(v.pose==='crouch'){from=to=personalityPose(v.profile,'crouch')??crouch;}
  else if(v.pose==='dash'){from=v.reverseDash?backDash:dash;to=base;q=ease((age-45)/85);}
  else if(v.pose==='flight'){from=to=personalityPose(v.profile,'flight')??flight;}
  else if(v.pose==='jump'){from=to=personalityPose(v.profile,'jump')??air;}
  sample(j,from,to,q);
  const motionMove=v.pose==='wind'?v.windKind??'':v.pose;
  const actualCast=!!(v.cast&&t>=v.cast.at&&t<=v.cast.end&&(v.pose==='special'||v.pose==='fusion-cast'));
  const castBeat=actualCast&&v.cast?castBeatState(v.cast,t):null;
  if(!reduced&&!stamp&&clip&&!actualCast&&!(v.castSchool&&(v.pose==='special'||v.pose==='fusion-cast'))&&!(v.pose==='falling-fang'&&v.y>0)){
   if(v.pose==='wind')windAction(j,motionMove,clip[1],clip[2],clip[3],v.windProgress??0);
   else recoverAction(j,motionMove,v.y>1?air:clip[1],clip[2],clip[3],age,clip[4],!!v.contactHeld);
  }
  if(!reduced&&!stamp){
   if(castBeat&&castBeat.age<0){
    accentCast(j,castBeat.beat.gesture,castBeat.progress);
    // Blend the old punch/kick directly into the new cast chamber. End the
    // blend before release so the actual launch pose remains exact.
    if(state.blend&&castBeat.index===0&&castBeat.progress<.46){
     const strength=1-ease(castBeat.progress/.46);
     for(let i=0;i<20;i++)j[i]=j[i]!*(1-strength)+state.previous[i]!*strength;
    }
   }
   if(v.pose==='walk'&&!(guardImpact&&contactAge<145)){
    walkRig(j,state.gait,stance,state.direction,state.pace);
    // While input presses into the wall, both boots settle and no walking loop
    // keeps cycling in place. Movement remains based on actual world travel.
    if(walkSettle>0){for(let i=0;i<20;i++)j[i]=j[i]!*(1-walkSettle)+(i===7||i===11?0:base[i>>1]![i%2]!)*walkSettle;}
   }
   // Transfer the previous real contact posture into the next chamber. Never
   // blend a confirmed contact frame away from its fully extended silhouette.
   const guardTransition=(v.pose==='guard'||v.pose==='guard-low'||v.pose==='crouch')&&!(guardImpact&&contactAge<145);
   const transition=v.pose==='dash'?48:guardTransition?56:80;
   if(state.blend&&age<transition&&(v.pose==='wind'||v.pose==='walk'||v.pose==='idle'||v.pose==='jump'||v.pose==='flight'||v.pose==='dash'||guardTransition)){
    const mix=(1-ease(age/transition))*(v.pose==='wind'?Math.max(0,1-(v.windProgress??0)/.42):1);
    for(let i=0;i<20;i++){if(guardTransition&&v.y<=1&&i>=4&&i<=11)continue;j[i]=j[i]!*(1-mix)+state.previous[i]!*mix;}
   }
   if(v.pose==='jump'||v.pose==='flight')airRig(j,vy,vx*v.face,v.pose==='flight',age);
   if(v.pose==='dash')dashRig(j,v.reverseDash?-1:1,age,state.pace);
   accentFighterBody(j,v.profile,v.pose,age,state.pace,state.direction);
  }
  if(v.pose==='idle'&&!reduced&&!stamp){
   const breathe=Math.sin(age/(stance==='flash'?140:240))* (stance==='sentinel'?.55:1.15);
   j[3]!+=breathe;j[13]!+=breathe;j[17]!+=breathe;j[19]!+=breathe;
  }
  if(!stamp&&!reduced){
   if(contact&&contactAge>=0&&(v.pose==='hit'||v.pose==='guard'||v.pose==='guard-low'))recoilBody(j,contact.kind,contactAge,contact.power);
   if(v.y<=1&&(v.pose==='idle'||v.pose==='walk')&&t-state.landAt<145){
    const bounce=Math.sin(Math.PI*Math.max(0,(t-state.landAt)/145))*3.8;
    j[1]!+=bounce;j[3]!+=bounce*1.45;j[5]!+=bounce*.4;j[9]!+=bounce*.4;
   }
   refineSkeleton(j,v.y<=1,!!clip,motionMove);
  }
  if(!stamp){
   if(v.pose==='walk'&&!reduced){const a=gaitFoot(state.gait,stance,state.direction),b=gaitFoot(state.gait,stance,state.direction,.5);v.footwork={phase:state.gait,footA:v.x+j[6]!*v.face,footB:v.x+j[10]!*v.face,plantA:walkSettle>.995||a.planted,plantB:walkSettle>.995||b.planted};}
   else delete v.footwork;
  }
  const [vivid,deep]=v.awakened?awakenedArmor[v.awakened]:palettes[v.profile?.palette??(index===0?'mint':'ember')];
  const material=fighterMaterial(identity,skin,vivid,deep);
  const px=v.x,py=floor-v.y;
  if(!stamp){c.fillStyle='#060f198f';c.beginPath();c.ellipse(px,floor+1,Math.max(4,14-v.y*.085),3,0,0,Math.PI*2);c.fill();}
  c.save();c.translate(px,py);c.scale(v.face<0?-1:1,1);c.lineCap='square';
  // Travel streaks follow actual velocity, including retreat and mirrored seats.
  if(!reduced&&!stamp&&v.pose==='walk'&&v.y<=1&&Math.abs(vx)>.085&&dt<90){
   const drive=clamp((Math.abs(vx)-.085)/.075),behind=-state.direction;
   c.save();
   for(let i=0;i<(compact?2:4);i++){
    const phase=(t/185+i*.37)%1,offset=behind*(6+phase*16);
    const height=i===0?-1:-5-i*5;
    c.globalAlpha=(1-phase)*(.32+drive*.55);
    stroke(offset,height,offset+behind*(4+drive*11),height-(i===0?2:0),i===0?2:1,i%2?trim:'#fff6da');
   }
   c.restore();
  }
  const x=(i:number)=>j[i*2]!,y=(i:number)=>j[i*2+1]!;
  const bone=(a:number,b:number,w:number,ink:string)=>{
   // Keep the real skeleton stroke for the exact endpoint and outline;
   // faceted fabric and plate surfaces follow the same two endpoints.
   if(!compact){stroke(x(a),y(a),x(b),y(b),w+1.6,outline);stroke(x(a),y(a),x(b),y(b),w,ink);}
   paintLimb(c,x(a),y(a),x(b),y(b),w,material,b===4||b===5||b===8||b===9,
    identity.width>=2||identity.armor==='inferno'||identity.armor==='tide'||identity.armor==='dawn',b===3||b===5||b===7||b===9,compact);
  };
  const form=v.profile?.form??(index===0?'aura edge':'pulse gloves');
  const inkPoly=(pts:readonly number[],ink:string)=>{c.fillStyle=ink;c.beginPath();c.moveTo(pts[0]!,pts[1]!);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i]!,pts[i+1]!);c.closePath();c.fill();};
  const hand=(elbow:number,tip:number,near:boolean)=>{
   const palm=['palm','double','throw'].includes(actionFamily(motionMove))||actualCast;
   if(reduced||stamp){box(x(tip)-3,y(tip)-3,form==='pulse gloves'?7:5,5,outline);box(x(tip)-2,y(tip)-2,form==='pulse gloves'?5:3,3,form==='bare hands'?skin:deep);return;}
   c.save();c.translate(x(tip),y(tip));c.rotate(Math.atan2(y(tip)-y(elbow),x(tip)-x(elbow)));
   const width=form==='pulse gloves'?4:3;
   inkPoly([-3,-width,2,-width,5,-width+1,5,width-1,2,width,-3,width],outline);
   inkPoly([-2,-width+1,2,-width+1,4,-width+2,4,width-2,1,width-1,-2,width-1],form==='bare hands'?skin:near?vivid:deep);
   if(palm){for(let k=0;k<3;k++){stroke(2,-2+k*2,6+(k===1?1:0),-3+k*3,1,form==='bare hands'?skin:trim);}stroke(0,2,3,4,1,trim);}
   else {stroke(2,-width+1,4,-width+1,1,trim);stroke(4,-1,4,width-2,1,outline);if(form==='pulse gloves')stroke(-2,-width+1,0,-width+1,2,vivid);}
   c.restore();
  };
  const boot=(knee:number,tip:number,near:boolean)=>{
   if(reduced||stamp){box(x(tip)-3,y(tip)-2,8,3,outline);return;}
   const extended=isKickAction(motionMove)&&(v.pose==='wind'?(v.windProgress??0)>.55:!!clip&&age<110)&&tip===5;
   const angle=extended?Math.atan2(y(tip)-y(knee),x(tip)-x(knee))*.55:v.y>2?.18*Math.sign(y(tip)-y(knee)):0;
   c.save();c.translate(x(tip),y(tip));c.rotate(angle);
   inkPoly([-4,-3,2,-4,7,-1,7,2,0,2,-4,1],outline);inkPoly([-3,-2,2,-3,6,0,5,1,-3,1],near?deep:shade);
   stroke(-2,-2,2,-2,1,near?trim:vivid);stroke(1,1,6,1,1,vivid);c.restore();
  };

  const armor=identity.width>=2||v.profile?.style==='sentinel'||v.awakened==='earth'||!!v.evolved;
  const familyBlade=['ember-draw','flame-cleave','tide-riposte','undertow-lift'].includes(v.pose==='wind'?v.windKind??'':v.pose);
  const bladeOn=familyBlade||v.pose==='rush-entry'||v.pose==='chase-strike'||v.pose==='vault-dive'||v.pose==='vault-cut'||v.pose==='blade'||v.pose==='blade-bind'||v.pose==='wind'&&['blade','rush-entry','chase-strike'].includes(v.windKind??'');
  const toolMotion=v.pose==='wind'?v.windKind??'':v.pose;
  const attackTool=clip&&(v.pose==='wind'?(v.windProgress??0)>.30:age<128)&&['spirit-clash','astral-echo','gale-rush','quick','low-strike','air-follow','air-volley','sky-chase-strike'].includes(toolMotion);
  // Show carried gear behind the rig; it never changes reach.
  const focusActive=!!(castBeat&&v.cast?.slot!==undefined&&!stamp&&!reduced&&castBeat.age>=-100&&castBeat.age<130);
  if(!bladeOn&&!attackTool&&!focusActive&&(form==='aura edge'||form==='orbit staff')){
   const hip=x(0),chest=x(1),ay=y(0),by=y(1),long=form==='orbit staff';
   stroke(hip+2,ay+5,chest-13,by-(long?16:10),5,outline);
   stroke(hip+1,ay+3,chest-13,by-(long?13:9),2,deep);
   stroke(chest-10,by-5,chest-13,by-(long?16:10),2,gold);
   if(long)box(chest-15,by-18,4,4,vivid);
  }
  const pace=clamp(Math.abs(vx)*6),swing=v.pose==='wind'?(v.windProgress??0):clip?Math.max(0,1-age/180):0;
  const clothSwing=reduced?0:Math.round(Math.sin(t*.018+index)*(v.pose==='dash'?5:2)+swing*4);
  const familyCostume=paintSignatureCostume(c,identity.armor,material,{hipX:x(0),hipY:y(0),chestX:x(1),chestY:y(1),swing:clothSwing,direction:v.reverseDash||state.direction<0?1:-1,pace,compact:compact||reduced||stamp});
  if(!familyCostume&&identity.cloth>=7){
   const cx=x(1)-5,cy=y(1)+4,len=identity.cloth,trail=v.pose==='dash'||v.pose==='fusion-cast'?14:5+pace*5+swing*3;
   const endX=cx-trail-4,endY=cy+len+clothSwing;
   inkPoly([cx-3,cy-1,cx+3,cy+1,cx-trail*.45,cy+len*.52,endX+3,endY,endX-2,endY+3,cx-trail*.66,cy+len*.64],outline);
   inkPoly([cx-2,cy,cx+2,cy+1,cx-trail*.45,cy+len*.52,endX+2,endY,endX-2,endY+1,cx-trail*.66,cy+len*.61],material.shadow);
   inkPoly([cx-1,cy,cx+1,cy+1,cx-trail*.42,cy+len*.49,endX+2,endY,endX-1,endY-2,cx-trail*.59,cy+len*.52],material.mid);
   stroke(cx-1,cy+1,cx-trail*.42,cy+len*.51,.75,trim);stroke(cx-trail*.42,cy+len*.51,endX,endY,.75,vivid);
  }
  // Far limbs → torso → near limbs. Each has two independently posed segments.
  bone(0,2,6,shade);bone(2,3,5,deep);boot(2,3,false);
  bone(1,6,5,shade);bone(6,7,4,deep);
  hand(6,7,false);
  paintTorso(c,x(1),y(1),x(0),y(0),identity,material,compact);
  bone(0,4,7,deep);bone(4,5,5,vivid);boot(4,5,true);
  if(v.diveClosing){stroke(x(4)+1,y(4)-1,x(5)+5,y(5)-2,2,'#fff0b5');box(x(5)+5,y(5)-3,3,2,'#fff6d9');}
  box(x(4)-2,y(4)-1,5,3,outline);box(x(4)-1,y(4)-1,3,1,gold);
  box(x(5)-3,y(5)-4,5,1,vivid);
  bone(1,8,6,deep);bone(8,9,4,vivid);
  const ax=x(1)+Math.round((x(8)-x(1))*.28),ay=y(1)+Math.round((y(8)-y(1))*.28);
  paintShoulder(c,ax,ay,material,armor,identity.armor,compact||reduced||stamp);
  hand(8,9,true);
  if(focusActive&&castBeat){
   // Ground/air kicking skills still hold the focus in their spare hand.
   const tip=castGestureTip(castBeat.beat.gesture),handTip=tip===7?7:9,elbow=handTip===7?6:8;
   const [core,edge]=awakenedArmor[castBeat.beat.school];
   const charge=castBeat.age<0?castBeat.progress:1-Math.max(0,castBeat.age)/130;
   paintCombatFocus(c,form,x(handTip),y(handTip),x(elbow),y(elbow),core,edge,charge,compact);
  }
  const hx=x(1)+2,hy=y(1)-7;
  paintHead(box,stroke,hx,hy,identity,skin,vivid,deep,reduced?0:Math.round(Math.sin(t*.022+index)*2),!!v.awakened);
  if(v.awakened){
   box(x(1)-4,y(1)+4,8,9,outline);box(x(1)-3,y(1)+5,6,7,vivid);box(x(1)-1,y(1)+7,2,3,'#fff8d9');
  }
  if(bladeOn){
   const hx=x(9),hy=y(9),wind=v.pose==='wind',locked=v.pose==='blade-bind';
   const release=wind?ease(((v.windProgress??0)-.52)/.48):locked?0:1;
   const tx=hx+(locked?9:-10+35*release),ty=hy-23+16*release;
   stroke(hx-3,hy+2,tx,ty,5,outline);
   stroke(hx,hy,tx,ty,3,vivid);stroke(hx+1,hy-1,tx,ty,1,'#fff5d9');
   stroke(hx-2,hy-3,hx+2,hy+4,2,gold);
  }
  if(attackTool){
   if(form==='aura edge'||form==='orbit staff'){
    const reach=form==='orbit staff'?16:11,hand=attackingTip(toolMotion);
    stroke(x(hand)+2,y(hand),x(hand)+reach,y(hand)-3,5,outline);
    stroke(x(hand)+3,y(hand),x(hand)+reach,y(hand)-3,3,gold);
   }else if(form==='pulse gloves'){const hand=attackingTip(toolMotion);box(x(hand)-2,y(hand)-3,6,5,vivid);}
  }
  const motionPose=v.pose==='wind'?v.windKind??'':v.pose;
  const tip=attackingTip(motionPose);
  if(!reduced&&!stamp&&clip&&!actualCast&&(v.pose==='wind'?(v.windProgress??0)>.45:age<84)){
   if(state.trailMove!==motionPose){state.trail.length=0;state.trailMove=motionPose;}
   const last=state.trail.at(-1);
   if(!last||t-last.t>=(compact?32:16)){state.trail.push({x:px+x(tip)*v.face,y:py+y(tip),t});if(state.trail.length>(compact?3:6))state.trail.shift();}
   while(state.trail[0]&&t-state.trail[0].t>92)state.trail.shift();
   // Trace the actual preceding hand/boot positions in world coordinates.
   for(let k=1;k<state.trail.length;k++){
    const a=state.trail[k-1]!,b=state.trail[k]!;const opacity=Math.max(0,1-(t-a.t)/92);
    if(!compact){c.globalAlpha=opacity*.37;stroke((a.x-px)*v.face,a.y-py,(b.x-px)*v.face,b.y-py,isKickAction(motionPose)?6:3.8,vivid);}
    c.globalAlpha=opacity*.90;stroke((a.x-px)*v.face,a.y-py,(b.x-px)*v.face,b.y-py,isKickAction(motionPose)?1.8:1.15,trim);
   }c.globalAlpha=1;
  }else if(!reduced&&!stamp&&castBeat&&castBeat.age>=-65&&castBeat.age<105){
   const joint=castGestureTip(castBeat.beat.gesture),key='cast:'+state.castAt+':'+castBeat.index;
   if(state.trailMove!==key){state.trail.length=0;state.trailMove=key;}
   const last=state.trail.at(-1);
   if(!last||t-last.t>=(compact?32:16)){state.trail.push({x:px+x(joint)*v.face,y:py+y(joint),t});if(state.trail.length>(compact?3:6))state.trail.shift();}
   while(state.trail[0]&&t-state.trail[0].t>100)state.trail.shift();
   const [stream,deepStream]=awakenedArmor[castBeat.beat.school];
   for(let k=1;k<state.trail.length;k++){
    const a=state.trail[k-1]!,b=state.trail[k]!,alpha=Math.max(0,1-(t-a.t)/100);
    if(!compact){c.globalAlpha=alpha*.38;stroke((a.x-px)*v.face,a.y-py,(b.x-px)*v.face,b.y-py,joint===5?6:4,deepStream);}
    c.globalAlpha=alpha*.90;stroke((a.x-px)*v.face,a.y-py,(b.x-px)*v.face,b.y-py,1.6,stream);
   }
   if(castBeat.age>=0&&castBeat.age<65){
    const alpha=1-castBeat.age/65;const X=x(joint),Y=y(joint),s=4+alpha*6;
    c.globalAlpha=alpha*.75;c.fillStyle=stream;c.beginPath();c.moveTo(X-s,Y);c.lineTo(X,Y-s*.7);c.lineTo(X+s,Y);c.lineTo(X,Y+s*.7);c.closePath();c.fill();
    c.globalAlpha=alpha*.9;box(X-1,Y-1,3,3,'#fffbe8');
   }
   c.globalAlpha=1;
  }else{state.trail.length=0;state.trailMove='';}

  if(clip&&!motionPose.startsWith('fusion-')&&!stamp&&!reduced&&(v.pose==='wind'?(v.windProgress??0)>.65:age<85)&&(v.pose!=='falling-fang'&&v.pose!=='vault-cut'||v.y<=0)){
   const kick=kicks.has(motionPose),before=clip[2][tip]!;
   const lead=v.pose==='blade'||v.pose==='vault-cut'?20:5,tx=x(tip)+lead,ty=y(tip);
   // Short accent follows the actual wrist or boot. It is not a hit effect:
   // the silhouette travels even on a whiff, without moving the collision box.
   const alpha=v.pose==='wind'?clamp(((v.windProgress??0)-.65)/.35):1-age/85;
   c.globalAlpha=alpha*.56;
   c.strokeStyle=vivid;c.lineWidth=2;c.beginPath();
   c.moveTo(before[0]+lead-4,before[1]+(kick?-6:5));
   c.quadraticCurveTo((before[0]+tx)/2,ty+(kick?-9:6),tx,ty);c.stroke();
   c.globalAlpha=alpha*.72;
   if(['quick','low-strike','low-kick','heavy'].includes(v.pose)){
    const rise=kick?-1:1,span=(kick?19:14)*alpha;
    if(stance==='flash'){
     for(let i=compact?0:-1;i<=1;i++)stroke(tx-span-3+i*3,ty+i*4,tx-3,ty+i*2,1,i?trim:'#fffde1');
    }else if(stance==='sentinel'){
     for(const r of compact?[8]:[5,8]){c.beginPath();c.strokeStyle=r===5?gold:trim;c.lineWidth=1.5;c.moveTo(tx-r,ty-r);c.quadraticCurveTo(tx+1,ty,tx-r,ty+r);c.stroke();}
    }else if(stance==='comet'){
     for(let i=0;i<(compact?2:3);i++){const a=tx-span*(i+1)/3,b=ty+rise*(2+i*i);box(a-1.5,b,4,1,trim);box(a,b-1.5,1,4,'#fff1ca');}
    }else{stroke(tx-span,ty+rise*7,tx-2,ty,1.5,gold);if(!compact)stroke(tx-span*.8,ty+rise*9,tx-5,ty+rise*3,1,trim);}
   }
   box(tx-2,ty-1,3,2,'#fff1ca');
   c.globalAlpha=1;
  }
  if(v.pose.startsWith('fusion-')&&!stamp&&!reduced&&age>=90&&age<315){
   const isKick=v.pose!=='fusion-cast',tip=isKick?5:9,alpha=clamp(1-(age-95)/240);
   c.globalAlpha=alpha*.45;c.strokeStyle=vivid;c.lineWidth=3;c.beginPath();c.moveTo(x(tip)-24,y(tip)+(isKick?17:7));c.quadraticCurveTo(x(tip)-10,y(tip)-12,x(tip)+8,y(tip));c.stroke();
   c.globalAlpha=alpha*.75;box(x(tip)+4,y(tip)-2,4,2,trim);c.globalAlpha=1;
  }
  if(v.pose==='dash'&&!stamp&&!reduced&&age<105){
   const side=v.reverseDash?1:-1;
   for(let i=0;i<3;i++)box(side*(17+i*4)-(side<0?8:0),-9-i*5,8-i,1,i%2?deep:vivid);
  }
  if(v.pose==='flight'&&!reduced){box(-1,-3,2,6,vivid);box(6,1,2,4,gold);}
  c.restore();
 };
}

// The selection screen uses the very same articulated renderer, not a mockup.
export function paintFighterPortrait(canvas:HTMLCanvasElement,profile:FighterProfile,face:1|-1=1){
 const c=canvas.getContext('2d');if(!c)return;c.imageSmoothingEnabled=false;
 c.clearRect(0,0,canvas.width,canvas.height);c.fillStyle='#101b2d';c.fillRect(0,0,canvas.width,canvas.height);
 c.fillStyle='#20394a';c.fillRect(0,canvas.height-13,canvas.width,13);c.fillStyle='#506761';c.fillRect(0,canvas.height-12,canvas.width,1);
 const render=createArticulatedFighters(c,canvas.height-12,true);render({x:canvas.width/2,y:0,face,pose:'idle',profile},0,0,true);
}
