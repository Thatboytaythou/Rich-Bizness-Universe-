import type {WorldAction} from './world.catalog';

const route:readonly WorldAction[]=[
  {id:'relay-start',label:'Relay start',description:'Step into the start ring to begin timing.',x:0,z:-.9},
  {id:'relay-1',label:'Checkpoint 1',description:'Cross the first ring.',x:.76,z:-8.7},
  {id:'relay-2',label:'Checkpoint 2',description:'Cross the next ring.',x:-.70,z:-19.6},
  {id:'relay-3',label:'Checkpoint 3',description:'Cross the last checkpoint ring.',x:.42,z:-28.9},
  {id:'relay-finish',label:'Relay finish',description:'Land inside the finish ring.',x:-.48,z:-36.6},
];
export const RELAY_ROUTE=route;
export const RELAY_IDS=route.map(r=>r.id);
const LIMIT=5*60*1000;
type Runner={x:number;y:number;z:number;grounded:boolean};
export function relayCrossed(index:number,p:Runner) {
  const node=route[index];
  if(!node||!Number.isFinite(p.x+p.y+p.z)||p.y<0||p.y>3.48)return false;
  const touchGround=index===0||index===route.length-1;
  return (!touchGround||(p.grounded&&p.y<=.08)) && Math.hypot(p.x-node.x,p.z-node.z)<=1.45;
}
export function createRelayRun(){
  let index=-1,started:number|null=null,elapsed:number|null=null;
  return {
    get active(){return index>=0;},
    get index(){return index;},
    get last(){return elapsed;},
    target(){return route[index];},
    arm(){if(index>=0)return false;index=0;started=elapsed=null;return true;},
    cancel(){index=-1;started=elapsed=null;},
    time(now:number){return started===null||!Number.isFinite(now)?0:Math.max(0,now-started);},
    tick(now:number,p:Runner) {
      if(index<0||!Number.isFinite(now))return 'none';
      if(started!==null && now-started>LIMIT){this.cancel();return 'expired';}
      if(!relayCrossed(index,p))return 'none';
      if(index===0){started=now;index=1;return 'started';}
      if(index===route.length-1){elapsed=Math.max(0,now-(started??now));started=null;index=-1;return 'finished';}
      index++;return 'checkpoint';
    }
  };
}
export function relayBest(userId:string,storage:Pick<Storage,'getItem'|'setItem'>) {
  const key='rb.money-road.relay.v1.'+encodeURIComponent(userId);
  const valid=(n:number)=>Number.isFinite(n)&&n>0&&n<=LIMIT;
  return {
    read(){try {const n=Number(storage.getItem(key));return valid(n)?n:null;}catch{return null;}},
    save(time:number) {
      const previous=this.read(),best=valid(time)&&(previous===null||time<previous)?time:previous;
      if(best!==null&&best!==previous){try{storage.setItem(key,String(best));}catch{}}
      return best;
    }
  };
}
export function formatRelayTime(ms:number){
  const t=Math.max(0,Number.isFinite(ms)?Math.floor(ms/100):0);
  return Math.floor(t/600)+':'+String(Math.floor(t/10)%60).padStart(2,'0')+'.'+t%10;
}
export const relayHUDMarkup='<div class="al-relay-hud" id="rbRelayHUD" hidden><strong id="rbRelayTarget"></strong><span id="rbRelayClock" aria-hidden="true"></span></div>';
export const relayCardMarkup=`<section class="al-relay" id="rbMoneyRoadRelay" aria-label="Money Road Relay">
  <div class="al-relay-head"><div><small>SOLO / PERSONAL BEST</small><h2>Money Road Relay</h2></div><button type="button" id="rbRelayStart">Start relay</button></div>
  <p id="rbRelayInfo" role="status">Cross three rings in order, then land in the finish ring.</p>
  <p class="al-relay-best" id="rbRelayBest"></p>
  <div class="al-relay-actions"><button type="button" id="rbRelayTrack" hidden>Track next ring</button><button type="button" id="rbRelayCancel" hidden>Cancel relay</button></div>
</section>`;
export function mountCityRelay(root:HTMLElement,userId:string,track:(a:WorldAction)=>void,clear:(ids:string[])=>void,deliveryBusy:()=>boolean,signal:AbortSignal) {
  const card=root.querySelector<HTMLElement>('#rbMoneyRoadRelay');if(!card)return null;
  const start=card.querySelector<HTMLButtonElement>('#rbRelayStart')!,follow=card.querySelector<HTMLButtonElement>('#rbRelayTrack')!,cancel=card.querySelector<HTMLButtonElement>('#rbRelayCancel')!,info=card.querySelector<HTMLElement>('#rbRelayInfo')!,bestEl=card.querySelector<HTMLElement>('#rbRelayBest')!;
  const hud=root.querySelector<HTMLElement>('#rbRelayHUD')!,target=hud.querySelector<HTMLElement>('#rbRelayTarget')!,clock=hud.querySelector<HTMLElement>('#rbRelayClock')!;
  const run=createRelayRun(), storage=relayBest(userId,{
    getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)
  });
  let best=storage.read(), nextPaint=0;
  const updateBest=()=>{bestEl.textContent=best===null?'No time set yet.':'Personal best · '+formatRelayTime(best);};
  const point=()=>{const p=run.target();if(p)track(p);};
  const show=()=>{
    start.hidden=run.active;cancel.hidden=follow.hidden=hud.hidden=!run.active;
    card.dataset.relayStep=run.active?String(run.index):'idle';
    if(run.active)target.textContent=run.index===0?'Reach the starting ring':run.index===4?'Land in the finish ring':run.index+' / 3 · '+run.target()!.label;
  };
  const stop=(text:string)=>{if(!run.active)return;run.cancel();clear(RELAY_IDS);show();info.textContent=text;};
  start.addEventListener('click',()=>{
    if(deliveryBusy()){info.textContent='Finish or cancel Studio Delivery before running the relay.';return;}
    if(run.arm()){nextPaint=0;clock.textContent='0:00.0';point();show();info.textContent='Step into the start ring to start the clock.';root.querySelector<HTMLElement>('.al-play')?.scrollIntoView({block:'nearest'});}
  },{signal});
  cancel.addEventListener('click',()=>{stop('Relay canceled. Your best time is unchanged.');start.focus({preventScroll:true});},{signal});
  follow.addEventListener('click',()=>{point();root.querySelector<HTMLElement>('.al-play')?.scrollIntoView({block:'nearest'});},{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('Relay ended when the tab was backgrounded. Your best time is unchanged.');},{signal});
  updateBest();show();
  return {
    get active(){return run.active;},target:()=>run.target(),
    tick(now:number,p:Runner){
      if(!run.active)return;
      const event=run.tick(now,p);
      if(event==='started'||event==='checkpoint'){point();show();info.textContent=run.index===4?'Three checkpoints cleared. Land at the finish.':run.index===1?'Timer started. Follow the map to Checkpoint 1.':(run.index-1)+' checkpoints cleared.';}
      if(event==='finished'){
        const time=run.last??0,isBest=best===null||time<best;
        const recorded=storage.save(time);best=recorded===null?best:best===null?recorded:Math.min(best,recorded);
        clear(RELAY_IDS);show();card.dataset.relayStep='finished';start.textContent='Run again';updateBest();
        info.textContent='Finished in '+formatRelayTime(time)+(isBest?' · New personal best.':'.');
      }else if(event==='expired'){clear(RELAY_IDS);show();info.textContent='Time limit reached. Start again for another run.';}
      else if(now>=nextPaint){const time=formatRelayTime(run.time(now));if(clock.textContent!==time)clock.textContent=time;nextPaint=now+100;}
    },
    hide(){card.hidden=hud.hidden=true;},
  };
}
