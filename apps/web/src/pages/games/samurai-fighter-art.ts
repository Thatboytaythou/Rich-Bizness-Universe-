import {familyFighterRole,type FighterProfile,type Style} from './samurai-pixel-roster.ts';
export type HeadDesign='mask'|'hood'|'visor'|'horn'|'crest'|'helm'|'wave'|'wing'|'flame'|'sun'|'void'|'skull'|'astral';
export type ArmorDesign='ninja'|'coat'|'lightweight'|'plated'|'runner'|'stone'|'tide'|'storm'|'inferno'|'dawn'|'shadow'|'bone'|'spirit';
export type FighterIdentity={head:HeadDesign;armor:ArmorDesign;skin:string;hair:string;accent:string;cloth:number;width:number;stance:Style;title:string};
const art=(head:HeadDesign,armor:ArmorDesign,skin:string,hair:string,accent:string,cloth:number,width:number,stance:Style,title:string):FighterIdentity=>({head,armor,skin,hair,accent,cloth,width,stance,title});
// Original silhouettes, not recolors: all canonical IDs are cosmetic, with the
// same hit boxes and combat style as before. Custom names never affect art.
export const fighterIdentities:Record<string,FighterIdentity>={
 original:art('mask','ninja','#d69a74','#253043','#e0c079',6,0,'balanced','Moon-cut mask · layered forest armor'),
 rival:art('hood','coat','#aa7054','#201b36','#e2a2a2',12,0,'balanced','Shadow hood · split dusk coat'),
 'style:flash':art('visor','lightweight','#b77e5a','#21375b','#d7f4ff',2,-1,'flash','Glowing visor · precision gauntlets'),
 'style:iron':art('horn','plated','#e2af83','#3a2c2b','#ffe6ae',4,3,'sentinel','Crescent horns · heavy orbit plate'),
 'style:comet':art('crest','runner','#d3a97e','#43336c','#e5ceff',12,-1,'comet','Crested hair · long comet sash'),
 'element:earth':art('helm','stone','#97634b','#4d3832','#f3d078',3,3,'sentinel','Rock-crown helm · carved stone mantle'),
 'element:water':art('wave','tide','#b98269','#193b5b','#7be7ff',12,0,'balanced','Wave-cut hair · split wave-panel tide coat'),
 'element:air':art('wing','storm','#e3b38b','#3c7775','#e4fff7',15,-1,'comet','Feathered crest · twin independently animated wind ribbons'),
 'element:fire':art('flame','inferno','#c58462','#692f37','#fff098',6,0,'flash','Flame crest · ember shoulder plates and split flame tails'),
 'element:light':art('sun','dawn','#e0b897','#6a5527','#fff8c4',8,1,'balanced','Solar circlet · radiant ceremonial cuirass'),
 'element:dark':art('void','shadow','#9b735c','#27283b','#beb5ff',13,-1,'flash','Void veil · torn midnight mantle'),
 'element:necromancer':art('skull','bone','#ad9674','#44513e','#d9f5b6',7,2,'sentinel','Bone mask · ribbed grave armor'),
 'element:summoner':art('astral','spirit','#d8a48b','#594267','#ffd3f0',14,0,'comet','Astral headdress · spirit-bead belt and astral twin tabard'),
};
const customByStyle:Record<Style,FighterIdentity>={
 balanced:fighterIdentities.original!,flash:fighterIdentities['style:flash']!,sentinel:fighterIdentities['style:iron']!,comet:fighterIdentities['style:comet']!,
};
const familyArt:Record<string,FighterIdentity>={};
for(const [id,identity] of Object.entries(fighterIdentities)){
 const role=familyFighterRole(id);
 if(role)familyArt[id]={...identity,title:role+' · '+identity.title};
}
export function fighterArt(profile:FighterProfile|undefined,index=0):FighterIdentity{
 return profile?familyArt[profile.id]??fighterIdentities[profile.appearance??profile.id]??customByStyle[profile.style]:index===0?fighterIdentities.original!:fighterIdentities.rival!;
}
