export type MasterMove='quick'|'heavy'|'low-kick'|'low-strike';
export type MasterIntent='pressure'|'feint'|'punish';
type Read={move:MasterMove;intent:MasterIntent;delay:number;label:string;state:string};
type Signal={gap:number;opponentHeight:number;opponentWhiffed:boolean;beat:number;rage:boolean};
export const MASTER_RIVAL_DIFFICULTY=4;
export const masterRecovery=(rage:boolean)=>rage?535:680;
const base:[MasterMove,string,string][]=[
 ['heavy','High feint · watch','rival-feint'],
 ['quick','Quick high · guard','high'],
 ['low-strike','Combo starter · low guard','low'],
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

export const AURA_BREAK_COST=24;
export const RIVAL_LAUNCH_BREAK_MS=220;
export function masterComboLink(from:string|null,distance:number,selfY:number,otherY:number):MasterMove|null{
 if(from==='low-strike'&&distance<=41&&selfY<3&&otherY<3)return 'heavy';
 if(from==='launch'&&distance<=46&&selfY>1&&otherY>1)return 'quick';
 return null;
}
export function auraBreakDecision(now:number,launchUntil:number,used:boolean,energy:number,y:number){
 if(launchUntil<=now||y<1)return 'unavailable' as const;
 if(used)return 'spent' as const;
 if(energy<AURA_BREAK_COST)return 'short' as const;
 return 'ready' as const;
}

// Boss Solo closes a small gap after a real grounded miss. Movement, the
// sweep, and its recovery still use the normal engine.
export const RIVAL_SWEEP_STEP_MS=120;
export const RIVAL_SWEEP_TELL_MS=238;
export const RIVAL_SWEEP_COOLDOWN_MS=2600;
export function rivalSweepStep(gap:number,reach:number){
 if(gap<24||gap>46||gap>reach+14)return 0;
 return Math.min(14,Math.max(6,gap-reach+7));
}
