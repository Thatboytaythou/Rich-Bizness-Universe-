// Outfit builder uses garments included in the pinned fitted catalog.
// A recipe contains no account data, prices, entitlement, or external asset URL.
export const WARDROBE_OPTIONS={
 wardrobeMode:['outfits','mix'],
 fitTop:['oversized-tee','resort-shirt','utility-jacket','basketball-jersey','silk-blouse','linen-camp','football-jersey'],
 fitBottom:['baggy-jeans','tailored-trousers','cargo-pants','cargo-shorts','pencil-skirt','resort-shorts','woven-trousers'],
 fitShoes:['sneakers','oxfords','combat-boots'],
 fitColor:['original','onyx','forest','cream','wine','navy','slate'],
 fitBottomColor:['original','onyx','forest','cream','wine','navy','slate'],
 fitNeck:['none','gold-chain','fine-pendant','pearls','layered-gold','silk-scarf'],
 fitWrist:['none','gold-watch','silver-watch','wrist-beads'],
 fitRing:['none','gold-ring'],
 fitEyewear:['none','visor','aviators','cat-eye','square-shades']
} as const;
export const WARDROBE_LABELS:Record<string,string>={
 outfits:'Outfits',mix:'Build a fit','oversized-tee':'Oversized tee','resort-shirt':'Resort shirt','utility-jacket':'Utility jacket','basketball-jersey':'Basketball jersey','silk-blouse':'Silk blouse','linen-camp':'Linen camp shirt','football-jersey':'Football jersey',
 'baggy-jeans':'Baggy jeans','tailored-trousers':'Tailored trousers','cargo-pants':'Cargo pants','cargo-shorts':'Cargo shorts','pencil-skirt':'Pencil skirt','resort-shorts':'Resort shorts','woven-trousers':'Woven trousers',
 sneakers:'Sneakers',oxfords:'Oxfords','combat-boots':'Combat boots',
 original:'Original colors',onyx:'Onyx',forest:'Forest',cream:'Cream',wine:'Wine',navy:'Navy',slate:'Slate',
 'gold-chain':'Gold chain','fine-pendant':'Fine pendant',pearls:'Pearl necklace','layered-gold':'Layered gold chains','silk-scarf':'Silk neck scarf','wrist-beads':'Wrist beads','gold-watch':'Gold watch','silver-watch':'Silver watch','gold-ring':'Gold ring',visor:'Visor',aviators:'Aviators','cat-eye':'Cat-eye shades','square-shades':'Square shades'
};
export const WARDROBE_FIELDS:Record<keyof typeof WARDROBE_OPTIONS,string>={
 wardrobeMode:'Wardrobe mode',fitTop:'Top',fitBottom:'Bottom',fitShoes:'Shoes',fitColor:'Top color',fitBottomColor:'Bottom color',fitNeck:'Neckwear',fitWrist:'Wrist accessories',fitRing:'Ring',fitEyewear:'Eyewear'
};
export const FIT_COLORS:Record<string,string>={onyx:'#242629',forest:'#22503e',cream:'#d9c7a2',wine:'#713246',navy:'#253657',slate:'#506069'};
const tops={
 'oversized-tee':{id:'oversized_tee',color:'#264b3e',pattern:'jersey'},
 'resort-shirt':{id:'tropical_short_shirt',color:'#dbc6a7',pattern:'solid'},
 'utility-jacket':{id:'techwear_jacket',color:'#303a42',pattern:'techwear'},
 'basketball-jersey':{id:'basketball_jersey',color:'#1d4fa8',pattern:'sport_print'},
 'silk-blouse':{id:'silk_blouse',color:'#efe2cc',pattern:'satin'},
 'linen-camp':{id:'camp_shirt',color:'#ddccaa',pattern:'linen'},
 'football-jersey':{id:'football_shirt',color:'#234631',pattern:'sport_print'}
} as const;
const bottoms={
 'baggy-jeans':{id:'baggy_jeans',color:'#252e39',pattern:'solid'},
 'tailored-trousers':{id:'suit_trousers',color:'#25262a',pattern:'suiting'},
 'cargo-pants':{id:'techwear_pants',color:'#323a39',pattern:'solid'},
 'cargo-shorts':{id:'cargo_shorts',color:'#a8916a',pattern:'khaki'},
 'pencil-skirt':{id:'pencil_skirt_midi',color:'#292b34',pattern:'solid'},
 'resort-shorts':{id:'resort_shorts',color:'#a5a9a5',pattern:'linen'},
 'woven-trousers':{id:'trousers',color:'#25272e',pattern:'asooke'}
} as const;
const shoes={sneakers:'sneakers',oxfords:'oxfords','combat-boots':'combat_boots'} as const;
const necklaces={'gold-chain':'cuban_chain','fine-pendant':'fine_pendant',pearls:'pearl_necklace','layered-gold':'gold_chains','silk-scarf':'neck_scarf'};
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
   look.fitWrist==='gold-watch'?'watch_gold':look.fitWrist==='silver-watch'?'watch_silver':look.fitWrist==='wrist-beads'?'wrist_beads':null,
   look.fitRing==='gold-ring'?'gold_ring':null,
   get(eyewear,look.fitEyewear,'')
 ].filter((v):v is string=>typeof v==='string'&&v.length>0);
 return {outfit:'none',top:top.id,bottom:bottom.id,shoes:footwear,garmentStyles,accessories};
}

// One-tap outfit recipes, not extra profiles. Retain every non-wardrobe field.
export const STUDIO_LOOKS=[
 {id:'money-road',title:'Money Road',note:'Forest football jersey · denim · gold',colors:['#22503e','#242629','#c5a264'],top:'football-jersey',bottom:'baggy-jeans',shoes:'sneakers',topColor:'forest',bottomColor:'onyx',neck:'layered-gold',wrist:'wrist-beads',ring:'gold-ring',eyes:'none'},
 {id:'night-shift',title:'Night Shift',note:'Slate techwear · cargo · boots',colors:['#506069','#242629','#bac4ca'],top:'utility-jacket',bottom:'cargo-pants',shoes:'combat-boots',topColor:'slate',bottomColor:'onyx',neck:'none',wrist:'none',ring:'none',eyes:'visor'},
 {id:'rooftop',title:'Rooftop Social',note:'Cream linen · navy resort shorts',colors:['#d9c7a2','#253657','#c5a264'],top:'linen-camp',bottom:'resort-shorts',shoes:'oxfords',topColor:'cream',bottomColor:'navy',neck:'silk-scarf',wrist:'none',ring:'none',eyes:'aviators'},
 {id:'velvet-hour',title:'Velvet Hour',note:'Wine silk · woven trousers · pearls',colors:['#713246','#a28b59','#e7dbbd'],top:'silk-blouse',bottom:'woven-trousers',shoes:'oxfords',topColor:'wine',bottomColor:'original',neck:'pearls',wrist:'none',ring:'none',eyes:'cat-eye'},
 {id:'court-royal',title:'Court Royal',note:'Wine basketball jersey · forest cargos · gold',colors:['#713246','#22503e','#c5a264'],top:'basketball-jersey',bottom:'cargo-shorts',shoes:'sneakers',topColor:'wine',bottomColor:'forest',neck:'fine-pendant',wrist:'wrist-beads',ring:'gold-ring',eyes:'none'},
 {id:'studio-executive',title:'Studio Executive',note:'Cream silk · onyx tailoring · silver',colors:['#d9c7a2','#242629','#bac4ca'],top:'silk-blouse',bottom:'tailored-trousers',shoes:'oxfords',topColor:'cream',bottomColor:'onyx',neck:'fine-pendant',wrist:'silver-watch',ring:'none',eyes:'square-shades'},
 {id:'after-hours',title:'After Hours',note:'Navy utility jacket · wine cargos · gold',colors:['#253657','#713246','#c5a264'],top:'utility-jacket',bottom:'cargo-pants',shoes:'combat-boots',topColor:'navy',bottomColor:'wine',neck:'gold-chain',wrist:'gold-watch',ring:'gold-ring',eyes:'aviators'}
] as const;
export function studioLookPatch(id:string){
 const fit=STUDIO_LOOKS.find(x=>x.id===id);
 if(!fit)return null;
 return {wardrobeMode:'mix',fitTop:fit.top,fitBottom:fit.bottom,fitShoes:fit.shoes,fitColor:fit.topColor,fitBottomColor:fit.bottomColor,fitNeck:fit.neck,fitWrist:fit.wrist,fitRing:fit.ring,fitEyewear:fit.eyes} as const;
}
