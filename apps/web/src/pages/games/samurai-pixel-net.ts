export type Seat='host'|'guest';
export const PIXEL_ACTIONS=['quick','heavy','low-strike','low-kick','guard','special','jump','dash','flight'] as const;
export type PixelAction=typeof PIXEL_ACTIONS[number];
export const PIXEL_POSES=new Set(['idle','walk','jump','crouch','guard','guard-low','dash','flight','wind','quick','heavy','low-strike','low-kick','special','hit']);
export type NetFighter={x:number;y:number;face:1|-1;pose:string};
export type NetFrame={actors:[NetFighter,NetFighter];p1:number;p2:number;a1:number;a2:number;remaining:number;phase:'ready'|'live'|'done'};
type Packet={v:1;match:string;seq:number}&({type:'input';axis:number;crouch:boolean;actions:PixelAction[]}|{type:'frame';frame:NetFrame});
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
function inside(value:unknown,min:number,max:number):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max}
function isFighter(value:unknown):value is NetFighter{
 if(!value||typeof value!=='object')return false;
 const f=value as Partial<NetFighter>;
 return inside(f.x,0,384)&&inside(f.y,0,176)&&(f.face===1||f.face===-1)&&typeof f.pose==='string'&&PIXEL_POSES.has(f.pose);
}
function isFrame(value:unknown):value is NetFrame{
 if(!value||typeof value!=='object')return false;
 const f=value as Partial<NetFrame>;
 return Array.isArray(f.actors)&&f.actors.length===2&&f.actors.every(isFighter)&&[f.p1,f.p2,f.a1,f.a2].every(x=>inside(x,0,100))&&inside(f.remaining,0,90)&&(f.phase==='ready'||f.phase==='live'||f.phase==='done');
}
export function receivePixel(bytes:Uint8Array,sender:unknown,seat:Seat,match:string,last:number):Packet|null{
 if(bytes.length===0||bytes.length>700||sender!==(seat==='host'?'guest':'host'))return null;
 try{
  const p=JSON.parse(decoder.decode(bytes));
  if(!p||p.v!==1||p.match!==match||!Number.isSafeInteger(p.seq)||p.seq<=last||p.seq>1e7)return null;
  if(seat==='host'){
   if(p.type!=='input'||!inside(p.axis,-1,1)||typeof p.crouch!=='boolean'||!Array.isArray(p.actions)||p.actions.length>2||new Set(p.actions).size!==p.actions.length||!p.actions.every((x:PixelAction)=>PIXEL_ACTIONS.includes(x)))return null;
   return {v:1,match,seq:p.seq,type:'input',axis:p.axis,crouch:p.crouch,actions:p.actions};
  }
  if(p.type!=='frame'||!isFrame(p.frame))return null;
  const f:NetFrame=p.frame;
  return {v:1,match,seq:p.seq,type:'frame',frame:{actors:f.actors.map(a=>({x:a.x,y:a.y,face:a.face,pose:a.pose})) as NetFrame['actors'],p1:f.p1,p2:f.p2,a1:f.a1,a2:f.a2,remaining:f.remaining,phase:f.phase}};
 }catch{return null}
}
export function encodePixel(match:string,seq:number,value:{type:'input';axis:number;crouch:boolean;actions:PixelAction[]}|{type:'frame';frame:NetFrame}){
 return encoder.encode(JSON.stringify({v:1,match,seq,...value}));
}
