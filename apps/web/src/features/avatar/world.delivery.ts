import type {District,WorldAction} from './world.catalog';

export const CITY_VENDOR_SPOT={x:4.25,z:-13.6};
export const DELIVERY_VENDOR:WorldAction={id:'delivery-vendor',label:'Street vendor',description:'Pick up the parcel from the street vendor.',...CITY_VENDOR_SPOT};
export const DELIVERY_DESK={x:0,z:-7};
export type DeliveryStep='idle'|'pickup'|'carrying'|'arrived'|'complete';
type DeliveryEvent='start'|'collect'|'enter'|'deliver'|'cancel';
type Position={x:number;z:number;y:number;grounded:boolean};
const steps=['idle','pickup','carrying','arrived','complete'] as const;
export function deliveryNext(step:DeliveryStep,event:DeliveryEvent,district:District,atStop=false):DeliveryStep {
  if(event==='cancel'&&step!=='complete')return 'idle';
  if(event==='start'&&step==='idle'&&district==='city')return 'pickup';
  if(event==='collect'&&step==='pickup'&&district==='city'&&atStop)return 'carrying';
  if(event==='enter'&&step==='carrying'&&district==='city'&&atStop)return 'arrived';
  if(event==='deliver'&&step==='arrived'&&district==='creative'&&atStop)return 'complete';
  return step;
}
export function deliveryNear(point:Position,target:{x:number;z:number}) {
  return point.grounded&&point.y<=.08&&Math.hypot(point.x-target.x,point.z-target.z)<=1.55;
}
// Tab-local, account-scoped state. Nothing goes to the shared lobby or database.
export function deliverySession(userId:string,storage:Pick<Storage,'getItem'|'setItem'>) {
  const key='rb.money-road.delivery.v1.'+encodeURIComponent(userId);
  return {
    read():DeliveryStep {try{const v=storage.getItem(key);return steps.includes(v as DeliveryStep)?v as DeliveryStep:'idle';}catch{return 'idle';}},
    write(step:DeliveryStep){try{storage.setItem(key,step);return storage.getItem(key)===step;}catch{return false;}}
  };
}
export const deliveryStageMarkup='<button id="rbDeliveryNearby" class="al-delivery-near" type="button" hidden></button>';
export const deliveryCardMarkup=`<section id="rbMoneyRoadDelivery" class="al-delivery" aria-label="Money Road delivery" hidden>
  <div class="al-delivery-head"><div><small class="al-delivery-kicker">MONEY ROAD / FIRST ERRAND</small><h2>Studio Delivery</h2></div><span class="al-delivery-chip" id="rbDeliveryStep"></span></div>
  <p id="rbDeliveryInfo" role="status"></p>
  <div class="al-delivery-actions"><button type="button" id="rbDeliveryStart" hidden>Start delivery</button><button type="button" id="rbDeliveryTrack" hidden>Track delivery</button><button type="button" id="rbDeliveryCancel" hidden>Cancel delivery</button><a href="/avatar.html?district=city" id="rbDeliveryReturn" hidden>Back to Living City</a></div>
</section>`;
export function mountDelivery(root:HTMLElement,district:District,userId:string,creativeGate:WorldAction,track:(action:WorldAction)=>void,clear:(ids:string[])=>void,position:()=>Position|null,signal:AbortSignal,canStart=()=>true) {
  const card=root.querySelector<HTMLElement>('#rbMoneyRoadDelivery');if(!card)return null;
  const button=root.querySelector<HTMLButtonElement>('#rbDeliveryNearby')!,start=card.querySelector<HTMLButtonElement>('#rbDeliveryStart')!,follow=card.querySelector<HTMLButtonElement>('#rbDeliveryTrack')!,cancel=card.querySelector<HTMLButtonElement>('#rbDeliveryCancel')!,back=card.querySelector<HTMLAnchorElement>('#rbDeliveryReturn')!,legend=card.querySelector<HTMLElement>('#rbDeliveryStep')!,info=card.querySelector<HTMLElement>('#rbDeliveryInfo')!;
  const store=deliverySession(userId,{
    getItem:key=>window.sessionStorage.getItem(key),setItem:(key,value)=>window.sessionStorage.setItem(key,value)
  });
  let step=store.read(), lastNear=false;
  const stop=()=>step==='pickup'&&district==='city'?DELIVERY_VENDOR:step==='arrived'&&district==='creative'?DELIVERY_DESK:null;
  const isNear=()=>{const p=position(), target=stop();return !!p&&!!target&&deliveryNear(p,target);};
  const message=()=>{
    if(step==='idle')return 'Pick up a parcel from the Money Road vendor and bring it to the recording console.';
    if(step==='pickup')return district==='city'?'Follow the waypoint to the vendor near Commerce. Land before picking up the parcel.':'Return to Living City to pick up your parcel.';
    if(step==='carrying')return district==='city'?'Parcel in hand. Follow the City Map and enter through the Creative District gate.':'Return to Living City, then walk through the marked Creative District gate.';
    if(step==='arrived')return district==='creative'?'Bring the parcel to the recording console, straight ahead.':'The parcel is ready to hand over in the Creative District.';
    return 'Parcel delivered to the studio. Your first Money Road errand is complete.';
  };
  const refresh=()=>{
    card.hidden=district!=='city'&&step==='idle';card.dataset.deliveryStep=step;
    legend.textContent=({idle:'Open',pickup:'1 / 3',carrying:'2 / 3',arrived:'3 / 3',complete:'Delivered'})[step];info.textContent=message();
    start.hidden=district!=='city'||step!=='idle';follow.hidden=district!=='city'||!['pickup','carrying'].includes(step);
    cancel.hidden=step==='idle'||step==='complete';back.hidden=district!=='creative'||!['pickup','carrying'].includes(step);
    lastNear=isNear();button.hidden=!lastNear;button.textContent=step==='pickup'?'Pick up parcel':'Deliver parcel';
  };
  const set=(event:DeliveryEvent,atStop=false)=>{
    const next=deliveryNext(step,event,district,atStop);
    if(next===step)return true;
    if(!store.write(next)){info.textContent='This tab couldn’t save the delivery. Keep it open and allow browser storage to continue.';return false;}
    step=next;refresh();
    return true;
  };
  const focusPlay=()=>root.querySelector<HTMLElement>('.al-play')?.scrollIntoView({block:'nearest'});
  const tracking=()=>{if(step==='pickup')track(DELIVERY_VENDOR);if(step==='carrying')track(creativeGate);};
  start.addEventListener('click',()=>{if(!canStart()){info.textContent='Finish or cancel the Money Road Relay first.';return;}if(set('start')){tracking();focusPlay();}},{signal});
  follow.addEventListener('click',()=>{tracking();focusPlay();},{signal});
  cancel.addEventListener('click',()=>{if(set('cancel'))clear([DELIVERY_VENDOR.id,creativeGate.id]);},{signal});
  button.addEventListener('click',()=>{
    if(!isNear())return;
    if(step==='pickup'&&set('collect',true))tracking();
    else if(step==='arrived'&&set('deliver',true)){card.scrollIntoView({block:'nearest'});legend.setAttribute('tabindex','-1');legend.focus({preventScroll:true});}
  },{signal});
  refresh();tracking();
  return {
    get active(){return step!=='idle'&&step!=='complete';},
    enteredGate(id:string){if(id!==creativeGate.id||step!=='carrying')return true;const p=position();return p?.grounded===true&&p.y<=.08&&set('enter',true);},
    tick(){const near=isNear();if(lastNear!==near){lastNear=near;button.hidden=!near;}return near&&step==='pickup'?DELIVERY_VENDOR.id:undefined;},
    target:stop,
    hide(){card.hidden=true;button.hidden=true;},
  };
}
