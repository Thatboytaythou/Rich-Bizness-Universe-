// A single held thumb owns this input; other fingers remain free for actions.
export function thumbstickVector(x:number,y:number,radius:number,deadzone=.18){
 const distance=Math.hypot(x,y);
 if(!Number.isFinite(distance)||!Number.isFinite(radius)||radius<=0||distance<=radius*deadzone)return {dx:0,dy:0};
 const strength=Math.min(1,(distance/radius-deadzone)/(1-deadzone));
 return {dx:x/distance*strength,dy:y/distance*strength};
}
export function bindArcadeThumbstick(control:HTMLElement,enabled:()=>boolean){
 const knob=control.querySelector<HTMLElement>('[data-stick-knob]')!;
 let owner:number|null=null,originX=0,originY=0,radius=1,dx=0,dy=0;
 const position=(x:number,y:number)=>{
  const v=thumbstickVector(x-originX,y-originY,radius);
  dx=v.dx;dy=v.dy;
  knob.style.transform=`translate3d(${dx*radius}px,${dy*radius}px,0)`;
 };
 const reset=()=>{
  const id=owner;owner=null;dx=0;dy=0;
  if(id===null)return;
  knob.style.transform='';control.dataset.active='false';
  if(control.hasPointerCapture(id))control.releasePointerCapture(id);
 };
 control.addEventListener('pointerdown',e=>{
  if(owner!==null||e.button!==0||!enabled())return;
  const b=control.getBoundingClientRect();
  if(b.width<=0||b.height<=0)return;
  owner=e.pointerId;originX=b.left+b.width/2;originY=b.top+b.height/2;
  radius=Math.min(b.width,b.height)*.29;
  control.setPointerCapture(e.pointerId);control.dataset.active='true';
  e.preventDefault();position(e.clientX,e.clientY);
 });
 control.addEventListener('pointermove',e=>{
  if(e.pointerId!==owner)return;
  if(!enabled()){reset();return;}
  position(e.clientX,e.clientY);
 });
 const end=(e:PointerEvent)=>{if(e.pointerId===owner)reset();};
 control.addEventListener('pointerup',end);
 control.addEventListener('pointercancel',end);
 control.addEventListener('lostpointercapture',end);
 return {read:()=>({dx,dy}),reset};
}
