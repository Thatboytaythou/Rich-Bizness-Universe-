// Outfit builder uses garments included in the pinned fitted catalog.
// A recipe contains no account data, prices, entitlement, or external asset URL.
export const WARDROBE_OPTIONS={
 wardrobeMode:['outfits','mix'],
 fitTop:['oversized-tee','resort-shirt','utility-jacket','basketball-jersey','silk-blouse'],
 fitBottom:['baggy-jeans','tailored-trousers','cargo-pants','cargo-shorts','pencil-skirt'],
 fitShoes:['sneakers','oxfords','combat-boots'],
 fitColor:['original','onyx','forest','cream','wine','navy','slate'],
 fitBottomColor:['original','onyx','forest','cream','wine','navy','slate'],
 fitNeck:['none','gold-chain','fine-pendant','pearls'],
 fitWrist:['none','gold-watch','silver-watch'],
 fitRing:['none','gold-ring'],
 fitEyewear:['none','visor','aviators','cat-eye','square-shades']
} as const;
export const WARDROBE_LABELS:Record<string,string>={
 outfits:'Outfits',mix:'Build a fit','oversized-tee':'Oversized tee','resort-shirt':'Resort shirt','utility-jacket':'Utility jacket','basketball-jersey':'Basketball jersey','silk-blouse':'Silk blouse',
 'baggy-jeans':'Baggy jeans','tailored-trousers':'Tailored trousers','cargo-pants':'Cargo pants','cargo-shorts':'Cargo shorts','pencil-skirt':'Pencil skirt',
 sneakers:'Sneakers',oxfords:'Oxfords','combat-boots':'Combat boots',
 original:'Original colors',onyx:'Onyx',forest:'Forest',cream:'Cream',wine:'Wine',navy:'Navy',slate:'Slate',
 'gold-chain':'Gold chain','fine-pendant':'Fine pendant',pearls:'Pearl necklace','gold-watch':'Gold watch','silver-watch':'Silver watch','gold-ring':'Gold ring',visor:'Visor',aviators:'Aviators','cat-eye':'Cat-eye shades','square-shades':'Square shades'
};
export const WARDROBE_FIELDS:Record<keyof typeof WARDROBE_OPTIONS,string>={
 wardrobeMode:'Wardrobe mode',fitTop:'Top',fitBottom:'Bottom',fitShoes:'Shoes',fitColor:'Top color',fitBottomColor:'Bottom color',fitNeck:'Necklace',fitWrist:'Watch',fitRing:'Ring',fitEyewear:'Eyewear'
};
export const FIT_COLORS:Record<string,string>={onyx:'#242629',forest:'#22503e',cream:'#d9c7a2',wine:'#713246',navy:'#253657',slate:'#506069'};
const tops={
 'oversized-tee':{id:'oversized_tee',color:'#264b3e',pattern:'jersey'},
 'resort-shirt':{id:'tropical_short_shirt',color:'#dbc6a7',pattern:'solid'},
 'utility-jacket':{id:'techwear_jacket',color:'#303a42',pattern:'techwear'},
 'basketball-jersey':{id:'basketball_jersey',color:'#1d4fa8',pattern:'sport_print'},
 'silk-blouse':{id:'silk_blouse',color:'#efe2cc',pattern:'satin'}
} as const;
const bottoms={
 'baggy-jeans':{id:'baggy_jeans',color:'#252e39',pattern:'solid'},
 'tailored-trousers':{id:'suit_trousers',color:'#25262a',pattern:'suiting'},
 'cargo-pants':{id:'techwear_pants',color:'#323a39',pattern:'solid'},
 'cargo-shorts':{id:'cargo_shorts',color:'#a8916a',pattern:'khaki'},
 'pencil-skirt':{id:'pencil_skirt_midi',color:'#292b34',pattern:'solid'}
} as const;
const shoes={sneakers:'sneakers',oxfords:'oxfords','combat-boots':'combat_boots'} as const;
const necklaces={'gold-chain':'cuban_chain','fine-pendant':'fine_pendant',pearls:'pearl_necklace'};
const eyewear={visor:'visor',aviators:'aviators','cat-eye':'sunglasses_sleek','square-shades':'sunglasses'};
const get=<T>(map:Record<string,T>,id:string|undefined,fallback:T)=>id&&Object.hasOwn(map,id)?map[id]!:fallback;

export function mixAndMatchWardrobe(look:Record<string,string>){
 if(look.wardrobeMode!=='mix')return null;
 const top=get(tops,look.fitTop,tops['oversized-tee']),bottom=get(bottoms,look.fitBottom,bottoms['baggy-jeans']);
 const footwear=get(shoes,look.fitShoes,shoes.sneakers),palette=get(FIT_COLORS,look.fitColor,''),bottomPalette=get(FIT_COLORS,look.fitBottomColor,'');
 const garmentStyles:Record<string,{color:string;pattern?:string}>={
   [top.id]:{color:palette||top.color,pattern:top.pattern},
   [bottom.id]:{color:bottomPalette||bottom.color,pattern:bottom.pattern}
 };
 const accessories=[
   get(necklaces,look.fitNeck,''),
   look.fitWrist==='gold-watch'?'watch_gold':look.fitWrist==='silver-watch'?'watch_silver':null,
   look.fitRing==='gold-ring'?'gold_ring':null,
   get(eyewear,look.fitEyewear,'')
 ].filter((v):v is string=>typeof v==='string'&&v.length>0);
 return {outfit:'none',top:top.id,bottom:bottom.id,shoes:footwear,garmentStyles,accessories};
}
