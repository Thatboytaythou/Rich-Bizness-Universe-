// Test the actual page-boundary module, not a replacement implementation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
let snapshot={ready:true,user:{id:'fixture-A'}},listeners=new Set(),reloads=0,pause=0,load=0;
globalThis.__rbIdentityFixture={getAuthSnapshot:()=>snapshot,subscribeAuth(fn){listeners.add(fn);fn(snapshot);return()=>listeners.delete(fn);}};
globalThis.location={reload(){reloads++;}};
globalThis.window={addEventListener(){},removeEventListener(){}};
const source=readFileSync('apps/web/src/core/lifecycle/section-identity.ts','utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import .*?from ['"][^'"]+['"];?/,"const {getAuthSnapshot,subscribeAuth}=globalThis.__rbIdentityFixture;");
const {bindSectionIdentity}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const media={pause(){pause++;},load(){load++;},removeAttribute(){},srcObject:{}};
const root={dataset:{pageEpoch:'1'},hidden:false,inert:false,querySelectorAll:()=>[media]};
const emit=s=>{snapshot=s;for(const fn of [...listeners])fn(snapshot);};
const gate=bindSectionIdentity(root);
assert.equal(gate.current(),true);
emit({ready:true,user:{id:'fixture-A'},session:{access_token:'refreshed-fixture'}});
assert.equal(reloads,0);assert.equal(gate.current(),true);
emit({ready:true,user:{id:'fixture-B'}});
assert.equal(gate.current(),false);assert.equal(root.hidden,true);assert.equal(root.inert,true);assert.equal(pause,1);assert.equal(load,1);assert.equal(media.srcObject,null);assert.equal(reloads,1);
emit({ready:true,user:null});assert.equal(reloads,1);
gate.dispose();gate.dispose();assert.equal(listeners.size,0);
snapshot={ready:true,user:null};const visitor={dataset:{pageEpoch:'2'},hidden:false,inert:false,querySelectorAll:()=>[]};
const guest=bindSectionIdentity(visitor);assert.equal(guest.current(),true);
emit({ready:true,user:{id:'fixture-C'}});assert.equal(guest.current(),false);assert.equal(visitor.hidden,true);assert.equal(reloads,2);guest.dispose();
delete globalThis.__rbIdentityFixture;delete globalThis.location;delete globalThis.window;
console.log('Section identity boundary: same-user refresh, account switch, sign-in from guest, media teardown and observer disposal passed.');


 // Exercise actual bootstrap source with isolated browser and auth fixtures.
const bootstrapSource=readFileSync('apps/web/src/bootstrap.ts','utf8');
const bootstrapJs=ts.transpileModule(bootstrapSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
 .replace(/import .*?from ['"][^'"]+['"];?/g, line=>line.includes('auth-store')?'const {initializeAuth,getAuthSnapshot,subscribeAuth}=globalThis.__rbBootFixture;':'const {getPageRegistration}=globalThis.__rbBootFixture;');
for(const scenario of [{auth:'optional',before:'A',after:'B',reload:1,redirect:0},{auth:'optional',before:null,after:'A',reload:1,redirect:0},{auth:'required',before:'A',after:null,reload:0,redirect:1},{auth:'required',before:'A',after:'A',reload:0,redirect:0}]){
 let state={ready:true,user:scenario.before?{id:scenario.before}:null},reload=0,redirect=0,clean=0;
 const subs=new Set(),app={dataset:{},hidden:false};
 globalThis.document={body:{dataset:{page:'fixture'}},querySelector:()=>app};
 globalThis.location={pathname:'/fixture.html',search:'',hash:'',reload(){reload++;},replace(){redirect++;}};
 globalThis.window={addEventListener(){},__rbPageCleanup(){clean++;}};
 globalThis.sessionStorage={getItem:()=>null,setItem(){}};
 globalThis.__rbBootFixture={initializeAuth:async()=>state,getAuthSnapshot:()=>state,subscribeAuth(fn){subs.add(fn);fn(state);return()=>subs.delete(fn);},getPageRegistration:()=>({auth:scenario.auth,owner:'fixture',load:async()=>({mount(){app.dataset.pageMounted='true';app.dataset.pageOwner='fixture';}})})};
 const {bootstrap}=await import('data:text/javascript;base64,'+Buffer.from(bootstrapJs+'\n// isolated scenario '+JSON.stringify(scenario)).toString('base64'));
 assert.equal(await bootstrap(),true);
 for(const fn of subs)fn({ready:false,user:null});
 assert.equal(reload+redirect,0);
 state={ready:true,user:scenario.after?{id:scenario.after}:null};
 for(const fn of subs)fn(state);
 for(const fn of subs)fn(state);
 await Promise.resolve();
 assert.equal(reload,scenario.reload);assert.equal(redirect,scenario.redirect);
 assert.equal(clean,scenario.reload+scenario.redirect);
 assert.equal(app.hidden,Boolean(scenario.reload+scenario.redirect));
}
for(const key of ['document','location','window','sessionStorage','__rbBootFixture'])delete globalThis[key];
console.log('Bootstrap identity transitions: optional and required routes, unresolved sessions, same-account refresh and single cleanup passed.');
