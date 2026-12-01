import {startGameSession,finishGameSession,saveGameCheckpoint,captureGameIdentity,assertGameIdentity} from './game-runtime-client';
export function readArcadeSave(key:string):Record<string,unknown>{
 try{const value=JSON.parse(localStorage.getItem(key)??'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}
}
export function writeArcadeSave(key:string,value:Record<string,unknown>):boolean{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
export function createArcadePersistence(slug:string){
 let tail:Promise<unknown>=Promise.resolve();
 let started:Promise<ReturnType<typeof captureGameIdentity>|null>|null=null;
 const begin=(id:unknown,metadata:Record<string,unknown>={})=>{
   if(typeof id!=='string'||!id){started=null;return;}
   let scope:ReturnType<typeof captureGameIdentity>;try{scope=captureGameIdentity(id);}catch{started=null;return;}
   started=tail.then(async()=>{assertGameIdentity(scope);const result=await startGameSession(slug,{...metadata,source:'arcade-v1'});assertGameIdentity(scope);if(!result.ok)throw Error('Cloud game start rejected');return scope;}).catch(()=>null);
   tail=started;
 };
 const complete=(score:number,mode:string,result:string,checkpoint:Record<string,unknown>,details:Readonly<{durationSeconds?:number;metadata?:Record<string,unknown>}>={})=>{
   const own=started;started=null;
   if(!own)return Promise.resolve('local' as const);
   const job=tail.then(async()=>{
      const scope=await own;if(!scope)return 'local' as const;assertGameIdentity(scope);
      const finished=await finishGameSession(slug,{score,mode,result,...details});if(!finished.ok)throw Error('Cloud game completion rejected');
      if(Object.keys(checkpoint).length){assertGameIdentity(scope);const saved=await saveGameCheckpoint(slug,checkpoint,{mirrorLocal:false,metadata:{source:'arcade-v1'}});if(!saved.ok)throw Error('Cloud checkpoint rejected');}
      return 'synced' as const;
   }).catch(()=> 'unconfirmed' as const);
   tail=job;return job;
 };
 return {begin,complete};
}
