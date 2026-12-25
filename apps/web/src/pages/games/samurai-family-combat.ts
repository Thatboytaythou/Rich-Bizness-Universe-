// Signature physical combat belongs to a canonical family fighter, never a
// forged likeness. These moves are separate from school skill/ultimate locks.
export const familyMoves={
 'ember-draw':{name:'Ember Draw',height:'high',damage:9,reach:42,wind:104,recover:240,step:20,cost:0,next:'family-fire',hold:22,school:'fire',air:false,launch:false,slam:false,push:7,stun:325,linkTime:245,cue:'Ember Draw · Low Strike for Flame Cleave'},
 'flame-cleave':{name:'Flame Cleave',height:'low',damage:13,reach:46,wind:143,recover:280,step:18,cost:0,next:'low-strike',hold:32,school:'fire',air:false,launch:false,slam:false,push:8,stun:340,linkTime:225,cue:'Flame Cleave · High Kick to launch'},
 'tide-riposte':{name:'Tide Riposte',height:'low',damage:11,reach:42,wind:106,recover:265,step:16,cost:0,next:'family-water',hold:22,school:'water',air:false,launch:false,slam:false,push:6,stun:360,linkTime:270,cue:'Tide Riposte · High Strike for Undertow Lift'},
 'undertow-lift':{name:'Undertow Lift',height:'high',damage:14,reach:40,wind:117,recover:327,step:15,cost:0,next:'launch',hold:36,school:'water',air:false,launch:true,slam:false,push:9,stun:410,linkTime:285,cue:'Undertow Lift · airborne combo'},
 'gale-rush':{name:'Gale Rush',height:'high',damage:10,reach:51,wind:104,recover:220,step:16,cost:0,next:'family-air',hold:24,school:'air',air:true,launch:false,slam:false,push:7,stun:345,linkTime:265,cue:'Gale Rush · High Kick for Typhoon Drop / Low Kick for Crosswind'},
 'typhoon-drop':{name:'Typhoon Drop',height:'high',damage:19,reach:53,wind:132,recover:450,step:12,cost:0,next:null,hold:55,school:'air',air:true,launch:false,slam:true,push:14,stun:520,linkTime:0,cue:'Typhoon Drop · aerial finisher'},
 'spirit-clash':{name:'Spirit Clash',height:'any',damage:15,reach:44,wind:228,recover:390,step:16,cost:18,next:'family-spirit',hold:40,school:'summoner',air:false,launch:false,slam:false,push:5,stun:450,linkTime:315,cue:'Spirit Clash · High Strike for Astral Echo'},
 'astral-echo':{name:'Astral Echo',height:'high',damage:12,reach:44,wind:118,recover:300,step:15,cost:0,next:'launch',hold:36,school:'summoner',air:false,launch:true,slam:false,push:8,stun:415,linkTime:285,cue:'Astral Echo · airborne combo'}
} as const;
export type FamilyMove=keyof typeof familyMoves;
export type FamilyLink='family-fire'|'family-water'|'family-air'|'family-spirit';
export function isFamilyMove(value:string):value is FamilyMove{return Object.hasOwn(familyMoves,value);}
export function familyCanChain(link:string|null,action:string){
 return link==='family-fire'&&action==='low-strike'||link==='family-water'&&action==='quick'||link==='family-air'&&(action==='heavy'||action==='low-kick')||link==='family-spirit'&&action==='quick';
}
export function familyMoveFor(id:string,action:string,state:{link:string|null;ground:boolean;air:boolean;counter:boolean;crouch:boolean;axis:number;aura:number}):FamilyMove|null{
 const {link,ground,air,counter,crouch,axis,aura}=state;
 if(id==='element:fire'&&ground){
  if(link==='family-fire'&&action==='low-strike')return 'flame-cleave';
  if(!link&&!counter&&!crouch&&axis>.45&&action==='quick')return 'ember-draw';
 }
 if(id==='element:water'&&ground){
  if(link==='family-water'&&action==='quick')return 'undertow-lift';
  if(!link&&counter&&action==='low-strike')return 'tide-riposte';
 }
 if(id==='element:air'&&air){
  if(link==='launch'&&action==='quick')return 'gale-rush';
  if(link==='family-air'&&action==='heavy')return 'typhoon-drop';
 }
 if(id==='element:summoner'&&ground){
  if(link==='family-spirit'&&action==='quick')return 'astral-echo';
  if(!link&&!counter&&!crouch&&axis<-.45&&action==='heavy'&&aura>=familyMoves['spirit-clash'].cost)return 'spirit-clash';
 }
 return null;
}
export const familyRoute:Record<string,string>={
 'element:fire':'Signature: forward + High Strike → Low Strike → High Kick',
 'element:water':'Signature: Perfect Guard → Low Strike → High Strike',
 'element:air':'Signature: launch → High Strike → High Kick (or Low Kick)',
 'element:summoner':'Signature: back + High Kick (18 Aura) → High Strike'
};
// Body joints: hip, chest, left knee/foot, right knee/foot, left elbow/hand,
// right elbow/hand. Each pair of frames is independently choreographed.
type Pt=readonly [number,number];type Rig=readonly [Pt,Pt,Pt,Pt,Pt,Pt,Pt,Pt,Pt,Pt];
export const familyRigs:readonly [FamilyMove,Rig,Rig,number][]=[
 ['ember-draw',[[-8,-12],[-7,-26],[-13,-7],[-20,0],[7,-8],[13,0],[-12,-21],[-18,-27],[-2,-22],[-6,-32]],[[8,-15],[17,-28],[-7,-8],[-20,0],[18,-9],[24,0],[18,-23],[32,-29],[15,-25],[27,-31]],210],
 ['flame-cleave',[[-9,-10],[-15,-21],[-13,-5],[-18,0],[7,-7],[14,0],[-13,-12],[-23,-15],[0,-17],[-2,-25]],[[4,-9],[9,-21],[-9,-4],[-17,0],[17,-8],[26,0],[18,-15],[34,-11],[12,-20],[28,-17]],232],
 ['tide-riposte',[[-13,-11],[-11,-24],[-17,-6],[-24,0],[9,-5],[14,0],[1,-20],[12,-22],[-6,-15],[2,-12]],[[2,-10],[10,-22],[-11,-6],[-19,0],[16,-5],[24,0],[15,-18],[32,-17],[4,-23],[18,-29]],220],
 ['undertow-lift',[[-4,-10],[-9,-22],[-10,-6],[-14,0],[7,-10],[4,-3],[-15,-20],[-24,-14],[2,-21],[8,-24]],[[4,-20],[10,-32],[-10,-15],[-17,-8],[16,-19],[24,-13],[18,-34],[29,-47],[-1,-25],[-8,-37]],278],
 ['gale-rush',[[-2,-19],[-8,-32],[-15,-12],[-21,-11],[8,-16],[16,-13],[-13,-32],[-24,-35],[0,-23],[10,-18]],[[8,-19],[18,-31],[-9,-13],[-22,-11],[18,-12],[25,-8],[22,-32],[37,-29],[15,-29],[32,-24]],205],
 ['typhoon-drop',[[0,-16],[-10,-31],[-15,-20],[-21,-18],[5,-20],[10,-25],[-16,-28],[-24,-24],[3,-31],[2,-39]],[[8,-17],[16,-31],[-10,-10],[-19,-4],[18,-12],[30,10],[-3,-26],[-15,-31],[16,-29],[29,-32]],355],
 ['spirit-clash',[[-12,-16],[-18,-29],[-18,-8],[-24,0],[5,-7],[10,0],[-20,-24],[-30,-32],[-8,-22],[-17,-33]],[[7,-14],[16,-25],[-8,-8],[-19,0],[19,-10],[26,0],[17,-21],[34,-18],[20,-25],[35,-29]],300],
 ['astral-echo',[[-5,-8],[-11,-22],[-9,-6],[-15,0],[9,-7],[14,0],[-14,-19],[-22,-11],[-5,-23],[-13,-9]],[[7,-19],[14,-32],[-11,-12],[-17,-6],[17,-17],[27,-11],[19,-30],[34,-46],[14,-31],[29,-38]],265],
];
