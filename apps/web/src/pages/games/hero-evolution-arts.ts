import type {Element,Species} from './hero-evolution-engine';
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
export function artFor(s:Species,tier:1|2|3):EvolutionArt{
 const [names,effects]=schools[s.element],list=effects[tier-1]!;
 return {name:s.signature+' · '+names[tier-1],tier,cost:3+tier,power:25+tier*8+(s.role==='striker'?5:s.role==='guardian'?-4:0),effects:list,pierce:tier>=2&&(s.element==='dark'||s.element==='air'),priority:s.role==='swift'&&tier>=2?2:1,description:list.map(e=>words[e]).join(' • ')};
}
export const STATUS_LABELS:Record<string,string>={burn:'BURN',mark:'MARKED',evade:'EVADE',echo:'ECHO'};
