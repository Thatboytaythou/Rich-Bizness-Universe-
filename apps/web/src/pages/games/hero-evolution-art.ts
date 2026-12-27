import {LINEAGES} from './hero-evolution-lineages';
import {ROSTER,MONSTER_STARTERS,species,type Species,type Element,type EvolutionPath} from './hero-evolution-engine';
export const palette:Record<Element,readonly [string,string,string]>={fire:['#f89639','#743021','#fff1a0'],water:['#4eaff5','#133b74','#a5f8ff'],earth:['#a1bf62','#3e5b2d','#efffb7'],air:['#77d9d5','#23596c','#e8fffc'],light:['#e7c668','#65502a','#fff7bb'],dark:['#ac77e6','#402557','#f0c1ff'],volt:['#9cd7ff','#3844a2','#fcf6ae'],spirit:['#e58ec6','#6b3168','#ffe0f7']};
import {polishedPortrait} from './hero-evolution-portrait';
// Each regular atlas contains 30 independently illustrated, transparent production
// sprites. Each full silhouette is independently fitted with transparent gutters.
// A 192px cell is clipped in SVG so a browser fetches each shared
// atlas once, rather than 240 separate requests. Stages use distinct artwork.
export const SPRITE_CELL=192;
export const SPRITE_REVISION=2;
export const SPRITE_STAGES=['rookie','champion','ultimate','mega','mastery'] as const;
export function spriteFor(s:Species,stage:number,path?:EvolutionPath){
 const index=ROSTER.findIndex(x=>x.id===s.id),tier=Math.max(0,Math.min(4,Math.floor(stage)));
 if(index<0)return null;
 const starter=MONSTER_STARTERS.findIndex(id=>id===s.id);
 if(starter>=0&&tier===4)return {url:'/images/hero-evolution/mastery-starters.webp',col:starter,row:path==='guardian'?1:0,tier,cell:320,cols:3,rows:2};
 if(starter>=0&&path==='guardian'&&tier>=2)return {url:'/images/hero-evolution/guardian-lineages.webp',col:starter,row:tier-2,tier,cell:320,cols:3,rows:2};
 if(starter>=0)return {url:'/images/hero-evolution/starter-lineages.webp',col:starter,row:tier,tier,cell:320,cols:3,rows:4};
 const local=index%30,col=local%5,row=Math.floor(local/5);
 return {url:'/images/hero-evolution/'+SPRITE_STAGES[tier]+'-'+(s.kind==='Hero'?'heroes':'monsters')+'.webp',col,row,tier,cell:SPRITE_CELL,cols:5,rows:6};
}
export function evolutionArt(s:Species,stage:number,uid:string,path?:EvolutionPath){
 const mastery=stage===4,sprite=spriteFor(s,stage,path);if(!sprite)return polishedPortrait(s,stage,uid,palette[s.element]);
 const [metal,shade,light]=palette[s.element],id=uid.replace(/[^A-Za-z0-9_-]/g,''),tier=sprite.tier;
 const crest=mastery?`<g aria-hidden="true"><ellipse cx="120" cy="121" rx="113" ry="116" fill="none" stroke="#fff2aa" stroke-width="3" stroke-dasharray="48 7 8 7"/><ellipse cx="120" cy="121" rx="105" ry="110" fill="none" stroke="${metal}" stroke-width="2" stroke-dasharray="5 5"/><path d="M120 1 132 18 120 31 108 18Z M120 217 132 231 120 247 108 231Z" fill="#ffdf86" stroke="#fff7d4"/></g>`:'';
 const ring=tier>=2?`<ellipse cx="120" cy="122" rx="91" ry="106" fill="none" stroke="${light}" stroke-width="1.8" opacity=".38" stroke-dasharray="4 10"/>`:'';
 const sparks=tier>=1?Array.from({length:tier*4},(_,i)=>{const a=i*Math.PI*2/(tier*4);return `<circle cx="${Math.round(120+Math.cos(a)*104)}" cy="${Math.round(120+Math.sin(a)*102)}" r="${i%3===0?2:1.3}" fill="${light}" opacity=".62"/>`;}).join(''):'';
 return `<svg class="evo-unit-art evo-illustrated" viewBox="0 0 240 250" role="img" aria-label="${s.name}, evolution stage ${mastery?5:tier+1}" data-art-id="${s.id}" data-evolution="${mastery?4:tier}" data-sprite-atlas="${sprite.url}" data-sprite-cell="${sprite.col},${sprite.row}"><defs><radialGradient id="${id}spriteAura"><stop stop-color="${metal}" stop-opacity=".43"/><stop offset="1" stop-color="${shade}" stop-opacity="0"/></radialGradient></defs><ellipse cx="120" cy="132" rx="113" ry="111" fill="url(#${id}spriteAura)" opacity="${tier===0?.32:tier===1?.58:.95}"/><ellipse cx="120" cy="236" rx="85" ry="8" fill="#02040c" opacity=".65"/>${ring}${sparks}${crest}<svg x="0" y="0" width="240" height="240" viewBox="${sprite.col*sprite.cell} ${sprite.row*sprite.cell} ${sprite.cell} ${sprite.cell}" overflow="hidden" preserveAspectRatio="xMidYMid meet"><image href="${sprite.url}?v=${SPRITE_REVISION}" x="0" y="0" width="${sprite.cell*sprite.cols}" height="${sprite.cell*sprite.rows}" preserveAspectRatio="none"/></svg></svg>`;
}
export function evolutionWorld(zone:number,wild=false){
 const backdrop=wild?'wild':['dawn','tidal','ember','verdant','astral'][Math.floor(zone/4)%5]!;
 const worlds=[['#101e42','#7d5d96','#efd4c0'],['#0b2541','#4898a4','#ccf3e9'],['#392030','#b26b4f','#ffdf9a'],['#101f34','#3d7b59','#b7e9a7'],['#180d3e','#774fbd','#f5bcff']];
 const [sky,mid,light]=worlds[Math.floor(zone/4)%worlds.length]!;
 const towers=Array.from({length:12},(_,i)=>`<path d="M${i*62-15} 184v-${35+(i*47+zone*13)%108}h35v${35+(i*47+zone*13)%108}Z" fill="#10162c" opacity=".6" stroke="${mid}"/>`).join('');
 return `<svg class="evo-world" viewBox="0 0 720 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="evoSky" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${sky}"/><stop offset=".65" stop-color="${mid}"/><stop offset="1" stop-color="${light}"/></linearGradient><linearGradient id="evoFloor" x2="0" y2="1"><stop stop-color="${mid}"/><stop offset="1" stop-color="#091326"/></linearGradient></defs><path d="M0 0h720v300H0Z" fill="url(#evoSky)"/><circle cx="518" cy="65" r="42" fill="${light}" opacity=".84"/><path fill="#080f25" opacity=".6" d="M0 114 98 58 155 126 240 52 310 131 407 61 475 118 572 42 720 122 720 220H0Z"/>${towers}<path d="M0 181h720v119H0Z" fill="url(#evoFloor)"/><path d="M0 185h720M0 220h720M0 264h720M360 181 0 300M360 181l180 119M360 181l-180 119M360 181l360 119" stroke="${light}" opacity=".35" fill="none"/><ellipse cx="185" cy="236" rx="112" ry="24" fill="#080f25" opacity=".55" stroke="${light}"/><ellipse cx="535" cy="236" rx="112" ry="24" fill="#080f25" opacity=".55" stroke="${light}"/><image href="/images/hero-evolution/arena-${backdrop}.webp" width="720" height="300" preserveAspectRatio="xMidYMid slice"/><rect width="720" height="300" fill="#050b15" opacity=".20"/></svg>`;
}

const starterNames:Record<string,readonly string[]>={
 'pyre-drake':['Ember Hatchling','Pyre Drake','Inferno Wyvern','Solfire Sovereign'],
 'aqua-wyvern':['Ripple Hatchling','Aqua Wyvern','Glacier Tidewyrm','Ocean Celestial'],
 'dune-fang':['Sandstone Cub','Dune Fang','Crystal Ravager','Desert Colossus']
};
const guardianNames:Record<string,readonly [string,string]>={'pyre-drake':['Obsidian Warden','Magma Citadel'], 'aqua-wyvern':['Pearl Leviathan','Abyssal Sovereign'], 'dune-fang':['Geode Guardian','Amber Titan']};
const guardianMastery:Record<string,string>={'pyre-drake':'Magma Citadel · Eternal Aegis','aqua-wyvern':'Abyssal Sovereign · Eternal Aegis','dune-fang':'Amber Titan · Eternal Aegis'};
export const formName=(id:string,stage:number,path?:EvolutionPath)=>{
 const tier=Math.max(0,Math.min(4,Math.floor(stage))),s=species(id)!;
 if(path==='guardian'&&tier===4&&guardianMastery[id])return guardianMastery[id]!;
 if(path==='guardian'&&tier>=2&&guardianNames[id])return guardianNames[id]![tier-2]!;
 if(tier===0)return starterNames[id]?.[0]??s.name;
 return LINEAGES[id]?.[tier-1]??s.name;
};
