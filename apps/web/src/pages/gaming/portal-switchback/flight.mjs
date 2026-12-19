import {buildView} from './art.mjs';
import {REALMS,realmAt,approach,displayProgress} from './realms.mjs';
import {courseTime,elapsedLabel} from './endless.mjs';
import {retryPlan,scoreTarget} from './surge.mjs';
import {DAILY_STORE,dailyCircuit,medal,readDayRecords,saveDayRecord,dailyResult} from './daily.mjs';
import {TURN_NOTICE,TURN_WINDOW} from './switchback.mjs';
import {beginManeuver} from './relic.mjs';
import {flightGesture} from './gesture.mjs';
import {ghostKeyFor,createRecorder,readGhost,ghostAt,preferGhost} from './ghost.mjs';
import {DURATION,STEP,STANDARD,ESCAPE,ENDLESS,DAILY,RELIC,SWITCHBACK,isSwitchback,courseKey,isEndless,isDaily,isRelic,isWaveCourse,waveAt,isVaultFinale,shutterWarning,createRun,tick,phase,steer} from './rules.mjs';
const $=id=>document.getElementById(id);
const root=$('game'),host=$('view'),brief=$('brief'),launch=$('launch'),pause=$('pause'),count=$('countdown');
const controls=[$('left'),$('right'),$('phase')],cue=$('cue'),pickup=$('pickup'),rematch=$('rematch'),jump=$('jump'),slide=$('slide'),relicCall=$('relic-call');
const targetBox=$('surge-target'),results=$('surge-results'),copyDaily=$('daily-copy'),dailyBanner=$('daily-banner'),copyStatus=$('daily-copy-status'),shareText=$('daily-share'),legs=REALMS.map((_,i)=>$('leg'+(i+1)));
const view=buildView(host);host.dataset.engine=view.engine;
const selection=$('quality'),qualityKey='rb.portal-dash.rendering.v1';
try{selection.value=localStorage.getItem(qualityKey)||'auto';}catch{}
if(!selection.value)selection.value='auto';
if(!view.setQuality){selection.disabled=true;selection.title='Using compatibility graphics.';}
else view.setQuality(selection.value);
selection.addEventListener('change',()=>{view.setQuality?.(selection.value);view.draw(run,0,false,performance.now(),state==='finished'?null:rivalFrame());try{localStorage.setItem(qualityKey,selection.value);}catch{}});
const storage='rb.portal-dash.private-playtest.best.v1',coursePreference='rb.portal-dash.playtest.course.v1';
const bestKey=k=>k===ESCAPE?storage+'.vault':k===ENDLESS?storage+'.endless':k===RELIC?storage+'.relic':k===SWITCHBACK?storage+'.switchback':storage;
const readBest=k=>{try{return Math.min((k===ENDLESS||k===RELIC||k===SWITCHBACK)?1e9:1e6,Math.max(0,Number(localStorage.getItem(bestKey(k)))||0));}catch{return 0;}};
const ghostToggle=$('race-ghost'),ghostPace=$('ghost-pace'),courseSelect=$('course');
const vaultWarning=$('vault-warning'),laneLabels=['LEFT','CENTER','RIGHT'],laneChips=['vault-l','vault-c','vault-r'].map($);
const loadGhost=k=>{if(k===ENDLESS||k===DAILY||k===RELIC||k===SWITCHBACK)return null;try{return readGhost(localStorage.getItem(ghostKeyFor(k)),k);}catch{return null;}};
const modeRecords=new Map();
let today=dailyCircuit(),dayRuns={};
try{dayRuns=readDayRecords(localStorage.getItem(DAILY_STORE));}catch{}
function refreshDaily(){
 dailyBanner.hidden=selectedCourse!==DAILY||state==='running'||state==='countdown';
 if(selectedCourse!==DAILY)return;
 label('daily-date',today.id+' UTC');
 label('daily-medal',state==='finished'?medal(run.won,run.score).toUpperCase():'BRONZE 3K · SILVER 6.5K · GOLD 11.5K');
}
let selectedCourse=STANDARD,bestGhost=loadGhost(STANDARD),rival=null,recorder=null,persistedGhost=!!bestGhost;
const ghostFrame={x:0,phase:false,score:0};
let best=readBest(STANDARD),run=createRun(STANDARD),state='ready',countdown=2.7,accum=0,last=0,raf=0,pointer=null,cueUntil=0,feelUntil=0;
let uiKey='',lastRealm='city',pickupUntil=0,startBest=0,lastTargetScore=-1,quick=false,swipeWidth=0;
const named=new Map();
const label=(id,value)=>{let el=named.get(id);if(!el){el=$(id);named.set(id,el);}if(el.textContent!==value)el.textContent=value;};
const data=(el,k,v)=>{if(el.dataset[k]!==v)el.dataset[k]=v;};
const attr=(el,k,v)=>{if(el.getAttribute(k)!==v)el.setAttribute(k,v);};
const msg=(value,seconds=1.2)=>{cue.textContent=value;cueUntil=run.t+seconds;};
function refreshGhost(){
 ghostToggle.disabled=!bestGhost||state==='paused'||selectedCourse===ENDLESS||selectedCourse===DAILY||selectedCourse===RELIC||selectedCourse===SWITCHBACK;
 label('ghost-note',bestGhost
  ? (persistedGhost?'Device ghost: ':'This session’s ghost: ')+bestGhost.score.toLocaleString()+' points. You race its score on the same route.'
  : selectedCourse===SWITCHBACK?'Two branches. One shield. Your best stays on this device.':selectedCourse===RELIC?'One shield. No Phase. Your Relic best stays on-device.':selectedCourse===DAILY?'Same route all day. Records stay in this browser.':selectedCourse===ENDLESS?'No ghost here: block patterns change each run.':selectedCourse===ESCAPE?'Finish Gold Vault Escape to unlock its own ghost.':'Finish the route to unlock your ghost.');
 ghostPace.hidden=!(rival&&(state==='running'||state==='countdown'||state==='paused'));
}
function rivalFrame(){return ghostAt(rival,run.t,ghostFrame);}
function pace(){
 if(!rival)return;
 const recorded=rivalFrame();
 const difference=run.score-recorded.score;
 label('ghost-pace',difference===0?'Ghost: tied':difference>0?'You +'+difference.toLocaleString():'Ghost +'+(-difference).toLocaleString());
 ghostPace.dataset.ahead=String(difference>0);
}
function mode(next){
 state=next;root.dataset.mode=next;pause.disabled=!(next==='running'||next==='countdown');
 controls[0].disabled=controls[1].disabled=next!=='running';
 controls[2].disabled=next!=='running'||run.recharge>0||isRelic(run);
 refreshRelic();
 brief.hidden=next==='running'||next==='countdown';
 if(next!=='countdown')count.textContent='';
 if(next!=='running')label('portal-next','');
 courseSelect.disabled=next==='paused';
 const active=next==='running'||next==='countdown',finished=isWaveCourse(run)&&next==='finished';
 targetBox.hidden=!(isWaveCourse(run)&&active);
 results.hidden=!finished;
 rematch.hidden=!(isEndless(run)&&finished);
 copyDaily.hidden=!(isDaily(run)&&finished);
 if(!finished||!isDaily(run)){copyStatus.hidden=true;shareText.hidden=true;}
 refreshDaily();
 if(!active)pickup.textContent='';
 refreshGhost();updateVault();
}
function reset(retry=false,same=false){
 if(selectedCourse===DAILY){today=dailyCircuit();best=dayRuns[today.id]?.score??0;}
 const fresh=selectedCourse===DAILY?today.seed:(selectedCourse===ENDLESS||selectedCourse===RELIC||selectedCourse===SWITCHBACK)?Math.floor(Math.random()*0x100000000):0;
 const plan=retryPlan(retry&&(selectedCourse===ENDLESS||selectedCourse===DAILY||selectedCourse===RELIC||selectedCourse===SWITCHBACK),same,run.seed,fresh);
 quick=plan.seconds<1;startBest=best;lastTargetScore=-1;pickupUntil=0;pickup.textContent='';
 run=createRun(selectedCourse,plan.seed);rival=ghostToggle.checked?bestGhost:null;recorder=isWaveCourse(run)?null:createRecorder(selectedCourse);recorder?.sample(run);pointer=null;accum=0;countdown=plan.seconds;last=0;uiKey='';cue.textContent='';cueUntil=feelUntil=0;root.dataset.feel='';
 mode('countdown');lastRealm=realmAt(run.t).id;root.dataset.zone=lastRealm;paintHUD();pace();animate();
}
function animate(){if(!raf)raf=requestAnimationFrame(frame);}
function updateVault(){
 const show=(state==='running'||state==='paused')&&isVaultFinale(run),warning=show?shutterWarning(run):null;
 data(root,'finale',String(show));
 if(vaultWarning.hidden===show)vaultWarning.hidden=!show;
 if(!show)return;
 if(warning){
  const name=laneLabels[warning.open+1];
  label('vault-hint',warning.final?'FINAL GATE: '+name+' OPEN':name+' LANE OPEN');
  label('vault-timer',Math.max(0,warning.at-run.t).toFixed(1)+'s');
 }else{
  label('vault-hint',run.t>=58.75?'EXIT PORTAL':'VAULT CLOSING');
  label('vault-timer','');
 }
 laneChips.forEach((chip,i)=>data(chip,'open',String(!!warning&&warning.open===i-1)));
}
courseSelect.addEventListener('change',()=>{
 if(state==='running'||state==='countdown'||state==='paused')return;
 modeRecords.set(selectedCourse,{best,bestGhost,persistedGhost});
 selectedCourse=courseKey(courseSelect.value);
 try{localStorage.setItem(coursePreference,selectedCourse);}catch{}
 const cached=modeRecords.get(selectedCourse),stored=cached?.bestGhost??loadGhost(selectedCourse);
 if(selectedCourse===DAILY){today=dailyCircuit();best=dayRuns[today.id]?.score??0;}else best=cached?.best??readBest(selectedCourse);bestGhost=stored;persistedGhost=cached?.persistedGhost??!!stored;
 run=createRun(selectedCourse);rival=null;uiKey='';
 $('brief-title').textContent=selectedCourse===ESCAPE?'Gold Vault Escape':selectedCourse===ENDLESS?'Endless Survival':selectedCourse===DAILY?'Daily Circuit':selectedCourse===RELIC?'Relic Run':selectedCourse===SWITCHBACK?'Switchback Run':'One ship. Five worlds.';
 $('brief-copy').textContent=selectedCourse===ESCAPE?
  'Survive to the last 15 seconds. Follow the open lane or time Phase when the shutters close.':selectedCourse===ENDLESS?
  'Survive as long as your shields hold. Waves get tighter. Take gold cores near blockers for more points, and chain pickups to multiply them.':selectedCourse===DAILY?
  'One 60-second route for every player today. Finish the run to earn a medal. Retry as often as you like.':
  selectedCourse===SWITCHBACK?'Swipe left or right when TURN NOW lights up. At a fork: left for Cloud Ruins, right for Gold Vault and riskier jumps. Miss a turn and the run is over.':selectedCourse===RELIC?'Swipe up to jump breaks and down to slide under beams. Dodge blockers left or right. One hit ends the run.':'Swipe across lanes, collect rift cores, and phase through a blocker when you’re boxed in.';
 launch.textContent=selectedCourse===SWITCHBACK?'Start Switchback Run':'Launch flight';$('bestline').textContent=best?'Course best: '+best.toLocaleString():'This course has its own device best.';
 mode('ready');paintHUD();view.draw(run,0,false,performance.now());
});
function refreshRelic(){
 const relic=isRelic(run),enabled=state==='running'&&relic;
 jump.hidden=slide.hidden=!relic;controls[2].hidden=relic;
 jump.disabled=slide.disabled=!enabled;
 const row=enabled?waveAt(run,run.next):null;
 const dt=row?row.at-run.t:Infinity;
 relicCall.hidden=!(row&&dt<=(row.trick==='turn'?TURN_NOTICE:1.65));
 if(relicCall.hidden)return;
 if(row.trick==='turn'){
  const now=dt<=TURN_WINDOW;
  const direction=row.preferred===1?'RIGHT':'LEFT';
  const choice=run.queuedTurn===1?'RIGHT':'LEFT';
  label('relic-alert',run.queuedTurn?choice+' LOCKED':row.fork?(now?'CHOOSE NOW · LEFT / RIGHT':'FORK · CLOUD / VAULT'):(now?'TURN NOW: ':'TURN AHEAD: ')+direction);
  label('relic-beat',Math.max(0,dt).toFixed(1)+'s');
  data(relicCall,'kind',row.fork?'fork':'turn');data(relicCall,'now',String(now));return;
 }
 const lane=laneLabels[run.lane+1],safe=row.cores.map(l=>laneLabels[l+1]).join(' OR ');
 const action=row.trick==='jump'?'JUMP':row.trick==='slide'?'SLIDE':'MOVE';
 const badLane=row.walls.includes(run.lane);
 label('relic-alert',row.trick==='weave'?badLane?'MOVE TO '+safe:'HOLD '+lane:action+(badLane?' IN '+safe:''));
 label('relic-beat',Math.max(0,dt).toFixed(1)+'s');
 data(relicCall,'kind',row.trick);
 data(relicCall,'now',String(dt<=(row.trick==='slide'?.39:.48)));
}
function paintHUD(){
 const forever=isEndless(run),waves=isWaveCourse(run),inRealm=courseTime(run.t,forever);
 const rt=forever?elapsedLabel(run.t):Math.max(0,DURATION-run.t).toFixed(1),charge=run.recharge>0?Math.ceil(run.recharge)+'s':'Ready';
 const key=[rt,realmAt(inRealm).id,run.shields,run.score,run.chain,charge,state,run.lane,run.queuedTurn,waves?run.next:null,Math.floor(run.t*(isRelic(run)?20:5))].join(':');
 if(key===uiKey)return;
 uiKey=key;
 const realm=realmAt(inRealm);
 data(root,'zone',realm.id);
 if(state==='running'&&lastRealm!==realm.id){
  lastRealm=realm.id;msg('ENTERING '+realm.name.toUpperCase(),1.7);
  root.dataset.feel='portal';feelUntil=run.t+.38;
 }
 const next=state==='running'&&!isVaultFinale(run)&&!isSwitchback(run)?(approach(inRealm)??(forever&&inRealm>=57?REALMS[0]:null)):null;
 label('portal-next', next?'NEXT PORTAL: '+next.name.toUpperCase():'');
 label('time',rt);attr($('time'),'aria-label',forever?'Survival time '+rt:'Time remaining '+rt);label('sector',isVaultFinale(run)?'GOLD VAULT ESCAPE':isSwitchback(run)&&run.branch?run.branch.toUpperCase():realm.name.toUpperCase());updateVault();label('shield','SHIELDS '+run.shields+' / '+(isRelic(run)?1:3));
 attr($('shield'),'aria-label',run.shields+' of '+(isRelic(run)?1:3)+' shields');
 label('score',run.score.toLocaleString());label('chain',waves?'WAVE '+(run.next+1)+' · ×'+run.mult:'CHAIN ×'+run.chain);label('charge',charge);
 controls[2].disabled=state!=='running'||run.recharge>0||isRelic(run);
 refreshRelic();
 for(let n=0;n<legs.length;n++){
  const fill=Math.floor(displayProgress(inRealm,n))+'%';
  if(legs[n].style.getPropertyValue('--fill')!==fill)legs[n].style.setProperty('--fill',fill);
 }
 if(waves&&lastTargetScore!==run.score){
  lastTargetScore=run.score;const target=scoreTarget(run.score,startBest);
  label('surge-target-label',target.label);targetBox.style.setProperty('--target-fill',target.fill+'%');
  data(targetBox,'beaten',String(target.beaten));
 }
 data(root,'lane',String(run.lane));data(root,'world',String(REALMS.indexOf(realm)+1));data(root,'course',run.courseId);
}
function onGameEvent(name){
 if(name==='turn'){msg(run.lastTurn.fork?'ENTERING '+run.branch.toUpperCase():'CORNER CLEARED',.85);}
 else if(name==='phased'||name==='vault-phase')msg(name==='vault-phase'?'FINAL GATE PHASED · +90':'BLOCKER PHASED · +90');
 else if(name==='vault-open')msg('FINAL GATE CLEARED');
 else if(name==='hit'||name==='vault-hit'){msg(name==='vault-hit'?'SHUTTER HIT · SHIELD LOST':'SHIELD HIT');root.dataset.feel='hit';feelUntil=run.t+.32;}
 else if(name==='endless-core'){
  const a=run.lastAward;
  if(a){
   pickup.textContent='+'+a.points.toLocaleString()+(a.risk?' GOLD CORE':a.boost?' · ×'+a.mult:'');
   data(pickup,'gold',String(a.risk));pickupUntil=run.t+.58;
   if(a.boost)msg('MULTIPLIER ×'+a.mult,.82);
  }
 }
 else if(name==='endless-phase')msg('SHIELD SAVED · CHAIN RESET',.85);
 else if(name==='core'&&run.chain>1)msg('CORE CHAIN ×'+run.chain,.64);
 else if(name==='finish')finish();
}
function finish(){
 let pb=run.score>best;
 const challenger=recorder?.complete(run);
 const next=preferGhost(bestGhost,challenger);
 const newGhost=next&&next!==bestGhost;
 if(newGhost){
  bestGhost=next;persistedGhost=false;
  try{localStorage.setItem(ghostKeyFor(run.courseId),JSON.stringify(bestGhost));persistedGhost=true;}catch{}
 }
 recorder=null;
 const ghostSummary=rival?(!run.won?' Finish the course to beat your ghost.':run.score>rival.score?' You beat your ghost.':run.score===rival.score?' You tied your ghost.':' Your ghost stays ahead.'):'';

 if(isDaily(run)){
  const prior=dayRuns;
  dayRuns=saveDayRecord(dayRuns,today.id,{score:run.score,cleared:run.won});pb=prior!==dayRuns;
  if(pb){best=dayRuns[today.id].score;try{localStorage.setItem(DAILY_STORE,JSON.stringify(dayRuns));}catch{}}
 }else if(pb){best=run.score;try{localStorage.setItem(bestKey(run.courseId),String(best));}catch{}}

 const gate=isEndless(run)?'Survived '+elapsedLabel(run.t)+' · '+run.next+' waves · '+run.riskCores+' gold cores.':run.won?(run.courseId===ESCAPE?'You escaped the Gold Vault.':'All five worlds cleared.'):run.endReason==='sealed'?'The final shutter sealed. Take the open lane or Phase through.':'Out of shields in '+realmAt(run.t).name.toLowerCase()+'.';
 $('brief-title').textContent=isDaily(run)?(run.won?'Daily Circuit cleared':'Daily Circuit ended'):isEndless(run)?'Survival complete':run.won?(run.courseId===ESCAPE?'Vault escaped':'Flight complete'):run.endReason==='sealed'?'Vault sealed':'Ship down';
 if(isWaveCourse(run)){
  const lanes=run.lastHit?.open?.map(l=>laneLabels[l+1].toLowerCase()).join(' or ');
  $('brief-copy').textContent=isDaily(run)?(run.won?'Finished the same course as every player on this UTC date.':'Out of shields at '+elapsedLabel(run.t)+'. Retry the same route or copy your result.'):run.endReason==='turn'?(run.lastHit.fork?'Missed the fork. Pick a route when CHOOSE NOW lights up.':'Missed the '+(run.lastHit.preferred===1?'right':'left')+' turn. Swipe when TURN NOW lights up.')+' · '+run.turns+' turns cleared.':isRelic(run)&&run.lastHit?'Survived '+elapsedLabel(run.t)+'. '+(run.lastHit.trick==='jump'?'The jump was missed.':run.lastHit.trick==='slide'?'The slide was missed.':'A lane blocker stopped you.'):'Survived '+elapsedLabel(run.t)+'. '+(lanes?'Wave '+run.lastHit.wave+' ended your run. Open lane: '+lanes+'.': 'Make your next run count.');
  label('surge-points',run.score.toLocaleString());
  label('surge-chain',String(run.maxChain));
  label('surge-gold-label',isSwitchback(run)?'Turns cleared':'Gold cores');
  label('surge-gold',String(isSwitchback(run)?run.turns:run.riskCores));
 }else $('brief-copy').textContent=gate+' '+run.score.toLocaleString()+' points · '+run.cores+' cores · best chain ×'+run.maxChain+'.'+ghostSummary;
 launch.textContent=isDaily(run)?'Retry daily course':isEndless(run)?'New run':'Run again';$('bestline').textContent=(pb?'New device best: ':'Device best: ')+best.toLocaleString()+(newGhost?' · New ghost ready':'');
 root.dataset.feel='';cue.textContent='';copyStatus.hidden=true;shareText.hidden=true;mode('finished');paintHUD();
 launch.focus({preventScroll:true});
}
function frame(now){
 raf=0;
 if(state!=='running'&&state!=='countdown')return;
 const interval=last?now-last:16.67,dt=Math.min(Math.max(interval/1000,0),.1);last=now;
 if(state==='countdown'){
  countdown-=dt;
  if(countdown<=0){mode('running');msg('GO',.72);paintHUD();}
  else{const v=quick?'READY':String(Math.ceil(countdown));if(count.textContent!==v)count.textContent=v;}
 } else {
  accum+=dt;
  while(accum>=STEP&&state==='running'){tick(run,STEP,onGameEvent);recorder?.sample(run);accum-=STEP;}
  if(run.t>=cueUntil&&cue.textContent)cue.textContent='';
  if(run.t>=pickupUntil&&pickup.textContent)pickup.textContent='';
  if(run.t>=feelUntil&&root.dataset.feel)root.dataset.feel='';
  paintHUD();pace();
 }
 view.draw(run,interval,state==='running',now,state==='finished'?null:rivalFrame());
 if(state==='running'||state==='countdown')animate();
}
let previous='running';
function hold(why){
 if(state!=='running'&&state!=='countdown')return;
 previous=state;last=0;pointer=null;cue.textContent='';mode('paused');
 $('brief-title').textContent='Flight paused';
 $('brief-copy').textContent=why==='background'?'The timer paused when you switched away.':'Your position and score are held.';
 launch.textContent='Resume flight';$('bestline').textContent=isEndless(run)?'Survival time: '+elapsedLabel(run.t):'Time remaining: '+Math.ceil(DURATION-run.t)+' seconds';
 if(why!=='background')launch.focus({preventScroll:true});
}
function go(){
 if(state==='paused'){mode(previous);last=0;animate();}
 else if(state==='ready'||state==='finished'){reset(state==='finished');}
}
function move(dir){if(state==='running'){steer(run,dir);paintHUD();}}
function maneuver(kind){
 if(state!=='running'||!beginManeuver(run,kind))return;
 msg(kind==='jump'?'JUMP':'SLIDE',.31);paintHUD();
}
function dash(){
 if(state!=='running'||!phase(run))return;
 root.dataset.feel='phase';feelUntil=run.t+.82;msg('PHASE ACTIVE',.82);paintHUD();
}
copyDaily.addEventListener('click',async()=>{
 if(state!=='finished'||!isDaily(run))return;
 const finished=run,formatted=dailyResult(today.id,run.score,run.won);
 try{
  if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(formatted);
  if(run!==finished||state!=='finished')return;
  copyStatus.textContent='Daily score copied.';copyStatus.hidden=false;
 }catch{
  if(run!==finished||state!=='finished')return;
  shareText.hidden=false;shareText.value=formatted;shareText.focus();shareText.select();
  copyStatus.textContent='Select and copy this score.';copyStatus.hidden=false;
 }
});
launch.addEventListener('click',go);rematch.addEventListener('click',()=>{if(state==='finished'&&isEndless(run))reset(true,true);});pause.addEventListener('click',()=>hold('manual'));
 jump.addEventListener('click',()=>maneuver('jump'));slide.addEventListener('click',()=>maneuver('slide'));
 controls[0].addEventListener('click',()=>move(-1));controls[1].addEventListener('click',()=>move(1));controls[2].addEventListener('click',dash);
host.addEventListener('pointerdown',e=>{
 if(state!=='running'||pointer||e.button!==0||!e.isPrimary)return;
 pointer={id:e.pointerId,x:e.clientX,y:e.clientY,used:false};host.setPointerCapture(e.pointerId);
});
const swipe=e=>{
 if(state!=='running')return;
 const action=flightGesture(pointer,e,swipeWidth,isRelic(run));
 if(action==='left'||action==='right')move(action==='left'?-1:1);
 else if(action)maneuver(action);
};
host.addEventListener('pointermove',swipe);
const drop=e=>{if(pointer?.id===e.pointerId)pointer=null;};
host.addEventListener('pointerup',e=>{swipe(e);drop(e);});host.addEventListener('pointercancel',drop);host.addEventListener('lostpointercapture',drop);
document.addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
 const key=e.key.toLowerCase();
 if(state==='running'&&(key==='arrowleft'||key==='a'||key==='arrowright'||key==='d')){e.preventDefault();move(key==='arrowleft'||key==='a'?-1:1);}
 if(state==='running'&&isRelic(run)&&(key==='arrowup'||key==='w'||key==='arrowdown'||key==='s')){
  e.preventDefault();maneuver(key==='arrowup'||key==='w'?'jump':'slide');
 }
 if(state==='running'&&e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();if(isRelic(run))maneuver('jump');else dash();}
 if(key==='escape'){if(state==='paused')go();else hold('manual');}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)hold('background');});
host.addEventListener('webglcontextlost',e=>{e.preventDefault();hold('background');host.dataset.engine='Graphics paused';$('brief-copy').textContent='Graphics paused to protect your device. If the arena stays blank, reload this playtest.';},true);
host.addEventListener('webglcontextrestored',()=>{host.dataset.engine=view.engine;view.resize();view.draw(run,0,false,performance.now(),state==='finished'?null:rivalFrame());},true);
const refresh=()=>{swipeWidth=host.clientWidth;view.resize();view.draw(run,0,false,performance.now(),state==='finished'?null:rivalFrame());};
new ResizeObserver(refresh).observe(host);
let landing=SWITCHBACK;
if(root.dataset.release!=='switchback'){
 try{landing=courseKey(localStorage.getItem(coursePreference)??SWITCHBACK);}catch{}
}
courseSelect.value=landing;
courseSelect.dispatchEvent(new Event('change'));
refresh();
