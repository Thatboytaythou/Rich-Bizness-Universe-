import {supabase} from '../../core/supabase/client';
import {fetchJsonWithTimeout} from '../../core/lifecycle/browser-capabilities';
import {pixelStage,FLOOR} from './samurai-pixel-stage';
import {MatchReplayCapture,saveReplay,type ReplayArgs} from './samurai-match-replay';
import {appearances,starter,challenger,elementalPresets,stylePresets,type FighterProfile} from './samurai-pixel-roster';
import type {Discipline,DisciplineFx} from './samurai-disciplines';
import {basicImpact,impactHeight,type StageImpact} from './samurai-fight-fx';
import type {FighterView} from './samurai-pixel-fighter';
import {activeSkill,SKILL_CAST_ACTIONS} from './samurai-active-skills';
import {motionDuration} from './samurai-skill-motion';
import type {PuppetView} from './samurai-puppets';
import {fusionPlan,FUSION_ACTIONS} from './samurai-fusions';
import {fusionFinisher,newFusionConfirm} from './samurai-fusion-finisher';
import {havocAwakenings,havocUltimates} from './samurai-havoc-techniques';
import {havocEvolutions} from './samurai-evolution';
import {clashes,type Clash} from './samurai-clashes';
import {familyForm,forms} from './samurai-stage-three';
import {validFinisherWire,type FinisherWire} from './samurai-cinematic-finisher';
import {ultimateCastMotion} from './samurai-fighter-ultimate';
import type {CastMotion} from './samurai-cast-choreography';
import './samurai-competitive.css';

const schools=['earth','water','air','fire','light','dark','necromancer','summoner'] as const;
const baseMoves=['none','quick','heavy','low-strike','low-kick','dash','jump','special','ultimate','awaken','air-chain','air-launch','air-chase','air-dive','air-recover'] as const;
const skillMoves=SKILL_CAST_ACTIONS.slice(1) as readonly `skill-${number}`[];
const moves=[...baseMoves,...skillMoves,...FUSION_ACTIONS,'fusion-sky','fusion-ground'] as const;
const poses=['idle','walk','jump','guard','guard-low','dash','quick','heavy','low-strike','low-kick','special','hit','knockdown','fusion-cast','fusion-sky','fusion-ground','launcher','air-follow','skyfall','reversal','flight'];
type Move=typeof moves[number];
type Actor={id:typeof appearances[number];school:Discipline;x:number;y:number;hp:number;aura:number;pose:string;awakeStage:0|1|2;awakeRemaining:number;stage3:boolean};
type TrialEvent={id:number;tick:number;side:0|1;move:Move;damage:number;kind:'miss'|'guard'|'hit'|'cast'|'clash';school:Discipline;slot?:number;pulse?:number;x?:number;mark?:number;originY?:number;primary?:Discipline;catalyst?:Discipline;stage?:1|2;clash?:Clash|'steam';clashY?:number;clashFace?:-1|1;otherSchool?:Discipline;otherSlot?:number;keep?:boolean};
type Trial={phase:'waiting'|'live'|'done'|'abandoned';status:'ok'|'stale'|'rate_limited';seat:0|1;tick:number;remaining:number;countdown:number;ack:number;joined:[boolean,boolean];outcome:'host'|'guest'|'draw'|'abandoned'|null;counted:boolean;events:TrialEvent[];fighters:[Actor,Actor];rules:5;airAction:'launch'|'chase'|'dive'|'recover';airReady:boolean;walls:{side:0|1;x:number;face:-1|1;remaining:number}[];awakeReady:number;ultimateReady:number;finishers:FinisherWire[];skillReady:number[];fusionReady:number;finisherReady:boolean;puppets:PuppetView[]};
type Room={id:string;owner:string;seat:'host'|'guest';fighter:string;school:string;source:'private'|'public'};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
const actor=(v:unknown):v is Actor=>obj(v)&&(appearances as readonly unknown[]).includes(v.id)&&(schools as readonly unknown[]).includes(v.school)&&int(v.x,16,368)&&int(v.y,0,60)&&int(v.hp,0,100)&&int(v.aura,0,100)&&poses.includes(String(v.pose))&&int(v.awakeStage,0,2)&&int(v.awakeRemaining,0,100)&&typeof v.stage3==='boolean';
const clashPairs={steam:{name:'Steam clash',first:['fire',6],second:['water',0],keep:true},...clashes} as const;
function validClash(v:Record<string,unknown>){if(v.kind!=='clash')return v.clash===undefined&&v.clashY===undefined&&v.clashFace===undefined&&v.otherSchool===undefined&&v.otherSlot===undefined&&v.keep===undefined;
 if(typeof v.clash!=='string'||!Object.hasOwn(clashPairs,v.clash))return false;const rule=clashPairs[v.clash as keyof typeof clashPairs];return v.damage===0&&v.school===rule.first[0]&&v.slot===rule.first[1]&&v.otherSchool===rule.second[0]&&v.otherSlot===rule.second[1]&&v.keep===rule.keep&&v.pulse===0&&v.move==='skill-'+v.slot&&int(v.x,0,384)&&int(v.clashY,0,100)&&(v.clashFace===1||v.clashFace===-1);}
const trialEvent=(v:unknown):v is TrialEvent=>obj(v)&&int(v.id,1,8192)&&int(v.tick,0,900)&&(v.side===0||v.side===1)&&(moves as readonly unknown[]).includes(v.move)&&int(v.damage,0,27)&&['miss','guard','hit','cast','clash'].includes(String(v.kind))&&validClash(v)&&(schools as readonly unknown[]).includes(v.school)&&(v.slot===undefined||int(v.slot,0,9))&&(v.pulse===undefined||int(v.pulse,0,7))&&(v.x===undefined||int(v.x,-100,500))&&(v.mark===undefined||int(v.mark,16,368))&&(v.originY===undefined||int(v.originY,0,60))&&(v.primary===undefined||(schools as readonly unknown[]).includes(v.primary))&&(v.catalyst===undefined||(schools as readonly unknown[]).includes(v.catalyst))&&(v.stage===undefined||v.move==='awaken'&&(v.stage===1||v.stage===2));
const puppet=(v:unknown):v is PuppetView=>obj(v)&&(v.side===0||v.side===1)&&int(v.x,16,368)&&(v.face===1||v.face===-1)&&typeof v.strike==='boolean'&&int(v.remaining,0,30000);
function trial(v:unknown):v is Trial{
 return obj(v)&&['waiting','live','done','abandoned'].includes(String(v.phase))&&['ok','stale','rate_limited'].includes(String(v.status))&&(v.seat===0||v.seat===1)&&int(v.tick,0,900)&&int(v.remaining,0,90)&&int(v.countdown,0,2)&&int(v.ack,0,10000000)&&Array.isArray(v.joined)&&v.joined.length===2&&v.joined.every(x=>typeof x==='boolean')&&(v.outcome===null||['host','guest','draw','abandoned'].includes(String(v.outcome)))&&typeof v.counted==='boolean'&&Array.isArray(v.events)&&v.events.length<=24&&v.events.every(trialEvent)&&Array.isArray(v.fighters)&&v.fighters.length===2&&v.fighters.every(actor)&&v.rules===5&&['launch','chase','dive','recover'].includes(String(v.airAction))&&typeof v.airReady==='boolean'&&Array.isArray(v.walls)&&v.walls.length<=2&&new Set(v.walls.map(w=>obj(w)?w.side:null)).size===v.walls.length&&v.walls.every(w=>obj(w)&&(w.side===0||w.side===1)&&int(w.x,16,368)&&(w.face===1||w.face===-1)&&int(w.remaining,0,1300))&&int(v.awakeReady,0,1000)&&int(v.ultimateReady,0,1000)&&validFinisherWire(v.finishers)&&Array.isArray(v.skillReady)&&v.skillReady.length===10&&v.skillReady.every(x=>int(x,0,1000))&&int(v.fusionReady,0,1000)&&typeof v.finisherReady==='boolean'&&Array.isArray(v.puppets)&&v.puppets.length<=8&&v.puppets.every(puppet);
}
const ranks=(v:unknown)=>obj(v)&&Array.isArray(v.standings)&&v.standings.length<=50&&v.standings.every(x=>obj(x)&&typeof x.alias==='string'&&/^TRIAL-[0-9A-F]{32}$/.test(x.alias)&&[x.wins,x.losses,x.draws,x.points].every(n=>int(n,0,Number.MAX_SAFE_INTEGER))&&typeof x.mine==='boolean');
const profile=(id:string):FighterProfile=>[starter,challenger,...stylePresets,...elementalPresets].find(f=>f.id===id)??starter;
const CAP_LABEL='Rift Trial · visual recording';
const labels:Record<typeof baseMoves[number],string>={none:'',quick:'High Strike',heavy:'High Kick','low-strike':'Low Strike','low-kick':'Low Kick',dash:'Dash',jump:'Jump',special:'Elemental Art',ultimate:'Ultimate',awaken:'Awakening','air-chain':'Air chain','air-launch':'Sky Launcher','air-chase':'Air Pursuit','air-dive':'Meteor Slam','air-recover':'Air Break'};
async function request(owner:string,body:object,signal:AbortSignal){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session||session.user.id!==owner)throw Error('Sign in with the original Rich ID.');
 const {response,payload}=await fetchJsonWithTimeout('/api/games/samurai-competitive-v5',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify(body),signal},8000);
 if(response.status===401)throw Error('Rich ID session expired.');
 if(response.status===409)throw Error('This room uses an older Rift Trial. Both players need the same build; open a new room.');
 if(response.status===403)throw Error('The original match seat expired. Reopen a match.');
 if(!response.ok||!obj(payload)||payload.ok!==true)throw Error('Competitive server unavailable. Retry from your existing match.');
 return payload;
}
export function mountCompetitive(root:HTMLElement,getRoom:()=>Room|null,scope:()=>string,onReplay:()=>void,onActivity:(active:boolean)=>void){
 const section=document.createElement('section');section.className='rs-lobby-part rs-competitive-lobby';section.id='havocCompetitive';
 section.innerHTML='<h3>Rift Trial · competitive beta</h3><p class="rs-log">Both seats opt in to a server-owned duel. Opposing authored arts collide: Steam, Static Bloom, Wildfire Spiral, Ground Fault and Total Eclipse. Ice Wall survives projectile interception. Sky Launcher → Air Pursuit → Meteor Slam on clean hits; Air Break costs 20 Aura. Awaken for 60 Aura; evolve for 30. A 10-second ranked Stage II window rewards each correct guard with 24 Aura. Land every Ultimate pulse for a family Stage III. Equal rules for the 13 original fighters; four strikes, dash, jump, guard, standard arts, ultimate and all ten learned arts for your chosen school (80 across eight schools). Fair competitive loadouts unlock all ten and seven two-school fusions (28 recipes). Land every pulse cleanly to unlock Sky or Ground Break. No XP or cash.</p><button class="rs-btn primary" data-trial-open disabled>Enter server trial</button><details><summary>Server-verified standings</summary><button class="rs-btn" data-trial-board>Refresh standings</button><p class="rs-log" data-trial-rank-status role="status"></p><div class="rs-board" data-trial-ranks></div></details>';
 const slot=root.querySelector('#pixelStartSlot');slot?slot.before(section):root.append(section);
 const dialog=document.createElement('dialog');dialog.className='rs-competitive';dialog.setAttribute('aria-labelledby','rs-trial-title');
 dialog.innerHTML='<div class="rs-trial-screen"><header><div><b id="rs-trial-title">Rift Trial</b><span>SERVER-OWNED · COMPETITIVE BETA</span></div><button type="button" class="rs-btn" data-trial-close>Close</button></header><div class="rs-trial-vitals"><div><strong data-trial-p1name>Player 1</strong><progress max="100" value="100" data-trial-health="0"></progress><progress max="100" value="35" class="aura" data-trial-aura="0"></progress><span data-trial-hp="0">100 HP</span></div><b data-trial-time>90</b><div><strong data-trial-p2name>Player 2</strong><progress max="100" value="100" data-trial-health="1"></progress><progress max="100" value="35" class="aura" data-trial-aura="1"></progress><span data-trial-hp="1">100 HP</span></div></div><canvas data-trial-stage aria-label="Server-owned competitive combat arena"></canvas><p class="rs-trial-status" role="status" data-trial-status></p><p class="rs-trial-contact" data-trial-contact></p><div class="rs-trial-controls"><div class="rs-trial-stick" data-trial-stick role="group" aria-label="Analog left right movement"><div data-trial-knob></div><span>MOVE · HOLD</span></div><div class="rs-trial-buttons"><button class="rs-btn" data-trial-move="quick">High Strike</button><button class="rs-btn" data-trial-move="heavy">High Kick</button><button class="rs-btn" data-trial-move="low-strike">Low Strike</button><button class="rs-btn" data-trial-move="low-kick">Low Kick</button><button class="rs-btn" data-trial-guard="1">High Guard</button><button class="rs-btn" data-trial-guard="2">Low Guard</button><button class="rs-btn" data-trial-move="dash">Dash</button><button class="rs-btn" data-trial-move="jump">Jump</button><button class="rs-btn" data-trial-move="special">Art · 25</button><button class="rs-btn" data-trial-move="ultimate">Ultimate · 80</button><button class="rs-btn rs-trial-awaken" data-trial-move="awaken">Awaken · 60 Aura</button><button class="rs-btn rs-trial-air" data-trial-move="air-chain">Sky Launcher</button></div></div><div class="rs-trial-arsenal"><label><small>10 ARTS + 7 FUSIONS</small><select data-trial-skill aria-label="Choose a skill or fusion"></select></label><button class="rs-btn primary" data-trial-cast-skill disabled>Cast skill</button><small data-trial-skill-info></small></div><p class="rs-trial-help">Keys ←/→ · J/K high · U/I low · H/L guard · Space jump · Shift dash · E art · R ultimate · B awaken · C air chain · T selected art or fusion · 1–0 direct skill</p><div class="rs-trial-end"><button class="rs-btn" data-trial-result-board hidden>View standings</button><button class="rs-btn primary" data-trial-replays hidden>Watch recorded trial</button><button class="rs-btn" data-trial-reconnect hidden>Reconnect trial</button></div><div data-trial-result-rank-panel hidden><p class="rs-trial-status" data-trial-result-rank-status></p><div data-trial-result-ranks></div></div></div>';
 root.append(dialog);
 const $=<T extends HTMLElement=HTMLElement>(q:string)=>dialog.querySelector<T>(q)!;
 const lobby=<T extends HTMLElement=HTMLElement>(q:string)=>section.querySelector<T>(q)!;
 const canvas=$<HTMLCanvasElement>('[data-trial-stage]'),draw=pixelStage(canvas),reduced=matchMedia('(prefers-reduced-motion: reduce)'),stick=$('[data-trial-stick]'),knob=$('[data-trial-knob]');
 const controls=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-trial-move],[data-trial-guard]'));
 let lastVisualTime=0;
 let room:Room|null=null,state:Trial|null=null,prior:Trial|null=null,arrived=0,raf=0,poll=0,lastEvent=0,seenReceipt=false,record:MatchReplayCapture|null=null,recordAt=0;
 let generation=0,life:AbortController|null=null,boardLife:AbortController|null=null,boardGeneration=0,pointer:number|null=null,axis=0,guard=0,pending:Move='none',keyAxis=0,guardPointer:number|null=null;
 let effects:StageImpact[]=[],fx:DisciplineFx[]=[],selectedSlot=0,selectedSchool:Discipline|null=null,selectedFusion:Discipline|null=null;
 let fusionMotion:[CastMotion|null,CastMotion|null]=[null,null];
 const skillSelect=$<HTMLSelectElement>('[data-trial-skill]'),skillCast=$<HTMLButtonElement>('[data-trial-cast-skill]');
 const text=(q:string,t:string)=>{const el=$(q);if(el.textContent!==t)el.textContent=t;};
 const disable=(on:boolean)=>{for(const button of controls)button.disabled=on;stick.setAttribute('aria-disabled',String(on));skillCast.disabled=on;skillSelect.disabled=on;};
 const open=()=>dialog.open;
 function neutral(){pointer=null;axis=0;keyAxis=0;guard=0;guardPointer=null;pending='none';knob.style.transform='translateX(0)';}
 function stopLoop(){life?.abort();life=null;clearTimeout(poll);cancelAnimationFrame(raf);poll=0;raf=0;neutral();}
 function close(){generation++;stopLoop();room=null;state=null;prior=null;record=null;effects=[];fx=[];fusionMotion=[null,null];if(dialog.open){dialog.close();onActivity(false);}}
 function reset(){close();boardGeneration++;boardLife?.abort();boardLife=null;lobby('[data-trial-ranks]').replaceChildren();lobby('[data-trial-rank-status]').textContent='';lobby<HTMLButtonElement>('[data-trial-board]').disabled=false;section.querySelector('details')!.open=false;}
 function validScope(){const current=getRoom();return !!room&&current?.id===room.id&&current.owner===room.owner&&scope()===room.owner;}
 function render(now:number){
  if(!state||!dialog.open)return;
  const snap=state,interpolation=Math.min(1,Math.max(0,(now-arrived)/135));
  // Preserve monotonic animation time even when snapshots repeat a server tick.
  const time=Math.max(lastVisualTime,snap.tick*100+Math.min(99,Math.max(0,now-arrived)));
  lastVisualTime=time;
  const finishers=snap.finishers.flatMap(w=>{const age=w[7]+Math.max(0,Math.floor((time-snap.tick*100)/10));return age<96?[[...w.slice(0,7),age] as FinisherWire]:[];});
  const fighters=snap.fighters.map((f,i):FighterView=>{const p=prior?.fighters[i],other=snap.fighters[1-i]!;return {x:p&&snap.phase==='live'?p.x+(f.x-p.x)*interpolation:f.x,y:p&&snap.phase==='live'?p.y+(f.y-p.y)*interpolation:f.y,face:f.x<other.x?1:-1,pose:f.pose,profile:profile(f.id),articulated:true,seat:i===0?'P1':'P2',awakened:f.awakeStage?f.school:null,evolved:f.awakeStage===2,stage3:f.stage3&&finishers.some(w=>w[0]===i),cast:fusionMotion[i]&&time<=fusionMotion[i]!.end?fusionMotion[i]:null};});
  effects=effects.filter(e=>time-e.start<450);fx=fx.filter(e=>time-e.at<(e.art&&!e.art.resolved?motionDuration(e.kind,e.art.slot,activeSkill(e.kind,1023,e.art.slot))+200:620));
  const aspect=canvas.clientWidth>0?Math.min(2.5,canvas.clientHeight/canvas.clientWidth):0;
  const args:ReplayArgs=[fighters,time,reduced.matches,effects,1,fx,true,1,null,null,aspect,[],3,snap.puppets,[],0,finishers,false,2];
  draw(...args);
  if(record){record.capture({at:Math.max(0,now-recordAt),hp:[snap.fighters[0].hp,snap.fighters[1].hp],aura:[snap.fighters[0].aura,snap.fighters[1].aura],timer:snap.remaining,args},snap.phase==='done'||snap.phase==='abandoned');}
 }
 function paintSkillChoice(next:Trial){
  const me=next.fighters[next.seat],fusion=selectedFusion?fusionPlan(me.school,selectedFusion):undefined,plan=fusion??activeSkill(me.school,1023,selectedSlot),remaining=fusion?next.fusionReady:next.skillReady[selectedSlot]??0;
  skillCast.disabled=next.phase!=='live'||next.countdown!==0||remaining>0||me.aura<plan.cost;
  skillCast.textContent=remaining>0?(remaining/10).toFixed(1)+'s cooldown':((fusion?'Fuse · ':'Cast · ')+plan.cost+' Aura');
  text('[data-trial-skill-info]',next.finisherReady?'FUSION CONFIRMED · High Kick: Sky Break · Low Kick: Ground Break':plan.name+' · '+(plan.pulses.length?plan.pulses.length+' timed strike'+(plan.pulses.length===1?'':'s'):'Support art')+' · '+(plan.cooldown/1000).toFixed(1)+'s recharge');
 }
 function selectedMove():Move{return selectedFusion?('fusion-'+selectedFusion) as Move:('skill-'+selectedSlot) as Move;}

 function repaint(next:Trial){
  const old=state;prior=old;state=next;arrived=performance.now();
  canvas.dataset.tick=String(next.tick);canvas.dataset.phase=next.phase;canvas.dataset.hostHp=String(next.fighters[0].hp);canvas.dataset.guestHp=String(next.fighters[1].hp);
  canvas.dataset.aerial=JSON.stringify(next.events.filter(e=>e.move.startsWith('air-')).map(e=>[e.move,e.kind,e.side,e.tick,e.damage]));canvas.dataset.hostY=String(next.fighters[0].y);canvas.dataset.guestY=String(next.fighters[1].y);canvas.dataset.clashes=JSON.stringify(next.events.filter(e=>e.kind==='clash').map(e=>[e.clash,e.x,e.clashY,e.side,e.tick]));canvas.dataset.walls=JSON.stringify(next.walls);
  canvas.dataset.hostX=String(next.fighters[0].x);canvas.dataset.guestX=String(next.fighters[1].x);canvas.dataset.hostAwake=String(next.fighters[0].awakeStage);canvas.dataset.guestAwake=String(next.fighters[1].awakeStage);canvas.dataset.hostStage3=String(next.fighters[0].stage3);canvas.dataset.guestStage3=String(next.fighters[1].stage3);canvas.dataset.finishers=JSON.stringify(next.finishers);
  for(let i=0;i<2;i++){
   const f=next.fighters[i]!;
   text(i===0?'[data-trial-p1name]':'[data-trial-p2name]',profile(f.id).name+(i===next.seat?' · You':''));
   $<HTMLProgressElement>('[data-trial-health="'+i+'"]').value=f.hp;$<HTMLProgressElement>('[data-trial-aura="'+i+'"]').value=f.aura;text('[data-trial-hp="'+i+'"]',f.hp+' HP · '+f.aura+' Aura');
  }
  text('[data-trial-time]',String(next.remaining));
  const me=next.fighters[next.seat],third=familyForm(me.id,me.school),awake=$<HTMLButtonElement>('[data-trial-move="awaken"]'),ultimate=$<HTMLButtonElement>('[data-trial-move="ultimate"]');
  text('[data-trial-move="special"]',me.school.charAt(0).toUpperCase()+me.school.slice(1)+' Art · 25');
  const count=(n:number)=>(n/10).toFixed(1)+'s';
  ultimate.textContent=(me.awakeStage===2&&third?'III · '+forms[third].name:havocUltimates[me.school].name)+' · '+(next.ultimateReady?count(next.ultimateReady):'80 Aura');
  awake.textContent=me.awakeStage===2?havocEvolutions[me.school].name+' · '+count(me.awakeRemaining):me.awakeStage===1?'Evolve · '+(next.awakeReady?count(next.awakeReady):'30 Aura'):'Awaken · '+(next.awakeReady?count(next.awakeReady):'60 Aura');
  const playable=next.phase==='live'&&next.countdown===0;disable(!playable);
  const air=$<HTMLButtonElement>('[data-trial-move="air-chain"]');
  air.textContent={launch:'Sky Launcher',chase:'Air Pursuit',dive:'Meteor Slam',recover:'Air Break · 20'}[next.airAction];air.disabled=!playable||!next.airReady;
  air.dataset.airAction=next.airAction;
  if(playable){$<HTMLButtonElement>('[data-trial-move="special"]').disabled=me.aura<25;ultimate.disabled=me.aura<80||next.ultimateReady>0;awake.disabled=me.awakeStage===2||next.awakeReady>0||me.aura<(me.awakeStage===1?30:60)||me.y>0;}
  if(selectedSchool!==me.school){selectedSchool=me.school;selectedSlot=0;selectedFusion=null;skillSelect.replaceChildren();const arts=document.createElement('optgroup');arts.label='10 school arts';const fusions=document.createElement('optgroup');fusions.label='7 elemental fusions';for(let i=0;i<10;i++){const plan=activeSkill(me.school,1023,i),o=document.createElement('option');o.value=String(i);o.textContent=(i+1)+'. '+plan.name;arts.append(o);}for(const other of schools){const plan=fusionPlan(me.school,other);if(!plan)continue;const o=document.createElement('option');o.value='fusion-'+other;o.textContent=plan.name+' · '+other;fusions.append(o);}skillSelect.append(arts,fusions);skillSelect.value='0';}
  text('[data-trial-move="heavy"]',next.finisherReady?'Sky Break':'High Kick');text('[data-trial-move="low-kick"]',next.finisherReady?'Ground Break':'Low Kick');
  paintSkillChoice(next);
  text('[data-trial-status]',next.phase==='waiting'?'Waiting for the other seat to enter Rift Trial…':next.phase==='live'?next.countdown?'Fight starts in '+next.countdown:'Server live · '+(room?.source==='public'?'public trial':'private trial · no points'):next.phase==='abandoned'?'Connection expired · no ranking points.':(next.outcome==='draw'?'DRAW':next.outcome===(next.seat===0?'host':'guest')?'VICTORY':'DEFEAT')+(next.counted?' · Server result counted':' · No ranking points recorded'));
  if(next.phase==='live'&&next.countdown===0&&!record&&!seenReceipt&&room){recordAt=arrived;record=new MatchReplayCapture(room.owner,'trial:'+room.id,CAP_LABEL,next.tick>4);}
  for(const e of next.events){
   if(e.id<=lastEvent)continue;lastEvent=e.id;
   const attacker=next.fighters[e.side],victim=next.fighters[1-e.side]!,time=e.tick*100,face=attacker.x<victim.x?1:-1;
   const slot=e.slot,plan=slot===undefined?null:activeSkill(e.school,1023,slot);
   if(e.kind==='clash'&&slot!==undefined&&e.clash&&e.clashY!==undefined&&e.clashFace!==undefined){
    const rule=clashPairs[e.clash];
    fx=fx.filter(f=>!f.art||f.art.resolved||!((f.art.owner===e.side&&f.kind===e.school&&f.art.slot===slot)||(!rule.keep&&f.art.owner===1-e.side&&f.kind===e.otherSchool&&f.art.slot===e.otherSlot)));
    if(next.tick-e.tick<6)fx.push({kind:e.school,x:e.x!,y:FLOOR-e.clashY,at:time,face:e.clashFace,impact:false,ultimate:false,art:{slot,span:0,delay:0,resolved:true,owner:e.side,pulse:0,...(e.clash==='steam'?{steam:true as const}:{clash:e.clash})}});
    text('[data-trial-contact]',rule.name+' · '+(rule.keep?'Ice Wall held':'Both attacks cancelled'));
    continue;
   }
   const fusion=e.primary&&e.catalyst?fusionPlan(e.primary,e.catalyst):undefined,branch=e.move==='fusion-sky'?'sky':e.move==='fusion-ground'?'ground':null;
   const label=e.move==='awaken'?(e.stage===2?havocEvolutions[e.school].name:havocAwakenings[e.school].name):e.move==='ultimate'?havocUltimates[e.school].name:fusion?fusion.name+(branch?(branch==='sky'?' · Sky Break':' · Ground Break'):' · Fusion'):plan?.name??labels[e.move as typeof baseMoves[number]]??'Technique';
   text('[data-trial-contact]',profile(attacker.id).name+' · '+label+' · '+(e.kind==='cast'?'Cast':e.kind==='miss'?'Miss':e.kind==='guard'?'Blocked · '+e.damage:'Hit · '+e.damage));
   if(next.tick-e.tick<5&&(e.kind==='hit'||e.kind==='guard')){
    const aerial=e.move==='air-launch'||e.move==='air-chase'||e.move==='air-dive';
    const physical=e.kind==='hit'&&slot===undefined&&!fusion?(aerial?(e.move==='air-chase'?'high-hand':'high-kick'):basicImpact(e.move)):undefined;
    effects.push({x:e.x??victim.x,y:FLOOR-(aerial?(e.originY??victim.y):victim.y)-(physical?impactHeight(physical):20),start:time,power:e.move==='ultimate'?1.8:aerial?1.5:1,kind:e.kind==='guard'?'guard':aerial||e.move==='heavy'||e.move==='low-kick'?'heavy':'strike',face,...(aerial&&e.kind==='hit'?{art:e.move==='air-launch'?'uppercut' as const:'heel' as const,...(e.move==='air-dive'?{burst:'crater' as const}:{})}:{}),...(physical?{physical}:{})});
   }
   if(e.move==='air-dive'&&e.kind==='hit')effects.push({x:e.x??victim.x,y:FLOOR-4,start:time,power:1.65,kind:'wave',face,burst:'crater'});
   if(e.move==='air-recover'&&e.kind==='cast')effects.push({x:e.x??attacker.x,y:FLOOR-48,start:time,power:1.2,kind:'counter',face,burst:'reversal'});
   if(fusion&&e.primary&&e.catalyst){
    const fusionAttack=branch?fusionFinisher(newFusionConfirm(0,fusion,e.primary,e.catalyst,100),branch):fusion;
    if(e.kind==='cast'){
     fusionMotion[e.side]={at:time,end:time+Math.max(...fusionAttack.pulses.map(p=>p.delay))+350,beats:fusionAttack.pulses.map(p=>({at:time+p.delay,school:p.kind}))};
     fx.push({kind:e.primary,x:e.x??attacker.x,y:FLOOR-(e.originY??attacker.y)-13,at:time,face,impact:false,ultimate:true});
     fx.push({kind:e.catalyst,x:e.catalyst==='necromancer'?(e.mark??victim.x):(e.x??attacker.x)+face*12,y:FLOOR-(e.originY??attacker.y)-13,at:time,face,impact:false,ultimate:true});
    }else fx.push({kind:e.school,x:e.x??victim.x,y:FLOOR-victim.y-13,at:time,face,impact:e.kind==='hit',ultimate:e.pulse===fusionAttack.pulses.length-1});
   }else if(plan&&slot!==undefined){
    if(e.kind==='cast')fx.push({kind:e.school,x:e.x??attacker.x,y:FLOOR-(e.originY??attacker.y),at:time,face,impact:false,art:{slot,span:Math.abs((e.mark??victim.x)-(e.x??attacker.x)),delay:plan.pulses[0]?.delay??0,resolved:false,owner:e.side,spent:0}});
    else {if((e.pulse??0)<plan.pulses.length){const cast=fx.slice().reverse().find(v=>v.art&&!v.art.resolved&&v.art.owner===e.side&&v.art.slot===slot&&v.kind===e.school);if(cast?.art)cast.art.spent=(cast.art.spent??0)|(1<<(e.pulse??0));}
     if(e.kind==='hit'||e.kind==='guard')fx.push({kind:e.school,x:e.x??victim.x,y:FLOOR-victim.y-13,at:time,face,impact:true,art:{slot,span:plan.pulses[e.pulse??0]?.reach??40,delay:0,resolved:true,owner:e.side,pulse:e.pulse??0}});}
   }else if(e.move==='ultimate'){
    if(e.kind==='cast'){
     const ult=havocUltimates[e.school];
     fusionMotion[e.side]=ultimateCastMotion(profile(attacker.id),e.school,time,time+Math.max(...ult.pulses.map(p=>p.delay))+350);
     fx.push({kind:e.school,x:e.x??attacker.x,y:FLOOR-(e.originY??attacker.y)-13,at:time,face,impact:false,ultimate:true});
    }else if(e.kind==='hit'||e.kind==='guard')fx.push({kind:e.school,x:e.x??victim.x,y:FLOOR-victim.y-13,at:time,face,impact:e.kind==='hit',ultimate:true});
   }else if(e.move==='awaken'&&e.kind==='cast')fx.push({kind:e.school,x:e.x??attacker.x,y:FLOOR-attacker.y-13,at:time,face,impact:false,ultimate:true});
   else if(e.move==='special')fx.push({kind:e.school,x:e.kind==='miss'?attacker.x+face*25:victim.x,y:FLOOR-victim.y-13,at:time,face,impact:e.kind==='hit',ultimate:false});
  }
  for(const wall of next.walls){if(!fx.some(f=>f.kind==='water'&&f.art?.owner===wall.side&&f.art.slot===0&&!f.art.resolved))fx.push({kind:'water',x:wall.x-wall.face*24,y:FLOOR,at:next.tick*100-(1300-wall.remaining),face:wall.face,impact:false,ultimate:false,art:{slot:0,span:24,delay:0,resolved:false,owner:wall.side,spent:1}});}
  if(next.finishers.some(w=>w[0]===next.seat)){const form=familyForm(me.id,me.school);if(form)text('[data-trial-contact]','Stage III · '+forms[form].name+' · confirmed');}
  if(next.phase==='done'||next.phase==='abandoned'){
   stopLoop();render(performance.now());if(record){const owner=record.scope,result=record.finish();record=null;if(result){const g=generation;void saveReplay(owner,result).then(()=>{if(g===generation&&scope()===owner&&dialog.open)$('[data-trial-replays]').hidden=false;}).catch(()=>text('[data-trial-contact]','Local recording could not be saved.'));}}
   seenReceipt=true;$('[data-trial-result-board]').hidden=false;onActivity(false);return;
  }
  if(!raf){const loop=(n:number)=>{raf=0;if(dialog.open&&state){render(n);raf=requestAnimationFrame(loop);}};raf=requestAnimationFrame(loop);}
 }
 function sendIntent(move:Move){if(move==='air-chain'){if(!state?.airReady)return;move=('air-'+state.airAction) as Move;}pending=move;if(poll&&life&&!life.signal.aborted){clearTimeout(poll);poll=0;void pump(generation);}}
 async function pump(g:number){
  poll=0;
  if(!room||!life||g!==generation||!validScope()||!dialog.open){close();return;}
  const ctl=life,selected=pending;pending='none';const seq=(state?.ack??0)+1;
  try{
   const next=await request(room.owner,{action:'input',matchId:room.id,seq,axis:axis||keyAxis,guard,move:selected},ctl.signal);
   if(g!==generation||ctl.signal.aborted||!validScope())return;
   if(!trial(next)||next.seat!==(room.seat==='host'?0:1))throw Error('Invalid server trial frame.');
   if(next.status==='rate_limited'&&pending==='none'&&selected!=='none')pending=selected;
   repaint(next);
   if(next.phase==='waiting'||next.phase==='live')poll=window.setTimeout(()=>void pump(g),pending==='none'?180:70);
  }catch(e){if(g===generation&&!ctl.signal.aborted){neutral();disable(true);text('[data-trial-status]',e instanceof Error?e.message:'Connection interrupted. Reconnect trial.');$('[data-trial-reconnect]').hidden=false;}}
 }
 async function join(){
  const chosen=getRoom();if(!chosen||scope()!==chosen.owner)return;
  stopLoop();const g=++generation;life=new AbortController();room=chosen;lastVisualTime=0;state=null;prior=null;lastEvent=0;record=null;seenReceipt=false;effects=[];fx=[];selectedSchool=null;selectedFusion=null;fusionMotion=[null,null];disable(true);$('[data-trial-replays]').hidden=true;$('[data-trial-reconnect]').hidden=true;$('[data-trial-result-board]').hidden=true;$('[data-trial-result-rank-panel]').hidden=true;text('[data-trial-contact]','');text('[data-trial-status]','Connecting to server trial…');
  if(!dialog.open)dialog.showModal();onActivity(true);
  const fighter=(appearances as readonly string[]).includes(chosen.fighter)?chosen.fighter:'original',school=(schools as readonly string[]).includes(chosen.school)?chosen.school:(fighter.startsWith('element:')?fighter.slice(8):'fire');
  try{
   const next=await request(chosen.owner,{action:'join',matchId:chosen.id,fighter,school},life.signal);
   if(g!==generation||!validScope())return;
   if(!trial(next)||next.seat!==(chosen.seat==='host'?0:1))throw Error('Invalid server trial frame.');
   repaint(next);if(next.phase==='waiting'||next.phase==='live')poll=window.setTimeout(()=>void pump(g),pending==='none'?180:70);
  }catch(e){if(g===generation){text('[data-trial-status]',e instanceof Error?e.message:'Trial unavailable.');$('[data-trial-reconnect]').hidden=false;}}
 }
 skillSelect.onchange=()=>{const value=skillSelect.value;if(value.startsWith('fusion-'))selectedFusion=value.slice(7) as Discipline;else{selectedFusion=null;selectedSlot=Number(value);}if(state)paintSkillChoice(state);};
 skillCast.onclick=()=>{if(!skillCast.disabled)sendIntent(selectedMove());};
 lobby<HTMLButtonElement>('[data-trial-open]').onclick=()=>void join();
 $('[data-trial-close]').onclick=close;$('[data-trial-reconnect]').onclick=()=>void join();$('[data-trial-replays]').onclick=()=>{close();onReplay();};
 dialog.oncancel=e=>{e.preventDefault();close();};
 for(const b of controls){
  if(b.dataset.trialMove)b.onclick=()=>{if(!b.disabled)sendIntent(b.dataset.trialMove as Move);};
  else{b.addEventListener('pointerdown',e=>{if(b.disabled||guardPointer!==null)return;guardPointer=e.pointerId;guard=Number(b.dataset.trialGuard);b.setPointerCapture(e.pointerId);e.preventDefault();});const release=(e:PointerEvent)=>{if(e.pointerId===guardPointer){guardPointer=null;guard=0;}};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);}
 }
 function moveStick(e:PointerEvent){const rect=stick.getBoundingClientRect(),n=(e.clientX-(rect.left+rect.width/2))/(rect.width/2);axis=Math.abs(n)<.2?0:n<0?-1:1;knob.style.transform='translateX('+Math.round(Math.max(-1,Math.min(1,n))*34)+'px)';}
 stick.onpointerdown=e=>{if(stick.getAttribute('aria-disabled')==='true'||pointer!==null)return;pointer=e.pointerId;stick.setPointerCapture(pointer);moveStick(e);e.preventDefault();};stick.onpointermove=e=>{if(e.pointerId===pointer)moveStick(e);};const releaseStick=(e:PointerEvent)=>{if(e.pointerId===pointer){pointer=null;axis=0;knob.style.transform='translateX(0)';}};stick.onpointerup=releaseStick;stick.onpointercancel=releaseStick;stick.onlostpointercapture=releaseStick;
 const keyboard=new AbortController(),keyMoves:Record<string,Move>={j:'quick',k:'heavy',u:'low-strike',i:'low-kick',' ':'jump',shift:'dash',e:'special',r:'ultimate',b:'awaken',c:'air-chain'};
 window.addEventListener('keydown',e=>{if(!dialog.open)return;const k=e.key.toLowerCase();if(!['arrowleft','arrowright','h','l','t'].includes(k)&&!Object.hasOwn(keyMoves,k)&&!/^\d$/.test(k))return;e.preventDefault();e.stopImmediatePropagation();if(!state||state.phase!=='live'||state.countdown)return;if(k==='arrowleft')keyAxis=-1;else if(k==='arrowright')keyAxis=1;else if(k==='h'||k==='l')guard=k==='h'?1:2;else if(!e.repeat){if(k==='t'){if(!skillCast.disabled)sendIntent(selectedMove());}else if(/^\d$/.test(k)){selectedFusion=null;selectedSlot=k==='0'?9:Number(k)-1;skillSelect.value=String(selectedSlot);paintSkillChoice(state);if(!skillCast.disabled)sendIntent(selectedMove());}else sendIntent(keyMoves[k]!);}},{capture:true,signal:keyboard.signal});
 window.addEventListener('keyup',e=>{if(!dialog.open)return;const k=e.key.toLowerCase();if(['arrowleft','arrowright','h','l'].includes(k)){e.preventDefault();e.stopImmediatePropagation();if(k==='arrowleft'&&keyAxis===-1||k==='arrowright'&&keyAxis===1)keyAxis=0;else if(k==='h'||k==='l')guard=0;}},{capture:true,signal:keyboard.signal});
 window.addEventListener('blur',neutral,{signal:keyboard.signal});document.addEventListener('visibilitychange',()=>{if(document.hidden)neutral();},{signal:keyboard.signal});
 async function showBoard(btn:HTMLButtonElement,message:HTMLElement,rows:HTMLElement){
  boardLife?.abort();const ctl=new AbortController(),g=++boardGeneration,owner=scope();boardLife=ctl;btn.disabled=true;rows.replaceChildren();message.textContent='Loading server results…';
  try{const value=await request(owner,{action:'board'},ctl.signal);if(g!==boardGeneration||owner!==scope())return;if(!ranks(value))throw Error('Invalid standings.');const list=value.standings as Array<{alias:string;wins:number;losses:number;draws:number;points:number;mine:boolean}>;message.textContent=list.length?'Server-owned ranked beta. One public result per opponent per UTC day, both players must land a hit.':'No verified public results yet.';list.forEach((r,i)=>{const a=document.createElement('article'),b=document.createElement('b'),s=document.createElement('span'),p=document.createElement('strong');b.textContent='#'+(i+1)+' '+r.alias.slice(0,16)+(r.mine?' · You':'');s.textContent=r.wins+'W '+r.losses+'L '+r.draws+'D';p.textContent=r.points+' pts';a.append(b,s,p);rows.append(a);});}
  catch(e){if(g===boardGeneration)message.textContent=e instanceof Error?e.message:'Standings unavailable.';}finally{if(g===boardGeneration)btn.disabled=false;}
 }
 lobby<HTMLButtonElement>('[data-trial-board]').onclick=()=>void showBoard(lobby('[data-trial-board]'),lobby('[data-trial-rank-status]'),lobby('[data-trial-ranks]'));
 $<HTMLButtonElement>('[data-trial-result-board]').onclick=()=>{$('[data-trial-result-rank-panel]').hidden=false;void showBoard($('[data-trial-result-board]'),$('[data-trial-result-rank-status]'),$('[data-trial-result-ranks]'));};
 return {update(){lobby<HTMLButtonElement>('[data-trial-open]').disabled=!getRoom();if(dialog.open&&!validScope())close();},close,reset,open,dispose(){reset();keyboard.abort();dialog.remove();section.remove();}};
}
