// Pure, bounded motion controller; safe with malformed profile values and
// different display frame rates. No saved identity or database changes.
export function boundedMotion(value:unknown,fallback:number,min:number,max:number){
 const n=Number(value);return value==null||!Number.isFinite(n)?fallback:Math.min(max,Math.max(min,n));
}
export function dampedTravel(v:number,target:number,rate:number,dt:number){
 if(!Number.isFinite(v+target+rate+dt)||rate<=0||dt<=0)return {velocity:Number.isFinite(v)?v:0,travel:0};
 const k=-Math.expm1(-rate*dt);
 return {velocity:v+(target-v)*k,travel:target*dt+(v-target)*k/rate};
}
export function advanceJump(height:number,velocity:number,gravity:number,dt:number){
 if(!Number.isFinite(height+velocity+gravity+dt)||gravity<=0||dt<0)return {height:0,velocity:0,grounded:true};
 const y=height+velocity*dt-.5*gravity*dt*dt,v=velocity-gravity*dt;
 return y<=0&&v<=0?{height:0,velocity:0,grounded:true}:{height:Math.max(0,y),velocity:v,grounded:false};
}
export function radialInput(x:number,y:number,deadZone=.1){
 if(!Number.isFinite(x+y))return {x:0,y:0,magnitude:0};
 const length=Math.hypot(x,y);if(length<=deadZone)return {x:0,y:0,magnitude:0};
 const magnitude=(Math.min(1,length)-deadZone)/(1-deadZone);return {x:x/length*magnitude,y:y/length*magnitude,magnitude};
}

export type WorldMotion='idle'|'walk'|'run'|'jump'|'power';
export function chooseWorldMotion(grounded:boolean,poseSeconds:number,speed:number,sprint:boolean,walkSpeed:number,previous:WorldMotion):WorldMotion{
 if(!grounded)return 'jump';
 if(Number.isFinite(poseSeconds)&&poseSeconds>0&&speed<.12)return 'power';
 if(!Number.isFinite(speed)||speed<=(previous==='idle'?.19:.09))return 'idle';
 return sprint&&speed>boundedMotion(walkSpeed,1.5,.3,4)*(previous==='run'?1.12:1.34)?'run':'walk';
}
