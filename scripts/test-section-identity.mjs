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


// Actual standalone entry owner: verify identity before evaluating a controller.
const standaloneSource=readFileSync('apps/web/src/pages/games/standalone-entry.ts','utf8');
const standaloneJs=ts.transpileModule(standaloneSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/import .*?from ['"][^'"]+['"];?/g,line=>line.includes('auth-store')?'const {initializeAuth,getAuthSnapshot,subscribeAuth}=globalThis.__rbStandaloneFixture;':line.includes('supabase/client')?'const {supabase}=globalThis.__rbStandaloneFixture;':'const {mountOmniMini}=globalThis.__rbStandaloneFixture;');
for(const scenario of [{name:'account',initial:'A',ready:true,after:'B'},{name:'guest',initial:null,ready:true,after:'A'},{name:'same',initial:'A',ready:true,after:'A'},{name:'unconfirmed',initial:null,ready:false,after:null},{name:'mismatched server owner',initial:'A',ready:true,after:'A',serverOwner:'B'},{name:'verification rejected',initial:'A',ready:true,after:'A',serverOwner:null}]){
 const subs=new Set(),handlers=new Map(),events=[];
 let state={ready:false,user:null},release;
 const authPending=new Promise(resolve=>release=resolve);
 const app={dataset:{},hidden:false,inert:false,style:{},replaceChildren(){events.push('reconnect')}};
 const element=()=>({style:{},setAttribute(){},append(){}});
 globalThis.document={body:{dataset:{page:'money-road-runner'}},querySelector:()=>app,createElement:element};
 globalThis.location={pathname:'/money-road-runner.html',search:'',hash:'',reload(){events.push('reload')}};
 globalThis.window={addEventListener:(name,fn)=>handlers.set(name,fn),__rbPageCleanup(){events.push('cleanup')}};
 let verifyCalls=0;
 globalThis.__rbStandaloneFixture={supabase:{auth:{getUser:async token=>{
   verifyCalls++;assert.equal(token,'fixture-token');assert.deepEqual(events,[]);
   const id='serverOwner' in scenario?scenario.serverOwner:scenario.initial;
   return {data:{user:id?{id}:null},error:id?null:Error('verification rejected')};
 }}},initializeAuth:()=>authPending,getAuthSnapshot:()=>state,subscribeAuth(fn){subs.add(fn);fn(state);return()=>subs.delete(fn)},mountOmniMini(slug,failure,lifecycle){assert.equal(slug,'money-road-runner');assert.equal(lifecycle,true);events.push('mini')}};
 const {bootStandaloneGame}=await import('data:text/javascript;base64,'+Buffer.from(standaloneJs+'\n// '+scenario.name).toString('base64'));
 const start=bootStandaloneGame('money-road-runner',async()=>{assert.equal(state.ready,true);events.push('controller')});
 assert.deepEqual(events,[]);assert.equal(app.dataset.rbGameEntry,'initializing');
 state={ready:scenario.ready,user:scenario.initial?{id:scenario.initial}:null,session:scenario.initial?{access_token:'fixture-token',user:{id:scenario.initial}}:null};release(state);
 const accepted=scenario.ready&&!('serverOwner' in scenario);
 assert.equal(await start,accepted);assert.equal(verifyCalls,scenario.initial?1:0);
 if(accepted){
   assert.deepEqual(events,['controller','mini']);assert.equal(app.dataset.rbGameAuth,scenario.initial?'account':'guest');
   assert.equal(await bootStandaloneGame('money-road-runner',async()=>assert.fail('duplicate controller')),false);
   state={ready:true,user:scenario.after?{id:scenario.after}:null};
   for(const fn of subs)fn(state);for(const fn of subs)fn(state);
   if(scenario.initial!==scenario.after){assert.deepEqual(events,['controller','mini','cleanup','reload']);assert.equal(app.hidden,true);assert.equal(app.inert,true);}else assert.deepEqual(events,['controller','mini']);
 }else{assert.deepEqual(events,['reconnect']);assert.equal(app.dataset.rbGameEntry,'reconnect');}
 handlers.get('pagehide')();assert.equal(subs.size,0);
}
for(const key of ['document','location','window','__rbStandaloneFixture'])delete globalThis[key];
console.log('Standalone game entry PASS: verified identity before controller evaluation, confirmed guest, unresolved session isolation, duplicate boot, account switch cleanup and same-account refresh.');

// Reproduce the missing refresh token response even if no SIGNED_OUT event arrives.
{
 const authSource=readFileSync('apps/web/src/core/auth/auth-store.ts','utf8');
 const compiled=ts.transpileModule(authSource,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
   .replace(/import .*?from ['"][^'"]+['"];?/g,'const supabase=globalThis.__rbAuthFixture;');
 globalThis.window={setTimeout,clearTimeout};
 try{
   let index=0;
   for(const [error,ready] of [[{status:400,code:'refresh_token_not_found'},true],[{status:400,code:'unexpected_failure'},false],[{status:503},false],[{status:401},true]]){
     globalThis.__rbAuthFixture={auth:{onAuthStateChange(){},async getSession(){return {data:{session:null},error}}}};
     const auth=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64')+'#case'+index++);
     const state=await auth.initializeAuth();
     assert.equal(state.ready,ready);assert.equal(state.user,null);assert.equal(state.session,null);
   }
 }finally{delete globalThis.window;delete globalThis.__rbAuthFixture;}
 console.log('AUTH_REJECTION_PASS: missing refresh token returns to sign-in and ambiguous errors retain retry.');
}

await import('./test-settings-signout.mjs');

await import('./test-profile-share-action.mjs');
