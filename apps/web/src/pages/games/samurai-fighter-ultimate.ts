// The ultimate school still determines its cost, scheduled collisions and
// damage. The fighter's signature changes martial choreography and the final
// confirmed movement response. No effects can create additional contacts.
import type {FighterProfile,Style} from './samurai-pixel-roster.ts';
import type {Discipline} from './samurai-disciplines.ts';
import type {Gesture,CastMotion} from './samurai-cast-choreography.ts';
import {havocUltimates,HAVOC_ULTIMATE_COOLDOWN} from './samurai-havoc-techniques.ts';
export type Motif='crescent'|'phantom'|'fist'|'orbit'|'comet'|'mountain'|'lotus'|'wings'|'dragon'|'verdict'|'eclipse'|'crown'|'legion';
type Signature={name:string;motif:Motif;gestures:readonly [Gesture,Gesture,Gesture];push:number;lift:number;stagger:number;slam:boolean};
const pick=(name:string,motif:Motif,gestures:Signature['gestures'],push:number,lift:number,stagger:number,slam=false):Signature=>({name,motif,gestures,push,lift,stagger,slam});
const signatureById:Record<string,Signature>={
 original:pick('Moon Emperor','crescent',['blade','spin','blade'],6,64,25),
 rival:pick('Nightfall Barrage','phantom',['phase','palm','beam'],9,0,65),
 'style:flash':pick('Velocity Breaker','fist',['palm','scatter','beam'],13,0,20),
 'style:iron':pick('Iron Heaven','orbit',['ward','blade','stomp'],5,0,90,true),
 'style:comet':pick('Meteor Descent','comet',['kick','spin','stomp'],6,0,72,true),
 'element:earth':pick('World Pillar','mountain',['stomp','wall','stomp'],8,0,100,true),
 'element:water':pick('Jadah · Lotus Tempest','lotus',['pull','spin','palm'],5,78,40),
 'element:air':pick('Avia · Celestial Wings','wings',['kick','blade','kick'],5,112,30),
 'element:fire':pick('Ashton · Dragon Ascension','dragon',['cast-ball','palm','beam'],11,54,35),
 'element:light':pick('Heavenfall Judgment','verdict',['thunder','beam','thunder'],7,0,85,true),
 'element:dark':pick('Abyssal Eclipse','eclipse',['phase','pull','blade'],10,0,75),
 'element:necromancer':pick('Immortal Sovereign','crown',['summon','pull','stomp'],5,0,105,true),
 'element:summoner':pick('Reagan · Astral Legion','legion',['summon','scatter','summon'],6,72,42),
};
const customStyle:Record<Style,Signature>={balanced:signatureById.original!,flash:signatureById['style:flash']!,sentinel:signatureById['style:iron']!,comet:signatureById['style:comet']!};
export const fighterUltimate=(profile:FighterProfile|undefined):Signature=>profile?(Object.hasOwn(signatureById,profile.id)?signatureById[profile.id]!:customStyle[profile.style]):customStyle.balanced;
/** Align each authored chamber with the real school pulse; don't extend busy
 * or move the actor. Delayed traps may land after the fighter has recovered. */
export function ultimateCastMotion(profile:FighterProfile|undefined,school:Discipline,at:number,end:number):CastMotion{
 const signature=fighterUltimate(profile),pulses=havocUltimates[school].pulses;
 return {at,end,ultimate:true,beats:pulses.map((p,i)=>({at:at+p.delay,school,gesture:signature.gestures[i===pulses.length-1?2:i]!}))};
}
/** The host already sends the exact cooldown in 100ms units. The guest's
 * render-only chamber uses that bounded estimate; no extra wire payload. */
export function remoteUltimateElapsed(cd:number,school:Discipline){
 const elapsed=HAVOC_ULTIMATE_COOLDOWN-cd*100;
 return cd>0&&elapsed>=0&&elapsed<havocUltimates[school].recovery?elapsed:null;
}
type Body={x:number;y:number;vy:number;airUntil:number;stun:number;pose:string;face:number};
export function applyFighterUltimateImpact(fighter:FighterProfile|undefined,target:Body,face:number,now:number){
 const signature=fighterUltimate(fighter);
 target.x=Math.max(16,Math.min(368,target.x+signature.push*Math.sign(face)));
 target.stun=Math.max(target.stun,now+200+signature.stagger);
 if(signature.slam){
  target.airUntil=0;target.vy=target.y>1?-200:0;
  if(target.y<=1){target.y=0;target.pose='knockdown';}
 }else if(signature.lift>0){
  target.airUntil=0;target.y=Math.max(target.y,3);target.vy=Math.max(target.vy,signature.lift);target.pose='hit';
 }
}
