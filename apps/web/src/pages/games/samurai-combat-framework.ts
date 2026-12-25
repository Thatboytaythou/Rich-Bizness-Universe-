// Composable animation recipes for the existing learned-skill engine.
// The canonical skills still own costs, cooldowns, unlocks, collision and damage.
// These recipes own the physical charging pose, release stance and focus gear.
// No new network payload is required: both seats already know style/form/skill.
import {forms,styles,type Style,type FighterProfile} from './samurai-pixel-roster.ts';
import type {Discipline} from './samurai-disciplines.ts';
import {castGestureTip,type Gesture} from './samurai-cast-choreography.ts';
import type {Rig} from './samurai-action-motion.ts';
export type CombatForm=FighterProfile['form'];
type StyleMotion={coil:number;lift:number;drive:number;brace:number};
const styleMotion:Record<Style,StyleMotion>={
 balanced:{coil:3,lift:1.5,drive:2.3,brace:1.4},
 flash:{coil:6,lift:3.1,drive:4.8,brace:.7},
 sentinel:{coil:2,lift:-2.8,drive:1.2,brace:4.2},
 comet:{coil:4.1,lift:4.6,drive:3.4,brace:2.5},
};
type GearMotion={draw:number;raise:number;support:number;reach:number;weight:number};
const gearMotion:Record<CombatForm,GearMotion>={
 'aura edge':{draw:5,raise:3,support:-4,reach:12,weight:1},
 'pulse gloves':{draw:1,raise:-2,support:4,reach:3,weight:.65},
 'orbit staff':{draw:8,raise:6,support:8,reach:18,weight:1.8},
 'bare hands':{draw:3,raise:1,support:-1,reach:0,weight:.45},
};
// Ten node signatures: concentrated, sweeping, rising, weighted, crossed,
// compact, anchored, rapid, multi-stage, and capstone. Slot changes the
// actual chamber trajectory even where two skills share a gesture.
const nodeMotion=[
 [1.0,1.0,0.0],[1.16,.91,1.1],[.87,1.18,-1.4],[1.32,.81,2.1],
 [.98,1.24,-2.3],[.64,.70,-.8],[1.12,.61,3.2],[.78,1.37,-3.1],
 [1.27,1.43,1.8],[1.46,1.65,4.0]
] as const;
export type CombatRecipe={key:string;school:Discipline;slot:number;style:Style;form:CombatForm;coil:number;lift:number;drive:number;brace:number;draw:number;raise:number;support:number;reach:number;weight:number};
const recipes=new Map<string,CombatRecipe>();
export function combatRecipe(school:Discipline,slot:number,style:Style,form:CombatForm):CombatRecipe{
 if(!Number.isInteger(slot)||slot<0||slot>=nodeMotion.length||!Object.hasOwn(styles,style)||!forms.includes(form))throw Error('Invalid combat recipe');
 const key=school+':'+slot+':'+style+':'+form;
 const old=recipes.get(key);if(old)return old;
 const a=styleMotion[style],b=gearMotion[form],n=nodeMotion[slot]!;
 const recipe=Object.freeze({key,school,slot,style,form,coil:a.coil*n[0],lift:a.lift*n[1],drive:a.drive*n[1],brace:a.brace*n[0],draw:b.draw*n[0],raise:b.raise+n[2],support:b.support+n[2],reach:b.reach,weight:b.weight});
 recipes.set(key,recipe);return recipe;
}
export function composeCombatRig(gather:Rig,release:Rig,gesture:Gesture|undefined,r:CombatRecipe):[Rig,Rig]{
 const a=gather.map(([x,y])=>[x,y]),b=release.map(([x,y])=>[x,y]);
 const tip=castGestureTip(gesture);
 const support=tip===7?9:7,elbow=support===7?6:8;
 const off=(arr:number[][],i:number,x:number,y:number)=>{arr[i]![0]!+=x;arr[i]![1]!+=y};
 // Preserve planted foot coordinates and the active release endpoint.
 // Alter the hips, torso, knee flex and spare hand rather than hit reach.
 off(a,0,-r.coil*.55,r.brace*.70);off(a,1,-r.coil,-r.lift);
 off(a,2,-r.brace*.5,r.brace*.32);off(a,4,r.brace*.45,r.brace*.35);
 off(a,elbow,-r.draw*.43,-r.raise*.50);off(a,support,-r.draw,-r.raise);
 off(b,0,r.drive*.45,-r.lift*.25);off(b,1,r.drive,-r.lift*.62);
 off(b,2,-r.brace*.35,r.brace*.30);off(b,4,r.brace*.35,r.brace*.22);
 off(b,elbow,r.support*.5,-r.raise*.35);off(b,support,r.support,-r.raise*.8);
 return [a as unknown as Rig,b as unknown as Rig];
}
type C=CanvasRenderingContext2D;
export function paintCombatFocus(c:C,form:CombatForm,x:number,y:number,elbowX:number,elbowY:number,color:string,edge:string,energy:number,compact:boolean){
 // Actual live wrist/forearm anchor, reflected by the actor's facing transform.
 // Energy follows the cast beat, not arbitrary menu state; bounded path count.
 const a=Math.atan2(y-elbowY,x-elbowX),p=Math.max(.25,Math.min(1,energy));
 c.save();c.translate(x,y);c.rotate(a);c.globalAlpha=.55+.45*p;
 const line=(x1:number,y1:number,x2:number,y2:number,w:number,ink:string)=>{c.lineWidth=w;c.strokeStyle=ink;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
 const poly=(points:number[],ink:string)=>{c.fillStyle=ink;c.beginPath();c.moveTo(points[0]!,points[1]!);for(let i=2;i<points.length;i+=2)c.lineTo(points[i]!,points[i+1]!);c.closePath();c.fill();};
 if(form==='aura edge'){
  const n=12+9*p;poly([-3,-3,5,-4,n,-1,n+4,0,n,2,5,4,-3,3],edge);poly([2,-2,7,-2,n+2,0,7,2,2,2],color);
  line(-1,-5,-1,5,2,'#ffeab2');if(!compact)line(4,0,n+1,0,1,'#fff8e6');
 }else if(form==='orbit staff'){
  line(-15,0,24,0,5,'#071321');line(-14,0,23,0,3,edge);line(-13,0,22,0,1,'#ffeab2');
  for(const z of [-15,24]){poly([z-4,0,z,(-4-2*p),z+4,0,z,4+2*p],color);if(!compact)poly([z-1,0,z,-2,z+1,0,z,2],'#fff8e6');}
 }else if(form==='pulse gloves'){
  poly([-5,-5,4,-5,8,0,4,5,-5,5,-2,0],edge);poly([0,-4,7,0,0,4,2,0],color);
  line(6,-3,11+3*p,-5,1.5,color);line(6,3,11+3*p,5,1.5,color);
 }else{
  const n=3+3*p;poly([0,-n,2,0,0,n,-2,0],color);line(1,0,6+3*p,0,1.3,'#fff8e6');
  if(!compact){line(2,-2,5,-5,1,color);line(2,2,5,5,1,color);}
 }
 c.restore();
}
