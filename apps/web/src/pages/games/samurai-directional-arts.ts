// Neutral stance commands share the existing inputs and deterministic host simulation.
// They never replace a confirmed combo, an elemental finisher, or a signature counter.
export const directionalArts={
 'dragon-upper':{name:'Dragon Upper',height:'high',damage:10,reach:32,wind:126,recover:335,step:13,impact:'uppercut',hold:32},
 'cyclone-heel':{name:'Cyclone Heel',height:'high',damage:16,reach:42,wind:202,recover:455,step:15,impact:'heel',hold:46},
 'fade-palm':{name:'Fade Palm',height:'low',damage:9,reach:39,wind:120,recover:235,step:-8,impact:'fade',hold:22},
} as const;
export type DirectionalArt=keyof typeof directionalArts;
export type DirectionalImpact=typeof directionalArts[DirectionalArt]['impact'];
export function isDirectionalArt(value:string):value is DirectionalArt{return Object.hasOwn(directionalArts,value);}
export function directionalArt(kind:string,crouch:boolean,relativeAxis:number):DirectionalArt|null{
 if(crouch&&kind==='quick')return 'dragon-upper';
 if(crouch&&kind==='heavy')return 'cyclone-heel';
 if(!crouch&&relativeAxis<-.45&&kind==='low-strike')return 'fade-palm';
 return null;
}
