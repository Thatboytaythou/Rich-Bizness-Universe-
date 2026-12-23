// Display-only pose tracks. Coordinates are in native arena pixels; neither
// the joints nor the effects feed hit detection or the network snapshot.
import type {Discipline} from './samurai-disciplines';
import {palettes,skinTones,type FighterProfile,type Style} from './samurai-pixel-roster.ts';
import {fighterArt} from './samurai-fighter-art.ts';

type Point=readonly [x:number,y:number];
type Rig=readonly [hip:Point,chest:Point,kneeA:Point,footA:Point,kneeB:Point,footB:Point,
 elbowA:Point,handA:Point,elbowB:Point,handB:Point];
type Mark=['dragon-upper'|'cyclone-heel'|'fade-palm'|'fusion-cast'|'fusion-sky'|'fusion-ground'|'sky-chase-strike'|'phantom-sweep'|'flash-return'|'orbit-slam'|'comet-rise'|'comet-crash'|'rift-throw'|'mirror-palm'|'anchor-palm'|'twin-palm'|'comet-heel'|'spring-kick'|'vault-cut'|'flash-cut'|'iron-break'|'guard-launch'|'falling-fang'|'moon-breaker'|'crosswind'|'skyfall'|'blade'|'quick'|'low-strike'|'heavy'|'low-kick'|'launcher'|'air-follow'|'air-volley'|'rift-elbow'|'special',Rig,Rig,Rig,number];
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
export type ContactCue={at:number;kind:'high'|'low'|'air'|'guard'|'guard-low';power:number};
const kicks=new Set(['cyclone-heel','fusion-sky','fusion-ground','phantom-sweep','comet-rise','comet-crash','comet-heel','spring-kick','flash-cut','falling-fang','guard-launch','moon-breaker','crosswind','skyfall','heavy','low-kick','launcher']);
const awakenedArmor:Record<Discipline,readonly [string,string]>={
 earth:['#e5bf78','#73513e'],water:['#8cf6ff','#266c9a'],air:['#bdfaf0','#286d70'],fire:['#ffb05e','#a12f37'],
 light:['#fff2b2','#b0792c'],dark:['#be8bff','#44346f'],necromancer:['#dbf4a9','#436945'],summoner:['#f7a9f8','#764a99'],
};
export type FighterView={x:number;y:number;face:number;pose:string;seat?:'P1'|'P2'|undefined;profile?:FighterProfile;awakened?:Discipline|null;
 windProgress?:number;windKind?:string;movingAttack?:boolean;reverseDash?:boolean;articulated?:boolean;diveClosing?:boolean;contactHeld?:boolean;contact?:ContactCue|null;}
type Track={pose:string;at:number;last:number;joints:number[]};
export function createArticulatedFighters(c:CanvasRenderingContext2D,floor:number,stamp=false){
 const tracks:Track[]=Array.from({length:2},()=>({pose:'',at:0,last:-1,joints:new Array<number>(20).fill(0)}));
 const outline='#071321',shade='#1b263e',gold='#ffd29d';
 const box=(x:number,y:number,w:number,h:number,fill:string)=>{c.fillStyle=fill;c.fillRect(Math.round(x),Math.round(y),w,h);};
 const stroke=(ax:number,ay:number,bx:number,by:number,width:number,fill:string)=>{
  c.lineWidth=width;c.strokeStyle=fill;c.beginPath();c.moveTo(Math.round(ax),Math.round(ay));c.lineTo(Math.round(bx),Math.round(by));c.stroke();
 };
 return (v:FighterView,index:number,t:number,reduced:boolean)=>{
  const state=tracks[index]!;
  if(t<state.last||state.pose!==v.pose){state.pose=v.pose;state.at=t;}
  state.last=t;
  const identity=fighterArt(v.profile,index),skin=v.profile?.skinTone?skinTones[v.profile.skinTone]:identity.skin,trim=identity.accent,stance=v.profile?.style??identity.stance,base=stylesIdle[stance];
  const age=t-state.at,clip=byMove.get(v.pose==='wind'?v.windKind??'':v.pose),j=state.joints;
  let from=base,to=base,q=0;
  const contact=v.contact,contactAge=contact?t-contact.at:Infinity;
  const guardImpact=contact?.kind==='guard'||contact?.kind==='guard-low';
  if(!reduced&&!stamp&&contact&&contactAge>=0&&contactAge<145&&guardImpact&&v.pose!=='hit'&&(v.pose==='guard'||v.pose==='guard-low'||v.pose==='idle'||v.pose==='walk')){
   const low=contact.kind==='guard-low';
   from=low?lowGuardReel:guardReel;to=low?lowGuard:guard;q=ease((contactAge-22)/115);
  }else if(v.pose==='vault-dive'){from=to=vaultDive;}
  else if(v.pose==='falling-fang'&&v.y>0){from=divePose;to=masterDiveClose;q=v.diveClosing?1:0;}
  else if(v.pose==='wind'&&clip){from=clip[1];to=clip[2];q=ease(v.windProgress??0);}
  else if(clip){
   // Hit resolution sets this pose. The limb should already be extended, not
   // still preparing for the hit for another three frames.
   from=clip[3];to=v.y>1?air:clip[1];
   q=v.contactHeld?0:reduced?.12:ease((age-62)/Math.min(clip[4],180));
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
  else if(v.pose==='guard'){from=to=guard;}
  else if(v.pose==='guard-low'){from=to=lowGuard;}
  else if(v.pose==='crouch'){from=to=crouch;}
  else if(v.pose==='dash'){from=dash;to=idle;q=ease((age-45)/85);}
  else if(v.pose==='flight'){from=to=flight;}
  else if(v.pose==='jump'){from=to=air;}
  sample(j,from,to,q);
  if(v.pose==='walk'&&!reduced){
   const length=stance==='flash'?285:stance==='sentinel'?465:stance==='comet'?320:360;
   const phase=(age%length)/length,foot=phase<.5?5:3;
   j[foot*2+1]=-Math.round(Math.abs(Math.sin(phase*Math.PI*2))*(stance==='sentinel'?3:stance==='comet'?7:5));
   j[(foot===5?3:5)*2+1]=0;
  }
  if(v.pose==='idle'&&!reduced&&!stamp){
   const breathe=Math.sin(age/(stance==='flash'?140:240))* (stance==='sentinel'?.55:1.15);
   j[3]!+=breathe;j[13]!+=breathe;j[17]!+=breathe;j[19]!+=breathe;
  }
  const [vivid,deep]=v.awakened?awakenedArmor[v.awakened]:palettes[v.profile?.palette??(index===0?'mint':'ember')];
  const px=Math.round(v.x),py=Math.round(floor-v.y);
  if(!stamp){c.fillStyle='#060f198f';c.beginPath();c.ellipse(px,floor+1,Math.max(4,14-v.y*.085),3,0,0,Math.PI*2);c.fill();}
  c.save();c.translate(px,py);c.scale(v.face<0?-1:1,1);c.lineCap='square';
  const x=(i:number)=>j[i*2]!,y=(i:number)=>j[i*2+1]!;
  const bone=(a:number,b:number,w:number,ink:string)=>{
   stroke(x(a),y(a),x(b),y(b),w+2,outline);stroke(x(a),y(a),x(b),y(b),w,ink);
   // One-pixel rim light on the nearest body segments; geometry stays unchanged.
   if(b===1||b===4||b===5||b===8||b===9)stroke(x(a)-1,y(a)-1,x(b)-1,y(b)-1,1,b===1?vivid:trim);
  };
  const form=v.profile?.form??(index===0?'aura edge':'pulse gloves');
  const armor=identity.width>=2||v.profile?.style==='sentinel'||v.awakened==='earth',scarfLong=identity.cloth;
  const bladeOn=v.pose==='rush-entry'||v.pose==='chase-strike'||v.pose==='vault-dive'||v.pose==='vault-cut'||v.pose==='blade'||v.pose==='blade-bind'||v.pose==='wind'&&['blade','rush-entry','chase-strike'].includes(v.windKind??'');
  const attackTool=clip&&v.pose!=='wind'&&age<128&&(v.pose==='quick'||v.pose==='low-strike'||v.pose==='air-follow'||v.pose==='air-volley'||v.pose==='sky-chase-strike');
  // Show carried gear behind the rig; it never changes reach.
  if(!bladeOn&&!attackTool&&(form==='aura edge'||form==='orbit staff')){
   const hip=x(0),chest=x(1),ay=y(0),by=y(1),long=form==='orbit staff';
   stroke(hip+2,ay+5,chest-13,by-(long?16:10),5,outline);
   stroke(hip+1,ay+3,chest-13,by-(long?13:9),2,deep);
   stroke(chest-10,by-5,chest-13,by-(long?16:10),2,gold);
   if(long)box(chest-15,by-18,4,4,vivid);
  }
  const clothSwing=reduced?0:Math.round(Math.sin(t*.018+index)* (v.pose==='dash'?4:2));
  if(identity.cloth>=7){
   const cx=x(1)-5,cy=y(1)+4,len=identity.cloth,trail=v.pose==='dash'||v.pose==='fusion-cast'?11:5;
   stroke(cx,cy,cx-trail-4,cy+len+clothSwing,8,outline);
   stroke(cx-2,cy+2,cx-trail-4,cy+len+clothSwing,5,deep);
   stroke(cx-4,cy+2,cx-trail-6,cy+len+clothSwing,2,vivid);
   box(cx-trail-6,cy+len+clothSwing-1,4,2,trim);
  }
  // Far limbs → torso → near limbs. Each has two independently posed segments.
  bone(0,2,6,shade);bone(2,3,5,deep);box(x(3)-3,y(3)-2,8,3,outline);
  bone(1,6,5,shade);bone(6,7,4,deep);box(x(7)-2,y(7)-2,4,4,skin);
  bone(0,1,12+identity.width,deep);stroke(x(0)-3,y(0)-3,x(1)-3,y(1)+2,3,vivid);
  for(let i=0;i<3;i++)box(x(1)-5+i,y(1)+4+i*4,10-i,2,i===0?vivid:shade);
  const tx=x(1),ty=y(1);
  // Distinct costume construction follows the animated chest.
  switch(identity.armor){
   case 'stone':case 'plated':
    for(let i=0;i<3;i++){box(tx-7+i,ty+3+i*4,13-i,3,outline);box(tx-6+i,ty+3+i*4,11-i,1,trim);}box(tx-3,ty+6,5,7,vivid);break;
   case 'bone':for(let i=0;i<3;i++){box(tx-6,ty+3+i*3,11,2,trim);box(tx-1,ty+3+i*3,2,2,deep);}break;
   case 'dawn':box(tx-5,ty+3,10,9,trim);box(tx-3,ty+5,6,5,vivid);box(tx-1,ty+7,2,3,'#fff6d2');break;
   case 'inferno':box(tx-6,ty+2,5,4,trim);box(tx+2,ty+3,4,4,trim);box(tx-3,ty+6,5,3,vivid);break;
   case 'tide':case 'coat':case 'shadow':stroke(tx-5,ty+2,tx+4,ty+13,3,trim);box(tx-5,ty+8,3,4,vivid);break;
   case 'storm':case 'runner':stroke(tx-7,ty+4,tx+4,ty+10,3,trim);box(tx-4,ty+7,2,4,deep);break;
   case 'spirit':for(let i=0;i<3;i++)box(tx-5+i*4,ty+5+(i%2)*2,3,3,trim);break;
   default:box(tx-3,ty+5,2,5,gold);box(tx+2,ty+6,3,2,trim);
  }
  stroke(x(0)-5,y(0)+1,x(0)+6,y(0)+1,4,outline);box(x(0)+1,y(0)-1,4,4,gold);box(x(0)+2,y(0),2,1,deep);
  box(x(0)-6,y(0)+2,5,5,shade);box(x(0)-6,y(0)+4,4,1,vivid);
  bone(0,4,7,deep);bone(4,5,5,vivid);box(x(5)-2,y(5)-2,9,3,outline);box(x(5),y(5)-2,5,1,deep);box(x(5)-2,y(5)-4,6,2,trim);box(x(5)-2,y(5)-1,6,1,shade);
  if(v.diveClosing){stroke(x(4)+1,y(4)-1,x(5)+5,y(5)-2,2,'#fff0b5');box(x(5)+5,y(5)-3,3,2,'#fff6d9');}
  box(x(4)-2,y(4)-1,5,3,outline);box(x(4)-1,y(4)-1,3,1,gold);
  box(x(5)-3,y(5)-4,5,1,vivid);
  bone(1,8,6,deep);bone(8,9,4,vivid);
  const ax=x(1)+Math.round((x(8)-x(1))*.28),ay=y(1)+Math.round((y(8)-y(1))*.28);
  box(ax-4,ay-2,armor?11:8,armor?7:5,outline);
  box(ax-3,ay-2,armor?8:6,2,vivid);
  if(armor)box(ax-3,ay+2,7,1,gold);
  box(x(9)-3,y(9)-3,form==='pulse gloves'?8:5,5,outline);
  box(x(9)-2,y(9)-2,form==='pulse gloves'?5:3,3,form==='bare hands'?skin:deep);
  if(form==='pulse gloves')box(x(9)+2,y(9)-2,2,2,vivid);else if(form==='bare hands'){box(x(9)+1,y(9)-2,2,3,skin);box(x(9)+2,y(9)-1,1,1,trim);}else box(x(9)-2,y(9)-3,4,1,trim);
  const hx=x(1)+2,hy=y(1)-7;
  box(hx-7,hy-7,14,13,outline);box(hx-6,hy-6,11,4,identity.hair);
  box(hx-5,hy+1,11,4,skin);box(hx+3,hy+2,3,2,'#eed1a8');
  box(hx-6,hy-6,8,1,vivid);box(hx+1,hy+1,3,1,'#fff1c7');box(hx-5,hy+5,10,1,shade);
  switch(identity.head){
   case 'mask':box(hx-7,hy-2,13,3,vivid);box(hx-5,hy+3,10,3,deep);box(hx-2,hy-8,7,2,identity.hair);break;
   case 'hood':box(hx-10,hy-4,3,9,deep);box(hx-7,hy-9,11,4,outline);box(hx-6,hy-8,9,2,trim);box(hx-5,hy+3,11,3,deep);break;
   case 'visor':box(hx-6,hy-3,13,5,outline);box(hx-5,hy-2,11,2,trim);box(hx+4,hy-5,4,3,deep);break;
   case 'horn':stroke(hx-6,hy-5,hx-10,hy-13,4,outline);stroke(hx-6,hy-7,hx-10,hy-13,2,trim);stroke(hx+4,hy-6,hx+8,hy-13,3,trim);box(hx-6,hy-5,11,4,vivid);break;
   case 'crest':box(hx-6,hy-9,5,4,identity.hair);box(hx-1,hy-12,4,6,identity.hair);box(hx+3,hy-10,5,3,vivid);box(hx-5,hy-2,10,2,trim);break;
   case 'helm':box(hx-8,hy-10,5,6,outline);box(hx-7,hy-10,4,4,trim);box(hx-2,hy-12,5,7,deep);box(hx+3,hy-8,5,5,vivid);box(hx-6,hy-2,12,2,trim);break;
   case 'wave':stroke(hx-5,hy-8,hx+7,hy-10,5,identity.hair);box(hx+5,hy-10,4,3,trim);box(hx-8,hy-6,4,8,vivid);box(hx-5,hy-2,9,2,deep);break;
   case 'wing':stroke(hx-6,hy-6,hx-14,hy-12,3,trim);stroke(hx-6,hy-5,hx-13,hy-6,3,vivid);stroke(hx+3,hy-6,hx+7,hy-11,3,trim);box(hx-5,hy-2,10,2,deep);break;
   case 'flame':box(hx-6,hy-9,4,5,vivid);box(hx-2,hy-13,4,8,trim);box(hx+2,hy-10,4,5,vivid);box(hx-5,hy-3,11,2,trim);break;
   case 'sun':box(hx-8,hy-9,16,3,trim);box(hx-1,hy-13,3,6,trim);box(hx-7,hy-12,2,5,vivid);box(hx+5,hy-12,2,5,vivid);box(hx-5,hy-4,10,2,vivid);break;
   case 'void':box(hx-9,hy-9,4,13,deep);box(hx-6,hy-11,12,5,outline);box(hx-5,hy-9,10,2,trim);box(hx-5,hy-1,11,6,outline);box(hx+1,hy,4,1,trim);break;
   case 'skull':box(hx-5,hy-4,10,9,trim);box(hx-3,hy-2,2,2,outline);box(hx+2,hy-2,2,2,outline);box(hx-1,hy+2,5,2,outline);box(hx+1,hy+3,1,2,trim);break;
   case 'astral':box(hx-7,hy-9,14,3,trim);box(hx-1,hy-12,3,5,vivid);box(hx-8,hy-8,2,8,trim);box(hx+6,hy-8,2,7,trim);box(hx-5,hy-3,10,2,deep);break;
  }
  if(v.awakened){
   // The crest and charged chestplate follow the animated joints, not the background.
   box(hx-8,hy-10,16,3,outline);box(hx-8,hy-12,3,5,vivid);box(hx+5,hy-12,3,5,vivid);
   box(hx-2,hy-15,4,7,deep);box(hx-1,hy-14,2,6,vivid);
   box(x(1)-4,y(1)+4,8,9,outline);box(x(1)-3,y(1)+5,6,7,vivid);box(x(1)-1,y(1)+7,2,3,'#fff8d9');
  }
  const scarf=reduced?0:Math.round(Math.sin(t*.022+index)*2);
  box(hx-12,hy+scarf-1,6,2,vivid);box(hx-16-scarfLong,hy+scarf+1,5+scarfLong,1,deep);
  box(hx-17-scarfLong,hy+scarf+2,3+scarfLong,1,vivid);
  if(bladeOn){
   const hx=x(9),hy=y(9),wind=v.pose==='wind',locked=v.pose==='blade-bind';
   const tx=hx+(wind?-10:locked?9:25),ty=hy+(wind?-23:locked?-23:-7);
   stroke(hx-3,hy+2,tx,ty,5,outline);
   stroke(hx,hy,tx,ty,3,vivid);stroke(hx+1,hy-1,tx,ty,1,'#fff5d9');
   stroke(hx-2,hy-3,hx+2,hy+4,2,gold);
  }
  if(attackTool){
   if(form==='aura edge'||form==='orbit staff'){
    const reach=form==='orbit staff'?16:11;
    stroke(x(9)+2,y(9),x(9)+reach,y(9)-3,5,outline);
    stroke(x(9)+3,y(9),x(9)+reach,y(9)-3,3,gold);
   }else if(form==='pulse gloves'){box(x(9)-2,y(9)-3,6,5,vivid);}
  }
  if(clip&&!v.pose.startsWith('fusion-')&&v.pose!=='wind'&&!stamp&&!reduced&&age<85&&(v.pose!=='falling-fang'&&v.pose!=='vault-cut'||v.y<=0)){
   const kick=kicks.has(v.pose),tip=kick?5:9,before=clip[2][tip]!;
   const lead=v.pose==='blade'||v.pose==='vault-cut'?20:5,tx=x(tip)+lead,ty=y(tip);
   // Short accent follows the actual wrist or boot. It is not a hit effect:
   // the silhouette travels even on a whiff, without moving the collision box.
   const alpha=1-age/85;
   c.globalAlpha=alpha*.56;
   c.strokeStyle=vivid;c.lineWidth=2;c.beginPath();
   c.moveTo(before[0]+lead-4,before[1]+(kick?-6:5));
   c.quadraticCurveTo((before[0]+tx)/2,ty+(kick?-9:6),tx,ty);c.stroke();
   c.globalAlpha=alpha*.72;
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
