// Distance-driven footwork. Actual input/physics moves the actor; the rig
// follows it without changing combat speed, reach, jump or collision.
import type {Style} from './samurai-pixel-roster.ts';
const wrap=(n:number)=>(n%1+1)%1;
const cap=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n));
const smooth=(n:number)=>{const p=cap(n);return p*p*(3-2*p)};
const cfg:Record<Style,{cycle:number;lift:number;lean:number;arm:number}>={balanced:{cycle:34,lift:5,lean:4,arm:5},flash:{cycle:30,lift:6,lean:6,arm:7},sentinel:{cycle:38,lift:3.8,lean:2.8,arm:3.2},comet:{cycle:39,lift:7.3,lean:5.2,arm:6}};
export function advanceGait(phase:number,dx:number,style:Style){return wrap(phase+Math.min(20,Math.abs(dx))/cfg[style].cycle);}
// Reversing direction rephases around a planted boot rather than snapping
// both feet across the hips. The following displacement then moves normally.
export function reverseGait(phase:number){
 const support=.58,a=wrap(phase),b=wrap(phase+.5),offset=a<=support?0:.5,p=offset===0?a:b;
 return wrap(support-p-offset);
}
export type GaitFoot={x:number;y:number;planted:boolean};
export function gaitFoot(phase:number,style:Style,direction:1|-1,offset=0):GaitFoot{
 const p=wrap(phase+offset),c=cfg[style],support=.58,reach=c.cycle*support*.5;
 // Stance offset retreats by exactly the actor's traveled distance. Swing
 // transitions back to the next foothold with a lifted toe and bent knee.
 if(p<=support)return{x:direction*(reach-c.cycle*p),y:0,planted:true};
 const u=(p-support)/(1-support);return{x:direction*(-reach+2*reach*smooth(u)),y:-c.lift*Math.sin(Math.PI*u)**1.35,planted:false};
}
const set=(j:number[],k:number,x:number,y:number)=>{j[k*2]=x;j[k*2+1]=y};
export function walkRig(j:number[],phase:number,style:Style,direction:1|-1,pace:number){
 const c=cfg[style],p=wrap(phase),v=cap(pace),a=gaitFoot(p,style,direction),b=gaitFoot(p,style,direction,.5);
 const weight=Math.sin(p*Math.PI*2),bounce=Math.abs(Math.sin(p*Math.PI*2))*1.7;
 set(j,0,direction*(1.3+1.8*v),-15-bounce);set(j,1,direction*(1.4+c.lean*v),-28-bounce);
 set(j,3,a.x,a.y);set(j,5,b.x,b.y);
 // Bend each knee to match the planted hip-to-boot geometry while preserving
 // the real distance-driven foot endpoints (Astra's two-link knee approach).
 for(const [k,foot] of [[2,a],[4,b]] as const){
  const hx=j[0]!,hy=j[1]!,dx=foot.x-hx,dy=foot.y-hy,len=Math.hypot(dx,dy)||1;
  const bend=Math.sqrt(Math.max(0,9.7**2-len*len/4));
  set(j,k,(hx+foot.x)*.5+direction*bend*Math.abs(dy)/len,(hy+foot.y)*.5-direction*bend*dx/len);
 }
 // Counter-rotate the shoulders and keep hands ready rather than dangling.
 const swing=weight*c.arm*direction;
 set(j,6,j[2]!-4+swing*.68,-22-bounce);set(j,7,j[2]!+1+swing,-19-bounce);
 set(j,8,j[2]!+5-swing*.60,-23-bounce);set(j,9,j[2]!+10-swing,-23-bounce);
}
export function airRig(j:number[],vertical:number,linear:number,flight:boolean,age:number){
 const rise=cap(vertical/220,-1,1),lean=cap(linear*6,-1,1),fall=Math.max(0,-rise),up=Math.max(0,rise);
 j[0]!+=lean*2;j[2]!+=lean*(flight?7:5);j[3]!-=up*1.7;
 j[4]!-=lean*4;j[5]!-=up*3;j[6]!-=lean*5;j[7]!-=up*7-fall*3;
 j[8]!+=lean*2;j[9]!-=up*5;j[10]!+=lean*3;j[11]!-=up*7-fall*4;
 j[12]!-=lean*2;j[13]!-=up*3;j[14]!-=lean*5;j[15]!-=up*2;
 j[16]!+=lean*3;j[17]!-=up*4;j[18]!+=lean*6;j[19]!-=up*3;
 if(flight){const drift=Math.sin(age*.012)*1.7;j[7]!+=drift;j[11]!-=drift;j[15]!-=drift;j[19]!+=drift;}
}
export function dashRig(j:number[],direction:1|-1,age:number,pace:number){
 const burst=cap(1-age/145)*Math.max(.35,cap(pace)),d=direction;
 j[0]!+=d*burst*3;j[2]!+=d*burst*7;j[3]!+=burst*2;
 j[4]!-=d*burst*3;j[6]!-=d*burst*5;j[7]!-=burst*3;
 j[8]!+=d*burst*4;j[10]!+=d*burst*3;j[11]=Math.min(j[11]!,0);
 j[12]!-=d*burst*4;j[14]!-=d*burst*7;j[16]!+=d*burst*3;j[18]!-=d*burst*3;
}
