import {isForgeWireId,type ForgeWireId} from './samurai-forge-wire.ts';
import {FUSION_ACTIONS,FUSION_SCHOOLS} from './samurai-fusions.ts';
import {SKILL_CAST_ACTIONS} from './samurai-active-skills.ts';
import {appearances} from './samurai-pixel-roster.ts';
import {treeNeeds} from './samurai-skill-trees.ts';
export const PIXEL_FIGHTERS=appearances;
export type PixelFighterId=typeof PIXEL_FIGHTERS[number]|ForgeWireId;
export const isPixelFighter=(v:unknown):v is PixelFighterId=>typeof v==='string'&&((PIXEL_FIGHTERS as readonly string[]).includes(v)||isForgeWireId(v));
export type Seat='host'|'guest';
export const PIXEL_ACTIONS=['quick','heavy','low-strike','low-kick','guard','special','jump','dash','flight','technique','ultimate','awaken','throw',...SKILL_CAST_ACTIONS,'skill-next','skill-prev',...FUSION_ACTIONS] as const;
export type PixelAction=typeof PIXEL_ACTIONS[number];
export const PIXEL_POSES=new Set(['idle','walk','jump','crouch','guard','guard-low','dash','flight','wind','quick','heavy','low-strike','low-kick','special','fusion-cast','fusion-sky','fusion-ground','dragon-upper','cyclone-heel','fade-palm','twin-palm','comet-heel','spring-kick','hit','knockdown','phantom-sweep','launcher','air-follow','air-volley','rift-elbow','sky-chase-strike','skyfall','crosswind','flash-cut','flash-return','iron-break','orbit-slam','comet-rise','comet-crash','rift-throw','rift-lift','rift-sweep','moon-breaker','chase-strike','rush-entry','rush-low','rush-finish']);
const contactKinds=['guard','guard-low','air','low','high'] as const;
export type PixelContact={stamp:number;kind:typeof contactKinds[number];power:number};
export const PIXEL_HINTS=['none','fusion','escape','chase','sweep','slip','return','orbit','rise','crash','launch','air','low','iron','rift','palm','heel','spring','elbow','end-air','end-crash','crosswind-chase','chase-strike','rush-ready','rush-low','rush-finish'] as const;
export type PixelHint=typeof PIXEL_HINTS[number];
export const PIXEL_SCHOOLS=['none','earth','water','air','fire','light','dark','necromancer','summoner'] as const;
export type PixelSchool=typeof PIXEL_SCHOOLS[number];
export type PixelBuild={school:PixelSchool;skills:number;slot:number};
export function validPixelBuild(s:unknown,mask:unknown):s is PixelSchool{
 return typeof s==='string'&&(PIXEL_SCHOOLS as readonly string[]).includes(s)&&Number.isInteger(mask)&&typeof mask==='number'&&mask>=0&&mask<=1023&&(s!=='none'||mask===0)&&treeNeeds.every((deps,i)=>!(mask&(1<<i))||deps.every(n=>Boolean(mask&(1<<n))));
}
export function validSkillSlot(s:unknown,mask:unknown,slot:unknown):slot is number{
 return validPixelBuild(s,mask)&&typeof mask==='number'&&Number.isInteger(slot)&&typeof slot==='number'&&(slot===-1||s!=='none'&&slot>=0&&slot<10&&Boolean(mask&(1<<slot)));
}
export type PixelFx={stamp:number;kind:Exclude<PixelSchool,'none'>;x:number;y:number;face:1|-1;impact:boolean;ultimate:boolean};
export type NetFighter={x:number;y:number;face:1|-1;pose:string;fighter:PixelFighterId;hint:PixelHint;combo:number;rush:number;school:PixelSchool;skills:number;slot:number;fp:number;fc:number;sc:number[];cd:[number,number,number,number,number];wind:string;progress:number;contact:PixelContact|null;reverse:boolean};
export type NetFrame={actors:[NetFighter,NetFighter];p1:number;p2:number;a1:number;a2:number;remaining:number;phase:'ready'|'live'|'done';fx:PixelFx[]};
export type PixelInput={action:PixelAction;axis:number;crouch:boolean};
type Packet={v:13;match:string;seq:number}&({type:'input';axis:number;crouch:boolean;actions:PixelInput[];fighter:PixelFighterId;build:PixelBuild}|{type:'frame';frame:NetFrame});
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
function inside(value:unknown,min:number,max:number):value is number{return typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max}
function isFighter(value:unknown):value is NetFighter{
 if(!value||typeof value!=='object')return false;
 const f=value as Partial<NetFighter>;
 return inside(f.x,0,384)&&inside(f.y,0,176)&&(f.face===1||f.face===-1)&&typeof f.pose==='string'&&PIXEL_POSES.has(f.pose)&&isPixelFighter(f.fighter)&&validSkillSlot(f.school,f.skills,f.slot)&&Number.isInteger(f.fp)&&inside(f.fp,-1,7)&&(f.fp===-1||f.school!=='none'&&FUSION_SCHOOLS[f.fp]!==f.school)&&Number.isInteger(f.fc)&&inside(f.fc,0,70)&&Array.isArray(f.sc)&&f.sc.length===11&&f.sc.every(n=>Number.isInteger(n)&&inside(n,0,50))&&Array.isArray(f.cd)&&f.cd.length===5&&f.cd.every(n=>Number.isInteger(n)&&inside(n,0,120))&&!!f.hint&&PIXEL_HINTS.includes(f.hint)&&Number.isInteger(f.combo)&&inside(f.combo,0,99)&&Number.isInteger(f.rush)&&inside(f.rush,0,3)&&typeof f.reverse==='boolean'&&typeof f.wind==='string'&&(f.wind===''||PIXEL_POSES.has(f.wind))&&inside(f.progress,0,1)&&(f.contact===null||!!f.contact&&inside(f.contact.stamp,0,150000)&&contactKinds.includes(f.contact.kind)&&inside(f.contact.power,0,1));
}
function isFx(value:unknown):value is PixelFx{
 if(!value||typeof value!=='object')return false;const f=value as Partial<PixelFx>;
 return Number.isInteger(f.stamp)&&inside(f.stamp,1,1e5)&&f.kind!==undefined&&(f.kind as unknown)!=='none'&&validPixelBuild(f.kind,0)&&inside(f.x,0,384)&&inside(f.y,0,176)&&(f.face===1||f.face===-1)&&typeof f.impact==='boolean'&&typeof f.ultimate==='boolean';
}
function isFrame(value:unknown):value is NetFrame{
 if(!value||typeof value!=='object')return false;
 const f=value as Partial<NetFrame>;
 return Array.isArray(f.actors)&&f.actors.length===2&&f.actors.every(isFighter)&&[f.p1,f.p2,f.a1,f.a2].every(x=>inside(x,0,100))&&Array.isArray(f.fx)&&f.fx.length<=3&&f.fx.every(isFx)&&inside(f.remaining,0,150)&&(f.phase==='ready'||f.phase==='live'||f.phase==='done');
}
export function receivePixel(bytes:Uint8Array,sender:unknown,seat:Seat,match:string,last:number):Packet|null{
 if(bytes.length===0||bytes.length>1200||sender!==(seat==='host'?'guest':'host'))return null;
 try{
  const p=JSON.parse(decoder.decode(bytes));
  if(!p||p.v!==13||p.match!==match||!Number.isSafeInteger(p.seq)||p.seq<=last||p.seq>1e7)return null;
  if(seat==='host'){
   if(p.type!=='input'||!isPixelFighter(p.fighter)||!p.build||!validSkillSlot(p.build.school,p.build.skills,p.build.slot)||!inside(p.axis,-1,1)||typeof p.crouch!=='boolean'||!Array.isArray(p.actions)||p.actions.length>2||new Set(p.actions.map((x:PixelInput)=>x?.action)).size!==p.actions.length||!p.actions.every((x:PixelInput)=>x&&PIXEL_ACTIONS.includes(x.action)&&inside(x.axis,-1,1)&&typeof x.crouch==='boolean'))return null;
   return {v:13,match,seq:p.seq,type:'input',fighter:p.fighter,build:{school:p.build.school,skills:p.build.skills,slot:p.build.slot},axis:p.axis,crouch:p.crouch,actions:p.actions.map((x:PixelInput)=>({action:x.action,axis:x.axis,crouch:x.crouch}))};
  }
  if(p.type!=='frame'||!isFrame(p.frame))return null;
  const f:NetFrame=p.frame;
  return {v:13,match,seq:p.seq,type:'frame',frame:{actors:f.actors.map(a=>({x:a.x,y:a.y,face:a.face,pose:a.pose,fighter:a.fighter,hint:a.hint,combo:a.combo,rush:a.rush,school:a.school,skills:a.skills,slot:a.slot,fp:a.fp,fc:a.fc,sc:a.sc,cd:a.cd,wind:a.wind,progress:a.progress,reverse:a.reverse,contact:a.contact?{stamp:a.contact.stamp,kind:a.contact.kind,power:a.contact.power}:null})) as NetFrame['actors'],p1:f.p1,p2:f.p2,a1:f.a1,a2:f.a2,remaining:f.remaining,phase:f.phase,fx:f.fx.map(a=>({stamp:a.stamp,kind:a.kind,x:a.x,y:a.y,face:a.face,impact:a.impact,ultimate:a.ultimate}))}};
 }catch{return null}
}
export function encodePixel(match:string,seq:number,value:{type:'input';axis:number;crouch:boolean;actions:PixelInput[];fighter:PixelFighterId;build:PixelBuild}|{type:'frame';frame:NetFrame}){
 let bytes=encoder.encode(JSON.stringify({v:13,match,seq,...value}));
 if(value.type==='frame'&&bytes.length>1200){
  // State, health, input hints and charge are authoritative. In a maximum-size
  // snapshot, discard the oldest optional FX only, never the state itself.
  for(let n=1;n<=value.frame.fx.length&&bytes.length>1200;n++){
   bytes=encoder.encode(JSON.stringify({v:13,match,seq,...value,frame:{...value.frame,fx:value.frame.fx.slice(n)}}));
  }
 }
 return bytes;
}
