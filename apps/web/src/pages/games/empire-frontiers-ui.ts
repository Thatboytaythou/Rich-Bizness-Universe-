import {FW,FH,FN,TICK_MS,STRUCTURES,UNITS,TECHNOLOGIES,newFrontier,decodeFrontier,buildFrontier,upgradeFrontier,repairFrontier,trainFrontier,researchFrontier,tradeFrontier,buyFrontier,orderMove,orderGather,splitSquad,stepFrontier,coord,around,unitPosition,type Frontier,type UnitKind,type Structure,type Tech,type Resource} from './empire-frontiers-engine';
import {drawFrontier,defaultCamera,project,unproject,loadFrontierArt,artCount,unitArtCount,type Camera} from './empire-frontiers-render';
import {accountGameSaveKey} from './game-runtime-client';
import {readArcadeSave,writeArcadeSave} from './arcade-persistence';
import './empire-frontiers.css';
const SAVE='rb-empire-frontiers-v1',rkeys=['gold','food','wood','ore'] as const;
const metal=(n:number)=>Math.floor(n).toLocaleString('en-US');
const timer=(ticks:number)=>Math.max(0,Math.ceil(ticks/10))+'s';
const cost=(v:Record<Resource,number>)=>rkeys.filter(k=>v[k]>0).map(k=>v[k]+' '+k).join(' · ');
const unitIcon:Record<UnitKind,string>={worker:'W',infantry:'I',archer:'A',cavalry:'C',siege:'S'};
type Tray='build'|'train'|'research'|'trade';
export function openEmpireFrontiers(app:HTMLElement,owner:string|null,difficulty:1|2|3,onExit:()=>void){
 const key=owner?accountGameSaveKey(SAVE,owner):SAVE+':guest',loaded=decodeFrontier(readArcadeSave(key));
 let s=loaded??newFrontier(difficulty),running=!loaded,disposed=false,selectedTile=s.capitals[0]!,camera:Camera=defaultCamera(s),tray:Tray='build',multi=false,follow=false;
 let message=loaded?'Saved battlefield recovered. Tap resume.':s.notice,lastNotice=s.notice,frame=0,lastFrame=0,lastTick=0,acc=0,lastUI=0,lastPaint=0,artFrame=0,lastSave=s.tick,uiSignature='',unitSignature='',confirmNew=false,visible=true;
 const root=document.createElement('section');root.className='ef-shell';root.id='empireFrontiers';root.innerHTML=`
 <header class="ef-header"><button id="efExit" aria-label="Return to Empire Builder">‹ EMPIRE</button><div><small>EMPIRE BUILDER • LIVE STRATEGY</small><h1>IMPERIAL FRONTIERS</h1></div><button id="efPause" aria-label="Pause gameplay">PAUSE</button></header>
 <div class="ef-hud"><div><small>GOLD</small><b id="efGold">0</b></div><div><small>FOOD</small><b id="efFood">0</b></div><div><small>TIMBER</small><b id="efWood">0</b></div><div><small>ORE</small><b id="efOre">0</b></div></div>
 <div class="ef-crown"><span><i class="ef-faction emerald"></i> EMERALD</span><span id="efClock">00:00</span><span><i class="ef-faction crimson"></i> CRIMSON <i class="ef-faction azure"></i> AZURE</span></div>
 <div class="ef-mapframe"><canvas id="efMap" aria-label="Interactive isometric strategic map. Drag to pan and tap a district to select." tabindex="0"></canvas><div class="ef-maptools"><button id="efZoomIn" aria-label="Zoom in">+</button><button id="efZoomOut" aria-label="Zoom out">−</button><button id="efCenter" aria-label="Follow selected squad" aria-pressed="false">⌖</button><button id="efWorld">MAP</button></div><canvas id="efMini" width="112" height="84" aria-label="Mini-map, tap to move camera"></canvas><div class="ef-zone" id="efZone"><span>FRONTIERS</span><small>192 districts • 3 civilizations</small><small>Tap troops to select · drag map</small></div><div hidden id="efPauseLayer" class="ef-pause-layer"><small>IMPERIAL FRONTIERS</small><h2 id="efResult">BATTLEFIELD PAUSED</h2><p id="efPauseCopy"></p><button id="efResume" class="ef-primary">RESUME</button><button id="efRestart">NEW CAMPAIGN</button></div></div>
 <section class="ef-selected"><div><small id="efSector">DISTRICT</small><b id="efTileName">Citadel</b></div><small id="efTileStatus">Healthy</small></section>
 <div class="ef-squad-head"><small>YOUR SQUADS</small><button id="efMulti" aria-pressed="false">MULTI</button><button id="efAllArmy">ALL ARMY</button><button id="efWorkers">WORKERS</button></div>
 <div class="ef-squads" id="efSquads"></div>
 <div class="ef-commands"><button id="efMove">MARCH</button><button id="efAttack" class="ef-attack">ATTACK</button><button id="efGuard">DEFEND</button><button id="efGather">GATHER</button><button id="efSplit">SPLIT</button></div>
 <section class="ef-tray"><div class="ef-traytabs" role="group" aria-label="Kingdom orders"><button data-ef-tray="build">CONSTRUCT</button><button data-ef-tray="train">RECRUIT</button><button data-ef-tray="research">RESEARCH</button><button data-ef-tray="trade">TRADE</button></div><div class="ef-actions" id="efActions"></div></section>
 <div id="efNotice" class="ef-notice" role="status"></div><details class="ef-history"><summary>WAR COUNCIL • <span id="efScore">0</span> SCORE</summary><div id="efHistory"></div></details><footer>LIVE CAMPAIGN • LOCAL SAVES • NO RANKED REWARDS</footer>`;
 app.append(root);
 const $=<T extends HTMLElement=HTMLElement>(sel:string)=>root.querySelector<T>(sel)!;
 const canvas=$<HTMLCanvasElement>('#efMap'),mini=$<HTMLCanvasElement>('#efMini'),ctx=canvas.getContext('2d'),mc=mini.getContext('2d');if(!ctx||!mc){root.remove();onExit();return {close:()=>{}};}
 // Confirm the actual mounted play state synchronously; image decoding, canvas painting and HUD work cannot delay Mini Omni lifecycle.
 app.dataset.gameplayActive=String(running&&s.phase==='live');
 let w=1,h=1;const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 function save(){writeArcadeSave(key,s);lastSave=s.tick;}
 function syncActive(){const next=String(running&&s.phase==='live');if(app.dataset.gameplayActive!==next)app.dataset.gameplayActive=next;}
 function resize(){const b=canvas.getBoundingClientRect();w=Math.max(1,b.width);h=Math.max(1,b.height);const dpr=Math.min(devicePixelRatio||1,1.7,Math.sqrt(520000/(w*h)));canvas.width=Math.max(1,Math.floor(w*dpr));canvas.height=Math.max(1,Math.floor(h*dpr));canvas.dataset.pixelBudget=String(canvas.width*canvas.height);draw(performance.now());}
 function draw(now:number){
  if(disposed||!ctx||!mc)return;if(follow){const f=s.squads.find(u=>s.selected.includes(u.id));if(f){const p=unitPosition(f);camera.x+=(p.x-camera.x)*.32;camera.y+=(p.y-camera.y)*.32;}else{follow=false;$('#efCenter').setAttribute('aria-pressed','false');}}ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);drawFrontier(ctx,s,w,h,camera,selectedTile,running&&!reducedMotion.matches?now/1000:0);
  canvas.dataset.camera=JSON.stringify(camera);canvas.dataset.selectedTile=String(selectedTile);canvas.dataset.artReady=String(artCount());canvas.dataset.unitArtReady=String(unitArtCount());canvas.dataset.frames=String(++frame);canvas.dataset.tick=String(s.tick);
  mc.clearRect(0,0,mini.width,mini.height);const cw=mini.width/FW,ch=mini.height/FH;
  for(let i=0;i<FN;i++){const t=s.tiles[i]!,p=coord(i);mc.fillStyle=t.owner===0?'#6ba985':t.owner===1?'#d67c66':t.owner===2?'#679ac6':t.terrain==='river'?'#477b88':t.terrain==='forest'?'#39634b':'#627255';mc.globalAlpha=s.revealed[i]?1:.42;mc.fillRect(p.x*cw,p.y*ch,cw,ch);}
  mc.globalAlpha=1;for(const u of s.squads.filter(u=>u.team===0)){const p=unitPosition(u);mc.fillStyle='#ffe0a0';mc.fillRect(p.x*cw,p.y*ch,2,2);}
  mc.strokeStyle='#f7e1a5';mc.strokeRect(Math.max(0,camera.x*cw-9),Math.max(0,camera.y*ch-7),18,14);
 }
 function controls(){
  const t=s.tiles[selectedTile]!,active=running&&s.phase==='live',choices=s.squads.filter(u=>u.team===0&&s.selected.includes(u.id)),wallet=s.wallet[0]!,canAfford=(v:Record<Resource,number>)=>rkeys.every(k=>wallet[k]>=v[k]),known=s.revealed[selectedTile];
  $('#efSector').textContent='DISTRICT '+(selectedTile+1)+' • '+t.terrain.toUpperCase()+' • '+(t.owner===0?'EMERALD':t.owner===1?'CRIMSON':t.owner===2?'AZURE':'FRONTIER');
  $('#efTileName').textContent=!known?'Unexplored':t.building?STRUCTURES[t.building].name:t.terrain==='forest'?'Timber grove':t.terrain==='ore'?'Ore deposit':t.terrain==='berries'?'Berry field':t.terrain==='river'?'Deep river':t.terrain==='bridge'?'Stone crossing':'Open land';
  $('#efTileStatus').textContent=!known?'Explore to reveal':t.building?(t.buildUntil>s.tick?'Building '+timer(t.buildUntil-s.tick):t.hp?t.hp+'/'+t.maxHp+' HP · L'+t.level:'Destroyed'):t.deposit?t.deposit+' remaining':'';
  const unitKey=s.squads.filter(u=>u.team===0).map(u=>u.id+':'+u.count+':'+u.hp+':'+u.stance+':'+s.selected.includes(u.id)).join('|');
  if(unitKey!==unitSignature){unitSignature=unitKey;$('#efSquads').innerHTML=s.squads.filter(u=>u.team===0).map(u=>`<button data-ef-unit="${u.id}" aria-pressed="${s.selected.includes(u.id)}"><i class="ef-unit-icon">${unitIcon[u.kind]}</i><b>${UNITS[u.kind].name} ${u.count}</b><small>${u.stance} · ${u.hp} HP</small></button>`).join('')||'<small>No surviving squads.</small>';}
  $('#efMulti').setAttribute('aria-pressed',String(multi));
  $('#efMove').toggleAttribute('disabled',!active||!choices.length||t.terrain==='river');$('#efAttack').toggleAttribute('disabled',!active||!choices.some(u=>u.kind!=='worker')||t.terrain==='river');$('#efGuard').toggleAttribute('disabled',!active||!choices.length||t.terrain==='river');$('#efGather').toggleAttribute('disabled',!active||!choices.some(u=>u.kind==='worker')||!['forest','ore','berries'].includes(t.terrain)||!t.deposit);$('#efSplit').toggleAttribute('disabled',!active||choices.length!==1||choices[0]?.kind==='worker'||(choices[0]?.count??0)<2);
  for(const b of root.querySelectorAll<HTMLButtonElement>('[data-ef-tray]'))b.setAttribute('aria-pressed',String(b.dataset.efTray===tray));
  const btn=(value:string,label:string,desc:string,disabled:boolean)=>`<button data-ef-order="${value}" ${disabled?'disabled':''}><b>${label}</b><small>${desc}</small></button>`;
  let body='';
  if(tray==='build'){
   const canBuild=known&&!t.building&&['grass','hill'].includes(t.terrain)&&(t.owner===0||t.owner===-1&&around(selectedTile).some(i=>s.tiles[i]?.owner===0));
   if(t.owner===0&&t.building&&t.hp>0)body+=btn('upgrade','UPGRADE DISTRICT',t.level>=3?'MAX LEVEL':'80 gold × level · 65 wood × level · 35 ore × level',!active||t.level>=3||t.buildUntil>s.tick||wallet.gold<80*t.level||wallet.wood<65*t.level||wallet.ore<35*t.level)+btn('repair','REPAIR DISTRICT','25 gold · 45 wood · 15 ore',!active||t.hp>=t.maxHp||t.buildUntil>s.tick||wallet.gold<25||wallet.wood<45||wallet.ore<15);
   else body+=`<p>${canBuild?'Build on this connected district.':'Select an empty grass or hill district connected to your territory.'}</p>`;
   for(const name of (Object.keys(STRUCTURES) as Structure[]).filter(b=>b!=='hq'&&b!=='village')){const v=STRUCTURES[name];body+=btn('build:'+name,v.name,cost(v.cost)+' • '+v.seconds+'s',!active||!canBuild||!canAfford(v.cost));}
  }else if(tray==='train'){
   const can=(b:Structure)=>s.tiles.some(t=>t.owner===0&&t.building===b&&t.hp>0&&t.buildUntil<=s.tick);
   for(const k of Object.keys(UNITS) as UnitKind[]){const v=UNITS[k],req=k==='worker'?'hq':k==='siege'?'forge':k==='cavalry'?'outpost':'barracks',tech=k==='archer'?'archery':k==='siege'?'steel':k==='cavalry'?'cavalry':null;body+=btn('train:'+k,v.name+' ×'+v.size,!can(req)?'Requires '+STRUCTURES[req].name:tech&&!s.tech.includes(tech)?'Requires '+TECHNOLOGIES[tech].name:cost(v.cost)+' • '+v.seconds+'s',!active||!can(req)||!!tech&&!s.tech.includes(tech)||!canAfford(v.cost));}
   for(const j of s.queue.filter(j=>j.team===0))body+=`<p class="ef-queue">${UNITS[j.kind].name} training • ${timer(j.until-s.tick)}</p>`;
  }else if(tray==='research'){
   for(const k of Object.keys(TECHNOLOGIES) as Tech[]){const v=TECHNOLOGIES[k],done=s.tech.includes(k),locked=!v.requires.every(t=>s.tech.includes(t)),lab=s.tiles.some(t=>t.owner===0&&t.building==='lab'&&t.hp>0&&t.buildUntil<=s.tick);body+=btn('tech:'+k,(done?'✓ ':'')+v.name,done?v.desc:s.research?.tech===k?'Researching '+timer(s.research.until-s.tick):!lab?'Requires academy':locked?'Requires '+v.requires.map(t=>TECHNOLOGIES[t].name).join(', '):cost(v.cost)+' • '+v.desc,!active||done||!!s.research||locked||!lab||!canAfford(v.cost));}
  }else{
   const market=s.tiles.some(t=>t.owner===0&&t.building==='market'&&t.buildUntil<=s.tick&&t.hp>0);for(const k of ['food','wood','ore'] as const)body+=btn('trade:'+k,'SELL '+k.toUpperCase(),market?'60 '+k+' → '+(k==='ore'?105:80)+' gold':'Build trade port',!active||!market||wallet[k]<60)+btn('buy:'+k,'IMPORT '+k.toUpperCase(),market?(k==='ore'?150:120)+' gold → 60 '+k:'Build trade port',!active||!market||wallet.gold<(k==='ore'?150:120));
  }
  if(body!==uiSignature){uiSignature=body;$('#efActions').innerHTML=body;}
 }
 function updateUI(force=false){
  if(disposed)return;
  for(const k of rkeys)$('#ef'+k[0]!.toUpperCase()+k.slice(1)).textContent=metal(s.wallet[0]![k]);
  const seconds=Math.floor(s.tick/10);$('#efClock').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  $('#efScore').textContent=metal(s.score);if(s.notice!==lastNotice){lastNotice=s.notice;message=s.notice;}
  $('#efNotice').textContent=message;$('#efPause').textContent=running?'PAUSE':'RESUME';
  $('#efPauseLayer').hidden=running&&s.phase==='live';$('#efResult').textContent=s.phase==='victory'?'EMPIRE VICTORIOUS':s.phase==='defeat'?'CITADEL LOST':'BATTLEFIELD PAUSED';
  $('#efPauseCopy').textContent=s.phase==='victory'?'Both rival citadels fell. New high score: '+metal(s.score):s.phase==='defeat'?'Recruit, fortify and expand your resource economy before attacking.':'No time advances while paused. Resume your saved world.';
  $('#efResume').hidden=s.phase!=='live';$('#efRestart').textContent=confirmNew?'CONFIRM NEW CAMPAIGN':'NEW CAMPAIGN';$('#efHistory').textContent=s.history.join(' • ');
  controls();syncActive();
 }
 function stop(){if(lastFrame)cancelAnimationFrame(lastFrame);lastFrame=0;acc=0;}
 function loop(now:number){
  lastFrame=0;if(disposed||!running||document.hidden)return;
  if(!lastTick)lastTick=now;acc+=Math.max(0,Math.min(250,now-lastTick));lastTick=now;
  const steps=Math.min(3,Math.floor(acc/TICK_MS));if(steps){acc-=steps*TICK_MS;stepFrontier(s,steps);if(s.tick-lastSave>=10)save();}
  if(now-lastUI>200||s.phase!=='live'){lastUI=now;updateUI();}
  // On reduced-motion devices, only paint changed fixed-step simulations. Ordinary motion keeps the bounded 30fps canvas.
  if(visible&&(reducedMotion.matches?steps>0&&now-lastPaint>=90:now-lastPaint>=32)){lastPaint=now;draw(now);}if(s.phase==='live')lastFrame=requestAnimationFrame(loop);else{running=false;save();updateUI(true);}
 }
 function schedule(){if(!lastFrame&&running&&!document.hidden&&!disposed){lastTick=0;lastFrame=requestAnimationFrame(loop);}}
 function pause(){running=false;stop();save();message='Battlefield paused. Campaign saved.';updateUI(true);draw(performance.now());}
 function resume(){if(s.phase!=='live')return;confirmNew=false;running=true;message='Battlefield resumed.';updateUI(true);schedule();}
 function order(ok:boolean,fail:string){message=ok?s.notice:fail;save();updateUI(true);draw(performance.now());}
 function center(){follow=!follow;$('#efCenter').setAttribute('aria-pressed',String(follow));const u=s.squads.find(u=>s.selected.includes(u.id));if(follow)Object.assign(camera,u?unitPosition(u):coord(s.capitals[0]!));draw(performance.now());}
 function fit(){follow=false;$('#efCenter').setAttribute('aria-pressed','false');camera={x:(FW-1)/2,y:(FH-1)/2,zoom:Math.min(.8,Math.max(.28,Math.min(w/((FW+FH)*41),h/((FW+FH)*21.5))))};draw(performance.now());}
 function zoom(factor:number){camera.zoom=Math.max(.28,Math.min(1.65,camera.zoom*factor));draw(performance.now());}
 function selectTile(i:number){if(i<0||i>=FN)return;selectedTile=i;controls();draw(performance.now());}
 let drag:{id:number;x:number;y:number;camera:Camera;moved:boolean}|null=null;
 canvas.addEventListener('pointerdown',e=>{if(!drag){canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,camera:{...camera},moved:false};}});
 canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>7)drag.moved=true;if(drag.moved){follow=false;$('#efCenter').setAttribute('aria-pressed','false');const a=dx/(41*camera.zoom),b=dy/(21.5*camera.zoom);camera.x=Math.max(-1,Math.min(FW,drag.camera.x-(a+b)/2));camera.y=Math.max(-1,Math.min(FH,drag.camera.y-(b-a)/2));draw(performance.now());}});
 canvas.addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const moved=drag.moved;drag=null;if(!moved){const b=canvas.getBoundingClientRect();const px=e.clientX-b.left,py=e.clientY-b.top;selectTile(unproject(px,py,w,h,camera));const own=s.squads.filter(u=>u.team===0).map(u=>{const pos=unitPosition(u),p=project(pos.x,pos.y,w,h,camera);return {u,d:Math.hypot(px-p.x,py-p.y)};}).sort((a,b)=>a.d-b.d)[0];if(own&&own.d<9*camera.zoom){s.selected=multi?(s.selected.includes(own.u.id)?s.selected.filter(id=>id!==own.u.id):[...s.selected,own.u.id]):[own.u.id];controls();draw(performance.now());}}});
 canvas.addEventListener('pointercancel',()=>{drag=null;});
 canvas.addEventListener('keydown',e=>{const p=coord(selectedTile);if(e.key==='ArrowLeft'&&p.x>0)selectTile(selectedTile-1);else if(e.key==='ArrowRight'&&p.x<FW-1)selectTile(selectedTile+1);else if(e.key==='ArrowUp'&&p.y>0)selectTile(selectedTile-FW);else if(e.key==='ArrowDown'&&p.y<FH-1)selectTile(selectedTile+FW);else return;e.preventDefault();});
 mini.addEventListener('pointerup',e=>{follow=false;$('#efCenter').setAttribute('aria-pressed','false');const b=mini.getBoundingClientRect();camera.x=Math.max(0,Math.min(FW-1,(e.clientX-b.left)/b.width*FW));camera.y=Math.max(0,Math.min(FH-1,(e.clientY-b.top)/b.height*FH));if(camera.zoom<.55)camera.zoom=.85;draw(performance.now());});
 root.addEventListener('click',e=>{
  const b=(e.target as Element|null)?.closest<HTMLButtonElement>('button');if(!b||b.disabled)return;
  if(b.dataset.efTray){tray=b.dataset.efTray as Tray;controls();return;}
  if(b.dataset.efUnit){const id=Number(b.dataset.efUnit);s.selected=multi?(s.selected.includes(id)?s.selected.filter(n=>n!==id):[...s.selected,id]):[id];controls();draw(performance.now());return;}
  if(b.dataset.efOrder&&running&&s.phase==='live'){const [kind,name]=b.dataset.efOrder.split(':');let ok=false;
   if(kind==='build')ok=buildFrontier(s,selectedTile,name as Structure);else if(kind==='upgrade')ok=upgradeFrontier(s,selectedTile);else if(kind==='repair')ok=repairFrontier(s,selectedTile);else if(kind==='train')ok=trainFrontier(s,name as UnitKind);else if(kind==='tech')ok=researchFrontier(s,name as Tech);else if(kind==='trade')ok=tradeFrontier(s,name as 'food'|'wood'|'ore');else if(kind==='buy')ok=buyFrontier(s,name as 'food'|'wood'|'ore');order(ok,'Order unavailable. Check resources and prerequisites.');return;
  }
  switch(b.id){
   case 'efExit':close();break;case 'efPause':running?pause():resume();break;case 'efResume':resume();break;
   case 'efRestart':if(confirmNew){s=newFrontier(difficulty,381+(s.tick%100));selectedTile=s.capitals[0]!;camera=defaultCamera(s);follow=false;$('#efCenter').setAttribute('aria-pressed','false');confirmNew=false;running=true;message=s.notice;save();updateUI(true);schedule();}else{confirmNew=true;$('#efRestart').textContent='CONFIRM NEW CAMPAIGN';}break;
   case 'efZoomIn':zoom(1.2);break;case 'efZoomOut':zoom(1/1.2);break;case 'efCenter':center();break;case 'efWorld':fit();break;
   case 'efMulti':multi=!multi;controls();break;case 'efAllArmy':s.selected=s.squads.filter(u=>u.team===0&&u.kind!=='worker').map(u=>u.id);controls();draw(performance.now());break;case 'efWorkers':s.selected=s.squads.filter(u=>u.team===0&&u.kind==='worker').map(u=>u.id);controls();draw(performance.now());break;
   case 'efMove':order(orderMove(s,s.selected,selectedTile),'No route or selected squad.');break;case 'efAttack':order(orderMove(s,s.selected,selectedTile,'assault'),'Choose a reachable target and combat squad.');break;case 'efGuard':order(orderMove(s,s.selected,selectedTile,'guard'),'Choose a reachable district.');break;case 'efGather':order(orderGather(s,s.selected,selectedTile),'Select workers and a resource deposit.');break;case 'efSplit':order(splitSquad(s,s.selected[0]??-1)!==null,'Select one squad with at least two soldiers.');break;
  }
 });
 const ro=new ResizeObserver(resize);ro.observe(canvas);
 const io=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;schedule();});io.observe(canvas);
 const hide=()=>{if(document.hidden&&running)pause();};document.addEventListener('visibilitychange',hide);
 function close(){if(disposed)return;save();disposed=true;running=false;stop();if(artFrame){cancelAnimationFrame(artFrame);artFrame=0;}ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',hide);root.remove();app.dataset.gameplayActive='false';onExit();}
 // All 22 asset callbacks share the live loop; a paused view coalesces them into one browser frame.
 loadFrontierArt(()=>{if(disposed)return;canvas.dataset.artReady=String(artCount());canvas.dataset.unitArtReady=String(unitArtCount());if(artFrame||running&&visible)return;artFrame=requestAnimationFrame(()=>{artFrame=0;if(!disposed&&visible)draw(performance.now());});});resize();save();updateUI(true);schedule();
 return {close};
}
