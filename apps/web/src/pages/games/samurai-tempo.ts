// Grounded melee only. Dashes, spells and launch sequences own their clocks.
const accelerated=new Set(['normal','twin-palm','flash-cut','rush-low','rush-finish','rift-elbow','moon-link']);
export function strikeTempo(kind:string,variant:string,linked:boolean,wind:number){
 if(!accelerated.has(variant)||!['quick','heavy','low-strike','low-kick'].includes(kind))
  return {wind,recovery:1};
 const kick=kind==='heavy'||kind==='low-kick';
 return {wind:Math.min(wind,Math.max(54,wind*(linked?.76:kick?.86:.84))),recovery:.94};
}
