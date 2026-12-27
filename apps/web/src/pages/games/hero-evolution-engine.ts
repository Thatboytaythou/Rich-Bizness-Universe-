import {artFor,techniqueFor,type TechniqueSlot} from './hero-evolution-arts';
export type Element='fire'|'water'|'earth'|'air'|'light'|'dark'|'volt'|'spirit';
export type Role='striker'|'guardian'|'mystic'|'swift';
export type Shape='knight'|'mage'|'rogue'|'mech'|'winged'|'warden'|'dragon'|'wolf'|'golem'|'serpent'|'insect'|'leviathan';
type Signature='blast'|'pierce'|'barrier'|'renew'|'drain'|'stagger';
export type Species={id:string;name:string;kind:'Hero'|'Monster';shape:Shape;element:Element;role:Role;signature:string;technique:Signature;hp:number;attack:number;defense:number;speed:number;variant:number};
const names:readonly (readonly [Shape,readonly (readonly [string,Element,Role,string,Signature])[]])[]=[
 ['knight',[
  ['Gold Sentinel','light','guardian','Solar Dominion','barrier'],['Iron Vesper','earth','guardian','Iron Bastion','barrier'],['Cinder Marshal','fire','striker','Crown of Embers','blast'],['Azure Oath','water','mystic','Tidal Covenant','renew'],['Dusk Paladin','dark','striker','Night Verdict','pierce']]],
 ['mage',[
  ['Storm Heir','volt','swift','Skybreaker Nova','stagger'],['Lumen Scribe','light','mystic','Astral Script','renew'],['Mire Oracle','earth','mystic','Root Covenant','drain'],['Coral Seer','water','guardian','Abyssal Mirror','barrier'],['Ash Prophet','fire','striker','Ember Constellation','blast']]],
 ['rogue',[
  ['Smoke Wraith','dark','swift','Phantom Ruin','drain'],['Wind Needle','air','swift','Gale Needle','pierce'],['Quartz Fox','earth','swift','Crystal Feint','stagger'],['Neon Shade','volt','striker','Pulse Sever','pierce'],['Moon Veil','spirit','mystic','Dream Thread','renew']]],
 ['mech',[
  ['Void Tyrant','dark','guardian','Black Crown Collapse','stagger'],['Helio Circuit','light','striker','Photon Rail','pierce'],['Rust Titan','earth','guardian','Magnetic Bulwark','barrier'],['Plasma Pilot','volt','swift','Ion Cascade','blast'],['Glacier Core','water','mystic','Cryo Repair','renew']]],
 ['winged',[
  ['Aether Valkyr','air','swift','Cloud Talon','stagger'],['Dawn Herald','light','mystic','Morning Chorus','renew'],['Inferno Harrier','fire','striker','Phoenix Wake','blast'],['Spectral Courier','spirit','swift','Ether Crossing','pierce'],['Tempest Regent','volt','guardian','Storm Shield','barrier']]],
 ['warden',[
  ['Verdant Keeper','earth','guardian','Living Citadel','barrier'],['Marrow Sage','spirit','mystic','Soul Harvest','drain'],['Tide Guardian','water','guardian','Ocean Rampart','barrier'],['Gloom Shepherd','dark','mystic','Hollow Pact','drain'],['Blaze Anchor','fire','striker','Molten Anchor','stagger']]],
 ['dragon',[
  ['Pyre Drake','fire','striker','Magma Breath','blast'],['Aqua Wyvern','water','swift','Rip Current','pierce'],['Zephyr Horn','air','swift','Cyclone Spire','stagger'],['Ivory Wyrm','light','guardian','Radiant Scale','barrier'],['Grave Drake','dark','mystic','Nether Breath','drain']]],
 ['wolf',[
  ['Dune Fang','earth','swift','Sand Rend','pierce'],['Frost Prowler','water','guardian','Frost Mantle','barrier'],['Spark Jackal','volt','swift','Flash Howl','stagger'],['Spirit Hound','spirit','mystic','Wisp Rescue','renew'],['Coal Stalker','fire','striker','Scorch Pounce','blast']]],
 ['golem',[
  ['Basalt Bastion','earth','guardian','Stone Sanctuary','barrier'],['Prism Colossus','light','striker','Prism Hammer','pierce'],['Cobalt Construct','volt','guardian','Static Fortress','barrier'],['Vapor Monolith','air','mystic','Mist Mend','renew'],['Obsidian Idol','dark','striker','Crater Break','stagger']]],
 ['serpent',[
  ['Riptide Coil','water','striker','Tsunami Lash','blast'],['Thorn Naga','earth','mystic','Briar Bind','drain'],['Solar Seraph','light','swift','Halo Whip','pierce'],['Umbra Coil','dark','swift','Shadow Snare','stagger'],['Spectral Asp','spirit','mystic','Anima Tether','drain']]],
 ['insect',[
  ['Amber Mantis','fire','swift','Cinder Blade','pierce'],['Jade Beetle','earth','guardian','Carapace Wall','barrier'],['Storm Wasp','volt','swift','Voltage Sting','stagger'],['Pearl Moth','light','mystic','Luminous Dust','renew'],['Gale Scarab','air','striker','Wind Shear','blast']]],
 ['leviathan',[
  ['Nacre Leviathan','water','guardian','Pearl Abyss','barrier'],['Nimbus Ray','air','swift','Stratosphere Dive','pierce'],['Ember Kraken','fire','striker','Lava Tendrils','blast'],['Void Nautilus','dark','mystic','Blackwater Sip','drain'],['Astral Whale','spirit','mystic','Cosmos Song','renew']]]
];
const roleStats:Record<Role,readonly [number,number,number,number]>={striker:[100,28,12,13],guardian:[138,20,22,8],mystic:[112,22,15,11],swift:[94,25,11,18]};
export const ROSTER:readonly Species[]=Object.freeze(names.flatMap(([shape,list],family)=>list.map(([name,element,role,signature,technique],variant)=>{
 const [hp,attack,defense,speed]=roleStats[role];return Object.freeze({id:name.toLowerCase().replace(/ /g,'-'),name,kind:family<6?'Hero':'Monster',shape,element,role,signature,technique,hp:hp+variant*3,attack:attack+(family+variant)%4,defense:defense+(variant*2+family)%5,speed:speed+(family+variant)%3,variant});
})));
export const STAGES=['Rookie','Champion','Ultimate','Mega','Mastery Mega'] as const;
export const THRESHOLDS=[0,17,36,64,90] as const;
export const ELEMENTS:readonly Element[]=['fire','water','earth','air','light','dark','volt','spirit'];
const strong:Record<Element,Element>={fire:'earth',earth:'volt',volt:'water',water:'fire',air:'spirit',spirit:'dark',dark:'light',light:'air'};
export function advantage(a:Element,b:Element){return strong[a]===b?1.35:strong[b]===a?.78:1;}
export function stageFor(xp:number){return xp>=90?4:xp>=64?3:xp>=36?2:xp>=17?1:0;}
export const legacyStageFor=(xp:number)=>xp>=15?3:xp>=8?2:xp>=3?1:0;
// One-time exact monotone translation of each previous form into its new
// band. Existing forms never regress; all new training uses one XP per level.
export function legacyCurveXP(xp:number){return Math.min(100000,xp>=90?xp:xp>=15?Math.min(89,xp+49):xp>=8?36+(xp-8)*4:xp>=3?17+Math.floor((xp-3)*19/5):xp*6);}
export function upgradeLevelCurve(p:Progress):Progress{
 if(p.levelCurve===2)return p;
 return {...p,levelCurve:2,xp:Object.fromEntries(Object.entries(p.xp).map(([id,xp])=>[id,legacyCurveXP(xp)]))};
}
export const species=(id:string)=>ROSTER.find(s=>s.id===id);
export const STARTERS=['gold-sentinel','storm-heir','pyre-drake'] as const;
export const MONSTER_STARTERS=['pyre-drake','aqua-wyvern','dune-fang'] as const;
export type EvolutionPath='guardian';
export type Progress={version:1;levelCurve?:2;xp:Record<string,number>;party:string[];wins:number;zone:number;cards:string[];deck:string[];questAwards:number[];paths?:Record<string,EvolutionPath>};
export const creatureLevel=(xp:number)=>1+Math.max(0,Math.min(99,Math.floor(xp)));
export const evolutionPath=(p:Progress,id:string)=>p.paths?.[id];
export function canAwaken(p:Progress,id:string){return MONSTER_STARTERS.some(s=>s===id)&&Object.hasOwn(p.xp,id)&&(p.levelCurve===2?stageFor(p.xp[id]!):legacyStageFor(p.xp[id]!))>=2&&!evolutionPath(p,id);}
export function awakenGuardian(p:Progress,id:string):Progress{if(!canAwaken(p,id))return p;return {...p,paths:{...p.paths,[id]:'guardian'}};}

export const CARDS=[
 {id:'arc',name:'Arc Burst',cost:2,kind:'attack',value:25,desc:'A second attack with elemental affinity.'},
 {id:'aegis',name:'Aegis',cost:2,kind:'guard',value:22,desc:'Guard and grant a shield.'},
 {id:'mend',name:'Renew',cost:2,kind:'heal',value:28,desc:'Restore health before the rival acts.'},
 {id:'rupture',name:'Rupture',cost:3,kind:'pierce',value:34,desc:'Pierce shields with a focused strike.'},
 {id:'drain',name:'Life Thread',cost:3,kind:'drain',value:28,desc:'Steal health from the rival.'},
 {id:'rush',name:'Flash-Step',cost:2,kind:'swift',value:23,desc:'Priority attack before the rival.'},
 {id:'ward',name:'Star Ward',cost:3,kind:'guard',value:44,desc:'A stronger barrier, then guard.'},
 {id:'nova',name:'Celestial Nova',cost:4,kind:'attack',value:48,desc:'A mighty elemental strike.'}
] as const;
export const starterProgress=():Progress=>({version:1,levelCurve:2,xp:Object.fromEntries(STARTERS.map(id=>[id,0])),party:[...STARTERS],wins:0,zone:0,cards:['arc','aegis','mend','rupture'],deck:['arc','aegis','mend','rupture'],questAwards:[]});
export function chooseStarter(id:string):Progress{
 if(!MONSTER_STARTERS.some(x=>x===id))throw Error('Invalid Rookie starter');
 return {...starterProgress(),xp:{[id]:0},party:[id]};
}
const bounded=(value:unknown,max:number)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(max,Math.floor(value))):0;
export function readProgress(raw:unknown):Progress{
 const empty=starterProgress();if(!raw||typeof raw!=='object'||(raw as Progress).version!==1)return empty;
 const src=raw as Partial<Progress>,curve=src.levelCurve===2,xp:Record<string,number>={};
 if(src.xp&&typeof src.xp==='object')for(const s of ROSTER){if(Object.prototype.hasOwnProperty.call(src.xp,s.id))xp[s.id]=bounded(src.xp[s.id],100000);}
 const party=Array.isArray(src.party)?[...new Set(src.party.filter(id=>typeof id==='string'&&Object.hasOwn(xp,id)))].slice(0,3):[];
 if(!party.length){const first=Object.keys(xp)[0];if(first)party.push(first);else return empty;}
 const wins=bounded(src.wins,100000),zone=bounded(src.zone,19),cards=CARDS.slice(0,Math.min(CARDS.length,4+Math.floor(wins/2))).map(c=>c.id);
 const deck=Array.isArray(src.deck)?[...new Set(src.deck.filter(id=>cards.includes(id as typeof cards[number])))].slice(0,5):[];
 for(const c of cards)if(deck.length<4&&!deck.includes(c))deck.push(c);
 const questAwards=Array.isArray(src.questAwards)?[...new Set(src.questAwards.filter(n=>Number.isInteger(n)&&n>=0&&n<=19))]:[];const paths:Record<string,EvolutionPath>={};if(src.paths&&typeof src.paths==='object')for(const id of MONSTER_STARTERS)if(src.paths[id]==='guardian'&&Object.hasOwn(xp,id)&&(curve?stageFor(xp[id]!):legacyStageFor(xp[id]!))>=2)paths[id]='guardian';
 return {version:1,...(curve?{levelCurve:2 as const}:{}),xp,party,wins,zone,cards,deck,questAwards,...(Object.keys(paths).length?{paths}:{})};
}
export type Unit={id:string;stage:number;hp:number;maxHp:number;attack:number;defense:number;speed:number;shield:number;guard:boolean;stagger:boolean;burn:number;mark:number;evade:number;echo:number;megaUsed:boolean;masterUsed?:number[];path?:EvolutionPath;level?:number};
export function makeUnit(id:string,stage:number):Unit{
 const s=species(id)??ROSTER[0]!,growth=Math.min(4,Math.max(0,Math.floor(stage)));
 const maxHp=s.hp+growth*32;
 return {id:s.id,stage:growth,hp:maxHp,maxHp,attack:s.attack+growth*8,defense:s.defense+growth*5,speed:s.speed+growth*2,shield:0,guard:false,stagger:false,burn:0,mark:0,evade:0,echo:0,megaUsed:false,...(growth===4?{masterUsed:[]}: {})};
}
// Small earned gains between transformations; base rival/online practice
// stats remain canonical. Guardian branches trade offense and speed for defense.
export function makePartnerUnit(p:Progress,id:string):Unit{
 const xp=p.levelCurve===2?(p.xp[id]??0):legacyCurveXP(p.xp[id]??0),stage=stageFor(xp),u=makeUnit(id,stage),growth=Math.min(Math.max(0,99-THRESHOLDS[stage]!),Math.max(0,Math.floor(xp-THRESHOLDS[stage]!)));
 u.level=creatureLevel(xp);u.maxHp+=growth;u.hp=u.maxHp;u.attack+=Math.min(6,Math.floor(growth/4));u.defense+=Math.min(4,Math.floor(growth/6));
 if(stage>=2&&evolutionPath(p,id)==='guardian'){u.path='guardian';u.maxHp+=stage===2?22:35;u.hp=u.maxHp;u.defense+=stage===2?9:14;u.attack-=stage===2?4:5;u.speed-=stage===2?2:3;}
 return u;
}
export type Command='strike'|'guard'|'signature'|'bind'|'art:1'|'art:2'|'art:3'|`move:${TechniqueSlot}`|`master:${1|2|3}`|`card:${string}`|`swap:${number}`;
// Post-Mega mastery is earned from the existing creature XP; no parallel
// currency or extra unlock flags. Mastery Mega adds three independent moves
// with their own focus costs and one-use gates, retaining the original nine.
export const MASTERY_XP=[90,94,99] as const;
export const MASTERY_COMMANDS=['master:1','master:2','master:3'] as const;
export type MasteryArt={tier:number;name:string;description:string;xp:number};
const masteryNames:Record<Role,readonly string[]>={
 striker:['Razor Edge','Rend Armor','Cataclysm Break'],
 guardian:['Iron Will','Citadel Guard','Immortal Aegis'],
 mystic:['Soul Renewal','Astral Pact','Celestial Rebirth'],
 swift:['Flash Impact','Phantom Step','Eclipse Rush']
};
const masteryDescriptions:Record<Role,readonly string[]>={
 striker:['+8 power and mark the rival','+13 power and pierce shields','+20 power, pierce shields and stagger'],
 guardian:['+18 shield, cleanse burn and mark','+30 shield and cleanse','+48 shield, cleanse and recover 20 HP'],
 mystic:['Recover +16 HP and drain','Recover +24 HP, drain and summon 2 echo turns','Recover +35 HP, drain and summon 3 echo turns'],
 swift:['Priority attack and evade next hit','Higher priority, evade and stagger','Highest priority, evade and +12 power']
};
export const masteryRole=(id:string,path?:EvolutionPath):Role|undefined=>path==='guardian'?'guardian':species(id)?.role;
export function masteryArts(id:string,path?:EvolutionPath):MasteryArt[]{
 const role=masteryRole(id,path);if(!role)return [];
 return MASTERY_XP.map((threshold,i)=>({tier:i+1,name:masteryNames[role][i]!,description:masteryDescriptions[role][i]!,xp:threshold}));
}
export function masteryFor(u:Unit,cmd:Command):MasteryArt|undefined{
 // Normalized online units and ordinary rivals have no campaign level.
 const idx=MASTERY_COMMANDS.indexOf(cmd as typeof MASTERY_COMMANDS[number]);if(idx<0||u.stage!==4||!u.level)return undefined;
 const art=masteryArts(u.id,u.path)[idx];return art&&u.level-1>=art.xp?art:undefined;
}
export type Outcome='playing'|'won'|'lost';
// Read-only action snapshots drive the battle presentation in the same order the rules resolve.
// Not persisted, used to grant rewards, or considered a second source of combat truth.
export type VisualSnapshot={ally:Unit;rival:Unit;focus:number};
export type VisualBeat={actor:'ally'|'rival';command:Command|'burn-tick'|'echo-tick'|'field-tick';before:VisualSnapshot;after:VisualSnapshot;skipped:boolean;messages:string[]};
const visualSnapshot=(b:Battle):VisualSnapshot=>({ally:{...b.ally[b.active]!},rival:{...b.rival[b.enemy]!},focus:b.focus});
export type RealmRule='sunward'|'tidal'|'ember'|'verdant'|'astral';
export const REALM_RULES:Record<RealmRule,{name:string;hint:string;period:number}>={sunward:{name:'Sunward Forge',hint:'Every third turn, guarding fighters gain 12 shield.',period:3},tidal:{name:'Tidal Current',hint:'Every third turn, both active fighters gain 1 Focus.',period:3},ember:{name:'Ember Eruption',hint:'Every fourth turn, unguarded non-Fire fighters take 6 damage.',period:4},verdant:{name:'Verdant Bloom',hint:'Every third turn, both fighters heal 8 HP.',period:3},astral:{name:'Astral Convergence',hint:'Every fourth turn, both fighters gain 2 Focus and clear marks.',period:4}};
export type Battle={realmRule?:RealmRule;rivalRules?:1|2;lastRivalSwap?:number;ally:Unit[];rival:Unit[];active:number;enemy:number;focus:number;enemyFocus:number;turn:number;outcome:Outcome;zone:number;captured:string[];deck:string[];hand:string[];pile:string[];discard:string[];messages:string[];visualBeats?:VisualBeat[];effect:string;target:'ally'|'rival'|'none'};
export function createBattle(p:Progress,zone:number):Battle{
 const n=bounded(zone,19),start=n*3;const rivals=[0,1,2].map(i=>ROSTER[(start+i+3)%ROSTER.length]!);
 // Every species appears across the 20 missions; bosses evolve as the world opens.
 const tier=Math.min(3,Math.floor(n/6));
 return {rivalRules:2,ally:p.party.map(id=>makePartnerUnit(p,id)),rival:rivals.slice(0,Math.max(1,p.party.length)).map(s=>{const u=makeUnit(s.id,tier),scale=Math.min(1,(p.party.length===1?.62:.78)+n*.037);u.maxHp=Math.round(u.maxHp*scale);u.hp=u.maxHp;u.attack=Math.round(u.attack*scale);return u;}),active:0,enemy:0,focus:3,enemyFocus:2,turn:1,outcome:'playing',zone:n,captured:[],deck:[...p.deck],hand:p.deck.slice(0,3),pile:p.deck.slice(3),discard:[],messages:['Choose your move.'],effect:'none',target:'none'};
}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
const copyUnit=(u:Unit):Unit=>({...u,...(u.masterUsed?{masterUsed:[...u.masterUsed]}:{})});
const copy=(b:Battle):Battle=>({...b,ally:b.ally.map(copyUnit),rival:b.rival.map(copyUnit),captured:[...b.captured],deck:[...b.deck],hand:[...b.hand],pile:[...b.pile],discard:[...b.discard],messages:[],visualBeats:[]});
export function canAct(b:Battle,c:Command):boolean{
 if(b.outcome!=='playing')return false;
 const a=b.ally[b.active],r=b.rival[b.enemy];if(!a||!r||a.hp<=0||r.hp<=0)return false;
 if(c==='strike'||c==='guard')return true;
 if(c==='signature')return b.focus>=3;
 if(c.startsWith('master:')){const m=masteryFor(a,c);return !!m&&b.focus>=4+m.tier-1&&!(a.masterUsed??[]).includes(m.tier);}
 if(c.startsWith('art:')){const tier=Number(c.slice(4));return tier>=1&&tier<=3&&Number.isInteger(tier)&&a.stage>=tier&&b.focus>=3+tier&&(tier!==3||!a.megaUsed);}
 if(c.startsWith('move:')){const slot=Number(c.slice(5)) as TechniqueSlot;if(![1,2,3,4].includes(slot))return false;const m=techniqueFor(species(a.id)!,slot,a.path);return a.stage>=m.stage&&b.focus>=m.cost;}
 if(c==='bind')return b.focus>=2&&r.hp<=r.maxHp*.35&&!b.captured.includes(r.id);
 if(c.startsWith('swap:')){const i=Number(c.slice(5));return Number.isInteger(i)&&i>=0&&i<b.ally.length&&i!==b.active&&b.ally[i]!.hp>0;}
 const card=CARDS.find(x=>'card:'+x.id===c);return !!card&&b.hand.includes(card.id)&&b.focus>=card.cost;
}
function hit(attacker:Unit,defender:Unit,power:number,pierce:boolean){
 const mult=advantage(species(attacker.id)!.element,species(defender.id)!.element);
 let damage=Math.max(5,Math.round((power+attacker.attack*.65-defender.defense*.42)*mult));
 if(defender.mark>0){damage=Math.round(damage*1.2);defender.mark--;}if(defender.evade>0){damage=Math.max(2,Math.ceil(damage*.45));defender.evade=0;}if(defender.guard)damage=Math.max(2,Math.ceil(damage*.45));
 if(!pierce){const absorbed=Math.min(defender.shield,damage);defender.shield-=absorbed;damage-=absorbed;}
 defender.hp=clamp(defender.hp-damage,0,defender.maxHp);return damage;
}
function classicRival(b:Battle):Command{
 const a=b.rival[b.enemy]!,p=b.ally[b.active]!,s=species(a.id)!;
 if(a.stage===4&&b.turn%4===0){for(const cmd of [...MASTERY_COMMANDS].reverse()){const m=masteryFor(a,cmd);if(m&&b.enemyFocus>=3+m.tier&&!(a.masterUsed??[]).includes(m.tier))return cmd;}}
 // Higher evolutions use the same costs and tier gates as the player.
 if(a.stage>=3&&!a.megaUsed&&b.enemyFocus>=6&&b.turn%5===0)return 'art:3';
 if(a.stage>=2&&b.enemyFocus>=5&&b.turn%4===0)return 'art:2';
 if(a.stage>=1&&b.enemyFocus>=4&&b.turn%4===0)return 'art:1';
 if(a.hp<a.maxHp*.42&&s.technique==='renew'&&b.enemyFocus>=3)return 'signature';
 if(a.hp<a.maxHp*.31&&b.turn%3===0)return 'guard';
 if(b.enemyFocus>=3&&(b.turn%3===0||p.hp<p.maxHp*.32||s.technique==='barrier'&&a.shield===0))return 'signature';
 if(a.stage>=1&&b.turn%7===0&&b.enemyFocus>=3)return 'move:3';
 if(a.stage>=2&&b.turn%7===1&&b.enemyFocus>=4)return 'move:4';
 return 'strike';
}
// Score legal techniques by simulating the existing combat rules on a copy.
 // No access to the player's pending input, no hidden buffs, no random rollback.
export function chooseRival(b:Battle):Command{
 const a=b.rival[b.enemy]!,p=b.ally[b.active]!,s=species(a.id)!;
 // Preserve classic saved battles and the first learn-to-play encounter.
 if(b.rivalRules!==2||b.zone===0)return classicRival(b);
 if(a.stagger)return 'guard';
 const candidates:Command[]=['strike'];if(a.hp<a.maxHp*.45&&b.enemyFocus<2)candidates.push('guard');
 if(b.enemyFocus>=3)candidates.push('signature');
 for(const slot of [1,2,3,4] as const){const m=techniqueFor(s,slot,a.path);if(a.stage>=m.stage&&b.enemyFocus>=m.cost)candidates.push(`move:${slot}`);}
 for(const t of [1,2,3] as const)if(a.stage>=t&&b.enemyFocus>=3+t&&(t!==3||!a.megaUsed))candidates.push(`art:${t}`);
 for(const cmd of MASTERY_COMMANDS){const m=masteryFor(a,cmd);if(m&&b.enemyFocus>=3+m.tier&&!(a.masterUsed??[]).includes(m.tier))candidates.push(cmd);}
 const affinity=(u:Unit)=>advantage(species(u.id)!.element,species(p.id)!.element)-advantage(species(p.id)!.element,species(u.id)!.element);
 // A reserve can enter only if healthy, a meaningful matchup improvement exists,
 // and the rival hasn't switched in the last three turns.
 if(b.turn>2&&b.turn-(b.lastRivalSwap??-9)>3&&p.hp>p.maxHp*.55&&a.hp>a.maxHp*.35){
  const next=b.rival.map((u,i)=>({u,i})).filter(({u,i})=>i!==b.enemy&&u.hp>u.maxHp*.4&&affinity(u)-affinity(a)>=.5).sort((x,y)=>affinity(y.u)-affinity(x.u))[0];
  if(next&&(a.hp<a.maxHp*.65||affinity(a)<0)&&b.turn%5===0&&b.enemyFocus<3)return `swap:${next.i}`;
 }
 // Recovery beats keep the rival readable instead of perfect counter-spam.
 if(b.turn%5!==0)return classicRival(b);
 if(a.hp<a.maxHp*.35)return classicRival(b);
 const role=masteryRole(a.id,a.path),missing=1-a.hp/a.maxHp;
 const score=(cmd:Command)=>{
  const c=copy(b);c.ally[c.active]!.guard=false;c.rival[c.enemy]!.guard=false;execute(c,cmd,true);
  const x=c.rival[c.enemy]!,y=c.ally[c.active]!,damage=p.hp-y.hp;
  let n=damage*(role==='striker'?1.18:1)+ (x.hp-a.hp)*(role==='mystic'?1.15:.8)+(x.shield-a.shield)*(role==='guardian'?.63:.39);
  n+=(y.burn-p.burn)*5+(y.mark-p.mark)*5+(Number(y.stagger)-Number(p.stagger))*15+(x.echo-a.echo)*7+(x.evade-a.evade)*9;
  n+=(a.burn-x.burn)*6+(a.mark-x.mark)*5+(c.enemyFocus-b.enemyFocus)*3;
  if(role==='swift'&&priority(cmd,a)>1)n+=5;
  if(y.hp===0)n+=120;
  if(cmd==='guard')n+=missing*7+(b.enemyFocus<2?9:0)-(b.enemyFocus>=5?16:0);
  if(cmd.startsWith('art:3')||cmd.startsWith('master:'))n-=y.hp>0&&p.hp<p.maxHp*.18?18:3;
  return n;
 };
 return candidates.map((cmd,i)=>({cmd,i,score:score(cmd)})).sort((x,y)=>y.score-x.score||x.i-y.i)[0]!.cmd;
}
// Telegraph the actual next AI decision, not an invented animation or a second battle engine.
export function rivalIntent(b:Battle):{command:Command;kind:'defend'|'technique'|'attack';label:string}|null{
 if(b.outcome!=='playing'||!b.rival[b.enemy]?.hp||!b.ally[b.active]?.hp)return null;
 const command=chooseRival(b),u=b.rival[b.enemy]!,s=species(u.id)!;
 return {command,kind:command==='guard'||command.startsWith('swap:')?'defend':command==='strike'?'attack':'technique',label:command.startsWith('swap:')?'Switching to '+species(b.rival[Number(command.slice(5))]!.id)!.name:command==='guard'?'Preparing a guard':command==='strike'?'Preparing a strike':command==='signature'?s.signature:command.startsWith('art:')?artFor(s,Number(command.slice(4)) as 1|2|3,u.path).name.split(' · ').pop()!:command.startsWith('move:')?techniqueFor(s,Number(command.slice(5)) as TechniqueSlot,u.path).shortName:masteryFor(u,command)?.name??'Special technique'};
}
function execute(b:Battle,cmd:Command,enemy:boolean){
 const from=enemy?b.rival:b.ally,to=enemy?b.ally:b.rival,i=enemy?b.enemy:b.active,j=enemy?b.active:b.enemy;
 const a=from[i]!,d=to[j]!;if(a.hp<=0||d.hp<=0)return;
 const s=species(a.id)!,n=species(d.id)!.name,focus=enemy?'enemyFocus':'focus';
 if(a.stagger&&cmd!=='guard'){a.stagger=false;b.messages.push(s.name+' was staggered.');return;}
 if(cmd==='guard'){a.guard=true;b[focus]=Math.min(6,b[focus]+2);b.messages.push(s.name+' guards and restores focus.');return;}
 if(cmd.startsWith('swap:')){const next=Number(cmd.slice(5));if(!from[next]?.hp||next===i)return;if(enemy){b.enemy=next;b.lastRivalSwap=b.turn;}else b.active=next;b.messages.push(species(from[next]!.id)!.name+' enters.');return;}
 if(cmd==='bind'&&!enemy){b.focus-=2;d.hp=0;b.captured.push(d.id);b.messages.push(n+' joined your pact!');b.effect='bind';b.target='rival';return;}
 let power=15,pierce=false,heal=0,kind='strike',cost=0,drain=false,stagger=false,burn=false,mark=false;
 if(cmd==='signature'){
  power=31+a.stage*3;kind=s.technique;cost=3;
  if(kind==='barrier'){a.shield=Math.min(100,a.shield+24+a.stage*8);power=17;}
  if(kind==='renew'){heal=24+a.stage*8;power=16;}
  if(kind==='pierce')pierce=true;if(kind==='drain')drain=true;if(kind==='stagger')stagger=true;
  b.messages.push(s.name+' casts '+s.signature+'!');
 }else if(cmd.startsWith('art:')){
  const tier=Number(cmd.slice(4)) as 1|2|3;if(a.stage<tier||b[focus]<3+tier||tier===3&&a.megaUsed)return;
  const art=artFor(s,tier,a.path);power=art.power;cost=art.cost;pierce=art.pierce;kind=s.element;
  if(tier===3)a.megaUsed=true;
  for(const effect of art.effects){
   if(effect==='burn')burn=true;if(effect==='mark')mark=true;if(effect==='drain')drain=true;if(effect==='stagger')stagger=true;
   if(effect==='heal')heal=20+tier*9;if(effect==='shield')a.shield=Math.min(100,a.shield+18+tier*9);
   if(effect==='evade')a.evade=1;if(effect==='cleanse'){a.burn=0;a.mark=0;a.stagger=false;}
   if(effect==='echo')a.echo=Math.max(a.echo,tier===3?3:2);
  }
  b.messages.push(s.name+' unleashes '+art.name+'!');
 }else if(cmd.startsWith('move:')){
  const m=techniqueFor(s,Number(cmd.slice(5)) as TechniqueSlot,a.path);if(a.stage<m.stage||b[focus]<m.cost)return;
  power=m.power;cost=m.cost;pierce=m.pierce;kind=s.element;
  for(const effect of m.effects){
   if(effect==='burn')burn=true;if(effect==='mark')mark=true;if(effect==='drain')drain=true;if(effect==='stagger')stagger=true;
   if(effect==='heal')heal=16+m.stage*8;if(effect==='shield')a.shield=Math.min(100,a.shield+15+m.stage*9);
   if(effect==='evade')a.evade=1;if(effect==='cleanse'){a.burn=0;a.mark=0;a.stagger=false;}
   if(effect==='echo')a.echo=Math.max(a.echo,m.stage>=2?3:2);
  }
  b.messages.push(s.name+' uses '+m.shortName+'!');
 }else if(cmd.startsWith('master:')){
  const m=masteryFor(a,cmd);if(!m||b[focus]<3+m.tier||(a.masterUsed??[]).includes(m.tier))return;
  a.masterUsed=[...(a.masterUsed??[]),m.tier];power=38+m.tier*12;cost=3+m.tier;kind=s.element;
 }else if(cmd.startsWith('card:')){
  const card=CARDS.find(x=>'card:'+x.id===cmd);if(!card)return;
  kind=card.kind;cost=card.cost;power=card.value;
  if(kind==='guard'){a.shield=Math.min(100,a.shield+power);a.guard=true;power=0;}
  if(kind==='heal'){heal=power;power=0;}
  if(kind==='pierce')pierce=true;if(kind==='drain')drain=true;
  b.messages.push(s.name+' plays '+card.name+'.');
  if(!enemy){b.hand=b.hand.filter(id=>id!==card.id);b.discard.push(card.id);if(!b.pile.length){b.pile=[...b.discard];b.discard=[];}const drawn=b.pile.shift();if(drawn)b.hand.push(drawn);}
 }else b[focus]=Math.min(6,b[focus]+1);
 const mastery=masteryFor(a,cmd);
 if(mastery){
  const tier=mastery.tier,role=masteryRole(a.id,a.path);
  if(role==='striker'){power+=[8,13,20][tier-1]!;if(tier===1)mark=true;else pierce=true;if(tier===3)stagger=true;}
  else if(role==='guardian'){a.shield=Math.min(100,a.shield+[18,30,48][tier-1]!);a.burn=0;a.mark=0;a.stagger=false;if(tier===3)heal+=20;}
  else if(role==='mystic'){heal+=[16,24,35][tier-1]!;drain=true;if(tier>=2)a.echo=Math.max(a.echo,tier);}
  else if(role==='swift'){a.evade=1;if(tier===2)stagger=true;if(tier===3)power+=12;}
  b.messages.push('MASTERY · '+mastery.name+': '+mastery.description+'.');
 }
 b[focus]=Math.max(0,b[focus]-cost);
 if(heal){const old=a.hp;a.hp=Math.min(a.maxHp,a.hp+heal);b.messages.push('Restored '+(a.hp-old)+' HP.');}
 if(power>0){
  const hadEvade=d.evade>0;const damage=hit(a,d,power,pierce);if(hadEvade)b.messages.push(n+' evades part of the hit.');b.messages.push(n+' takes '+damage+' damage'+(advantage(s.element,species(d.id)!.element)>1?' · advantage':'')+'.');
  if(drain)a.hp=Math.min(a.maxHp,a.hp+Math.ceil(damage*.55));
  if(stagger&&damage>0&&!d.guard)d.stagger=true;
  if(burn&&damage>0&&!d.guard){d.burn=Math.max(d.burn,2);b.messages.push(n+' is burning.');}
  if(mark&&damage>0&&!d.guard){d.mark=Math.max(d.mark,2);b.messages.push(n+' is marked.');}
 }
 if(!enemy){b.effect=cmd==='strike'?'strike':cmd==='art:3'||cmd.startsWith('master:')?'mega':s.element;b.target=power>0?'rival':'ally';}
}
function priority(cmd:Command,unit:Unit){const mastery=masteryFor(unit,cmd);if(mastery&&masteryRole(unit.id,unit.path)==='swift')return 2+mastery.tier;if(cmd.startsWith('move:'))return techniqueFor(species(unit.id)!,Number(cmd.slice(5)) as TechniqueSlot,unit.path).priority;if(cmd.startsWith('art:'))return artFor(species(unit.id)!,Number(cmd.slice(4)) as 1|2|3,unit.path).priority;if(cmd==='guard'||cmd==='bind'||cmd.startsWith('swap:'))return 3;const c=CARDS.find(x=>'card:'+x.id===cmd);return c?.kind==='guard'||c?.kind==='heal'?3:c?.kind==='swift'?2:1;}
export function resolveTurn(current:Battle,command:Command):Battle{
 if(!canAct(current,command))return current;
 const b=copy(current),rival=chooseRival(b);const a=b.ally[b.active]!,e=b.rival[b.enemy]!;
 a.guard=false;e.guard=false;b.effect='none';b.target='none';
 const first=priority(command,a)>priority(rival,e)||priority(command,a)===priority(rival,e)&&a.speed>=e.speed;
 const beat=(actor:VisualBeat['actor'],cmd:VisualBeat['command'],action:()=>void,skipped=false)=>{
  const before=visualSnapshot(b),start=b.messages.length;
  action();
  // Defeated actors do not receive an invented attack animation.
  if(b.messages.length>start)b.visualBeats!.push({actor,command:cmd,before,after:visualSnapshot(b),skipped,messages:b.messages.slice(start)});
 };
 const perform=(cmd:Command,enemy:boolean)=>beat(enemy?'rival':'ally',cmd,()=>execute(b,cmd,enemy),Boolean((enemy?b.rival[b.enemy]:b.ally[b.active])?.stagger&&cmd!=='guard'));
 if(first){perform(command,false);perform(rival,true);}else{perform(rival,true);perform(command,false);}
 // Resolve bounded status effects only for living active combatants.
 const activeAlly=b.ally[b.active]!,activeRival=b.rival[b.enemy]!;
 for(const [actor,target,side] of [[activeAlly,activeRival,'ally'],[activeRival,activeAlly,'rival']] as const){
  if(actor.hp<=0)continue;
  if(actor.burn>0)beat(side,'burn-tick',()=>{const loss=Math.min(actor.hp,8);actor.hp-=loss;actor.burn--;b.messages.push(species(actor.id)!.name+' burns for '+loss+' HP.');});
  if(actor.hp>0&&actor.echo>0)beat(side,'echo-tick',()=>{if(target.hp>0){const loss=Math.min(target.hp,10+actor.stage*2);target.hp-=loss;b.messages.push('Astral echo strikes for '+loss+'.');}actor.echo--;});
 }
 if(b.realmRule&&b.turn%REALM_RULES[b.realmRule].period===0){
  const rule=b.realmRule,label=REALM_RULES[rule].name;
  for(const [u,side,focus] of [[activeAlly,'ally','focus'],[activeRival,'rival','enemyFocus']] as const){
   if(u.hp<=0)continue;
   beat(side,'field-tick',()=>{let msg='';
    if(rule==='sunward'&&u.guard){u.shield=Math.min(100,u.shield+12);msg='gains a shield';}
    if(rule==='tidal'){b[focus]=Math.min(6,b[focus]+1);msg='gains focus';}
    if(rule==='ember'&&!u.guard&&species(u.id)!.element!=='fire'){u.hp=Math.max(1,u.hp-6);msg='takes eruption damage';}
    if(rule==='verdant'){u.hp=Math.min(u.maxHp,u.hp+8);msg='recovers health';}
    if(rule==='astral'){b[focus]=Math.min(6,b[focus]+2);u.mark=0;msg='gains focus and clears marks';}
    if(msg)b.messages.push(label+' · '+species(u.id)!.name+' '+msg+'.');
   });
  }
 }
 if(b.rival[b.enemy]!.hp===0){const next=b.rival.findIndex(u=>u.hp>0);if(next<0)b.outcome='won';else{b.enemy=next;b.messages.push(species(b.rival[next]!.id)!.name+' enters.');}}
 if(b.ally[b.active]!.hp===0){const next=b.ally.findIndex(u=>u.hp>0);if(next<0)b.outcome='lost';else{b.active=next;b.messages.push(species(b.ally[next]!.id)!.name+' enters.');}}
 b.turn++;if(b.turn>100&&b.outcome==='playing')b.outcome='lost';
 if(b.outcome!=='playing')b.messages.push(b.outcome==='won'?'Victory!':'Defeat. Return stronger.');
 return b;
}
export function settle(p:Progress,b:Battle,blockedSpecies:readonly string[]=[]):{progress:Progress;evolved:string[];recruited:string[];card:string|null}{
 if(b.outcome!=='won')return {progress:p,evolved:[],recruited:[],card:null};
 const migrated=upgradeLevelCurve(p),next:Progress={...migrated,xp:{...migrated.xp},party:[...p.party],wins:p.wins+1,zone:Math.max(p.zone,Math.min(19,b.zone+1)),cards:[...p.cards],deck:[...p.deck]};
 const evolved:string[]=[],recruited:string[]=[];
 for(const u of b.ally){const before=stageFor(next.xp[u.id]??0);next.xp[u.id]=Math.min(100000,(next.xp[u.id]??0)+2);if(stageFor(next.xp[u.id]!)>before)evolved.push(u.id);}
 for(const id of b.captured){if(!blockedSpecies.includes(id)&&!Object.hasOwn(next.xp,id)){next.xp[id]=0;recruited.push(id);}}
 const unlocked=CARDS[Math.min(CARDS.length,4+Math.floor(next.wins/2))-1];
 let card:string|null=null;if(unlocked&&!next.cards.includes(unlocked.id)){next.cards.push(unlocked.id);card=unlocked.name;if(next.wins>=4&&next.deck.length<5)next.deck.push(unlocked.id);}
 return {progress:next,evolved,recruited,card};
}
