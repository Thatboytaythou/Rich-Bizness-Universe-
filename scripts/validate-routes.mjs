import assert from 'node:assert/strict';
import { readFileSync,readdirSync,statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {safeInternalRoute,isOnboardingRoute,onboardingReturnRoute,onboardingEntry} from '../packages/config/src/routes.ts';
import { resolveConfig } from 'vite';
import { access } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = process.cwd();
// Recover main a2b3494: the obsolete 24-game root page must never shadow apps/web.
assert.ok(!readdirSync(root).includes('gaming.html'),'Retired root Gaming entry restored; apps/web/gaming.html is the sole owner');
import {GAMES} from '../packages/config/src/games.ts';
import {ROUTES} from '../packages/config/src/routes.ts';
const routeNames=[...new Set(Object.values(ROUTES).map(route=>route==='/'?'index':route.slice(1).replace(/\.html$/,'')))];
const standaloneEntries=['rb-secret-door','on-the-go-dash'];
const implementedEntries=[...routeNames,...GAMES.map(game=>game.slug),...standaloneEntries].map(name=>'apps/web/'+name+'.html');
assert.equal(new Set(implementedEntries).size,implementedEntries.length);
assert.equal(GAMES.length,28);
const actualEntries=readdirSync(resolve(root,'apps/web'),{withFileTypes:true}).filter(e=>e.isFile()&&e.name.endsWith('.html')).map(e=>'apps/web/'+e.name).sort();
assert.deepEqual([...implementedEntries].sort(),actualEntries,'Route registry must cover every real HTML entry');
const nameGroups=new Map();for(const entry of actualEntries){const key=entry.toLowerCase().replace(/s(?=[.-])/g,'');const previous=nameGroups.get(key);assert.ok(!previous,'Possible duplicate singular/plural HTML entries: '+previous+' and '+entry);nameGroups.set(key,entry);}
const sourceRoot=resolve(root,'apps/web/src');const hashes=new Map();for(const entry of readdirSync(sourceRoot,{recursive:true,withFileTypes:true})){if(!entry.isFile()||!/(?:\.page\.ts|\.css)$/.test(entry.name))continue;const path=resolve(entry.parentPath,entry.name);const bytes=readFileSync(path);if(!bytes.length)continue;const hash=createHash('sha256').update(bytes).digest('hex');const group=hashes.get(hash)??[];group.push(path.slice(sourceRoot.length+1));hashes.set(hash,group);}for(const group of hashes.values())if(group.length>1)console.warn('Review identical controller/style contents (not automatically removed): '+group.join(' | '));
const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'));
const vite = await resolveConfig({}, 'build');
const buildInputs = Object.values(vite.build.rollupOptions.input);
const arcadeCompanions = ['apps/web/arcade/portal-dash-switchback.html'];
const arcadeEntries = readdirSync(resolve(root,'apps/web/arcade'),{withFileTypes:true})
  .filter(e=>e.isFile()&&e.name.endsWith('.html')).map(e=>'apps/web/arcade/'+e.name).sort();
assert.deepEqual(arcadeEntries,arcadeCompanions,'Unexpected companion arcade entry');
assert.deepEqual(buildInputs.sort(), [...actualEntries,...arcadeEntries].map(entry => resolve(root, entry)).sort(), 'Vite build inputs must match every registered and companion HTML entry exactly once');
assert.equal(resolve(vite.root, vite.build.outDir), resolve(root, vercel.outputDirectory), 'Vercel must publish the Vite output directory');
for(const entry of implementedEntries){
 const name=entry.split('/').pop().replace(/\.html$/,'');
 const html=readFileSync(resolve(root,entry),'utf8');
 const script=html.match(/<script[^>]+src=["']([^"']+\.ts)["']/);
 assert.ok(script,'Missing module entry: '+name);
 await access(resolve(root,'apps/web',script[1].replace(/^\//,'')));
 if(name!=='index')assert.ok(vercel.rewrites.some(r=>r.source==='/'+name&&r.destination==='/'+name+'.html'),'Missing production route: '+name);
}
for(const game of GAMES)assert.ok(vercel.redirects.some(r=>r.source==='/games/'+game.slug&&r.destination===game.route),'Missing game legacy redirect: '+game.slug);
assert.ok(vercel.redirects.some(r=>r.source==='/auth.html'&&r.destination==='/tap-in'),'Missing Auth alias');
for(const alias of ['/onboarding','/onboarding.html']){
 assert.equal(vercel.rewrites.filter(r=>r.source===alias&&r.destination==='/edit-profile.html').length,1);
 assert.equal(vercel.redirects.some(r=>r.source===alias),false);
 assert.equal(isOnboardingRoute(alias,''),true);
}
assert.equal(isOnboardingRoute('/edit-profile.html','?onboarding=1'),true);
assert.equal(isOnboardingRoute('/edit-profile.html',''),false);
assert.equal(isOnboardingRoute('/profile.html','?onboarding=1'),false);
for(const bad of [null,'https://evil.example','//evil.example','/api/stripe-webhook','/tap-in.html','/onboarding.html','/edit-profile.html','/a/..//evil.example','/unknown.html','/auth.html','/login']){
 assert.equal(onboardingReturnRoute(bad),'/profile.html','unsafe onboarding return: '+bad);
}
for(const valid of ['/','/portal.html','/feed.html?post=abc#comments','/rich-chess','/avatar-free-roam.html','/rb-secret-door','/on-the-go-dash']){
 assert.equal(onboardingReturnRoute(valid),valid);
 const entry=new URL(onboardingEntry(valid),'https://rb.invalid');
 assert.equal(entry.pathname,'/edit-profile.html');assert.equal(entry.searchParams.get('onboarding'),'1');assert.equal(entry.searchParams.get('next'),valid);
 assert.equal(onboardingEntry(entry.pathname+entry.search),entry.pathname+entry.search,'onboarding route recursion');
}
assert.equal(new URL(onboardingEntry('/onboarding.html?next=%2Fmusic.html'),'https://rb.invalid').searchParams.get('next'),'/music.html');
assert.equal(actualEntries.length,56);
console.log('Historical onboarding aliases and executable safe-return contracts passed (56 owners preserved).');

const missing=[];
for(const entry of implementedEntries){try{await access(resolve(root,entry));}catch{missing.push(entry)}}
if(missing.length){console.error(`Missing implemented route entries: ${missing.join(', ')}`);process.exit(1)}
console.log(`Route contract valid for ${implementedEntries.length} implemented entry points.`);
const read=p=>readFileSync(resolve(root,p),'utf8');const boot=read('apps/web/src/bootstrap.ts'),loader=read('apps/web/src/route-loader.ts'),main=read('apps/web/src/main.ts'),home=read('apps/web/src/pages/home/home.page.ts'),portal=read('apps/web/src/pages/portal/portal.universe.ts'),tap=read('apps/web/src/pages/tap-in/tap-in.page.ts');
// Historical regression: 061f8eb4 introduced literal dynamic imports for
// nonexistent portal-dash and bizness-party-room controllers. Check exact
// module resolution, including CSS, before compiling or emitting a release.
const routeModuleExists=specifier=>{
 const path=resolve(root,'apps/web/src',specifier);
 const candidates=[path,...['.ts','.tsx','.js','.mjs','/index.ts','/index.js'].map(suffix=>path+suffix)];
 return candidates.some(candidate=>{try{return statSync(candidate).isFile();}catch{return false;}});
};
const literalRouteImports=[...loader.matchAll(/import\(\s*['"](\.\/[^'"]+)['"]\s*\)/g)].map(match=>match[1]);
assert.ok(literalRouteImports.length>0,'Route loader import inventory missing');
for(const specifier of literalRouteImports)assert.ok(routeModuleExists(specifier),'Missing route loader module: '+specifier);
assert.equal(routeModuleExists('./__rb_nonexistent_route_fixture__.page'),false);
for(const slug of ['portal-dash','bizness-party-room'])assert.ok(implementedEntries.includes('apps/web/'+slug+'.html'),'Historical game entry lost: '+slug);
console.log('Historical route drift regression: all '+literalRouteImports.length+' literal loader imports resolve; both original game entries retained.');
for(const [file,page] of [['index','home'],['tap-in','tap-in'],['portal','portal']])assert.ok(read('apps/web/'+file+'.html').includes('data-page="'+page+'"'));
assert.match(loader,/home: guardedRegistration\(\{ auth: 'optional', owner: 'rich-bizness-home-v1'/);assert.match(loader,/portal: guardedRegistration\(\{ auth: 'required', owner: 'rich-bizness-portal-v3'/);assert.ok(loader.indexOf('if (alreadyMounted) return;')<loader.indexOf('app.dataset[EPOCH_KEY] = epoch;'));assert.match(loader,/mountTail=job\.then/);assert.match(main,/if\(!mounted\)return/);assert.match(main,/if\(page==='home'\|\|page==='tap-in'\)return/);assert.match(boot,/registration.auth==='required'&&!auth.ready/);assert.match(home,/subscribeAuth\(state=>/);assert.match(portal,/abortSignal\(abort.signal\)/);assert.match(tap,/pending \|\| navigating/);assert.equal(safeInternalRoute('/portal.html?x=1#home'),'/portal.html?x=1#home');assert.equal(safeInternalRoute('//evil.example'),'/portal.html');assert.equal(safeInternalRoute('/\\\\evil.example'),'/portal.html');assert.equal(safeInternalRoute('/\t/evil.example'),'/portal.html');console.log('V1: distinct Home/Tap In/Portal owners, serialized mount, auth-gated runtime, safe return paths and bounded portal snapshot');

assert.equal(safeInternalRoute('/a/..//evil.example'),'/portal.html');
assert.match(main,/pageshow.*event.persisted/);
// Exercise the actual registration guard using an isolated simulated document.
import {guardedRegistration} from '../apps/web/src/route-loader.ts';
const app={dataset:{},replaceChildren(){this.clears=(this.clears??0)+1;}};globalThis.document={querySelector:()=>app};globalThis.window={};let mounts=0,cleans=0;
const make=owner=>guardedRegistration({auth:'public',owner,loadModule:async()=>({mount:async()=>{mounts++;await Promise.resolve();window.__rbPageCleanup=()=>{cleans++;};}})});
const one=await make('test-home').load(),two=await make('test-portal').load();await Promise.all([one.mount(),one.mount()]);assert.equal(mounts,1);assert.equal(app.dataset.pageEpoch,'1');await Promise.all([two.mount(),two.mount()]);assert.equal(mounts,2);assert.equal(cleans,1);assert.equal(app.dataset.pageEpoch,'2');assert.equal(app.dataset.pageOwner,'test-portal');delete globalThis.window;delete globalThis.document;
console.log('V1 route lifecycle: duplicate mount execution suppressed, previous owner cleaned once, epoch preserved');

const command=read('apps/web/src/pages/portal/portal.command.css');assert.match(portal,/void refresh\(\)/);assert.match(portal,/window.setInterval/);assert.match(portal,/clearInterval\(poll\)/);assert.match(portal,/document.hidden\|\|pending/);const portalShell=read('apps/web/src/pages/portal/portal.shell.ts');assert.match(portalShell,/ROUTES.avatarCharacters/);assert.match(portalShell,/ROUTES.creatorDimensions/);assert.match(portal,/renderPortalShell\(app\)/);assert.match(command,/pointer-events:auto;touch-action:manipulation/);assert.match(command,/grid-template-columns:minmax\(0,1fr\)/);assert.doesNotMatch(portal,/recent_activity/);console.log('Evolution Portal: instant shell, eight stable destinations, all-section deck, bounded member refresh and cleanup');

assert.match(portalShell,/selectDestination/);assert.match(portalShell,/data-portal-focus/);assert.match(portalShell,/addEventListener\('focus'/);console.log('Portal destination focus and independent route links verified');

for(const alias of ['/api/livekit-token','/api/livekit/token'])assert.ok(vercel.rewrites.some(r=>r.source===alias&&r.destination==='/api/live/token'),'Missing secure LiveKit compatibility route: '+alias);

 // Exercise recovered discovery handler, not just route spelling.
 const {default:discoveryHandler,discovery}=await import('../api/discovery.js');
 assert.equal(discovery('games').games.length,28);
 assert.equal(discovery('routes').routes.length,56);
 assert.equal(discovery('sections').sections.length,55);
 assert.equal(discovery('unknown'),null);
 for(const kind of ['index','health','config','domains','routes','sections','games']){
 assert.ok(vercel.rewrites.some(r=>r.source==='/api/'+kind&&r.destination==='/api/discovery?kind='+kind));
 const response={headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=JSON.parse(body);}};
 discoveryHandler({method:'GET',query:{kind}},response);
 assert.equal(response.statusCode,200);assert.equal(response.body.ok,true);assert.equal(response.headers['Cache-Control'],'no-store');
 }
 for(const [method,kind,status] of [['POST','games',405],['GET','unknown',404],['GET',['games'],404]]){
 const response={setHeader(){},end(){}};
 discoveryHandler({method,query:{kind}},response);assert.equal(response.statusCode,status);
 }
 console.log('Historical public discovery: seven aliases, 56 routes, 28 games and method rejection verified');

// Shared XP display arithmetic must never produce Infinity or NaN.
const {levelFromXp,currentLevelXp,nextLevelXp}=await import('../packages/config/src/xp.ts');
for(const invalid of [NaN,Infinity,-Infinity,-1]) {
 assert.equal(levelFromXp(invalid),1);
 assert.equal(currentLevelXp(invalid),0);
 assert.equal(nextLevelXp(invalid),1000);
}
assert.equal(levelFromXp(1000),2);
assert.equal(currentLevelXp(1999.9),999);
assert.equal(nextLevelXp(1999),2000);
assert.ok(Number.isSafeInteger(nextLevelXp(Number.MAX_VALUE)));

// Owner-approved Home resume: defer navigation, recheck identity and cancel on disposal.
assert.match(home,/if\(state.ready&&state.user&&state.session\)/);
assert.match(home,/latest.ready&&latest.session&&latest.user\?\.id===userId\)location.replace\('\/portal.html'\)/);
assert.match(home,/disposed=true;if\(redirectTimer!==undefined\)window.clearTimeout\(redirectTimer\)/);


// Exercise both actual Avatar Free Roam save contracts; recovery is read-only.
const {decodeCurrentFreeRoam,decodeHistoricalFreeRoam}=await import('../games/avatar-free-roam/save-schema.ts');
const legacyFixture=JSON.stringify({version:1,position:{x:0,y:0,z:-6},completedMissionIds:['enter-emerald-portal','enter-emerald-portal','unknown','treehouse-return'],bestScore:900,totalDistance:24,totalPlaySeconds:100,updatedAt:'2026-07-15T00:00:00Z'});
const legacy=decodeHistoricalFreeRoam(legacyFixture);
assert.deepEqual(legacy.position,{x:0,y:0,z:-6});assert.deepEqual(legacy.completedMissionIds,['enter-emerald-portal','treehouse-return']);assert.equal(legacy.bestScore,900);
for(const bad of [null,'broken','{}','[]','{"version":2}',legacyFixture.replace('"bestScore":900','"bestScore":-1')])assert.equal(decodeHistoricalFreeRoam(bad),null);
const current=decodeCurrentFreeRoam(JSON.stringify({score:88,best:900,xp:100,level:1,mission:2,missionsDone:1,coins:20,portalShards:7,upgrades:['armor','armor','bad'],x:0,y:0}));
assert.equal(current.x,0);assert.equal(current.y,0);assert.equal(current.portalShards,7);assert.deepEqual(current.upgrades,['armor']);assert.equal(current.xp,100);
const invalid=decodeCurrentFreeRoam('{"xp":-1,"mission":999999999,"coins":"900","portalShards":-3,"x":-8,"y":999999,"upgrades":{}}');
assert.equal(invalid.xp,0);assert.equal(invalid.mission,1);assert.equal(invalid.coins,0);assert.equal(invalid.portalShards,0);assert.equal(invalid.x,0);assert.equal(invalid.y,1800);assert.deepEqual(invalid.upgrades,[]);
assert.equal(decodeCurrentFreeRoam('broken').x,640);
console.log('Avatar Free Roam save contracts PASS: historical missions, zero coordinates, malformed data and current inventory.');

// Actual shared recovery controller: visible navigation on failure, no override of mounted/hidden sections.
const {showPageRecovery,settleSectionServices}=await import('../apps/web/src/core/lifecycle/page-recovery.ts');
const makeRecoveryNode=()=>({dataset:{},hidden:false,style:{},children:[],setAttribute(){},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x}});
const recoveryRoot=makeRecoveryNode();let retries=0;
globalThis.document={createElement:makeRecoveryNode};globalThis.location={reload(){retries++;}};
assert.equal(showPageRecovery(recoveryRoot,'feed'),true);
assert.equal(recoveryRoot.children.length,1);
const panel=recoveryRoot.children[0];assert.equal(panel.children[3].textContent,'Retry section');panel.children[3].onclick();assert.equal(retries,1);
assert.deepEqual(panel.children[4].children.map(x=>x.href),['/','/tap-in.html','/portal.html']);
assert.equal(showPageRecovery(recoveryRoot,'feed'),false);
const mountedRoot=makeRecoveryNode();mountedRoot.dataset.pageMounted='true';assert.equal(showPageRecovery(mountedRoot,'feed'),false);
const hiddenRoot=makeRecoveryNode();hiddenRoot.hidden=true;assert.equal(showPageRecovery(hiddenRoot,'feed'),false);
assert.equal(await settleSectionServices([Promise.resolve('XP'),Promise.reject(Error('fixture admin failure')),Promise.resolve('section updates')]),1);
assert.equal(await settleSectionServices([Promise.resolve('healthy')]),0);
delete globalThis.document;delete globalThis.location;
console.log('SHARED_SECTION_RECOVERY_PASS: functional retry and navigation; mounted/account-hidden sections preserved; optional service failures isolated.');

// A failed teardown must never keep stale UI marked healthy or mount a second owner.
// Fresh module instances represent fresh documents; use actual route-loader source.
for(const mode of ['sync','async','mount-failure']){
 const {guardedRegistration:guard}=await import('../apps/web/src/route-loader.ts?teardown='+mode);
 const root=makeRecoveryNode();let incoming=0,attempts=0;
 globalThis.document={querySelector:()=>root,createElement:makeRecoveryNode};
 globalThis.window={};
 const badCleanup=()=>{attempts++;if(mode==='async')return Promise.reject(Error('fixture cleanup failed'));throw Error('fixture cleanup failed');};
 const old=await guard({auth:'public',owner:'old',loadModule:async()=>({mount(){window.__rbPageCleanup=badCleanup;if(mode==='mount-failure')throw Error('fixture mount failed');}})}).load();
 const next=await guard({auth:'public',owner:'next',loadModule:async()=>({mount(){incoming++;}})}).load();
 if(mode==='mount-failure')await assert.rejects(old.mount(),/fixture mount failed/);
 else{await old.mount();assert.equal(root.dataset.pageMounted,'true');await assert.rejects(next.mount(),/fixture cleanup failed/);}
 assert.equal(attempts,1);
 assert.equal(root.dataset.pageMounted,undefined);
 assert.equal(root.dataset.pageOwner,undefined);
 assert.equal(window.__rbPageCleanup,null);
 assert.equal(incoming,0);
 assert.equal(showPageRecovery(root,'feed'),true);
 await assert.rejects(next.mount(),/reload required/);
 assert.equal(incoming,0);
 assert.equal(root.children.length,1);
 delete globalThis.document;delete globalThis.window;
}
console.log('ROUTE_TEARDOWN_RECOVERY_PASS: throwing/rejected cleanup, partial mount failure, visible recovery and no duplicate resource owner.');

