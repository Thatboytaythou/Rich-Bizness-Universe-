export const styles={
  balanced:{label:'Moon Blade',detail:'Balanced reach and recovery. Havoc: Perfect Guard → High Strike for Crescent Reversal',speed:110,dash:36,jump:188,reach:1,wind:1,recover:1},
  flash:{label:'Flash Fist',detail:'Fast and short range. High Strike → Low Kick: Slip Cut',speed:138,dash:45,jump:205,reach:.78,wind:.85,recover:.86},
  sentinel:{label:'Iron Orbit',detail:'Long reach and slow startup. Forward + High Kick: Iron Break (30 Aura)',speed:89,dash:28,jump:172,reach:1.24,wind:1.22,recover:1.18},
  comet:{label:'Comet Step',detail:'High jumps and long dashes. Havoc: Comet Rise and Comet Crash',speed:113,dash:54,jump:238,reach:.94,wind:1.04,recover:1.17}
} as const;
export type Style=keyof typeof styles;
export const forms=['aura edge','pulse gloves','orbit staff','bare hands'] as const;
export const palettes={
 mint:['#82eaca','#255b61'],ember:['#ffb28f','#8c4a65'],violet:['#d8aeff','#5a4a90'],gold:['#ffe39b','#83602a'],
 ice:['#b2e8ff','#32678d'],rose:['#ffb6df','#814169'],shadow:['#dedced','#34364c'],lime:['#c5f28c','#4b762d']
} as const;
export type Palette=keyof typeof palettes;
export const appearances=['original','rival','style:flash','style:iron','style:comet','element:earth','element:water','element:air','element:fire','element:light','element:dark','element:necromancer','element:summoner'] as const;
export type Appearance=typeof appearances[number];
export const skinTones={porcelain:'#f3cbaa',warm:'#dfa47e',bronze:'#c08b65',amber:'#a96c49',umber:'#89563f',deep:'#654330'} as const;
export type SkinTone=keyof typeof skinTones;
export type FighterProfile={id:string;name:string;style:Style;palette:Palette;form:typeof forms[number];appearance?:Appearance;skinTone?:SkinTone};
export type TrialPerk='none'|'burst'|'flight'|'focus';
export const starter:FighterProfile={id:'original',name:'Rich Ninja',style:'balanced',palette:'mint',form:'aura edge'};
export const challenger:FighterProfile={id:'rival',name:'Shadow Rival',style:'balanced',palette:'ember',form:'pulse gloves'};
// Preset IDs are outside the custom fighter ID grammar, so saved fighters cannot collide.
export const stylePresets:readonly FighterProfile[]=[
 {id:'style:flash',name:'Flash Fist',style:'flash',palette:'ice',form:'pulse gloves'},
 {id:'style:iron',name:'Iron Orbit',style:'sentinel',palette:'gold',form:'orbit staff'},
 {id:'style:comet',name:'Comet Step',style:'comet',palette:'violet',form:'aura edge'},
];
export const elementalPresets:readonly FighterProfile[]=[
 {id:'element:earth',name:'Terra Vanguard',style:'sentinel',palette:'gold',form:'orbit staff'},
 {id:'element:water',name:'Jadah',style:'balanced',palette:'ice',form:'aura edge'},
 {id:'element:air',name:'Avia',style:'comet',palette:'mint',form:'pulse gloves'},
 {id:'element:fire',name:'Ashton',style:'flash',palette:'ember',form:'aura edge'},
 {id:'element:light',name:'Dawn Sentinel',style:'balanced',palette:'gold',form:'aura edge'},
 {id:'element:dark',name:'Void Specter',style:'flash',palette:'shadow',form:'pulse gloves'},
 {id:'element:necromancer',name:'Grave Warden',style:'sentinel',palette:'lime',form:'orbit staff'},
 {id:'element:summoner',name:'Reagan',style:'comet',palette:'rose',form:'orbit staff'},
];
// Family dedication: the four existing elemental personas retain their canonical
// IDs, gear and style, so local saves, account builds and private match picks keep
// resolving. A copied wardrobe or custom fighter is not a family persona.
export const familyFighterRoles={
 'element:water':'Sister',
 'element:air':'Sister',
 'element:summoner':'Sister',
 'element:fire':'Brother',
} as const;
export function familyFighterRole(id:string):'Sister'|'Brother'|undefined{
 return Object.hasOwn(familyFighterRoles,id)?familyFighterRoles[id as keyof typeof familyFighterRoles]:undefined;
}
const KEY='rb-samurai-pixel-roster-v1',MAX=96;
export function safeFighter(value:unknown):FighterProfile|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<FighterProfile>;
 if(typeof v.id!=='string'||!/^[a-z0-9-]{1,70}$/i.test(v.id)||v.id===starter.id||v.id===challenger.id)return null;
 if(typeof v.name!=='string'||typeof v.style!=='string'||!Object.hasOwn(styles,v.style)||typeof v.palette!=='string'||!Object.hasOwn(palettes,v.palette)||!v.form||!forms.includes(v.form))return null;
 const name=v.name.replace(/[\u0000-\u001f\u007f-\u009f]/g,'').trim().slice(0,24);
 return name?{id:v.id,name,style:v.style,palette:v.palette,form:v.form,
  ...(v.appearance&&appearances.includes(v.appearance)?{appearance:v.appearance}:{}),
  ...(v.skinTone&&Object.hasOwn(skinTones,v.skinTone)?{skinTone:v.skinTone}:{})}:null;
}
export function readRoster():FighterProfile[]{
 try{
  const parsed=JSON.parse(localStorage.getItem(KEY)??'[]');
  if(!Array.isArray(parsed))return [];
  const ids=new Set<string>(),result:FighterProfile[]=[];
  for(const value of parsed.slice(0,MAX)){const f=safeFighter(value);if(f&&!ids.has(f.id)){ids.add(f.id);result.push(f)}}
  return result;
 }catch{return []}
}
export function writeRoster(entries:FighterProfile[]){
 if(entries.length>MAX)return false;
 try{localStorage.setItem(KEY,JSON.stringify(entries));return true;}catch{return false}
}
export function saveFighter(entries:FighterProfile[],value:unknown):FighterProfile[]|null{
 const fighter=safeFighter(value);if(!fighter)return null;
 const before=entries.filter(f=>f.id!==fighter.id);
 if(before.length>=MAX)return null;
 return [...before,fighter];
}
