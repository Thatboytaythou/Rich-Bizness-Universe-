import assert from 'node:assert/strict';
import {secureId,browserSessionId,fetchJsonWithTimeout} from '../apps/web/src/core/lifecycle/browser-capabilities.ts';
const original=globalThis.crypto,originalFetch=globalThis.fetch;
Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:original.getRandomValues.bind(original)}});
Object.defineProperty(globalThis,'window',{configurable:true,value:{get localStorage(){throw Error('storage denied')},get sessionStorage(){throw Error('storage denied')}}});
try{
 const id=secureId();assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
 assert.notEqual(secureId(),id);assert.equal(browserSessionId('fixture'),browserSessionId('fixture'));assert.notEqual(browserSessionId('fixture'),browserSessionId('fixture','session'));
 globalThis.fetch=async(_url,init)=>{assert.ok(init.signal);return new Response('{"ok":true}');};
 assert.equal((await fetchJsonWithTimeout('/fixture')).payload.ok,true);
 globalThis.fetch=(_url,init)=>new Promise((_r,reject)=>{if(init.signal.aborted)reject(Error('aborted'));else init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});});
 await assert.rejects(()=>fetchJsonWithTimeout('/fixture',{},5),/aborted/);
 const c=new AbortController();c.abort();await assert.rejects(()=>fetchJsonWithTimeout('/fixture',{signal:c.signal}),/aborted/);
 console.log('Browser capability fixture passed: secure UUID fallback, blocked storage, timeout and upstream cancellation.');
}finally{Object.defineProperty(globalThis,'crypto',{configurable:true,value:original});delete globalThis.window;globalThis.fetch=originalFetch;}
