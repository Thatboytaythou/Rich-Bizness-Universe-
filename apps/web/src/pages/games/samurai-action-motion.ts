// Presentation only. The combat engine owns position, startup, hit, recovery,
// resource and stun times. These skeletal curves never feed collision checks.
export type Point=readonly [number,number];
export type Rig=readonly [Point,Point,Point,Point,Point,Point,Point,Point,Point,Point];
type Family='jab'|'low'|'palm'|'elbow'|'side-kick'|'sweep'|'rising-kick'|'descending'|'uppercut'|'blade'|'throw'|'double'|'rush';
const kick=new Set(['heavy','cyclone-heel','comet-heel','crosswind','typhoon-drop']);
const sweep=new Set(['low-kick','phantom-sweep','flash-cut','moon-breaker','fusion-ground','rush-finish']);
const launch=new Set(['launcher','spring-kick','guard-launch','comet-rise','fusion-sky']);
const descend=new Set(['skyfall','comet-crash','falling-fang']);
const slash=new Set(['blade','chase-strike','rush-entry','vault-cut','ember-draw','flame-cleave','tide-riposte','undertow-lift']);
const palms=new Set(['mirror-palm','anchor-palm','fade-palm','spirit-clash','astral-echo','flash-return']);
export const actionFamily=(name:string):Family=>kick.has(name)?'side-kick':sweep.has(name)?'sweep':launch.has(name)?'rising-kick':descend.has(name)?'descending':slash.has(name)?'blade':palms.has(name)?'palm':name==='dragon-upper'?'uppercut':name==='rift-elbow'?'elbow':name==='rift-throw'||name==='orbit-slam'||name==='iron-break'?'throw':name==='twin-palm'||name==='air-volley'||name==='fusion-cast'||name==='special'?'double':name==='sky-chase-strike'||name==='gale-rush'?'rush':name==='low-strike'||name==='rush-low'?'low':'jab';
export const actionTip=(name:string)=>kick.has(name)||sweep.has(name)||launch.has(name)||descend.has(name)?5:name==='rift-elbow'?6:['quick','low-strike','air-follow','sky-chase-strike','rush-low'].includes(name)?7:9;
export const isKickAction=(name:string)=>actionTip(name)===5;
const bound=(v:number,min=0,max=1)=>Math.max(min,Math.min(max,v));
const smooth=(v:number)=>{const p=bound(v);return p*p*(3-2*p)};
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;
export function sampleRig(out:number[],a:Rig,b:Rig,p:number){for(let i=0;i<10;i++){out[i*2]=mix(a[i]![0],b[i]![0],p);out[i*2+1]=mix(a[i]![1],b[i]![1],p);}}
const add=(j:number[],i:number,x:number,y:number)=>{j[i*2]!+=x;j[i*2+1]!+=y};
type Shape={coil:number;drop:number;snap:number;arc:number;retract:number};
// Different biomechanical timings for thrust, circular kick, sweep, lift,
// chops and grapples. Endpoint extension remains the authored contact rig.
const curves:Record<Family,Shape>={
 jab:{coil:2,drop:1,snap:.55,arc:-3,retract:2},
 low:{coil:3,drop:4,snap:.57,arc:2,retract:3},
 palm:{coil:3,drop:1,snap:.60,arc:-5,retract:3},
 elbow:{coil:4,drop:2,snap:.62,arc:-6,retract:4},
 'side-kick':{coil:4,drop:2,snap:.63,arc:-13,retract:7},
 sweep:{coil:3,drop:5,snap:.54,arc:7,retract:6},
 'rising-kick':{coil:4,drop:5,snap:.60,arc:10,retract:8},
 descending:{coil:2,drop:2,snap:.44,arc:-10,retract:6},
 uppercut:{coil:3,drop:5,snap:.55,arc:10,retract:4},
 blade:{coil:4,drop:2,snap:.62,arc:-10,retract:4},
 throw:{coil:4,drop:3,snap:.68,arc:7,retract:5},
 double:{coil:3,drop:2,snap:.53,arc:-5,retract:3},
 rush:{coil:2,drop:1,snap:.43,arc:-7,retract:3},
};
export function windAction(out:number[],name:string,start:Rig,chamber:Rig,contact:Rig,progress:number){
 const p=bound(progress),tip=actionTip(name),family=actionFamily(name),cfg=curves[family],pre=p<cfg.snap;
 if(p===0){sampleRig(out,start,start,0);return out;}if(p===1){sampleRig(out,contact,contact,0);return out;}
 const q=pre?smooth(p/cfg.snap):smooth((p-cfg.snap)/(1-cfg.snap));
 sampleRig(out,pre?start:chamber,pre?chamber:contact,q);
 // Load the rear leg, move pelvis before shoulders, make the striking limb
 // follow an arc instead of linearly telescoping into the hit point.
 const coil=pre?Math.sin(Math.PI*q):0,release=pre?0:Math.sin(Math.PI*q);
 add(out,0,-cfg.coil*coil,cfg.drop*coil);add(out,1,-cfg.coil*coil*1.4,cfg.drop*coil*.75);
 add(out,2,-coil*2,coil*cfg.drop*.45);add(out,4,coil*2,-coil*cfg.drop*.4);
 add(out,tip,-coil*2+release*2,cfg.arc*release);
 if(tip===5){add(out,4,release*4,-Math.abs(cfg.arc)*release*.45);add(out,1,-release*3,-release*3);}
 else {add(out,tip===7?6:8,release*3,cfg.arc*release*.35);const other=tip===7?9:7;add(out,other,-release*4,-release*3);}
 return out;
}
export function recoverAction(out:number[],name:string,start:Rig,chamber:Rig,contact:Rig,age:number,span:number,held:boolean){
 const tip=actionTip(name),cfg=curves[actionFamily(name)],duration=Math.max(120,Math.min(265,span)),p=held?0:bound(age/duration);
 if(p<=.16){sampleRig(out,contact,contact,0);return out;}
 if(p<=.43){
  const w=smooth((p-.16)/.27),arc=Math.sin(Math.PI*w);
  sampleRig(out,contact,chamber,w*.40);add(out,tip,arc*cfg.retract,arc*cfg.arc*.52);
  add(out,0,arc*2,arc*.8);add(out,1,arc*3,arc*cfg.arc*.12);
 }else if(p<=.78){
  sampleRig(out,contact,chamber,.4+.6*smooth((p-.43)/.35));
  const fold=Math.sin(Math.PI*bound((p-.43)/.35));
  add(out,tip,-cfg.retract*fold,cfg.arc*-fold*.6);
  if(tip===5)add(out,4,-4*fold,-5*fold);
 }else sampleRig(out,chamber,start,smooth((p-.78)/.22));
 return out;
}
/** Two-bone solve: keep the authored hand/boot/contact point; place its elbow
 * or knee on the anatomically plausible bend nearest the authored joint. */
export function jointSolve(j:number[],root:number,bend:number,tip:number,l1:number,l2:number,blend=.65){
 const ax=j[root*2]!,ay=j[root*2+1]!,bx=j[tip*2]!,by=j[tip*2+1]!,dx=bx-ax,dy=by-ay,d=Math.hypot(dx,dy);
 if(d<.01)return;
 const ratio=Math.max(1,(d+.4)/(l1+l2));let a=l1*ratio,b=l2*ratio;
 if(d<Math.abs(a-b)+.25){a=b=(a+b)/2;}
 const u=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-u*u)),ux=dx/d,uy=dy/d;
 const cx=ax+ux*u,cy=ay+uy*u,ox=j[bend*2]!,oy=j[bend*2+1]!;
 const s=(ox-cx)*(-uy)+(oy-cy)*ux>=0?1:-1;
 j[bend*2]=mix(ox,cx-uy*h*s,blend);j[bend*2+1]=mix(oy,cy+ux*h*s,blend);
}
export function refineSkeleton(j:number[],grounded:boolean,striking:boolean,move:string){
 // No foot penetrates the floor; a grounded kick pivots on its rear boot.
 if(grounded){j[7]=Math.min(0,j[7]!);j[11]=Math.min(0,j[11]!);if(striking&&isKickAction(move))j[7]=0;}
 jointSolve(j,0,2,3,11,10,.6);jointSolve(j,0,4,5,12,11,.6);
 if(!(striking&&actionTip(move)===6))jointSolve(j,1,6,7,12,12,.68);jointSolve(j,1,8,9,13,13,.68);
}
export function recoilBody(j:number[],kind:string,age:number,power:number){
 if(age<0||age>185)return;
 const w=Math.sin(Math.PI*bound(age/185))*bound(power,.3,1);
 if(kind==='high'){add(j,1,-4*w,-2*w);add(j,6,-3*w,4*w);add(j,9,-4*w,-3*w);add(j,0,-w,1*w);}
 else if(kind==='low'){add(j,0,-2*w,3*w);add(j,1,4*w,5*w);add(j,7,4*w,4*w);add(j,9,-2*w,6*w);}
 else if(kind==='air'){add(j,0,-2*w,1*w);add(j,1,-6*w,3*w);add(j,3,-3*w,-3*w);add(j,5,3*w,-5*w);add(j,7,-4*w,5*w);}
 else {add(j,0,-2*w,2*w);add(j,1,-3*w,2*w);add(j,6,-2*w,2*w);add(j,8,-2*w,2*w);}
}
