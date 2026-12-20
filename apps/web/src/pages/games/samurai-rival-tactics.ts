export type MasterMove='quick'|'heavy'|'low-kick'|'low-strike';
export type MasterIntent='pressure'|'feint'|'punish';
type Read={move:MasterMove;intent:MasterIntent;delay:number;label:string;state:string};
type Signal={gap:number;opponentHeight:number;opponentWhiffed:boolean;beat:number;rage:boolean};
export const MASTER_RIVAL_DIFFICULTY=4;
export const masterRecovery=(rage:boolean)=>rage?535:680;
const base:[MasterMove,string,string][]=[
 ['heavy','High feint · watch','rival-feint'],
 ['quick','Quick high · guard','high'],
 ['low-strike','Body strike · low guard','low'],
 ['heavy','Heavy high · duck or guard','high'],
 ['low-kick','Sweep · jump or low guard','low'],
];
export function chooseMasterRead({gap,opponentHeight,opponentWhiffed,beat,rage}:Signal):Read|null{
 if(gap<0||gap>42||opponentHeight>21)return null;
 if(opponentWhiffed)return gap<=31?
  {move:'quick',intent:'punish',delay:120,label:'Missed swing · rival closing in',state:'rival-punish'}:
  {move:'heavy',intent:'punish',delay:145,label:'Missed swing · heavy counter',state:'rival-punish'};
 if(opponentHeight>=9){
  return {move:'heavy',intent:'pressure',delay:168,label:'High kick · land out of range',state:'high'};
 }
 const [move,label,state]=base[Math.abs(beat)%base.length]!;
 const reach=move==='quick'?31:move==='low-strike'?26:move==='low-kick'||state==='rival-feint'?37:42;
 if(gap>reach)return null;
 if(state==='rival-feint')return {move,intent:'feint',delay:rage?145:180,label,state};
 return {move,intent:'pressure',delay:rage?146:182,label,state};
}
export function revealMasterFeint(rage:boolean):Read{
 return {move:'low-kick',intent:'pressure',delay:rage?140:176,label:'Feint! Sweep incoming · jump',state:'low'};
}
