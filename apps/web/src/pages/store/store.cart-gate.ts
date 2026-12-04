// Client-side operation gate, not payment authority. Unknown checkout outcome
// retains the same request key and freezes cart edits until a verified retry.
export function createCartGate(initialKey:string|null=null){
 let busy:'cart'|'checkout'|null=null,key:string|null=initialKey,revision=0;
 return {
  get busy(){return busy!==null;},get uncertain(){return key!==null;},get revision(){return revision;},
  beginCart(){if(busy||key)return false;busy='cart';revision++;return true;},
  finishCart(){if(busy==='cart'){busy=null;revision++;}},
  beginCheckout(makeKey:()=>string){if(busy)return null;const next=key??makeKey();if(!next)return null;key=next;busy='checkout';revision++;return key;},
  finishCheckout(confirmed:boolean){if(busy!=='checkout')return;if(confirmed)key=null;busy=null;revision++;},
 };
}

// A paused service cannot certify a previously attempted checkout as never started.
export function canReleaseCheckoutKey(state:unknown,previouslyPending:boolean):boolean{
 return state==='paid'||(state==='not_started'&&!previouslyPending);
}
