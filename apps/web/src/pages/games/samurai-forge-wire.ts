import {appearances,styles,palettes,forms,skinTones,starter,challenger,stylePresets,elementalPresets,type FighterProfile,type Appearance,type Style,type Palette,type SkinTone} from './samurai-pixel-roster.ts';
// A compact, canonical appearance recipe, not a local profile ID or name.
// No arbitrary stat values, user records or strings travel over the match channel.
const styleKeys=['balanced','flash','sentinel','comet'] as const satisfies readonly Style[];
const colorKeys=['mint','ember','violet','gold','ice','rose','shadow','lime'] as const satisfies readonly Palette[];
const skinKeys=['','porcelain','warm','bronze','amber','umber','deep'] as const;
const defaultAppearance:Record<Style,Appearance>={balanced:'original',flash:'style:flash',sentinel:'style:iron',comet:'style:comet'};
const canonical=[starter,challenger,...stylePresets,...elementalPresets];
export type ForgeWireId=`forge:${string}`;
export const FORGE_VARIATIONS=appearances.length*styleKeys.length*colorKeys.length*forms.length*skinKeys.length;
export function forgeWireId(profile:FighterProfile):ForgeWireId|null{
 const a=appearances.indexOf(profile.appearance??(appearances.includes(profile.id as Appearance)?profile.id as Appearance:defaultAppearance[profile.style])),s=styleKeys.indexOf(profile.style),c=colorKeys.indexOf(profile.palette),g=forms.indexOf(profile.form),t=skinKeys.indexOf(profile.skinTone??'');
 if([a,s,c,g,t].some(i=>i<0)||!Object.hasOwn(styles,profile.style)||!Object.hasOwn(palettes,profile.palette)||profile.skinTone&&!Object.hasOwn(skinTones,profile.skinTone))return null;
 const n=((((a*styleKeys.length+s)*colorKeys.length+c)*forms.length+g)*skinKeys.length+t);
 return `forge:${n.toString(36)}`;
}
export function isForgeWireId(value:unknown):value is ForgeWireId{
 if(typeof value!=='string'||!/^forge:(?:0|[1-9a-z][0-9a-z]{0,2})$/.test(value))return false;
 const digits=value.slice(6),n=Number.parseInt(digits,36);
 return Number.isInteger(n)&&n>=0&&n<FORGE_VARIATIONS&&n.toString(36)===digits;
}
export function forgeWireProfile(value:unknown):FighterProfile|null{
 if(!isForgeWireId(value))return null;
 let n=Number.parseInt(value.slice(6),36);
 const t=skinKeys[n%skinKeys.length]!;n=Math.floor(n/skinKeys.length);
 const form=forms[n%forms.length]!;n=Math.floor(n/forms.length);
 const palette=colorKeys[n%colorKeys.length]!;n=Math.floor(n/colorKeys.length);
 const style=styleKeys[n%styleKeys.length]!;n=Math.floor(n/styleKeys.length);
 const appearance=appearances[n]!;
 const base=canonical.find(f=>f.id===appearance)!;
 return {id:value,name:'Forge · '+base.name,appearance,style,palette,form,...(t?{skinTone:t as SkinTone}:{})};
}
