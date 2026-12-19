type Slot = 0 | 1;
export type Strike = 'light' | 'heavy' | 'super' | 'technique';
export const STRIKES = {
  light: { lead: 95, recovery: 240, reach: 22 },
  heavy: { lead: 290, recovery: 390, reach: 27 },
  super: { lead: 420, recovery: 530, reach: 80 },
  technique: { lead: 255, recovery: 370, reach: 32 },
} as const;

const SIGNATURES = Object.freeze({
 projectile: { label:'Projectile', cost:40, lead:420, recovery:470, reach:78, bonus:3 },
 rush:       { label:'Rush', cost:34, lead:250, recovery:550, reach:43, bonus:0 },
 breaker:    { label:'Guard Breaker', cost:46, lead:460, recovery:590, reach:31, bonus:7 },
});
const ARCHETYPES:Readonly<Record<string,keyof typeof SIGNATURES>> = Object.freeze({
 'cloud-prince':'projectile','mist-reaper':'rush','golden-smoke':'breaker','storm-daughter':'projectile',
 'gold-sentinel':'breaker','storm-heir':'projectile','void-tyrant':'breaker','smoke-wraith':'rush',
});
export function signatureFor(key:string) {
 const style=ARCHETYPES[key]??'projectile';
 return {style,...SIGNATURES[style]};
}

const TACTICS = Object.freeze({
 sweep: { role:'Sweep', cost:18, lead:210, recovery:400, reach:33, damage:12, pressure:28, tracks:true, lifts:false },
 slide: { role:'Lunge', cost:16, lead:155, recovery:350, reach:38, damage:13, pressure:22, tracks:false, lifts:false },
 rise:  { role:'Anti-air', cost:20, lead:185, recovery:410, reach:29, damage:15, pressure:25, tracks:false, lifts:true },
 crush: { role:'Guard Crush', cost:25, lead:365, recovery:530, reach:29, damage:19, pressure:62, tracks:true, lifts:false },
});
const TECHNIQUES:Readonly<Record<string,readonly [string,keyof typeof TACTICS]>>=Object.freeze({
 'cloud-prince':['Vapor Sweep','sweep'],'mist-reaper':['Reaper Slide','slide'],
 'golden-smoke':['Gold Quake','crush'],'storm-daughter':['Sky Hook','rise'],
 'gold-sentinel':['Solar Sweep','sweep'],'storm-heir':['Thunder Lift','rise'],
 'void-tyrant':['Crown Rupture','crush'],'smoke-wraith':['Phantom Lunge','slide'],
});
export function techniqueFor(key:string) {
 const [name,style]=TECHNIQUES[key]??['Arc Sweep','sweep'];
 return {name,style,...TACTICS[style]};
}

export function createFighterCombat(arena: HTMLElement, actors: [HTMLElement, HTMLElement]) {
  const position: [number, number] = [26, 74];
  const recovery: [number, number] = [0, 0];
  const guardCooldown: [number, number] = [0, 0];
  const pending = new Set<number>();
  const impactTimer:[number|null,number|null]=[null,null];
  const poseTimer:[number|null,number|null]=[null,null];
  const stepUntil:[number,number]=[0,0], staggerUntil:[number,number]=[0,0];
  const guardLoad:[number,number]=[0,0], lastBlock:[number,number]=[0,0];
  const lights: [number, number] = [0, 0], hits: [number, number] = [0, 0];
  const comboEnd: [number, number] = [0, 0], counterEnd: [number, number] = [0, 0];
  const airborneUntil: [number, number] = [0, 0];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const other = (s: Slot): Slot => s === 0 ? 1 : 0;
  const now = () => performance.now();
  const later = (fn: () => void, delay: number) => {
    const id = window.setTimeout(() => { pending.delete(id);fn(); },delay);
    pending.add(id);return id;
  };
  const cancel=(id:number|null)=>{if(id!==null){clearTimeout(id);pending.delete(id)}};
  const pose=(slot:Slot,kind:string,ms:number)=>{
    cancel(poseTimer[slot]);actors[slot].dataset.fighterPose=kind;
    poseTimer[slot]=later(()=>{delete actors[slot].dataset.fighterPose;poseTimer[slot]=null},ms);
  };
  const paint = () => actors.forEach((actor,i)=>{actor.style.left=position[i]+'%';});
  const reset = (recenter=true) => {
    pending.forEach(id=>clearTimeout(id));pending.clear();
    if(recenter){position[0]=26;position[1]=74;paint();}
    recovery.fill(0);guardCooldown.fill(0);lights.fill(0);hits.fill(0);comboEnd.fill(0);counterEnd.fill(0);airborneUntil.fill(0);
    impactTimer.fill(null);poseTimer.fill(null);stepUntil.fill(0);staggerUntil.fill(0);guardLoad.fill(0);lastBlock.fill(0);
    actors.forEach(actor=>{delete actor.dataset.fighterCue;delete actor.dataset.fighterPose;delete actor.dataset.launched;delete actor.dataset.fightDash;});
    arena.querySelectorAll('[data-fighter-fx]').forEach(el=>el.remove());
  };
  const move = (slot: Slot, delta: number) => {
    const next=position[slot]+delta;
    position[slot]=slot===0?Math.min(position[1]-8,Math.max(12,next)):Math.max(position[0]+8,Math.min(88,next));
    paint();
  };
  const distance = () => position[1]-position[0];
  const ready = (slot: Slot) => now()>=Math.max(recovery[slot],staggerUntil[slot]);
  const guard = (slot: Slot) => {
    if(!ready(slot)||now()<guardCooldown[slot])return false;
    guardCooldown[slot]=now()+760;
    return true;
  };
  const strike = (slot: Slot, kind: Strike, impact: () => void, frame:{lead:number;recovery:number}=STRIKES[kind],style:string=kind) => {
    if(!ready(slot))return false;
    const actor=actors[slot];
    recovery[slot]=now()+frame.lead+frame.recovery;
    actor.dataset.fighterCue=kind;
    pose(slot,'windup-'+style,frame.lead+70);
    impactTimer[slot]=later(()=>{
      impactTimer[slot]=null;delete actor.dataset.fighterCue;
      pose(slot,'strike-'+style,105);impact();
      // Only change this pose if the hit did not interrupt/reset the round.
      if(actor.dataset.fighterPose==='strike-'+style)later(()=>{
       if(actor.dataset.fighterPose==='strike-'+style||!actor.dataset.fighterPose)pose(slot,'recovery',Math.max(40,frame.recovery-90));
      },90);
    },frame.lead);
    return true;
  };
  function resetChain(slot: Slot) {lights[slot]=0;hits[slot]=0;comboEnd[slot]=0}
  function recordHit(slot: Slot, kind: Strike, launch: boolean, aerial: boolean) {
    if(now()>comboEnd[slot])resetChain(slot);
    hits[slot]=Math.min(4,hits[slot]+1);
    lights[slot]=kind==='light'&&!aerial?Math.min(2,lights[slot]+1):0;
    comboEnd[slot]=now()+(launch?1250:950);
    return hits[slot];
  }
  function route(slot: Slot, kind: Strike) {
    return {
      launcher:kind==='heavy'&&now()<=comboEnd[slot]&&lights[slot]===2,
      counter:kind==='heavy'&&now()<counterEnd[slot]
    };
  }
  function launch(slot: Slot) {
    if(now()<airborneUntil[slot])return;
    airborneUntil[slot]=now()+1080;
    const e=actors[slot];e.dataset.launched='true';
    later(()=>{delete e.dataset.launched;},1080);
  }
  function dash(slot: Slot) {
    if(!ready(slot)||now()<airborneUntil[slot])return false;
    recovery[slot]=now()+180;move(slot,slot===0?14:-14);
    const e=actors[slot];e.dataset.fightDash='true';later(()=>{delete e.dataset.fightDash;},180);
    return true;
  }
  function step(slot:Slot,kind:'sidestep'|'backstep') {
    if(!ready(slot)||now()<airborneUntil[slot])return false;
    const side=kind==='sidestep';
    if(side)stepUntil[slot]=now()+310;
    else move(slot,slot===0?-13:13);
    recovery[slot]=now()+(side?410:260);
    pose(slot,kind,side?410:260);
    return true;
  }
  function guardCapacity(slot:Slot) {
    return Math.max(0,guardLoad[slot]-Math.max(0,now()-lastBlock[slot]-1400)*.045);
  }
  function strain(slot:Slot,amount:number) {
    const next=guardCapacity(slot)+amount;
    lastBlock[slot]=now();
    guardLoad[slot]=next>=100?0:next;
    if(next>=100){guardCooldown[slot]=now()+1100;return true}
    return false;
  }
  function interrupt(slot:Slot,ms:number,broken=false) {
    cancel(impactTimer[slot]);impactTimer[slot]=null;
    delete actors[slot].dataset.fighterCue;
    const until=now()+ms;staggerUntil[slot]=Math.max(staggerUntil[slot],until);
    pose(slot,broken?'guard-break':'stagger',ms);
  }
  function center(slot: Slot) {
    const arenaBox=arena.getBoundingClientRect(), body=actors[slot].getBoundingClientRect();
    return {x:body.left+body.width/2-arenaBox.left-arena.clientLeft,y:body.top+body.height*.46-arenaBox.top-arena.clientTop};
  }
  function fx(kind:string, at:{x:number;y:number}) {
    const e=document.createElement('i');
    e.dataset.fighterFx=kind;e.style.left=at.x+'px';e.style.top=at.y+'px';
    e.setAttribute('aria-hidden','true');arena.append(e);return e;
  }
  const bolt = (slot: Slot, duration: number) => {
    if(reduced.matches)return;
    const start=center(slot),end=center(other(slot)),e=fx('bolt',start);
    e.animate([{transform:'translate(-50%, -50%)'},
      {transform:'translate(calc(-50% + '+(end.x-start.x)+'px), calc(-50% + '+(end.y-start.y)+'px))'}],
      {duration,easing:'linear',fill:'forwards'});
    later(()=>e.remove(),duration);
  };
  const impact = (slot: Slot, kind: 'hit' | 'block' | 'super') => {
    const e=fx(kind,center(slot));later(()=>e.remove(),reduced.matches?180:330);
  };
  return { reset, move, distance, ready, guard, strike, impact, bolt, later, dash, launch, route, resetChain, recordHit,
    step, strain, interrupt, winding:(slot:Slot)=>impactTimer[slot]!==null, evading:(slot:Slot)=>now()<stepUntil[slot],
    guardRoom:(slot:Slot)=>Math.ceil(100-guardCapacity(slot)),
    airborne:(slot:Slot)=>now()<airborneUntil[slot],
    earnCounter:(slot:Slot)=>{counterEnd[slot]=now()+720},
    spendCounter:(slot:Slot)=>{counterEnd[slot]=0},
  };
}

export function bindFightButtons(root: HTMLElement, act:(action:string)=>void) {
  root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button=>{
    button.addEventListener('click',()=>{const action=button.dataset.action;if(action)act(action);});
  });
}

export function ignoreFightShortcut(event: KeyboardEvent) {
  return event.defaultPrevented||event.repeat||event.altKey||event.ctrlKey||event.metaKey||
    (event.target instanceof Element&&Boolean(event.target.closest('input,textarea,select,[contenteditable]')));
}
