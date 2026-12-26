import type {MapData,Tile,Site,Terrain} from './hero-expedition-engine';
import type {Species,EvolutionPath} from './hero-evolution-engine';
import {palette,spriteFor} from './hero-evolution-art';
const TILE=128;
export const REALM_TERRAIN='/images/hero-evolution/realm-terrain.webp';
export const REALM_LANDMARKS='/images/hero-evolution/realm-landmarks.webp';
const terrainRow:Record<Terrain,number>={path:0,grass:1,water:2,rock:3,forest:4,crystal:5};
const siteRow:Record<Site,number>={camp:0,quest:1,relic:2,wild:3,dungeon:4,boss:5};
const realms=[['#172b31','#9a8464'],['#12304b','#9d9578'],['#402a30','#c18f5b'],['#142d25','#9f9167'],['#22183a','#a58c9f']] as const;
function crop(id:string,col:number,row:number,x=0,y=0,width=50,height=50){
 return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${col*TILE} ${row*TILE} ${TILE} ${TILE}" overflow="hidden" preserveAspectRatio="none" aria-hidden="true" pointer-events="none"><use href="#${id}"/></svg>`;
}
function tileArt(tile:Tile,map:MapData){
 const x=tile.x*50,y=tile.y*50,[deep,road]=realms[map.realm]!;
 const ground=crop('expTiles',map.realm,terrainRow[tile.terrain]);
 const site=tile.site? `<g data-site-icon="${tile.site}" pointer-events="none"><ellipse cx="25" cy="44" rx="20" ry="4" fill="#08111c" opacity=".42"/>${crop('expLandmarks',map.realm,siteRow[tile.site],2,1,46,46)}<circle class="exp-site-done" cx="42" cy="8" r="6" fill="#206949" stroke="#baffcc" stroke-width="1.4" visibility="hidden"/><path class="exp-site-done" d="M39 8l2 2 4-4" fill="none" stroke="#e6fff0" stroke-width="1.8" visibility="hidden"/></g>`:'';
 return `<g transform="translate(${x} ${y})"><rect width="50" height="50" fill="${tile.terrain==='path'?road:deep}"/>${ground}<rect x=".5" y=".5" width="49" height="49" rx="1" fill="none" stroke="${deep}" stroke-opacity=".18" pointer-events="none"/>${site}<rect data-world-x="${tile.x}" data-world-y="${tile.y}" data-terrain="${tile.terrain}" width="50" height="50" fill="transparent" pointer-events="all"/></g>`;
}
export function expeditionArt(map:MapData,hero:Species,stage:number,path?:EvolutionPath){
 const [deep]=realms[map.realm]!,accent=palette[hero.element][0],sprite=spriteFor(hero,stage,path);
 const avatar=sprite?`<svg x="-24" y="-38" width="48" height="48" viewBox="${sprite.col*sprite.cell} ${sprite.row*sprite.cell} ${sprite.cell} ${sprite.cell}" overflow="hidden"><image href="${sprite.url}" width="${sprite.cell*sprite.cols}" height="${sprite.cell*sprite.rows}" preserveAspectRatio="none"/></svg>`:`<circle cy="-5" r="12" fill="${accent}"/>`;
 return `<svg class="exp-map-svg" viewBox="0 0 450 350" role="img" aria-label="${map.name} mission ${map.zone+1} explorable map"><defs><image id="expTiles" href="${REALM_TERRAIN}" width="${5*TILE}" height="${6*TILE}" preserveAspectRatio="none"/><image id="expLandmarks" href="${REALM_LANDMARKS}" width="${5*TILE}" height="${6*TILE}" preserveAspectRatio="none"/></defs><rect width="450" height="350" fill="${deep}"/>${map.tiles.map(t=>tileArt(t,map)).join('')}<g id="expeditionPlayer" class="exp-player" pointer-events="none"><ellipse cy="11" rx="16" ry="5" fill="#030813a0"/><ellipse cy="10" rx="20" ry="9" fill="${accent}" opacity=".28" stroke="#fff2bf" stroke-width="1.5"/>${avatar}</g></svg>`;
}
