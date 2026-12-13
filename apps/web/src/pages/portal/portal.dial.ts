const normalizeTurn=(angle:number)=>angle>180?angle-360:angle<-180?angle+360:angle;

export function bindPortalDial(stage:HTMLElement,keys:readonly string[],select:(key:string)=>void,signal:AbortSignal){
 const step=360/keys.length,threshold=13;
 let stop=0,angle=0,travel=0,tracking:number|null=null,dragging=false,blockedUntil=0;
 const show=(value:number)=>stage.style.setProperty('--dial-angle',value+'deg');
 const snap=(next:number)=>{
  stop=next;show(stop*step);
  const index=(((-stop)%keys.length)+keys.length)%keys.length;
  const key=keys[index];
  if(key)select(key);
  stage.dataset.dialDetent=String(index);
 };
 const cursor=(event:PointerEvent)=>{
  const bounds=stage.getBoundingClientRect();
  const x=event.clientX-(bounds.left+bounds.width/2),y=event.clientY-(bounds.top+bounds.height/2);
  return Math.hypot(x,y)<Math.min(bounds.width,bounds.height)*.16?null:Math.atan2(y,x)*180/Math.PI;
 };
 stage.addEventListener('pointerdown',event=>{
  if(tracking!==null||!event.isPrimary||event.button!==0||!(event.target instanceof Element)||!event.target.closest('.portal-dial-hit,.portal-route-layer a'))return;
  const start=cursor(event);if(start===null)return;
  tracking=event.pointerId;angle=start;travel=0;dragging=false;blockedUntil=0;
 },{signal});
 window.addEventListener('pointermove',event=>{
  if(tracking!==event.pointerId)return;
  const now=cursor(event);if(now===null)return;
  travel+=normalizeTurn(now-angle);angle=now;
  if(!dragging&&Math.abs(travel)<5)return;
  if(!dragging){dragging=true;stage.dataset.dialDragging='true';try{stage.setPointerCapture(event.pointerId);}catch{/* Window listeners still finish the turn. */}}
  show(stop*step+travel);
 },{signal,passive:true});
 const release=(event:PointerEvent,cancelled=false)=>{
  if(tracking!==event.pointerId)return;
  tracking=null;delete stage.dataset.dialDragging;
  if(dragging){
   blockedUntil=performance.now()+360;
   const hops=cancelled||Math.abs(travel)<threshold?0:Math.sign(travel)*Math.max(1,Math.round(Math.abs(travel)/step));
   if(hops)snap(stop+hops);else show(stop*step);
  }
  dragging=false;
 };
 window.addEventListener('pointerup',event=>release(event),{signal});
 window.addEventListener('pointercancel',event=>release(event,true),{signal});
 // Touch starts with implicit capture on the hit element. When capture moves
 // to the stage, the child's lost event bubbles here but must not cancel us.
 stage.addEventListener('lostpointercapture',event=>{if(event.target===stage)release(event,true);},{signal});
 stage.addEventListener('click',event=>{
  // A drag over a route must not activate its link; normal taps and keyboard clicks still work.
  if(event.detail!==0&&performance.now()<blockedUntil){event.preventDefault();event.stopImmediatePropagation();blockedUntil=0;}
 },{signal,capture:true});
 stage.addEventListener('keydown',event=>{
  if(!(event.target instanceof Element)||!event.target.closest('.portal-route-layer'))return;
  if(event.key!=='ArrowRight'&&event.key!=='ArrowLeft')return;
  event.preventDefault();snap(stop+(event.key==='ArrowRight'?1:-1));
 },{signal});
 return ()=>dragging||performance.now()<blockedUntil;
}
