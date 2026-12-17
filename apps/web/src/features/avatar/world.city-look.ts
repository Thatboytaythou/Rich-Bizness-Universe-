const TAU = 2*Math.PI;
export const wrapCityYaw = (yaw:number) => Number.isFinite(yaw) ? Math.atan2(Math.sin(yaw),Math.cos(yaw)) : 0;
export function citySwipeYaw(yaw:number,horizontalDelta:number,width:number) {
  if(!Number.isFinite(horizontalDelta)||!Number.isFinite(width)||width<=0)return wrapCityYaw(yaw);
  return wrapCityYaw(yaw-horizontalDelta/Math.max(width,240)*TAU*.7);
}

// Lock intent once, preserving vertical scroll and pinch zoom. Captured drag
// belongs only to the canvas pointer, not the independent movement joystick.
export function mountCityLook(canvas:HTMLCanvasElement, turn:(pixels:number,width:number)=>void, signal:AbortSignal) {
  type Drag = { id:number; x:number; y:number; last:number; width:number; lock:'pending'|'look'|'scroll' };
  let drag:Drag|null=null;
  const clear=()=>{const previous=drag;drag=null;if(previous&&canvas.hasPointerCapture(previous.id))try{canvas.releasePointerCapture(previous.id);}catch{}canvas.classList.remove('al-city-looking');};
  canvas.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,width:canvas.getBoundingClientRect().width,lock:'pending'};
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    const d=drag;if(!d||d.id!==e.pointerId||d.lock==='scroll')return;
    if(d.lock==='pending'){
      const dx=Math.abs(e.clientX-d.x),dy=Math.abs(e.clientY-d.y);
      if(Math.max(dx,dy)<10)return;
      d.lock=dx>dy*1.24?'look':'scroll';
      if(d.lock==='scroll')return;
      try{canvas.setPointerCapture(e.pointerId);}catch{}
      canvas.classList.add('al-city-looking');
    }
    const delta=e.clientX-d.last;d.last=e.clientX;
    if(delta)turn(delta,d.width);
  },{signal});
  const finish=(e:PointerEvent)=>{if(drag?.id===e.pointerId)clear();};
  for(const name of ['pointerup','pointercancel'] as const)window.addEventListener(name,finish,{signal});
  canvas.addEventListener('lostpointercapture',finish,{signal});
  canvas.addEventListener('pointerleave',e=>{if(drag?.lock==='pending')finish(e);},{signal});
  window.addEventListener('blur',clear,{signal});
  signal.addEventListener('abort',clear,{once:true});
  return clear;
}
