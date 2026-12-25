// Visual replay captures the same render arguments that the arena actually used.
// No input simulation, fake combat, XP, online claims, account tokens or upload.
import {pixelStage} from './samurai-pixel-stage';
type Draw=ReturnType<typeof pixelStage>;
export type ReplayArgs=Parameters<Draw>;
export type ReplayFrame={at:number;hp:[number,number];aura:[number,number];timer:number;args:ReplayArgs};
export type ReplayRecord={version:1;id:string;created:number;title:string;partial:boolean;frames:ReplayFrame[]};
const MAX=7_000_000,MAX_FRAMES=2300,STEP=84,KEEP=4;
export class MatchReplayCapture {
 private frames:ReplayFrame[]=[];private bytes=0;private lastSize=0;private last=-Infinity;private clipped=false;
 constructor(readonly scope:string,readonly key:string,readonly title:string,private partial:boolean){}
 capture(frame:ReplayFrame,force=false){
  // Sample the first frame of damage between regular samples. A short
  // minimum interval bounds the cost of simultaneous multi-hit attacks.
  const prev=this.frames.at(-1);
  const impact=prev&&(frame.hp[0]<prev.hp[0]||frame.hp[1]<prev.hp[1]);
  if(!force&&frame.at-this.last<(impact?32:STEP))return;
  if(this.clipped)return;
  try{
   const raw=JSON.stringify(frame);
   const replace=!!prev&&frame.at===this.last;
   const size=this.bytes+raw.length-(replace?this.lastSize:0);
   if(size>MAX||(!replace&&this.frames.length>=MAX_FRAMES)){this.clipped=true;return;}
   const copy=JSON.parse(raw) as ReplayFrame;
   if(this.frames.length&&copy.at<this.last){this.clipped=true;return;}
   if(this.frames.length&&copy.at===this.last)this.frames.pop();
   this.frames.push(copy);this.bytes=size;this.lastSize=raw.length;this.last=copy.at;
  }catch{this.clipped=true;}
 }
 finish():ReplayRecord|null{
  if(this.frames.length<2||this.frames.at(-1)!.at<=this.frames[0]!.at)return null;
  return {version:1,id:crypto.randomUUID(),created:Date.now(),title:this.title,partial:this.partial||this.clipped,frames:this.frames};
 }
}
function database():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{const req=indexedDB.open('rb-havoc-replay-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('replays');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Replay storage blocked'));
 });
}
export async function saveReplay(scope:string,record:ReplayRecord):Promise<void>{
 const db=await database();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction('replays','readwrite'),store=tx.objectStore('replays'),req=store.get(scope);
  req.onsuccess=()=>{const prior=Array.isArray(req.result)?req.result as ReplayRecord[]:[];store.put([record,...prior.filter(r=>r.id!==record.id)].slice(0,KEEP),scope);};
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
export async function listReplays(scope:string):Promise<ReplayRecord[]>{
 const db=await database();
 try{return await new Promise((resolve,reject)=>{const req=db.transaction('replays','readonly').objectStore('replays').get(scope);req.onsuccess=()=>resolve(Array.isArray(req.result)?req.result.filter((r:ReplayRecord)=>r?.version===1&&Array.isArray(r.frames)&&r.frames.length>=2).slice(0,KEEP):[]);req.onerror=()=>reject(req.error);});}finally{db.close();}
}
export async function deleteReplay(scope:string,id:string):Promise<void>{
 const db=await database();
 try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('replays','readwrite'),store=tx.objectStore('replays'),req=store.get(scope);req.onsuccess=()=>store.put((Array.isArray(req.result)?req.result as ReplayRecord[]:[]).filter(r=>r.id!==id),scope);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
}
export function replayIndex(frames:readonly ReplayFrame[],at:number){
 let lo=0,hi=frames.length-1;
 while(lo<hi){const mid=(lo+hi+1)>>1;if(frames[mid]!.at<=at)lo=mid;else hi=mid-1;}
 return lo;
}
export function createReplayPlayer(canvas:HTMLCanvasElement,paint:(frame:ReplayFrame,elapsed:number,duration:number,playing:boolean)=>void){
 const draw=pixelStage(canvas);
 let record:ReplayRecord|null=null,pos=0,last=0,raf=0,playing=false,speed=1,epoch=0;
 function render(){
  if(!record)return;
  const frames=record.frames,start=frames[0]!.at,duration=frames.at(-1)!.at-start;
  const at=pos>=duration-.001?frames.at(-1)!.at:start+pos,i=replayIndex(frames,at),f=frames[i]!,next=frames[i+1],args=[...f.args] as ReplayArgs;
  if(next&&next.at>f.at){const fraction=Math.min(1,(at-f.at)/(next.at-f.at));args[0]=f.args[0].map((v,j)=>{const n=next.args[0][j];return n&&v.pose===n.pose?{...v,x:v.x+(n.x-v.x)*fraction,y:v.y+(n.y-v.y)*fraction}:v;});}
  // Interpolate the recorded fight clock, including hit-stop and slow motion.
  const blend=next&&next.at>f.at?Math.min(1,Math.max(0,(at-f.at)/(next.at-f.at))):0;
  args[1]=f.args[1]+(next?Math.max(0,next.args[1]-f.args[1])*blend:0);args[7]=epoch;args[10]=0;args[12]=3;args[18]=2;
  draw(...args);paint(f,pos,duration,playing);
 }
 function tick(now:number){if(!playing||!record)return;pos=Math.min(record.frames.at(-1)!.at-record.frames[0]!.at,pos+(last?Math.min(120,now-last)*speed:0));last=now;if(pos>=record.frames.at(-1)!.at-record.frames[0]!.at)playing=false;render();if(playing)raf=requestAnimationFrame(tick);}
 function pause(){playing=false;cancelAnimationFrame(raf);last=0;render();}
 return {load(next:ReplayRecord){pause();record=next;pos=0;epoch++;render();},toggle(){if(!record)return;if(playing){pause();return;}if(pos>=record.frames.at(-1)!.at-record.frames[0]!.at)pos=0;playing=true;last=0;raf=requestAnimationFrame(tick);render();},seek(value:number){if(record){pos=Math.max(0,Math.min(record.frames.at(-1)!.at-record.frames[0]!.at,value));epoch++;render();}},speed(value:number){speed=value===0.5||value===2?value:1;},pause,clear(){pause();record=null;pos=0;canvas.width=1;canvas.height=1;}};
}
