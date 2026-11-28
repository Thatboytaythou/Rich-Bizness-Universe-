// Browser capability fallbacks: never replace secure randomness with Math.random.
export function secureId():string{
 const c=globalThis.crypto;
 if(typeof c?.randomUUID==='function')return c.randomUUID();
 if(typeof c?.getRandomValues!=='function')throw Error('Secure random generator unavailable; use a supported browser.');
 const b=c.getRandomValues(new Uint8Array(16));b[6]=(b[6]!&15)|64;b[8]=(b[8]!&63)|128;
 const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
 return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
const memory=new Map<string,string>();
export function browserSessionId(key:string,scope:'local'|'session'='local'):string{
 const cacheKey=scope+':'+key;
 try{const store=scope==='local'?window.localStorage:window.sessionStorage;const existing=store.getItem(key);if(existing)return existing;}catch{/* blocked storage, private browsing */}
 const id=memory.get(cacheKey)??secureId();memory.set(cacheKey,id);
 try{const store=scope==='local'?window.localStorage:window.sessionStorage;store.setItem(key,id);}catch{}
 return id;
}
// Explicit timer cleanup works on browsers without AbortSignal.timeout.
export async function fetchJsonWithTimeout(url:string,init:RequestInit={},ms=12000){
 const controller=new AbortController();const upstream=init.signal;
 const abort=()=>controller.abort();
 if(upstream?.aborted)abort();else upstream?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,ms);
 try{const response=await fetch(url,{...init,signal:controller.signal});const payload=await response.json();return {response,payload};}
 finally{clearTimeout(timer);upstream?.removeEventListener('abort',abort);}
}
