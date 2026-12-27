import type {Element} from './hero-evolution-engine';
import {palette} from './hero-evolution-art';
const patterns:Record<Element,string>={
 fire:'<path class="fx-wide" d="M17 150Q75 26 158 90Q199 9 288 66Q333 76 345 115L302 112 279 138 254 112 226 148 202 116Q136 168 85 134L48 173Z"/><path class="fx-core" d="M23 150Q94 57 151 103L186 53 223 76 248 54 287 77 323 108 289 106 277 124 252 107 230 130 209 105Q122 142 91 123Z"/><path class="fx-detail" d="M184 74 199 32 217 78M240 70 256 39 267 78M270 93 285 88 280 100M25 114 68 70 104 87M22 168 63 144 103 166"/>',
 water:'<path class="fx-wide" d="M14 152Q40 20 154 53Q209 69 175 113Q149 141 111 120Q150 114 146 89Q103 61 71 123Q197 75 321 126Q252 183 131 155Z"/><path class="fx-core" d="M22 140Q66 38 141 64Q180 77 166 105Q147 124 121 115Q150 102 120 84Q85 77 72 132Q180 97 308 127Q226 152 130 147Z"/><path class="fx-detail" d="M16 174Q145 142 235 163T344 148M39 91Q75 26 129 47M231 91Q280 98 338 126"/>',
 earth:'<path class="fx-wide" d="M14 160 43 100 69 148 104 39 142 138 174 83 193 126 226 16 263 141 302 66 332 154 346 160Z"/><path class="fx-core" d="M46 160 75 135 109 63 127 145 176 103 192 144 230 40 249 153 302 89 320 160Z"/><path class="fx-detail" d="M32 175 96 154 133 164 169 151 206 176 252 154 322 176M108 68 110 129 125 145M229 44 226 96 249 153"/>',
 air:'<path class="fx-wide" d="M28 66Q137 3 300 64Q343 86 279 109Q168 154 59 103Q27 86 89 66Q176 39 268 76Q316 94 201 121Q135 136 65 108Q137 163 249 141Q311 128 336 154Q279 182 161 165Q54 149 32 117Z"/><path class="fx-core" d="M31 64Q164 25 278 65Q312 81 267 97Q151 140 84 103Q120 87 230 90Q289 92 223 109Q149 123 92 104Q161 145 256 136Q294 130 332 154Q266 163 172 153Q87 142 31 113Z"/><path class="fx-detail" d="M10 57Q115 10 277 39M54 155Q179 193 329 151M22 94Q102 47 161 68"/>',
 light:'<path class="fx-wide" d="M180 0 195 47 225 12 224 60 274 42 244 85 344 90 249 107 285 155 223 132 219 180 190 138 180 180 166 138 137 175 139 130 72 154 112 109 10 90 112 76 75 28 139 55 137 12 166 49Z"/><circle class="fx-core" cx="180" cy="90" r="55"/><circle class="fx-detail" cx="180" cy="90" r="76"/><path class="fx-detail" d="M180 8V172M98 90H262M122 32 238 148M238 32 122 148"/>',
 dark:'<ellipse class="fx-wide" cx="180" cy="90" rx="108" ry="78"/><ellipse class="fx-hole" cx="180" cy="90" rx="68" ry="47"/><path class="fx-core" d="M52 105Q16 44 109 23Q209 0 291 56Q341 93 286 132Q211 186 105 150Q54 130 60 90Q73 58 141 49Q218 34 268 78Q289 103 248 119Q174 151 118 107Q97 90 132 72Q201 42 235 89Q249 107 204 114Q151 129 150 91Q194 70 210 93Q191 107 176 95Z"/><path class="fx-detail" d="M49 38 73 45 66 22M305 129 285 133 298 161"/>',
 volt:'<path class="fx-wide" d="M1 102 69 78 48 48 113 49 120 15 172 67 196 21 225 79 270 36 271 73 359 60 303 120 332 150 250 138 215 178 199 121 148 166 126 106 82 142 91 104Z"/><path class="fx-core" d="M4 101 103 83 67 54 127 65 131 27 180 81 196 37 227 95 264 51 261 89 351 67 282 117 316 139 245 126 218 158 200 107 157 149 135 96 92 132 106 94Z"/><path class="fx-detail" d="M31 36 82 51 100 18M244 21 266 30 287 13M186 168 172 137 144 170"/>',
 spirit:'<ellipse class="fx-wide" cx="180" cy="100" rx="124" ry="71"/><ellipse class="fx-detail" cx="180" cy="100" rx="105" ry="54"/><path class="fx-core" d="M180 11Q227 36 227 80Q225 96 249 114L215 107 204 156 180 130 156 156 145 107 111 114Q135 94 133 79Q134 36 180 11Z"/><path class="fx-hole" d="M149 74 171 80 161 89 147 84M188 80 211 74 213 85 198 89M169 104 191 104 180 117Z"/><path class="fx-detail" d="M85 100 180 44 275 100 180 156Z M180 29V171M52 100H308"/>'
};
export function elementalFx(element:Element,mega:boolean,target:'ally'|'rival'|'none'){
 const [metal,shadow,light]=palette[element],particles=Array.from({length:mega?20:9},(_,i)=>{const angle=(i/(mega?20:9))*Math.PI*2,x=180+Math.cos(angle)*(65+(i*29)%92),y=90+Math.sin(angle)*(34+(i*13)%43);return `<circle class="fx-spark" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${2+i%4}" style="--delay:${i*12}ms"/>`;}).join('');
 return `<svg class="evo-element-fx" viewBox="0 0 360 180" aria-hidden="true" data-element-fx="${element}" data-tier-fx="${mega?'mega':'art'}" style="--metal:${metal};--shadow:${shadow};--light:${light}"><g ${target==='ally'?'transform="translate(360 0) scale(-1 1)"':''}>${patterns[element]}${particles}</g></svg>`;
}
export function echoSprite(element:Element){
 const [metal,,light]=palette[element];return `<svg class="evo-echo-creature" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="33" fill="${metal}" opacity=".28"/><path d="M40 8Q62 16 60 34L72 49 57 45 58 67 40 57 24 69 23 48 8 49 21 33Q19 16 40 8Z" fill="${metal}" stroke="${light}" stroke-width="2"/><path d="M25 30 37 34 32 40 24 36M43 34 56 30 55 36 48 40Z" fill="${light}"/><path d="M33 49 47 49 40 56Z" fill="#18253f"/><circle cx="40" cy="40" r="38" fill="none" stroke="${light}" stroke-dasharray="4 5" opacity=".8"/></svg>`;
}

// The seven tier techniques have their own spatial choreography. A school
// determines materials; the move determines motion, silhouette and timing.
import {CARDS,species,masteryFor,masteryRole,type VisualBeat} from './hero-evolution-engine';
import {artFor,techniqueFor,type TechniqueSlot} from './hero-evolution-arts';
type Motion='dash'|'slash'|'beam'|'wave'|'pillars'|'shield'|'heal'|'ripple'|'vortex'|'cage'|'chain'|'plunge'|'phoenix'|'leviathan'|'avalanche'|'sunburst'|'rift'|'summon'|'wisp'|'host'|'legion'|'drain'|'guard'|'bind'|'swap'|'stagger'|'burn'|'echo'|'nova';
const schools:Record<Element,readonly [Motion,Motion,Motion,Motion,Motion,Motion,Motion]> = {
 fire:['dash','slash','vortex','phoenix','sunburst','pillars','nova'],
 water:['wave','heal','cage','leviathan','ripple','shield','nova'],
 earth:['dash','shield','beam','avalanche','pillars','wave','nova'],
 air:['slash','ripple','vortex','plunge','dash','cage','nova'],
 light:['dash','beam','chain','sunburst','ripple','heal','nova'],
 dark:['drain','cage','slash','rift','ripple','vortex','nova'],
 volt:['dash','cage','chain','plunge','shield','beam','nova'],
 spirit:['ripple','wisp','beam','echo','summon','host','legion']
};
const signatures={blast:'beam',pierce:'slash',barrier:'shield',renew:'heal',drain:'drain',stagger:'chain'} as const;
const cardMotions={attack:'beam',guard:'guard',heal:'heal',pierce:'slash',drain:'drain',swift:'dash'} as const;
export type Choreography={motion:Motion;name:string;element:Element;duration:number;impact:number;target:'ally'|'rival';variant:number;mega:boolean};
export function choreographyFor(beat:VisualBeat):Choreography{
 const actor=beat.before[beat.actor],s=species(actor.id)!;
 const cmd=beat.command;let motion:Motion='dash',name='Strike',target:Choreography['target']=beat.actor==='ally'?'rival':'ally',mega=false;
 if(beat.skipped){motion='stagger';name='Staggered';target=beat.actor;}
 else if(cmd==='strike')motion='dash';
 else if(cmd==='guard'){motion='guard';name='Guard';target=beat.actor;}
 else if(cmd==='bind'){motion='bind';name='Recruit';}
 else if(cmd.startsWith('swap:')){motion='swap';name='Switch fighter';target=beat.actor;}
 else if(cmd==='field-tick'){motion='ripple';name=beat.messages[0]?.split(' · ')[0]??'Realm pulse';target=beat.actor;}
 else if(cmd==='burn-tick'){motion='burn';name='Burn';target=beat.actor;}
 else if(cmd==='echo-tick'){motion='echo';name='Astral echo';}
 else if(cmd==='signature'){
  motion=signatures[s.technique];name=s.signature;
  // Creatures with breath signatures project from their head, and heavy
  // guardians raise shields rather than lunge like a swift striker.
  if(s.shape==='dragon'&&s.technique==='blast')motion='wave';
  if(s.technique==='barrier'||s.technique==='renew')target=beat.actor;
 }else if(cmd.startsWith('move:')){
  const slot=Number(cmd.slice(5)) as TechniqueSlot,m=techniqueFor(s,slot,actor.path);
  motion=actor.path==='guardian'&&slot===4?'shield':schools[s.element][slot-1]!;name=m.shortName;
 }else if(cmd.startsWith('art:')){
  const tier=Number(cmd.slice(4)) as 1|2|3;motion=actor.path==='guardian'&&tier>=2?'shield':schools[s.element][tier+3]!;name=artFor(s,tier,actor.path).name.split(' · ')[1]!;mega=tier===3;
 }else if(cmd.startsWith('card:')){
  const card=CARDS.find(x=>x.id===cmd.slice(5));if(card){motion=cardMotions[card.kind];name=card.name;if(card.kind==='heal'||card.kind==='guard')target=beat.actor;}
 }
 const mastery=!beat.skipped&&cmd!=='burn-tick'&&cmd!=='echo-tick'&&cmd!=='field-tick'?masteryFor(actor,cmd):undefined;
 if(mastery){name=mastery.name;mega=true;const role=masteryRole(actor.id,actor.path);
  if(role==='guardian'){motion='shield';target=beat.actor;}
  else if(role==='mystic'){motion=mastery.tier===3?'legion':mastery.tier===2?'host':'drain';target=mastery.tier>=2?beat.actor:target;}
  else if(role==='swift')motion=mastery.tier===3?'rift':'dash';
  else motion=mastery.tier===3?'nova':mastery.tier===2?'plunge':'slash';
 }
 // Distinct duration and impact frame, not just a tint. Fast actions keep
 // the game snappy; heavy abilities get a readable anticipation and impact.
 if(motion==='heal'||motion==='shield'||motion==='guard'||motion==='summon'||motion==='wisp'||motion==='host')target=beat.actor;
 const status=cmd==='burn-tick'||cmd==='echo-tick'||cmd==='field-tick';
 const duration=status?140:mega?550:motion==='stagger'?200:motion==='guard'||motion==='swap'?260:motion==='dash'||motion==='slash'?340:motion==='heal'||motion==='shield'||motion==='summon'||motion==='wisp'||motion==='host'?400:450;
 return {motion,name,element:s.element,duration,impact:Math.round(duration*(motion==='dash'?.48:mega?.62:.56)),target,variant:(s.id.split('').reduce((n,c)=>((n*31+c.charCodeAt(0))>>>0),0)%7),mega};
}
const path=(d:string,cls='ch-trace')=>'<path class="'+cls+'" d="'+d+'"/>';
const ring=(cx:number,cy:number,rx:number,ry=rx,cls='ch-ring')=>'<ellipse class="'+cls+'" cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'"/>';
const rock=(x:number,y:number,w:number,h:number)=>'<polygon class="ch-body" points="'+[x-w,y,x-w*.7,y-h*.78,x,y-h,x+w*.8,y-h*.55,x+w,y].join(' ')+'"/>';
const wing=(x:number,y:number,f:number)=>path('M'+x+' '+y+'q'+(-31*f)+' -44 '+(-74*f)+' -29l'+(31*f)+' 13 '+(-14*f)+' 12 '+(43*f)+' 2Z','ch-body');
function rays(x:number,y:number,count:number,r:number,inner:number,variant:number){
 return Array.from({length:count},(_,i)=>{const a=i*Math.PI*2/count+variant*.12;const x1=x+Math.cos(a)*inner,y1=y+Math.sin(a)*inner,x2=x+Math.cos(a)*r,y2=y+Math.sin(a)*r;return path('M'+x1.toFixed(1)+' '+y1.toFixed(1)+'L'+x2.toFixed(1)+' '+y2.toFixed(1),'ch-ray');}).join('');
}
const dashTrail=(x:number,y:number)=>path('M'+(x-125)+' '+(y+16)+'Q'+(x-58)+' '+(y-31)+' '+x+' '+y,'ch-wide')+path('M'+(x-81)+' '+(y+28)+'L'+(x-17)+' '+(y+10),'ch-trace');
const spiritShape=(x:number,y:number,size=1)=>'<g class="ch-spirit" transform="translate('+x+' '+y+') scale('+size+')">'+path('M0 -25Q23 -18 22 5L32 18 12 13 9 25 0 18 -9 25 -12 13 -32 18 -22 5Q-23 -18 0 -25Z','ch-body')+path('M-12 -4L-3 0 -10 4M12 -4L3 0 10 4','ch-trace')+'</g>';
function scene(m:Motion,tx:number,v:number,element:Element){
 const x=tx,y=103+v%3*4;
 switch(m){
 case 'dash':return '<g class="ch-travel">'+dashTrail(x,y)+path('M'+(x-11)+' '+(y-20)+'L'+(x+19)+' '+y+' '+(x-11)+' '+(y+20),'ch-trace')+'</g>'+rays(x,y,7,43,9,v);
 case 'slash':return '<g class="ch-swing">'+path('M'+(x-57)+' '+(y-51)+'Q'+(x+55)+' '+(y-34)+' '+(x+49)+' '+(y+43)+'Q'+(x+24)+' '+(y-11)+' '+(x-57)+' '+(y-51)+'Z','ch-body')+path('M'+(x-41)+' '+(y+41)+'Q'+(x+29)+' '+(y+8)+' '+(x+48)+' '+(y-43),'ch-trace')+'</g>'+rays(x,y,5,53,24,v);
 case 'beam':return '<g class="ch-beam">'+path('M93 111L'+(x+66)+' '+(y-5),'ch-wide')+path('M93 111L'+(x+66)+' '+(y-5),'ch-trace')+ring(x,y,23,38)+'</g>'+rays(x,y,6,44,12,v);
 case 'wave':return '<g class="ch-travel">'+path('M70 136Q98 35 162 82T'+(x+50)+' 91L'+(x+37)+' 137Q'+(x-25)+' 113 153 145T70 136Z','ch-body')+path('M92 121Q111 66 155 100T'+(x+44)+' 101','ch-trace')+'</g>'+ring(x,145,72,10);
 case 'pillars':return '<g class="ch-rise">'+[0,1,2,3,4].map(i=>rock(x-65+i*27,146,16+(i*v)%10,44+(i*19+v*9)%62)).join('')+'</g>'+ring(x,146,77,14)+rays(x,y,8,63,17,v);
 case 'shield':case 'guard':return '<g class="ch-rise">'+path('M'+x+' 50L'+(x+46)+' 70V109Q'+(x+38)+' 139 '+x+' 155Q'+(x-38)+' 139 '+(x-46)+' 109V70Z','ch-body')+path('M'+x+' 65V134M'+(x-27)+' 91H'+(x+27),'ch-trace')+ring(x,145,52,11)+'</g>';
 case 'heal':return '<g class="ch-rise">'+ring(x,142,48,13)+ring(x,105,36,37)+[0,1,2,3,4].map(i=>{const cx=x-39+(i*23+v*5)%80,cy=72+(i*19)%52;return path('M'+(cx-7)+' '+cy+'H'+(cx+7)+'M'+cx+' '+(cy-7)+'V'+(cy+7),'ch-trace');}).join('')+'</g>';
 case 'ripple':return '<g class="ch-pulse">'+ring(x,y,25,15)+ring(x,y,48,31)+ring(x,y,70,47)+rays(x,y,6,52,10,v)+'</g>';
 case 'vortex':return '<g class="ch-spin">'+path('M'+(x-69)+' 68Q'+(x+54)+' 22 '+(x+70)+' 75T'+(x-54)+' 102Q'+(x-71)+' 131 '+(x+60)+' 134','ch-wide')+path('M'+(x-64)+' 78Q'+(x+86)+' 49 '+(x+52)+' 90Q'+(x-77)+' 115 '+(x+38)+' 148','ch-trace')+ring(x,145,58,11)+'</g>';
 case 'cage':return '<g class="ch-rise">'+ring(x,y-27,37,14)+ring(x,y+40,37,14)+[-28,-10,10,28].map(i=>path('M'+(x+i)+' '+(y-26)+'V'+(y+40),'ch-trace')).join('')+path('M'+(x-44)+' '+(y-27)+'L'+x+' '+(y-58)+' '+(x+44)+' '+(y-27),'ch-trace')+'</g>';
 case 'chain':return '<g class="ch-chain">'+path('M83 103L132 62 127 106 176 82 166 116 '+(x-28)+' 75 '+(x-37)+' 126 '+(x+26)+' 93','ch-wide')+path('M83 103L132 62 127 106 176 82 166 116 '+(x-28)+' 75 '+(x-37)+' 126 '+(x+26)+' 93','ch-trace')+'</g>'+rays(x,y,10,57,15,v);
 case 'plunge':return '<g class="ch-fall">'+path('M'+(x-44)+' 10L'+(x+35)+' 10 '+(x+24)+' 87 '+x+' 142 '+(x-23)+' 87Z','ch-body')+path('M'+x+' 11V135','ch-trace')+'</g>'+ring(x,146,75,17)+rays(x,135,9,58,10,v);
 case 'phoenix':return '<g class="ch-fall">'+wing(x-10,72,1)+wing(x+10,72,-1)+path('M'+x+' 17Q'+(x+27)+' 58 '+(x+7)+' 92L'+(x+27)+' 119 '+x+' 146 '+(x-27)+' 119 '+(x-7)+' 92Q'+(x-27)+' 58 '+x+' 17Z','ch-body')+path('M'+(x-7)+' 56L'+x+' 67 '+(x+7)+' 56M'+x+' 92V130','ch-trace')+'</g>'+ring(x,146,70,16);
 case 'leviathan':return '<g class="ch-travel">'+path('M58 139Q82 45 145 80T'+(x-12)+' 70Q'+(x+45)+' 49 '+(x+59)+' 100L'+(x+34)+' 95 '+(x+19)+' 115Q'+(x-10)+' 86 183 128T58 139Z','ch-body')+path('M'+(x+13)+' 81L'+(x+24)+' 85M77 132Q118 77 160 99T'+(x+2)+' 94','ch-trace')+'</g>'+ring(x,143,79,13);
 case 'avalanche':return '<g class="ch-fall">'+[0,1,2,3,4].map(i=>rock(x-66+i*31,117-(i%3)*18,20+(i+v)%10,31+(i*13)%34)).join('')+'</g>'+ring(x,147,77,18)+rays(x,137,9,65,13,v);
 case 'sunburst':return '<g class="ch-spin">'+ring(x,82,21)+ring(x,82,48)+rays(x,82,12,69,22,v)+path('M'+x+' 92V149','ch-wide')+'</g>'+ring(x,145,58,10);
 case 'rift':return '<g class="ch-spin">'+ring(x,y,52,65,'ch-body')+ring(x,y,33,43,'ch-hole')+path('M'+(x-41)+' 46L'+(x+12)+' 82 '+(x-13)+' 115 '+(x+43)+' 158','ch-trace')+'</g>'+rays(x,y,8,68,43,v);
 case 'wisp':return '<g class="ch-rise">'+ring(95,141,35,10)+spiritShape(95,89,.8)+path('M118 109Q175 74 264 107','ch-trace')+'</g>';
 case 'host':return '<g class="ch-rise">'+ring(95,141,58,18)+spiritShape(63,96,.72)+spiritShape(95,68)+spiritShape(127,96,.72)+path('M68 138Q95 31 126 138','ch-trace')+'</g>'+ring(95,95,57,49);
 case 'legion':return '<g class="ch-rise">'+ring(180,147,145,16)+[0,1,2,3].map(i=>spiritShape(72+i*72,86+(i%2)*17,.86)).join('')+'</g><g class="ch-pulse">'+ring(180,89,102,73)+rays(180,89,12,145,68,v)+'</g>';
 case 'summon':return '<g class="ch-rise">'+ring(95,141,49,15)+spiritShape(95,86)+spiritShape(141,103,.65)+path('M120 108Q174 38 '+x+' '+y,'ch-trace')+'</g>';
 case 'drain':return '<g class="ch-drain">'+path('M'+x+' '+y+'Q178 30 92 101T84 137','ch-wide')+path('M'+x+' '+y+'Q178 30 92 101T84 137','ch-trace')+ring(92,107,24,38)+'</g>'+ring(x,y,22);
 case 'bind':return '<g class="ch-spin">'+ring(x,y,50,61)+ring(x,y,64,43)+path('M'+x+' 34L'+(x+57)+' '+y+' '+x+' 173 '+(x-57)+' '+y+'Z','ch-trace')+'</g>';
 case 'swap':return '<g class="ch-rise">'+ring(x,142,42,12)+path('M'+(x-33)+' 138L'+(x-14)+' 38M'+(x+33)+' 138L'+(x+14)+' 38','ch-wide')+'</g>';
 case 'stagger':return '<g class="ch-spin">'+ring(x,55,36,12)+rays(x,55,5,39,22,v)+'</g>';
 case 'burn':return '<g class="ch-rise">'+path('M'+(x-27)+' 144Q'+(x-58)+' 109 '+(x-15)+' 71Q'+(x+4)+' 111 '+(x+12)+' 54Q'+(x+52)+' 105 '+(x+27)+' 144Z','ch-body')+'</g>';
 case 'echo':return '<g class="ch-travel">'+spiritShape(x-38,y-24,.74)+path('M'+(x-64)+' '+y+'Q'+(x-31)+' '+(y-57)+' '+x+' '+y,'ch-trace')+'</g>';
 case 'nova':return '<g class="ch-pulse">'+ring(180,90,47)+ring(180,90,98,72)+rays(180,90,16,145,56,v)+'</g><g class="ch-element-art">'+patterns[element]+'</g>';
 }
}
export function choreographedFx(recipe:Choreography,actor:VisualBeat['actor']){
 const {motion,element,target,variant,mega}=recipe,[metal,shadow,light]=palette[element];
 const mirror=actor==='rival',tx=target===actor?96:264;
 const particles=Array.from({length:mega?18:7},(_,i)=>{const a=i*Math.PI*2/(mega?18:7)+variant*.31,r=(mega?69:30)+(i*13)%21;return '<circle class="ch-spark" cx="'+(tx+Math.cos(a)*r).toFixed(1)+'" cy="'+(105+Math.sin(a)*r*.6).toFixed(1)+'" r="'+(1.5+i%3)+'" style="--delay:'+i*9+'ms"/>';}).join('');
 // No generated IDs or filters, keeping multiple simultaneous beat SVGs
 // safe and bounded on phones. Mirror around the scene rather than each path.
 return '<svg class="evo-choreography" viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true" data-motion="'+motion+'" data-element-fx="'+element+'" data-tier-fx="'+(mega?'mega':'art')+'" style="--metal:'+metal+';--shadow:'+shadow+';--light:'+light+'"><g '+(mirror?'transform="translate(360 0) scale(-1 1)"':'')+'>'+scene(motion,tx,variant,element)+particles+'</g></svg>';
}
