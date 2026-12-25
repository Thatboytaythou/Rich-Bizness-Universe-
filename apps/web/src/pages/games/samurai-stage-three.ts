import type {Discipline} from './samurai-disciplines.ts'
import type {FighterProfile} from './samurai-pixel-roster.ts'
import {havocUltimates} from './samurai-havoc-techniques.ts'
import {FINISHER_WINDOW,type FinisherState} from './samurai-cinematic-finisher.ts'
import {applyFighterUltimateImpact} from './samurai-fighter-ultimate.ts'

// A final movement response replaces the base impulse. No extra damage events.
export const forms={
 fire:{name:'Inferno Dragon',push:23,lift:175,stun:290},
 water:{name:'Frozen Empress',push:2,lift:0,stun:480},
 air:{name:'Celestial Tempest',push:8,lift:236,stun:325},
 summoner:{name:'Spirit Queen',push:14,lift:-245,stun:365}
} as const
export type Form=keyof typeof forms
export function familyForm(id:string|undefined,school:Discipline){
 return id==='element:'+school&&Object.hasOwn(forms,school)?school as Form:null
}
export const stageVisible=(state:FinisherState,now:number)=>!!state.stage3&&now>=state.at&&now-state.at<FINISHER_WINDOW
type Target=Parameters<typeof applyFighterUltimateImpact>[1]
export function finishImpact(state:FinisherState,f:FighterProfile,g:Target,face:number,now:number,evolved:boolean){
 if(!state.kind||state.at!==now||state.hits!==havocUltimates[state.kind].pulses.length||state.applied)return
 state.applied=true
 const key=evolved?familyForm(f.id,state.kind):null
 if(!key){applyFighterUltimateImpact(f,g,face,now);return}
 state.stage3=true
 const form=forms[key]
 g.x=Math.max(16,Math.min(368,g.x+form.push*Math.sign(face)))
 g.stun=Math.max(g.stun,now+form.stun)
 g.airUntil=0;g.pose='hit'
 if(key==='water'){g.y=0;g.vy=0}
 else if(key==='summoner'&&g.y<=1){g.y=0;g.vy=0;g.pose='knockdown'}
 else {g.y=Math.max(3,g.y);g.vy=form.lift}
 return form.name
}
