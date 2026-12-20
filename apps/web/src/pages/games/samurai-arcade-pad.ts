export type PadState={index:number;x:number;up:boolean;down:boolean;buttons:number};
export function readArcadePad(p:Gamepad):PadState{
 let buttons=0;
 for(let i=0;i<Math.min(p.buttons.length,16);i++)if(p.buttons[i]?.pressed)buttons|=1<<i;
 // Standard right/left D-pad buttons override drift on the left stick.
 const raw=Number.isFinite(p.axes[0])?Math.max(-1,Math.min(1,p.axes[0]!)):0;
 const dx=Number(Boolean(buttons&(1<<15)))-Number(Boolean(buttons&(1<<14)));
 const y=p.axes[1]??0,x=dx||(Math.abs(raw)<.24?0:Math.sign(raw)*(Math.abs(raw)-.24)/.76);
 return {index:p.index,x,up:y<-.55||Boolean(buttons&(1<<12)),down:y>.55||Boolean(buttons&(1<<13)),buttons};
}
