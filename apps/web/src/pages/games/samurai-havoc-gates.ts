export type GateDir=-1|1;
export type Gate={integrity:number;hitAt:number};
export type HavocGates={left:Gate;right:Gate};
export const HAVOC_GATE_INSET=65;
export const freshHavocGates=():HavocGates=>({left:{integrity:2,hitAt:-1},right:{integrity:2,hitAt:-1}});
export const gateAt=(gates:HavocGates,dir:GateDir)=>dir===-1?gates.left:gates.right;
// The fighter is held a few pixels inside the drawn gate.
export const gateLine=(dir:GateDir,width:number)=>dir===-1?HAVOC_GATE_INSET:width-HAVOC_GATE_INSET;
export function havocBounds(gates:HavocGates,width:number):[number,number]{
 return [gates.left.integrity?gateLine(-1,width)+7:16,gates.right.integrity?gateLine(1,width)-7:width-16];
}
export function hitHavocGate(gates:HavocGates,dir:GateDir,strength:1|2,at:number){
 const gate=gateAt(gates,dir);
 if(!gate.integrity)return null;
 gate.integrity=Math.max(0,gate.integrity-strength);gate.hitAt=at;
 return gate.integrity?'cracked':'broken';
}
