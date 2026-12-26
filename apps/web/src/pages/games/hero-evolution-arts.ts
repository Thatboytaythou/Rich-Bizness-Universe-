import type {Element,Species,EvolutionPath} from './hero-evolution-engine';
export type ArtEffect='burn'|'heal'|'shield'|'evade'|'cleanse'|'drain'|'stagger'|'echo'|'mark';
export type EvolutionArt={name:string;tier:1|2|3;cost:number;power:number;effects:readonly ArtEffect[];pierce:boolean;priority:number;description:string};
const schools:Record<Element,readonly [readonly [string,string,string],readonly [readonly ArtEffect[],readonly ArtEffect[],readonly ArtEffect[]]]>={
 fire:[['Scorch Crown','Inferno Circuit','Solar Cataclysm'],[['burn'],['burn','mark'],['burn','mark','drain']]],
 water:[['Tidal Renewal','Ocean Aegis','Abyssal Genesis'],[['heal'],['heal','shield'],['heal','shield','drain']]],
 earth:[['Stone Citadel','Seismic Rupture','Worldbreaker'],[['shield'],['shield','stagger'],['shield','stagger','mark']]],
 air:[['Gale Phantom','Tempest Vortex','Skyfall Dominion'],[['evade'],['evade','mark'],['evade','mark','stagger']]],
 light:[['Radiance','Celestial Hymn','Dawn Requiem'],[['cleanse'],['cleanse','heal'],['cleanse','heal','shield']]],
 dark:[['Umbral Drain','Nightfall Seal','Eclipse Collapse'],[['drain'],['drain','mark'],['drain','mark','burn']]],
 volt:[['Static Cage','Thunder Cascade','Ion Apocalypse'],[['stagger'],['stagger','mark'],['stagger','mark','burn']]],
 spirit:[['Echo Pact','Astral Host','Cosmic Legion'],[['echo'],['echo','heal'],['echo','heal','shield']]]
};
const words:Record<ArtEffect,string>={burn:'burns for 2 turns',heal:'restores health',shield:'adds shield',evade:'evades part of the next hit',cleanse:'clears debuffs',drain:'drains health',stagger:'staggers the rival',echo:'summons an astral echo',mark:'marks the rival'};
const guardianArts:Record<string,readonly [string,string,string]>={'pyre-drake':['Magma Fortress','Volcanic Sovereign','Ember Rampart'],'aqua-wyvern':['Pearl Bastion','Abyssal Citadel','Tidal Bulwark'],'dune-fang':['Geode Sentinel','Desert Aegis','Amber Rampart']};
export function artFor(s:Species,tier:1|2|3,path?:EvolutionPath):EvolutionArt{
 if(path==='guardian'&&tier>=2&&guardianArts[s.id]){const effects:ArtEffect[]=tier===2?['shield','cleanse']:['shield','heal','cleanse'];return {name:s.signature+' · '+guardianArts[s.id]![tier-2],tier,cost:3+tier,power:tier===2?34:43,effects,pierce:false,priority:2,description:effects.map(e=>words[e]).join(' • ')};}

 const [names,effects]=schools[s.element],list=effects[tier-1]!;
 return {name:s.signature+' · '+names[tier-1],tier,cost:3+tier,power:25+tier*8+(s.role==='striker'?5:s.role==='guardian'?-4:0),effects:list,pierce:tier>=2&&(s.element==='dark'||s.element==='air'),priority:s.role==='swift'&&tier>=2?2:1,description:list.map(e=>words[e]).join(' • ')};
}
export const STATUS_LABELS:Record<string,string>={burn:'BURN',mark:'MARKED',evade:'EVADE',echo:'ECHO'};
export type TechniqueSlot=1|2|3|4;
export type ElementTechnique={slot:TechniqueSlot;name:string;shortName:string;stage:0|1|2;cost:number;power:number;effects:readonly ArtEffect[];pierce:boolean;priority:number;description:string};
const techniqueSchools:Record<Element,readonly [string,ArtEffect,string,ArtEffect,string,ArtEffect,string,ArtEffect]> = {
 fire:['Ember Rush','mark','Flame Fang','burn','Wildfire Spiral','burn','Phoenix Descent','drain'],
 water:['Torrent Lash','mark','Healing Current','heal','Tidal Prison','stagger','Leviathan Surge','shield'],
 earth:['Quake Jab','stagger','Granite Skin','shield','Crystal Lance','mark','Titan Avalanche','shield'],
 air:['Wind Cutter','mark','Slipstream','evade','Cyclone Lift','stagger','Hurricane Dive','evade'],
 light:['Halo Strike','mark','Purifying Ray','cleanse','Prismatic Lance','heal','Sunburst Ascension','shield'],
 dark:['Shadow Fang','drain','Void Brand','mark','Night Reaver','stagger','Blackstar Rift','burn'],
 volt:['Spark Jab','mark','Static Net','stagger','Lightning Chain','burn','Thunderfall','stagger'],
 spirit:['Soul Pulse','mark','Wisp Call','echo','Astral Needle','drain','Spectral Legion','echo']
};
export const TECHNIQUE_SLOTS=[1,2,3,4] as const;
export function techniqueFor(s:Species,slot:TechniqueSlot,path?:EvolutionPath):ElementTechnique{
 if(path==='guardian'&&slot===4&&guardianArts[s.id]){const shortName=guardianArts[s.id]![2];return {slot,name:s.name+' · '+shortName,shortName,stage:2,cost:4,power:29,effects:['shield','cleanse'],pierce:false,priority:2,description:'adds shield • clears debuffs'};}

 const school=techniqueSchools[s.element],i=(slot-1)*2,shortName=school[i] as string,effect=school[i+1] as ArtEffect;
 const stage=slot<=2?0:slot===3?1:2,cost=slot===1?1:slot===2?2:slot===3?3:4;
 // Fast opening attack, utility counter, advanced strike, and an evolved specialty.
 const power=[12,17,29,37][slot-1]!+(s.role==='striker'?3:s.role==='guardian'?-2:0);
 const effects:ArtEffect[]=slot===4?[effect,school[3]]:[effect];
 const pierce=slot>=3&&(s.role==='swift'||s.element==='dark');
 return {slot,name:s.name+' · '+shortName,shortName,stage,cost,power,effects,pierce,priority:slot===1?2:slot===2&&s.role==='guardian'?3:1,description:[...new Set(effects)].map(e=>words[e]).join(' • ')+(pierce?' • pierces shield':'')};
}
export function moveCount(stage:number){return [4,6,8,9,12][Math.max(0,Math.min(4,Math.floor(stage)))]!;}
