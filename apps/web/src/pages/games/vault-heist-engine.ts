/** Original fictional security puzzles. All values are game mechanics, not real lock data. */
export const GLYPHS=['◆','✦','⬡','●','▲','✚'] as const;
export const GADGETS=['scanner','jammer','decoder','ghost'] as const;
export type Gadget=typeof GADGETS[number];
export type VaultAction={type:'pick'|'ring'|'relay';value:number}|{type:'tool';value:Gadget}|{type:'clear'|'pulse'|'submit'|'abort'|'pause'};
export const STAGES=[
 {name:'OBSIDIAN ENTRY',theme:'emerald',pulse:false,relay:false,reverse:false,copy:'Memorize the sequence. Align the cipher ring.'},
 {name:'CRYO LASER ARRAY',theme:'ice',pulse:true,relay:false,reverse:false,copy:'Lock the energy pulse inside the illuminated window.'},
 {name:'PRISM RELAY',theme:'violet',pulse:false,relay:true,reverse:false,copy:'Match the three illuminated glyphs in order.'},
 {name:'SOLAR REACTOR',theme:'amber',pulse:true,relay:true,reverse:true,copy:'Reverse the relay code, then stabilize the reactor pulse.'},
 {name:'CROWN VAULT',theme:'crimson',pulse:true,relay:true,reverse:false,copy:'Combine the ring, relay and pulse to claim the crown.'}
] as const;
export const stageFor=(round:number)=>STAGES[(Math.max(1,round)-1)%STAGES.length]!;
export function generateVault(level:number,difficulty:number,round:number,random:()=>number=Math.random){
 const list=Array.from({length:16},(_,i)=>i),len=Math.min(8,3+Math.ceil(level/2)+difficulty);
 for(let i=0;i<len;i++){const j=i+Math.min(15-i,Math.floor(random()*(16-i)));[list[i],list[j]]=[list[j]!,list[i]!];}
 const glyphs=Array.from({length:6},(_,i)=>i);for(let i=0;i<3;i++){const j=i+Math.min(5-i,Math.floor(random()*(6-i)));[glyphs[i],glyphs[j]]=[glyphs[j]!,glyphs[i]!];}
 return {pattern:list.slice(0,len),ringTarget:1+Math.min(6,Math.floor(random()*7)),relay:glyphs.slice(0,3),stage:stageFor(round)};
}
export const relayCode=(round:number,relay:number[])=>stageFor(round).reverse?[...relay].reverse():relay;
export const pulsePosition=(elapsed:number,difficulty:number)=>((Math.max(0,elapsed)%(1800-200*difficulty))/(1800-200*difficulty));
export const pulseWindow=(difficulty:number)=>({start:.5-(.19-.025*difficulty),end:.5+(.19-.025*difficulty)});
export const pulseHit=(position:number,difficulty:number)=>{const w=pulseWindow(difficulty);return position>=w.start&&position<=w.end;};
export function validVaultAction(raw:unknown):raw is VaultAction{
 if(!raw||typeof raw!=='object')return false;const a=raw as Record<string,unknown>;
 if(['clear','pulse','submit','abort','pause'].includes(String(a.type)))return true;
 if(a.type==='ring')return a.value===1||a.value===-1;
 if(a.type==='pick')return Number.isInteger(a.value)&&Number(a.value)>=0&&Number(a.value)<16;
 if(a.type==='relay')return Number.isInteger(a.value)&&Number(a.value)>=0&&Number(a.value)<6;
 return a.type==='tool'&&GADGETS.includes(a.value as Gadget);
}
export type VaultFrame={version:1;running:boolean;paused:boolean;difficulty:number;mode:string;level:number;round:number;score:number;streak:number;tokens:number;alarm:number;time:number;pattern:number[];input:number[];disabled:number[];ringStep:number;ringTarget:number;revealMs:number;jamMs:number;scanNode:number|null;inventory:Gadget[];roundTools:Gadget[];relay:number[];relayInput:number[];pulseDone:boolean;phase:number;feedback:string;result:string;guestSeen:Record<string,number>};
const int=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const num=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const arr=(v:unknown,min:number,max:number,limit:number)=>Array.isArray(v)&&v.length<=limit&&v.every(x=>int(x,min,max))&&new Set(v).size===v.length;
export function decodeVaultFrame(raw:unknown):VaultFrame|null{
 if(!raw||typeof raw!=='object')return null;const f=raw as VaultFrame;
 if(f.version!==1||typeof f.running!=='boolean'||typeof f.paused!=='boolean'||!int(f.difficulty,1,3)||!['campaign','survival','local','online'].includes(f.mode)||!int(f.level,1,100000)||!int(f.round,1,100000)||!int(f.score,0,2147483647)||!int(f.streak,0,100000)||!int(f.tokens,0,1000000)||!num(f.alarm,0,100)||!int(f.time,0,120)||!arr(f.pattern,0,15,8)||f.running&&f.pattern.length<4||!arr(f.input,0,15,8)||!arr(f.disabled,0,15,16)||!int(f.ringStep,0,7)||!int(f.ringTarget,0,7)||!num(f.revealMs,0,10000)||!num(f.jamMs,0,5000)||!(f.scanNode===null||int(f.scanNode,0,15))||!Array.isArray(f.inventory)||f.inventory.some(x=>!GADGETS.includes(x))||!Array.isArray(f.roundTools)||f.roundTools.some(x=>!GADGETS.includes(x))||!arr(f.relay,0,5,3)||f.running&&f.relay.length!==3||!arr(f.relayInput,0,5,3)||typeof f.pulseDone!=='boolean'||!num(f.phase,0,1)||typeof f.feedback!=='string'||f.feedback.length>240||typeof f.result!=='string'||f.result.length>100||!f.guestSeen||typeof f.guestSeen!=='object'||Array.isArray(f.guestSeen))return null;
 if(f.input.length>f.pattern.length||f.disabled.some(n=>f.pattern.includes(n))||f.relayInput.length>f.relay.length||Object.keys(f.guestSeen).length>8||Object.values(f.guestSeen).some(n=>!int(n,0,2147483647)))return null;
 return structuredClone(f);
}
