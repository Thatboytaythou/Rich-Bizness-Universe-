import type {MapData,Tile,Site} from './hero-expedition-engine';
import type {Species,EvolutionPath} from './hero-evolution-engine';
import {palette,spriteFor} from './hero-evolution-art';
const TILE=128;
export const REALM_TERRAIN='/images/hero-evolution/realm-terrain.webp';
export const REALM_LANDMARKS='/images/hero-evolution/realm-landmarks.webp';
const scenery=['dawn','tidal','ember','verdant','astral'] as const;
const siteLabel:Record<Site,string>={camp:'CAMP',quest:'GUIDE',relic:'RELIC',wild:'WILD',dungeon:'DEN',boss:'GUARDIAN'};
const walkable=(t:Tile)=>t.terrain==='path'||t.terrain==='grass';
const siteRow:Record<Site,number>={camp:0,quest:1,relic:2,wild:3,dungeon:4,boss:5};
const realms=[['#172b31','#9a8464'],['#12304b','#9d9578'],['#402a30','#c18f5b'],['#142d25','#9f9167'],['#22183a','#a58c9f']] as const;
function crop(id:string,col:number,row:number,x=0,y=0,width=50,height=50){
 return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${col*TILE} ${row*TILE} ${TILE} ${TILE}" overflow="hidden" preserveAspectRatio="none" aria-hidden="true" pointer-events="none"><use href="#${id}"/></svg>`;
}
function trail(map:MapData){
 const open=new Set(map.tiles.filter(walkable).map(t=>t.x+','+t.y));
 const segments=map.tiles.filter(walkable).flatMap(t=>[[1,0],[0,1]].filter(([dx,dy])=>open.has((t.x+dx!)+','+(t.y+dy!))).map(([dx,dy])=>`M${t.x*50+25} ${t.y*50+25}l${dx!*50} ${dy!*50}`)).join(' ');
 return `<g pointer-events="none" aria-hidden="true"><path d="${segments}" fill="none" stroke="#092128" stroke-width="28" opacity=".28" stroke-linecap="round" stroke-linejoin="round"/><path d="${segments}" fill="none" stroke="#f3dfaa" stroke-width="21" opacity=".38" stroke-linecap="round" stroke-linejoin="round"/><path d="${segments}" fill="none" stroke="#fff3ce" stroke-width="2" opacity=".38" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 10"/></g>`;
}
function tileArt(tile:Tile,map:MapData){
 const x=tile.x*50,y=tile.y*50;
 const site=tile.site? `<g data-site-icon="${tile.site}" pointer-events="none"><ellipse cx="25" cy="38" rx="19" ry="13" fill="#071823" opacity=".84" stroke="#f4dba6" stroke-width="1.2"/>${crop('expLandmarks',map.realm,siteRow[tile.site],4,0,42,42)}<circle class="exp-site-done" cx="42" cy="8" r="6" fill="#206949" stroke="#baffcc" stroke-width="1.4" visibility="hidden"/><path class="exp-site-done" d="M39 8l2 2 4-4" fill="none" stroke="#e6fff0" stroke-width="1.8" visibility="hidden"/></g>`:'';
 return `<g transform="translate(${x} ${y})">${site}<rect data-world-x="${tile.x}" data-world-y="${tile.y}" data-terrain="${tile.terrain}" data-walkable="${walkable(tile)}" width="50" height="50" fill="transparent" pointer-events="all"/></g>`;
}
export function expeditionArt(map:MapData,hero:Species,stage:number,path?:EvolutionPath){
 const [deep]=realms[map.realm]!,accent=palette[hero.element][0],sprite=spriteFor(hero,stage,path);
 const avatar=sprite?`<svg x="-24" y="-38" width="48" height="48" viewBox="${sprite.col*sprite.cell} ${sprite.row*sprite.cell} ${sprite.cell} ${sprite.cell}" overflow="hidden"><image href="${sprite.url}" width="${sprite.cell*sprite.cols}" height="${sprite.cell*sprite.rows}" preserveAspectRatio="none"/></svg>`:`<circle cy="-5" r="12" fill="${accent}"/>`;
 return `<svg class="exp-map-svg" viewBox="0 0 450 350" role="img" aria-label="${map.name} mission ${map.zone+1} explorable map"><defs><image id="expLandmarks" href="${REALM_LANDMARKS}" width="${5*TILE}" height="${6*TILE}" preserveAspectRatio="none"/></defs><rect width="450" height="350" fill="${deep}"/><image data-expedition-scenery="${scenery[map.realm]}" href="/images/hero-evolution/expedition-${scenery[map.realm]}.webp" width="450" height="350" preserveAspectRatio="xMidYMid slice" pointer-events="none"/><rect width="450" height="350" fill="#071823" opacity=".22" pointer-events="none"/>${trail(map)}${map.tiles.map(t=>tileArt(t,map)).join('')}<g id="expeditionPlayer" class="exp-player" pointer-events="none"><ellipse cy="11" rx="16" ry="5" fill="#030813a0"/><ellipse cy="10" rx="20" ry="9" fill="${accent}" opacity=".65" stroke="#fff2bf" stroke-width="2"/><path d="M0-31 L6-39 0-45 -6-39Z" fill="#fce6ad" stroke="#172c2f" stroke-width="1.3"/>${avatar}</g></svg><div class="exp-site-overlays" aria-hidden="true">${Object.entries(map.sites).map(([site,t])=>`<span class="exp-site-label" data-landmark-label="${site}" style="left:${(t.x*50+25)/4.5}%;top:${(t.y*50+44)/3.5}%">${siteLabel[site as Site]}</span>`).join('')}</div>`;
}
