import {familyForm} from './samurai-stage-three.ts';
import {paintThird} from './samurai-stage-three-art.ts';
import {fighterUltimate,type Motif} from './samurai-fighter-ultimate.ts';
import {palettes} from './samurai-pixel-roster.ts';
import {FINISHER_WINDOW,FINISHER_SCHOOLS,type FinisherWire} from './samurai-cinematic-finisher.ts';
import type {FighterView} from './samurai-pixel-fighter.ts';
import {havocUltimates} from './samurai-havoc-techniques.ts';
type C=CanvasRenderingContext2D;
const TAU=Math.PI*2,clamp=(v:number)=>Math.max(0,Math.min(1,v));
const schools=['#ffd788','#74e9ff','#9dffe2','#ff9b47','#fff3a6','#bc8aff','#b0f47b','#f9b8ff'];
type Color=readonly [string,string,string];
const ink=(c:C,colors:Color,w:number)=>{c.strokeStyle=colors[2];c.lineWidth=w+4;c.stroke();c.strokeStyle=colors[1];c.lineWidth=w+1.5;c.stroke();c.strokeStyle=colors[0];c.lineWidth=Math.max(.65,w*.45);c.stroke();};
function circle(c:C,x:number,y:number,rx:number,ry:number,a:number,b:number,rot=0){c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),rot,a,b);}
function polygon(c:C,pts:readonly (readonly [number,number])[],fill:string,outline:string){c.beginPath();for(let i=0;i<pts.length;i++){const p=pts[i]!;if(i===0)c.moveTo(...p);else c.lineTo(...p);}c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=outline;c.lineWidth=.75;c.stroke();}
function dragon(c:C,r:number,p:number,colors:Color,compact:boolean){
 // Layered articulated head, horns, scales and luminous jaw; the path is a
 // spirit silhouette, never a hitbox or a second fighter.
 c.save();c.translate(r*.48,-r*.46);c.rotate(-.20);
 c.beginPath();c.moveTo(-r*1.5,r*.5);c.bezierCurveTo(-r*.97,-r*.88,-r*.25,r*.70,0,0);c.bezierCurveTo(r*.13,-r*.19,r*.32,-r*.20,r*.48,-r*.17);ink(c,colors,6);
 const n=compact?5:10;
 for(let i=0;i<n;i++){const u=i/(n-1),x=-r*1.4+u*r*1.43,y=r*(.22-.35*Math.sin(u*Math.PI*2+.3));circle(c,x,y,3.6,2,0,TAU,.5);ink(c,colors,.7);}
 polygon(c,[[-8,-9],[5,-14],[14,-7],[28,-4],[30,2],[10,6],[21,10],[8,13],[-8,5],[-15,-1]],'#52212c',colors[0]);
 polygon(c,[[-7,-9],[4,-13],[14,-7],[28,-4],[11,-3],[4,1],[-6,-1]],colors[1],colors[0]);
 polygon(c,[[-5,-9],[-12,-23],[5,-12],[13,-17],[11,-7]],colors[1],colors[0]);
 c.beginPath();c.moveTo(5,2);c.lineTo(27,2);c.lineTo(17,7);c.lineTo(8,7);ink(c,colors,1.8);
 c.fillStyle='#fff8e8';c.fillRect(7,-5,4,2);
 c.beginPath();c.moveTo(30,0);c.quadraticCurveTo(39,-10,46,-7+Math.sin(p*5)*3);ink(c,colors,1.4);c.restore();
}
function motif(c:C,id:Motif,r:number,p:number,colors:Color,compact:boolean,reduced:boolean){
 const angle=reduced?0:p*1.2,rot=reduced?0:p*4;
 const bars=compact?3:6;
 switch(id){
 case 'dragon':dragon(c,r,p,colors,compact);break;
 case 'lotus':
  for(let i=0;i<bars;i++){const a=i*TAU/bars;c.save();c.rotate(a);c.beginPath();c.moveTo(0,-5);c.bezierCurveTo(-r*.53,-r*.35,-r*.31,-r*.91,0,-r);c.bezierCurveTo(r*.31,-r*.91,r*.53,-r*.35,0,-5);c.fillStyle=colors[2];c.fill();ink(c,colors,1.4);c.restore();}
  circle(c,0,0,r*.47,r*.47,0,TAU);ink(c,colors,1);break;
 case 'wings':
  for(const d of [-1,1]){c.save();c.scale(d,1);for(let i=0;i<bars;i++){const u=i/bars;c.beginPath();c.moveTo(0,10);c.bezierCurveTo(r*.16,-r*.66,r*.6,-r*(.88-u*.35),r*(.91-u*.12),-r*(.45-u*.73));c.quadraticCurveTo(r*.46,-r*(.20-u*.4),0,10);c.fillStyle=colors[2];c.fill();ink(c,colors,1.1);}c.restore();}break;
 case 'legion':
  for(let i=0;i<bars;i++){const a=TAU*i/bars+angle,x=Math.cos(a)*r*.78,y=Math.sin(a)*r*.66;c.beginPath();c.moveTo(x-9,y+8);c.quadraticCurveTo(x-14,y-3,x-9,y-13);c.lineTo(x-3,y-9);c.quadraticCurveTo(x,y-12,x+3,y-9);c.lineTo(x+9,y-13);c.quadraticCurveTo(x+14,y-3,x+9,y+8);c.lineTo(x,y+15);c.closePath();c.fillStyle=colors[2];c.fill();ink(c,colors,1.2);c.fillStyle=colors[0];c.fillRect(x-5,y-3,3,2);c.fillRect(x+2,y-3,3,2);}
  break;
 case 'mountain':
 case 'orbit':
  for(let i=0;i<bars;i++){const u=(i-(bars-1)/2)/bars,x=u*r*1.8,h=r*(.5+Math.cos(u*3)*.55);polygon(c,[[x-8,13],[x-9,-h*.45],[x,-h],[x+7,-h*.58],[x+11,13]],colors[2],colors[1]);c.beginPath();c.moveTo(x,13);c.lineTo(x,-h);ink(c,colors,.9);}
  if(id==='orbit'){circle(c,0,0,r*.9,r*.32,angle,angle+TAU,.4);ink(c,colors,2);}
  break;
 case 'fist':
 case 'phantom':
  for(let i=0;i<bars;i++){const y=-r*.65+i*r*1.3/bars,x=(i%2?-.3:.2)*r;c.beginPath();c.moveTo(x-r*.55,y+8);c.lineTo(x+r*.43,y-6);c.lineTo(x+r*.74,y-3);ink(c,colors,i%2?1.6:3);if(id==='fist'){polygon(c,[[x+r*.44,y-7],[x+r*.65,y-11],[x+r*.80,y-5],[x+r*.73,y+4],[x+r*.42,y+6]],colors[2],colors[0]);}}
  break;
 case 'crescent':
 case 'eclipse':
  if(id==='eclipse'){circle(c,0,0,r*.65,r*.65,0,TAU);c.fillStyle='#131025df';c.fill();ink(c,colors,3);}
  for(let i=0;i<(compact?2:3);i++){const t=angle+i*2.05;circle(c,0,0,r*(.58+i*.18),r*(.38+i*.15),t,t+Math.PI*1.32,t*.5);ink(c,colors,3-i*.5);}
  break;
 case 'comet':
 case 'verdict':
  for(let i=0;i<bars;i++){const x=(i-(bars-1)/2)*r*.30,y=-r*.90+Math.abs(i-(bars-1)/2)*4;c.beginPath();c.moveTo(x-7,y-r*.22);c.quadraticCurveTo(x+3,y,x+2,r*.48);ink(c,colors,i===Math.floor(bars/2)?5:1.6);polygon(c,[[x-4,r*.4],[x+2,r*.62],[x+6,r*.4],[x+2,r*.2]],colors[1],colors[0]);}
  break;
 case 'crown':
  polygon(c,[[-r*.60,r*.1],[-r*.72,-r*.55],[-r*.32,-r*.30],[0,-r*.84],[r*.33,-r*.30],[r*.72,-r*.55],[r*.60,r*.1]],colors[2],colors[0]);
  for(let i=0;i<bars;i++){const a=i*TAU/bars+rot;circle(c,r*.72*Math.cos(a),r*.55*Math.sin(a),3.5,6,0,TAU,a);ink(c,colors,.9);}
  break;
 }
}
export function paintFighterUltimates(c:C,fighters:readonly FighterView[],wires:readonly FinisherWire[],floor:number,t:number,reduced:boolean,compact:boolean,elapsed=0){
 // One bounded backdrop effect for each actor. The contact version is anchored
 // to the verified impact receipt; the startup only draws around the caster.
 for(const side of [0,1] as const){
  const f=fighters[side];if(!f)continue;
  const receipt=wires.find(w=>w[0]===side),cast=f.cast?.ultimate&&f.pose==='special'?f.cast:null;
  const age=receipt?receipt[7]*10+Math.max(0,elapsed):0;
  if(!cast&&(!receipt||age>=FINISHER_WINDOW))continue;
  const school=receipt?FINISHER_SCHOOLS[receipt[1]]:cast?.beats[0]?.school;
  if(!school)continue;
  const i=FINISHER_SCHOOLS.indexOf(school),[bright,deep]=palettes[f.profile?.palette??(side===0?'mint':'ember')];
  const colors:Color=['#fff9ea',schools[i]??bright,deep+'ba'];
  const full=!!receipt&&receipt[5]===havocUltimates[school].pulses.length;
  const form=full&&f.stage3?familyForm(f.profile?.id,school):null;
  if(form)continue;
  const p=receipt?clamp(age/FINISHER_WINDOW):clamp((t-cast!.at)/Math.max(1,cast!.end-cast!.at)),rise=reduced?.65:1-(1-clamp(receipt?age/260:p*2))**3;
  const fade=receipt?clamp((FINISHER_WINDOW-age)/320):.55+.35*Math.sin(Math.PI*p);
  const x=receipt?receipt[2]:f.x,y=floor-(receipt?receipt[3]:f.y)-43,dir=receipt?receipt[4]:f.face,r=(full?49:35)+(full?21:15)*rise;
  c.save();c.translate(x,y);c.scale(dir,1);c.lineCap='round';c.lineJoin='round';
  // A soft, local light field; no screen-wide flash, no large blur allocation.
  c.globalAlpha=fade*.36;
  if(compact){circle(c,0,0,r,r*.84,0,TAU);c.fillStyle=bright+'22';c.fill();}
  else{const halo=c.createRadialGradient(0,0,1,0,0,r*1.18);halo.addColorStop(0,bright+'80');halo.addColorStop(.4,colors[1]+'35');halo.addColorStop(1,colors[1]+'00');c.fillStyle=halo;c.fillRect(-r*1.2,-r*1.2,r*2.4,r*2.4);}
  c.globalAlpha=fade*.8;
  circle(c,0,41,r*.94,8,0,TAU);ink(c,colors,1);
  // Thin broken sigil geometry, bounded on low-tier phones.
  if(!reduced&&!compact){const count=10;c.beginPath();for(let j=0;j<count;j++){const a=j*TAU/count+p*.7;c.moveTo(r*.99*Math.cos(a),r*.82*Math.sin(a));c.ellipse(0,0,r*.99,r*.82,0,a,a+.31);}ink(c,colors,.7);}
  c.globalAlpha=fade*(full?.85:.65);
  motif(c,fighterUltimate(f.profile).motif,r*.82,p,colors,compact,reduced);
  if(full&&!reduced&&!compact){
   c.globalAlpha=fade*.55;const n=compact?8:16;c.beginPath();for(let j=0;j<n;j++){const a=j*TAU/n+.37,rr=r*(.45+rise*.5);c.moveTo(Math.cos(a)*rr*.7,Math.sin(a)*rr*.62);c.lineTo(Math.cos(a)*rr,Math.sin(a)*rr*.86);}ink(c,colors,.8);
  }
  c.restore();
 }
}

// Draw before the character pass so faces, guards and attacking limbs stay readable.
export function paintMantles(c:C,fighters:readonly FighterView[],wires:readonly FinisherWire[],floor:number,reduced:boolean,compact:boolean,elapsed=0){
 for(const w of wires){
  const f=fighters[w[0]],school=FINISHER_SCHOOLS[w[1]];
  if(!f?.stage3||!school||w[5]!==havocUltimates[school].pulses.length)continue;
  const form=familyForm(f.profile?.id,school);
  if(form)paintThird(c,form,f.x,floor-f.y,f.face,w[7]*10+Math.max(0,elapsed),reduced,compact,false);
 }
}
