export type GateDir=-1|1;
export type Gate={integrity:number;hitAt:number};
export type FloorImpact={x:number;at:number;force:number};
export type TerrainIntegrity=0|1|2;
export type TerrainProp={integrity:TerrainIntegrity;hitAt:number};
// Two fixed arena props. A finite tuple avoids match-length allocations or
// client-side randomness, and survives exactly as long as the round.
export type HavocGates={left:Gate;right:Gate;floor:FloorImpact[];props:[TerrainProp,TerrainProp]};
export const HAVOC_GATE_INSET=65;
export const HAVOC_FLOOR_MARKS=4;
export const freshHavocGates=():HavocGates=>({left:{integrity:2,hitAt:-1},right:{integrity:2,hitAt:-1},floor:[],props:[{integrity:2,hitAt:-1},{integrity:2,hitAt:-1}]});
export const gateAt=(gates:HavocGates,dir:GateDir)=>dir===-1?gates.left:gates.right;
// The fighter is held a few pixels inside the drawn gate.
export const gateLine=(dir:GateDir,width:number)=>dir===-1?HAVOC_GATE_INSET:width-HAVOC_GATE_INSET;
export function havocBounds(gates:HavocGates,width:number):[number,number]{
 return [gates.left.integrity?gateLine(-1,width)+7:16,gates.right.integrity?gateLine(1,width)-7:width-16];
}
// Only a genuine outward push through a solid boundary counts as contact.
export function gateFromKnockback(gates:HavocGates,width:number,from:number,to:number):GateDir|undefined{
 const [lo,hi]=havocBounds(gates,width);
 if(gates.left.integrity&&from>=lo&&to<lo)return -1;
 if(gates.right.integrity&&from<=hi&&to>hi)return 1;
}
export function hitHavocGate(gates:HavocGates,dir:GateDir,strength:1|2,at:number){
 const gate=gateAt(gates,dir);
 if(!gate.integrity)return null;
 gate.integrity=Math.max(0,gate.integrity-strength);gate.hitAt=at;
 return gate.integrity?'cracked':'broken';
}
// Marks survive only this round and are capped. A frame re-observing the
// same knockdown cannot fabricate another impact or restart its dust.
export function recordHavocFloorImpact(gates:HavocGates,x:number,at:number,force:number):boolean{
 if(!Number.isFinite(x)||!Number.isFinite(at)||!Number.isFinite(force))return false;
 if(gates.floor.some(mark=>mark.at===at&&Math.abs(mark.x-x)<20))return false;
 const mark={x,at,force:Math.max(.5,Math.min(1.8,force))};
 if(gates.floor.length>=HAVOC_FLOOR_MARKS)gates.floor.shift();
 gates.floor.push(mark);return true;
}

export const HAVOC_TERRAIN_RUBBLE_RADIUS=23;
export const HAVOC_TERRAIN_RUBBLE_PACE=.82;
export const terrainLine=(side:0|1,width:number)=>width*(side===0?.375:.625);
export const terrainStatus=(gates:HavocGates):[TerrainIntegrity,TerrainIntegrity]=>[gates.props[0].integrity,gates.props[1].integrity];
type TerrainStrike={side:0|1;integrity:TerrainIntegrity;result:'cracked'|'broken';x:number};

/**
 * Only the authoritative confirmed attack resolver should call this.
 * A strong impact has a wider blast radius; at most one nearest prop
 * is damaged per contact, and duplicate observations of the same contact
 * timestamp are harmless.
 */
export function strikeHavocTerrain(gates:HavocGates,width:number,x:number,at:number,strength:1|2):TerrainStrike|null{
 if(!Number.isFinite(width)||width<=0||!Number.isFinite(x)||x<0||x>width||!Number.isFinite(at)||at<0||!(strength===1||strength===2))return null;
 const radius=strength===2?34:24;
 let closest:0|1|undefined,best=Infinity;
 for(const i of [0,1] as const){
  const d=Math.abs(x-terrainLine(i,width));
  if(d<=radius&&d<best){closest=i;best=d;}
 }
 if(closest===undefined)return null;
 const prop=gates.props[closest];
 if(!prop.integrity||prop.hitAt===at)return null;
 prop.integrity=Math.max(0,prop.integrity-strength) as TerrainIntegrity;
 prop.hitAt=at;
 return {side:closest,integrity:prop.integrity,result:prop.integrity?'cracked':'broken',x:terrainLine(closest,width)};
}
/**
 * Broken stone leaves a visible, passable patch of rough ground. Only
 * ordinary grounded walking is affected (caller chooses this movement path);
 * airborne movement, knockback, flight and attack lunges are unchanged.
 */
export function havocTerrainPace(gates:HavocGates,width:number,x:number,y:number):number{
 if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(width)||width<=0||y>1)return 1;
 for(const i of [0,1] as const){
  if(gates.props[i].integrity===0&&Math.abs(x-terrainLine(i,width))<=HAVOC_TERRAIN_RUBBLE_RADIUS)return HAVOC_TERRAIN_RUBBLE_PACE;
 }
 return 1;
}

// Snapshot remains tiny and authoritative (two fixed props, no unbounded
// particle state). Age is in deciseconds; 6 means the 600 ms burst ended.
export type TerrainWire=[[TerrainIntegrity,number],[TerrainIntegrity,number]];
const terrainAge=(prop:TerrainProp,now:number)=>prop.integrity===2?-1:Number.isFinite(now)?Math.min(6,Math.max(0,Math.floor((now-prop.hitAt)/100))):6;
export const terrainWire=(gates:HavocGates,now:number):TerrainWire=>[
 [gates.props[0].integrity,terrainAge(gates.props[0],now)],
 [gates.props[1].integrity,terrainAge(gates.props[1],now)]
];
export function validTerrainWire(wire:unknown):wire is TerrainWire{
 return Array.isArray(wire)&&wire.length===2&&wire.every(p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<=2&&Number.isInteger(p[1])&&p[1]>=-1&&p[1]<=6&&((p[0]===2)===(p[1]===-1)));
}
export function terrainFromWire(wire:TerrainWire,now:number):HavocGates{
 const gates=freshHavocGates();
 if(!validTerrainWire(wire)||!Number.isFinite(now))return gates;
 for(const i of [0,1] as const){
  const [integrity,age]=wire[i];
  gates.props[i]={integrity,hitAt:age<0?-1:now-age*100};
 }
 return gates;
}
