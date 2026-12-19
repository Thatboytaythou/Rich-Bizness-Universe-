import {relicInput} from './relic.mjs';
import {swipeDirection} from './rules.mjs';

// Pointer-up may be the first event beyond threshold on fast touch screens.
export function flightGesture(pointer,event,width,vertical){
 if(!pointer||pointer.used||pointer.id!==event.pointerId)return null;
 const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
 if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
 const result=vertical?relicInput(dx,dy,width):({[-1]:'left',[1]:'right'})[swipeDirection(dx,dy,width)];
 if(!result)return null;
 pointer.used=true;
 return result;
}
