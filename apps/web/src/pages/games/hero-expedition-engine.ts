import {CHAPTER_LAYOUTS} from './hero-expedition-layouts';
import {ROSTER,createBattle,makeUnit,stageFor,creatureLevel,upgradeLevelCurve,CARDS,REALM_RULES,type RealmRule,type Battle,type Progress} from './hero-evolution-engine';
export const MAP_WIDTH=9,MAP_HEIGHT=7;
export type Direction='up'|'down'|'left'|'right';
export type Site='camp'|'quest'|'relic'|'wild'|'dungeon'|'boss';
export type Encounter='wild'|'dungeon'|'boss';
export type Terrain='path'|'grass'|'water'|'rock'|'forest'|'crystal';
export type Point={x:number;y:number};
export type Tile=Point&{terrain:Terrain;site?:Site};
export type MapData={zone:number;realm:number;name:string;tiles:Tile[];sites:Record<Site,Point>};
export type QuestState=Point&{accepted:boolean;relic:boolean;wild:boolean;dungeon:boolean;boss:boolean;claimed:boolean};
export type ExpeditionSave={version:1;records:Record<number,QuestState>};
export const REALMS=['Dawn Citadel','Tidal Expanse','Ember Archives','Verdant Bastion','Astral Dominion'] as const;
const key=(x:number,y:number)=>x+','+y;
const clampZone=(z:number)=>Number.isFinite(z)?Math.min(19,Math.max(0,Math.floor(z))):0;
export function createMap(z:number):MapData{
 const zone=clampZone(z),realm=Math.floor(zone/4),layout=CHAPTER_LAYOUTS[zone]!;
 const kinds:readonly Site[]=['camp','quest','relic','wild','dungeon','boss'];
 const sites=Object.fromEntries(kinds.map((kind,i)=>[kind,{x:layout.sites[i]![0],y:layout.sites[i]![1]}])) as Record<Site,Point>;
 const tiles:Tile[]=[];
 for(let y=0;y<MAP_HEIGHT;y++)for(let x=0;x<MAP_WIDTH;x++){
  const site=kinds.find(k=>sites[k].x===x&&sites[k].y===y);
  const seed=(x*73+y*47+zone*113+x*y*13)%13;
  const walkable=layout.walk[y*MAP_WIDTH+x]==='1';
  const terrain:Terrain=walkable?(site||seed>=4?'path':'grass'):realm===1?'water':realm===2?'rock':realm===3?'forest':realm===4?'crystal':seed%2?'forest':'rock';
  tiles.push({x,y,terrain,...(site?{site}:{})});
 }
 return {zone,realm,name:REALMS[realm]!,tiles,sites};
}
export function openTile(map:MapData,x:number,y:number){return map.tiles.find(t=>t.x===x&&t.y===y&&['path','grass'].includes(t.terrain));}
export function initialQuest(map:MapData):QuestState{return {...map.sites.camp,accepted:false,relic:false,wild:false,dungeon:false,boss:false,claimed:false};}
export function readExpedition(raw:unknown,unlocked:number):ExpeditionSave{
 const out:ExpeditionSave={version:1,records:{}};if(!raw||typeof raw!=='object'||(raw as ExpeditionSave).version!==1)return out;
 const src=(raw as ExpeditionSave).records;if(!src||typeof src!=='object')return out;
 for(let i=0;i<=clampZone(unlocked);i++){
  const q=src[i];if(!q||typeof q!=='object')continue;const map=createMap(i),base=initialQuest(map);
  if(Number.isInteger(q.x)&&Number.isInteger(q.y)&&openTile(map,q.x,q.y)){base.x=q.x;base.y=q.y;}
  base.accepted=q.accepted===true;base.relic=base.accepted&&q.relic===true;base.wild=base.accepted&&q.wild===true;base.dungeon=base.wild&&q.dungeon===true;base.boss=base.dungeon&&base.relic&&q.boss===true;base.claimed=base.boss&&q.claimed===true;
  out.records[i]=base;
 }
 return out;
}
export function moveWorld(map:MapData,state:QuestState,d:Direction):QuestState{
 const dirs:Record<Direction,readonly [number,number]>={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
 const delta=dirs[d];if(!delta)return state;
 const x=state.x+delta[0],y=state.y+delta[1];
 return openTile(map,x,y)?{...state,x,y}:state;
}
// A guide is derived from the same saved quest flags as the encounter gates.
export function nextObjective(q:QuestState):Site|null {
 if(!q.accepted)return 'quest';
 if(!q.relic)return 'relic';
 if(!q.wild)return 'wild';
 if(!q.dungeon)return 'dungeon';
 if(!q.boss)return 'boss';
 if(!q.claimed)return 'quest';
 return null;
}
export function currentSite(map:MapData,state:QuestState):Site|undefined{return map.tiles.find(t=>t.x===state.x&&t.y===state.y)?.site;}
export function eligible(site:Site|undefined,q:QuestState){
 if(site==='quest')return !q.accepted||q.boss&&!q.claimed;
 if(site==='relic')return q.accepted&&!q.relic;
 if(site==='wild')return q.accepted;
 if(site==='dungeon')return q.wild&&!q.dungeon;
 if(site==='boss')return q.relic&&q.wild&&q.dungeon&&!q.boss;
 return false;
}
export type Interaction={state:QuestState;message:string;encounter?:Encounter;claim?:boolean};
export function interact(map:MapData,q:QuestState):Interaction{
 const site=currentSite(map,q);
 if(site==='quest'){
  if(q.boss&&!q.claimed)return {state:{...q,claimed:true},message:'Quest complete! Each party member receives 3 evolution XP.',claim:true};
  if(!q.accepted)return {state:{...q,accepted:true},message:'Quest accepted: find the relic, defeat the wild pack and clear the dungeon. The realm guardian awaits.'};
  return {state:q,message:q.claimed?'The realm is secure. Travel to the next mission.':'The guardian gate opens after the relic, wild pack and dungeon.'};
 }
 if(site==='relic')return eligible(site,q)?{state:{...q,relic:true},message:'Ancient relic recovered. The guardian gate is one step closer.'}:{state:q,message:q.relic?'Relic already collected.':'Speak to the realm guide first.'};
 if(site==='wild'||site==='dungeon'||site==='boss')return eligible(site,q)?{state:q,encounter:site,message:'Encounter begins!'}:{state:q,message:q[site]?'Encounter cleared.':'Complete the earlier quest tasks to open this encounter.'};
 return {state:q,message:'Move to a quest, relic, wild creature or dungeon. Tap INTERACT when there.'};
}
export function completeEncounter(map:MapData,q:QuestState,kind:Encounter,won:boolean):QuestState{
 if(!won||currentSite(map,q)!==kind||!eligible(kind,q)||q[kind])return q;
 return {...q,[kind]:true};
}
export const realmRule=(zone:number):RealmRule=> (['sunward','tidal','ember','verdant','astral'] as const)[Math.floor(clampZone(zone)/4)]!;
export function expeditionBattle(p:Progress,z:number,kind:Encounter,rules:1|2=2):Battle{
 const zone=clampZone(z),b=createBattle(p,zone),tier=Math.min(3,Math.floor(zone/6));
 if(kind==='wild'){
  const count=zone>=8&&p.party.length>=2?2:1;
  b.rival=Array.from({length:count},(_,i)=>{const s=ROSTER[30+((zone===0?2:zone*7)+i*11)%30]!,u=makeUnit(s.id,tier);u.maxHp=Math.round(u.maxHp*(zone===0&&p.party.length===1?.9:.72));u.hp=u.maxHp;u.attack=Math.round(u.attack*(zone===0&&p.party.length===1?.45:.83));return u;});
 }else if(kind==='dungeon'){
  b.rival=[0,1].slice(0,p.party.length).map(i=>{const s=ROSTER[(zone*5+17+i*29)%60]!,u=makeUnit(s.id,tier);u.maxHp=Math.round(u.maxHp*(p.party.length===1?.62:.92));u.hp=u.maxHp;if(p.party.length===1)u.attack=Math.round(u.attack*.82);return u;});
 }else{
  b.rival=b.rival.map((u,i)=>{if(i===2){u.maxHp=Math.round(u.maxHp*1.12);u.hp=u.maxHp;u.attack=Math.round(u.attack*1.06);}return u;});
 }
 if(rules===2&&zone>0&&kind!=='wild'){b.realmRule=realmRule(zone);}
 b.messages=[kind==='wild'?'A wild creature approaches!':kind==='dungeon'?'Dungeon guardians block the path.':'The realm guardian challenges your party.'];
 if(b.realmRule)b.messages.push(REALM_RULES[b.realmRule].hint);return b;
}
export function claimQuestXP(p:Progress,zone:number){
 const z=clampZone(zone);if(p.questAwards.includes(z))return {next:p,evolved:[] as string[],already:true};
 const migrated=upgradeLevelCurve(p),next:Progress={...migrated,xp:{...migrated.xp},questAwards:[...migrated.questAwards,z]},evolved:string[]=[];
 for(const id of p.party){const prev=stageFor(next.xp[id]??0);next.xp[id]=Math.min(100000,(next.xp[id]??0)+3);if(stageFor(next.xp[id]!)>prev)evolved.push(id);}
 return {next,evolved,already:false};
}
export function pathTo(map:MapData,start:Point,target:Point):Direction[]{
 if(!openTile(map,target.x,target.y))return [];
 const seen=new Set([key(start.x,start.y)]),queue:Array<{p:Point;path:Direction[]}>= [{p:start,path:[]}];
 const dirs:readonly [Direction,number,number][]=[['up',0,-1],['down',0,1],['left',-1,0],['right',1,0]];
 for(let i=0;i<queue.length;i++){const node=queue[i]!;if(node.p.x===target.x&&node.p.y===target.y)return node.path;
  for(const [d,dx,dy] of dirs){const x=node.p.x+dx,y=node.p.y+dy,id=key(x,y);if(seen.has(id)||!openTile(map,x,y))continue;seen.add(id);queue.push({p:{x,y},path:[...node.path,d]});}
 }
 return [];
}

// A region's three tracked targets are fixed, never randomly rerolled. Across
// twenty regions every original species is discoverable, including the heroes.
// The public save remains the same: victories/recruitment use canonical rules.
export type HuntRank=1|2|3|4;
const secretPoints=new Map<number,Point>();
export function secretPoint(map:MapData):Point{
 const cached=secretPoints.get(map.zone);if(cached)return cached;
 const choices=map.tiles.filter(t=>!t.site&&openTile(map,t.x,t.y)&&pathTo(map,map.sites.camp,t).length>0);
 const t=choices.sort((a,b)=>pathTo(map,map.sites.wild,b).length-pathTo(map,map.sites.wild,a).length||a.y-b.y||a.x-b.x)[0]!;const point={x:t.x,y:t.y};secretPoints.set(map.zone,point);return point;
}
export function atSecret(map:MapData,q:QuestState){const t=secretPoint(map);return q.claimed&&q.x===t.x&&q.y===t.y;}
export function secretTarget(p:Progress,z:number,q:QuestState):HabitatTarget{const id=ROSTER[(clampZone(z)*7+17)%60]!.id;return {rank:4,id,label:'Hidden sanctum',condition:'Claim the realm quest reward',available:q.claimed,owned:Object.hasOwn(p.xp,id)};}
export type HabitatTarget={rank:HuntRank;id:string;label:string;condition:string;available:boolean;owned:boolean};
export const CHAPTERS=[
 'Sunrise Hamlet','Sentinel Grove','Golden Causeway','Citadel Sanctum',
 'Pearl Harbor','Coral Passage','Glacier Shelf','Abyssal Shrine',
 'Ashfall Outpost','Obsidian Ridge','Forge Cavern','Solar Caldera',
 'Rootwood Village','Thorn Maze','Emerald Canopy','Ancient Heart',
 'Moonlit Station','Starlight Crossing','Void Observatory','Celestial Throne'
] as const;
export function habitatTargets(p:Progress,z:number,q:QuestState):HabitatTarget[]{
 const zone=clampZone(z);
 return ([1,2,3] as const).map(rank=>{
  const id=ROSTER[(zone*3+rank-1+30)%ROSTER.length]!.id;
  return {rank,id,label:['Tracker trail','Elite den','Legend trail'][rank-1]!,
   condition:['Clear the wild encounter','Recover relic and clear dungeon','Defeat the realm guardian'][rank-1]!,
   available:q.accepted&&(rank===1?q.wild:rank===2?q.relic&&q.dungeon:q.boss),
   owned:Object.hasOwn(p.xp,id)};
 });
}
export function habitatBattle(p:Progress,map:MapData,q:QuestState,rank:HuntRank,rules:1|2=2):Battle|null{
 if(rank===4?rules!==2||!atSecret(map,q):currentSite(map,q)!=='wild')return null;
 const target=rank===4?secretTarget(p,map.zone,q):habitatTargets(p,map.zone,q).find(t=>t.rank===rank&&t.available);if(!target)return null;
 const b=createBattle(p,map.zone),leadStage=Math.max(...p.party.map(id=>stageFor(p.xp[id]??0)));
 const tier=Math.min(rank>=3?4:3,Math.max(Math.floor(map.zone/6),leadStage-(rank===1?1:0)));
 const u=makeUnit(target.id,tier);
 // Distinct ranks trade approachability for power. Even a solo Rookie can
 // track a recruit, while a Mega trainer meets an appropriately evolved rival.
 const scale=rank===1?.75:rank===2?.93:rank===3?1.10:1.15;
 u.maxHp=Math.round(u.maxHp*scale);u.hp=u.maxHp;u.attack=Math.round(u.attack*(rank===1?.65:rank===2?.85:1.03));
 // Higher rare hunts scale with trained partners, rather than becoming
 // identical one-hit encounters after Mega. Elite and legend threats differ.
 const trained=Math.min(35,Math.max(0,...p.party.map(id=>(p.xp[id]??0)-64)));
 if(rank>=2&&trained>0){u.maxHp+=Math.floor(trained*(rank>=3?1.5:1));u.hp=u.maxHp;u.attack+=Math.floor(trained*(rank>=3?.27:.20));u.defense+=Math.floor(trained/7);}
 if(rank>=3&&tier===4)u.level=creatureLevel(trained+64);
 if(rank===1)b.focus=4;
 if(rank===2)u.shield=20+tier*7;
 if(rank>=3){u.shield=16+tier*6;u.echo=2;b.enemyFocus=4;}
 if(rank===4||rules===2&&rank===3&&map.zone>0)b.realmRule=realmRule(map.zone);
 b.rival=[u];b.messages=[target.label+': '+ROSTER.find(s=>s.id===target.id)!.name+' appears. '+(rank===1?'Tracker focus boost.':rank===2?'Break the elite barrier.':'Survive the rival’s opening echo and barrier.')+' Win or weaken to recruit.'];if(b.realmRule)b.messages.push(REALM_RULES[b.realmRule].hint);return b;
}
export function chooseLead(p:Progress,id:string):Progress{
 if(!p.party.includes(id)||p.party[0]===id)return p;
 return {...p,party:[id,...p.party.filter(x=>x!==id)]};
}

export function changePartySlot(p:Progress,slot:number,id:string,blocked:readonly string[]=[]):Progress{
 if(!Number.isInteger(slot)||slot<0||slot>p.party.length||slot>=3||!Object.hasOwn(p.xp,id)||p.party.includes(id)||blocked.includes(id))return p;
 const party=[...p.party];party[slot]=id;return {...p,party};
}
export function removePartySlot(p:Progress,slot:number):Progress{
 if(!Number.isInteger(slot)||slot<0||slot>=p.party.length||p.party.length<=1)return p;
 return {...p,party:p.party.filter((_,i)=>slot!==i)};
}
export function changeDeckSlot(p:Progress,slot:number,id:string):Progress{
 if(!Number.isInteger(slot)||slot<0||slot>p.deck.length||slot>=5||!p.cards.includes(id)||!CARDS.some(c=>c.id===id)||p.deck.includes(id))return p;
 const deck=[...p.deck];deck[slot]=id;return {...p,deck};
}
export function removeDeckSlot(p:Progress,slot:number):Progress{
 if(!Number.isInteger(slot)||slot<0||slot>=p.deck.length||p.deck.length<=4)return p;
 return {...p,deck:p.deck.filter((_,i)=>slot!==i)};
}
