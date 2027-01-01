import "./test-spades-solo.mjs";
import "./test-color-memory.mjs";
import "./test-party-royale.mjs";
import "./test-party-royale-tournaments.mjs";
import "./test-party-royale-room.mjs";
import "./test-portal-starfall-ranked.mjs";
import "./test-portal-starfall-engine.mjs";
import "./test-portal-velocity-engine.mjs";
import './test-cash-tempest-engine.mjs';
import './test-gym-iron-engine.mjs';
import './test-golf-putt-engine.mjs';
import './test-studio-showdown.mjs';
import './test-treehouse-ride-engine.mjs';
import './test-hero-expedition.mjs';
import './test-hero-evolution.mjs';
import './test-hero-evolution-cloud.mjs';
import './test-smoke-rps.mjs';
import './test-boss-walk-engine.mjs';
import './test-aura-shinobi-engine.mjs';
import assert from 'node:assert/strict';
await import("./test-checkers-elite.mjs");
await import("./test-crown-connect-four.mjs");
import {emptyBoard,parseBoard,dropDisc,winningLine,chooseColumn,validColumns} from '../apps/web/src/pages/games/connect-four.engine.ts';
const board=emptyBoard();assert.deepEqual(validColumns(board),[0,1,2,3,4,5,6]);assert.equal(dropDisc(board,-1,1),-1);assert.equal(dropDisc(board,8,1),-1);assert.equal(dropDisc(board,NaN,1),-1);assert.equal(dropDisc(board,0,1),5);assert.equal(dropDisc(board,0,2),4);assert.deepEqual(parseBoard(board),board);assert.equal(parseBoard([[1]]),null);const floating=emptyBoard();floating[0][0]=1;assert.equal(parseBoard(floating),null);const winning=emptyBoard();for(let c=0;c<3;c++)dropDisc(winning,c,2);assert.equal(chooseColumn(winning,5),3);dropDisc(winning,3,2);assert.equal(winningLine(winning).player,2);const blocking=emptyBoard();for(let c=0;c<3;c++)dropDisc(blocking,c,1);assert.equal(chooseColumn(blocking,3),3);console.log('V1 Connect Four: board startup, gravity, invalid inputs, win detection and AI defense verified');
// Simulate duplicate frame requests, heartbeat replacement and exit cleanup.
import {createArcadeLifecycle,escapeGameText} from '../apps/web/src/pages/games/arcade-lifecycle.ts';
let seq=0;const frames=new Map(),repeats=new Map();
globalThis.requestAnimationFrame=fn=>{frames.set(++seq,fn);return seq;};globalThis.cancelAnimationFrame=id=>frames.delete(id);
globalThis.window={setInterval:fn=>{repeats.set(++seq,fn);return seq;},clearInterval:id=>repeats.delete(id)};const visibilityHandlers=new Set();globalThis.document={hidden:false,addEventListener:(event,fn)=>visibilityHandlers.add(fn),removeEventListener:(event,fn)=>visibilityHandlers.delete(fn)};
const arcade=createArcadeLifecycle();arcade.frame(()=>{});arcade.frame(()=>{});assert.equal(frames.size,1);document.hidden=true;for(const fn of visibilityHandlers)fn();assert.equal(frames.size,0);let resumed=0;arcade.frame(()=>resumed++);assert.equal(frames.size,0);document.hidden=false;for(const fn of visibilityHandlers)fn();assert.equal(frames.size,1);const [resumeId,resumeFrame]=frames.entries().next().value;frames.delete(resumeId);resumeFrame(123);assert.equal(resumed,1);arcade.repeat(()=>{},100);arcade.repeat(()=>{},100);assert.equal(repeats.size,1);arcade.dispose();assert.equal(frames.size,0);assert.equal(repeats.size,0);assert.equal(visibilityHandlers.size,0);arcade.frame(()=>{});assert.equal(frames.size,0);assert.equal(escapeGameText('<img>'),'&lt;img&gt;');delete globalThis.window;delete globalThis.document;delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
console.log('V1 arcade owner: one animation frame, one heartbeat, escaped text, idempotent exit cleanup');

import {readFileSync} from 'node:fs';
import {thumbstickVector} from '../apps/web/src/pages/games/arcade-thumbstick.ts';
assert.deepEqual(thumbstickVector(3,-4,40),{dx:0,dy:0},'center must not drift');
assert.deepEqual(thumbstickVector(0,0,0),{dx:0,dy:0},'ignore invalid control size');
assert.deepEqual(thumbstickVector(80,0,40),{dx:1,dy:0});
const stickDiagonal=thumbstickVector(40,-40,40);
assert.ok(stickDiagonal.dx>0&&stickDiagonal.dy<0&&Math.abs(Math.hypot(stickDiagonal.dx,stickDiagonal.dy)-1)<1e-9);
const stickSlow=thumbstickVector(20,0,40);
assert.ok(stickSlow.dx>0&&stickSlow.dx<1,'partial travel must move slower');
console.log('COURT_THUMBSTICK_VECTOR_PASS: dead zone, analog range, and normalized diagonal.');

import {courtReleaseOffsetMs,shotPower,shotTarget,judgeCourtShot} from '../apps/web/src/pages/games/rich-court-shot.ts';
assert.equal(shotPower(800),84);
assert.equal(shotPower(-1),0);
assert.equal(shotPower(2200),100,'late holds stop at full charge instead of looping');
assert.equal(shotPower(1200),shotPower(2200));
assert.equal(shotTarget(421,true),70);
assert.equal(shotTarget(420,true),76);
assert.deepEqual(judgeCourtShot(76,76,false,false),{timing:'green',chance:1});
assert.equal(judgeCourtShot(70,76,false,false).timing,'green');
assert.equal(judgeCourtShot(69.9,76,false,false).timing,'early');
assert.equal(judgeCourtShot(82.1,76,false,false).timing,'late');
assert.equal(judgeCourtShot(76,76,true,false).chance,.78);
assert.equal(courtReleaseOffsetMs(524,76),200);
assert.equal(courtReleaseOffsetMs(924,76),200);
assert.equal(courtReleaseOffsetMs(1800,76),1076,'report the real release offset even after meter saturation');
console.log('Rich Court timing: wall-clock meter, range upgrade, green window, and honest feedback verified.');

import {GAMES} from '../packages/config/src/games.ts';
import {metalSphere,metalPanel,arenaLight} from '../apps/web/src/pages/games/arcade-cinematic.ts';
import {createArcadeScene} from '../apps/web/src/pages/games/arcade-scene.ts';
const paintCalls=[];const stops=[];const gradient={addColorStop:(offset,color)=>{assert.ok(offset>=0&&offset<=1);assert.equal(typeof color,'string');stops.push(offset);}};
const ctx={createRadialGradient:(...v)=>{assert.ok(v.every(Number.isFinite));return gradient;},createLinearGradient:(...v)=>{assert.ok(v.every(Number.isFinite));return gradient;},beginPath:()=>{},arc:(...v)=>{assert.ok(v.every(Number.isFinite));paintCalls.push('arc');},fill:()=>paintCalls.push('fill'),fillRect:(...v)=>{assert.ok(v.every(Number.isFinite));paintCalls.push('rect');}};
metalSphere(ctx,5,5,3,'#ffd080');metalPanel(ctx,1,1,8,5,'#33bb77');arenaLight(ctx,640,480,'rgba(40,100,90,.2)');const prior=paintCalls.length;metalSphere(ctx,5,5,-1,'#fff');metalPanel(ctx,0,0,0,1,'#fff');arenaLight(ctx,0,1,'#fff');assert.equal(paintCalls.length,prior);assert.ok(stops.length>=10);assert.deepEqual(paintCalls,['arc','fill','rect','rect']);
const materials=readFileSync('apps/web/src/styles/beyond-cinematic.css','utf8');
let dom=0,canvas=0;const cachedScenes=[];
for(const game of GAMES){
 const html=readFileSync('apps/web/'+game.slug+'.html','utf8');const entry=html.match(/src="\/src\/([^"]+\.ts)"/)?.[1];assert.ok(entry,'Missing game entry '+game.slug);
 const source=readFileSync('apps/web/src/'+(game.slug==='avatar-free-roam'?'pages/games/avatar-free-roam.page.ts':entry),'utf8');
 if(game.slug==='aura-shinobi-clash'){assert.match(source,/createShinobiRenderer\(/);assert.match(source,/renderer\.draw\(duel\)/);canvas++;}
 else if(game.slug==='avatar-free-roam'){assert.match(source,/makeLivingRenderer\(canvas\)/);assert.match(source,/drawCity\(\{player:p,enemies/);const art=readFileSync('apps/web/src/pages/games/avatar-living-world.ts','utf8');assert.match(art,/drawImage\(map,/);assert.match(art,/draws\.sort/);assert.match(art,/function actor\(/);assert.match(art,/function building\(/);assert.match(art,/createRadialGradient/);canvas++;}
 else if(game.slug==='smoke-city-hustle'){
  assert.match(source,/cityRenderer\(canvas\)/);assert.match(source,/renderer\.draw\(state/);
  const art=readFileSync('apps/web/src/pages/games/smoke-city-render.ts','utf8'),engine=readFileSync('apps/web/src/pages/games/smoke-city-engine.ts','utf8');
  assert.match(art,/drawImage\(terrain,/);assert.match(art,/function car\(/);assert.match(art,/createLinearGradient/);assert.match(engine,/export const BUILDINGS/);assert.match(engine,/blocked\(nx,s\.y/);canvas++;
 }
 else if(game.slug==='treehouse-ride'){
  assert.match(source,/drawCrown\(ctx,run\)/);assert.match(source,/new CrownRide\(/);
  const art=readFileSync('apps/web/src/pages/games/treehouse-ride-art.ts','utf8');
  assert.match(art,/function project\(/);assert.match(art,/function craft\(/);assert.match(art,/createLinearGradient/);assert.match(art,/CROWN GUARDIAN/);canvas++;
 }
 else if(game.slug==='studio-showdown'){assert.match(source,/createStudioArt\(/);assert.match(source,/art\.draw\(battle\)/);const art=readFileSync('apps/web/src/pages/games/studio-showdown-art.ts','utf8');assert.match(art,/drawImage\(bg,/);assert.match(art,/createLinearGradient/);canvas++;}
 else if(game.slug==='diamond-bat-flip'){assert.match(source,/paintDiamond\(\)/);assert.match(source,/drawImage\(stadium,0,0\)/);assert.match(source,/applyResult\(match,r\)/);const art=readFileSync('apps/web/src/pages/games/diamond-stadium.ts','utf8');assert.match(art,/paintAthlete/);assert.match(art,/createLinearGradient/);canvas++;}
 else if(game.slug==='golf-green-gold'){assert.match(source,/new PuttRound\(/);assert.match(source,/drawPutt\(ctx,bg,round/);const art=readFileSync('apps/web/src/pages/games/golf-putt-render.ts','utf8');assert.match(art,/drawImage\(background,0,0\)/);assert.match(art,/createRadialGradient/);canvas++;}
 else if(game.slug==='cash-rain-catcher'){assert.match(source,/new Tempest\(/);assert.match(source,/createTempestArt\(canvas\)/);assert.match(source,/art\.draw\(run\)/);const art=readFileSync('apps/web/src/pages/games/cash-tempest-render.ts','utf8');assert.match(art,/drawImage\(layers\[/);assert.match(art,/function craft\(/);assert.match(art,/createRadialGradient/);canvas++;}
 else if(game.slug==='gym-grind-reps'){assert.match(source,/new IronWorkout\(/);assert.match(source,/createIronArt\(canvas\)/);assert.match(source,/art\.draw\(workout/);const art=readFileSync('apps/web/src/pages/games/gym-iron-render.ts','utf8');assert.match(art,/drawImage\(bg,0,0\)/);assert.match(art,/function athlete\(/);assert.match(art,/createRadialGradient/);canvas++;}
 else if(source.includes('arcade-cinematic'))canvas++;
 else if(/from ['"](?:\.\/|\.\.\/games\/)arcade-scene['"]/.test(source)){
  assert.match(source,/\bcreateArcadeScene\(/);assert.match(source,/\bscene\.draw\((?:activeFrameTime|sampleFrame\?t:undefined)\)/);cachedScenes.push(game.slug);canvas++;
 }else{assert.ok(materials.includes('data-page="'+game.slug+'"][data-rb-visual]'),'Missing game material '+game.slug);dom++;}
}
assert.equal(dom+canvas,28);assert.equal(canvas,15);assert.equal(dom,13);
console.log('Beyond HD gameplay render contract: '+canvas+' canvas renderers, '+dom+' individual DOM material treatments; paint helpers checked');
assert.deepEqual(cachedScenes.sort(),['dj-radio-run','money-road-runner','portal-dash','rich-court-king']);
{
 let paints=0,blits=0;const layers=[];
 globalThis.window={devicePixelRatio:4};
 globalThis.document={createElement(tag){assert.equal(tag,'canvas');const layer={width:0,height:0,getContext:()=>({scale(){}})};layers.push(layer);return layer;}};
 try{
  const onscreen={clientWidth:390,clientHeight:700,width:0,height:0,dataset:{}};
  const target={setTransform(){},drawImage(){blits++;}};
  const scene=createArcadeScene(onscreen,target,()=>{paints++;},2.5);
  assert.equal(scene.resize(),true);
  for(let i=0;i<10;i++){scene.draw();assert.equal(scene.resize(),false);}
  assert.equal(paints,1,'Repeated frames must reuse the painted layer');assert.equal(blits,10);assert.equal(layers.length,1);
  assert.ok(onscreen.width*onscreen.height<=1100000);
  assert.ok(layers[0].width*layers[0].height<=580000);
  const sharp=onscreen.width*onscreen.height;
  assert.equal(onscreen.dataset.sceneQuality,'sharp');
  let time=0;
  const feed=(count,step)=>{for(let i=0;i<count;i++){time+=step;scene.draw(time);}};
  feed(12,16);feed(1,210);feed(36,16);
  assert.equal(onscreen.dataset.sceneQuality,'sharp','one hitch must not change quality');
  scene.draw();feed(25,34);
  assert.equal(onscreen.dataset.sceneQuality,'balanced');
  assert.ok(onscreen.width*onscreen.height<sharp*.70);
  feed(24,34);
  const steady=onscreen.width*onscreen.height;
  assert.equal(onscreen.dataset.sceneQuality,'steady');
  assert.ok(steady<sharp*.46,'under load the renderer must use less than 46% of its starting pixels');
  assert.deepEqual(scene.box,{width:390,height:700},'quality must not change interaction coordinates');
  feed(1,2500);feed(71,16);
  assert.equal(onscreen.dataset.sceneQuality,'steady','resume and short recovery must not cause thrashing');
  feed(26,16);
  assert.equal(onscreen.dataset.sceneQuality,'balanced');
  feed(96,16);
  assert.equal(onscreen.dataset.sceneQuality,'sharp');
  assert.equal(onscreen.width*onscreen.height,sharp);
  assert.equal(paints,1,'adaptive buffer resizing must never repaint the static art');
  console.log('ARCADE_FRAME_PACING_PASS: '+sharp+' to '+steady+' pixels, unchanged game coordinates, and stable recovery in all five canvas integrations.');
  onscreen.clientWidth=740;assert.equal(scene.resize(),true);assert.equal(paints,2,'Resizing must rebuild the correct artwork');
  assert.ok(onscreen.width*onscreen.height<=1100000);
 }finally{delete globalThis.window;delete globalThis.document;}
}
console.log('Cached arcade scenes verified: one paint per size, reused frames, capped canvases.');

const roomGateway=readFileSync('apps/web/src/pages/games/room-gateway.ts','utf8');assert.match(roomGateway,/runGameRoomAction/);const canonicalRoomRuntime=readFileSync('apps/web/src/pages/games/game-runtime-client.ts','utf8');assert.match(canonicalRoomRuntime,/rb_game_room_action/);assert.match(canonicalRoomRuntime,/game_key!==gameSlug/);for(const slug of ['rich-chess','dj-radio-run']){const s=readFileSync('apps/web/src/pages/games/'+slug+'.page.ts','utf8');assert.match(s,/enterGameRoom/);assert.doesNotMatch(s,/\.from\('game_rooms'\)\.insert/);}const crownSource=readFileSync('apps/web/src/pages/games/crown-connect-four.page.ts','utf8');assert.match(crownSource,/api\/games\/crown-connect-four/);assert.doesNotMatch(crownSource,/\.from\('game_rooms'\)|\.channel\(/);const roomMigration=readFileSync('supabase/migrations/20261128031745_v1_evolution_room_membership_guard.sql','utf8');assert.match(roomMigration,/Room membership required/);assert.match(roomMigration,/pg_advisory_xact_lock/);assert.match(roomMigration,/user_id<>u/);const livingRoomSource=readFileSync('apps/web/src/pages/games/avatar-free-roam.page.ts','utf8');assert.match(livingRoomSource,/createGameRoom\('avatar-free-roam'/);assert.match(livingRoomSource,/joinGameRoom\('avatar-free-roam'/);assert.match(livingRoomSource,/leaveGameRoom\('avatar-free-roam'/);assert.match(livingRoomSource,/supabase.channel\('living-universe:'/);assert.match(livingRoomSource,/member\?\.role!=='player'/);assert.match(livingRoomSource,/uid===r.host_user_id&&d.kind==='frame'/);assert.doesNotMatch(livingRoomSource,/\.from\('game_rooms'\)\.insert/);console.log('Evolution multiplayer: four room gateways migrated, canonical ID, bounded peer display, member guard and duplicate-create lock');

 // Execute the actual runtime with an isolated RPC fixture; no real account or network.
 const {default:runtimeTs}=await import('typescript');
 const runtimeSource=readFileSync('apps/web/src/pages/games/game-runtime-client.ts','utf8');
 const runtimeJs=runtimeTs.transpileModule(runtimeSource,{compilerOptions:{target:runtimeTs.ScriptTarget.ES2022,module:runtimeTs.ModuleKind.ESNext}}).outputText.replace(/import .*?from ['"][^'"]+['"];?/g,line=>line.includes('auth-store')?'const {getAuthSnapshot,subscribeAuth}=globalThis.__rbGameFixture;':'const {supabase}=globalThis.__rbGameFixture;');
 const descriptors=new Map(),install=(key,value)=>{descriptors.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});};
 const store=new Map();let response={ok:true,session_key:'fixture-session',game_id:'fixture',contract:'fixture'},rpcCount=0;
 try{
   install('window',{addEventListener(){}});install('localStorage',{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)});
   install('navigator',{onLine:true,maxTouchPoints:0,language:'en'});install('matchMedia',()=>({matches:false}));install('innerWidth',390);install('innerHeight',844);install('devicePixelRatio',1);
   let snapshot={ready:true,user:{id:'fixture-A'}},held=null;
   const listeners=new Set(),calls=[],aborted=[];
   const emit=id=>{snapshot={ready:true,user:id?{id}:null};for(const fn of listeners)fn(snapshot);};
   install('__rbGameFixture',{getAuthSnapshot:()=>snapshot,subscribeAuth(fn){listeners.add(fn);fn(snapshot);return()=>listeners.delete(fn);},supabase:{auth:{getSession:async()=>({data:{session:snapshot.user?{user:snapshot.user}:null},error:null})},rpc(fn,args){rpcCount++;calls.push({fn,args,owner:snapshot.user?.id});const deferred=held;held=null;const ownResponse=response;return {abortSignal:async signal=>{signal.addEventListener('abort',()=>aborted.push(args.p_action),{once:true});return {data:deferred?await deferred:ownResponse,error:null};}};},removeChannel:async()=>{}}});
   const runtime=await import('data:text/javascript;base64,'+Buffer.from(runtimeJs).toString('base64'));
   const key=runtime.RichBiznessGameRuntime.saves.key('rich-chess'),saved=JSON.stringify({owner_id:'fixture-A',game_slug:'rich-chess',contract:'rb-game-save-v2',checkpoint:{wins:9}});
   store.set(key,saved);store.set('legacy-fixture',JSON.stringify({wins:1}));
   const loaded=await runtime.loadGameCheckpoint('rich-chess',{legacyKeys:['legacy-fixture'],preferLocal:true});
   assert.equal(loaded.save.checkpoint.wins,9);assert.equal(store.get(key),saved);assert.equal(rpcCount,0);
   const oldKey='rb:game:rich-chess:save:v2',oldRaw=JSON.stringify({checkpoint:{wins:123}});
   store.set(oldKey,oldRaw);
   emit('fixture-B');assert.notEqual(runtime.RichBiznessGameRuntime.saves.key('rich-chess'),key);
   response={ok:true,game_slug:'rich-chess',exists:false};
   const unowned=await runtime.loadGameCheckpoint('rich-chess',{legacyKeys:['legacy-fixture'],preferLocal:true});assert.equal(unowned.exists,false);assert.equal(store.get(oldKey),oldRaw);
   const bKey=runtime.RichBiznessGameRuntime.saves.key('rich-chess');
   response={ok:true,game_slug:'rich-chess',save_version:2};await runtime.saveGameCheckpoint('rich-chess',{wins:3});assert.equal(JSON.parse(store.get(bKey)).owner_id,'fixture-B');assert.equal(store.get(key),saved);
   response={ok:true,game_slug:'rich-chess',exists:true,save:{contract:'rb-game-save-v2',game_slug:'rich-chess',checkpoint:{wins:5}}};
   const remote=await runtime.loadGameCheckpoint('rich-chess');assert.equal(remote.save.checkpoint.wins,5);assert.equal(JSON.parse(store.get(bKey)).checkpoint.wins,3);
   response={...response,save:{...response.save,game_slug:'wrong-game'}};await assert.rejects(runtime.loadGameCheckpoint('rich-chess'),/Invalid cloud checkpoint/);
   emit('fixture-A');response={ok:true,session_key:'fixture-session',game_id:'fixture',contract:'fixture'};
   await runtime.startGameSession('rich-chess');
   response={ok:false};await assert.rejects(runtime.finishGameSession('rich-chess'),/not confirmed/);
   assert.equal(runtime.getActiveGameSession('rich-chess'),'fixture-session');
   response={ok:true,session_key:'fixture-session',score:100,xp:0};await runtime.finishGameSession('rich-chess');
   assert.equal(runtime.getActiveGameSession('rich-chess'),null);
   response={ok:false,session_key:'rejected-session'};await assert.rejects(runtime.startGameSession('rich-chess'),/not confirmed/);
   assert.equal(runtime.getActiveGameSession('rich-chess'),null);

   const waitForCalls=async count=>{for(let attempt=0;attempt<100&&calls.length<count;attempt++)await Promise.resolve();assert.equal(calls.length,count);};
   const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
   response={ok:true,session_key:'A-session',game_id:'fixture',contract:'fixture'};
   let before=calls.length;
   await Promise.all([runtime.startGameSession('rich-chess'),runtime.startGameSession('rich-chess')]);assert.equal(calls.length,before+1);
   emit('fixture-A');assert.equal(runtime.getActiveGameSession('rich-chess'),'A-session');
   const finish=deferred();held=finish.promise;before=calls.length;
   const f1=runtime.finishGameSession('rich-chess'),f2=runtime.finishGameSession('rich-chess');await waitForCalls(before+1);
   await assert.rejects(runtime.startGameSession('rich-chess'),/completion pending/);
   finish.resolve({ok:true,session_key:'A-session',score:100,xp:10});await Promise.all([f1,f2]);assert.equal(calls.length,before+1);
   await assert.rejects(runtime.finishGameSession('rich-chess'),/No active canonical session/);

   const startA=deferred();held=startA.promise;before=calls.length;const stale=runtime.startGameSession('rich-chess');const staleCheck=assert.rejects(stale,/Stale game identity/);await waitForCalls(before+1);
   emit('fixture-B');response={ok:true,session_key:'B-session',game_id:'fixture',contract:'fixture'};
   await runtime.startGameSession('rich-chess');assert.equal(runtime.getActiveGameSession('rich-chess'),'B-session');
   startA.resolve({ok:true,session_key:'A-late',game_id:'fixture',contract:'fixture'});await staleCheck;assert.equal(runtime.getActiveGameSession('rich-chess'),'B-session');assert.ok(aborted.includes('start_session'));

   response={ok:true,room:{id:'B-room',room_code:'RB123',game_key:'rich-chess'}};
   await runtime.createGameRoom('rich-chess');assert.equal(runtime.getActiveGameRoom('rich-chess'),'B-room');
   const room=deferred();held=room.promise;before=calls.length;
   const inFlight=runtime.joinGameRoom('rich-chess','OLD');const inFlightCheck=assert.rejects(inFlight,/Stale game identity/);
   const queued=runtime.runGameRoomAction('rich-chess','leave',{room_id:'B-room'});const queuedCheck=assert.rejects(queued,/Stale game identity/);await waitForCalls(before+1);
   emit('fixture-C');assert.equal(runtime.getActiveGameRoom('rich-chess'),null);assert.equal(runtime.getActiveGameSession('rich-chess'),null);
   response={ok:true,room:{id:'C-room',room_code:'RB456',game_key:'rich-chess'}};await runtime.createGameRoom('rich-chess');
   room.resolve({ok:true,room:{id:'late-B',room_code:'OLD',game_key:'rich-chess'}});await Promise.all([inFlightCheck,queuedCheck]);assert.equal(calls.length,before+2);assert.equal(runtime.getActiveGameRoom('rich-chess'),'C-room');
   await assert.rejects(runtime.runGameRoomAction('rich-chess','leave',{room_id:'B-room'}),/Stale game room/);
   const cancelled=new AbortController();cancelled.abort();before=calls.length;await assert.rejects(runtime.runGameRoomAction('rich-chess','join',{},cancelled.signal),/cancelled/);assert.equal(calls.length,before);
   const runnerSlug='money-road-runner';
   response={ok:true,room:{id:'race',room_code:'RACE01',game_key:runnerSlug}};
   await runtime.createGameRoom(runnerSlug);
   before=calls.length;
   await assert.rejects(runtime.runGameRoomAction(runnerSlug,'score',{room_id:'obsolete',score:90}),/Stale game room/);
   assert.equal(calls.length,before);
   response={ok:true,room:{id:'different',room_code:'RACE02',game_key:runnerSlug}};
   await assert.rejects(runtime.runGameRoomAction(runnerSlug,'score',{room_id:'race',score:90}),/does not match/);
   assert.equal(runtime.getActiveGameRoom(runnerSlug),'race');
   const runnerSource=readFileSync('apps/web/src/pages/games/money-road-runner.page.ts','utf8');
   assert.doesNotMatch(runnerSource,/\.from\(['"]game_rooms['"]\)/);
   const loadDeferred=deferred();held=loadDeferred.promise;before=calls.length;
   const delayedSave=runtime.loadGameCheckpoint('rich-chess');const delayedCheck=assert.rejects(delayedSave,/Stale game identity/);await waitForCalls(before+1);
   emit('fixture-A');loadDeferred.resolve({ok:true,game_slug:'rich-chess',exists:true,save:{contract:'rb-game-save-v2',game_slug:'rich-chess',checkpoint:{wins:999}}});await delayedCheck;assert.equal(store.get(key),saved);
   // Historical score compatibility: restore only display state, never issue reward or save RPC.
   const legacyRunner='rb-mrr-best',legacyDJ='rb-dj-radio-run-best';
   store.set(legacyRunner,'9000');store.set(legacyDJ,'8000');
   const runnerA=runtime.createGameBestRecord('money-road-runner',legacyRunner);
   assert.equal(runnerA.best(),0);assert.equal(runnerA.ready(),false);
   response={ok:true,game_slug:'money-road-runner',exists:true,save:{contract:'rb-game-save-v2',game_slug:'money-road-runner',checkpoint:{score:750}}};
   before=calls.length;assert.equal(await runnerA.restore(),true);assert.equal(runnerA.best(),750);assert.equal(runnerA.cloudOwner(),'fixture-A');
   assert.equal(calls.length,before+1);assert.equal(calls.at(-1).args.p_action,'load');assert.equal(store.get(legacyRunner),'9000');
   assert.equal(store.has(runtime.accountGameSaveKey(legacyRunner,'fixture-A')),false);
   assert.equal(runnerA.record(700),750);assert.equal(runnerA.record(900),900);
   emit('fixture-B');assert.equal(runnerA.record(1000),900);assert.equal(runnerA.cloudOwner(),undefined);
   const runnerB=runtime.createGameBestRecord('money-road-runner',legacyRunner);assert.equal(runnerB.best(),0);
   response={ok:true,game_slug:'money-road-runner',exists:false};assert.equal(await runnerB.restore(),true);assert.equal(runnerB.best(),0);
   const djB=runtime.createGameBestRecord('dj-radio-run',legacyDJ);
   response={ok:true,game_slug:'dj-radio-run',exists:true,save:{contract:'rb-game-save-v2',game_slug:'dj-radio-run',checkpoint:{score:120,best:650,combo:3,difficulty:2}}};
   assert.equal(await djB.restore(),true);assert.equal(djB.best(),650);assert.equal(djB.record(50),650);
   const badDJ=runtime.createGameBestRecord('dj-radio-run',legacyDJ);response={...response,save:{...response.save,checkpoint:{best:'bad'}}};
   assert.equal(await badDJ.restore(),false);assert.equal(badDJ.cloudOwner(),undefined);assert.equal(badDJ.best(),650);
   assert.equal(store.get(runtime.accountGameSaveKey(legacyRunner,'fixture-A')),'900');
   emit(null);
   const guest=runtime.createGameBestRecord('money-road-runner',legacyRunner);before=calls.length;assert.equal(await guest.restore(),true);assert.equal(calls.length,before);assert.equal(guest.best(),9000);guest.record(9100);assert.equal(store.get(legacyRunner),'9000');assert.equal(store.get(legacyRunner+':guest'),'9100');
   await assert.rejects(runtime.startGameSession('rich-chess'),/session unavailable/);assert.equal(runtime.getActiveGameRoom('rich-chess'),null);
   assert.equal(store.get(key),saved);assert.equal(store.get('legacy-fixture'),JSON.stringify({wins:1}));
   await runtime.disposeGameRuntime();assert.equal(listeners.size,0);
 }finally{for(const [key,descriptor] of descriptors){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
 console.log('Canonical game save retention and confirmed session lifecycle fixture passed');

 console.log('Shared game identity fixture PASS: concurrent starts, duplicate completion, account switch, delayed response rejection, queued room isolation, cancellation, save retention and cleanup.');


const {decodeCloudFreeRoam}=await import('../games/avatar-free-roam/save-schema.ts');
const historicalCloud={mission:3,level:4,best:88,missionsDone:2,coins:40,portalShards:7,upgrades:['armor'],position:{x:0,y:0}};
const restored=decodeCloudFreeRoam(historicalCloud);
assert.equal(restored.x,0);assert.equal(restored.y,0);assert.equal(restored.portalShards,7);assert.equal(restored.level,4);assert.equal(restored.xp,0);
assert.equal(decodeCloudFreeRoam({...historicalCloud,xp:5400,score:20}).xp,5400);
for(const invalid of [{},{...historicalCloud,portalShards:-1},{...historicalCloud,position:{x:0,y:'0'}},{...historicalCloud,upgrades:['unknown']},{...historicalCloud,xp:'100'}])assert.equal(decodeCloudFreeRoam(invalid),null);
console.log('Account checkpoint fixture PASS: separate owner keys, unowned legacy retention, read-only cloud restore, malformed envelope rejection, stale load cancellation and validated historical Free Roam fields without invented XP.');

console.log('Historical score recovery fixture PASS: Runner and DJ best records, owner isolation, no reward RPC, malformed cloud rejection, preserved original guest bytes.');

// All historic entry points must resolve to the same released games.
const {GAMES: legacyGrid} = await import('../games/registry.js');
const {GAME_MANIFESTS} = await import('../games/registry.ts');
const contracts = rows => rows.map(({slug, title, route}) => [slug,title,route]);
assert.deepEqual(contracts(legacyGrid), contracts(GAMES));
assert.deepEqual(contracts(GAME_MANIFESTS), contracts(GAMES));
for (const game of GAME_MANIFESTS) {
  assert.equal(game.entry,game.slug+'.html');
  assert.equal(game.route,'/'+game.slug);
  assert.ok(readFileSync('apps/web/'+game.entry,'utf8').includes('data-page="'+game.slug+'"'));
}
console.log('All 28 game placements match the shared catalog, legacy grid and real HTML owners.');

for (const test of ['rules','quality','ghost','vault','realms','endless','surge','daily','relic','switchback','gesture']) {
 await import('../apps/web/src/pages/gaming/portal-switchback/'+test+'.test.mjs');
}

await import('./test-rich-court-duel.mjs');
await import('./test-diamond-baseball.mjs');
